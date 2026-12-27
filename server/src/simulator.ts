import { EventEmitter } from 'node:events';
import { config } from './config.js';
import { getDb } from './db.js';
import type { OrderStatus, OrderTimelineEntry, OrderView } from './types.js';

export const orderEvents = new EventEmitter();
orderEvents.setMaxListeners(200);

const activeTimers = new Map<string, NodeJS.Timeout[]>();

const STAGES: Array<{ status: OrderStatus; delayMs: number; note: string }> = [
  { status: 'ACCEPTED', delayMs: 5000, note: 'Restaurant accepted your order.' },
  { status: 'PREPARING', delayMs: 12000, note: 'Chefs are preparing your food fresh.' },
  { status: 'OUT_FOR_DELIVERY', delayMs: 22000, note: 'Delivery partner picked up your order.' },
  { status: 'DELIVERED', delayMs: 35000, note: 'Delivered! Enjoy your meal.' },
];

export function cancelOrderSimulation(orderId: string): void {
  const timers = activeTimers.get(orderId);
  if (!timers) return;
  for (const t of timers) clearTimeout(t);
  activeTimers.delete(orderId);
}

export function stopAllSimulations(): void {
  for (const [, timers] of activeTimers) {
    for (const t of timers) clearTimeout(t);
  }
  activeTimers.clear();
}

export function startOrderSimulation(
  orderId: string,
  userId: string,
  getOrder: (userId: string, orderId: string) => OrderView | null,
  fromStatus: OrderStatus = 'PLACED',
): void {
  cancelOrderSimulation(orderId);

  const stageOrder: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  const currentIdx = stageOrder.indexOf(fromStatus);
  const remaining = STAGES.filter((s) => stageOrder.indexOf(s.status) > currentIdx);
  if (remaining.length === 0) return;

  const baseDelay = currentIdx > 0 ? STAGES[Math.min(currentIdx - 1, STAGES.length - 1)].delayMs : 0;
  const timers: NodeJS.Timeout[] = [];

  for (const stage of remaining) {
    const relativeMs = Math.max(500, stage.delayMs - baseDelay);
    const waitMs = Math.max(250, Math.round(relativeMs * config.simulatorSpeed));
    const timer = setTimeout(() => {
      const db = getDb();
      const row = db
        .prepare('SELECT status, timeline_json FROM orders WHERE id = ? AND user_id = ?')
        .get(orderId, userId) as { status: OrderStatus; timeline_json: string } | undefined;

      if (!row || row.status === 'CANCELLED' || row.status === 'DELIVERED') {
        cancelOrderSimulation(orderId);
        return;
      }

      const now = new Date().toISOString();
      const timeline: OrderTimelineEntry[] = JSON.parse(row.timeline_json || '[]');
      timeline.push({ status: stage.status, at: now, note: stage.note });

      db.prepare('UPDATE orders SET status = ?, timeline_json = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        stage.status,
        JSON.stringify(timeline),
        now,
        orderId,
        userId,
      );

      const updated = getOrder(userId, orderId);
      if (updated) {
        orderEvents.emit(`user:${userId}`, { type: 'order_update', order: updated });
      }

      if (stage.status === 'DELIVERED') {
        cancelOrderSimulation(orderId);
      }
    }, waitMs);

    if (typeof timer.unref === 'function') timer.unref();
    timers.push(timer);
  }

  activeTimers.set(orderId, timers);
}

/** Resume any in-flight orders after server restart */
export function resumeInFlightOrders(getOrder: (userId: string, orderId: string) => OrderView | null): number {
  const db = getDb();
  const rows = db
    .prepare("SELECT id, user_id, status FROM orders WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')")
    .all() as Array<{ id: string; user_id: string; status: OrderStatus }>;

  for (const row of rows) {
    startOrderSimulation(row.id, row.user_id, getOrder, row.status);
  }
  return rows.length;
}
