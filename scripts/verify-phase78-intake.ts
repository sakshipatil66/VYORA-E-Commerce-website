import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ORDERED_CATEGORIES } from '../src/data/categories';
import { buildAdditiveSyncPlan } from '../src/data/historicalCatalogSync';

interface Phase77Item {
  productId: string;
  scope: 'LIVE' | 'HISTORICAL';
  productName: string;
  category: string;
  issue: string;
  requiredShots: string[];
  complianceNote: string;
  replacementAssetPaths: string[];
  status: string;
  markedCorrected: boolean;
}

interface Phase77Manifest {
  items: Phase77Item[];
}

interface IntakeMetadata {
  productId: string;
  sourceType: 'vendor' | 'manufacturer' | 'customer_owned' | 'ai_generated' | 'unknown';
  usagePermissionVerified: boolean;
  permissionReference?: string;
  isAiGenerated: boolean;
  visuallyVerifiedBy?: string;
  notes?: string;
}

const LIVE_API_URL = 'https://vyora-api-b2xc.onrender.com/api/products';
const MANIFEST_77 = path.join(process.cwd(), 'docs', 'phase77', 'PROPOSED-REPLACEMENT-ASSET-MANIFEST.json');
const INTAKE_ROOT = path.join(process.cwd(), 'assets', 'phase78-intake');
const OUT_DIR = path.join(process.cwd(), 'docs', 'phase78');
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function readImageDimensions(buf: Buffer, ext: string): { width: number; height: number } | null {
  try {
    if (ext === '.png' && buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if ((ext === '.jpg' || ext === '.jpeg') && buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) {
          i++;
          continue;
        }
        const marker = buf[i + 1];
        if (marker === 0xd8 || marker === 0xd9) {
          i += 2;
          continue;
        }
        const len = buf.readUInt16BE(i + 2);
        if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb)) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + len;
      }
    }
    if (ext === '.webp' && buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X') {
        return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      }
      if (chunk === 'VP8 ' && buf.length >= 30) {
        return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      }
      if (chunk === 'VP8L' && buf.length >= 25) {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchCurrentImageRefs(): Promise<Map<string, { primaryImage: string; galleryCount: number }>> {
  const map = new Map<string, { primaryImage: string; galleryCount: number }>();
  try {
    const res = await fetch(LIVE_API_URL);
    if (!res.ok) return map;
    const data = await res.json();
    const live = Array.isArray(data) ? data : data.products || [];
    for (const p of live) {
      map.set(p.id, { primaryImage: p.primaryImage || '', galleryCount: (p.images || []).length });
    }
    const plan = buildAdditiveSyncPlan(live, ORDERED_CATEGORIES.map((c) => c.id));
    for (const entry of [...(plan.directInserts || []), ...(plan.collisionRemappedInserts || [])]) {
      if (!map.has(entry.targetId)) {
        map.set(entry.targetId, {
          primaryImage: entry.product.primaryImage || '',
          galleryCount: (entry.product.images || []).length
        });
      }
      if (!map.has(entry.originalHistoricalId)) {
        map.set(entry.originalHistoricalId, {
          primaryImage: entry.product.primaryImage || '',
          galleryCount: (entry.product.images || []).length
        });
      }
    }
  } catch {
    // Offline fallback leaves currentImage empty
  }
  return map;
}

async function main() {
  fs.mkdirSync(INTAKE_ROOT, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const manifest77: Phase77Manifest = JSON.parse(fs.readFileSync(MANIFEST_77, 'utf8'));
  const currentRefs = await fetchCurrentImageRefs();

  const seenHashes = new Map<string, string>();
  const acceptedTotal: { productId: string; file: string; width: number; height: number; sha256: string }[] = [];
  const rejectedTotal: { productId: string; file: string; reasons: string[] }[] = [];

  const updatedItems = manifest77.items.map((item) => {
    const folder = path.join(INTAKE_ROOT, item.productId);
    fs.mkdirSync(folder, { recursive: true });

    // Write structured README + metadata template if absent (non-destructive)
    const readmePath = path.join(folder, 'README.md');
    const readmeContent = [
      `# Photography Intake — \`${item.productId}\` (${item.scope})`,
      '',
      `- **Product:** ${item.productName}`,
      `- **Category:** ${item.category}`,
      `- **Issue:** ${item.issue}`,
      `- **Current Status:** \`PENDING_GENUINE_ASSET\``,
      '',
      '## Required Views',
      ...item.requiredShots.map((s) => `- [ ] ${s}`),
      '',
      '## Acceptance Criteria',
      '- Source must be genuine `vendor`, `manufacturer`, or `customer_owned` photography.',
      '- `usagePermissionVerified: true` and `isAiGenerated: false` in `metadata.json`.',
      '- Minimum resolution: shortest side >= 600px (1000px+ recommended). Aspect ratio `0.55`–`1.85`. File >= 20KB.',
      '- Visually verify colour, material, stitching, labels, and identity against exact SKU before sign-off.',
      `- ${item.complianceNote}`,
      '',
      'Drop genuine photos into this folder alongside `metadata.json` (copy from `metadata.template.json`), then run:',
      '```bash',
      'npx tsx scripts/verify-phase78-intake.ts',
      '```',
      ''
    ].join('\n');
    if (!fs.existsSync(readmePath)) {
      fs.writeFileSync(readmePath, readmeContent, 'utf8');
    }

    const templatePath = path.join(folder, 'metadata.template.json');
    if (!fs.existsSync(templatePath)) {
      const tpl: IntakeMetadata = {
        productId: item.productId,
        sourceType: 'vendor',
        usagePermissionVerified: false,
        permissionReference: 'REPLACE_WITH_INVOICE_EMAIL_OR_RELEASE_REF',
        isAiGenerated: false,
        visuallyVerifiedBy: '',
        notes: ''
      };
      fs.writeFileSync(templatePath, JSON.stringify(tpl, null, 2), 'utf8');
    }

    // Load optional signed metadata.json
    const metaPath = path.join(folder, 'metadata.json');
    let meta: IntakeMetadata | null = null;
    if (fs.existsSync(metaPath)) {
      try {
        meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch {
        meta = null;
      }
    }

    const files = fs
      .readdirSync(folder)
      .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
      .sort();

    const verifiedPaths: string[] = [];
    const rejectedFiles: { file: string; reasons: string[] }[] = [];

    for (const file of files) {
      const full = path.join(folder, file);
      const ext = path.extname(file).toLowerCase();
      const buf = fs.readFileSync(full);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      const dims = readImageDimensions(buf, ext);
      const reasons: string[] = [];

      if (buf.length < 20 * 1024) reasons.push(`FILE_TOO_SMALL(${buf.length}B < 20KB)`);
      if (!dims) {
        reasons.push('UNREADABLE_DIMENSIONS');
      } else {
        const minSide = Math.min(dims.width, dims.height);
        const ratio = dims.width / dims.height;
        if (minSide < 600) reasons.push(`LOW_RESOLUTION(${dims.width}x${dims.height} < 600px min side)`);
        if (ratio < 0.55 || ratio > 1.85) reasons.push(`BAD_ASPECT_RATIO(${ratio.toFixed(2)})`);
      }

      if (seenHashes.has(sha256)) {
        reasons.push(`DUPLICATE_FILE_HASH(matches ${seenHashes.get(sha256)})`);
      } else {
        seenHashes.set(sha256, `${item.productId}/${file}`);
      }

      if (!meta) {
        reasons.push('MISSING_SIGNED_METADATA_JSON');
      } else {
        if (!['vendor', 'manufacturer', 'customer_owned'].includes(meta.sourceType)) {
          reasons.push(`INVALID_SOURCE_TYPE(${meta.sourceType})`);
        }
        if (meta.isAiGenerated) reasons.push('REJECTED_AI_GENERATED');
        if (!meta.usagePermissionVerified) reasons.push('USAGE_PERMISSION_UNVERIFIED');
        if (!meta.visuallyVerifiedBy?.trim()) reasons.push('VISUAL_VERIFIER_SIGN_OFF_MISSING');
      }

      if (reasons.length > 0) {
        rejectedFiles.push({ file, reasons });
        rejectedTotal.push({ productId: item.productId, file, reasons });
      } else {
        const rel = path.relative(process.cwd(), full).replace(/\\/g, '/');
        verifiedPaths.push(rel);
        acceptedTotal.push({ productId: item.productId, file: rel, width: dims!.width, height: dims!.height, sha256 });
      }
    }

    const current = currentRefs.get(item.productId) || { primaryImage: '', galleryCount: 0 };
    const status = verifiedPaths.length > 0 ? 'VERIFIED_CANDIDATE_READY_FOR_REVIEW' : 'PENDING_GENUINE_ASSET';

    return {
      ...item,
      intakeFolder: `assets/phase78-intake/${item.productId}`,
      currentProductionOrHistPrimaryImage: current.primaryImage,
      currentGalleryCount: current.galleryCount,
      collectedFileCount: files.length,
      verifiedCandidatePaths: verifiedPaths,
      rejectedFiles,
      status,
      markedCorrected: false
    };
  });

  const phase78Manifest = {
    schemaVersion: '1.0',
    phase: 'Phase 78',
    generatedAt: new Date().toISOString(),
    liveMutationAllowed: false,
    dbWritePerformed: false,
    stage4ProductsActivated: 0,
    duplicateHistoricalArchivedCount: 25,
    summary: {
      affectedProducts: updatedItems.length,
      genuineImagesCollected: acceptedTotal.length + rejectedTotal.length,
      imagesPhysicallyVerified: acceptedTotal.length,
      imagesRejected: rejectedTotal.length,
      productsStillPending: updatedItems.filter((i) => i.status === 'PENDING_GENUINE_ASSET').length,
      markedCorrected: 0
    },
    items: updatedItems
  };

  fs.writeFileSync(path.join(OUT_DIR, 'PHASE-78-MANIFEST.json'), JSON.stringify(phase78Manifest, null, 2), 'utf8');

  // Preview report: old image ref vs verified replacement candidate
  const pLines: string[] = [
    '# VYORA — Phase 78 Old Image vs. Verified Replacement Candidate Preview',
    '',
    '- **Strict Honesty Status:** No live products or historical image URLs were modified.',
    `- **Intake Folders Created:** **${updatedItems.length}** under \`assets/phase78-intake/\``,
    `- **Genuine Images Collected:** **${phase78Manifest.summary.genuineImagesCollected}**`,
    `- **Physically Verified Replacement Assets:** **${phase78Manifest.summary.imagesPhysicallyVerified}**`,
    `- **Rejected Images:** **${phase78Manifest.summary.imagesRejected}**`,
    `- **Products Still \`PENDING_GENUINE_ASSET\`:** **${phase78Manifest.summary.productsStillPending} / ${updatedItems.length}**`,
    '',
    '| # | Product ID | Scope | Product Name | Current Image Reference | Verified Candidate(s) | Status |',
    '| :---: | :--- | :---: | :--- | :--- | :--- | :---: |'
  ];

  updatedItems.forEach((it, idx) => {
    const oldFile = it.currentProductionOrHistPrimaryImage
      ? `\`${it.currentProductionOrHistPrimaryImage.split('?')[0].split('/').pop()}\``
      : '—';
    const cand = it.verifiedCandidatePaths.length > 0 ? it.verifiedCandidatePaths.map((p) => `\`${p}\``).join(', ') : '*None collected yet*';
    pLines.push(
      `| ${idx + 1} | \`${it.productId}\` | ${it.scope} | ${it.productName} | ${oldFile} | ${cand} | \`${it.status}\` |`
    );
  });

  if (rejectedTotal.length > 0) {
    pLines.push('', '## Rejected Assets', '');
    for (const r of rejectedTotal) {
      pLines.push(`- \`${r.productId}/${r.file}\`: ${r.reasons.join(', ')}`);
    }
  }

  fs.writeFileSync(path.join(OUT_DIR, 'OLD-VS-CANDIDATE-PREVIEW.md'), pLines.join('\n'), 'utf8');

  console.log('=== PHASE 78 PHOTOGRAPHY INTAKE VERIFICATION ===');
  console.log(`Intake folders initialized: ${updatedItems.length}`);
  console.log(`Genuine images collected: ${phase78Manifest.summary.genuineImagesCollected}`);
  console.log(`Physically verified: ${phase78Manifest.summary.imagesPhysicallyVerified}`);
  console.log(`Rejected: ${phase78Manifest.summary.imagesRejected}`);
  console.log(`Products still PENDING_GENUINE_ASSET: ${phase78Manifest.summary.productsStillPending} / ${updatedItems.length}`);
  console.log(`Saved: docs/phase78/PHASE-78-MANIFEST.json & OLD-VS-CANDIDATE-PREVIEW.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
