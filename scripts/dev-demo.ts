import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const hasExplicitDatabase =
  Boolean(process.env.DATABASE_PATH?.trim()) ||
  Boolean(process.env.DATABASE_URL?.trim());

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
  }
}

await import('../server.ts');
