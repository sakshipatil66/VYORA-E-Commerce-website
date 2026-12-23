import type { DbClient } from './types';
import { VYORA_CORE_TABLES, type VyoraCoreTableName } from './schema-postgres';

export interface SqliteSchemaInitResult {
  usesLegacyCmsSettingsSchema: boolean;
  totalTablesVerified: number;
}

export interface SqliteSchemaVerificationResult {
  valid: boolean;
  presentTables: string[];
  missingTables: VyoraCoreTableName[];
}

export const verifySqliteSchema = async (
  db: DbClient
): Promise<SqliteSchemaVerificationResult> => {
  if (db.dialect !== 'sqlite') {
    throw new Error(`verifySqliteSchema requires a SQLite DbClient (received "${db.dialect}").`);
  }
  const tableRows = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC"
  );
  const presentSet = new Set(tableRows.map((row) => row.name));
  const missingTables = VYORA_CORE_TABLES.filter((tableName) => !presentSet.has(tableName));
  return {
    valid: missingTables.length === 0,
    presentTables: Array.from(presentSet),
    missingTables
  };
};

export const ensureSqliteSchema = async (db: DbClient): Promise<SqliteSchemaInitResult> => {
  if (db.dialect !== 'sqlite') {
    throw new Error(`ensureSqliteSchema requires a SQLite DbClient (received "${db.dialect}").`);
  }

  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      club_tier TEXT NOT NULL DEFAULT 'Silver',
      club_points INTEGER NOT NULL DEFAULT 0,
      addresses_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      stock INTEGER NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY COLLATE NOCASE,
      label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS coupons (
      code TEXT PRIMARY KEY COLLATE NOCASE,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cart_items (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      product_id TEXT NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      selected_size TEXT,
      selected_color TEXT,
      PRIMARY KEY (user_id, item_id)
    );
    CREATE TABLE IF NOT EXISTS wishlists (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, product_id)
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL,
      data_json TEXT NOT NULL,
      idempotency_key TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS payment_intents (
      razorpay_order_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      amount_paise INTEGER NOT NULL,
      data_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      order_id TEXT,
      payment_id TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS users_phone_unique ON users(phone) WHERE phone <> '';
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at TEXT,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id, created_at DESC);
  `);

  const passwordResetColumns = new Set(await db.getTableColumns('password_reset_tokens'));
  if (!passwordResetColumns.has('failed_attempts')) {
    await db.exec('ALTER TABLE password_reset_tokens ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0');
  }
  if (!passwordResetColumns.has('locked_at')) {
    await db.exec('ALTER TABLE password_reset_tokens ADD COLUMN locked_at TEXT');
  }

  const paymentIntentColumns = new Set(await db.getTableColumns('payment_intents'));
  const ensurePaymentIntentColumn = async (name: string, definition: string) => {
    if (!paymentIntentColumns.has(name)) {
      await db.exec(`ALTER TABLE payment_intents ADD COLUMN ${name} ${definition}`);
      paymentIntentColumns.add(name);
    }
  };
  await ensurePaymentIntentColumn('payment_id', 'TEXT');
  await ensurePaymentIntentColumn('is_simulated', 'INTEGER NOT NULL DEFAULT 0');
  await ensurePaymentIntentColumn('provider_mode', "TEXT NOT NULL DEFAULT ''");
  await ensurePaymentIntentColumn('payment_method', "TEXT NOT NULL DEFAULT ''");
  await ensurePaymentIntentColumn('failure_reason', "TEXT NOT NULL DEFAULT ''");
  await ensurePaymentIntentColumn('created_at', 'TEXT');
  await ensurePaymentIntentColumn('updated_at', 'TEXT');

  const orderColumns = new Set(await db.getTableColumns('orders'));
  if (!orderColumns.has('idempotency_key')) {
    await db.exec('ALTER TABLE orders ADD COLUMN idempotency_key TEXT');
  }
  await db.exec('CREATE UNIQUE INDEX IF NOT EXISTS orders_idempotency_key_unique ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL');

  await db.exec(`
    CREATE TABLE IF NOT EXISTS inventory_logs (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      sku TEXT NOT NULL DEFAULT '',
      product_name TEXT NOT NULL,
      previous_quantity INTEGER NOT NULL,
      adjusted_quantity INTEGER NOT NULL,
      new_quantity INTEGER NOT NULL,
      reason TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      admin_id TEXT NOT NULL DEFAULT '',
      admin_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_inventory_logs_created_at ON inventory_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_inventory_logs_product_id ON inventory_logs(product_id);
  `);

  const productColumns = new Set(await db.getTableColumns('products'));
  if (!productColumns.has('sku')) {
    await db.exec('ALTER TABLE products ADD COLUMN sku TEXT');
  }
  if (!productColumns.has('is_active')) {
    await db.exec('ALTER TABLE products ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
  }
  if (!productColumns.has('low_stock_threshold')) {
    await db.exec('ALTER TABLE products ADD COLUMN low_stock_threshold INTEGER NOT NULL DEFAULT 10');
  }
  if (!productColumns.has('updated_at')) {
    await db.exec("ALTER TABLE products ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
  }
  await db.exec("CREATE UNIQUE INDEX IF NOT EXISTS products_sku_unique ON products(sku COLLATE NOCASE) WHERE sku IS NOT NULL AND sku <> ''");

  await db.exec(`
    CREATE TABLE IF NOT EXISTS coupon_usages (
      id TEXT PRIMARY KEY,
      coupon_code TEXT NOT NULL COLLATE NOCASE,
      order_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      customer_name TEXT NOT NULL DEFAULT '',
      customer_email TEXT NOT NULL DEFAULT '',
      discount_amount REAL NOT NULL DEFAULT 0,
      order_total REAL NOT NULL DEFAULT 0,
      used_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_coupon_usages_code ON coupon_usages(coupon_code COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS idx_coupon_usages_user ON coupon_usages(user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_coupon_usages_order_code ON coupon_usages(order_id, coupon_code COLLATE NOCASE);

    CREATE TABLE IF NOT EXISTS return_requests (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL,
      reason TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      admin_notes TEXT NOT NULL DEFAULT '',
      return_window_days INTEGER NOT NULL DEFAULT 7,
      delivered_at TEXT,
      eligible_until TEXT,
      estimated_refund_amount REAL NOT NULL DEFAULT 0,
      refunded_amount REAL NOT NULL DEFAULT 0,
      timeline_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      approved_at TEXT,
      rejected_at TEXT,
      received_at TEXT,
      inspected_at TEXT,
      refunded_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_return_requests_order ON return_requests(order_id);
    CREATE INDEX IF NOT EXISTS idx_return_requests_user ON return_requests(user_id);
    CREATE INDEX IF NOT EXISTS idx_return_requests_status ON return_requests(status);

    CREATE TABLE IF NOT EXISTS return_items (
      id TEXT PRIMARY KEY,
      return_id TEXT NOT NULL REFERENCES return_requests(id) ON DELETE CASCADE,
      order_id TEXT NOT NULL REFERENCES orders(id),
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      sku TEXT NOT NULL DEFAULT '',
      unit_price REAL NOT NULL DEFAULT 0,
      ordered_quantity INTEGER NOT NULL,
      requested_quantity INTEGER NOT NULL,
      received_quantity INTEGER NOT NULL DEFAULT 0,
      restockable_quantity INTEGER NOT NULL DEFAULT 0,
      damaged_quantity INTEGER NOT NULL DEFAULT 0,
      inspection_status TEXT NOT NULL DEFAULT 'pending_inspection',
      restocked INTEGER NOT NULL DEFAULT 0,
      restocked_at TEXT,
      inspected_by TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_return_items_return ON return_items(return_id);
    CREATE INDEX IF NOT EXISTS idx_return_items_order ON return_items(order_id);

    CREATE TABLE IF NOT EXISTS refund_records (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id),
      return_id TEXT REFERENCES return_requests(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      method TEXT NOT NULL,
      status TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      payment_id TEXT NOT NULL DEFAULT '',
      gateway_refund_id TEXT NOT NULL DEFAULT '',
      gateway_status TEXT NOT NULL DEFAULT '',
      reference_id TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT NOT NULL UNIQUE,
      notes TEXT NOT NULL DEFAULT '',
      processed_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_refund_records_order ON refund_records(order_id);
    CREATE INDEX IF NOT EXISTS idx_refund_records_return ON refund_records(return_id);
    CREATE INDEX IF NOT EXISTS idx_refund_records_status ON refund_records(status);

    CREATE TABLE IF NOT EXISTS order_cancellation_requests (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_cancel_requests_user ON order_cancellation_requests(user_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_cancel_requests_pending_order ON order_cancellation_requests(order_id) WHERE status = 'pending';

    CREATE TABLE IF NOT EXISTS shipment_history (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id),
      shipment_status TEXT NOT NULL,
      courier_name TEXT NOT NULL DEFAULT '',
      tracking_number TEXT NOT NULL DEFAULT '',
      dispatch_date TEXT NOT NULL DEFAULT '',
      estimated_delivery_date TEXT NOT NULL DEFAULT '',
      actual_delivery_date TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_shipment_history_order ON shipment_history(order_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS cms_settings (
      id TEXT PRIMARY KEY,
      content_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS home_banners (
      id TEXT PRIMARY KEY,
      position INTEGER NOT NULL DEFAULT 0,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_home_banners_position ON home_banners(position);
    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_contact_inquiries_created ON contact_inquiries(created_at DESC);
    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      content BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_media_assets_created ON media_assets(created_at DESC);
  `);

  const userColumns = new Set(await db.getTableColumns('users'));
  if (!userColumns.has('is_active')) {
    await db.exec('ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
  }
  if (!userColumns.has('updated_at')) {
    await db.exec("ALTER TABLE users ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
  }
  if (!userColumns.has('staff_role')) {
    await db.exec('ALTER TABLE users ADD COLUMN staff_role TEXT');
  }
  if (!userColumns.has('permissions_json')) {
    await db.exec("ALTER TABLE users ADD COLUMN permissions_json TEXT NOT NULL DEFAULT '[]'");
  }
  if (!userColumns.has('last_login_at')) {
    await db.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT');
  }
  if (!userColumns.has('whatsapp_opt_in')) {
    await db.exec('ALTER TABLE users ADD COLUMN whatsapp_opt_in INTEGER NOT NULL DEFAULT 0');
  }
  if (!userColumns.has('whatsapp_opt_in_at')) {
    await db.exec('ALTER TABLE users ADD COLUMN whatsapp_opt_in_at TEXT');
  }
  if (!userColumns.has('whatsapp_opt_out_at')) {
    await db.exec('ALTER TABLE users ADD COLUMN whatsapp_opt_out_at TEXT');
  }

  const couponColumns = new Set(await db.getTableColumns('coupons'));
  if (!couponColumns.has('is_active')) {
    await db.exec('ALTER TABLE coupons ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
  }
  if (!couponColumns.has('starts_at')) {
    await db.exec('ALTER TABLE coupons ADD COLUMN starts_at TEXT');
  }
  if (!couponColumns.has('expires_at')) {
    await db.exec('ALTER TABLE coupons ADD COLUMN expires_at TEXT');
  }
  if (!couponColumns.has('usage_limit')) {
    await db.exec('ALTER TABLE coupons ADD COLUMN usage_limit INTEGER');
  }
  if (!couponColumns.has('per_user_limit')) {
    await db.exec('ALTER TABLE coupons ADD COLUMN per_user_limit INTEGER');
  }
  if (!couponColumns.has('used_count')) {
    await db.exec('ALTER TABLE coupons ADD COLUMN used_count INTEGER NOT NULL DEFAULT 0');
  }
  if (!couponColumns.has('created_at')) {
    await db.exec("ALTER TABLE coupons ADD COLUMN created_at TEXT NOT NULL DEFAULT ''");
  }
  if (!couponColumns.has('updated_at')) {
    await db.exec("ALTER TABLE coupons ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
  }

  await db.exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_entity TEXT NOT NULL,
      target_id TEXT NOT NULL DEFAULT '',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON audit_logs(actor_id);

    CREATE TABLE IF NOT EXISTS admin_notifications (
      id TEXT PRIMARY KEY,
      event_key TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL,
      severity TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      target_tab TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS admin_notification_reads (
      notification_id TEXT NOT NULL REFERENCES admin_notifications(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (notification_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_admin_notifications_created ON admin_notifications(created_at DESC);
    CREATE TABLE IF NOT EXISTS loyalty_ledger (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      delta INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      reason TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      actor_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_user ON loyalty_ledger(user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS insight_snapshots (
      id TEXT PRIMARY KEY,
      granularity TEXT NOT NULL CHECK(granularity IN ('weekly','monthly')),
      metrics_json TEXT NOT NULL,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_insight_snapshots_created ON insight_snapshots(created_at DESC);
    CREATE TABLE IF NOT EXISTS admin_notification_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      preferences_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS notification_channel_settings (
      id TEXT PRIMARY KEY CHECK(id = 'global'),
      settings_json TEXT NOT NULL,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notification_deliveries (
      id TEXT PRIMARY KEY,
      event_key TEXT NOT NULL,
      event_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      order_id TEXT NOT NULL DEFAULT '',
      return_id TEXT NOT NULL DEFAULT '',
      refund_amount REAL,
      recipient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      audience TEXT NOT NULL CHECK(audience IN ('customer','admin')),
      channel TEXT NOT NULL CHECK(channel IN ('email','whatsapp')),
      status TEXT NOT NULL CHECK(status IN ('queued','sent','delivered','read','failed','unconfirmed','not_configured','disabled')),
      provider_message_id TEXT NOT NULL DEFAULT '',
      attempt_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(event_key, recipient_user_id, channel)
    );
    CREATE INDEX IF NOT EXISTS idx_notification_deliveries_history ON notification_deliveries(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notification_deliveries_retry ON notification_deliveries(status, attempt_count, updated_at);
    CREATE TABLE IF NOT EXISTS cms_publication_history (
      id TEXT PRIMARY KEY,
      content_key TEXT NOT NULL,
      action TEXT NOT NULL CHECK(action IN ('draft','publish')),
      snapshot_json TEXT NOT NULL,
      actor_id TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_cms_publication_history_key ON cms_publication_history(content_key, created_at DESC);
    CREATE TABLE IF NOT EXISTS payment_rollback_refunds (
      id TEXT PRIMARY KEY,
      razorpay_order_id TEXT NOT NULL UNIQUE,
      payment_id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id),
      amount_paise INTEGER NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('processing', 'refunded', 'failed')),
      gateway_refund_id TEXT NOT NULL DEFAULT '',
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_payment_rollback_refunds_status ON payment_rollback_refunds(status, updated_at DESC);
    CREATE TABLE IF NOT EXISTS product_reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT NOT NULL,
      user_city TEXT NOT NULL DEFAULT 'India',
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      title TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL,
      verified_purchase INTEGER NOT NULL DEFAULT 0,
      helpful_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','hidden')),
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_product_reviews_product_status ON product_reviews(product_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_product_reviews_status ON product_reviews(status, created_at DESC);
    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      source TEXT NOT NULL DEFAULT 'homepage',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_newsletter_subscribers_email_lower ON newsletter_subscribers(LOWER(email));
    CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_created ON newsletter_subscribers(created_at DESC);
  `);

  const notificationDeliveryColumns = new Set(await db.getTableColumns('notification_deliveries'));
  const ensureNotificationDeliveryColumn = async (name: string, definition: string) => {
    if (!notificationDeliveryColumns.has(name)) {
      await db.exec(`ALTER TABLE notification_deliveries ADD COLUMN ${name} ${definition}`);
      notificationDeliveryColumns.add(name);
    }
  };
  await ensureNotificationDeliveryColumn('next_retry_at', "TEXT NOT NULL DEFAULT ''");
  await ensureNotificationDeliveryColumn('retry_eligible', 'INTEGER NOT NULL DEFAULT 0');
  await ensureNotificationDeliveryColumn('claim_token', "TEXT NOT NULL DEFAULT ''");
  await ensureNotificationDeliveryColumn('claimed_until', "TEXT NOT NULL DEFAULT ''");
  await ensureNotificationDeliveryColumn('dispatch_started', 'INTEGER NOT NULL DEFAULT 0');
  await db.exec(
    'CREATE INDEX IF NOT EXISTS idx_notification_deliveries_worker ON notification_deliveries(status, retry_eligible, attempt_count, next_retry_at, claimed_until)'
  );
  await db.exec(
    "CREATE INDEX IF NOT EXISTS idx_notification_deliveries_provider_msg ON notification_deliveries(provider_message_id) WHERE provider_message_id <> ''"
  );

  const cmsSettingsColumns = new Set(await db.getTableColumns('cms_settings'));
  const usesLegacyCmsSettingsSchema =
    cmsSettingsColumns.has('key') &&
    cmsSettingsColumns.has('data_json') &&
    !cmsSettingsColumns.has('id');

  const verification = await verifySqliteSchema(db);
  if (!verification.valid) {
    throw new Error(
      `SQLite schema verification failed. Missing tables: [${verification.missingTables.join(', ')}]`
    );
  }

  return {
    usesLegacyCmsSettingsSchema,
    totalTablesVerified: VYORA_CORE_TABLES.length
  };
};
