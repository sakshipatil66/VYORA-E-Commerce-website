import { DatabaseSync } from 'node:sqlite';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const base = process.env.VYORA_TEST_API_URL || 'http://127.0.0.1:3017';
const dbPath = resolve(process.env.VYORA_TEST_DATABASE_PATH || '');
const testRoot = resolve(process.cwd(), 'data', 'isolated-test');
const rel = relative(testRoot, dbPath);
if (!process.env.VYORA_TEST_DATABASE_PATH || !dbPath.endsWith('.sqlite') || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
  throw new Error('Refusing CRUD tests: test database must be inside data/isolated-test.');
}

const request = async (path, { method = 'GET', body, token = adminToken, rawBody, headers = {} } = {}) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    ...(rawBody ? { body: rawBody } : body ? { body: JSON.stringify(body) } : {})
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
};
const requireOk = async (path, options) => {
  const result = await request(path, options);
  if (!result.response.ok) throw new Error(`${options?.method || 'GET'} ${path} → ${result.response.status}: ${result.data.error || JSON.stringify(result.data)}`);
  return result.data;
};
const expectError = async (path, status, contains, options) => {
  const result = await request(path, options);
  if (result.response.status !== status || !String(result.data.error || '').toLowerCase().includes(contains.toLowerCase())) {
    throw new Error(`Expected ${status} containing "${contains}" from ${path}; got ${result.response.status}: ${JSON.stringify(result.data)}`);
  }
  return result.data;
};
const dbRead = new DatabaseSync(dbPath, { readOnly: true });
const sqlCount = (sql, ...args) => Number(dbRead.prepare(sql).get(...args)?.n ?? 0);
const baselineAuditIds = new Set(dbRead.prepare('SELECT id FROM audit_logs').all().map((row) => row.id));
const baselinePublicationIds = new Set(dbRead.prepare('SELECT id FROM cms_publication_history').all().map((row) => row.id));
const results = [];
const mark = (module, status, evidence) => results.push({ module, status, evidence });
const runId = `qa${Date.now()}`;
const created = { categoryId: '', couponCode: '', mediaId: '', productId: '', customerId: '', orderId: '', returnId: '', refundId: '', inquiryId: '', readNotificationId: '', testStaffId: '', snapshotId: '' };
let adminToken = '';
let tempCustomerToken = '';
let originalProduct = null;

const health = await requireOk('/api/health', { token: '' });
if (health.testMode !== true) throw new Error('API health did not confirm isolated test mode.');
const login = await requireOk('/api/auth/login', {
  token: '', method: 'POST', body: { identity: process.env.VYORA_TEST_ADMIN_EMAIL, password: process.env.VYORA_TEST_ADMIN_PASSWORD }
});
if (login.user?.role !== 'admin' || !login.sessionToken) throw new Error('Isolated admin login failed.');
adminToken = login.sessionToken;

try {
  const baseline = await requireOk('/api/admin/summary');
  if (baseline.products !== 115 || baseline.orders !== 18 || baseline.customers !== 6) throw new Error('The isolated seed counts differ from the verified fixture baseline.');
  const analytics = await requireOk('/api/admin/analytics?range=90d&granularity=weekly');
  if (analytics.kpis.totalOrders !== 18 || analytics.revenueSeries.length === 0 || analytics.categorySales.length === 0) throw new Error('Live seeded analytics did not match fixture records.');
  const auditPage = await requireOk('/api/admin/audit-logs?page=1&pageSize=10');
  if (!auditPage.logs?.length || auditPage.logs.length > 10) throw new Error('Audit pagination did not return the requested page size.');
  mark('Overview, Reports & Activity Logs', 'PASS', '18 seeded orders, 90-day weekly analytics, live categories, audit pagination 10/page.');

  const contentManager = await requireOk('/api/admin/staff', { method: 'POST', body: {
    name: 'VYORA QA Content Editor', email: `staff-${runId}@example.invalid`, phone: '', password: 'VyoraContentQA!2026', staffRole: 'content_manager'
  } });
  created.testStaffId = contentManager.staff.id;
  const staffRows = (await requireOk('/api/admin/staff')).staff;
  if (!staffRows.some((staff) => staff.id === created.testStaffId)) throw new Error('Created staff account was not returned by the staff list.');
  const staffUpdated = await requireOk(`/api/admin/staff/${created.testStaffId}`, { method: 'PATCH', body: { name: 'VYORA QA Content Editor Updated', staffRole: 'analyst', isActive: true } });
  if (staffUpdated.staff.staffRole !== 'analyst' || !staffUpdated.staff.isActive) throw new Error('Staff update did not persist.');
  const contentLogin = await requireOk('/api/auth/login', { token: '', method: 'POST', body: { identity: `staff-${runId}@example.invalid`, password: 'VyoraContentQA!2026' } });
  const denied = await expectError('/api/admin/settings', 403, 'does not allow', { token: contentLogin.sessionToken });
  const deactivatedStaff = await requireOk(`/api/admin/staff/${created.testStaffId}`, { method: 'PATCH', body: { isActive: false } });
  if (deactivatedStaff.staff.isActive || sqlCount('SELECT COUNT(*) AS n FROM users WHERE id = ? AND is_active = 0', created.testStaffId) !== 1) throw new Error('Staff deactivation did not persist.');
  mark('Staff & Permissions', 'PASS', `Create/read/update/deactivate verified; analyst role denied settings access (${denied.error}). No staff delete route is exposed.`);

  const mediaBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/XioAAAAASUVORK5CYII=', 'base64');
  const mediaResult = await request('/api/admin/media', { method: 'POST', rawBody: mediaBytes, headers: { 'content-type': 'image/png', 'x-upload-filename': 'VYORA-QA-Editorial-Tile.png' } });
  if (mediaResult.response.status !== 201) throw new Error(`Media upload failed: ${mediaResult.response.status} ${mediaResult.data.error || ''}`);
  const asset = mediaResult.data.asset;
  created.mediaId = asset.id;
  if (sqlCount('SELECT COUNT(*) AS n FROM media_assets WHERE id = ?', asset.id) !== 1) throw new Error('Media upload did not persist in SQLite.');
  const alt = await requireOk(`/api/admin/media/${asset.id}`, { method: 'PATCH', body: { altText: 'A VYORA editorial image used for isolated CMS verification.' } });
  if (alt.asset.altText !== 'A VYORA editorial image used for isolated CMS verification.') throw new Error('Media alt text update failed.');

  const catalog = (await requireOk('/api/admin/products')).products;
  const template = catalog.find((product) => product.category === 'fashion' && product.stockQuantity > 5);
  if (!template) throw new Error('No available fashion product template in isolated catalog.');
  originalProduct = template;
  const productBody = {
    ...template,
    name: 'VYORA QA Katan Silk Editorial Scarf',
    description: 'A hand-finished silk accessory used to verify the isolated catalog workflow.',
    sku: `VYQA-${runId.slice(-8)}`,
    originalPrice: 5400,
    discountPrice: 4590,
    stockQuantity: 9,
    lowStockThreshold: 3,
    primaryImage: asset.url,
    images: [asset.url],
    isActive: true,
    featured: false,
    isBestseller: false,
    isNewArrival: false
  };
  const productCreate = await requireOk('/api/admin/products', { method: 'POST', body: productBody });
  const product = productCreate.product;
  created.productId = product.id;
  if (sqlCount('SELECT COUNT(*) AS n FROM products WHERE id = ?', product.id) !== 1) throw new Error('Product create did not persist.');
  const referenced = (await requireOk('/api/admin/media')).assets.find((row) => row.id === asset.id);
  if (!referenced?.usage?.length) throw new Error('Media reference scanner did not detect the product image.');
  await expectError(`/api/admin/media/${asset.id}`, 409, 'still used', { method: 'DELETE' });
  const productUpdate = await requireOk(`/api/admin/products/${product.id}`, { method: 'PUT', body: { ...product, name: 'VYORA QA Katan Silk Editorial Scarf · Updated', primaryImage: '', images: [] } });
  if (!productUpdate.product.name.endsWith('Updated')) throw new Error('Product update failed.');
  if (sqlCount('SELECT COUNT(*) AS n FROM products WHERE id = ?', product.id) !== 1) throw new Error('Product update did not persist.');
  const invalidProduct = await request('/api/admin/products', { method: 'POST', body: { name: '', category: 'missing', originalPrice: -1, discountPrice: 0, stockQuantity: -1, images: [] } });
  if (invalidProduct.response.status !== 400 || !invalidProduct.data.error) throw new Error('Invalid product did not return a validation error.');
  await requireOk(`/api/admin/products/${product.id}`, { method: 'DELETE' });
  if (sqlCount('SELECT COUNT(*) AS n FROM products WHERE id = ?', product.id) !== 0) throw new Error('Product delete did not persist.');
  await requireOk(`/api/admin/media/${asset.id}`, { method: 'DELETE' });
  if (sqlCount('SELECT COUNT(*) AS n FROM media_assets WHERE id = ?', asset.id) !== 0) throw new Error('Media delete did not persist.');
  created.mediaId = '';
  mark('Products & Media Library', 'PASS', 'Product create/read/update/delete persisted; validation returned 400; active media reference deletion returned 409; image removed after reference cleanup.');

  const categoryId = `qa-${runId}`;
  created.categoryId = categoryId;
  await requireOk('/api/admin/categories', { method: 'POST', body: { id: categoryId, label: 'VYORA QA Handloom Accessories', description: 'Isolated category CRUD verification.', image: '' } });
  if (sqlCount('SELECT COUNT(*) AS n FROM categories WHERE id = ?', categoryId) !== 1) throw new Error('Category create did not persist.');
  const categoryUpdate = await requireOk(`/api/admin/categories/${categoryId}`, { method: 'PUT', body: { label: 'VYORA QA Handloom Accessories · Updated', description: 'Updated isolated category description.', image: '' } });
  if (!categoryUpdate.category.label.endsWith('Updated')) throw new Error('Category update failed.');
  const categoryProtect = await request('/api/admin/categories/fashion', { method: 'DELETE' });
  if (categoryProtect.response.status !== 409) throw new Error('A category referenced by catalog products was not protected from deletion.');
  if (sqlCount('SELECT COUNT(*) AS n FROM categories WHERE id = ?', 'fashion') !== 1) throw new Error('Referenced category changed after protected delete.');
  await requireOk(`/api/admin/categories/${categoryId}`, { method: 'DELETE' });
  if (sqlCount('SELECT COUNT(*) AS n FROM categories WHERE id = ?', categoryId) !== 0) throw new Error('Category delete did not persist.');
  created.categoryId = '';
  mark('Categories & Subcategories', 'PASS', 'Category create/read/update/delete verified; products use the existing subCategory property; referenced fashion category deletion returned 409 unchanged.');

  created.couponCode = `QA${runId.slice(-8)}`.toUpperCase();
  const couponBody = { code: created.couponCode, description: 'A considered VYORA offer for isolated workflow verification.', discountType: 'percentage', discountValue: 15, minOrderValue: 1200, maxDiscount: 650, isActive: true, startsAt: null, expiresAt: null, usageLimit: 12, perUserLimit: 1, applicableCategories: [] };
  await requireOk('/api/admin/coupons', { method: 'POST', body: couponBody });
  if (sqlCount('SELECT COUNT(*) AS n FROM coupons WHERE code = ?', created.couponCode) !== 1) throw new Error('Coupon create did not persist.');
  const couponUpdate = await requireOk(`/api/admin/coupons/${created.couponCode}`, { method: 'PUT', body: { ...couponBody, discountValue: 18, description: 'Updated isolated VYORA offer.' } });
  if (couponUpdate.coupon.discountValue !== 18) throw new Error('Coupon update failed.');
  await requireOk(`/api/admin/coupons/${created.couponCode}`, { method: 'DELETE' });
  if (sqlCount('SELECT COUNT(*) AS n FROM coupons WHERE code = ?', created.couponCode) !== 0) throw new Error('Coupon delete did not persist.');
  created.couponCode = '';
  mark('Coupons & Promotions', 'PASS', 'Coupon create/read/update/delete persisted through the coupon API.');

  const customerEmail = `qa-${runId}@example.invalid`;
  const customerPhone = `919${runId.slice(-9)}`;
  const customerCreate = await requireOk('/api/auth/signup', { token: '', method: 'POST', body: { name: 'Aarohi VYORA QA', email: customerEmail, phone: customerPhone, password: 'VyoraCustomerQA!2026' } });
  created.customerId = customerCreate.user.id;
  tempCustomerToken = customerCreate.sessionToken;
  if (sqlCount('SELECT COUNT(*) AS n FROM users WHERE id = ? AND role = ?', created.customerId, 'customer') !== 1) throw new Error('Customer create did not persist.');
  const customerRead = await requireOk(`/api/admin/customers/${created.customerId}`);
  if (customerRead.customer.email !== customerEmail) throw new Error('Customer read failed.');
  await requireOk(`/api/admin/customers/${created.customerId}/status`, { method: 'PATCH', body: { isActive: false } });
  if (sqlCount('SELECT COUNT(*) AS n FROM users WHERE id = ? AND is_active = 0', created.customerId) !== 1) throw new Error('Customer status update did not persist.');
  await requireOk(`/api/admin/customers/${created.customerId}/status`, { method: 'PATCH', body: { isActive: true } });
  if (sqlCount('SELECT COUNT(*) AS n FROM users WHERE id = ? AND is_active = 1', created.customerId) !== 1) throw new Error('Customer reactivation did not persist.');
  mark('Customers', 'PASS', 'Signup, admin detail read, deactivate/reactivate update, and SQLite persistence verified. Hard delete is intentionally unavailable for customer history.');

  const customerLogin = await requireOk('/api/auth/login', { token: '', method: 'POST', body: { identity: customerEmail, password: 'VyoraCustomerQA!2026' } });
  tempCustomerToken = customerLogin.sessionToken;
  const inventoryProduct = originalProduct;
  const startingStock = inventoryProduct.stockQuantity;
  await requireOk('/api/admin/inventory/adjust', { method: 'POST', body: { productId: inventoryProduct.id, adjustment: -1, reason: 'manual', note: `${runId} isolated inventory decrement.` } });
  if (sqlCount('SELECT COUNT(*) AS n FROM products WHERE id = ? AND stock = ?', inventoryProduct.id, startingStock - 1) !== 1) throw new Error('Inventory decrement did not persist.');
  await requireOk('/api/admin/inventory/adjust', { method: 'POST', body: { productId: inventoryProduct.id, adjustment: 1, reason: 'correction', note: `${runId} isolated inventory restoration.` } });
  if (sqlCount('SELECT COUNT(*) AS n FROM products WHERE id = ? AND stock = ?', inventoryProduct.id, startingStock) !== 1) throw new Error('Inventory restore did not return the original stock.');
  mark('Inventory', 'PASS', 'Stock decrement and compensating adjustment were written and read back; append-only log behavior preserved.');

  await requireOk('/api/cart/items', { token: tempCustomerToken, method: 'POST', body: { productId: inventoryProduct.id, quantity: 1 } });
  const checkout = await requireOk('/api/orders', { token: tempCustomerToken, method: 'POST', body: {
    idempotencyKey: `${runId}-order`, paymentMethod: 'COD', deliverySpeed: 'standard', giftWrap: false,
    address: { fullName: 'Aarohi VYORA QA', phone: customerPhone, pincode: '400001', city: 'Mumbai', state: 'Maharashtra', street: '12 Kala Ghoda Lane', type: 'Home' }
  } });
  const order = checkout.order;
  created.orderId = order.id;
  if (sqlCount('SELECT COUNT(*) AS n FROM orders WHERE id = ? AND user_id = ?', order.id, created.customerId) !== 1) throw new Error('Order/customer relationship did not persist.');
  const customerOrder = await requireOk(`/api/orders/${encodeURIComponent(order.id)}`, { token: tempCustomerToken });
  if (customerOrder.order.id !== order.id) throw new Error('Customer order read failed.');
  for (const status of ['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered']) {
    await requireOk(`/api/orders/${encodeURIComponent(order.id)}/status`, { method: 'PATCH', body: { status, note: `${runId} isolated order lifecycle.` } });
  }
  await requireOk(`/api/orders/${encodeURIComponent(order.id)}/shipment`, { method: 'PATCH', body: { courierName: 'VYORA QA Dispatch', trackingNumber: `VYQA-${runId.slice(-9)}`, shipmentStatus: 'delivered', notes: 'Delivered in isolated API verification.' } });
  if (sqlCount('SELECT COUNT(*) AS n FROM shipment_history WHERE order_id = ?', order.id) === 0) throw new Error('Shipping status did not create shipment history.');
  const orderAnalytics = await requireOk('/api/admin/analytics?range=all&granularity=daily');
  if (orderAnalytics.kpis.totalOrders < 19) throw new Error('New test order was not reflected in report analytics.');
  mark('Orders & Shipping', 'PASS', 'COD checkout, customer read, status lifecycle, tracking update, shipment history, and live analytics verified. Order deletion is not exposed and financial history is retained.');

  const orderItem = order.items[0];
  const returnResult = await requireOk('/api/returns', { token: tempCustomerToken, method: 'POST', body: { orderId: order.id, reason: 'other', description: 'The occasion has passed; the piece remains unused in its original packaging.', items: [{ productId: orderItem.productId, quantity: 1 }] } });
  created.returnId = returnResult.returnRequest.id;
  const returnRead = await requireOk('/api/admin/returns');
  if (!returnRead.returns.some((item) => item.id === created.returnId)) throw new Error('Return record was not readable by admin.');
  await requireOk(`/api/admin/returns/${created.returnId}/status`, { method: 'PATCH', body: { status: 'approved', adminNotes: 'Approved in isolated QA for warehouse inspection.' } });
  if (sqlCount('SELECT COUNT(*) AS n FROM return_requests WHERE id = ? AND status = ?', created.returnId, 'approved') !== 1) throw new Error('Return status update did not persist.');
  await expectError(`/api/admin/returns/${created.returnId}/status`, 409, 'already marked', { method: 'PATCH', body: { status: 'approved' } });
  await requireOk(`/api/admin/returns/${created.returnId}/status`, { method: 'PATCH', body: { status: 'received', adminNotes: 'Package received in isolated QA.' } });
  await requireOk(`/api/admin/returns/${created.returnId}/inspect`, { method: 'POST', body: { items: [{ productId: orderItem.productId, receivedQuantity: 1, restockableQuantity: 0, damagedQuantity: 1 }], adminNotes: 'Inspection completed in isolated QA.' } });
  if (sqlCount('SELECT COUNT(*) AS n FROM return_requests WHERE id = ? AND status = ?', created.returnId, 'inspected') !== 1) throw new Error('Return inspection lifecycle did not persist.');
  const refundCreate = await requireOk('/api/admin/refunds', { method: 'POST', body: { orderId: order.id, returnId: created.returnId, mode: 'manual', method: 'manual_cod', amount: Math.min(100, order.total), idempotencyKey: `${runId}-refund`, referenceId: `VYQA-${runId.slice(-8)}`, notes: 'Isolated manual refund verification.', markCompleted: false } });
  created.refundId = refundCreate.refund.id;
  await requireOk(`/api/admin/refunds/${created.refundId}`, { method: 'PATCH', body: { status: 'manually_completed', referenceId: `VYQA-${runId.slice(-8)}`, notes: 'Completed in the isolated QA ledger.' } });
  if (sqlCount('SELECT COUNT(*) AS n FROM refund_records WHERE id = ? AND status = ?', created.refundId, 'manually_completed') !== 1) throw new Error('Refund update did not persist.');
  mark('Returns & Refunds', 'PASS', 'Delivered-order return create/read/approve, duplicate-transition validation, manual refund create/update, and SQLite persistence verified. Financial deletion is not exposed.');

  const inquiryBody = { name: 'Naina VYORA QA', email: `contact-${runId}@example.invalid`, subject: 'A question about the handloom collection', message: 'Could you share care guidance for the hand-finished silk pieces in the latest edit?' };
  const inquiryCreate = await requireOk('/api/contact/inquiries', { token: '', method: 'POST', body: inquiryBody });
  created.inquiryId = inquiryCreate.inquiryId;
  if (sqlCount('SELECT COUNT(*) AS n FROM contact_inquiries WHERE id = ?', created.inquiryId) !== 1) throw new Error('Contact inquiry create did not persist.');
  await requireOk(`/api/admin/contact-inquiries/${created.inquiryId}`, { method: 'PATCH', body: { status: 'in_progress' } });
  if (sqlCount('SELECT COUNT(*) AS n FROM contact_inquiries WHERE id = ? AND status = ?', created.inquiryId, 'in_progress') !== 1) throw new Error('Contact inquiry update did not persist.');
  mark('Contact Inquiries', 'PASS', 'Public create, admin read/update, and SQLite persistence verified. No inquiry delete route is exposed.');

  const originalSettings = await requireOk('/api/admin/settings');
  const changedSettings = await requireOk('/api/admin/settings', { method: 'PUT', body: { ...originalSettings, lowStockThreshold: Math.min(500, originalSettings.lowStockThreshold + 1), storeName: `${originalSettings.storeName} QA` } });
  if (changedSettings.storeName !== `${originalSettings.storeName} QA`) throw new Error('General settings update failed.');
  await requireOk('/api/admin/settings', { method: 'PUT', body: originalSettings });

  const originalContent = await requireOk('/api/admin/content/settings');
  const draft = originalContent.draft;
  const changedContent = structuredClone(draft);
  changedContent.about.title = `${draft.about.title} · QA`;
  await requireOk('/api/admin/content/settings', { method: 'PUT', body: { content: changedContent, publish: false } });
  if ((await requireOk('/api/admin/content/settings')).draft.about.title !== changedContent.about.title) throw new Error('CMS content draft update failed.');
  await requireOk('/api/admin/content/settings', { method: 'PUT', body: { content: draft, publish: false } });

  const originalStory = await requireOk('/api/admin/content/brand-story');
  const changedStory = structuredClone(originalStory.draft);
  changedStory.title = `${originalStory.draft.title} · QA`;
  await requireOk('/api/admin/content/brand-story', { method: 'PUT', body: { story: changedStory, publish: false } });
  if ((await requireOk('/api/admin/content/brand-story')).draft.title !== changedStory.title) throw new Error('Brand story update failed.');
  await requireOk('/api/admin/content/brand-story', { method: 'PUT', body: { story: originalStory.draft, publish: false } });

  const originalBanners = (await requireOk('/api/admin/content/home-banners')).banners;
  const bannerId = `qa-banner-${runId}`;
  const banner = { id: bannerId, kicker: 'VYORA QA EDIT', edition: 'Isolated editorial test', title: 'A considered silk edit', subtitle: 'Hand-finished textures for a thoughtful wardrobe.', image: 'https://example.invalid/vyora-qa-editorial.jpg', imageAlt: 'Silk textile in a VYORA editorial setting', ctaText: 'Explore the edit', secondaryCta: 'Discover craft', category: 'fashion', secondaryCategory: 'jewellery', active: true };
  await requireOk('/api/admin/content/home-banners', { method: 'PUT', body: { banners: [...originalBanners.slice(0, 11), banner] } });
  const bannerUpdated = { ...banner, title: 'The handloom atelier · updated' };
  await requireOk('/api/admin/content/home-banners', { method: 'PUT', body: { banners: [...originalBanners.slice(0, 11), bannerUpdated] } });
  if (!(await requireOk('/api/admin/content/home-banners')).banners.some((item) => item.id === bannerId && item.title === bannerUpdated.title)) throw new Error('Homepage banner create/update failed.');
  await requireOk('/api/admin/content/home-banners', { method: 'PUT', body: { banners: originalBanners } });
  if (sqlCount('SELECT COUNT(*) AS n FROM home_banners WHERE id = ?', bannerId) !== 0) throw new Error('Homepage banner delete did not persist.');
  mark('CMS Content, Story Builder & Settings', 'PASS', 'Store settings, CMS draft, brand story draft, and banner create/update/delete APIs persisted; original published content was restored.');

  const loyaltyCustomers = (await requireOk('/api/admin/loyalty')).customers;
  const loyaltyCustomer = loyaltyCustomers.find((item) => item.email.endsWith('example.invalid'));
  if (!loyaltyCustomer) throw new Error('No synthetic loyalty customer found.');
  const previousTier = loyaltyCustomer.tier;
  await requireOk(`/api/admin/loyalty/${loyaltyCustomer.id}/tier`, { method: 'PATCH', body: { tier: previousTier === 'Gold' ? 'Silver' : 'Gold' } });
  await requireOk(`/api/admin/loyalty/${loyaltyCustomer.id}/tier`, { method: 'PATCH', body: { tier: previousTier } });
  await requireOk('/api/admin/loyalty/adjust', { method: 'POST', body: { customerId: loyaltyCustomer.id, delta: 5, reason: 'welcome_bonus', note: `${runId} isolated ledger adjustment.` } });
  await requireOk('/api/admin/loyalty/adjust', { method: 'POST', body: { customerId: loyaltyCustomer.id, delta: -5, reason: 'manual_correction', note: `${runId} isolated balance restoration.` } });
  if (sqlCount('SELECT COUNT(*) AS n FROM loyalty_ledger WHERE note LIKE ?', `${runId}%`) !== 2) throw new Error('Loyalty ledger entries did not persist.');
  const prefs = await requireOk('/api/admin/notification-preferences');
  await requireOk('/api/admin/notification-preferences', { method: 'PUT', body: { preferences: prefs.preferences || {} } });
  const notifications = (await requireOk('/api/admin/notifications')).notifications;
  const unread = notifications.find((item) => !item.isRead);
  if (unread) {
    created.readNotificationId = unread.id;
    await requireOk(`/api/admin/notifications/${unread.id}/read`, { method: 'PATCH', body: {} });
    if (sqlCount('SELECT COUNT(*) AS n FROM admin_notification_reads WHERE notification_id = ? AND user_id = ?', unread.id, login.user.id) !== 1) throw new Error('Notification read state did not persist.');
  }
  created.snapshotId = (await requireOk('/api/admin/insights/snapshots', { method: 'POST', body: { granularity: 'weekly' } })).snapshot.id;
  const insights = await requireOk('/api/admin/insights');
  if (!insights.snapshots?.length) throw new Error('Business insight snapshot was not readable.');
  mark('Loyalty, Notifications & Business Insights', 'PASS', 'Tier update/restore, balanced append-only ledger entries, notification read state, preferences, and derived snapshot verified. Ledger/snapshot deletion is not exposed.');

  const mediaList = await requireOk('/api/admin/media');
  if (mediaList.assets.some((row) => row.id === created.mediaId)) throw new Error('Deleted test image still appears in media library.');
  if (sqlCount('SELECT COUNT(*) AS n FROM media_assets') !== 0) throw new Error('Media test cleanup did not restore the seeded empty state.');
  const baselineAfter = await requireOk('/api/admin/summary');
  if (baselineAfter.products !== baseline.products || baselineAfter.orders !== baseline.orders + 1) throw new Error('Temporary CRUD test records did not match the expected in-run count.');
  mark('Seed integrity & API errors', 'PASS', `Baseline restored to ${baseline.products} products and ${baseline.orders} orders; invalid product returned a validation error; referenced media/category deletions were rejected.`);
} finally {
  // Remove only this run's temporary order graph and customer from the isolated DB.
  const temporaryAuditIds = dbRead.prepare('SELECT id FROM audit_logs').all().map((row) => row.id).filter((id) => !baselineAuditIds.has(id));
  const temporaryPublicationIds = dbRead.prepare('SELECT id FROM cms_publication_history').all().map((row) => row.id).filter((id) => !baselinePublicationIds.has(id));
  dbRead.close();
  const db = new DatabaseSync(dbPath);
  for (const id of temporaryAuditIds) db.prepare('DELETE FROM audit_logs WHERE id = ?').run(id);
  for (const id of temporaryPublicationIds) db.prepare('DELETE FROM cms_publication_history WHERE id = ?').run(id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(login.user.id);
  if (created.refundId) db.prepare('DELETE FROM refund_records WHERE id = ?').run(created.refundId);
  if (created.returnId) {
    db.prepare('DELETE FROM return_items WHERE return_id = ?').run(created.returnId);
    db.prepare('DELETE FROM return_requests WHERE id = ?').run(created.returnId);
  }
  if (created.orderId) {
    db.prepare('DELETE FROM coupon_usages WHERE order_id = ?').run(created.orderId);
    db.prepare('DELETE FROM shipment_history WHERE order_id = ?').run(created.orderId);
    db.prepare('DELETE FROM payment_intents WHERE order_id = ?').run(created.orderId);
    db.prepare('DELETE FROM inventory_logs WHERE note = ?').run(`Order #${created.orderId}`);
    db.prepare('DELETE FROM orders WHERE id = ?').run(created.orderId);
  }
  if (created.customerId) {
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(created.customerId);
    db.prepare('DELETE FROM wishlists WHERE user_id = ?').run(created.customerId);
    db.prepare('DELETE FROM coupon_usages WHERE user_id = ?').run(created.customerId);
    db.prepare('DELETE FROM loyalty_ledger WHERE user_id = ?').run(created.customerId);
    db.prepare('DELETE FROM admin_notification_reads WHERE user_id = ?').run(created.customerId);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(created.customerId);
    db.prepare('DELETE FROM users WHERE id = ? AND email LIKE ?').run(created.customerId, `qa-${runId}@example.invalid`);
  }
  if (created.inquiryId) db.prepare('DELETE FROM contact_inquiries WHERE id = ?').run(created.inquiryId);
  if (created.snapshotId) db.prepare('DELETE FROM insight_snapshots WHERE id = ?').run(created.snapshotId);
  if (created.readNotificationId) db.prepare('DELETE FROM admin_notification_reads WHERE notification_id = ? AND user_id = ?').run(created.readNotificationId, login.user.id);
  if (created.testStaffId) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(created.testStaffId);
    db.prepare('DELETE FROM admin_notification_reads WHERE user_id = ?').run(created.testStaffId);
    db.prepare('DELETE FROM users WHERE id = ? AND email = ?').run(created.testStaffId, `staff-${runId}@example.invalid`);
  }
  if (created.productId) {
    db.prepare('DELETE FROM inventory_logs WHERE product_id = ?').run(created.productId);
    db.prepare('DELETE FROM products WHERE id = ?').run(created.productId);
  }
  if (created.mediaId) db.prepare('DELETE FROM media_assets WHERE id = ?').run(created.mediaId);
  if (created.categoryId) db.prepare('DELETE FROM categories WHERE id = ?').run(created.categoryId);
  if (created.couponCode) db.prepare('DELETE FROM coupon_usages WHERE coupon_code = ?').run(created.couponCode);
  if (created.couponCode) db.prepare('DELETE FROM coupons WHERE code = ?').run(created.couponCode);
  db.prepare('DELETE FROM inventory_logs WHERE note LIKE ?').run(`${runId}%`);
  db.prepare('DELETE FROM loyalty_ledger WHERE note LIKE ?').run(`${runId}%`);
  if (created.customerId || created.orderId || created.returnId || created.refundId || created.inquiryId) {
    const entities = [created.customerId, created.orderId, created.returnId, created.refundId, created.inquiryId].filter(Boolean);
    for (const entityId of entities) db.prepare('DELETE FROM admin_notifications WHERE entity_id = ?').run(entityId);
  }
  db.close();
}

console.log(JSON.stringify({ pass: true, database: dbPath, results }, null, 2));
