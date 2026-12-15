import type { DbClient } from './types';
import { INITIAL_PRODUCTS } from '../data/products';
import { INITIAL_COUPONS } from '../data/coupons';
import { ORDERED_CATEGORIES } from '../data/categories';
import type { Coupon, Product } from '../types';

export interface CatalogSeedResult {
  productsInserted: number;
  couponsInserted: number;
  categoriesSynced: number;
}

const rowidCol = (db: DbClient): string => (db.dialect === 'postgres' ? 'seq' : 'rowid');

export const seedCatalogDefaults = async (db: DbClient): Promise<CatalogSeedResult> => {
  let productsInserted = 0;
  let couponsInserted = 0;
  let categoriesSynced = 0;

  const initialProductCount = await db.get<{ count: number | string }>(
    'SELECT COUNT(*) AS count FROM products'
  );
  if (Number(initialProductCount?.count ?? 0) === 0) {
    const nowIso = new Date().toISOString();
    await db.transaction(async (tx) => {
      for (const product of INITIAL_PRODUCTS) {
        const sku = `VY-${product.id.replace(/^vyo-/i, '').toUpperCase()}`;
        const enriched: Product = {
          ...product,
          sku,
          isActive: true,
          lowStockThreshold: 10,
          updatedAt: nowIso
        };
        const res = await tx.run(
          `INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO NOTHING`,
          product.id,
          product.category,
          product.name,
          product.discountPrice,
          product.stockQuantity,
          sku,
          1,
          10,
          nowIso,
          JSON.stringify(enriched)
        );
        productsInserted += Number(res.changes ?? 0);
      }
    });
  }

  const mensProducts = INITIAL_PRODUCTS.filter(({ id }) => id.startsWith('vyo-men-'));
  if (mensProducts.length > 0) {
    const nowIso = new Date().toISOString();
    await db.transaction(async (tx) => {
      for (const product of mensProducts) {
        const sku = `VY-${product.id.replace(/^vyo-/i, '').toUpperCase()}`;
        const enriched: Product = {
          ...product,
          sku,
          isActive: true,
          lowStockThreshold: 10,
          updatedAt: nowIso
        };
        const res = await tx.run(
          `INSERT INTO products (id, category, name, price, stock, sku, is_active, low_stock_threshold, updated_at, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO NOTHING`,
          product.id,
          product.category,
          product.name,
          product.discountPrice,
          product.stockQuantity,
          sku,
          1,
          10,
          nowIso,
          JSON.stringify(enriched)
        );
        productsInserted += Number(res.changes ?? 0);
      }
    });
  }

  // Backfill SKUs, visibility, thresholds & updated_at cleanly for existing products
  {
    const rows = await db.all<{
      id: string;
      stock: number;
      sku: string | null;
      is_active: number | null;
      low_stock_threshold: number | null;
      updated_at: string | null;
      data_json: string;
    }>(`SELECT id, stock, sku, is_active, low_stock_threshold, updated_at, data_json FROM products ORDER BY ${rowidCol(db)} ASC`);

    const usedSkus = new Set<string>(
      rows.map((r) => (r.sku || '').trim().toUpperCase()).filter(Boolean)
    );
    const needsMigration = rows.some(
      (r) => !r.sku || !r.sku.trim() || !r.updated_at || !r.updated_at.trim()
    );
    if (needsMigration) {
      const nowIso = new Date().toISOString();
      await db.transaction(async (tx) => {
        for (const row of rows) {
          const parsed = JSON.parse(row.data_json) as Product;
          let sku = (row.sku || parsed.sku || '').trim().toUpperCase();
          if (!sku) {
            const base = `VY-${row.id.replace(/^vyo-/i, '').replace(/[^A-Za-z0-9_-]/g, '').toUpperCase() || 'ITEM'}`;
            sku = base.slice(0, 36);
            let suffix = 2;
            while (usedSkus.has(sku)) {
              sku = `${base.slice(0, 32)}-${suffix}`;
              suffix += 1;
            }
            usedSkus.add(sku);
          }
          const isActive = row.is_active === null || row.is_active === undefined ? true : Number(row.is_active) !== 0;
          const threshold =
            row.low_stock_threshold !== null && row.low_stock_threshold !== undefined
              ? Number(row.low_stock_threshold)
              : 10;
          const updatedAt = row.updated_at && row.updated_at.trim()
            ? row.updated_at.trim()
            : parsed.updatedAt || nowIso;
          const stockNum = Number(row.stock);
          const nextProduct: Product = {
            ...parsed,
            sku,
            isActive,
            lowStockThreshold: threshold,
            stockQuantity: stockNum,
            inStock: stockNum > 0,
            updatedAt
          };
          await tx.run(
            'UPDATE products SET sku = ?, is_active = ?, low_stock_threshold = ?, updated_at = ?, data_json = ? WHERE id = ?',
            sku,
            isActive ? 1 : 0,
            threshold,
            updatedAt,
            JSON.stringify(nextProduct),
            row.id
          );
        }
      });
    }
  }

  await db.run(
    "UPDATE users SET updated_at = COALESCE(NULLIF(created_at, ''), ?) WHERE updated_at = ''",
    new Date().toISOString()
  );

  const initialCouponCount = await db.get<{ count: number | string }>(
    'SELECT COUNT(*) AS count FROM coupons'
  );
  if (Number(initialCouponCount?.count ?? 0) === 0) {
    const nowIso = new Date().toISOString();
    await db.transaction(async (tx) => {
      for (const coupon of INITIAL_COUPONS) {
        const enriched: Coupon = {
          ...coupon,
          isActive: true,
          startsAt: null,
          expiresAt: null,
          usageLimit: null,
          perUserLimit: null,
          applicableCategories: [],
          usedCount: 0,
          createdAt: nowIso,
          updatedAt: nowIso
        };
        const res = await tx.run(
          `INSERT INTO coupons (code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (code) DO NOTHING`,
          coupon.code,
          JSON.stringify(enriched),
          1,
          null,
          null,
          null,
          null,
          0,
          nowIso,
          nowIso
        );
        couponsInserted += Number(res.changes ?? 0);
      }
    });
  } else {
    const existingCouponRows = await db.all<{
      code: string;
      data_json: string;
      is_active: number | null;
      starts_at: string | null;
      expires_at: string | null;
      usage_limit: number | null;
      per_user_limit: number | null;
      used_count: number | null;
      created_at: string | null;
      updated_at: string | null;
    }>('SELECT code, data_json, is_active, starts_at, expires_at, usage_limit, per_user_limit, used_count, created_at, updated_at FROM coupons');
    const needsCouponBackfill = existingCouponRows.some((r) => !r.created_at || !r.updated_at);
    if (needsCouponBackfill) {
      const nowIso = new Date().toISOString();
      await db.transaction(async (tx) => {
        for (const r of existingCouponRows) {
          const parsed = JSON.parse(r.data_json) as Coupon;
          const isActive = r.is_active === null || r.is_active === undefined ? parsed.isActive !== false : Number(r.is_active) !== 0;
          const createdAt = r.created_at || parsed.createdAt || nowIso;
          const updatedAt = r.updated_at || parsed.updatedAt || nowIso;
          const nextPayload: Coupon = {
            ...parsed,
            code: r.code.toUpperCase(),
            isActive,
            startsAt: r.starts_at ?? parsed.startsAt ?? null,
            expiresAt: r.expires_at ?? parsed.expiresAt ?? null,
            usageLimit: r.usage_limit ?? parsed.usageLimit ?? null,
            perUserLimit: r.per_user_limit ?? parsed.perUserLimit ?? null,
            applicableCategories: Array.isArray(parsed.applicableCategories) ? parsed.applicableCategories : [],
            usedCount: Number(r.used_count ?? parsed.usedCount ?? 0),
            createdAt,
            updatedAt
          };
          await tx.run(
            'UPDATE coupons SET is_active = ?, created_at = ?, updated_at = ?, data_json = ? WHERE code = ?',
            isActive ? 1 : 0,
            createdAt,
            updatedAt,
            JSON.stringify(nextPayload),
            r.code
          );
        }
      });
    }
  }

  const categoryMetaById = new Map(ORDERED_CATEGORIES.map((meta) => [meta.id.toLowerCase(), meta]));
  const existingCategories = await db.all<{ category: string }>('SELECT DISTINCT category FROM products');
  const presentCategories = await db.all<{ id: string }>('SELECT id FROM categories');
  const presentCategoryLower = new Set(presentCategories.map((c) => c.id.toLowerCase()));
  for (const { category } of existingCategories) {
    if (!presentCategoryLower.has(category.toLowerCase())) {
      const meta = categoryMetaById.get(category.toLowerCase());
      await db.run(
        'INSERT INTO categories (id, label, description, image) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
        category,
        meta?.label || '',
        meta?.description || '',
        meta?.bannerImage || ''
      );
      presentCategoryLower.add(category.toLowerCase());
      categoriesSynced += 1;
    }
  }

  return {
    productsInserted,
    couponsInserted,
    categoriesSynced
  };
};
