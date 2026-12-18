import 'dotenv/config';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';

const hasExplicitDatabase =
  Boolean(process.env.DATABASE_PATH?.trim()) ||
  Boolean(process.env.DATABASE_URL?.trim());

const useReadonlyPreview = process.env.VYORA_READONLY_PREVIEW === '1';

const useFullServer =
  !useReadonlyPreview ||
  hasExplicitDatabase ||
  process.env.VYORA_LOCAL_SQLITE === '1' ||
  process.env.NODE_ENV === 'production';

if (useFullServer) {
  if (!hasExplicitDatabase && process.env.NODE_ENV !== 'production') {
    const isolatedDemoDbPath = resolve(
      import.meta.dirname,
      '..',
      'data',
      'isolated-test',
      'vyora-demo-qa.sqlite'
    );
    if (existsSync(isolatedDemoDbPath)) {
      process.env.DATABASE_PATH = isolatedDemoDbPath;
      if (!process.env.VYORA_TEST_MODE) {
        process.env.VYORA_TEST_MODE = '1';
      }
    } else {
      process.env.DATABASE_PATH = resolve(
        import.meta.dirname,
        '..',
        'data',
        'isolated-test',
        'vyora-preview.sqlite'
      );
      if (!process.env.VYORA_DEMO_MODE) {
        process.env.VYORA_DEMO_MODE = '1';
      }
      if (!process.env.VYORA_AUTO_SEED_DEMO) {
        process.env.VYORA_AUTO_SEED_DEMO = '1';
      }
    }
  }
  await import('../server.ts');
} else {
  const expressModule = await import('express');
  const express = expressModule.default;
  const { INITIAL_PRODUCTS } = await import('../src/data/products.ts');
  const { ORDERED_CATEGORIES } = await import('../src/data/categories.ts');
  const { INITIAL_COUPONS } = await import('../src/data/coupons.ts');

  const app = express();
  const port = Number(process.env.PORT || 3000);

  const previewProducts = INITIAL_PRODUCTS.map((product) => ({
    ...product,
    sku: product.sku || `VY-${product.id.replace(/^vyo-/i, '').toUpperCase()}`,
    isActive: true,
    lowStockThreshold: product.lowStockThreshold ?? 10
  }));

  const previewCategories = ORDERED_CATEGORIES.map((meta) => ({
    id: meta.id,
    label: meta.label,
    description: meta.description,
    image: meta.bannerImage
  }));

  const previewCoupons = INITIAL_COUPONS.map((coupon) => ({
    ...coupon,
    isActive: true,
    startsAt: null,
    expiresAt: null,
    usageLimit: null,
    perUserLimit: null,
    applicableCategories: [],
    usedCount: 0
  }));

  const defaultStoreCmsContent = {
    about: { eyebrow: '', title: '', description: '', promiseTitle: '', promiseDescription: '' },
    contact: { eyebrow: '', title: '', description: '', email: '', hours: '', location: '', conciergeTitle: '', conciergeDescription: '' },
    faq: { eyebrow: '', title: '', description: '', items: [] },
    policies: {
      shipping: { title: '', summary: '', body: '' },
      returns: { title: '', summary: '', body: '' },
      privacy: { title: '', summary: '', body: '' },
      terms: { title: '', summary: '', body: '' }
    },
    footer: { description: '', email: '', newsletterTitle: '', newsletterDescription: '' },
    seo: { title: 'VYORA | Curated Indian Luxury', description: '', keywords: '', ogTitle: '', ogDescription: '' },
    storySections: []
  };

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      testMode: false,
      demoMode: true,
      previewMode: 'frontend_readonly',
      database: {
        provider: 'none_readonly_preview',
        status: 'disabled',
        tableCount: 0,
        databasePathConfigured: false,
        durability: 'readonly_static_preview'
      }
    });
  });

  app.get('/api/products', (_req, res) => {
    res.json(previewProducts);
  });

  app.get('/api/categories', (_req, res) => {
    res.json({ categories: previewCategories });
  });

  app.get('/api/coupons', (_req, res) => {
    res.json({ coupons: previewCoupons });
  });

  app.get('/api/reviews', (req, res) => {
    const productId = typeof req.query.productId === 'string' ? req.query.productId.trim() : '';
    const matchingProducts = productId
      ? previewProducts.filter((product) => product.id === productId)
      : previewProducts;
    const reviews = matchingProducts.flatMap((product) =>
      (product.reviews || []).map((review) => ({
        ...review,
        productId: product.id,
        productName: product.name,
        status: 'approved' as const
      }))
    );
    res.json({ reviews });
  });

  app.get('/api/content/home-banners', (_req, res) => {
    res.json({ banners: [] });
  });

  app.get('/api/content/settings', (_req, res) => {
    res.json({ content: defaultStoreCmsContent });
  });

  app.get('/api/content/brand-story', (_req, res) => {
    res.json({ story: null });
  });

  app.get('/api/auth/admin-setup-status', (_req, res) => {
    res.json({
      setupRequired: false,
      setupTokenRequired: false,
      restrictedToConfiguredEmail: true
    });
  });

  app.get('/api/auth/me', (_req, res) => {
    res.status(401).json({ error: 'Please sign in to continue' });
  });

  app.all('/api/*', (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(403).json({
        error: 'AI Studio preview is running in safe frontend-only read-only mode. Live database writes are disabled.'
      });
      return;
    }
    if (
      req.path.startsWith('/api/admin') ||
      req.path.startsWith('/api/orders') ||
      req.path.startsWith('/api/cart') ||
      req.path.startsWith('/api/wishlist') ||
      req.path.startsWith('/api/returns') ||
      req.path.startsWith('/api/payments')
    ) {
      res.status(401).json({ error: 'Please sign in to continue' });
      return;
    }
    res.status(404).json({ error: 'Endpoint unavailable in AI Studio read-only preview' });
  });

  const httpServer = createServer(app);
  if (process.env.CONTROL_PLANE_PORT && !process.env.DISABLE_HMR) {
    process.env.DISABLE_HMR = 'true';
  }
  const disableHmr = process.env.DISABLE_HMR === 'true';
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: disableHmr ? false : { server: httpServer },
      ...(disableHmr ? { ws: false } : {})
    },
    appType: 'spa'
  });
  app.use(vite.middlewares);

  const listenWithRetry = (attempt = 0): Promise<void> =>
    new Promise((resolveListen, rejectListen) => {
      const onError = (err: NodeJS.ErrnoException) => {
        httpServer.off('listening', onListening);
        if (err.code === 'EADDRINUSE' && attempt < 15) {
          setTimeout(() => {
            listenWithRetry(attempt + 1).then(resolveListen, rejectListen);
          }, 300);
          return;
        }
        rejectListen(err);
      };
      const onListening = () => {
        httpServer.off('error', onError);
        console.log(`VYORA safe frontend-only preview listening on http://0.0.0.0:${port} (SQLite disabled)`);
        resolveListen();
      };
      httpServer.once('error', onError);
      httpServer.once('listening', onListening);
      httpServer.listen(port, '0.0.0.0');
    });

  await listenWithRetry();

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceExitTimer = setTimeout(() => {
      process.exit(0);
    }, 1500);
    forceExitTimer.unref();
    const closeHttp = new Promise<void>((resolveClose) => {
      httpServer.close(() => resolveClose());
      httpServer.closeIdleConnections?.();
      httpServer.closeAllConnections?.();
    });
    Promise.allSettled([
      closeHttp,
      vite.close()
    ]).finally(() => {
      clearTimeout(forceExitTimer);
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

