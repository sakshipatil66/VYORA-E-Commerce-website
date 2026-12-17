import type { Order } from '../types';

export const roundCurrency = (amount: number): number =>
  Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100;

export const isDemoUserId = (userId?: string | null): boolean => {
  const normalized = (userId || '').trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized.startsWith('cust-vy-') ||
    normalized.startsWith('qa-cust-') ||
    normalized.startsWith('staff-vy-') ||
    normalized.startsWith('qa-staff-')
  );
};

export const isDemoUserEmail = (email?: string | null): boolean => {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return false;
  return normalized.endsWith('@vyora-staff.example.in') || normalized.endsWith('@vyora.demo');
};

export const isDemoUserRecord = (user: {
  id?: string | null;
  email?: string | null;
}): boolean => isDemoUserId(user.id) || isDemoUserEmail(user.email);

export const isDemoOrderMetadata = (
  payload: Record<string, unknown> | null | undefined
): boolean => {
  if (!payload || typeof payload !== 'object') return false;
  if (payload.demoSeed === true) return true;
  if (
    typeof payload.demoDataset === 'string' &&
    payload.demoDataset.trim().length > 0
  ) {
    return true;
  }
  const demoSeed = payload._demoSeed;
  if (demoSeed && typeof demoSeed === 'object') {
    const marker = demoSeed as Record<string, unknown>;
    if (marker.demoSeed === true) return true;
    if (typeof marker.dataset === 'string' && marker.dataset.trim().length > 0) {
      return true;
    }
  }
  return false;
};

export const isDemoPaymentReference = (reference?: string | null): boolean => {
  const normalized = (reference || '').trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized.startsWith('order_sim_vy_') ||
    normalized.startsWith('order_sim_qa_') ||
    normalized.startsWith('pay_sim_vy_') ||
    normalized.startsWith('pay_sim_qa_') ||
    normalized.startsWith('rfnd_sim_vy_') ||
    normalized.startsWith('rfnd_sim_qa_')
  );
};

export const isDemoOrderId = (orderId?: string | null): boolean => {
  const normalized = (orderId || '').trim().toUpperCase();
  if (!normalized) return false;
  return normalized.startsWith('VY-2026-') || normalized.startsWith('QA-ORD-');
};

export interface DemoOrderClassificationInput {
  order: Order & { _demoSeed?: unknown; demoSeed?: unknown; demoDataset?: unknown };
  userId?: string | null;
  userEmail?: string | null;
  demoPaymentIntentOrderIds?: ReadonlySet<string>;
  demoUserIds?: ReadonlySet<string>;
}

/**
 * Classifies an order as demo/test seed data vs genuine customer commerce.
 *
 * Priority relies on explicit DB/JSON metadata (`_demoSeed`, demo `payment_intents`
 * or `order_sim_vy_` / `pay_sim_vy_` references, and demo user relations) before
 * falling back to seeded ID prefixes (`VY-2026-*`, `QA-ORD-*`).
 *
 * Real customer checkout orders executed under Razorpay TEST mode (`VYO-*`,
 * `order_sim_<uuid>`, `pay_sim_<uuid>`, without `_demoSeed` and not owned by
 * a demo user) remain classified as GENUINE.
 */
export const isDemoOrderRecord = (input: DemoOrderClassificationInput): boolean => {
  const { order, userId, userEmail, demoPaymentIntentOrderIds, demoUserIds } = input;
  if (isDemoOrderMetadata(order as unknown as Record<string, unknown>)) {
    return true;
  }
  if (order.id && demoPaymentIntentOrderIds?.has(order.id)) {
    return true;
  }
  if (
    isDemoPaymentReference(order.paymentOrderId) ||
    isDemoPaymentReference(order.paymentId)
  ) {
    return true;
  }
  if (userId && (demoUserIds?.has(userId) || isDemoUserId(userId))) {
    return true;
  }
  if (isDemoUserEmail(userEmail)) {
    return true;
  }
  if (isDemoOrderId(order.id)) {
    return true;
  }
  return false;
};

export const isDemoRefundId = (refundId?: string | null): boolean => {
  const normalized = (refundId || '').trim().toUpperCase();
  if (!normalized) return false;
  return normalized.startsWith('REF-2026-01') || normalized.startsWith('REF-QA-');
};

export const isDemoRefundRecord = (
  refund: {
    id?: string | null;
    order_id?: string | null;
    user_id?: string | null;
    payment_id?: string | null;
    gateway_refund_id?: string | null;
    idempotency_key?: string | null;
  },
  context: {
    demoOrderIds: ReadonlySet<string>;
    demoUserIds: ReadonlySet<string>;
  }
): boolean => {
  if (refund.order_id && context.demoOrderIds.has(refund.order_id)) {
    return true;
  }
  if (
    refund.user_id &&
    (context.demoUserIds.has(refund.user_id) || isDemoUserId(refund.user_id))
  ) {
    return true;
  }
  if (
    isDemoPaymentReference(refund.payment_id) ||
    isDemoPaymentReference(refund.gateway_refund_id)
  ) {
    return true;
  }
  const idempotency = (refund.idempotency_key || '').trim().toLowerCase();
  if (
    idempotency.startsWith('vy-refund-idem-') ||
    idempotency.startsWith('qa-refund-idem-')
  ) {
    return true;
  }
  return isDemoOrderId(refund.order_id) || isDemoRefundId(refund.id);
};

export const isDemoCouponUsageId = (usageId?: string | null): boolean => {
  const normalized = (usageId || '').trim().toLowerCase();
  if (!normalized) return false;
  return normalized.startsWith('cu-vy-2026-') || normalized.startsWith('cu-qa-');
};

export const isDemoCouponUsageRecord = (
  usage: {
    id?: string | null;
    order_id?: string | null;
    user_id?: string | null;
    customer_email?: string | null;
  },
  context: {
    demoOrderIds: ReadonlySet<string>;
    demoUserIds: ReadonlySet<string>;
  }
): boolean => {
  if (usage.order_id && context.demoOrderIds.has(usage.order_id)) {
    return true;
  }
  if (
    usage.user_id &&
    (context.demoUserIds.has(usage.user_id) || isDemoUserId(usage.user_id))
  ) {
    return true;
  }
  if (isDemoUserEmail(usage.customer_email)) {
    return true;
  }
  return isDemoOrderId(usage.order_id) || isDemoCouponUsageId(usage.id);
};

export const isDemoInsightSnapshotRecord = (snapshot: {
  id?: string | null;
  created_by?: string | null;
  createdBy?: string | null;
  metrics?: unknown;
}): boolean => {
  if (
    snapshot.metrics &&
    typeof snapshot.metrics === 'object' &&
    isDemoOrderMetadata(snapshot.metrics as Record<string, unknown>)
  ) {
    return true;
  }
  const actor = snapshot.created_by ?? snapshot.createdBy;
  if (isDemoUserId(actor) || isDemoUserEmail(actor)) {
    return true;
  }
  const id = (snapshot.id || '').trim().toLowerCase();
  return id.startsWith('snap-vy-') || id.startsWith('snap-qa-');
};
