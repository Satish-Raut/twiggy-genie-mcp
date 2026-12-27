import React from 'react';
import { CheckCircle2, Clock, MapPin, PackageCheck, XCircle } from 'lucide-react';
import { api, type OrderStatus, type OrderView } from '../api';

const STEPS: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];

interface OrderTrackerProps {
  orders: OrderView[];
  onOrderUpdated: (order: OrderView) => void;
}

export const OrderTracker: React.FC<OrderTrackerProps> = ({ orders, onOrderUpdated }) => {
  const handleCancel = async (orderId: string) => {
    const { order } = await api.cancelOrder(orderId);
    onOrderUpdated(order);
  };

  if (orders.length === 0) {
    return (
      <div className="surface-card rounded-2xl p-12 text-center">
        <div className="w-14 h-14 rounded-2xl bg-zinc-100 mx-auto flex items-center justify-center mb-4 text-zinc-400">
          <PackageCheck className="w-7 h-7" />
        </div>
        <h3 className="font-display text-xl font-bold text-zinc-900">No orders yet</h3>
        <p className="text-[15px] text-zinc-500 mt-1">
          Place an order via Genie Chat or your cart to track it live here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orders.map((order) => {
        const currentIdx = STEPS.indexOf(order.status);
        const isCancelled = order.status === 'CANCELLED';
        const canCancel = order.status === 'PLACED' || order.status === 'ACCEPTED';

        return (
          <div key={order.id} className="surface-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="font-display text-lg font-bold text-zinc-900">{order.restaurant_name}</h3>
                  <span className="text-[12px] font-mono text-zinc-400">{order.id}</span>
                </div>
                <p className="text-[14px] text-zinc-500 flex items-center gap-1.5 mt-1">
                  <MapPin className="w-4 h-4 text-orange-600" /> {order.delivery_address}
                </p>
              </div>
              <div className="text-right">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-semibold ${
                    isCancelled
                      ? 'bg-red-100 text-red-700'
                      : order.status === 'DELIVERED'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-orange-100 text-orange-700'
                  }`}
                >
                  {isCancelled ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                  {order.status.replace(/_/g, ' ')}
                </span>
                <p className="text-[14px] text-zinc-600 mt-1.5 flex items-center justify-end gap-1.5 font-medium">
                  <Clock className="w-4 h-4 text-zinc-400" /> ETA ~{order.eta_minutes} mins • ₹{order.total_amount}
                </p>
              </div>
            </div>

            {!isCancelled && (
              <div className="grid grid-cols-5 gap-2">
                {STEPS.map((step, i) => {
                  const done = currentIdx >= i;
                  return (
                    <div key={step} className="space-y-1.5">
                      <div className={`h-2 rounded-full transition-all duration-500 ${done ? 'bg-orange-500' : 'bg-zinc-200'}`} />
                      <p className={`text-[12px] font-medium text-center ${done ? 'text-zinc-900' : 'text-zinc-400'}`}>
                        {step.replace(/_/g, ' ')}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-100">
              <div className="text-[14px] text-zinc-700 font-medium">
                {order.items.map((i) => `${i.quantity}× ${i.dish_name}`).join(' • ')}
              </div>
              {canCancel && (
                <button
                  onClick={() => handleCancel(order.id)}
                  className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-[13px] font-semibold text-red-700 transition"
                >
                  Cancel order
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
