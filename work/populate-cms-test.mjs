import { DatabaseSync } from 'node:sqlite';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const base = process.env.VYORA_TEST_API_URL || 'http://127.0.0.1:3017';
const dbPath = resolve(process.env.VYORA_TEST_DATABASE_PATH || '');
const isolatedRoot = resolve(process.cwd(), 'data', 'isolated-test');
const relativeDbPath = relative(isolatedRoot, dbPath);
if (!process.env.VYORA_TEST_DATABASE_PATH || !dbPath.endsWith('.sqlite') || relativeDbPath === '..' || relativeDbPath.startsWith(`..${sep}`) || isAbsolute(relativeDbPath)) {
  throw new Error('Seed script requires VYORA_TEST_DATABASE_PATH inside data/isolated-test.');
}
const call = async (path, { token, method = 'GET', body } = {}) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}: ${data.error || JSON.stringify(data)}`);
  return data;
};

const health = await call('/api/health');
if (health.testMode !== true) throw new Error('Refusing to seed: API server is not running with VYORA_TEST_MODE=1.');
const adminLogin = await call('/api/auth/login', {
  method: 'POST',
  body: { identity: process.env.VYORA_TEST_ADMIN_EMAIL, password: process.env.VYORA_TEST_ADMIN_PASSWORD }
});
const adminToken = adminLogin.sessionToken;
if (adminLogin.user?.role !== 'admin' || !adminToken) throw new Error('Isolated test admin login failed.');
const admin = (path, options = {}) => call(path, { ...options, token: adminToken });
const productsResponse = await admin('/api/admin/products');
const productTemplate = productsResponse.products.find((product) => product.category === 'fashion');
if (!productTemplate) throw new Error('Fashion product template is missing');

const addedProducts = [];
for (const draft of [
  { name: 'Marigold Banarasi Silk Dupatta', category: 'fashion', sku: 'VY-TEST-SILK-01', originalPrice: 6200, discountPrice: 4650, stockQuantity: 36, lowStockThreshold: 8, subCategory: 'Dupattas' },
  { name: 'Temple Filigree Jhumka Earrings', category: 'jewellery', sku: 'VY-TEST-JEW-01', originalPrice: 3900, discountPrice: 3120, stockQuantity: 22, lowStockThreshold: 6, subCategory: 'Earrings' },
  { name: 'Kumkumadi Radiance Night Elixir', category: 'beauty', sku: 'VY-TEST-BEAUTY-01', originalPrice: 2800, discountPrice: 2240, stockQuantity: 7, lowStockThreshold: 10, subCategory: 'Skin Care' }
]) {
  const payload = {
    ...productTemplate,
    ...draft,
    brand: 'VYORA',
    tagline: 'Thoughtfully selected for the VYORA edit',
    description: `${draft.name}, finished in small batches with a focus on material, craft and everyday wearability.`,
    discountPercent: Math.round((1 - draft.discountPrice / draft.originalPrice) * 100),
    rating: 4.7,
    reviewCount: 28,
    inStock: draft.stockQuantity > 0,
    highlights: ['Carefully finished', 'Gift-ready packaging', 'Made for repeat wear'],
    featured: false,
    isBestseller: false,
    isNewArrival: true
  };
  const result = await admin('/api/admin/products', { method: 'POST', body: payload });
  addedProducts.push(result.product);
}

const names = [
  ['Aarohi Mehta', 'aarohi.mehta@example.invalid', '919880001001', 'Gold'],
  ['Kabir Rao', 'kabir.rao@example.invalid', '919880001002', 'Silver'],
  ['Mira Nair', 'mira.nair@example.invalid', '919880001003', 'Platinum'],
  ['Ishaan Kapoor', 'ishaan.kapoor@example.invalid', '919880001004', 'Gold'],
  ['Diya Shah', 'diya.shah@example.invalid', '919880001005', 'Silver'],
  ['Arjun Iyer', 'arjun.iyer@example.invalid', '919880001006', 'Silver']
];
const customers = [];
for (const [name, email, phone, tier] of names) {
  const result = await call('/api/auth/signup', {
    method: 'POST',
    body: { name, email, phone, password: 'VyoraCustomer!2026' }
  });
  customers.push({ ...result.user, token: result.sessionToken, tier });
}

const catalog = [...addedProducts, ...productsResponse.products]
  .filter((product) => product.isActive !== false && product.stockQuantity > 3 && product.discountPrice >= 2200);
const coupons = ['VYORA10', 'FESTIVE25', 'FIRST500', 'ROYAL1000'];
const orders = [];
let cursor = 0;
for (const [customerIndex, customer] of customers.entries()) {
  for (let orderNumber = 0; orderNumber < 3; orderNumber += 1) {
    const couponCode = (customerIndex === 5 && orderNumber === 2)
      ? ''
      : coupons[(customerIndex * 3 + orderNumber) % coupons.length];
    const minimum = couponCode === 'ROYAL1000' ? 8000 : couponCode === 'FESTIVE25' ? 3999 : couponCode === 'FIRST500' ? 1999 : 999;
    let product = catalog.find((item, offset) => offset >= cursor && item.discountPrice >= minimum);
    if (!product) product = catalog.find((item) => item.discountPrice >= minimum);
    if (!product) throw new Error(`No catalog product meets the minimum for ${couponCode || 'uncouponed checkout'}`);
    cursor = (catalog.indexOf(product) + 1) % catalog.length;
    await call('/api/cart/items', {
      token: customer.token,
      method: 'POST',
      body: { productId: product.id, quantity: 1 }
    });
    const checkout = await call('/api/orders', {
      token: customer.token,
      method: 'POST',
      body: {
        idempotencyKey: `vyora-cms-fixture-${customerIndex}-${orderNumber}-2026`,
        paymentMethod: 'COD',
        deliverySpeed: (customerIndex + orderNumber) % 4 === 0 ? 'express' : 'standard',
        couponCode: couponCode || undefined,
        giftWrap: orderNumber === 2,
        address: {
          fullName: customer.name,
          phone: customer.phone,
          pincode: ['400001', '560001', '110001', '700001', '500001', '600001'][customerIndex],
          city: ['Mumbai', 'Bengaluru', 'New Delhi', 'Kolkata', 'Hyderabad', 'Chennai'][customerIndex],
          state: ['Maharashtra', 'Karnataka', 'Delhi', 'West Bengal', 'Telangana', 'Tamil Nadu'][customerIndex],
          street: `${12 + orderNumber} ${['Kala Ghoda Lane', 'Church Street', 'Lodhi Estate', 'Park Street', 'Banjara Hills Road', 'Alwarpet Main Road'][customerIndex]}`,
          type: orderNumber === 1 ? 'Work' : 'Home'
        }
      }
    });
    orders.push({ order: checkout.order, customer, product, couponCode });
  }
}

const patchStatus = async (order, customer, status) => admin(`/api/orders/${encodeURIComponent(order.id)}/status`, {
  method: 'PATCH', body: { status, note: `Test fixture fulfillment: ${status}` }
});
const transition = async (record, statuses) => {
  let current = record.order;
  for (const status of statuses) {
    const result = await patchStatus(current, record.customer, status);
    current = result.order;
  }
  record.order = current;
};
await transition(orders[0], ['confirmed', 'packed', 'out_for_delivery', 'delivered']);
await transition(orders[6], ['confirmed', 'processing', 'packed', 'shipped', 'delivered']);
await transition(orders[1], ['confirmed', 'processing', 'packed', 'shipped']);
await transition(orders[2], ['confirmed', 'processing']);
await transition(orders[17], ['cancelled']);

const returnResult = await call('/api/returns', {
  token: orders[0].customer.token,
  method: 'POST',
  body: {
    orderId: orders[0].order.id,
    reason: 'other',
    description: 'The occasion has passed and the piece is still unused in its original packaging.',
    items: [{ productId: orders[0].product.id, quantity: 1 }]
  }
});
await admin(`/api/admin/returns/${encodeURIComponent(returnResult.returnRequest.id)}/status`, {
  method: 'PATCH', body: { status: 'approved', adminNotes: 'Approved for inspection at the fulfilment centre.' }
});
await admin('/api/admin/refunds', {
  method: 'POST',
  body: {
    orderId: orders[6].order.id,
    mode: 'manual',
    method: 'manual_cod',
    amount: Math.min(325, Math.round(orders[6].order.total / 2)),
    idempotencyKey: 'vyora-cms-test-refund-001',
    referenceId: 'VY-TEST-PAYOUT-001',
    notes: 'Test fixture refund for a delivered COD order.',
    markCompleted: true
  }
});

const inventoryTarget = addedProducts[0];
await admin('/api/admin/inventory/adjust', {
  method: 'POST',
  body: {
    productId: inventoryTarget.id,
    adjustment: -4,
    reason: 'damaged',
    note: 'Four units held after a quality check in the test inventory run.'
  }
});
for (const [index, customer] of customers.entries()) {
  await admin('/api/admin/loyalty/adjust', {
    method: 'POST',
    body: {
      customerId: customer.id,
      delta: [120, 55, 230, 95, 40, 75][index],
      reason: 'welcome_bonus',
      note: 'VYORA Club welcome points in the isolated test store.'
    }
  });
}

for (const [name, email, subject, message] of [
  ['Tara Khanna', 'tara.khanna@example.invalid', 'Sizing help for the new festive edit', 'Could you share the garment measurements for the festive kurta before I place an order?'],
  ['Dev Malhotra', 'dev.malhotra@example.invalid', 'Gift packaging for a special order', 'I would like to confirm whether a handwritten note can be included with a gift shipment.'],
  ['Naina Bose', 'naina.bose@example.invalid', 'Order delivery update request', 'Please help me understand the delivery window for a recent VYORA order to Kolkata.'],
  ['Rohan Pillai', 'rohan.pillai@example.invalid', 'Jewellery care guidance', 'Could you send care instructions for the plated jewellery pieces in your current edit?']
]) {
  await call('/api/contact/inquiries', { method: 'POST', body: { name, email, subject, message } });
}

await admin('/api/admin/insights/snapshots', { method: 'POST', body: { granularity: 'monthly' } });
await admin('/api/admin/content/home-banners', {
  method: 'PUT',
  body: {
    banners: [
      { id: 'test-marigold-edit', kicker: 'VYORA TEST EDIT', edition: 'Festive collection', title: 'The Marigold Silk Edit', subtitle: 'Hand-finished heirloom textures for celebratory dressing.', image: productTemplate.primaryImage, imageAlt: 'Model wearing embroidered Indian occasionwear', ctaText: 'Explore the edit', secondaryCta: 'Shop jewellery', category: 'fashion', secondaryCategory: 'jewellery', active: true },
      { id: 'test-everyday-rituals', kicker: 'VYORA TEST EDIT', edition: 'Everyday rituals', title: 'A considered beauty ritual', subtitle: 'Bring a little ceremony to the everyday.', image: addedProducts[2].primaryImage, imageAlt: 'VYORA beauty edit product', ctaText: 'Discover beauty', secondaryCta: 'Shop gifting', category: 'beauty', secondaryCategory: 'gifting', active: true }
    ]
  }
});

const policy = (title, summary, body) => ({ title, summary, body });
await admin('/api/admin/content/settings', {
  method: 'PUT',
  body: {
    content: {
      about: { eyebrow: 'Our point of view', title: 'An Indian expression of modern luxury', description: 'VYORA brings together considered Indian craft and contemporary design for the rituals of everyday life.', promiseTitle: 'Craft, considered', promiseDescription: 'We select pieces for their materials, makers and lasting place in a wardrobe.' },
      contact: { eyebrow: 'The concierge', title: 'We are here to help', description: 'Our care team can help with orders, fit, gifting and product details.', email: 'care@vyora.example', hours: 'Monday to Saturday, 10 am to 6 pm IST', location: 'Mumbai, India', conciergeTitle: 'Personal assistance', conciergeDescription: 'Write to our concierge for considered support with your VYORA order.' },
      faq: { eyebrow: 'Good to know', title: 'Frequently asked questions', description: 'Helpful details for a considered VYORA experience.', items: [
        { category: 'Orders', question: 'Can I update my delivery address?', answer: 'Contact our care team as soon as possible. We can update an address before an order is handed to the carrier.' },
        { category: 'Care', question: 'How should I care for hand-finished pieces?', answer: 'Follow the product care card and store delicate pieces in their protective packaging between wears.' },
        { category: 'Gifting', question: 'Can you include a gift note?', answer: 'Yes. Add your note at checkout and our team will include it with the gift-ready packaging.' }
      ] },
      policies: {
        shipping: policy('Shipping and delivery', 'Complimentary standard delivery on qualifying orders.', 'Orders are prepared with care and dispatched from our fulfilment partners. Delivery estimates are shown at checkout and may vary by pin code.'),
        returns: policy('Returns and exchanges', 'A clear, considered returns process.', 'Eligible unused items may be returned within the stated return window. Contact our care team with your order number to begin.'),
        privacy: policy('Privacy policy', 'Your information is handled with care.', 'VYORA uses account and order details to provide customer service, fulfil purchases and improve the shopping experience.'),
        terms: policy('Terms of service', 'Terms for using the VYORA store.', 'Product availability, pricing and delivery estimates may change. Orders are confirmed after checkout and remain subject to acceptance.')
      },
      footer: { description: 'A considered edit of Indian craft and contemporary living.', email: 'care@vyora.example', newsletterTitle: 'Notes from VYORA', newsletterDescription: 'New edits, thoughtful stories and invitations from our world.' },
      seo: { title: 'VYORA | Indian craft, considered', description: 'Discover a considered edit of fashion, jewellery, beauty and living.', keywords: 'VYORA, Indian craft, contemporary luxury, fashion, jewellery', ogTitle: 'VYORA | Indian craft, considered', ogDescription: 'A considered edit for modern Indian living.' },
      storySections: []
    }
  }
});
await admin('/api/admin/content/brand-story', {
  method: 'PUT',
  body: {
    publish: true,
    story: {
      title: 'Craft for the way we live now',
      introduction: 'VYORA celebrates the detail, patience and imagination within Indian craft, bringing it into a modern wardrobe and home.',
      mission: 'To make considered Indian design easier to discover, wear and live with.',
      vision: 'A future where thoughtful craft has a place in everyday life.',
      values: ['Respect for makers', 'Material honesty', 'Modern Indian expression'],
      milestones: [
        { id: 'craft-edit-2021', year: '2021', title: 'A small considered edit', description: 'VYORA began with a focused selection of craft-led wardrobe pieces.', image: productTemplate.primaryImage },
        { id: 'living-edit-2024', year: '2024', title: 'A wider world of living', description: 'The edit grew to include jewellery, beauty and thoughtful pieces for the home.', image: addedProducts[2].primaryImage }
      ]
    }
  }
});

const editorialImage = await readFile(join(process.cwd(), 'src', 'assets', 'images', 'editorial_silk_loom_1793694607835.jpg'));
const mediaResponse = await fetch(`${base}/api/admin/media`, {
  method: 'POST',
  headers: { authorization: `Bearer ${adminToken}`, 'content-type': 'image/jpeg', 'x-upload-filename': 'VYORA-Test-Editorial-Silk-Loom.jpg' },
  body: editorialImage
});
const mediaResult = await mediaResponse.json().catch(() => ({}));
if (!mediaResponse.ok || !mediaResult.asset?.id) throw new Error(`POST /api/admin/media returned ${mediaResponse.status}: ${mediaResult.error || 'No media asset was returned'}`);
await admin(`/api/admin/media/${mediaResult.asset.id}`, { method: 'PATCH', body: { altText: 'Editorial photograph of handloom silk for the isolated VYORA storefront fixture.' } });
// Shift only synthetic order and customer timestamps inside this isolated test database
// so period filters and monthly charts have useful coverage across recent dates.
const db = new DatabaseSync(dbPath);
const orderRows = db.prepare('SELECT id, user_id, data_json FROM orders ORDER BY rowid').all();
const userRows = db.prepare("SELECT id FROM users WHERE role = 'customer' ORDER BY created_at, rowid").all();
const now = new Date();
const updateOrder = db.prepare('UPDATE orders SET created_at = ?, data_json = ? WHERE id = ?');
for (const [index, row] of orderRows.entries()) {
  const daysAgo = [2, 4, 8, 11, 15, 19, 23, 27, 31, 34, 38, 42, 45, 49, 54, 60, 67, 76, 84][index] ?? (index * 3 + 3);
  const date = new Date(now.getTime() - daysAgo * 86400000);
  const iso = date.toISOString();
  const order = JSON.parse(row.data_json);
  order.createdAt = iso;
  order.date = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  if (Array.isArray(order.statusHistory) && order.statusHistory.length) order.statusHistory[0].timestamp = iso;
  updateOrder.run(iso, JSON.stringify(order), row.id);
}
const updateCustomer = db.prepare('UPDATE users SET created_at = ? WHERE id = ?');
for (const [index, row] of userRows.entries()) {
  updateCustomer.run(new Date(now.getTime() - (91 - index * 11) * 86400000).toISOString(), row.id);
}
db.close();

console.log(JSON.stringify({
  database: dbPath,
  addedProducts: addedProducts.length,
  customers: customers.length,
  orders: orders.length,
  couponOrders: orders.filter((record) => record.couponCode).length,
  returnId: returnResult.returnRequest.id,
  deliveredOrders: orders.filter((record) => record.order.status === 'delivered').length,
  mediaAssets: 1,
  generatedContent: ['home banners', 'store content', 'published brand story', 'monthly insight snapshot']
}, null, 2));
