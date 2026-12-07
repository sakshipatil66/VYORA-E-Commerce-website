const base = process.env.VYORA_TEST_API_URL || 'http://127.0.0.1:3017';
const healthResponse = await fetch(`${base}/api/health`);
const health = await healthResponse.json();
if (!healthResponse.ok || health.testMode !== true) throw new Error('Refusing verification: API server is not isolated test mode.');
const get = async (path) => {
  const response = await fetch(`${base}${path}`, { headers: { authorization: `Bearer ${token}` } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${path} returned ${response.status}: ${data.error || JSON.stringify(data)}`);
  return data;
};
const loginResponse = await fetch(`${base}/api/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ identity: process.env.VYORA_TEST_ADMIN_EMAIL, password: process.env.VYORA_TEST_ADMIN_PASSWORD })
});
const login = await loginResponse.json();
if (!loginResponse.ok || login.user?.role !== 'admin' || !login.sessionToken) throw new Error('Isolated test admin login failed.');
const token = login.sessionToken;
const results = {};
const summary = await get('/api/admin/summary');
results.summary = { customers: summary.customers, products: summary.products, orders: summary.orders };

const [range30, range90] = await Promise.all([
  get('/api/admin/analytics?range=30d&granularity=daily'),
  get('/api/admin/analytics?range=90d&granularity=weekly')
]);
results.analytics = {
  last30Days: { orders: range30.kpis.totalOrders, cancelled: range30.kpis.cancelledOrders, revenue: range30.kpis.totalRevenue },
  last90Days: { orders: range90.kpis.totalOrders, cancelled: range90.kpis.cancelledOrders, revenue: range90.kpis.totalRevenue, points: range90.revenueSeries.length, categories: range90.categorySales.length }
};

const [campaigns, coupons, customers, inventory, shipments, returns, refunds, loyalty, insights, inquiries, notifications, audit, publications, content, brand, media, banners] = await Promise.all([
  get('/api/admin/campaign-performance'),
  get('/api/admin/coupons'),
  get('/api/admin/customers'),
  get('/api/admin/inventory'),
  get('/api/admin/shipments'),
  get('/api/admin/returns'),
  get('/api/admin/refunds'),
  get('/api/admin/loyalty'),
  get('/api/admin/insights'),
  get('/api/admin/contact-inquiries'),
  get('/api/admin/notifications'),
  get('/api/admin/audit-logs?page=1&pageSize=20'),
  get('/api/admin/content/publications'),
  get('/api/admin/content/settings'),
  get('/api/admin/content/brand-story'),
  get('/api/admin/media'),
  fetch(`${base}/api/content/home-banners`).then((r) => r.json())
]);
results.campaigns = { redemptions: campaigns.summary.redemptions, campaigns: campaigns.campaigns.length, customers: campaigns.summary.customers };
results.coupons = { total: coupons.stats.totalCoupons, redemptions: coupons.stats.totalRedemptions, usageRows: coupons.usages.length };
const testCustomers = customers.customers.filter((c) => c.email.endsWith('example.invalid'));
results.customers = { total: testCustomers.length, withOrders: testCustomers.filter((c) => c.totalOrders > 0).length };
results.inventory = { skus: inventory.summary.totalSkus, lowStock: inventory.summary.lowStockCount, logs: inventory.logs.length };
results.fulfillment = { shipments: shipments.shipments.length, delivered: shipments.stats.delivered, inTransit: shipments.stats.inTransit };
results.returns = { total: returns.returns.length, statuses: returns.returns.map((r) => r.status) };
results.refunds = { total: refunds.refunds.length, statuses: refunds.refunds.map((r) => r.status) };
results.loyalty = { customers: loyalty.customers.length, ledgerEntries: loyalty.ledger.length };
results.insights = { allTimeOrders: insights.insights.metrics.allTimeOrders, snapshots: insights.snapshots.length };
results.contact = { inquiries: inquiries.inquiries.length };
results.alerts = { notifications: notifications.notifications?.length ?? notifications.items?.length ?? 0 };
results.activity = { entries: audit.logs?.length ?? audit.entries?.length ?? 0, total: audit.pagination?.total ?? audit.total ?? null };
results.publishing = { entries: publications.history?.length ?? 0, banners: publications.schedules?.length ?? 0 };
results.storeContent = { sections: Object.keys(content.content?.published || content.content || {}).length, publishedStory: Boolean(brand.published), banners: banners.banners?.length ?? 0 };
results.media = { assets: media.assets?.length ?? 0 };

const assert = (condition, message) => { if (!condition) throw new Error(message); };
assert(summary.orders === 18 && summary.products === 115 && testCustomers.length === 6 && range90.kpis.totalOrders === 18, 'Summary product/order counts or fixture customers were incorrect');
assert(campaigns.summary.redemptions === 17 && campaigns.campaigns.length === 4, 'Campaign attribution was not derived from all expected coupon usages');
assert(coupons.usages.length === 17 && coupons.stats.totalDiscountGiven > 0, 'Coupon redemption records are missing');
assert(testCustomers.length === 6 && testCustomers.every((c) => c.totalOrders === 3), 'Customer/order links are incomplete');
assert(inventory.products.length === 115 && inventory.logs.length >= 4 && inventory.summary.lowStockCount > 0, 'Inventory activity was not recorded');
assert(shipments.shipments.length === 18 && shipments.stats.delivered === 2, 'Fulfillment records are incomplete');
assert(returns.returns.length === 1 && refunds.refunds.length === 1, 'Return/refund records are incomplete');
assert(loyalty.ledger.length === 6 && insights.snapshots.length >= 1, 'Loyalty or insight snapshot records are missing');
assert(inquiries.inquiries.length === 4 && (notifications.notifications?.length ?? notifications.items?.length ?? 0) > 0, 'Contact inquiries or smart alerts are missing');
assert((audit.logs?.length ?? audit.entries?.length ?? 0) >= 20, 'Activity log records are missing');
assert(publications.history?.length >= 1 && publications.schedules?.length === 2, 'Publishing records or banner schedules are missing');
assert(banners.banners?.length === 2 && Boolean(brand.published), 'Published CMS content is missing');

console.log(JSON.stringify({ pass: true, results }, null, 2));








