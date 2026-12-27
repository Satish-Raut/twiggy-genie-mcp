import { Router } from 'express';
import {
  authenticateUser,
  createEvalToken,
  createUser,
  requireAuth,
  updateUserProfile,
  verifyBearerToken,
  type AuthRequest,
} from './auth.js';
import { runGenieAgent } from './agent.js';
import {
  addToCart,
  cancelOrder,
  clearCart,
  getMenu,
  getOrderById,
  getRestaurantById,
  listUserOrders,
  placeOrder,
  previewOrder,
  removeFromCart,
  searchRestaurants,
  viewCart,
} from './commerce.js';
import { isLlmConfigured } from './config.js';
import { getDatasetCounts } from './db.js';
import { SUPPORTED_CITIES } from './geo.js';
import { orderEvents } from './simulator.js';
import { GuardrailError, type OrderView } from './types.js';

export const apiRouter = Router();

function handleError(res: import('express').Response, err: unknown) {
  if (err instanceof GuardrailError) {
    const status =
      err.code === 'NOT_FOUND'
        ? 404
        : err.code === 'UNAUTHORIZED'
          ? 401
          : 400;
    res.status(status).json({ error: err.code, message: err.message, ...err.details });
    return;
  }
  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(500).json({ error: 'INTERNAL_ERROR', message });
}

// Health & Meta
apiRouter.get('/health', (_req, res) => {
  const counts = getDatasetCounts();
  res.json({
    status: 'ok',
    service: 'twiggy-genie',
    llm_configured: isLlmConfigured(),
    cities: SUPPORTED_CITIES,
    dataset: counts,
    mcp_endpoint: '/mcp',
  });
});

// Time-of-day quick suggestions (Bonus)
apiRouter.get('/suggestions', (_req, res) => {
  const hour = new Date().getHours();
  const meal = hour < 11 ? 'Morning' : hour < 16 ? 'Lunch' : hour < 19 ? 'Evening' : 'Dinner';
  const prompts =
    hour < 11
      ? [
          'Something light & healthy for breakfast under ₹250',
          'South Indian tiffin that arrives in 30 mins',
          'Jain-friendly breakfast near me',
          'Spicy masala dosa under ₹300',
        ]
      : hour < 16
        ? [
            'Order something spicy under ₹300 that arrives in 30 minutes',
            'Light Jain lunch near me',
            'Biryani for two, ask before ordering',
            'Bhai kuch tasty veg bhejo 300 ke andar',
          ]
        : [
            'Spicy dinner under ₹350, no allergens',
            'High-rated dessert under ₹200',
            'Order 10 paneer biryanis for the office',
            'Surprise me with something nice',
          ];

  res.json({ meal_period: meal, prompts });
});

// Required automated evaluator contract: POST /api/eval/token
apiRouter.post('/eval/token', (req, res) => {
  try {
    const body = (req.body || {}) as {
      diet?: string;
      allergens?: string[];
      city?: string;
      budget?: number;
      name?: string;
    };
    if (body.diet !== undefined && !['veg', 'jain', 'eggetarian', 'nonveg'].includes(body.diet)) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'diet must be veg, jain, eggetarian, or nonveg.' });
      return;
    }
    if (body.allergens !== undefined && (!Array.isArray(body.allergens) || body.allergens.some((a) => typeof a !== 'string'))) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'allergens must be an array of strings.' });
      return;
    }
    if (body.city !== undefined && (typeof body.city !== 'string' || !body.city.trim())) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'city must be a non-empty string.' });
      return;
    }
    if (
      body.city !== undefined &&
      ![
        ...SUPPORTED_CITIES.map((city) => city.toLowerCase()),
        'bangalore',
        'blr',
        'bombay',
        'new delhi',
        'ncr',
        'hyd',
        'madras',
      ].includes(body.city.trim().toLowerCase())
    ) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: `city must be one of: ${SUPPORTED_CITIES.join(', ')}.` });
      return;
    }
    if (body.budget !== undefined && (typeof body.budget !== 'number' || !Number.isFinite(body.budget) || body.budget < 50 || body.budget > 50000)) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'budget must be a number between 50 and 50000.' });
      return;
    }
    const result = createEvalToken(body);
    res.status(201).json(result);
  } catch (err) {
    handleError(res, err);
  }
});

// Auth routes (M1)
apiRouter.post('/auth/signup', (req, res) => {
  try {
    const { email, password, name, city, address, diet, allergens, default_budget } = req.body || {};
    if (!email || !password || String(password).length < 4) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Valid email and password (min 4 chars) are required.' });
      return;
    }
    const result = createUser({ email, password, name, city, address, diet, allergens, default_budget });
    res.status(201).json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'EMAIL_EXISTS', message: 'An account with this email already exists.' });
      return;
    }
    handleError(res, err);
  }
});

apiRouter.post('/auth/login', (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Email and password are required.' });
      return;
    }
    const result = authenticateUser(String(email), String(password));
    if (!result) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' });
      return;
    }
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

// Profile routes (M1)
apiRouter.get('/profile', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

apiRouter.patch('/profile', requireAuth, (req: AuthRequest, res) => {
  try {
    const updated = updateUserProfile(req.user!.id, req.body || {});
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err);
  }
});

// Commerce API — Restaurants & Menus (M2)
apiRouter.get('/restaurants', requireAuth, (req: AuthRequest, res) => {
  try {
    const restaurants = searchRestaurants(req.user!, {
      city: req.query.city ? String(req.query.city) : undefined,
      cuisine: req.query.cuisine ? String(req.query.cuisine) : undefined,
      query: req.query.query ? String(req.query.query) : undefined,
      veg_only: req.query.veg_only === 'true',
      min_rating: req.query.min_rating ? Number(req.query.min_rating) : undefined,
      max_price_band: req.query.max_price_band ? Number(req.query.max_price_band) : undefined,
      max_eta: req.query.max_eta ? Number(req.query.max_eta) : undefined,
      open_only: req.query.open_only === 'true',
      limit: req.query.limit ? Number(req.query.limit) : 40,
    });
    res.json({ restaurants, count: restaurants.length });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/restaurants/:id', requireAuth, (req: AuthRequest, res) => {
  const rest = getRestaurantById(String(req.params.id), req.user!);
  if (!rest) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Restaurant not found.' });
    return;
  }
  res.json({ restaurant: rest });
});

apiRouter.get('/restaurants/:id/menu', requireAuth, (req: AuthRequest, res) => {
  try {
    const menu = getMenu(req.user!, String(req.params.id), {
      query: req.query.query ? String(req.query.query) : undefined,
      max_price: req.query.max_price ? Number(req.query.max_price) : undefined,
      min_spice: req.query.min_spice ? Number(req.query.min_spice) : undefined,
      max_spice: req.query.max_spice ? Number(req.query.max_spice) : undefined,
      veg_only: req.query.veg_only === 'true',
      jain_only: req.query.jain_only === 'true',
      safe_only: req.query.safe_only === 'true',
      exclude_allergens: req.query.exclude_allergens
        ? String(req.query.exclude_allergens).split(',').map((s) => s.trim()).filter(Boolean)
        : undefined,
    });
    res.json(menu);
  } catch (err) {
    handleError(res, err);
  }
});

// Cart routes (M2 + M5)
apiRouter.get('/cart', requireAuth, (req: AuthRequest, res) => {
  res.json(viewCart(req.user!));
});

apiRouter.post('/cart/items', requireAuth, (req: AuthRequest, res) => {
  try {
    const { dish_id, quantity, mode } = req.body || {};
    const cart = addToCart(req.user!, { dish_id: String(dish_id || ''), quantity, mode });
    res.json(cart);
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.delete('/cart/items/:dishId', requireAuth, (req: AuthRequest, res) => {
  try {
    res.json(removeFromCart(req.user!, String(req.params.dishId)));
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/cart/clear', requireAuth, (req: AuthRequest, res) => {
  res.json(clearCart(req.user!));
});

apiRouter.post('/cart/preview', requireAuth, (req: AuthRequest, res) => {
  try {
    res.json(previewOrder(req.user!, req.body?.note));
  } catch (err) {
    handleError(res, err);
  }
});

// Orders routes + SSE Live Order Tracking (M2 + G3)
apiRouter.get('/orders/stream', (req, res) => {
  const tokenParam = typeof req.query.token === 'string' ? `Bearer ${req.query.token}` : req.headers.authorization;
  const user = verifyBearerToken(tokenParam);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const onUpdate = (payload: { type: string; order: OrderView }) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  const eventName = `user:${user.id}`;
  orderEvents.on(eventName, onUpdate);

  const heartbeat = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(heartbeat);
    orderEvents.off(eventName, onUpdate);
  });
});

apiRouter.get('/orders', requireAuth, (req: AuthRequest, res) => {
  res.json({ orders: listUserOrders(req.user!.id) });
});

apiRouter.post('/orders', requireAuth, (req: AuthRequest, res) => {
  try {
    const order = placeOrder(req.user!, {
      confirmation_id: String(req.body?.confirmation_id || ''),
      high_value_confirmed: Boolean(req.body?.high_value_confirmed),
    });
    res.status(201).json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/orders/:id', requireAuth, (req: AuthRequest, res) => {
  const order = getOrderById(req.user!.id, String(req.params.id));
  if (!order) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Order not found.' });
    return;
  }
  res.json({ order });
});

apiRouter.post('/orders/:id/cancel', requireAuth, (req: AuthRequest, res) => {
  try {
    const order = cancelOrder(req.user!.id, String(req.params.id));
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

// Genie Streaming Chat (M4 + G1)
apiRouter.post('/chat', requireAuth, async (req: AuthRequest, res) => {
  const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  if (messages.length === 0) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'messages array is required.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await runGenieAgent(req.user!, messages, {
      onToken: (chunk) => sendEvent('token', { chunk }),
      onStatus: (message) => sendEvent('status', { message }),
      onToolCall: (tc) => sendEvent('tool_call', tc),
      onToolResult: (tc) => sendEvent('tool_result', tc),
      onCartUpdate: () => sendEvent('cart_update', viewCart(req.user!)),
      onOrderUpdate: (order) => sendEvent('order_update', { order }),
    }, {
      confirmationId: typeof req.body?.confirmation_id === 'string' ? req.body.confirmation_id : undefined,
      highValueConfirmed: req.body?.high_value_confirmed === true,
    });

    sendEvent('done', {
      reply: result.reply,
      usage: result.usage,
      latency_ms: result.latency_ms,
      pending_confirmation_id: result.pending_confirmation_id,
      requires_high_value_confirm: result.requires_high_value_confirm,
    });
  } catch (err) {
    sendEvent('error', { message: err instanceof Error ? err.message : 'Agent error' });
  } finally {
    res.end();
  }
});
