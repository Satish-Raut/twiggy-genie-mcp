import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Minus, Plus, ShieldCheck, ShoppingBag, Trash2 } from 'lucide-react';
import { api, type CartView, type OrderView } from '../api';

interface CartPanelProps {
  cart: CartView | null;
  activeOrder: OrderView | null;
  onCartChange: (cart: CartView) => void;
  onOrderPlaced: (order: OrderView) => void;
  onViewOrders: () => void;
}

export const CartPanel: React.FC<CartPanelProps> = ({
  cart,
  activeOrder,
  onCartChange,
  onOrderPlaced,
  onViewOrders,
}) => {
  const [preview, setPreview] = useState<{ confirmation_id: string; requires_high_value_confirm: boolean } | null>(null);
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const updateQty = async (dishId: string, qty: number) => {
    setError('');
    setPreview(null);
    setHighValueChecked(false);
    try {
      const updated = qty <= 0 ? await api.removeFromCart(dishId) : await api.addToCart(dishId, qty, 'set');
      onCartChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update cart');
    }
  };

  const handleClear = async () => {
    setPreview(null);
    setHighValueChecked(false);
    onCartChange(await api.clearCart());
  };

  const handlePreview = async () => {
    setError('');
    setBusy(true);
    try {
      const p = await api.previewOrder();
      setPreview({
        confirmation_id: p.confirmation_id,
        requires_high_value_confirm: p.requires_high_value_confirm,
      });
      setHighValueChecked(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate preview');
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setError('');
    setBusy(true);
    try {
      const { order } = await api.placeOrder(preview.confirmation_id, highValueChecked);
      setPreview(null);
      setHighValueChecked(false);
      onOrderPlaced(order);
      onCartChange(await api.getCart());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="w-full lg:w-[340px] xl:w-[380px] flex flex-col gap-4 shrink-0">
      <div className="surface-card rounded-2xl p-5 flex flex-col max-h-[calc(100vh-128px)]">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-zinc-900">Your Cart</h3>
              <p className="text-[12px] text-zinc-500">
                {cart?.item_count ? `${cart.item_count} item${cart.item_count > 1 ? 's' : ''} • ~${cart.eta_minutes} min` : 'No items yet'}
              </p>
            </div>
          </div>
          {cart && cart.items.length > 0 && (
            <button
              onClick={handleClear}
              className="text-[13px] font-medium text-zinc-500 hover:text-red-600 inline-flex items-center gap-1 transition"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>

        {!cart || cart.items.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 mx-auto flex items-center justify-center mb-3 text-zinc-400">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <p className="text-[15px] font-semibold text-zinc-800">Cart is empty</p>
            <p className="text-[13px] text-zinc-500 mt-1">
              Ask Genie to pick a meal or browse restaurants in Explore Menu.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto custom-scroll space-y-4 pt-4 pr-0.5">
            {cart.restaurant && (
              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-bold text-zinc-900">{cart.restaurant.name}</span>
                  <span className="text-[13px] font-medium text-zinc-600 inline-flex items-center gap-1 shrink-0">
                    <Clock className="w-3.5 h-3.5 text-orange-600" /> {cart.eta_minutes} min
                  </span>
                </div>
                <p className="text-[13px] text-zinc-500 mt-1 truncate">{cart.delivery_address}</p>
              </div>
            )}

            <div className="space-y-2.5">
              {cart.items.map((item) => (
                <div key={item.dish_id} className="flex items-center justify-between gap-3 py-2 border-b border-zinc-100 last:border-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-sm border shrink-0 ${
                          item.veg_type === 'veg'
                            ? 'border-emerald-600 bg-emerald-600'
                            : item.veg_type === 'egg'
                              ? 'border-amber-500 bg-amber-500'
                              : 'border-red-600 bg-red-600'
                        }`}
                      />
                      <span className="text-[14px] font-semibold text-zinc-900 truncate">{item.name}</span>
                    </div>
                    <p className="text-[13px] text-zinc-500 mt-0.5">
                      ₹{item.unit_price} • Spice {item.spice_level}/5
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="text-[14px] font-bold text-zinc-900">₹{item.line_total}</span>
                    <div className="flex items-center rounded-lg border border-zinc-200 bg-white overflow-hidden">
                      <button
                        onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                        className="w-7 h-7 hover:bg-zinc-100 flex items-center justify-center text-zinc-600"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[13px] font-bold w-6 text-center text-emerald-700">{item.quantity}</span>
                      <button
                        onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                        className="w-7 h-7 hover:bg-zinc-100 flex items-center justify-center text-emerald-700"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {cart.warnings.map((w, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-[13px] text-amber-800"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{w}</span>
              </div>
            ))}

            {/* Bill details */}
            <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3.5 space-y-2 text-[14px]">
              <div className="flex justify-between text-zinc-600">
                <span>Item total</span>
                <span>₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Delivery fee</span>
                <span>{cart.delivery_fee === 0 ? 'FREE' : `₹${cart.delivery_fee}`}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>GST (5%)</span>
                <span>₹{cart.tax}</span>
              </div>
              <div className="flex justify-between text-[16px] font-bold text-zinc-900 pt-2 border-t border-zinc-200">
                <span>To Pay</span>
                <span>₹{cart.total}</span>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-[13px] text-red-700">
                {error}
              </div>
            )}

            {!preview ? (
              <button
                onClick={handlePreview}
                disabled={busy}
                className="w-full brand-btn py-3 rounded-xl text-[14px] font-semibold shadow-sm disabled:opacity-50"
              >
                {busy ? 'Checking safety...' : 'Review & Checkout'}
              </button>
            ) : (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-800 text-[13px] font-semibold">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> Ready to place order
                </div>
                <div className="text-[12px] text-emerald-900/70 font-mono bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 truncate">
                  Confirmation: {preview.confirmation_id}
                </div>
                {preview.requires_high_value_confirm && (
                  <label className="flex items-start gap-2 text-[13px] text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={highValueChecked}
                      onChange={(e) => setHighValueChecked(e.target.checked)}
                      className="mt-1 accent-amber-600"
                    />
                    <span>I confirm this high-value order of ₹{cart.total} (over ₹2,000).</span>
                  </label>
                )}
                <button
                  onClick={handlePlaceOrder}
                  disabled={busy || (preview.requires_high_value_confirm && !highValueChecked)}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[14px] font-semibold text-white transition disabled:opacity-40"
                >
                  {busy ? 'Placing order...' : `Place Order • ₹${cart.total}`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active Order Card */}
      {activeOrder && activeOrder.status !== 'CANCELLED' && (
        <button
          onClick={onViewOrders}
          className="surface-card rounded-2xl p-4 text-left hover:border-orange-300 transition"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[14px] font-bold text-zinc-900 flex items-center gap-2">
              {activeOrder.status === 'DELIVERED' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-pulse" />
              )}
              {activeOrder.status === 'DELIVERED' ? 'Recent Order' : 'Tracking Live'}
            </span>
            <span
              className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full ${
                activeOrder.status === 'DELIVERED'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-orange-100 text-orange-700'
              }`}
            >
              {activeOrder.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="text-[13px] text-zinc-600 truncate">
            {activeOrder.restaurant_name} • ₹{activeOrder.total_amount}
          </p>
        </button>
      )}
    </aside>
  );
};
