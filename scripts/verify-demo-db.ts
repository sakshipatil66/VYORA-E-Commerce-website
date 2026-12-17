import { openConfiguredDatabase } from '../src/db/connect';
import { VYORA_CORE_TABLES, verifyPostgresSchema } from '../src/db/schema-postgres';
import { verifySqliteSchema } from '../src/db/schema-sqlite';

async function countOf(
  db: ReturnType<typeof openConfiguredDatabase>['db'],
  sql: string,
  ...params: (string | number | null)[]
): Promise<number> {
  const row = await db.get<{ count: number | string }>(sql, ...params);
  return Number(row?.count ?? 0);
}

async function main() {
  const { db, dialect, targetDescription } = openConfiguredDatabase({
    readOnly: true,
    allowBaselineSqlite: true
  });

  try {
    const health = await db.healthCheck();
    if (health.status !== 'connected') {
      throw new Error(`Cannot connect to ${targetDescription}`);
    }

    const schemaCheck =
      dialect === 'postgres'
        ? await verifyPostgresSchema(db)
        : await verifySqliteSchema(db);

    const issues: string[] = [];
    if (!schemaCheck.valid) {
      issues.push(
        `Missing core tables: [${schemaCheck.missingTables.join(', ')}]`
      );
      if ('missingIndexes' in schemaCheck && Array.isArray(schemaCheck.missingIndexes) && schemaCheck.missingIndexes.length > 0) {
        issues.push(`Missing indexes: [${schemaCheck.missingIndexes.join(', ')}]`);
      }
    }

    if (dialect === 'sqlite') {
      const fkRows = await db.all<Record<string, unknown>>('PRAGMA foreign_key_check');
      if (fkRows.length > 0) {
        issues.push(`PRAGMA foreign_key_check reported ${fkRows.length} violation(s).`);
      }
    }

    // Cross-dialect FK / referential checks
    const orphanRules: [string, string][] = [
      ['orders->users', 'SELECT COUNT(*) AS count FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE u.id IS NULL'],
      ['payment_intents->users', 'SELECT COUNT(*) AS count FROM payment_intents pi LEFT JOIN users u ON u.id = pi.user_id WHERE u.id IS NULL'],
      ['payment_rollback_refunds->users', 'SELECT COUNT(*) AS count FROM payment_rollback_refunds pr LEFT JOIN users u ON u.id = pr.user_id WHERE u.id IS NULL'],
      ['return_requests->orders', 'SELECT COUNT(*) AS count FROM return_requests rr LEFT JOIN orders o ON o.id = rr.order_id WHERE o.id IS NULL'],
      ['return_requests->users', 'SELECT COUNT(*) AS count FROM return_requests rr LEFT JOIN users u ON u.id = rr.user_id WHERE u.id IS NULL'],
      ['return_items->return_requests', 'SELECT COUNT(*) AS count FROM return_items ri LEFT JOIN return_requests rr ON rr.id = ri.return_id WHERE rr.id IS NULL'],
      ['refund_records->orders', 'SELECT COUNT(*) AS count FROM refund_records rf LEFT JOIN orders o ON o.id = rf.order_id WHERE o.id IS NULL'],
      ['refund_records->users', 'SELECT COUNT(*) AS count FROM refund_records rf LEFT JOIN users u ON u.id = rf.user_id WHERE u.id IS NULL'],
      ['order_cancellation_requests->orders', 'SELECT COUNT(*) AS count FROM order_cancellation_requests cr LEFT JOIN orders o ON o.id = cr.order_id WHERE o.id IS NULL'],
      ['shipment_history->orders', 'SELECT COUNT(*) AS count FROM shipment_history sh LEFT JOIN orders o ON o.id = sh.order_id WHERE o.id IS NULL'],
      ['loyalty_ledger->users', 'SELECT COUNT(*) AS count FROM loyalty_ledger ll LEFT JOIN users u ON u.id = ll.user_id WHERE u.id IS NULL'],
      ['cart_items->users', 'SELECT COUNT(*) AS count FROM cart_items ci LEFT JOIN users u ON u.id = ci.user_id WHERE u.id IS NULL'],
      ['cart_items->products', 'SELECT COUNT(*) AS count FROM cart_items ci LEFT JOIN products p ON p.id = ci.product_id WHERE p.id IS NULL'],
      ['wishlists->users', 'SELECT COUNT(*) AS count FROM wishlists w LEFT JOIN users u ON u.id = w.user_id WHERE u.id IS NULL'],
      ['wishlists->products', 'SELECT COUNT(*) AS count FROM wishlists w LEFT JOIN products p ON p.id = w.product_id WHERE p.id IS NULL'],
      ['notification_deliveries->users', 'SELECT COUNT(*) AS count FROM notification_deliveries nd LEFT JOIN users u ON u.id = nd.recipient_user_id WHERE u.id IS NULL']
    ];
    for (const [label, sql] of orphanRules) {
      const orphans = await countOf(db, sql);
      if (orphans > 0) {
        issues.push(`Orphan records detected for ${label}: ${orphans}`);
      }
    }

    // Verified purchase integrity check on product_reviews
    const verifiedReviews = await db.all<{ id: string; user_id: string | null; product_id: string }>(
      'SELECT id, user_id, product_id FROM product_reviews WHERE verified_purchase = 1'
    );
    const deliveredOrders = await db.all<{ user_id: string; data_json: string }>(
      "SELECT user_id, data_json FROM orders WHERE status = 'delivered'"
    );
    const deliveredPairs = new Set<string>();
    for (const row of deliveredOrders) {
      try {
        const parsed = JSON.parse(row.data_json) as { items?: { productId?: string }[] };
        for (const item of parsed.items || []) {
          if (item.productId) deliveredPairs.add(`${row.user_id}::${item.productId}`);
        }
      } catch {
        // ignore invalid json
      }
    }
    for (const rev of verifiedReviews) {
      if (!rev.user_id || !deliveredPairs.has(`${rev.user_id}::${rev.product_id}`)) {
        issues.push(`Review ${rev.id} marked verified_purchase=1 without a delivered order.`);
      }
    }

    // Coupon usage count consistency
    const couponRows = await db.all<{ code: string; used_count: number }>(
      'SELECT code, used_count FROM coupons'
    );
    for (const c of couponRows) {
      const actualUsages = await countOf(
        db,
        'SELECT COUNT(*) AS count FROM coupon_usages WHERE LOWER(coupon_code) = LOWER(?)',
        c.code
      );
      if (Number(c.used_count) !== actualUsages) {
        issues.push(`Coupon ${c.code} used_count (${c.used_count}) != coupon_usages (${actualUsages}).`);
      }
    }

    const totalOrders = await countOf(db, 'SELECT COUNT(*) AS count FROM orders');
    const nonCancelledOrders = await countOf(db, "SELECT COUNT(*) AS count FROM orders WHERE status <> 'cancelled'");
    const productsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM products');
    const lowStockCount = await countOf(
      db,
      'SELECT COUNT(*) AS count FROM products WHERE stock > 0 AND stock <= COALESCE(low_stock_threshold, 10)'
    );
    const outOfStockCount = await countOf(db, 'SELECT COUNT(*) AS count FROM products WHERE stock <= 0');
    const inventoryLogsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM inventory_logs');
    const customersCount = await countOf(db, "SELECT COUNT(*) AS count FROM users WHERE role = 'customer'");
    const adminsCount = await countOf(
      db,
      "SELECT COUNT(*) AS count FROM users WHERE lower(trim(role)) IN ('admin', 'super_admin', 'super-admin', 'superadmin', 'staff')"
    );
    const categoriesCount = await countOf(db, 'SELECT COUNT(*) AS count FROM categories');
    const couponsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM coupons');
    const couponUsagesCount = await countOf(db, 'SELECT COUNT(*) AS count FROM coupon_usages');
    const returnsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM return_requests');
    const returnItemsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM return_items');
    const refundsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM refund_records');
    const cancellationsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM order_cancellation_requests');
    const shipmentsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM shipment_history');
    const reviewsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM product_reviews');
    const inquiriesCount = await countOf(db, 'SELECT COUNT(*) AS count FROM contact_inquiries');
    const mediaAssetsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM media_assets');
    const bannersCount = await countOf(db, 'SELECT COUNT(*) AS count FROM home_banners');
    const cmsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM cms_settings');
    const pubHistoryCount = await countOf(db, 'SELECT COUNT(*) AS count FROM cms_publication_history');
    const auditLogsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM audit_logs');
    const adminNotificationsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM admin_notifications');
    const notificationDeliveriesCount = await countOf(db, 'SELECT COUNT(*) AS count FROM notification_deliveries');
    const notificationChannelsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM notification_channel_settings');
    const loyaltyLedgerCount = await countOf(db, 'SELECT COUNT(*) AS count FROM loyalty_ledger');
    const insightSnapshotsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM insight_snapshots');
    const cartItemsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM cart_items');
    const wishlistsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM wishlists');
    const paymentIntentsCount = await countOf(db, 'SELECT COUNT(*) AS count FROM payment_intents');
    const paymentRollbackCount = await countOf(db, 'SELECT COUNT(*) AS count FROM payment_rollback_refunds');
    const newsletterSubscribersCount = await countOf(db, 'SELECT COUNT(*) AS count FROM newsletter_subscribers');

    const moduleCounts = {
      '1_overview': { orders: totalOrders, activeOrders: nonCancelledOrders, customers: customersCount, products: productsCount },
      '2_notifications': { notifications: adminNotificationsCount, deliveries: notificationDeliveriesCount, channelSettings: notificationChannelsCount },
      '3_products': { products: productsCount, activeProducts: await countOf(db, 'SELECT COUNT(*) AS count FROM products WHERE COALESCE(is_active, 1) = 1') },
      '4_inventory': { inventoryLogs: inventoryLogsCount, lowStockProducts: lowStockCount, outOfStockProducts: outOfStockCount },
      '5_orders': { orders: totalOrders, cancellationRequests: cancellationsCount, paymentIntents: paymentIntentsCount },
      '6_shipping': { shipmentHistory: shipmentsCount, ordersWithShipment: totalOrders },
      '7_returns': { returnRequests: returnsCount, returnItems: returnItemsCount },
      '8_refunds': { refundRecords: refundsCount, paymentRollbackRefunds: paymentRollbackCount },
      '9_customers': { customers: customersCount, carts: cartItemsCount, wishlists: wishlistsCount },
      '10_reviews': { reviews: reviewsCount, verifiedReviews: verifiedReviews.length },
      '11_categories': { categories: categoriesCount },
      '12_coupons': { coupons: couponsCount, couponUsages: couponUsagesCount },
      '13_store_content': { cmsSettingsEntries: cmsCount, homeBanners: bannersCount, newsletterSubscribers: newsletterSubscribersCount },
      '14_media_library': { mediaAssets: mediaAssetsCount },
      '15_brand_story': { brandStoryConfigured: await countOf(db, "SELECT COUNT(*) AS count FROM cms_settings WHERE id = 'brand_story'") },
      '16_reports': { nonCancelledOrders, refundRecords: refundsCount, couponUsages: couponUsagesCount },
      '17_operations_roles': { adminAndStaffUsers: adminsCount },
      '18_activity_log': { auditLogs: auditLogsCount },
      '19_contact': { contactInquiries: inquiriesCount },
      '20_settings': { adminSettingsConfigured: await countOf(db, "SELECT COUNT(*) AS count FROM cms_settings WHERE id = 'admin_settings'") },
      '21_loyalty_club': { loyaltyLedger: loyaltyLedgerCount, loyaltyMembers: customersCount },
      '22_insights': { insightSnapshots: insightSnapshotsCount, abandonedCartLines: cartItemsCount },
      '23_campaigns': { couponCampaigns: couponsCount, attributedRedemptions: couponUsagesCount },
      '24_fulfillment': { shipmentHistory: shipmentsCount, notificationDeliveries: notificationDeliveriesCount },
      '25_publishing': { publicationHistory: pubHistoryCount, scheduledAndLiveBanners: bannersCount }
    };

    const report = {
      ok: issues.length === 0,
      dialect,
      coreTablesExpected: VYORA_CORE_TABLES.length,
      tableCount: health.tableCount,
      schemaValid: schemaCheck.valid,
      issues,
      moduleCounts
    };

    console.info(JSON.stringify(report, null, 2));
    if (!report.ok) {
      process.exitCode = 1;
    }
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error('[db:verify] Failed:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
