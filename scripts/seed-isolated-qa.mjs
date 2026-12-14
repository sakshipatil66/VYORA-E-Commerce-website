import assert from 'node:assert/strict';
import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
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
  if (days >= 0) {
    const safeCeiling = Date.now() - 10 * 60_000;
    if (d.getTime() > safeCeiling) {
      return new Date(safeCeiling - Math.max(0, 20 - hourOffset) * 30 * 60_000).toISOString();
    }
  }
  return d.toISOString();
};

const products = db
  .prepare('SELECT id, category, name, price, stock, sku, low_stock_threshold, data_json FROM products ORDER BY rowid ASC')
  .all();

assert(products.length > 0, 'Isolated DB has no products. Start server once with VYORA_TEST_MODE=1 first.');

const parseProduct = (row) => JSON.parse(row.data_json);
const pickByCategory = (cat, fallbackIndex) =>
  products.find((row) => row.category === cat) || products[Math.min(fallbackIndex, products.length - 1)];

const p0 = pickByCategory('fashion', 0);
const p1 = pickByCategory('jewellery', 1);
const p2 = pickByCategory('home', 2);
const p3 = pickByCategory('beauty', 3);
const p4 = pickByCategory('electronics', 4);
const p5 = pickByCategory('footwear', 5);
const p6 = pickByCategory('gifting', 6);
const p7 = pickByCategory('wellness', 7);
const usedHighlightIds = new Set([p0.id, p1.id, p2.id, p3.id, p4.id, p5.id]);
const pOut = products.find((row) => row.category === 'fitness' && !usedHighlightIds.has(row.id))
  || products.find((row) => !usedHighlightIds.has(row.id))
  || null;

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

// 9 realistic Indian customer profiles (mix of Platinum, Gold, Silver; 1 inactive account for status variety)
const customers = [
  {
    id: 'cust-vy-01',
    name: 'Sakshi Patil',
    email: 'sakshi.patil@example.com',
    phone: '9822011221',
    tier: 'Platinum',
    points: 1840,
    isActive: 1,
    createdAt: isoDaysAgo(96),
    addresses: [
      {
        id: 'addr-sakshi-1',
        fullName: 'Sakshi Patil',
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
        id: 'addr-sakshi-2',
        fullName: 'Sakshi Patil',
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
    id: 'cust-vy-02',
    name: 'Swapnali Patil',
    email: 'swapnali.patil@example.com',
    phone: '9840033441',
    tier: 'Platinum',
    points: 2450,
    isActive: 1,
    createdAt: isoDaysAgo(82),
    addresses: [
      {
        id: 'addr-swapnali-1',
        fullName: 'Swapnali Patil',
        phone: '9840033441',
        pincode: '416003',
        city: 'Kolhapur',
        state: 'Maharashtra',
        street: '28 Tarabai Park, Residency Lane',
        landmark: 'Near Circuit House',
        type: 'Home',
        isDefault: true
      }
    ]
  },
  {
    id: 'cust-vy-03',
    name: 'Akshata Chavan',
    email: 'akshata.chavan@example.com',
    phone: '9881055662',
    tier: 'Gold',
    points: 920,
    isActive: 1,
    createdAt: isoDaysAgo(64),
    addresses: [
      {
        id: 'addr-akshata-1',
        fullName: 'Akshata Chavan',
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
    id: 'cust-vy-04',
    name: 'Pratibha Patil',
    email: 'pratibha.patil@example.com',
    phone: '9845077883',
    tier: 'Gold',
    points: 640,
    isActive: 1,
    createdAt: isoDaysAgo(48),
    addresses: [
      {
        id: 'addr-pratibha-1',
        fullName: 'Pratibha Patil',
        phone: '9845077883',
        pincode: '422005',
        city: 'Nashik',
        state: 'Maharashtra',
        street: '19 College Road, Sharanpur Enclave',
        landmark: 'Near Kusumagraj Park',
        type: 'Home',
        isDefault: true
      }
    ]
  },
  {
    id: 'cust-vy-05',
    name: 'Vikramaditya Rao',
    email: 'vikram.rao@example.com',
    phone: '9811099004',
    tier: 'Silver',
    points: 290,
    isActive: 1,
    createdAt: isoDaysAgo(27),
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
  },
  {
    id: 'cust-vy-06',
    name: 'Ishaan Sen',
    email: 'ishaan.sen@example.com',
    phone: '9830011449',
    tier: 'Silver',
    points: 410,
    isActive: 1,
    createdAt: isoDaysAgo(105),
    addresses: [
      {
        id: 'addr-ishaan-1',
        fullName: 'Ishaan Sen',
        phone: '9830011449',
        pincode: '700019',
        city: 'Kolkata',
        state: 'West Bengal',
        street: '18 Ballygunge Park Road',
        landmark: 'Near Gariahat',
        type: 'Home',
        isDefault: true
      }
    ]
  },
  {
    id: 'cust-vy-07',
    name: 'Tara Singhania',
    email: 'tara.singhania@example.com',
    phone: '9829022334',
    tier: 'Platinum',
    points: 1560,
    isActive: 1,
    createdAt: isoDaysAgo(52),
    addresses: [
      {
        id: 'addr-tara-1',
        fullName: 'Tara Singhania',
        phone: '9829022334',
        pincode: '302004',
        city: 'Jaipur',
        state: 'Rajasthan',
        street: '7 Rambagh Palace Marg, Civil Lines',
        landmark: 'Bais Godam',
        type: 'Home',
        isDefault: true
      }
    ]
  },
  {
    id: 'cust-vy-08',
    name: 'Siddharth Malhotra',
    email: 'siddharth.malhotra@example.com',
    phone: '9820088112',
    tier: 'Gold',
    points: 780,
    isActive: 1,
    createdAt: isoDaysAgo(15),
    addresses: [
      {
        id: 'addr-siddharth-1',
        fullName: 'Siddharth Malhotra',
        phone: '9820088112',
        pincode: '400050',
        city: 'Mumbai',
        state: 'Maharashtra',
        street: '301 Seaface Heritage, Pali Hill, Bandra West',
        landmark: 'Near Carter Road Promenade',
        type: 'Work',
        isDefault: true
      }
    ]
  },
  {
    id: 'cust-vy-09',
    name: 'Nandini Chatterjee',
    email: 'nandini.chatterjee@example.com',
    phone: '9849044556',
    tier: 'Silver',
    points: 120,
    isActive: 0,
    createdAt: isoDaysAgo(120),
    addresses: [
      {
        id: 'addr-nandini-1',
        fullName: 'Nandini Chatterjee',
        phone: '9849044556',
        pincode: '500034',
        city: 'Hyderabad',
        state: 'Telangana',
        street: '88 Road No. 12, Banjara Hills',
        landmark: 'Near KBR Park',
        type: 'Home',
        isDefault: true
      }
    ]
  }
];

// Clean legacy qa-prefixed records before idempotent upserts (preserves real admin accounts)
db.prepare("DELETE FROM refund_records WHERE id LIKE 'REF-QA-%' OR id LIKE 'REF-2026-010%'").run();
db.prepare("DELETE FROM return_items WHERE return_id LIKE 'RET-QA-%' OR return_id LIKE 'RET-2026-010%'").run();
db.prepare("DELETE FROM return_requests WHERE id LIKE 'RET-QA-%' OR id LIKE 'RET-2026-010%'").run();
db.prepare("DELETE FROM order_cancellation_requests WHERE id LIKE 'cancel-qa-%' OR id LIKE 'cancel-vy-%'").run();
db.prepare("DELETE FROM product_reviews WHERE id LIKE 'rev-qa-%' OR id LIKE 'rev-vy-%'").run();
db.prepare("DELETE FROM inventory_logs WHERE id LIKE 'inv-qa-%' OR id LIKE 'inv-vy-%'").run();
db.prepare("DELETE FROM loyalty_ledger WHERE id LIKE 'loy-qa-%' OR id LIKE 'loy-vy-%'").run();
db.prepare("DELETE FROM contact_inquiries WHERE id LIKE 'inq-qa-%' OR id LIKE 'inq-vy-%'").run();
db.prepare("DELETE FROM insight_snapshots WHERE id LIKE 'snap-qa-%' OR id LIKE 'snap-vy-%'").run();
db.prepare("DELETE FROM audit_logs WHERE id LIKE 'aud-qa-%' OR id LIKE 'aud-vy-%' OR actor_name LIKE '%DEMO%' OR actor_name LIKE '%QA%'").run();
db.prepare("DELETE FROM admin_notifications WHERE id LIKE 'notif-qa-%' OR id LIKE 'notif-vy-%' OR event_key LIKE 'qa:%' OR message LIKE '%DEMO%' OR message LIKE '%QA%' OR title LIKE '%QA%' OR event_key LIKE 'return:RET-QA-%' OR event_key LIKE 'refund:REF-QA-%' OR event_key LIKE 'review:rev-qa-%' OR event_key LIKE 'inquiry:inq-qa-%' OR event_key LIKE 'customer:qa-cust-%'").run();
db.prepare("DELETE FROM cms_publication_history WHERE id LIKE 'pub-qa-%' OR id LIKE 'pub-vy-%'").run();
db.prepare("DELETE FROM notification_deliveries WHERE id LIKE 'deliv-qa-%' OR id LIKE 'deliv-vy-%'").run();
db.prepare("DELETE FROM media_assets WHERE id LIKE 'qa-media-%' OR id LIKE 'media-vy-%'").run();
db.prepare("DELETE FROM shipment_history WHERE order_id LIKE 'VY-2026-%'").run();
db.prepare("DELETE FROM coupon_usages WHERE order_id LIKE 'VY-2026-%'").run();
db.prepare("DELETE FROM payment_intents WHERE razorpay_order_id LIKE 'order_sim_qa_%' OR razorpay_order_id LIKE 'order_sim_vy_%'").run();
db.prepare("DELETE FROM cart_items WHERE user_id LIKE 'qa-cust-%' OR user_id LIKE 'cust-vy-%'").run();
db.prepare("DELETE FROM wishlists WHERE user_id LIKE 'qa-cust-%' OR user_id LIKE 'cust-vy-%'").run();
db.prepare("DELETE FROM orders WHERE user_id LIKE 'qa-cust-%'").run();
db.prepare("DELETE FROM users WHERE id LIKE 'qa-cust-%' OR id LIKE 'qa-staff-%'").run();
db.prepare("UPDATE notification_channel_settings SET updated_by = 'staff-vy-01' WHERE updated_by LIKE 'qa-%'").run();

const upsertCustomer = db.prepare(`
  INSERT INTO users (id, name, email, phone, password_hash, role, club_tier, club_points, addresses_json, is_active, created_at, updated_at, last_login_at)
  VALUES (?, ?, ?, ?, ?, 'customer', ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    club_tier = excluded.club_tier,
    club_points = excluded.club_points,
    addresses_json = excluded.addresses_json,
    is_active = excluded.is_active,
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
    cust.isActive,
    cust.createdAt,
    isoDaysAgo(0),
    isoDaysAgo(1)
  );
}

// 6 staff profiles (preserving existing admin & super_admin accounts)
const staffProfiles = [
  {
    id: 'staff-vy-01',
    name: 'Priya Sharma',
    email: 'priya.sharma@example.com',
    phone: '9920011001',
    staffRole: 'order_manager',
    permissions: ['view_overview', 'manage_orders', 'manage_shipping', 'manage_returns', 'manage_refunds', 'manage_customers', 'manage_contact', 'manage_notifications']
  },
  {
    id: 'staff-vy-02',
    name: 'Arjun Mehta',
    email: 'arjun.mehta@example.com',
    phone: '9920011002',
    staffRole: 'inventory_manager',
    permissions: ['view_overview', 'manage_products', 'manage_inventory', 'manage_returns', 'view_reports', 'manage_notifications']
  },
  {
    id: 'staff-vy-03',
    name: 'Neha Joshi',
    email: 'neha.joshi@example.com',
    phone: '9920011003',
    staffRole: 'customer_support',
    permissions: ['view_overview', 'manage_orders', 'manage_customers', 'manage_returns', 'manage_contact', 'manage_reviews', 'manage_notifications']
  },
  {
    id: 'staff-vy-04',
    name: 'Kabir Verma',
    email: 'kabir.verma@example.com',
    phone: '9920011004',
    staffRole: 'content_manager',
    permissions: ['view_overview', 'manage_cms', 'manage_banners', 'manage_media', 'manage_seo', 'view_reports']
  },
  {
    id: 'staff-vy-05',
    name: 'Devika Menon',
    email: 'devika.menon@example.com',
    phone: '9920011005',
    staffRole: 'analyst',
    permissions: ['view_overview', 'view_reports', 'view_advanced_analytics']
  },
  {
    id: 'staff-vy-06',
    name: 'Rahul Verma',
    email: 'rahul.verma@example.com',
    phone: '9920011006',
    staffRole: 'admin',
    permissions: [
      'view_overview', 'manage_products', 'manage_inventory', 'manage_categories', 'manage_orders',
      'manage_shipping', 'manage_returns', 'manage_refunds', 'manage_customers', 'manage_coupons',
      'view_reports', 'manage_notifications', 'manage_staff', 'view_audit_logs', 'view_advanced_analytics',
      'manage_reviews', 'manage_banners', 'manage_seo', 'manage_campaigns', 'manage_cms',
      'manage_media', 'manage_contact', 'manage_settings'
    ]
  }
];

const upsertStaff = db.prepare(`
  INSERT INTO users (id, name, email, phone, password_hash, role, staff_role, permissions_json, club_tier, addresses_json, is_active, created_at, updated_at, last_login_at)
  VALUES (?, ?, ?, ?, ?, 'admin', ?, ?, 'Silver', '[]', 1, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    email = excluded.email,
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
    isoDaysAgo(25),
    isoDaysAgo(0),
    isoDaysAgo(1)
  );
}

// Preserve all 35 products; set controlled stock/threshold highlights without duplicating SKUs or altering images
const setProductStock = (row, nextStock, nextThreshold) => {
  const parsed = parseProduct(row);
  const nowIso = isoDaysAgo(1);
  parsed.stockQuantity = nextStock;
  parsed.inStock = nextStock > 0;
  parsed.lowStockThreshold = nextThreshold;
  parsed.updatedAt = nowIso;
  db.prepare('UPDATE products SET stock = ?, low_stock_threshold = ?, updated_at = ?, data_json = ? WHERE id = ?')
    .run(nextStock, nextThreshold, nowIso, JSON.stringify(parsed), row.id);
};

setProductStock(p3, 4, 8);
setProductStock(p4, 2, 6);
setProductStock(p5, 5, 10);
if (pOut) {
  setProductStock(pOut, 0, 5);
}

// Active customer carts & wishlists
db.prepare('INSERT OR REPLACE INTO cart_items (user_id, item_id, product_id, quantity) VALUES (?, ?, ?, ?)').run('cust-vy-03', `${p1.id}-Free-Gold`, p1.id, 1);
db.prepare('INSERT OR REPLACE INTO cart_items (user_id, item_id, product_id, quantity) VALUES (?, ?, ?, ?)').run('cust-vy-04', `${p2.id}-M-Wine`, p2.id, 2);
db.prepare('INSERT OR REPLACE INTO cart_items (user_id, item_id, product_id, quantity) VALUES (?, ?, ?, ?)').run('cust-vy-07', `${p0.id}-Free-Crimson`, p0.id, 1);
db.prepare('INSERT OR REPLACE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('cust-vy-01', p0.id);
db.prepare('INSERT OR REPLACE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('cust-vy-01', p2.id);
db.prepare('INSERT OR REPLACE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('cust-vy-02', p1.id);
db.prepare('INSERT OR REPLACE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('cust-vy-03', p3.id);
db.prepare('INSERT OR REPLACE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('cust-vy-07', p5.id);
db.prepare('INSERT OR REPLACE INTO wishlists (user_id, product_id) VALUES (?, ?)').run('cust-vy-08', p6.id);

// Remove legacy non-catalog coupon codes if present
db.prepare("DELETE FROM coupon_usages WHERE coupon_code IN ('VYORA15', 'ROYAL20', 'ATELIER1000')").run();
db.prepare("DELETE FROM coupons WHERE code IN ('VYORA15', 'ROYAL20', 'ATELIER1000')").run();

// 14 storefront orders across order statuses, payment methods, payment statuses & multi-product baskets
const qaOrders = [
  {
    id: 'VY-2026-9001',
    user: customers[0],
    status: 'delivered',
    paymentMethod: 'UPI',
    paymentStatus: 'Paid',
    couponCode: 'HERITAGE15',
    discountAmount: 1800,
    daysAgo: 5,
    items: [
      { ...prodMeta(p0), quantity: 1, selectedSize: 'Free Size (6.3m)', selectedColor: 'Crimson Sindoor' },
      { ...prodMeta(p5), quantity: 1 }
    ],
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
    paymentStatus: 'Pending COD',
    couponCode: 'FESTIVE20',
    discountAmount: 2400,
    daysAgo: 8,
    items: [{ ...prodMeta(p1), quantity: 2 }],
    courierName: 'Delhivery Air',
    trackingNumber: 'DL-492018312IN',
    shipmentStatus: 'delivered',
    deliveredDaysAgo: 3
  },
  {
    id: 'VY-2026-9003',
    user: customers[2],
    status: 'out_for_delivery',
    paymentMethod: 'Card',
    paymentStatus: 'Paid',
    discountAmount: 0,
    daysAgo: 3,
    items: [
      { ...prodMeta(p2), quantity: 1 },
      { ...prodMeta(p7), quantity: 1 }
    ],
    courierName: 'BlueDart Express',
    trackingNumber: 'BD-902117400IN',
    shipmentStatus: 'out_for_delivery',
    etaDaysAgo: 1 // Delayed past ETA example
  },
  {
    id: 'VY-2026-9004',
    user: customers[0],
    status: 'shipped',
    paymentMethod: 'Netbanking',
    paymentStatus: 'Paid',
    couponCode: 'VYORA10',
    discountAmount: 650,
    daysAgo: 4,
    items: [{ ...prodMeta(p3), quantity: 2 }],
    courierName: 'DTDC Priority',
    trackingNumber: 'DT-771204881IN',
    shipmentStatus: 'in_transit',
    etaDaysAgo: 1 // Delayed in transit
  },
  {
    id: 'VY-2026-9005',
    user: customers[3],
    status: 'packed',
    paymentMethod: 'UPI',
    paymentStatus: 'Paid',
    discountAmount: 0,
    daysAgo: 3, // Packed > 48h ago -> overdue dispatch highlight
    items: [{ ...prodMeta(p4), quantity: 1 }],
    courierName: 'BlueDart Express',
    trackingNumber: 'BD-900512840IN',
    shipmentStatus: 'packed'
  },
  {
    id: 'VY-2026-9006',
    user: customers[1],
    status: 'placed',
    paymentMethod: 'COD',
    paymentStatus: 'Pending COD',
    discountAmount: 0,
    daysAgo: 0,
    items: [{ ...prodMeta(p0), quantity: 1 }],
    shipmentStatus: 'pending'
  },
  {
    id: 'VY-2026-9007',
    user: customers[4],
    status: 'cancelled',
    paymentMethod: 'Card',
    paymentStatus: 'Paid',
    discountAmount: 0,
    daysAgo: 6,
    items: [{ ...prodMeta(p2), quantity: 1 }],
    shipmentStatus: 'cancelled'
  },
  {
    id: 'VY-2026-9008',
    user: customers[6],
    status: 'delivered',
    paymentMethod: 'Card',
    paymentStatus: 'Paid',
    couponCode: 'ROYAL1000',
    discountAmount: 1000,
    daysAgo: 14,
    items: [
      { ...prodMeta(p1), quantity: 1 },
      { ...prodMeta(p6), quantity: 2 }
    ],
    courierName: 'BlueDart Express',
    trackingNumber: 'BD-889100511IN',
    shipmentStatus: 'delivered',
    deliveredDaysAgo: 10
  },
  {
    id: 'VY-2026-9009',
    user: customers[7],
    status: 'confirmed',
    paymentMethod: 'Wallet',
    paymentStatus: 'Paid',
    couponCode: 'FIRST500',
    discountAmount: 500,
    daysAgo: 1,
    items: [
      { ...prodMeta(p5), quantity: 1 },
      { ...prodMeta(p6), quantity: 1 }
    ],
    shipmentStatus: 'pending'
  },
  {
    id: 'VY-2026-9010',
    user: customers[6],
    status: 'processing',
    paymentMethod: 'UPI',
    paymentStatus: 'Pending',
    couponCode: 'SILK750',
    discountAmount: 750,
    daysAgo: 0,
    items: [{ ...prodMeta(p0), quantity: 1 }],
    shipmentStatus: 'pending'
  },
  {
    id: 'VY-2026-9011',
    user: customers[2],
    status: 'shipped',
    paymentMethod: 'Netbanking',
    paymentStatus: 'Paid',
    discountAmount: 0,
    daysAgo: 1,
    items: [{ ...prodMeta(p7), quantity: 2 }],
    courierName: 'Ecom Express',
    trackingNumber: 'EE-331940228IN',
    shipmentStatus: 'dispatched'
  },
  {
    id: 'VY-2026-9012',
    user: customers[7],
    status: 'shipped',
    paymentMethod: 'COD',
    paymentStatus: 'Pending COD',
    discountAmount: 0,
    daysAgo: 7,
    items: [{ ...prodMeta(p2), quantity: 1 }],
    courierName: 'India Post Speed',
    trackingNumber: 'IP-554100892IN',
    shipmentStatus: 'failed'
  },
  {
    id: 'VY-2026-8901',
    user: customers[5],
    status: 'delivered',
    paymentMethod: 'Card',
    paymentStatus: 'Paid',
    discountAmount: 0,
    daysAgo: 41,
    items: [{ ...prodMeta(p2), quantity: 1 }],
    courierName: 'BlueDart Express',
    trackingNumber: 'BD-880194120IN',
    shipmentStatus: 'delivered',
    deliveredDaysAgo: 37
  },
  {
    id: 'VY-2026-8902',
    user: customers[0],
    status: 'delivered',
    paymentMethod: 'UPI',
    paymentStatus: 'Paid',
    couponCode: 'VYORA10',
    discountAmount: 500,
    daysAgo: 74,
    items: [
      { ...prodMeta(p3), quantity: 1 },
      { ...prodMeta(p6), quantity: 1 }
    ],
    courierName: 'Delhivery Air',
    trackingNumber: 'DL-481029301IN',
    shipmentStatus: 'delivered',
    deliveredDaysAgo: 70
  }
];

// Storefront orders, payment intents & coupon usages
const upsertOrder = db.prepare(`
  INSERT INTO orders (id, user_id, status, data_json, created_at)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, status = excluded.status, data_json = excluded.data_json, created_at = excluded.created_at
`);

const upsertPaymentIntent = db.prepare(`
  INSERT OR REPLACE INTO payment_intents (
    razorpay_order_id, user_id, amount_paise, data_json, status, order_id, payment_id,
    is_simulated, provider_mode, payment_method, failure_reason, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'simulated_razorpay_test', ?, '', ?, ?)
`);

const couponUsageTotals = new Map();

for (const ord of qaOrders) {
  const createdAt = isoDaysAgo(ord.daysAgo, 11);
  const subtotal = ord.items.reduce((s, item) => s + item.unitPrice * item.quantity, 0);
  const couponDiscount = ord.discountAmount || 0;
  const totalAmount = Math.max(499, subtotal - couponDiscount);
  const address = ord.user.addresses[0];
  const deliveredAt = ord.deliveredDaysAgo !== undefined ? isoDaysAgo(ord.deliveredDaysAgo, 15) : undefined;
  const etaDate = ord.etaDaysAgo !== undefined
    ? isoDaysAgo(ord.etaDaysAgo, 18).slice(0, 10)
    : isoDaysAgo(Math.max(-3, ord.daysAgo - 3)).slice(0, 10);

  const isPrepaidMethod = ord.paymentMethod !== 'COD';
  const simOrderRef = ord.id.replace(/[^A-Za-z0-9]/g, '');
  const simRazorpayOrderId = isPrepaidMethod ? `order_sim_vy_${simOrderRef}` : undefined;
  const simPaymentId = isPrepaidMethod && ord.paymentStatus === 'Paid' ? `pay_sim_vy_${simOrderRef}` : undefined;

  const orderObj = {
    id: ord.id,
    userId: ord.user.id,
    date: createdAt,
    customerName: ord.user.name,
    customerEmail: ord.user.email,
    customerPhone: ord.user.phone,
    items: ord.items.map((item) => ({
      productId: item.productId,
      name: item.product.name,
      price: item.unitPrice,
      quantity: item.quantity,
      ...(item.selectedSize ? { size: item.selectedSize } : {}),
      ...(item.selectedColor ? { color: item.selectedColor } : {}),
      image: item.product.primaryImage || item.product.images?.[0] || ''
    })),
    total: totalAmount,
    subtotal,
    discount: 0,
    couponApplied: ord.couponCode || undefined,
    couponDiscount,
    deliveryFee: 0,
    giftWrap: ord.items.length > 1,
    status: ord.status,
    paymentMethod: ord.paymentMethod,
    paymentStatus: ord.paymentStatus,
    ...(simRazorpayOrderId ? { razorpayOrderId: simRazorpayOrderId } : {}),
    ...(simPaymentId ? { paymentId: simPaymentId, razorpayPaymentId: simPaymentId } : {}),
    ...(isPrepaidMethod ? { isSimulatedPayment: true, paymentGateway: 'razorpay_simulated' } : {}),
    shippingAddress: address,
    billingAddress: address,
    deliverySpeed: 'express',
    createdAt,
    deliveredAt,
    estimatedDeliveryDate: etaDate,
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
      dispatchDate: ord.daysAgo >= 1 && !['placed', 'confirmed', 'packed', 'cancelled'].includes(ord.status) ? isoDaysAgo(Math.max(0, ord.daysAgo - 1)).slice(0, 10) : '',
      estimatedDeliveryDate: etaDate,
      actualDeliveryDate: deliveredAt ? deliveredAt.slice(0, 10) : '',
      deliveredDate: deliveredAt ? deliveredAt.slice(0, 10) : '',
      notes: ord.shipmentStatus === 'failed'
        ? 'Recipient unavailable on first attempt — concierge re-attempt scheduled'
        : 'Insured white-glove atelier courier dispatch'
    }
  };
  upsertOrder.run(ord.id, ord.user.id, ord.status, JSON.stringify(orderObj), createdAt);

  if (isPrepaidMethod && simRazorpayOrderId) {
    const intentStatus = ord.paymentStatus === 'Paid' ? 'completed' : 'pending_confirmation';
    upsertPaymentIntent.run(
      simRazorpayOrderId,
      ord.user.id,
      Math.round(totalAmount * 100),
      JSON.stringify({ simulated: true, orderId: ord.id, paymentMethod: ord.paymentMethod, couponCode: ord.couponCode || null }),
      intentStatus,
      ord.id,
      simPaymentId || null,
      ord.paymentMethod,
      createdAt,
      deliveredAt || createdAt
    );
  }

  if (ord.courierName) {
    db.prepare(`
      INSERT OR REPLACE INTO shipment_history (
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
      orderObj.shipment.notes,
      'Priya Sharma',
      deliveredAt || createdAt
    );
  }

  if (ord.couponCode) {
    couponUsageTotals.set(ord.couponCode, (couponUsageTotals.get(ord.couponCode) || 0) + 1);
    db.prepare(`
      INSERT OR REPLACE INTO coupon_usages (id, coupon_code, order_id, user_id, customer_name, customer_email, discount_amount, order_total, used_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(`cu-${ord.id}`, ord.couponCode, ord.id, ord.user.id, ord.user.name, ord.user.email, couponDiscount, totalAmount, createdAt);
  }
}

// Preserve all 6 existing INITIAL_COUPONS and sync rules, limits, expiry dates & exact usage counts
const couponSpecs = [
  {
    code: 'FIRST500',
    description: 'Welcome Privilege — Flat ₹500 Off Your First Atelier Order',
    discountType: 'fixed',
    discountValue: 500,
    minOrderValue: 2000,
    maxDiscount: null,
    applicableCategories: [],
    isActive: true,
    startsAt: isoDaysAgo(45),
    expiresAt: isoDaysAgo(-60),
    usageLimit: 250,
    perUserLimit: 1
  },
  {
    code: 'ROYAL1000',
    description: 'Grand Season Privilege — Flat ₹1,000 Off Orders Above ₹7,500',
    discountType: 'fixed',
    discountValue: 1000,
    minOrderValue: 7500,
    maxDiscount: null,
    applicableCategories: [],
    isActive: true,
    startsAt: isoDaysAgo(30),
    expiresAt: isoDaysAgo(-90),
    usageLimit: 150,
    perUserLimit: 2
  },
  {
    code: 'VYORA10',
    description: 'Curated Marketplace Privilege — 10% Off Up to ₹1,500',
    discountType: 'percentage',
    discountValue: 10,
    minOrderValue: 1999,
    maxDiscount: 1500,
    applicableCategories: [],
    isActive: true,
    startsAt: isoDaysAgo(90),
    expiresAt: isoDaysAgo(-45),
    usageLimit: 500,
    perUserLimit: 3
  },
  {
    code: 'HERITAGE15',
    description: 'Artisan Heritage Edit — 15% Off Up to ₹2,500 on Orders Above ₹4,999',
    discountType: 'percentage',
    discountValue: 15,
    minOrderValue: 4999,
    maxDiscount: 2500,
    applicableCategories: [],
    isActive: true,
    startsAt: isoDaysAgo(20),
    expiresAt: isoDaysAgo(-2), // Expiring within 72h highlight
    usageLimit: 100,
    perUserLimit: 2
  },
  {
    code: 'FESTIVE20',
    description: 'Bridal & Festive Vault — 20% Off Up to ₹3,000 on Orders Above ₹9,999',
    discountType: 'percentage',
    discountValue: 20,
    minOrderValue: 9999,
    maxDiscount: 3000,
    applicableCategories: ['fashion', 'jewellery'],
    isActive: true,
    startsAt: isoDaysAgo(15),
    expiresAt: isoDaysAgo(-30),
    usageLimit: 80,
    perUserLimit: 1
  },
  {
    code: 'SILK750',
    description: 'Handloom & Jewellery Credit — Flat ₹750 Off Orders Above ₹3,999',
    discountType: 'fixed',
    discountValue: 750,
    minOrderValue: 3999,
    maxDiscount: null,
    applicableCategories: ['fashion', 'jewellery', 'home'],
    isActive: true,
    startsAt: isoDaysAgo(10),
    expiresAt: isoDaysAgo(-75),
    usageLimit: 120,
    perUserLimit: 2
  }
];

for (const c of couponSpecs) {
  const usedCount = couponUsageTotals.get(c.code) || 0;
  const payload = {
    code: c.code,
    description: c.description,
    discountType: c.discountType,
    discountValue: c.discountValue,
    minOrderValue: c.minOrderValue,
    ...(c.maxDiscount ? { maxDiscount: c.maxDiscount } : {}),
    applicableCategories: c.applicableCategories,
    isActive: c.isActive,
    startsAt: c.startsAt,
    expiresAt: c.expiresAt,
    usageLimit: c.usageLimit,
    perUserLimit: c.perUserLimit
  };
  db.prepare(`
    INSERT INTO coupons (code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET
      data_json = excluded.data_json,
      is_active = excluded.is_active,
      starts_at = excluded.starts_at,
      expires_at = excluded.expires_at,
      usage_limit = excluded.usage_limit,
      per_user_limit = excluded.per_user_limit,
      used_count = excluded.used_count,
      updated_at = excluded.updated_at
  `).run(c.code, JSON.stringify(payload), c.isActive ? 1 : 0, c.startsAt, c.expiresAt, c.usageLimit, c.perUserLimit, usedCount, isoDaysAgo(60), isoDaysAgo(0));
}

// Cancellation Requests
db.prepare(`
  INSERT OR IGNORE INTO order_cancellation_requests (id, order_id, user_id, reason, status, admin_note, created_at, updated_at)
  VALUES (?, ?, ?, ?, 'pending', '', ?, ?)
`).run('cancel-vy-9005', 'VY-2026-9005', 'cust-vy-04', 'Need to update recipient address for wedding travel dates.', isoDaysAgo(0, 9), isoDaysAgo(0, 9));

db.prepare(`
  INSERT OR IGNORE INTO order_cancellation_requests (id, order_id, user_id, reason, status, admin_note, created_at, updated_at)
  VALUES (?, ?, ?, ?, 'approved', 'Approved prior to atelier dispatch', ?, ?)
`).run('cancel-vy-9007', 'VY-2026-9007', 'cust-vy-05', 'Requested alternative gift shade.', isoDaysAgo(6, 10), isoDaysAgo(6, 12));

// 7 Return Requests covering pending, approved, in_transit, received, inspected (refund pending), refunded, rejected
const orderById = new Map(qaOrders.map((ord) => [ord.id, ord]));
const proratedReturnAmount = (orderId, grossAmount) => {
  const ord = orderById.get(orderId);
  if (!ord || !Array.isArray(ord.items)) return grossAmount;
  const subtotal = ord.items.reduce((sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0), 0);
  if (subtotal <= 0) return grossAmount;
  const ratio = Math.max(0, subtotal - (ord.discountAmount || 0)) / subtotal;
  return Math.round(grossAmount * ratio * 100) / 100;
};

const ret1UnitPrice = prodMeta(p1).unitPrice;
const ret1Amount = proratedReturnAmount('VY-2026-9002', ret1UnitPrice);
db.prepare(`
  INSERT INTO return_requests (
    id, order_id, user_id, status, reason, description, admin_notes,
    return_window_days, delivered_at, eligible_until, estimated_refund_amount, refunded_amount,
    timeline_json, created_at, updated_at, approved_at, received_at, inspected_at
  ) VALUES (?, ?, ?, 'inspected', 'other', ?, ?, 7, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
`).run(
  'RET-2026-0101',
  'VY-2026-9002',
  'cust-vy-02',
  'Requesting refund as heirloom bangle size ran slightly snug.',
  'Authenticity seal verified intact during inspection. Approved for refund payout.',
  isoDaysAgo(3),
  isoDaysAgo(-4),
  ret1Amount,
  JSON.stringify([
    { status: 'pending', timestamp: isoDaysAgo(2, 10), note: 'Customer requested return', updatedBy: 'Swapnali Patil' },
    { status: 'approved', timestamp: isoDaysAgo(2, 13), note: 'Pickup scheduled via Delhivery Air', updatedBy: 'Priya Sharma' },
    { status: 'in_transit', timestamp: isoDaysAgo(2, 17), note: 'Courier picked up reverse parcel', updatedBy: 'Priya Sharma' },
    { status: 'received', timestamp: isoDaysAgo(1, 12), note: 'Received at Pune inspection hub', updatedBy: 'Arjun Mehta' },
    { status: 'inspected', timestamp: isoDaysAgo(1, 16), note: 'Unworn & packaging intact — restockable', updatedBy: 'Arjun Mehta' }
  ]),
  isoDaysAgo(2, 10),
  isoDaysAgo(1, 16),
  isoDaysAgo(2, 13),
  isoDaysAgo(1, 12),
  isoDaysAgo(1, 16)
);
db.prepare(`
  INSERT INTO return_items (
    id, return_id, order_id, product_id, product_name, sku, unit_price,
    ordered_quantity, requested_quantity, received_quantity, restockable_quantity, damaged_quantity,
    inspection_status, restocked, restocked_at, inspected_by
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 2, 1, 1, 1, 0, 'inspected', 1, ?, 'Arjun Mehta')
`).run('RI-2026-0101', 'RET-2026-0101', 'VY-2026-9002', p1.id, p1.name, p1.sku || '', ret1UnitPrice, isoDaysAgo(1, 16));

const ret2UnitPrice = prodMeta(p0).unitPrice;
const ret2Amount = proratedReturnAmount('VY-2026-9001', ret2UnitPrice);
db.prepare(`
  INSERT INTO return_requests (
    id, order_id, user_id, status, reason, description, admin_notes,
    return_window_days, delivered_at, eligible_until, estimated_refund_amount, refunded_amount,
    timeline_json, created_at, updated_at
  ) VALUES (?, ?, ?, 'pending', 'damaged', ?, '', 7, ?, ?, ?, 0, ?, ?, ?)
`).run(
  'RET-2026-0102',
  'VY-2026-9001',
  'cust-vy-01',
  'Outer velvet presentation clasp arrived with a minor transit dent.',
  isoDaysAgo(2),
  isoDaysAgo(-5),
  ret2Amount,
  JSON.stringify([{ status: 'pending', timestamp: isoDaysAgo(1, 9), note: 'Return request logged by patron', updatedBy: 'Sakshi Patil' }]),
  isoDaysAgo(1, 9),
  isoDaysAgo(1, 9)
);
db.prepare(`
  INSERT INTO return_items (
    id, return_id, order_id, product_id, product_name, sku, unit_price,
    ordered_quantity, requested_quantity, received_quantity, restockable_quantity, damaged_quantity,
    inspection_status
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 0, 0, 0, 'pending_inspection')
`).run('RI-2026-0102', 'RET-2026-0102', 'VY-2026-9001', p0.id, p0.name, p0.sku || '', ret2UnitPrice);

const ret3UnitPrice = prodMeta(p5).unitPrice;
const ret3Amount = proratedReturnAmount('VY-2026-9001', ret3UnitPrice);
db.prepare(`
  INSERT INTO return_requests (
    id, order_id, user_id, status, reason, description, admin_notes,
    return_window_days, delivered_at, eligible_until, estimated_refund_amount, refunded_amount,
    timeline_json, created_at, updated_at, approved_at
  ) VALUES (?, ?, ?, 'approved', 'wrong_item', ?, ?, 7, ?, ?, ?, 0, ?, ?, ?, ?)
`).run(
  'RET-2026-0103',
  'VY-2026-9001',
  'cust-vy-01',
  'Received UK 5 instead of UK 6 juttis.',
  'Reverse pickup scheduled for tomorrow morning slot.',
  isoDaysAgo(2),
  isoDaysAgo(-5),
  ret3Amount,
  JSON.stringify([
    { status: 'pending', timestamp: isoDaysAgo(2, 11), note: 'Return requested for size exchange', updatedBy: 'Sakshi Patil' },
    { status: 'approved', timestamp: isoDaysAgo(1, 15), note: 'Approved — BlueDart Reverse pickup assigned', updatedBy: 'Priya Sharma' }
  ]),
  isoDaysAgo(2, 11),
  isoDaysAgo(1, 15),
  isoDaysAgo(1, 15)
);
db.prepare(`
  INSERT INTO return_items (
    id, return_id, order_id, product_id, product_name, sku, unit_price,
    ordered_quantity, requested_quantity, received_quantity, restockable_quantity, damaged_quantity,
    inspection_status
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 0, 0, 0, 'pending_inspection')
`).run('RI-2026-0103', 'RET-2026-0103', 'VY-2026-9001', p5.id, p5.name, p5.sku || '', ret3UnitPrice);

const ret4UnitPrice = prodMeta(p6).unitPrice;
const ret4Amount = proratedReturnAmount('VY-2026-9008', ret4UnitPrice);
db.prepare(`
  INSERT INTO return_requests (
    id, order_id, user_id, status, reason, description, admin_notes,
    return_window_days, delivered_at, eligible_until, estimated_refund_amount, refunded_amount,
    timeline_json, created_at, updated_at, approved_at
  ) VALUES (?, ?, ?, 'in_transit', 'defective', ?, ?, 7, ?, ?, ?, 0, ?, ?, ?, ?)
`).run(
  'RET-2026-0104',
  'VY-2026-9008',
  'cust-vy-07',
  'One brass clasp latch on gift box feels loose.',
  'Picked up from Jaipur — in transit to Pune studio.',
  isoDaysAgo(10),
  isoDaysAgo(-2),
  ret4Amount,
  JSON.stringify([
    { status: 'pending', timestamp: isoDaysAgo(4, 10), note: 'Return requested', updatedBy: 'Tara Singhania' },
    { status: 'approved', timestamp: isoDaysAgo(3, 14), note: 'Pickup approved', updatedBy: 'Priya Sharma' },
    { status: 'in_transit', timestamp: isoDaysAgo(1, 18), note: 'Reverse courier AWB RVP-992014IN in transit', updatedBy: 'Priya Sharma' }
  ]),
  isoDaysAgo(4, 10),
  isoDaysAgo(1, 18),
  isoDaysAgo(3, 14)
);
db.prepare(`
  INSERT INTO return_items (
    id, return_id, order_id, product_id, product_name, sku, unit_price,
    ordered_quantity, requested_quantity, received_quantity, restockable_quantity, damaged_quantity,
    inspection_status
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 2, 1, 0, 0, 0, 'pending_inspection')
`).run('RI-2026-0104', 'RET-2026-0104', 'VY-2026-9008', p6.id, p6.name, p6.sku || '', ret4UnitPrice);

const ret5UnitPrice = prodMeta(p1).unitPrice;
const ret5Amount = proratedReturnAmount('VY-2026-9008', ret5UnitPrice);
db.prepare(`
  INSERT INTO return_requests (
    id, order_id, user_id, status, reason, description, admin_notes,
    return_window_days, delivered_at, eligible_until, estimated_refund_amount, refunded_amount,
    timeline_json, created_at, updated_at, approved_at, received_at
  ) VALUES (?, ?, ?, 'received', 'other', ?, ?, 7, ?, ?, ?, 0, ?, ?, ?, ?, ?)
`).run(
  'RET-2026-0105',
  'VY-2026-9008',
  'cust-vy-07',
  'Preferred emerald stone tint over ruby motif.',
  'Parcel reached Pune warehouse desk; queued for QC sign-off.',
  isoDaysAgo(10),
  isoDaysAgo(-2),
  ret5Amount,
  JSON.stringify([
    { status: 'pending', timestamp: isoDaysAgo(5, 10), note: 'Return requested', updatedBy: 'Tara Singhania' },
    { status: 'approved', timestamp: isoDaysAgo(4, 11), note: 'Approved for pickup', updatedBy: 'Neha Joshi' },
    { status: 'in_transit', timestamp: isoDaysAgo(3, 15), note: 'Parcel picked up from Jaipur', updatedBy: 'Priya Sharma' },
    { status: 'received', timestamp: isoDaysAgo(0, 11), note: 'Checked in at Pune warehouse receiving dock', updatedBy: 'Arjun Mehta' }
  ]),
  isoDaysAgo(5, 10),
  isoDaysAgo(0, 11),
  isoDaysAgo(4, 11),
  isoDaysAgo(0, 11)
);
db.prepare(`
  INSERT INTO return_items (
    id, return_id, order_id, product_id, product_name, sku, unit_price,
    ordered_quantity, requested_quantity, received_quantity, restockable_quantity, damaged_quantity,
    inspection_status
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 0, 0, 0, 'pending_inspection')
`).run('RI-2026-0105', 'RET-2026-0105', 'VY-2026-9008', p1.id, p1.name, p1.sku || '', ret5UnitPrice);

const ret6Amount = prodMeta(p2).unitPrice;
db.prepare(`
  INSERT INTO return_requests (
    id, order_id, user_id, status, reason, description, admin_notes,
    return_window_days, delivered_at, eligible_until, estimated_refund_amount, refunded_amount,
    timeline_json, created_at, updated_at, approved_at, received_at, inspected_at, refunded_at
  ) VALUES (?, ?, ?, 'refunded', 'damaged', ?, ?, 7, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run(
  'RET-2026-0106',
  'VY-2026-8901',
  'cust-vy-06',
  'Inner brass rim showed transit dent on delivery.',
  'Damage confirmed during inspection; held from sellable inventory and refunded via NEFT.',
  isoDaysAgo(37),
  isoDaysAgo(30),
  ret6Amount,
  ret6Amount,
  JSON.stringify([
    { status: 'pending', timestamp: isoDaysAgo(36, 10), note: 'Customer logged transit damage', updatedBy: 'Ishaan Sen' },
    { status: 'approved', timestamp: isoDaysAgo(36, 12), note: 'Approved reverse logistics', updatedBy: 'Priya Sharma' },
    { status: 'received', timestamp: isoDaysAgo(34, 14), note: 'Received at Pune inspection bay', updatedBy: 'Arjun Mehta' },
    { status: 'inspected', timestamp: isoDaysAgo(34, 16), note: '1 unit damaged — held out of stock', updatedBy: 'Arjun Mehta' },
    { status: 'refunded', timestamp: isoDaysAgo(33, 11), note: `Full refund completed · #REF-2026-0103 (₹${ret6Amount.toLocaleString('en-IN')})`, updatedBy: 'Priya Sharma' }
  ]),
  isoDaysAgo(36, 10),
  isoDaysAgo(33, 11),
  isoDaysAgo(36, 12),
  isoDaysAgo(34, 14),
  isoDaysAgo(34, 16),
  isoDaysAgo(33, 11)
);
db.prepare(`
  INSERT INTO return_items (
    id, return_id, order_id, product_id, product_name, sku, unit_price,
    ordered_quantity, requested_quantity, received_quantity, restockable_quantity, damaged_quantity,
    inspection_status, restocked, inspected_by
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 1, 0, 1, 'inspected', 0, 'Arjun Mehta')
`).run('RI-2026-0106', 'RET-2026-0106', 'VY-2026-8901', p2.id, p2.name, p2.sku || '', ret6Amount);

const ret7UnitPrice = prodMeta(p3).unitPrice;
const ret7Amount = proratedReturnAmount('VY-2026-8902', ret7UnitPrice);
db.prepare(`
  INSERT INTO return_requests (
    id, order_id, user_id, status, reason, description, admin_notes,
    return_window_days, delivered_at, eligible_until, estimated_refund_amount, refunded_amount,
    timeline_json, created_at, updated_at, rejected_at
  ) VALUES (?, ?, ?, 'rejected', 'other', ?, ?, 7, ?, ?, ?, 0, ?, ?, ?, ?)
`).run(
  'RET-2026-0107',
  'VY-2026-8902',
  'cust-vy-01',
  'Opened serum seal after trying scent profile.',
  'Botanical apothecary seal broken; ineligible under hygiene policy.',
  isoDaysAgo(70),
  isoDaysAgo(63),
  ret7Amount,
  JSON.stringify([
    { status: 'pending', timestamp: isoDaysAgo(68, 9), note: 'Return requested', updatedBy: 'Sakshi Patil' },
    { status: 'rejected', timestamp: isoDaysAgo(67, 15), note: 'Rejected: botanical apothecary seal was broken after delivery.', updatedBy: 'Neha Joshi' }
  ]),
  isoDaysAgo(68, 9),
  isoDaysAgo(67, 15),
  isoDaysAgo(67, 15)
);
db.prepare(`
  INSERT INTO return_items (
    id, return_id, order_id, product_id, product_name, sku, unit_price,
    ordered_quantity, requested_quantity, received_quantity, restockable_quantity, damaged_quantity,
    inspection_status
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 0, 0, 0, 'pending_inspection')
`).run('RI-2026-0107', 'RET-2026-0107', 'VY-2026-8902', p3.id, p3.name, p3.sku || '', ret7UnitPrice);

// 5 Refund records across statuses (backed by simulated/manual settlement tracking)
db.prepare(`
  INSERT INTO refund_records (
    id, order_id, return_id, user_id, method, status, amount, currency,
    payment_id, gateway_refund_id, gateway_status, reference_id, idempotency_key,
    notes, processed_by, created_at, updated_at, completed_at
  ) VALUES (?, ?, ?, ?, 'manual_cod', 'pending', ?, 'INR', '', '', '', 'UPI-REF-900211', ?, ?, ?, ?, ?, NULL)
`).run(
  'REF-2026-0101',
  'VY-2026-9002',
  'RET-2026-0101',
  'cust-vy-02',
  ret1Amount,
  'vy-refund-idem-01',
  'COD return awaiting UPI/NEFT settlement confirmation',
  'Priya Sharma',
  isoDaysAgo(1, 17),
  isoDaysAgo(1, 17)
);

db.prepare(`
  INSERT INTO refund_records (
    id, order_id, return_id, user_id, method, status, amount, currency,
    payment_id, gateway_refund_id, gateway_status, reference_id, idempotency_key,
    notes, processed_by, created_at, updated_at, completed_at
  ) VALUES (?, ?, NULL, ?, 'manual_bank', 'failed', 1200, 'INR', '', '', 'retry_required', 'NEFT-UTR-900718', ?, ?, ?, ?, ?, NULL)
`).run(
  'REF-2026-0102',
  'VY-2026-9007',
  'cust-vy-05',
  'vy-refund-idem-02',
  'Manual NEFT payout requires retry after beneficiary IFSC verification',
  'Priya Sharma',
  isoDaysAgo(5, 14),
  isoDaysAgo(4, 11)
);

db.prepare(`
  INSERT INTO refund_records (
    id, order_id, return_id, user_id, method, status, amount, currency,
    payment_id, gateway_refund_id, gateway_status, reference_id, idempotency_key,
    notes, processed_by, created_at, updated_at, completed_at
  ) VALUES (?, ?, ?, ?, 'manual_bank', 'manually_completed', ?, 'INR', '', '', 'settled', 'NEFT-UTR-8901442', ?, ?, ?, ?, ?, ?)
`).run(
  'REF-2026-0103',
  'VY-2026-8901',
  'RET-2026-0106',
  'cust-vy-06',
  ret6Amount,
  'vy-refund-idem-03',
  'Bank transfer settled cleanly after transit damage inspection',
  'Priya Sharma',
  isoDaysAgo(34, 17),
  isoDaysAgo(33, 11),
  isoDaysAgo(33, 11)
);

db.prepare(`
  INSERT INTO refund_records (
    id, order_id, return_id, user_id, method, status, amount, currency,
    payment_id, gateway_refund_id, gateway_status, reference_id, idempotency_key,
    notes, processed_by, created_at, updated_at, completed_at
  ) VALUES (?, ?, NULL, ?, 'manual_bank', 'processing', ?, 'INR', '', '', 'queued', 'NEFT-UTR-890219', ?, ?, ?, ?, ?, NULL)
`).run(
  'REF-2026-0104',
  'VY-2026-8902',
  'cust-vy-01',
  Math.min(750, prodMeta(p6).unitPrice),
  'vy-refund-idem-04',
  'Partial goodwill credit queued in banking batch',
  'Priya Sharma',
  isoDaysAgo(2, 16),
  isoDaysAgo(1, 10)
);

db.prepare(`
  INSERT INTO refund_records (
    id, order_id, return_id, user_id, method, status, amount, currency,
    payment_id, gateway_refund_id, gateway_status, reference_id, idempotency_key,
    notes, processed_by, created_at, updated_at, completed_at
  ) VALUES (?, ?, NULL, ?, 'razorpay', 'successful', 500, 'INR', 'pay_sim_vy_VY20268902', 'rfnd_sim_vy_8902', 'processed', 'RZP-REF-890211', ?, ?, ?, ?, ?, ?)
`).run(
  'REF-2026-0105',
  'VY-2026-8902',
  'cust-vy-01',
  'vy-refund-idem-05',
  'Partial refund settled to original payment source',
  'Priya Sharma',
  isoDaysAgo(12, 11),
  isoDaysAgo(12, 11),
  isoDaysAgo(12, 11)
);

// Track which (userId, productId) pairs are genuinely in DELIVERED orders for strict verified_purchase integrity
const deliveredPairs = new Set();
for (const ord of qaOrders) {
  if (ord.status === 'delivered') {
    for (const item of ord.items) {
      deliveredPairs.add(`${ord.user.id}::${item.productId}`);
    }
  }
}

// 13 product reviews across all 4 moderation states; verified ONLY when deliveredPairs matches
const qaReviews = [
  {
    id: 'rev-vy-01',
    productId: p0.id,
    userId: 'cust-vy-01',
    userName: 'Sakshi Patil',
    userCity: 'Pune, Maharashtra',
    rating: 5,
    title: 'Heirloom silk sheen & museum-grade zari detailing',
    comment: 'Wore this to an evening sangeet in Pune and the drape looked extraordinary under warm chandelier light. Arrived in protective muslin with authenticity seal.',
    helpful: 14,
    status: 'approved',
    note: 'Verified delivered order patron',
    daysAgo: 2
  },
  {
    id: 'rev-vy-02',
    productId: p1.id,
    userId: 'cust-vy-02',
    userName: 'Swapnali Patil',
    userCity: 'Kolhapur, Maharashtra',
    rating: 5,
    title: 'Exquisite craftsmanship, regal weight and clasp finish',
    comment: 'The meenakari reverse detailing and secure clasp make this feel truly artisanal. Packaging in Kolhapur arrived untouched.',
    helpful: 9,
    status: 'approved',
    note: '',
    daysAgo: 3
  },
  {
    id: 'rev-vy-03',
    productId: p2.id,
    userId: 'cust-vy-06',
    userName: 'Ishaan Sen',
    userCity: 'Kolkata, West Bengal',
    rating: 5,
    title: 'Warm hand-hammered brass tone for the foyer console',
    comment: 'Substantial gauge metal and subtle antiqued sheen. Concierge team handled follow-up smoothly in Kolkata.',
    helpful: 7,
    status: 'approved',
    note: 'Verified delivered patron review',
    daysAgo: 12
  },
  {
    id: 'rev-vy-04',
    productId: p3.id,
    userId: 'cust-vy-01',
    userName: 'Sakshi Patil',
    userCity: 'Pune, Maharashtra',
    rating: 5,
    title: 'Luminous botanical texture with delicate saffron notes',
    comment: 'Amber glass apothecary bottle keeps the elixir fresh and absorbs effortlessly without residue.',
    helpful: 6,
    status: 'approved',
    note: 'Verified delivered order patron',
    daysAgo: 19
  },
  {
    id: 'rev-vy-05',
    productId: p5.id,
    userId: 'cust-vy-01',
    userName: 'Sakshi Patil',
    userCity: 'Pune, Maharashtra',
    rating: 4,
    title: 'Supple cushioning and refined zardozi motif',
    comment: 'Comfortable for hours of wedding festivities right out of the silk dust bag.',
    helpful: 5,
    status: 'approved',
    note: '',
    daysAgo: 1
  },
  {
    id: 'rev-vy-06',
    productId: p6.id,
    userId: 'cust-vy-07',
    userName: 'Tara Singhania',
    userCity: 'Jaipur, Rajasthan',
    rating: 5,
    title: 'Trousseau gifting presentation felt genuinely ceremonial',
    comment: 'Ordered two hampers for family celebrations in Jaipur; ribboning and calligraphy cards elevated every piece.',
    helpful: 11,
    status: 'approved',
    note: 'Verified delivered order patron',
    daysAgo: 7
  },
  {
    id: 'rev-vy-07',
    productId: p2.id,
    userId: 'cust-vy-03',
    userName: 'Akshata Chavan',
    userCity: 'Bengaluru, Karnataka',
    rating: 4,
    title: 'Rich tonal warmth while awaiting delivery',
    comment: 'Tracking shows out for delivery today in Bengaluru — excited to style it for the evening reception.',
    helpful: 3,
    status: 'pending',
    note: 'Awaiting moderation check',
    daysAgo: 1
  },
  {
    id: 'rev-vy-08',
    productId: p3.id,
    userId: 'cust-vy-04',
    userName: 'Pratibha Patil',
    userCity: 'Nashik, Maharashtra',
    rating: 5,
    title: 'Subtle aroma and pure ingredient sourcing',
    comment: 'Tried a travel vial earlier and immediately ordered the full atelier presentation.',
    helpful: 4,
    status: 'pending',
    note: 'Awaiting concierge approval',
    daysAgo: 0
  },
  {
    id: 'rev-vy-09',
    productId: p7.id,
    userId: 'cust-vy-08',
    userName: 'Siddharth Malhotra',
    userCity: 'Mumbai, Maharashtra',
    rating: 4,
    title: 'Calm evening ritual blend for travel recovery',
    comment: 'Picked this up during the Mumbai trunk show and appreciated the clean herbal finish.',
    helpful: 2,
    status: 'pending',
    note: '',
    daysAgo: 2
  },
  {
    id: 'rev-vy-10',
    productId: p4.id,
    userId: 'cust-vy-05',
    userName: 'Vikramaditya Rao',
    userCity: 'New Delhi, Delhi',
    rating: 2,
    title: 'Outer courier sleeve scuffed before gifting',
    comment: 'Acoustic unit sounded rich right out of the box, though an outer gift sleeve arrived creased.',
    helpful: 0,
    status: 'hidden',
    note: 'Hidden while customer support replaces presentation sleeve',
    daysAgo: 4
  },
  {
    id: 'rev-vy-11',
    productId: p1.id,
    userId: 'cust-vy-07',
    userName: 'Tara Singhania',
    userCity: 'Jaipur, Rajasthan',
    rating: 3,
    title: 'Awaiting shade exchange confirmation',
    comment: 'Holding public review while atelier inspects emerald vs ruby motif return.',
    helpful: 1,
    status: 'hidden',
    note: 'Hidden temporarily during active return inspection',
    daysAgo: 2
  },
  {
    id: 'rev-vy-12',
    productId: p0.id,
    userId: null,
    userName: 'Guest Collector',
    userCity: 'Jaipur, Rajasthan',
    rating: 1,
    title: 'Promotional spam link submission',
    comment: 'Removed automatically because external promotional links are prohibited.',
    helpful: 0,
    status: 'rejected',
    note: 'Rejected during editorial guideline screen',
    daysAgo: 5
  },
  {
    id: 'rev-vy-13',
    productId: p6.id,
    userId: null,
    userName: 'Unverified Visitor',
    userCity: 'Surat, Gujarat',
    rating: 2,
    title: 'Off-topic advertisement submission',
    comment: 'Removed from storefront visibility for violating community guidelines.',
    helpful: 0,
    status: 'rejected',
    note: 'Rejected: promotional content',
    daysAgo: 9
  }
];

const reviewedProductIds = new Set();

for (const rev of qaReviews) {
  const ts = isoDaysAgo(rev.daysAgo, 14);
  const isVerified = rev.userId && deliveredPairs.has(`${rev.userId}::${rev.productId}`) ? 1 : 0;
  reviewedProductIds.add(rev.productId);
  db.prepare(`
    INSERT INTO product_reviews (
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
    isVerified,
    rev.helpful,
    rev.status,
    rev.note,
    ts,
    ts
  );
}

// Re-sync rating/reviewCount on reviewed products from approved DB reviews + existing seed reviews
for (const productId of reviewedProductIds) {
  const row = db.prepare('SELECT data_json FROM products WHERE id = ?').get(productId);
  if (!row) continue;
  const parsed = JSON.parse(row.data_json);
  const approvedDb = db.prepare("SELECT id, rating FROM product_reviews WHERE product_id = ? AND status = 'approved'").all(productId);
  if (approvedDb.length > 0) {
    const dbIds = new Set(approvedDb.map((r) => r.id));
    const seedRatings = (parsed.reviews || []).filter((r) => !dbIds.has(r.id)).map((r) => Number(r.rating || 5));
    const combined = [...seedRatings, ...approvedDb.map((r) => Number(r.rating))];
    parsed.rating = Number((combined.reduce((s, v) => s + v, 0) / combined.length).toFixed(1));
    parsed.reviewCount = combined.length;
    db.prepare('UPDATE products SET data_json = ? WHERE id = ?').run(JSON.stringify(parsed), productId);
  }
}

// Inventory Logs (10 records across reasons)
const invEntries = [
  { id: 'inv-vy-1', prod: p0, prev: 24, adj: -1, next: 23, reason: 'order_sale', note: 'Order #VY-2026-9001', days: 5 },
  { id: 'inv-vy-2', prod: p3, prev: 12, adj: -8, next: 4, reason: 'correction', note: 'Atelier boutique display allocation', days: 2 },
  { id: 'inv-vy-3', prod: p4, prev: 10, adj: -8, next: 2, reason: 'damaged', note: 'Quality control reserve adjustment', days: 1 },
  { id: 'inv-vy-4', prod: p1, prev: 19, adj: 1, next: 20, reason: 'return_restock', note: 'Return RET-2026-0101 passed inspection', days: 1 },
  { id: 'inv-vy-5', prod: p5, prev: 9, adj: -4, next: 5, reason: 'order_sale', note: 'Wedding showcase pre-allocation', days: 3 },
  { id: 'inv-vy-6', prod: p2, prev: 14, adj: 4, next: 18, reason: 'restock', note: 'Moradabad brass atelier batch replenishment', days: 6 },
  { id: 'inv-vy-7', prod: p6, prev: 20, adj: -2, next: 18, reason: 'order_sale', note: 'Order #VY-2026-9008 hamper dispatch', days: 14 },
  { id: 'inv-vy-8', prod: p7, prev: 15, adj: -1, next: 14, reason: 'order_sale', note: 'Order #VY-2026-9003 dispatch', days: 3 },
  { id: 'inv-vy-9', prod: p2, prev: 18, adj: -1, next: 17, reason: 'damaged', note: 'Return RET-2026-0106 damaged brass rim quarantine', days: 34 },
  ...(pOut ? [{ id: 'inv-vy-10', prod: pOut, prev: 5, adj: -5, next: 0, reason: 'order_sale', note: 'Seasonal showcase sell-out', days: 3 }] : [])
];
for (const entry of invEntries) {
  db.prepare(`
    INSERT OR REPLACE INTO inventory_logs (
      id, product_id, sku, product_name, previous_quantity, adjusted_quantity, new_quantity, reason, note, admin_id, admin_name, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'staff-vy-02', 'Arjun Mehta', ?)
  `).run(entry.id, entry.prod.id, entry.prod.sku || '', entry.prod.name, entry.prev, entry.adj, entry.next, entry.reason, entry.note, isoDaysAgo(entry.days));
}

// Loyalty Ledger
const loyaltyEntries = [
  { id: 'loy-vy-1', userId: 'cust-vy-01', delta: 450, balance: 1840, reason: 'order_reward', note: 'VY-2026-9001 couture bonus points', days: 5 },
  { id: 'loy-vy-2', userId: 'cust-vy-02', delta: 600, balance: 2450, reason: 'tier_upgrade', note: 'Platinum Inner Circle welcome privilege', days: 7 },
  { id: 'loy-vy-3', userId: 'cust-vy-03', delta: 220, balance: 920, reason: 'concierge_bonus', note: 'Bengaluru Diwali showcase bonus', days: 3 },
  { id: 'loy-vy-4', userId: 'cust-vy-04', delta: -250, balance: 640, reason: 'reward_redemption', note: 'Complimentary silk monogram gift sleeve privilege', days: 2 },
  { id: 'loy-vy-5', userId: 'cust-vy-07', delta: 520, balance: 1560, reason: 'order_reward', note: 'VY-2026-9008 bridal jewellery milestone', days: 10 }
];
for (const loy of loyaltyEntries) {
  db.prepare(`
    INSERT OR REPLACE INTO loyalty_ledger (id, user_id, delta, balance_after, reason, note, actor_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'staff-vy-01', ?)
  `).run(loy.id, loy.userId, loy.delta, loy.balance, loy.reason, loy.note, isoDaysAgo(loy.days));
}

// Contact Inquiries
const inquiries = [
  {
    id: 'inq-vy-1',
    name: 'Sakshi Patil',
    email: 'sakshi.patil@example.com',
    subject: 'Custom blouse tailoring consultation for wedding trousseau',
    message: 'Would like guidance on matching brocade drape measurements for order VY-2026-9001.',
    status: 'new',
    days: 0
  },
  {
    id: 'inq-vy-2',
    name: 'Akshata Chavan',
    email: 'akshata.chavan@example.com',
    subject: 'Bespoke corporate Diwali brass hampers (25 units)',
    message: 'Checking lead time and monogramming options for Bengaluru leadership gifts.',
    status: 'in_progress',
    days: 2
  },
  {
    id: 'inq-vy-3',
    name: 'Swapnali Patil',
    email: 'swapnali.patil@example.com',
    subject: 'Authenticity certificate copy request',
    message: 'Kindly confirm certificate number for Kolhapur delivery.',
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
const currentSnapshotGmv = qaOrders
  .filter((ord) => ord.daysAgo <= 30 && ord.status !== 'cancelled')
  .reduce((sum, ord) => {
    const subtotal = ord.items.reduce((s, item) => s + item.unitPrice * item.quantity, 0);
    return sum + Math.max(499, subtotal - (ord.discountAmount || 0));
  }, 0);
const abandonedCartTotal = prodMeta(p1).unitPrice + prodMeta(p2).unitPrice * 2 + prodMeta(p0).unitPrice;
db.prepare(`
  INSERT OR REPLACE INTO insight_snapshots (id, granularity, metrics_json, created_by, created_at)
  VALUES (?, 'weekly', ?, 'devika.menon@example.com', ?)
`).run(
  'snap-vy-weekly-1',
  JSON.stringify({
    grossMerchandiseValue: currentSnapshotGmv,
    repeatCustomerRate: 56,
    abandonedCartValue: abandonedCartTotal,
    topCategory: p1.category || 'jewellery'
  }),
  isoDaysAgo(1)
);

// Audit Logs & CMS Publication History
const auditSeed = [
  { id: 'aud-vy-1', actorId: 'staff-vy-01', actorName: 'Priya Sharma', actorRole: 'order_manager', action: 'shipment.updated', entity: 'order', targetId: 'VY-2026-9001', days: 2 },
  { id: 'aud-vy-2', actorId: 'staff-vy-02', actorName: 'Arjun Mehta', actorRole: 'inventory_manager', action: 'inventory.adjusted', entity: 'product', targetId: p3.id, days: 2 },
  { id: 'aud-vy-3', actorId: 'staff-vy-03', actorName: 'Neha Joshi', actorRole: 'customer_support', action: 'review.moderated', entity: 'product_review', targetId: 'rev-vy-10', days: 1 },
  { id: 'aud-vy-4', actorId: 'staff-vy-04', actorName: 'Kabir Verma', actorRole: 'content_manager', action: 'publish', entity: 'store_content', targetId: 'store_content', days: 1 },
  { id: 'aud-vy-5', actorId: 'staff-vy-05', actorName: 'Devika Menon', actorRole: 'analyst', action: 'insights.snapshot_saved', entity: 'insight_snapshot', targetId: 'snap-vy-weekly-1', days: 1 },
  { id: 'aud-vy-6', actorId: 'staff-vy-06', actorName: 'Rahul Verma', actorRole: 'admin', action: 'coupon.updated', entity: 'coupon', targetId: 'HERITAGE15', days: 1 },
  { id: 'aud-vy-7', actorId: 'staff-vy-01', actorName: 'Priya Sharma', actorRole: 'order_manager', action: 'return.status_updated', entity: 'return_request', targetId: 'RET-2026-0104', days: 1 },
  { id: 'aud-vy-8', actorId: 'staff-vy-01', actorName: 'Priya Sharma', actorRole: 'order_manager', action: 'refund.updated', entity: 'refund_record', targetId: 'REF-2026-0103', days: 33 }
];
for (const log of auditSeed) {
  db.prepare(`
    INSERT OR REPLACE INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_entity, target_id, metadata_json, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, '127.0.0.1', ?)
  `).run(log.id, log.actorId, log.actorName, log.actorRole, log.action, log.entity, log.targetId, JSON.stringify({ source: 'admin_console' }), isoDaysAgo(log.days));
}

// Admin Notifications
const notificationSeeds = [
  { id: 'notif-vy-1', eventKey: 'vy:order:9006', type: 'new_order', severity: 'info', title: 'New Order #VY-2026-9006', message: 'Swapnali Patil placed a COD order.', targetTab: 'orders', entityId: 'VY-2026-9006', days: 0 },
  { id: 'notif-vy-2', eventKey: 'vy:return:02', type: 'return_requested', severity: 'warning', title: 'Return Request RET-2026-0102', message: 'Sakshi Patil logged a return request for VY-2026-9001.', targetTab: 'returns', entityId: 'RET-2026-0102', days: 1 },
  { id: 'notif-vy-3', eventKey: 'vy:refund:02', type: 'refund_status', severity: 'critical', title: 'Manual Refund Retry Required', message: 'REF-2026-0102 for VY-2026-9007 requires beneficiary IFSC verification.', targetTab: 'refunds', entityId: 'REF-2026-0102', days: 4 },
  { id: 'notif-vy-4', eventKey: 'vy:stock:low', type: 'low_stock', severity: 'warning', title: `Low Stock Alert: ${p4.name}`, message: 'Only 2 units remain below threshold (6).', targetTab: 'inventory', entityId: p4.id, days: 1 }
];
for (const n of notificationSeeds) {
  db.prepare(`
    INSERT OR IGNORE INTO admin_notifications (id, event_key, type, severity, title, message, target_tab, entity_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(n.id, n.eventKey, n.type, n.severity, n.title, n.message, n.targetTab, n.entityId, isoDaysAgo(n.days));
}

db.prepare(`
  INSERT OR REPLACE INTO cms_publication_history (id, content_key, action, snapshot_json, actor_id, created_at)
  VALUES (?, 'store_content', 'publish', ?, 'staff-vy-04', ?)
`).run('pub-vy-1', JSON.stringify({ heroEdition: 'Festive Atelier Edit', published: true }), isoDaysAgo(2));

db.prepare(`
  INSERT OR REPLACE INTO cms_publication_history (id, content_key, action, snapshot_json, actor_id, created_at)
  VALUES (?, 'brand_story', 'draft', ?, 'staff-vy-04', ?)
`).run('pub-vy-2', JSON.stringify({ chapterCount: 4, status: 'draft' }), isoDaysAgo(1));

// Notification channel delivery records & admin inbox preferences
const primaryAdmins = db.prepare("SELECT id FROM users WHERE role = 'admin'").all();
for (const adminUser of primaryAdmins) {
  db.prepare(`
    INSERT OR REPLACE INTO admin_notification_preferences (user_id, preferences_json, updated_at)
    VALUES (?, ?, ?)
  `).run(
    adminUser.id,
    JSON.stringify({ orders: true, inventory: true, customers: true, returns: true, refunds: true, inquiries: true }),
    isoDaysAgo(1)
  );
}

db.prepare(`
  INSERT OR IGNORE INTO notification_channel_settings (id, settings_json, updated_by, updated_at)
  VALUES ('global', ?, 'staff-vy-01', ?)
`).run(JSON.stringify({ emailEnabled: true, whatsappEnabled: true, events: { return_requested: true, return_approved: true, refund_initiated: true } }), isoDaysAgo(1));

db.prepare(`
  INSERT OR IGNORE INTO notification_deliveries (
    id, event_key, event_type, entity_type, entity_id, order_id, return_id,
    recipient_user_id, audience, channel, status, attempt_count, last_error, created_at, updated_at
  ) VALUES (?, ?, 'return_requested', 'return', 'RET-2026-0102', 'VY-2026-9001', 'RET-2026-0102', ?, 'customer', 'email', 'delivered', 1, '', ?, ?)
`).run('deliv-vy-1', 'vy:RET-2026-0102', 'cust-vy-01', isoDaysAgo(1), isoDaysAgo(1));

db.prepare(`
  INSERT OR IGNORE INTO notification_deliveries (
    id, event_key, event_type, entity_type, entity_id, order_id, return_id,
    recipient_user_id, audience, channel, status, attempt_count, last_error, created_at, updated_at
  ) VALUES (?, ?, 'refund_failed', 'refund', 'REF-2026-0102', 'VY-2026-9007', '', ?, 'customer', 'whatsapp', 'failed', 2, 'Recipient WhatsApp opt-in unavailable — retry queued', ?, ?)
`).run('deliv-vy-2', 'vy:REF-2026-0102:whatsapp', 'cust-vy-05', isoDaysAgo(4), isoDaysAgo(4));

// Media Library Assets
const jpegDimensions = (buf) => {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return { width: 1200, height: 800 };
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) { offset += 1; continue; }
    const marker = buf[offset + 1];
    const length = buf.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > buf.length) break;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return { width: buf.readUInt16BE(offset + 7), height: buf.readUInt16BE(offset + 5) };
    }
    offset += 2 + length;
  }
  return { width: 1200, height: 800 };
};

const mediaSeedSpecs = [
  {
    id: 'media-vy-couture',
    filename: 'vy-media-couture.jpg',
    originalName: 'royal-couture-atelier.jpg',
    filePath: resolve(projectRoot, 'src', 'assets', 'images', 'hero_royal_couture_1793694603599.jpg'),
    altText: 'Crimson Banarasi Katan silk couture saree draped in a candlelit Indian palace salon'
  },
  {
    id: 'media-vy-polki',
    filename: 'vy-media-polki.jpg',
    originalName: 'polki-emerald-jewels.jpg',
    filePath: resolve(projectRoot, 'src', 'assets', 'images', 'hero_polki_jewels_1793694605573.jpg'),
    altText: 'Uncut Polki diamond and emerald bridal choker with meenakari reverse detailing'
  },
  {
    id: 'media-vy-loom',
    filename: 'vy-media-loom.jpg',
    originalName: 'heritage-silk-loom.jpg',
    filePath: resolve(projectRoot, 'src', 'assets', 'images', 'editorial_silk_loom_1793694607835.jpg'),
    altText: 'Master weaver working pure gold zari threads on a traditional Katan silk pit loom'
  },
  {
    id: 'media-vy-brass',
    filename: 'vy-media-brass.jpg',
    originalName: 'moradabad-brass-living.jpg',
    filePath: resolve(projectRoot, 'src', 'assets', 'images', 'hero_brass_living_1793694607275.jpg'),
    altText: 'Hand-hammered Moradabad brass urli bowl and warm sanctuary home styling'
  }
];

for (const asset of mediaSeedSpecs) {
  try {
    const buf = readFileSync(asset.filePath);
    const dims = jpegDimensions(buf);
    const bytes = new Uint8Array(new ArrayBuffer(buf.length));
    bytes.set(buf);
    db.prepare(`
      INSERT OR IGNORE INTO media_assets (
        id, filename, original_name, mime_type, size_bytes, width, height, alt_text, content, created_at, updated_at
      ) VALUES (?, ?, ?, 'image/jpeg', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      asset.id,
      asset.filename,
      asset.originalName,
      buf.length,
      dims.width,
      dims.height,
      asset.altText,
      bytes,
      isoDaysAgo(3),
      isoDaysAgo(1)
    );
  } catch (err) {
    console.warn(`Skipped media asset ${asset.id}:`, err.message);
  }
}

// Homepage Banners across live, scheduled, and paused states
const qaBanners = [
  {
    id: 'banner-vy-couture',
    kicker: 'Couture & Handloom Pavilion',
    edition: '2026 Grand Edit',
    title: 'The Royal Opulence of Varanasi & Rajputana',
    subtitle: 'Pure Katan silk Banarasi sarees, hand-embroidered raw silk sherwanis, and gossamer organza lehengas woven by generational master looms.',
    image: '/api/media/media-vy-couture',
    imageAlt: 'Royal Banarasi silk couture collection at VYORA Atelier',
    category: 'fashion',
    ctaText: 'Explore Couture & Sarees',
    secondaryCta: 'Shop All 12 Departments',
    secondaryCategory: 'all',
    active: true,
    startsAt: '',
    endsAt: ''
  },
  {
    id: 'banner-vy-polki',
    kicker: 'Fine Jewellery & Bridal Vault',
    edition: 'Johari Bazaar Atelier',
    title: 'Uncut Polki, Emeralds & Temple Heirlooms',
    subtitle: 'Hallmarked 925 sterling silver and 22K gold vermeil chokers, Navratna kadas, and baroque pearl jhumkas crafted with lifetime plating assurance.',
    image: '/api/media/media-vy-polki',
    imageAlt: 'Uncut Polki diamond and emerald necklace suite',
    category: 'jewellery',
    ctaText: 'Discover Fine Jewellery',
    secondaryCta: 'Bridal Potlis & Footwear',
    secondaryCategory: 'footwear',
    active: true,
    startsAt: '',
    endsAt: ''
  },
  {
    id: 'banner-vy-brass',
    kicker: 'Sanctuary Home & Gifting',
    edition: 'Artisanal Living',
    title: 'Hand-Hammered Brass & Block-Printed Linens',
    subtitle: 'Moradabad solid peetal urlis, Sanganer mulmul cotton dohars, carved Sheesham diffuser lamps, and bespoke festive gift trunks.',
    image: '/api/media/media-vy-brass',
    imageAlt: 'Hand-hammered Moradabad brass urli and carved decor',
    category: 'home',
    ctaText: 'Shop Home & Living',
    secondaryCta: 'Explore Gifting Vault',
    secondaryCategory: 'gifting',
    active: true,
    startsAt: '',
    endsAt: ''
  },
  {
    id: 'banner-vy-scheduled-diwali',
    kicker: 'Upcoming Seasonal Showcase',
    edition: 'Festive Preview',
    title: 'Heirloom Trousseau & Temple Silk Edition',
    subtitle: 'Scheduled festive showcase featuring limited-run Kanjivaram and Paithani weaves reserved for VIP early access.',
    image: '/api/media/media-vy-loom',
    imageAlt: 'Master silk weaver preparing gold zari threads',
    category: 'fashion',
    ctaText: 'Preview Festive Edit',
    secondaryCta: 'Browse Fine Jewellery',
    secondaryCategory: 'jewellery',
    active: true,
    startsAt: isoDaysAgo(-14),
    endsAt: isoDaysAgo(-45)
  },
  {
    id: 'banner-vy-paused-archive',
    kicker: 'Atelier Archive Draft',
    edition: 'Paused Campaign',
    title: 'Monsoon Craft & Cane Studio Spotlight',
    subtitle: 'Seasonal craft story held in paused archive between editions.',
    image: '/api/media/media-vy-brass',
    imageAlt: 'Craft archive spotlight',
    category: 'home',
    ctaText: 'View Craft',
    secondaryCta: 'All Collections',
    secondaryCategory: 'all',
    active: false,
    startsAt: '',
    endsAt: ''
  }
];

db.prepare('DELETE FROM home_banners').run();
const insertBanner = db.prepare('INSERT INTO home_banners (id, position, data_json) VALUES (?, ?, ?)');
qaBanners.forEach((banner, idx) => {
  insertBanner.run(banner.id, idx, JSON.stringify(banner));
});

const qaStoreContent = {
  about: {
    eyebrow: 'The Maison & The Mission',
    title: 'Crafting Contemporary Indian Luxury from Ancient Loom Roots',
    description: 'Headquartered in Pune, Maharashtra, India, VYORA unites generational master weavers, silversmiths, perfumers, and contemporary designers on a curated Indian marketplace.',
    promiseTitle: 'Our Sacred Promise',
    promiseDescription: 'Zero Imitations. 100% Certified Direct Artisan Hands.'
  },
  contact: {
    eyebrow: 'Atelier Concierge',
    title: 'We Are Here to Assist You',
    description: 'From bespoke multi-category consultations to white-glove consignment dispatch updates from Pune, Maharashtra, India, our concierge team is at your service.',
    email: 'concierge@vyora.in',
    hours: 'Mon – Sat · 10:00 AM to 8:00 PM IST',
    location: 'Pune, Maharashtra, India',
    conciergeTitle: 'Private Styling & Trousseau Concierge',
    conciergeDescription: 'Book an appointment with our textile archivists and bridal stylists for custom trousseau curation and corporate festive gifting.'
  },
  faq: {
    eyebrow: 'Patron Assistance',
    title: 'Frequently Asked Questions',
    description: 'Guidance on Silk Mark certification, BIS hallmarking, domestic dispatch timelines, and 7-day return inspections.',
    items: [
      {
        category: 'Authenticity & Craft',
        question: 'Do VYORA handloom sarees and jewellery carry certification?',
        answer: 'Yes. Every pure silk weave includes a Silk Mark India tag and artisan provenance card, while 925 sterling silver pieces carry BIS hallmark certification.'
      },
      {
        category: 'Shipping & Returns',
        question: 'How long does insured courier dispatch take from Pune?',
        answer: 'Metro deliveries arrive in 2–4 business days with real-time tracking, and unworn orders are eligible for a 7-day reverse-pickup quality inspection.'
      }
    ]
  },
  policies: {
    shipping: {
      title: 'Insured Atelier Shipping Policy',
      summary: 'Complimentary white-glove shipping on orders above ₹1,999 with hub-to-door tracking.',
      body: 'Orders are dispatched from our Pune, Maharashtra fulfillment studio via BlueDart Express, Delhivery Air, and DTDC Priority.\n\nExpress metro orders ship within 24 business hours with full transit insurance.'
    },
    returns: {
      title: '7-Day Returns & Inspection Policy',
      summary: 'Hassle-free 7-day reverse pickup with transparent atelier inspection updates.',
      body: 'Items returned unworn with original tags, muslin wraps, and authenticity seals undergo same-day inspection at our Pune hub before refund settlement.'
    },
    privacy: {
      title: 'Patron Privacy Charter',
      summary: 'Strict encryption and zero third-party brokerage of patron contact or address records.',
      body: 'VYORA collects only order fulfillment and concierge service records needed to deliver your purchases safely across India.'
    },
    terms: {
      title: 'Terms of Patronage',
      summary: 'Transparent pricing in INR (inclusive of applicable GST) and artisanal variance disclosures.',
      body: 'Because genuine handloom weaves and hand-set polki creations are crafted by individual artisans, subtle variations celebrate authentic provenance.'
    }
  },
  footer: {
    description: 'Modern Indian luxury marketplace celebrating Katan silks, uncut Polki heirlooms, Ayurvedic botanicals, and artisanal brass living.',
    email: 'concierge@vyora.in',
    newsletterTitle: 'Join The VYORA Patron List',
    newsletterDescription: 'Receive private previews of limited-loom drops, atelier notes, and seasonal curation releases.'
  },
  seo: {
    title: 'VYORA — Modern Indian Luxury Marketplace',
    description: 'Curated destination for Banarasi handlooms, hallmarked Polki jewellery, Ayurvedic beauty, acoustic tech, and artisanal brass living.',
    keywords: 'VYORA, Indian luxury marketplace, Banarasi saree, Polki jewellery, Ayurvedic skincare, Moradabad brass',
    ogTitle: 'VYORA — Modern Indian Luxury Marketplace',
    ogDescription: 'Certified Indian couture, fine jewellery, botanical beauty, and heirloom craft delivered across India.'
  },
  storySections: [
    {
      id: 'story-vy-loom',
      kind: 'editorial',
      eyebrow: 'Heritage Loom Study',
      heading: 'Katan Silk & Real Zari Weaving',
      description: 'Each ceremonial weave spends four to six weeks on pit looms in Varanasi before finishing and inspection at our Pune studio.',
      image: '/api/media/media-vy-loom',
      imageAlt: 'Master handloom weaver working silk threads',
      ctaLabel: 'Explore Couture Collection',
      category: 'fashion',
      active: true
    },
    {
      id: 'story-vy-polki',
      kind: 'featured-collections',
      eyebrow: 'Johari Bazaar Capsule',
      heading: 'Bridal Polki & Temple Silver',
      description: 'Hand-set uncut stones framed in 22K gold vermeil over hallmarked 925 sterling silver with lifetime re-plating support.',
      image: '/api/media/media-vy-polki',
      imageAlt: 'Bridal uncut Polki emerald necklace',
      ctaLabel: 'Browse Fine Jewellery',
      category: 'jewellery',
      active: true
    }
  ]
};

const qaBrandStory = {
  title: 'From Generational Craft Guilds to Contemporary Homes',
  introduction: 'VYORA partners directly with 140+ master weaver clusters, Jaipur meenakari workshops, and Moradabad metal studios—ensuring transparent provenance and heirloom permanence.',
  mission: 'Elevate living Indian craft with certified materials, equitable maker compensation, and museum-grade archival packaging.',
  vision: 'To become India’s most trusted house of contemporary craft across wardrobe, jewellery, apothecary, and sanctuary living.',
  values: ['Silk Mark & BIS Hallmarked', 'Direct Artisan Guilds', 'Small-Batch Botanicals', 'White-Glove Fulfillment'],
  milestones: [
    {
      id: 'mile-vy-2021',
      year: '2021',
      title: 'Pune Flagship Curation Studio Founded',
      description: 'Established our quality & archival inspection atelier in Deccan Gymkhana, Pune with 18 master loom families.',
      image: '/api/media/media-vy-loom',
      imageAlt: 'Silk loom artisans collaborating with studio curators'
    },
    {
      id: 'mile-vy-2024',
      year: '2024',
      title: 'Johari & Apothecary Pavilion Launch',
      description: 'Expanded into hallmarked 925 Polki jewellery, Kannauj botanical perfumery, and acoustic walnut-and-brass tech.',
      image: '/api/media/media-vy-polki',
      imageAlt: 'Polki emerald heirloom jewellery suite'
    }
  ]
};

const cmsColumns = new Set(db.prepare('PRAGMA table_info(cms_settings)').all().map((c) => c.name));
const writeCms = (key, payloadObj) => {
  const raw = JSON.stringify(payloadObj);
  if (cmsColumns.has('key') && cmsColumns.has('data_json') && !cmsColumns.has('id')) {
    db.prepare('INSERT INTO cms_settings (key, data_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET data_json = excluded.data_json').run(key, raw);
  } else {
    db.prepare('INSERT INTO cms_settings (id, content_json) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET content_json = excluded.content_json, updated_at = CURRENT_TIMESTAMP').run(key, raw);
  }
};

writeCms('store_content', { draft: qaStoreContent, published: qaStoreContent, updatedAt: isoDaysAgo(1) });
writeCms('brand_story', { draft: qaBrandStory, published: qaBrandStory, updatedAt: isoDaysAgo(1) });
writeCms('admin_settings', {
  lowStockThreshold: 8,
  storeName: 'VYORA Indian Luxury',
  supportEmail: 'concierge@vyora.in',
  supportPhone: '+91 20 2553 9100',
  city: 'Pune',
  state: 'Maharashtra',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  updatedAt: isoDaysAgo(1)
});

console.log(`Seeded isolated QA database cleanly at ${resolvedDbPath}`);
