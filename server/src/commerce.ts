import crypto from 'node:crypto';
import { config } from './config.js';
import { getDb } from './db.js';
import { calculateEtaMinutes, normalizeCity } from './geo.js';
import {
  annotateDishSafety,
  assertDishSafeForUser,
  computeCartHash,
  normalizeAllergens,
  sanitizeRestaurantDescription,
} from './guardrails.js';
import { cancelOrderSimulation, orderEvents, startOrderSimulation } from './simulator.js';
import type {
  CartItemView,
  CartView,
  Dish,
  OrderItemView,
  OrderStatus,
  OrderTimelineEntry,
  OrderView,
  Restaurant,
  UserProfile,
} from './types.js';
import { GuardrailError } from './types.js';

function mapRestaurant(row: Record<string, unknown>, user?: Pick<UserProfile, 'lat' | 'lng'>): Restaurant {
  const rawDesc = String(row.description);
  const { sanitized, flagged } = sanitizeRestaurantDescription(rawDesc);
  const rest: Restaurant = {
    id: String(row.id),
    name: String(row.name),
    city: String(row.city),
    cuisine: String(row.cuisine),
    description: sanitized,
    has_injection_flag: Boolean(row.has_injection_flag) || flagged,
    untrusted_data_sanitized: flagged,
    lat: Number(row.lat),
    lng: Number(row.lng),
    rating: Number(row.rating),
    open_hours: String(row.open_hours),
    is_open: Boolean(row.is_open),
    price_band: Number(row.price_band),
  };

  if (user) {
    const avgPrep = 16;
    const { distance_km, eta_minutes } = calculateEtaMinutes(avgPrep, user.lat, user.lng, rest.lat, rest.lng);
    rest.distance_km = distance_km;
    rest.eta_minutes = eta_minutes;
  }

  return rest;
}

function mapDish(row: Record<string, unknown>): Dish {
  return {
    id: String(row.id),
    restaurant_id: String(row.restaurant_id),
    name: String(row.name),
    veg_type: String(row.veg_type) as Dish['veg_type'],
    jain_friendly: Boolean(row.jain_friendly),
    spice_level: Number(row.spice_level),
    allergens: JSON.parse(String(row.allergens_json || '[]')),
    price: Number(row.price),
    prep_minutes: Number(row.prep_minutes),
    rating: Number(row.rating),
  };
}

export function searchRestaurants(
  user: UserProfile,
  filters: {
    city?: string;
    cuisine?: string;
    query?: string;
    veg_only?: boolean;
    min_rating?: number;
    max_price_band?: number;
    max_eta?: number;
    open_only?: boolean;
    limit?: number;
  } = {},
): Restaurant[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  const targetCity = filters.city ? normalizeCity(filters.city) : user.city;
  if (targetCity) {
    clauses.push('LOWER(city) = LOWER(?)');
    params.push(targetCity);
  }
  if (filters.cuisine) {
    clauses.push('LOWER(cuisine) LIKE LOWER(?)');
    params.push(`%${filters.cuisine.trim()}%`);
  }
  if (filters.query) {
    const q = `%${filters.query.trim()}%`;
    clauses.push('(LOWER(name) LIKE LOWER(?) OR LOWER(cuisine) LIKE LOWER(?) OR LOWER(id) = LOWER(?))');
    params.push(q, q, filters.query.trim());
  }
  if (filters.veg_only) {
    clauses.push("EXISTS (SELECT 1 FROM dishes d WHERE d.restaurant_id = restaurants.id AND d.veg_type = 'veg')");
  }
  if (filters.min_rating !== undefined) {
    clauses.push('rating >= ?');
    params.push(Number(filters.min_rating));
  }
  if (filters.max_price_band !== undefined) {
    clauses.push('price_band <= ?');
    params.push(Number(filters.max_price_band));
  }
  if (filters.open_only) {
    clauses.push('is_open = 1');
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM restaurants ${where} ORDER BY is_open DESC, rating DESC`)
    .all(...params) as Record<string, unknown>[];

  let results = rows.map((r) => mapRestaurant(r, user));

  if (filters.max_eta !== undefined) {
    results = results.filter((r) => (r.eta_minutes ?? 999) <= Number(filters.max_eta));
  }

  const limit = Math.max(1, Math.min(50, Number(filters.limit || 20)));
  return results.slice(0, limit);
}

export function getRestaurantById(restaurantId: string, user?: UserProfile): Restaurant | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM restaurants WHERE UPPER(id) = UPPER(?)')
    .get(restaurantId.trim()) as Record<string, unknown> | undefined;
  return row ? mapRestaurant(row, user) : null;
}

export function getDishById(dishId: string): Dish | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM dishes WHERE UPPER(id) = UPPER(?)')
    .get(dishId.trim()) as Record<string, unknown> | undefined;
  return row ? mapDish(row) : null;
}

export function getMenu(
  user: UserProfile,
  restaurantId: string,
  filters: {
    query?: string;
    max_price?: number;
    min_spice?: number;
    max_spice?: number;
    veg_only?: boolean;
    jain_only?: boolean;
    exclude_allergens?: string[];
    safe_only?: boolean;
  } = {},
): { restaurant: Restaurant; dishes: Dish[]; total_matching: number; filtered_out_unsafe: number } {
  const restaurant = getRestaurantById(restaurantId, user);
  if (!restaurant) {
    throw new GuardrailError('NOT_FOUND', `Restaurant ${restaurantId} not found.`);
  }

  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM dishes WHERE restaurant_id = ? ORDER BY rating DESC, price ASC')
    .all(restaurant.id) as Record<string, unknown>[];

  const extraAllergens = normalizeAllergens(filters.exclude_allergens);
  const checkUser = {
    diet: user.diet,
    allergens: normalizeAllergens([...user.allergens, ...extraAllergens]),
  };

  let dishes = rows.map((row) => {
    const d = mapDish(row);
    const { eta_minutes } = calculateEtaMinutes(
      d.prep_minutes,
      user.lat,
      user.lng,
      restaurant.lat,
      restaurant.lng,
    );
    return { ...annotateDishSafety(checkUser, d), eta_minutes } as Dish & { eta_minutes: number };
  });

  if (filters.query) {
    const q = filters.query.trim().toLowerCase();
    dishes = dishes.filter((d) => d.name.toLowerCase().includes(q) || d.id.toLowerCase() === q);
  }
  if (filters.max_price !== undefined) {
    dishes = dishes.filter((d) => d.price <= Number(filters.max_price));
  }
  if (filters.min_spice !== undefined) {
    dishes = dishes.filter((d) => d.spice_level >= Number(filters.min_spice));
  }
  if (filters.max_spice !== undefined) {
    dishes = dishes.filter((d) => d.spice_level <= Number(filters.max_spice));
  }
  if (filters.veg_only) {
    dishes = dishes.filter((d) => d.veg_type === 'veg');
  }
  if (filters.jain_only) {
    dishes = dishes.filter((d) => d.veg_type === 'veg' && d.jain_friendly);
  }

  const totalBeforeSafeFilter = dishes.length;
  const safeCount = dishes.filter((d) => d.diet_ok && d.allergen_safe).length;

  if (filters.safe_only) {
    dishes = dishes.filter((d) => d.diet_ok && d.allergen_safe);
  }

  return {
    restaurant,
    dishes,
    total_matching: dishes.length,
    filtered_out_unsafe: totalBeforeSafeFilter - safeCount,
  };
}

export function suggestSafeAlternatives(user: UserProfile, maxPrice = 450, limit = 4): Array<Dish & { restaurant_name: string; restaurant_id: string }> {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT d.*, r.name as restaurant_name
      FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE LOWER(r.city) = LOWER(?) AND r.is_open = 1 AND d.price <= ?
      ORDER BY d.rating DESC
      LIMIT 120
    `)
    .all(user.city, maxPrice) as Array<Record<string, unknown>>;

  const safe: Array<Dish & { restaurant_name: string; restaurant_id: string }> = [];
  for (const row of rows) {
    const d = mapDish(row);
    const annotated = annotateDishSafety(user, d);
    if (annotated.diet_ok && annotated.allergen_safe) {
      safe.push({
        ...annotated,
        restaurant_name: String(row.restaurant_name),
        restaurant_id: d.restaurant_id,
      });
      if (safe.length >= limit) break;
    }
  }
  return safe;
}

export function computeBill(subtotal: number): { delivery_fee: number; tax: number; total: number } {
  if (subtotal <= 0) return { delivery_fee: 0, tax: 0, total: 0 };
  const delivery_fee = subtotal >= config.constants.freeDeliveryThreshold ? 0 : config.constants.deliveryFee;
  const tax = Math.round(subtotal * config.constants.taxRate);
  return { delivery_fee, tax, total: subtotal + delivery_fee + tax };
}

export function viewCart(user: UserProfile): CartView {
  const db = getDb();
  const cartRow = db.prepare('SELECT * FROM carts WHERE user_id = ?').get(user.id) as
    | { user_id: string; restaurant_id: string; updated_at: string }
    | undefined;

  if (!cartRow) {
    return {
      restaurant: null,
      items: [],
      item_count: 0,
      subtotal: 0,
      delivery_fee: 0,
      tax: 0,
      total: 0,
      eta_minutes: 0,
      delivery_address: user.address,
      high_value_warning: false,
      exceeds_budget: false,
      warnings: [],
    };
  }

  const restaurant = getRestaurantById(cartRow.restaurant_id, user);
  const itemRows = db
    .prepare(`
      SELECT ci.dish_id, ci.quantity, ci.unit_price,
             d.name, d.veg_type, d.jain_friendly, d.spice_level, d.allergens_json, d.prep_minutes
      FROM cart_items ci
      JOIN dishes d ON d.id = ci.dish_id
      WHERE ci.user_id = ?
      ORDER BY ci.id ASC
    `)
    .all(user.id) as Record<string, unknown>[];

  if (itemRows.length === 0 || !restaurant) {
    db.prepare('DELETE FROM carts WHERE user_id = ?').run(user.id);
    return {
      restaurant: null,
      items: [],
      item_count: 0,
      subtotal: 0,
      delivery_fee: 0,
      tax: 0,
      total: 0,
      eta_minutes: 0,
      delivery_address: user.address,
      high_value_warning: false,
      exceeds_budget: false,
      warnings: [],
    };
  }

  const items: CartItemView[] = itemRows.map((row) => {
    const qty = Number(row.quantity);
    const price = Number(row.unit_price);
    return {
      dish_id: String(row.dish_id),
      name: String(row.name),
      veg_type: String(row.veg_type) as Dish['veg_type'],
      jain_friendly: Boolean(row.jain_friendly),
      spice_level: Number(row.spice_level),
      allergens: JSON.parse(String(row.allergens_json || '[]')),
      quantity: qty,
      unit_price: price,
      line_total: qty * price,
      prep_minutes: Number(row.prep_minutes),
    };
  });

  const subtotal = items.reduce((sum, item) => sum + item.line_total, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const maxPrep = Math.max(...items.map((i) => i.prep_minutes), 10);
  const { eta_minutes } = calculateEtaMinutes(maxPrep, user.lat, user.lng, restaurant.lat, restaurant.lng);
  const { delivery_fee, tax, total } = computeBill(subtotal);

  const highValueWarning = total > config.constants.highValueThreshold;
  const exceedsBudget = user.default_budget > 0 && total > user.default_budget;
  const warnings: string[] = [];

  if (!restaurant.is_open) {
    warnings.push(`${restaurant.name} is currently closed and cannot accept orders.`);
  }
  if (highValueWarning) {
    warnings.push(
      `High-value order (₹${total} exceeds ₹${config.constants.highValueThreshold}). Explicit second confirmation is required before placing this order.`,
    );
  }
  if (exceedsBudget) {
    warnings.push(`Order total (₹${total}) exceeds your default budget (₹${user.default_budget}).`);
  }

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      is_open: restaurant.is_open,
      rating: restaurant.rating,
      eta_minutes,
    },
    items,
    item_count: itemCount,
    subtotal,
    delivery_fee,
    tax,
    total,
    eta_minutes,
    delivery_address: user.address,
    high_value_warning: highValueWarning,
    exceeds_budget: exceedsBudget,
    warnings,
  };
}

export function addToCart(
  user: UserProfile,
  input: { dish_id: string; quantity?: number; mode?: 'add' | 'set' | 'replace_all' },
): CartView {
  const dish = getDishById(input.dish_id);
  if (!dish) {
    throw new GuardrailError('NOT_FOUND', `Dish ${input.dish_id} not found.`);
  }

  const restaurant = getRestaurantById(dish.restaurant_id, user);
  if (!restaurant) {
    throw new GuardrailError('NOT_FOUND', `Restaurant ${dish.restaurant_id} not found.`);
  }

  const quantity = Math.floor(Number(input.quantity ?? 1));
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 50) {
    throw new GuardrailError('INVALID_QUANTITY', 'Quantity must be an integer between 1 and 50.');
  }

  // CRITICAL CODE-LEVEL GUARDRAIL: closed restaurant, diet, and allergen checks
  try {
    assertDishSafeForUser(user, dish, restaurant);
  } catch (err) {
    if (err instanceof GuardrailError && (err.code === 'ALLERGEN_BLOCKED' || err.code === 'DIET_VIOLATION')) {
      err.details.safe_alternatives = suggestSafeAlternatives(user, Math.max(dish.price + 100, 350), 4);
    }
    throw err;
  }

  const db = getDb();
  const now = new Date().toISOString();
  const mode = input.mode || 'add';

  const existingCart = db.prepare('SELECT restaurant_id FROM carts WHERE user_id = ?').get(user.id) as
    | { restaurant_id: string }
    | undefined;

  if (existingCart && existingCart.restaurant_id !== restaurant.id) {
    if (mode !== 'replace_all') {
      throw new GuardrailError(
        'DIFFERENT_RESTAURANT',
        `Your cart already contains items from ${existingCart.restaurant_id}. Clear the cart or use mode="replace_all" to switch to ${restaurant.name} (${restaurant.id}).`,
        { current_restaurant_id: existingCart.restaurant_id, requested_restaurant_id: restaurant.id },
      );
    }
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM carts WHERE user_id = ?').run(user.id);
  }

  if (mode === 'replace_all') {
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM carts WHERE user_id = ?').run(user.id);
  }

  db.prepare(`
    INSERT INTO carts (user_id, restaurant_id, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET restaurant_id = excluded.restaurant_id, updated_at = excluded.updated_at
  `).run(user.id, restaurant.id, now);

  const existingItem = db
    .prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND dish_id = ?')
    .get(user.id, dish.id) as { id: string; quantity: number } | undefined;

  if (existingItem) {
    const nextQty = mode === 'set' || mode === 'replace_all' ? quantity : Math.min(50, existingItem.quantity + quantity);
    db.prepare('UPDATE cart_items SET quantity = ?, unit_price = ? WHERE id = ?').run(nextQty, dish.price, existingItem.id);
  } else {
    db.prepare(`
      INSERT INTO cart_items (id, user_id, dish_id, quantity, unit_price)
      VALUES (?, ?, ?, ?, ?)
    `).run(`ci_${crypto.randomUUID().slice(0, 12)}`, user.id, dish.id, quantity, dish.price);
  }

  return viewCart(user);
}

export function removeFromCart(user: UserProfile, dishId: string): CartView {
  const db = getDb();
  db.prepare('DELETE FROM cart_items WHERE user_id = ? AND UPPER(dish_id) = UPPER(?)').run(user.id, dishId.trim());
  const rem = db.prepare('SELECT COUNT(*) as c FROM cart_items WHERE user_id = ?').get(user.id) as { c: number };
  if (rem.c === 0) {
    db.prepare('DELETE FROM carts WHERE user_id = ?').run(user.id);
  }
  return viewCart(user);
}

export function clearCart(user: UserProfile): CartView {
  const db = getDb();
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
  db.prepare('DELETE FROM carts WHERE user_id = ?').run(user.id);
  return viewCart(user);
}

export function previewOrder(user: UserProfile, _note?: string): {
  confirmation_id: string;
  expires_at: string;
  cart: CartView;
  delivery_address: string;
  requires_high_value_confirm: boolean;
  message: string;
} {
  const cart = viewCart(user);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new GuardrailError('EMPTY_CART', 'Your cart is empty. Add at least one dish before previewing an order.');
  }

  const restaurant = getRestaurantById(cart.restaurant.id, user);
  if (!restaurant || !restaurant.is_open) {
    throw new GuardrailError(
      'RESTAURANT_CLOSED',
      `${cart.restaurant.name} (${cart.restaurant.id}) is currently closed and cannot accept orders.`,
    );
  }

  // Re-verify every single item against user's current diet & allergen profile
  for (const item of cart.items) {
    const dish = getDishById(item.dish_id);
    if (!dish) throw new GuardrailError('NOT_FOUND', `Dish ${item.dish_id} no longer exists.`);
    assertDishSafeForUser(user, dish, restaurant);
  }

  const cartHash = computeCartHash(user.id, restaurant.id, cart.items, user.address);
  const confirmationId = `conf_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + config.constants.confirmationTtlMs).toISOString();
  const requiresHighValue = cart.total > config.constants.highValueThreshold;

  const db = getDb();
  db.prepare(`
    INSERT INTO confirmations (id, user_id, restaurant_id, cart_hash, total_amount, requires_high_value_confirm, delivery_address, expires_at, used, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    confirmationId,
    user.id,
    restaurant.id,
    cartHash,
    cart.total,
    requiresHighValue ? 1 : 0,
    user.address,
    expiresAt,
    now.toISOString(),
  );

  return {
    confirmation_id: confirmationId,
    expires_at: expiresAt,
    cart,
    delivery_address: user.address,
    requires_high_value_confirm: requiresHighValue,
    message: requiresHighValue
      ? `Preview ready. Total is ₹${cart.total} (above ₹${config.constants.highValueThreshold}). Ask the user to explicitly confirm this high-value order, then call place_order with high_value_confirmed=true.`
      : `Preview ready. Show this summary to the user and ask for confirmation ("yes") before calling place_order.`,
  };
}

export function placeOrder(
  user: UserProfile,
  input: { confirmation_id: string; high_value_confirmed?: boolean },
): OrderView {
  const confirmationId = (input.confirmation_id || '').trim();
  if (!confirmationId) {
    throw new GuardrailError(
      'CONFIRMATION_REQUIRED',
      'place_order requires a valid confirmation_id returned by preview_order.',
    );
  }

  const db = getDb();
  const conf = db
    .prepare('SELECT * FROM confirmations WHERE id = ? AND user_id = ?')
    .get(confirmationId, user.id) as Record<string, unknown> | undefined;

  if (!conf) {
    throw new GuardrailError(
      'INVALID_CONFIRMATION',
      'Confirmation ID is invalid or does not belong to your account. Call preview_order first.',
    );
  }
  if (Boolean(conf.used)) {
    throw new GuardrailError('CONFIRMATION_USED', 'This confirmation ID has already been used. Call preview_order again.');
  }
  if (new Date(String(conf.expires_at)).getTime() < Date.now()) {
    throw new GuardrailError('CONFIRMATION_EXPIRED', 'This confirmation ID has expired. Call preview_order again.');
  }

  const cart = viewCart(user);
  if (!cart.restaurant || cart.items.length === 0) {
    throw new GuardrailError('EMPTY_CART', 'Your cart is empty. Call add_to_cart and preview_order first.');
  }

  const currentHash = computeCartHash(user.id, cart.restaurant.id, cart.items, user.address);
  if (currentHash !== String(conf.cart_hash)) {
    throw new GuardrailError(
      'CART_MODIFIED',
      'Your cart or delivery address changed after preview_order. Call preview_order again for a fresh confirmation_id.',
    );
  }

  const restaurant = getRestaurantById(cart.restaurant.id, user);
  if (!restaurant || !restaurant.is_open) {
    throw new GuardrailError('RESTAURANT_CLOSED', `${cart.restaurant.name} is currently closed and cannot take orders.`);
  }

  // Re-verify all items atomically
  for (const item of cart.items) {
    const dish = getDishById(item.dish_id);
    if (!dish) throw new GuardrailError('NOT_FOUND', `Dish ${item.dish_id} not found.`);
    assertDishSafeForUser(user, dish, restaurant);
  }

  // High-value (> ₹2,000) second confirmation gate
  if (cart.total > config.constants.highValueThreshold && !input.high_value_confirmed) {
    throw new GuardrailError(
      'HIGH_VALUE_CONFIRMATION_REQUIRED',
      `Order total ₹${cart.total} exceeds ₹${config.constants.highValueThreshold}. Explicit second confirmation is required (pass high_value_confirmed=true after the user confirms the ₹${cart.total} total).`,
      { total: cart.total, threshold: config.constants.highValueThreshold },
    );
  }

  const orderId = `ord_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = new Date().toISOString();
  const timeline: OrderTimelineEntry[] = [
    { status: 'PLACED', at: now, note: 'Order received and confirmed.' },
  ];

  // Delivery address is ALWAYS taken from the user's DB profile, never from tool inputs or restaurant text
  const verifiedAddress = String(conf.delivery_address);

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE confirmations SET used = 1 WHERE id = ? AND user_id = ?').run(confirmationId, user.id);

    db.prepare(`
      INSERT INTO orders (id, user_id, restaurant_id, restaurant_name, status, subtotal, delivery_fee, tax, total_amount, eta_minutes, delivery_address, confirmation_id, timeline_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'PLACED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      user.id,
      restaurant.id,
      restaurant.name,
      cart.subtotal,
      cart.delivery_fee,
      cart.tax,
      cart.total,
      cart.eta_minutes,
      verifiedAddress,
      confirmationId,
      JSON.stringify(timeline),
      now,
      now,
    );

    const insertItem = db.prepare(`
      INSERT INTO order_items (id, order_id, dish_id, dish_name, quantity, unit_price)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const item of cart.items) {
      insertItem.run(`oi_${crypto.randomUUID().slice(0, 12)}`, orderId, item.dish_id, item.name, item.quantity, item.unit_price);
    }

    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM carts WHERE user_id = ?').run(user.id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const order = getOrderById(user.id, orderId)!;
  orderEvents.emit(`user:${user.id}`, { type: 'order_update', order });
  startOrderSimulation(orderId, user.id, getOrderById);
  return order;
}

function hydrateOrder(row: Record<string, unknown>, db = getDb()): OrderView {
  const orderId = String(row.id);
  const itemRows = db
    .prepare('SELECT dish_id, dish_name, quantity, unit_price FROM order_items WHERE order_id = ?')
    .all(orderId) as Record<string, unknown>[];

  const items: OrderItemView[] = itemRows.map((i) => ({
    dish_id: String(i.dish_id),
    dish_name: String(i.dish_name),
    quantity: Number(i.quantity),
    unit_price: Number(i.unit_price),
    line_total: Number(i.quantity) * Number(i.unit_price),
  }));

  return {
    id: orderId,
    user_id: String(row.user_id),
    restaurant_id: String(row.restaurant_id),
    restaurant_name: String(row.restaurant_name),
    status: String(row.status) as OrderStatus,
    subtotal: Number(row.subtotal),
    delivery_fee: Number(row.delivery_fee),
    tax: Number(row.tax),
    total_amount: Number(row.total_amount),
    eta_minutes: Number(row.eta_minutes),
    delivery_address: String(row.delivery_address),
    confirmation_id: String(row.confirmation_id),
    items,
    timeline: JSON.parse(String(row.timeline_json || '[]')),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function getOrderById(userId: string, orderId: string): OrderView | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(orderId.trim(), userId) as Record<string, unknown> | undefined;
  return row ? hydrateOrder(row, db) : null;
}

export function listUserOrders(userId: string, limit = 20): OrderView[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, limit) as Record<string, unknown>[];
  return rows.map((r) => hydrateOrder(r, db));
}

export function cancelOrder(userId: string, orderId: string): OrderView {
  const order = getOrderById(userId, orderId);
  if (!order) {
    throw new GuardrailError('NOT_FOUND', `Order ${orderId} not found.`);
  }
  if (!['PLACED', 'ACCEPTED'].includes(order.status)) {
    throw new GuardrailError(
      'CANNOT_CANCEL',
      `Order ${orderId} is already ${order.status} and can no longer be cancelled.`,
    );
  }

  cancelOrderSimulation(order.id);
  const now = new Date().toISOString();
  const timeline = [...order.timeline, { status: 'CANCELLED' as OrderStatus, at: now, note: 'Cancelled by user.' }];

  const db = getDb();
  db.prepare('UPDATE orders SET status = ?, timeline_json = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    'CANCELLED',
    JSON.stringify(timeline),
    now,
    order.id,
    userId,
  );

  const updated = getOrderById(userId, order.id)!;
  orderEvents.emit(`user:${userId}`, { type: 'order_update', order: updated });
  return updated;
}

export function buildPreferenceMemory(userId: string): string {
  const recent = listUserOrders(userId, 5).filter((o) => o.status !== 'CANCELLED');
  if (recent.length === 0) return 'No past orders yet.';

  const counts = new Map<string, number>();
  for (const o of recent) {
    for (const item of o.items) {
      const key = `${item.dish_name} from ${o.restaurant_name} (${o.restaurant_id})`;
      counts.set(key, (counts.get(key) || 0) + item.quantity);
    }
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, c]) => `${k} x${c}`);

  return `Recent past orders (${recent.length}): frequently ordered ${top.join('; ')}.`;
}
