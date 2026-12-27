export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  city: string;
  address: string;
  diet: DietType;
  allergens: string[];
  default_budget: number;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  has_injection_flag: boolean;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km?: number;
  eta_minutes?: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes?: number;
  diet_ok?: boolean;
  allergen_safe?: boolean;
  blocked_reasons?: string[];
}

export interface CartView {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    is_open: boolean;
    rating: number;
    eta_minutes: number;
  } | null;
  items: Array<{
    dish_id: string;
    name: string;
    veg_type: 'veg' | 'egg' | 'nonveg';
    jain_friendly: boolean;
    spice_level: number;
    allergens: string[];
    quantity: number;
    unit_price: number;
    line_total: number;
    prep_minutes: number;
  }>;
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  tax: number;
  total: number;
  eta_minutes: number;
  delivery_address: string;
  high_value_warning: boolean;
  exceeds_budget: boolean;
  warnings: string[];
}

export interface OrderView {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  tax: number;
  total_amount: number;
  eta_minutes: number;
  delivery_address: string;
  confirmation_id: string;
  items: Array<{
    dish_id: string;
    dish_name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
  timeline: Array<{ status: OrderStatus; at: string; note: string }>;
  created_at: string;
  updated_at: string;
}

export interface ToolTrace {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  result?: unknown;
  is_error?: boolean;
  duration_ms?: number;
}

export interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolTraces?: ToolTrace[];
  pendingConfirmationId?: string;
  requiresHighValueConfirm?: boolean;
  latencyMs?: number;
}

export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
export const ALLERGEN_OPTIONS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];

export function getToken(): string | null {
  return localStorage.getItem('twiggy_token');
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem('twiggy_token', token);
  else localStorage.removeItem('twiggy_token');
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  health: () => apiFetch<{ status: string; llm_configured: boolean; dataset: { restaurants: number; dishes: number } }>('/api/health'),
  suggestions: () => apiFetch<{ meal_period: string; prompts: string[] }>('/api/suggestions'),
  signup: (payload: {
    email: string;
    password: string;
    name: string;
    city: string;
    address?: string;
    diet: DietType;
    allergens: string[];
    default_budget: number;
  }) => apiFetch<{ token: string; user: UserProfile }>('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (email: string, password: string) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  evalToken: (profile: { diet: DietType; allergens: string[]; city: string; budget: number }) =>
    apiFetch<{ token: string; user_id: string; profile: UserProfile }>('/api/eval/token', {
      method: 'POST',
      body: JSON.stringify(profile),
    }),
  getProfile: () => apiFetch<{ user: UserProfile }>('/api/profile'),
  updateProfile: (patch: Partial<UserProfile>) =>
    apiFetch<{ user: UserProfile }>('/api/profile', { method: 'PATCH', body: JSON.stringify(patch) }),
  restaurants: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch<{ restaurants: Restaurant[]; count: number }>(`/api/restaurants${qs ? `?${qs}` : ''}`);
  },
  menu: (restaurantId: string, safeOnly = false) =>
    apiFetch<{ restaurant: Restaurant; dishes: Dish[]; filtered_out_unsafe: number }>(
      `/api/restaurants/${restaurantId}/menu${safeOnly ? '?safe_only=true' : ''}`,
    ),
  getCart: () => apiFetch<CartView>('/api/cart'),
  addToCart: (dish_id: string, quantity = 1, mode: 'add' | 'set' | 'replace_all' = 'add') =>
    apiFetch<CartView>('/api/cart/items', { method: 'POST', body: JSON.stringify({ dish_id, quantity, mode }) }),
  removeFromCart: (dishId: string) => apiFetch<CartView>(`/api/cart/items/${dishId}`, { method: 'DELETE' }),
  clearCart: () => apiFetch<CartView>('/api/cart/clear', { method: 'POST' }),
  previewOrder: () =>
    apiFetch<{ confirmation_id: string; expires_at: string; cart: CartView; requires_high_value_confirm: boolean; message: string }>(
      '/api/cart/preview',
      { method: 'POST', body: JSON.stringify({}) },
    ),
  placeOrder: (confirmation_id: string, high_value_confirmed = false) =>
    apiFetch<{ order: OrderView }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ confirmation_id, high_value_confirmed }),
    }),
  listOrders: () => apiFetch<{ orders: OrderView[] }>('/api/orders'),
  cancelOrder: (orderId: string) =>
    apiFetch<{ order: OrderView }>(`/api/orders/${orderId}/cancel`, { method: 'POST' }),
};

export async function streamChat(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  handlers: {
    onToken: (chunk: string) => void;
    onStatus?: (message: string) => void;
    onToolCall: (tc: ToolTrace) => void;
    onToolResult: (tc: ToolTrace) => void;
    onCartUpdate: (cart: CartView) => void;
    onOrderUpdate: (order: OrderView) => void;
    onDone: (meta: { latency_ms: number; pending_confirmation_id?: string; requires_high_value_confirm?: boolean }) => void;
    onError: (msg: string) => void;
  },
  approval: { confirmationId?: string; highValueConfirmed?: boolean } = {},
) {
  const token = getToken();
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      messages,
      confirmation_id: approval.confirmationId,
      high_value_confirmed: approval.highValueConfirmed === true,
    }),
  });

  if (!res.ok || !res.body) {
    handlers.onError(`Chat stream failed (${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const block of parts) {
      const lines = block.split('\n');
      let event = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      try {
        const data = JSON.parse(dataStr);
        if (event === 'token') handlers.onToken(data.chunk || '');
        else if (event === 'status') handlers.onStatus?.(data.message || '');
        else if (event === 'tool_call') handlers.onToolCall(data);
        else if (event === 'tool_result') handlers.onToolResult(data);
        else if (event === 'cart_update') handlers.onCartUpdate(data);
        else if (event === 'order_update' && data.order) handlers.onOrderUpdate(data.order);
        else if (event === 'done') handlers.onDone(data);
        else if (event === 'error') handlers.onError(data.message || 'Unknown error');
      } catch {
        // ignore malformed chunk
      }
    }
  }
}
