import assert from 'node:assert/strict';
import { randomBytes, randomUUID, scrypt as scryptCallback } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);

const projectRoot = resolve(import.meta.dirname, '..');
const isolatedRoot = resolve(projectRoot, 'data', 'isolated-test');
const rawDbPath = process.env.DATABASE_PATH?.trim();

if (process.env.VYORA_TEST_MODE !== '1') {
  console.error('Refusing to seed: VYORA_TEST_MODE must be set to "1".');
  process.exit(1);
}
if (!rawDbPath) {
  console.error('Refusing to seed: DATABASE_PATH must point to an isolated test SQLite database.');
  process.exit(1);
}

const resolvedDbPath = resolve(projectRoot, rawDbPath);
if (!resolvedDbPath.startsWith(`${isolatedRoot}${sep}`)) {
  console.error(`Refusing to seed outside ${isolatedRoot}: ${resolvedDbPath}`);
  process.exit(1);
}
if (resolvedDbPath.endsWith(`${sep}vyora.sqlite`)) {
  console.error('Refusing to seed vyora.sqlite.');
  process.exit(1);
}

mkdirSync(isolatedRoot, { recursive: true });
const db = new DatabaseSync(resolvedDbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');

const hashPassword = async (password) => {
  const salt = randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
};

const isoDaysAgo = (days, hourOffset = 10) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hourOffset, 15, 0, 0);
  return d.toISOString();
};

const products = db
  .prepare('SELECT id, category, name, price, stock, sku, low_stock_threshold, data_json FROM products')
  .all();

assert(products.length > 0, 'Isolated DB has no products. Start server once with VYORA_TEST_MODE=1 first.');

const parseProduct = (row) => JSON.parse(row.data_json);
const p0 = products[0];
const p1 = products[Math.min(1, products.length - 1)];
const p2 = products[Math.min(2, products.length - 1)];
const p3 = products[Math.min(3, products.length - 1)];
const p4 = products[Math.min(4, products.length - 1)];

const prodMeta = (row) => {
  const parsed = parseProduct(row);
  return {
    productId: row.id,
    product: parsed,
    unitPrice: Number(parsed.discountPrice || row.price || 1999)
  };
};

const customerPassHash = await hashPassword('VyoraCust@2026');
const staffPassHash = await hashPassword('VyoraStaff@2026');

const customers = [
  {
    id: 'qa-cust-ananya',
    name: 'Ananya Deshmukh',
    email: 'ananya.qa@vyora.invalid',
    phone: '9822011221',
    tier: 'Platinum',
    points: 1840,
    createdAt: isoDaysAgo(26),
    addresses: [
      {
        id: 'addr-ananya-1',
        fullName: 'Ananya Deshmukh',
        phone: '9822011221',
        pincode: '411004',
        city: 'Pune',
        state: 'Maharashtra',
        street: '14B Bhandarkar Road, Deccan Gymkhana',
        landmark: 'Near Goodluck Chowk',
        type: 'Home',
        isDefault: true
      },
      {
        id: 'addr-ananya-2',
        fullName: 'Ananya Deshmukh',
        phone: '9822011221',
        pincode: '400001',
        city: 'Mumbai',
        state: 'Maharashtra',
        street: 'Suite 402, Ballard Estate Atelier',
        landmark: 'Fort',
        type: 'Work',
        isDefault: false
      }
    ]
  },
  {
    id: 'qa-cust-kavya',
    name: 'Kavya Iyer',
    email: 'kavya.qa@vyora.invalid',
    phone: '9840033441',
    tier: 'Platinum',
    points: 2450,
    createdAt: isoDaysAgo(22),
    addresses: [
      {
        id: 'addr-kavya-1',
        fullName: 'Kavya Iyer',
        phone: '9840033441',
        pincode: '600004',
        city: 'Chennai',
        state: 'Tamil Nadu',
        street: '28 Poes Garden Main Road',
        landmark: 'Mylapore',
        type: 'Home',
        isDefault: true
      }
    ]
  },
  {
    id: 'qa-cust-rohan',
    name: 'Rohan Kulkarni',
    email: 'rohan.qa@vyora.invalid',
    phone: '9881055662',
    tier: 'Gold',
    points: 920,
    createdAt: isoDaysAgo(18),
    addresses: [
      {
        id: 'addr-rohan-1',
        fullName: 'Rohan Kulkarni',
        phone: '9881055662',
        pincode: '560001',
        city: 'Bengaluru',
        state: 'Karnataka',
        street: '92 Lavelle Road',
        landmark: 'Near Cubbon Park',
        type: 'Home',
        isDefault: true
      }
    ]
  },
  {
    id: 'qa-cust-meera',
    name: 'Meera Nair',
    email: 'meera.qa@vyora.invalid',
    phone: '9845077883',
    tier: 'Gold',
    points: 640,
    createdAt: isoDaysAgo(12),
    addresses: [
      {
        id: 'addr-meera-1',
        fullName: 'Meera Nair',
        phone: '9845077883',
        pincode: '682016',
        city: 'Kochi',
        state: 'Kerala',
        street: '19 Panampilly Nagar Avenue',
        landmark: 'South Bridge',
        type: 'Home',
        isDefault: true
      }
    ]
  },
  {
    id: 'qa-cust-vikram',
    name: 'Vikramaditya Rao',
    email: 'vikram.qa@vyora.invalid',
    phone: '9811099004',
    tier: 'Silver',
    points: 290,
    createdAt: isoDaysAgo(7),
    addresses: [
      {
        id: 'addr-vikram-1',
        fullName: 'Vikramaditya Rao',
        phone: '9811099004',
        pincode: '110003',
        city: 'New Delhi',
        state: 'Delhi',
        street: '45 Golf Links Enclave',
        landmark: 'Khan Market',
        type: 'Home',
        isDefault: true
      }
    ]
  }
];

const upsertCustomer = db.prepare(`
  INSERT INTO users (id, name, email, phone, password_hash, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at, last_login_at)
  VALUES (?, ?, ?, ?, ?, 'customer', ?, ?, ?, 1, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    club_tier = excluded.club_tier,
    club_points = excluded.club_points,
    addresses_json = excluded.addresses_json,
    updated_at = excluded.updated_at
`);

for (const cust of customers) {
  upsertCustomer.run(
    cust.id,
    cust.name,
    cust.email,
    cust.phone,
    customerPassHash,
    cust.tier,
    cust.points,
    JSON.stringify(cust.addresses),
    cust.createdAt,
    isoDaysAgo(0),
    isoDaysAgo(1)
  );
}

const staffProfiles = [
  {
    id: 'qa-staff-priya',
    name: 'Priya Sharma',
    email: 'priya.orders.qa@vyora.invalid',
    phone: '9920011001',
    staffRole: 'order_manager',
    permissions: ['view_overview', 'manage_orders', 'manage_shipping', 'manage_returns', 'manage_refunds', 'manage_customers', 'manage_contact', 'manage_notifications']
  },
  {
    id: 'qa-staff-arjun',
    name: 'Arjun Mehta',
    email: 'arjun.inventory.qa@vyora.invalid',
    phone: '9920011002',
    staffRole: 'inventory_manager',
    permissions: ['view_overview', 'manage_products', 'manage_inventory', 'manage_returns', 'view_reports', 'manage_notifications']
  },
  {
    id: 'qa-staff-neha',
    name: 'Neha Joshi',
    email: 'neha.support.qa@vyora.invalid',
    phone: '9920011003',
    staffRole: 'customer_support',
    permissions: ['view_overview', 'manage_orders', 'manage_customers', 'manage_returns', 'manage_reviews', 'manage_contact', 'manage_notifications']
  },
  {
    id: 'qa-staff-kabir',
    name: 'Kabir Verma',
    email: 'kabir.content.qa@vyora.invalid',
    phone: '9920011004',
    staffRole: 'content_manager',
    permissions: ['view_overview', 'manage_cms', 'manage_banners', 'manage_media', 'manage_seo', 'view_reports']
  },
  {
    id: 'qa-staff-devika',
    name: 'Devika Menon',
    email: 'devika.analyst.qa@vyora.invalid',
    phone: '9920011005',
    staffRole: 'analyst',
    permissions: ['view_overview', 'view_reports', 'view_advanced_analytics']
  }
];

const upsertStaff = db.prepare(`
  INSERT INTO users (id, name, email, phone, password_hash, role, staff_role, permissions_json, club_tier, addresses_json, is_active, created_at, updated_at, last_login_at)
  VALUES (?, ?, ?, ?, ?, 'admin', ?, ?, 'Silver', '[]', 1, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    staff_role = excluded.staff_role,
    permissions_json = excluded.permissions_json,
    updated_at = excluded.updated_at
`);

for (const st of staffProfiles) {
  upsertStaff.run(
    st.id,
    st.name,
    st.email,
    st.phone,
    staffPassHash,
    st.staffRole,
    JSON.stringify(st.permissions),
    isoDaysAgo(20),
    isoDaysAgo(0),
    isoDaysAgo(1)
  );
}

// Low-stock thresholds & controlled stock highlights on two products
db.prepare('UPDATE products SET stock = 4, low_stock_threshold = 8, updated_at = ? WHERE id = ?').run(isoDaysAgo(1), p3.id);
db.prepare('UPDATE products SET stock = 2, low_stock_threshold = 6, updated_at = ? WHERE id = ?').run(isoDaysAgo(1), p4.id);

// Abandoned carts & wishlists for Insights
db.prepare('INSERT OR IGNORE INTO cart_items (user_id, item_id, product_id, quantity) VALUES (?, ?, ?, ?)').run('qa-cust-rohan', `${p1.id}-Free-Gold`, p1.id, 1);
db.prepare('INSERT OR IGNORE INTO cart_items (user_id, item_id, product_id, quantity) VALUES (?, ?, ?, ?)').run('qa-cust-meera', `${p2.id}-M-Wine`, p2.id, 2);
db.prepare('INSERT OR IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('qa-cust-ananya', p0.id);
db.prepare('INSERT OR IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('qa-cust-ananya', p2.id);
db.prepare('INSERT OR IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('qa-cust-kavya', p1.id);
db.prepare('INSERT OR IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('qa-cust-rohan', p3.id);

// Seed coupons if missing
const couponRows = [
  {
    code: 'VYORA15',
    description: '15% Atelier Privilege on Orders ₹4,999+',
    discountPercent: 15,
    maxDiscount: 3500,
    minOrderValue: 4999,
    validCategory: 'all',
    isActive: true
  },
  {
    code: 'ROYAL20',
    description: '20% Heritage Couture Celebration',
    discountPercent: 20,
    maxDiscount: 5000,
    minOrderValue: 7500,
    validCategory: 'all',
    isActive: true
  }
];
for (const coupon of couponRows) {
  db.prepare(`
    INSERT OR IGNORE INTO coupons (code, data_json, is_active, usage_limit, per_user_limit, used_count, created_at, updated_at)
    VALUES (?, ?, ?, 500, 5, 4, ?, ?)
  `).run(coupon.code, JSON.stringify(coupon), coupon.isActive ? 1 : 0, isoDaysAgo(30), isoDaysAgo(0));
}

// Seed orders across statuses
const qaOrders = [
  {
    id: 'VY-2026-9001',
    user: customers[0],
    status: 'delivered',
    paymentMethod: 'UPI',
    couponCode: 'VYORA15',
    discountAmount: 1200,
    daysAgo: 5,
    items: [{ ...prodMeta(p0), quantity: 1, selectedSize: 'Free', selectedColor: 'Royal Maroon' }],
    courierName: 'BlueDart Express',
    trackingNumber: 'BD-884120934IN',
    shipmentStatus: 'delivered',
    deliveredDaysAgo: 2
  },
  {
    id: 'VY-2026-9002',
    user: customers[1],
    status: 'delivered',
    paymentMethod: 'COD',
    couponCode: 'ROYAL20',
    discountAmount: 1800,
    daysAgo: 8,
    items: [{ ...prodMeta(p1), quantity: 2 }],
    courierName: 'Delhivery Couture',
    trackingNumber: 'DL-492018312IN',
    shipmentStatus: 'delivered',
    deliveredDaysAgo: 3
  },
  {
    id: 'VY-2026-9003',
    user: customers[2],
    status: 'out_for_delivery',
    paymentMethod: 'Card',
    discountAmount: 0,
    daysAgo: 3,
    items: [{ ...prodMeta(p2), quantity: 1 }],
    courierName: 'BlueDart Express',
    trackingNumber: 'BD-902117400IN',
    shipmentStatus: 'out_for_delivery'
  },
  {
    id: 'VY-2026-9004',
    user: customers[0],
    status: 'shipped',
    paymentMethod: 'Netbanking',
    couponCode: 'VYORA15',
    discountAmount: 900,
    daysAgo: 2,
    items: [{ ...prodMeta(p3), quantity: 1 }],
    courierName: 'DTDC Priority',
    trackingNumber: 'DT-771204881IN',
    shipmentStatus: 'in_transit'
  },
  {
    id: 'VY-2026-9005',
    user: customers[3],
    status: 'packed',
    paymentMethod: 'UPI',
    discountAmount: 0,
    daysAgo: 1,
    items: [{ ...prodMeta(p4), quantity: 1 }],
    courierName: 'BlueDart Express',
    trackingNumber: 'BD-PENDING-9005',
    shipmentStatus: 'packed'
  },
  {
    id: 'VY-2026-9006',
    user: customers[1],
    status: 'placed',
    paymentMethod: 'COD',
    discountAmount: 0,
    daysAgo: 0,
    items: [{ ...prodMeta(p0), quantity: 1 }],
    shipmentStatus: 'pending'
  },
  {
    id: 'VY-2026-9007',
    user: customers[4],
    status: 'cancelled',
    paymentMethod: 'COD',
    discountAmount: 0,
    daysAgo: 6,
    items: [{ ...prodMeta(p2), quantity: 1 }],
    shipmentStatus: 'cancelled'
  }
];

const upsertOrder = db.prepare(`
  INSERT INTO orders (id, user_id, status, data_json, created_at)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET status = excluded.status, data_json = excluded.data_json
`);

for (const ord of qaOrders) {
  const createdAt = isoDaysAgo(ord.daysAgo, 11);
  const subtotal = ord.items.reduce((s, item) => s + item.unitPrice * item.quantity, 0);
  const totalAmount = Math.max(499, subtotal - (ord.discountAmount || 0));
  const address = ord.user.addresses[0];
  const deliveredAt = ord.deliveredDaysAgo !== undefined ? isoDaysAgo(ord.deliveredDaysAgo, 15) : undefined;
  const orderObj = {
    id: ord.id,
    userId: ord.user.id,
    customerName: ord.user.name,
    customerEmail: ord.user.email,
    customerPhone: ord.user.phone,
    items: ord.items.map((item) => ({
      id: `${item.productId}-${ord.id}`,
      productId: item.productId,
      product: item.product,
      quantity: item.quantity
    })),
    totalAmount,
    subtotal,
    discountAmount: ord.discountAmount || 0,
    couponCode: ord.couponCode,
    shippingCost: 0,
    status: ord.status,
    paymentMethod: ord.paymentMethod,
    paymentStatus: ord.status === 'cancelled' ? 'cancelled' : ord.paymentMethod === 'COD' ? 'cod_pending' : 'paid',
    shippingAddress: address,
    billingAddress: address,
    deliverySpeed: 'express',
    createdAt,
    deliveredAt,
    estimatedDeliveryDate: isoDaysAgo(Math.max(0, ord.daysAgo - 3)).slice(0, 10),
    courierName: ord.courierName,
    trackingNumber: ord.trackingNumber,
    statusHistory: [
      { status: 'placed', timestamp: createdAt, note: 'Order confirmed at VYORA Atelier', updatedBy: 'System' },
      ...(ord.status !== 'placed'
        ? [{ status: ord.status, timestamp: deliveredAt || isoDaysAgo(Math.max(0, ord.daysAgo - 1), 14), note: `Order status updated to ${ord.status}`, updatedBy: 'Priya Sharma' }]
        : [])
    ],
    shipment: {
      courierName: ord.courierName || '',
      trackingNumber: ord.trackingNumber || '',
      shipmentStatus: ord.shipmentStatus,
      dispatchDate: ord.daysAgo >= 2 && ord.status !== 'cancelled' ? isoDaysAgo(ord.daysAgo - 1).slice(0, 10) : '',
      estimatedDeliveryDate: isoDaysAgo(Math.max(0, ord.daysAgo - 3)).slice(0, 10),
      actualDeliveryDate: deliveredAt ? deliveredAt.slice(0, 10) : '',
      deliveredDate: deliveredAt ? deliveredAt.slice(0, 10) : '',
      notes: 'Insured white-glove atelier courier dispatch'
    }
  };
  upsertOrder.run(ord.id, ord.user.id, ord.status, JSON.stringify(orderObj), createdAt);

  if (ord.courierName) {
    db.prepare(`
      INSERT OR IGNORE INTO shipment_history (
        id, order_id, shipment_status, courier_name, tracking_number, dispatch_date, estimated_delivery_date, actual_delivery_date, notes, updated_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `ship-hist-${ord.id}`,
      ord.id,
      ord.shipmentStatus,
      ord.courierName,
      ord.trackingNumber || '',
      orderObj.shipment.dispatchDate,
      orderObj.shipment.estimatedDeliveryDate,
      orderObj.shipment.actualDeliveryDate,
      'Hub scan recorded cleanly in QA isolation environment',
      'Priya Sharma',
      deliveredAt || createdAt
    );
  }

  if (ord.couponCode) {
    db.prepare(`
      INSERT OR IGNORE INTO coupon_usages (id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(`cu-${ord.id}`, ord.couponCode, ord.id, ord.user.id, ord.user.name, ord.user.email, ord.discountAmount, totalAmount, createdAt);
  }
}

// Cancellation Requests
db.prepare(`
  INSERT OR IGNORE INTO order_cancellation_requests (id, order_id, user_id, reason, status, admin_note, created_at, updated_at)
  VALUES (?, ?, ?, ?, 'pending', '', ?, ?)
`).run('cancel-qa-9005', 'VY-2026-9005', 'qa-cust-meera', 'Need to update recipient address for wedding travel dates.', isoDaysAgo(0, 9), isoDaysAgo(0, 9));

db.prepare(`
  INSERT OR IGNORE INTO order_cancellation_requests (id, order_id, user_id, reason, status, admin_note, created_at, updated_at)
  VALUES (?, ?, ?, ?, 'approved', 'Approved prior to atelier dispatch', ?, ?)
`).run('cancel-qa-9007', 'VY-2026-9007', 'qa-cust-vikram', 'Requested alternative gift shade.', isoDaysAgo(6, 10), isoDaysAgo(6, 12));

// Return Requests & Return Items
const ret1Amount = prodMeta(p1).unitPrice;
db.prepare(`
  INSERT OR IGNORE INTO return_requests (
    id, order_id, user_id, status, reason, description, admin_notes,
    return_window_days, delivered_at, eligible_until, estimated_refund_amount, refunded_amount,
    timeline_json, created_at, updated_at, approved_at, received_at, inspected_at
  ) VALUES (?, ?, ?, 'inspected', 'size_fit', ?, ?, 7, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
`).run(
  'RET-QA-2026-01',
  'VY-2026-9002',
  'qa-cust-kavya',
  'Requesting exchange/refund as heirloom bangle size ran slightly snug.',
  'Seal verified intact during QA inspection.',
  isoDaysAgo(3),
  isoDaysAgo(-4),
  ret1Amount,
  JSON.stringify([
    { status: 'requested', timestamp: isoDaysAgo(2, 10), note: 'Customer requested return', updatedBy: 'Kavya Iyer' },
    { status: 'approved', timestamp: isoDaysAgo(2, 13), note: 'Pickup scheduled via Delhivery', updatedBy: 'Priya Sharma' },
    { status: 'inspected', timestamp: isoDaysAgo(1, 16), note: 'Unworn & packaging intact — restockable', updatedBy: 'Arjun Mehta' }
  ]),
  isoDaysAgo(2, 10),
  isoDaysAgo(1, 16),
  isoDaysAgo(2, 13),
  isoDaysAgo(1, 12),
  isoDaysAgo(1, 16)
);

db.prepare(`
  INSERT OR IGNORE INTO return_items (
    id, return_id, order_id, product_id, product_name, sku, unit_price,
    ordered_quantity, requested_quantity, received_quantity, restockable_quantity, damaged_quantity,
    inspection_status, restocked, restocked_at, inspected_by
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 2, 1, 1, 1, 0, 'passed', 1, ?, 'Arjun Mehta')
`).run('RI-QA-01', 'RET-QA-2026-01', 'VY-2026-9002', p1.id, p1.name, p1.sku || '', ret1Amount, isoDaysAgo(1, 16));

const ret2Amount = prodMeta(p0).unitPrice;
db.prepare(`
  INSERT OR IGNORE INTO return_requests (
    id, order_id, user_id, status, reason, description, admin_notes,
    return_window_days, delivered_at, eligible_until, estimated_refund_amount, refunded_amount,
    timeline_json, created_at, updated_at
  ) VALUES (?, ?, ?, 'requested', 'damaged_product', ?, '', 7, ?, ?, ?, 0, ?, ?, ?)
`).run(
  'RET-QA-2026-02',
  'VY-2026-9001',
  'qa-cust-ananya',
  'Outer velvet presentation clasp arrived with a minor transit dent; creation itself is lovely.',
  isoDaysAgo(2),
  isoDaysAgo(-5),
  ret2Amount,
  JSON.stringify([{ status: 'requested', timestamp: isoDaysAgo(1, 9), note: 'Return request logged', updatedBy: 'Ananya Deshmukh' }]),
  isoDaysAgo(1, 9),
  isoDaysAgo(1, 9)
);

db.prepare(`
  INSERT OR IGNORE INTO return_items (
    id, return_id, order_id, product_id, product_name, sku, unit_price,
    ordered_quantity, requested_quantity, received_quantity, restockable_quantity, damaged_quantity,
    inspection_status
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 0, 0, 0, 'pending_inspection')
`).run('RI-QA-02', 'RET-QA-2026-02', 'VY-2026-9001', p0.id, p0.name, p0.sku || '', ret2Amount);

// QA Manual Refunds only (never inventing fake live Razorpay settlements)
db.prepare(`
  INSERT OR IGNORE INTO refund_records (
    id, order_id, return_id, user_id, method, status, amount, currency,
    payment_id, gateway_refund_id, gateway_status, reference_id, idempotency_key,
    notes, processed_by, created_at, updated_at, completed_at
  ) VALUES (?, ?, ?, ?, 'upi_manual', 'pending_manual', ?, 'INR', '', '', '', 'QA-MANUAL-REF-9002', ?, ?, ?, ?, ?, NULL)
`).run(
  'REF-QA-01',
  'VY-2026-9002',
  'RET-QA-2026-01',
  'qa-cust-kavya',
  ret1Amount,
  'qa-seed-refund-01',
  'COD return awaiting manual UPI NEFT settlement confirmation',
  'Priya Sharma',
  isoDaysAgo(1, 17),
  isoDaysAgo(1, 17)
);

db.prepare(`
  INSERT OR IGNORE INTO refund_records (
    id, order_id, return_id, user_id, method, status, amount, currency,
    payment_id, gateway_refund_id, gateway_status, reference_id, idempotency_key,
    notes, processed_by, created_at, updated_at, completed_at
  ) VALUES (?, ?, NULL, ?, 'manual_bank_transfer', 'manually_completed', 1200, 'INR', '', '', '', 'QA-NEFT-SEED-9007', ?, ?, ?, ?, ?, ?)
`).run(
  'REF-QA-02',
  'VY-2026-9007',
  'qa-cust-vikram',
  'qa-seed-refund-02',
  'Isolated QA manual adjustment test record (non-live)',
  'Priya Sharma',
  isoDaysAgo(5, 14),
  isoDaysAgo(4, 11),
  isoDaysAgo(4, 11)
);

// Product Reviews across all 4 moderation states
const qaReviews = [
  {
    id: 'rev-qa-01',
    productId: p0.id,
    userId: 'qa-cust-ananya',
    userName: 'Ananya Deshmukh',
    userCity: 'Pune, Maharashtra',
    rating: 5,
    title: 'Heirloom silk sheen & museum-grade zari detailing',
    comment: 'Wore this to an evening sangeet in Pune and the drape looked extraordinary under warm chandelier light. Arrived in protective muslin with authenticity seal.',
    verified: 1,
    helpful: 14,
    status: 'approved',
    note: 'Verified delivered order patron',
    daysAgo: 2
  },
  {
    id: 'rev-qa-02',
    productId: p1.id,
    userId: 'qa-cust-kavya',
    userName: 'Kavya Iyer',
    userCity: 'Chennai, Tamil Nadu',
    rating: 5,
    title: 'Exquisite craftsmanship, regal weight and clasp finish',
    comment: 'The meenakari reverse detailing and secure clasp make this feel truly artisanal. Packaging in Chennai arrived untouched.',
    verified: 1,
    helpful: 9,
    status: 'approved',
    note: '',
    daysAgo: 3
  },
  {
    id: 'rev-qa-03',
    productId: p2.id,
    userId: 'qa-cust-rohan',
    userName: 'Rohan Kulkarni',
    userCity: 'Bengaluru, Karnataka',
    rating: 4,
    title: 'Rich tonal warmth and swift concierge updates',
    comment: 'Gifted for an anniversary in Bengaluru. Finishing is refined and the gift wrap note card felt genuinely bespoke.',
    verified: 0,
    helpful: 3,
    status: 'pending',
    note: '',
    daysAgo: 1
  },
  {
    id: 'rev-qa-04',
    productId: p3.id,
    userId: 'qa-cust-meera',
    userName: 'Meera Nair',
    userCity: 'Kochi, Kerala',
    rating: 5,
    title: 'Subtle aroma and luminous texture from day one',
    comment: 'Gentle botanical formulation packaged cleanly in amber glass. Ideal for humid coastal weather in Kochi.',
    verified: 0,
    helpful: 5,
    status: 'pending',
    note: 'Awaiting concierge check',
    daysAgo: 0
  },
  {
    id: 'rev-qa-05',
    productId: p4.id,
    userId: 'qa-cust-vikram',
    userName: 'Vikramaditya Rao',
    userCity: 'New Delhi, Delhi',
    rating: 2,
    title: 'Box scuffed in transit before gifting',
    comment: 'Creation inside was fine but outer courier box arrived scuffed, so paused before deciding.',
    verified: 0,
    helpful: 0,
    status: 'hidden',
    note: 'Hidden while customer support replaces presentation sleeve',
    daysAgo: 4
  },
  {
    id: 'rev-qa-06',
    productId: p0.id,
    userId: null,
    userName: 'Guest Collector',
    userCity: 'Jaipur, Rajasthan',
    rating: 3,
    title: 'Promotional link test entry',
    comment: 'Review withheld automatically because promotional spam URLs are disallowed.',
    verified: 0,
    helpful: 0,
    status: 'rejected',
    note: 'Rejected during editorial guideline screen',
    daysAgo: 5
  }
];

for (const rev of qaReviews) {
  const ts = isoDaysAgo(rev.daysAgo, 14);
  db.prepare(`
    INSERT OR IGNORE INTO product_reviews (
      id, product_id, user_id, user_name, user_city, rating, title, comment,
      verified_purchase, helpful_count, status, admin_note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    rev.id,
    rev.productId,
    rev.userId,
    rev.userName,
    rev.userCity,
    rev.rating,
    rev.title,
    rev.comment,
    rev.verified,
    rev.helpful,
    rev.status,
    rev.note,
    ts,
    ts
  );
}

// Inventory Logs
const invEntries = [
  { id: 'inv-qa-1', prod: p0, prev: 24, adj: -1, next: 23, reason: 'order_sale', note: 'Order #VY-2026-9001', days: 5 },
  { id: 'inv-qa-2', prod: p3, prev: 12, adj: -8, next: 4, reason: 'audit_correction', note: 'Atelier boutique display allocation', days: 2 },
  { id: 'inv-qa-3', prod: p4, prev: 10, adj: -8, next: 2, reason: 'damaged_writeoff', note: 'Quality control reserve adjustment', days: 1 },
  { id: 'inv-qa-4', prod: p1, prev: 19, adj: 1, next: 20, reason: 'return_restock', note: 'Return RET-QA-2026-01 passed inspection', days: 1 }
];
for (const entry of invEntries) {
  db.prepare(`
    INSERT OR IGNORE INTO inventory_logs (
      id, product_id, sku, product_name, previous_quantity, adjusted_quantity, new_quantity, reason, note, admin_id, admin_name, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'qa-staff-arjun', 'Arjun Mehta', ?)
  `).run(entry.id, entry.prod.id, entry.prod.sku || '', entry.prod.name, entry.prev, entry.adj, entry.next, entry.reason, entry.note, isoDaysAgo(entry.days));
}

// Loyalty Ledger
const loyaltyEntries = [
  { id: 'loy-qa-1', userId: 'qa-cust-ananya', delta: 450, balance: 1840, reason: 'order_reward', note: 'VY-2026-9001 couture bonus points', days: 5 },
  { id: 'loy-qa-2', userId: 'qa-cust-kavya', delta: 600, balance: 2450, reason: 'tier_upgrade', note: 'Platinum Inner Circle welcome privilege', days: 7 },
  { id: 'loy-qa-3', userId: 'qa-cust-rohan', delta: 220, balance: 920, reason: 'concierge_bonus', note: 'Bengaluru Diwali showcase bonus', days: 3 }
];
for (const loy of loyaltyEntries) {
  db.prepare(`
    INSERT OR IGNORE INTO loyalty_ledger (id, user_id, delta, balance_after, reason, note, actor_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'qa-staff-priya', ?)
  `).run(loy.id, loy.userId, loy.delta, loy.balance, loy.reason, loy.note, isoDaysAgo(loy.days));
}

// Contact Inquiries
const inquiries = [
  {
    id: 'inq-qa-1',
    name: 'Ananya Deshmukh',
    email: 'ananya.qa@vyora.invalid',
    subject: 'Custom blouse tailoring consultation for wedding trousseau',
    message: 'Would like guidance on matching brocade drape measurements for order VY-2026-9001.',
    status: 'new',
    days: 0
  },
  {
    id: 'inq-qa-2',
    name: 'Rohan Kulkarni',
    email: 'rohan.qa@vyora.invalid',
    subject: 'Bespoke corporate Diwali brass hampers (25 units)',
    message: 'Checking lead time and monogramming options for Bengaluru leadership gifts.',
    status: 'in_progress',
    days: 2
  },
  {
    id: 'inq-qa-3',
    name: 'Kavya Iyer',
    email: 'kavya.qa@vyora.invalid',
    subject: 'Authenticity certificate copy request',
    message: 'Kindly confirm certificate number for Chennai delivery.',
    status: 'resolved',
    days: 4
  }
];
for (const inq of inquiries) {
  db.prepare(`
    INSERT OR IGNORE INTO contact_inquiries (id, name, email, subject, message, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(inq.id, inq.name, inq.email, inq.subject, inq.message, inq.status, isoDaysAgo(inq.days));
}

// Insight Snapshots
db.prepare(`
  INSERT OR IGNORE INTO insight_snapshots (id, granularity, metrics_json, created_by, created_at)
  VALUES (?, 'weekly', ?, 'devika.analyst.qa@vyora.invalid', ?)
`).run(
  'snap-qa-weekly-1',
  JSON.stringify({
    grossMerchandiseValue: 64890,
    repeatCustomerRate: 40,
    abandonedCartValue: 18450,
    topCategory: 'ethnic-fashion'
  }),
  isoDaysAgo(1)
);

// Audit Logs & CMS Publication History
const auditSeed = [
  { id: 'aud-qa-1', actorId: 'qa-staff-priya', actorName: 'Priya Sharma', actorRole: 'order_manager', action: 'shipment.updated', entity: 'order', targetId: 'VY-2026-9001', days: 2 },
  { id: 'aud-qa-2', actorId: 'qa-staff-arjun', actorName: 'Arjun Mehta', actorRole: 'inventory_manager', action: 'inventory.adjusted', entity: 'product', targetId: p3.id, days: 2 },
  { id: 'aud-qa-3', actorId: 'qa-staff-neha', actorName: 'Neha Joshi', actorRole: 'customer_support', action: 'review.moderated', entity: 'product_review', targetId: 'rev-qa-05', days: 1 },
  { id: 'aud-qa-4', actorId: 'qa-staff-kabir', actorName: 'Kabir Verma', actorRole: 'content_manager', action: 'publish', entity: 'store_content', targetId: 'store_content', days: 1 }
];
for (const log of auditSeed) {
  db.prepare(`
    INSERT OR IGNORE INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_entity, target_id, metadata_json, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, '127.0.0.1', ?)
  `).run(log.id, log.actorId, log.actorName, log.actorRole, log.action, log.entity, log.targetId, JSON.stringify({ qaSeeded: true }), isoDaysAgo(log.days));
}

db.prepare(`
  INSERT OR IGNORE INTO cms_publication_history (id, content_key, action, snapshot_json, actor_id, created_at)
  VALUES (?, 'store_content', 'publish', ?, 'qa-staff-kabir', ?)
`).run('pub-qa-1', JSON.stringify({ heroEdition: 'Festive Atelier Edit', published: true }), isoDaysAgo(2));

db.prepare(`
  INSERT OR IGNORE INTO cms_publication_history (id, content_key, action, snapshot_json, actor_id, created_at)
  VALUES (?, 'brand_story', 'draft', ?, 'qa-staff-kabir', ?)
`).run('pub-qa-2', JSON.stringify({ chapterCount: 4, status: 'draft' }), isoDaysAgo(1));

// Notification channel delivery sample records for Notifications & Settings tabs
db.prepare(`
  INSERT OR IGNORE INTO notification_channel_settings (id, settings_json, updated_by, updated_at)
  VALUES ('global', ?, 'qa-staff-priya', ?)
`).run(JSON.stringify({ emailEnabled: true, whatsappEnabled: true, events: { return_requested: true, return_approved: true, refund_initiated: true } }), isoDaysAgo(1));

db.prepare(`
  INSERT OR IGNORE INTO notification_deliveries (
    id, event_key, event_type, entity_type, entity_id, order_id, return_id,
    recipient_user_id, audience, channel, status, attempt_count, last_error, created_at, updated_at
  ) VALUES (?, ?, 'return_requested', 'return', 'RET-QA-2026-02', 'VY-2026-9001', 'RET-QA-2026-02', ?, 'customer', 'email', 'delivered', 1, '', ?, ?)
`).run(`deliv-qa-1`, `qa:RET-QA-2026-02`, 'qa-cust-ananya', isoDaysAgo(1), isoDaysAgo(1));

console.log(`Seeded isolated QA database cleanly at ${resolvedDbPath}`);
