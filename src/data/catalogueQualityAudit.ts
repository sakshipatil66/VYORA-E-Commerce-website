import { Product } from '../types';
import { ORDERED_CATEGORIES } from './categories';
import { buildAdditiveSyncPlan } from './historicalCatalogSync';
import { STAGE4_EXPANSION_BATCHES } from './stage4ExpansionBatches';

export type QualityDataset = 'LIVE' | 'HISTORICAL' | 'STAGE4';
export type QualityApprovalStatus = 'READY' | 'PENDING' | 'ARCHIVED';
export type QualityImageStatus = 'VERIFIED' | 'STUDIO_REVIEW' | 'MISSING_PENDING' | 'OVERLAP_WARNING';
export type QualityPricingStatus = 'LIVE_VERIFIED' | 'NEEDS_VENDOR_VERIFICATION';
export type QualityStockStatus = 'CONFIRMED_IN_STOCK' | 'UNCONFIRMED_ZERO';

export interface CatalogueQualityRecord {
  uid: string;
  id: string;
  sku: string;
  dataset: QualityDataset;
  batchLabel: string;
  batchNumber: number | null;
  name: string;
  department: string;
  category: string;
  subCategory: string;
  material: string;
  colors: string[];
  sizes: string[];
  description: string;
  primaryImage: string;
  galleryCount: number;
  priceDisplay: number;
  mrpDisplay: number;
  stockQuantity: number;
  inStock: boolean;
  isActive: boolean;
  imageStatus: QualityImageStatus;
  vendorPhotoStatus: string;
  pricingStatus: QualityPricingStatus;
  stockStatus: QualityStockStatus;
  approvalStatus: QualityApprovalStatus;
  overlapWarning: string | null;
  overlapClassification:
    | 'INCORRECT_IMAGE_ASSIGNMENT'
    | 'GALLERY_CONTAMINATION'
    | 'SHARED_ASSET_DISTINCT_PRODUCT'
    | 'SAME_PRODUCT_DUPLICATE'
    | null;
  counterpartId: string | null;
  missingInfo: string[];
  reviewNotes: string[];
  requiredShots: string[];
  isPendingPhotographyCase: boolean;
}

/** Phase 78/79 audited studio image visual notes (Stage 4 flagship 6 assets). */
const STUDIO_REVIEW_NOTES: Record<string, string> = {
  'vyo-exp-wf-014':
    'Photo shows short cuffed sleeves and 4 tortoiseshell side buttons; description currently states 3/4 puffed sleeves and waist tie belt.',
  'vyo-exp-mf-025':
    'Folded flat-lay matches plum-wine fleece color/fabric; add second front flat-lay/worn shot confirming kangaroo pocket & fit.',
  'vyo-exp-kb-005':
    'Photo shows sleeveless dusty rose & ivory floral dress with gold trim; record currently lists Deep Wine.',
  'vyo-exp-bt-011':
    'Unlabelled amber dropper bottle styling concept; real printed label + rear INCI/MRP/expiry compliance shot required.',
  'vyo-exp-hk-001':
    'Exterior hammered brass handi matches spec; add open interior photo verifying food-safe kalai tin lining.',
  'vyo-exp-sf-001':
    'Photo shows wine, sand/tan, and charcoal bands; color swatches currently read Wine / Blush / Ivory.'
};

/** Phase 76–79 priority audited overlap pairs (8 historical + 6 live = 14) + vyo-essen-04 + optional vyo-jewel-08 = 16 pending cases. */
const PHOTOGRAPHY_CASES: Record<
  string,
  {
    scope: 'LIVE' | 'HISTORICAL';
    classification: CatalogueQualityRecord['overlapClassification'] | 'OPTIONAL_LIFESTYLE_REPLACEMENT';
    counterpartId: string | null;
    warning: string;
    requiredShots: string[];
  }
> = {
  'vyo-stat-04': {
    scope: 'HISTORICAL',
    classification: 'INCORRECT_IMAGE_ASSIGNMENT',
    counterpartId: 'vyo-stat-02',
    warning: 'Pen stand photo is currently assigned to live Fountain Pen Set (vyo-stat-02).',
    requiredShots: ['Front 3/4 hero', 'Top-down compartments with scale', 'Side/back weld finish', 'Enamel artwork macro', 'Packaging']
  },
  'vyo-stat-02': {
    scope: 'LIVE',
    classification: 'INCORRECT_IMAGE_ASSIGNMENT',
    counterpartId: 'vyo-stat-04',
    warning: 'Live listing displays a metal pen stand image instead of a brass fountain pen & ink set.',
    requiredShots: ['Uncapped brass pen + ink bottle hero', 'Nib engraving macro', 'Pen with ruler scale', 'Open box contents', 'Writing sample']
  },
  'vyo-hist-fit-02': {
    scope: 'HISTORICAL',
    classification: 'GALLERY_CONTAMINATION',
    counterpartId: 'vyo-fit-02',
    warning: 'Cork yoga mat image leaked into live Copper Hydration Flask (vyo-fit-02) gallery.',
    requiredShots: ['Overhead unrolled mat', 'Cork texture & 6mm edge w/ ruler', 'Rubber underside grip', 'Rolled mat w/ strap']
  },
  'vyo-fit-02': {
    scope: 'LIVE',
    classification: 'GALLERY_CONTAMINATION',
    counterpartId: 'vyo-hist-fit-02',
    warning: 'Live Copper Hydration Flask gallery contains a cork yoga mat photo.',
    requiredShots: ['Hammered copper front hero', 'Open neck & silicone gasket', 'Unlined copper interior', 'Height scale', 'Kraft box & care card']
  },
  'vyo-bags-08': {
    scope: 'HISTORICAL',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-bags-03',
    warning: 'Shares primary photo with live Work Tote (vyo-bags-03) despite different silhouette.',
    requiredShots: ['Front flap closed', 'Back luggage sleeve/zip', 'Side gusset & brass buckle', 'Open laptop interior', 'Strap scale']
  },
  'vyo-bags-03': {
    scope: 'LIVE',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-bags-08',
    warning: 'Shares primary photo with historical Messenger Satchel (vyo-bags-08).',
    requiredShots: ['Upright front hero', 'Back panel', 'Canvas/leather stitching & studs macro', 'Open zip interior', 'Shoulder drop scale']
  },
  'vyo-fash-05': {
    scope: 'HISTORICAL',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-men-03',
    warning: 'Shares primary photo with live Lucknowi Chikankari Kurta Set (vyo-men-03).',
    requiredShots: ['Full front kurta & bottom', 'Full back drape', 'Handspun khadi weave macro', 'Collar/placket/cuff detail', 'Real care/handloom tag']
  },
  'vyo-men-03': {
    scope: 'LIVE',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-fash-05',
    warning: 'Shares primary photo with historical Khadi Kurta Set (vyo-fash-05).',
    requiredShots: ['Full front hero', 'Full back', 'Chikankari stitchwork macro', 'Neckline/sleeve/slit finish', 'Bottom & silk lining']
  },
  'vyo-fash-09': {
    scope: 'HISTORICAL',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-fash-02',
    warning: 'Shares primary photo with live Chanderi Tissue Kurta Set (vyo-fash-02).',
    requiredShots: ['3-piece flat-lay/drape', 'Front hero', 'Back silhouette', 'Bandhani knot macro', 'Dupatta tassel & sheen']
  },
  'vyo-fash-02': {
    scope: 'LIVE',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-fash-09',
    warning: 'Shares primary photo with vyo-fash-09 and gallery image with vyo-hist-fash-03.',
    requiredShots: ['Straight kurta front hero', 'Back silhouette', 'Tissue weave & gold border macro', 'Dupatta flat-lay', 'Care label']
  },
  'vyo-hist-fash-03': {
    scope: 'HISTORICAL',
    classification: 'GALLERY_CONTAMINATION',
    counterpartId: 'vyo-fash-02',
    warning: 'Flared Anarkali primary photo appears in live vyo-fash-02 gallery.',
    requiredShots: ['Full flared kalidar front', 'Full back', 'Zari yoke macro', 'Hem/lining detail', 'Dupatta drape']
  },
  'vyo-hist-beauty-02': {
    scope: 'HISTORICAL',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-beauty-03',
    warning: 'Shares primary photo with live Pushkar Rose & Vetiver Mist (vyo-beauty-03).',
    requiredShots: ['Front real printed label', 'Rear INCI/MRP/batch/expiry panel', 'Spray nozzle detail', 'Outer carton']
  },
  'vyo-beauty-03': {
    scope: 'LIVE',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-hist-beauty-02',
    warning: 'Shares primary photo with historical Kannauj Rose & Sandalwood Mist.',
    requiredShots: ['Front real Pushkar/Vetiver label', 'Rear compliance label panel', 'Atomizer nozzle', 'Outer carton']
  },
  'vyo-hist-foot-01': {
    scope: 'HISTORICAL',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-foot-02',
    warning: 'Shares primary photo with live plain tan Jodhpur Mojaris (vyo-foot-02).',
    requiredShots: ['3/4 Zardozi vamp hero', 'Top-down insole', 'Side heel profile', 'Zardozi bead/thread macro', 'Sole grip']
  },
  'vyo-foot-02': {
    scope: 'LIVE',
    classification: 'SHARED_ASSET_DISTINCT_PRODUCT',
    counterpartId: 'vyo-hist-foot-01',
    warning: 'Shares primary photo with historical Zardozi Mojaris (vyo-hist-foot-01).',
    requiredShots: ['3/4 plain tan hero', 'Top-down lining & footbed', 'Side profile', 'Leather grain macro', 'Sole grip']
  },
  'vyo-jewel-08': {
    scope: 'HISTORICAL',
    classification: 'OPTIONAL_LIFESTYLE_REPLACEMENT',
    counterpartId: null,
    warning: 'Broken HTTP 404 gallery slot (SSB134_IG.jpg) removed in Phase 77; 3 working images intact.',
    requiredShots: ['Optional daylight wrist lifestyle/scale shot', 'Real clasp & 925 hallmark macro']
  }
};

/** Exact Phase 76 verified set of 25 archived SAME_PRODUCT_DUPLICATE historical targetIds (reference fallback for local preview DBs). */
const PHASE76_ARCHIVED_DUPLICATES = new Set<string>([
  'vyo-elec-04',
  'vyo-elec-06',
  'vyo-essen-01',
  'vyo-fash-12',
  'vyo-foot-06',
  'vyo-gift-03',
  'vyo-hist-bags-01',
  'vyo-hist-bags-02',
  'vyo-hist-beauty-01',
  'vyo-hist-beauty-03',
  'vyo-hist-elec-01',
  'vyo-hist-fash-02',
  'vyo-hist-fash-07',
  'vyo-hist-fit-01',
  'vyo-hist-foot-03',
  'vyo-hist-gift-01',
  'vyo-hist-home-01',
  'vyo-hist-home-02',
  'vyo-hist-home-03',
  'vyo-hist-jewel-01',
  'vyo-hist-jewel-02',
  'vyo-hist-jewel-03',
  'vyo-hist-stat-01',
  'vyo-hist-toys-01',
  'vyo-hist-toys-02'
]);

const CATEGORY_LABEL_MAP = new Map<string, string>(
  ORDERED_CATEGORIES.map((c) => [c.id, c.shortLabel])
);

function normalizeUrl(u: string | undefined): string {
  return (u || '').trim().split('?')[0].toLowerCase();
}

function getStage4MissingSpecs(departmentId: string): string[] {
  const missing = [
    'Verified vendor MRP',
    'Verified selling price',
    'HSN / GST rate',
    'Weight & package dimensions',
    'Confirmed warehouse stock qty',
    'Authorized brand / supplier name'
  ];
  if (departmentId === 'beauty') missing.push('INCI ingredient list', 'Batch / expiry / shelf life', 'Cosmetic license & mfg address');
  if (departmentId === 'grocery_essentials') missing.push('FSSAI license number', 'Nutrition facts panel', 'Best-before shelf life', 'Storage instructions');
  if (departmentId === 'electronics') missing.push('BIS certification (if applicable)', 'Warranty terms', 'In-box contents');
  if (departmentId === 'jewellery') missing.push('Metal purity / hallmark / plating micron', 'Item weight (grams)');
  if (['womens_fashion', 'mens_fashion', 'kids_baby'].includes(departmentId)) {
    missing.push('Garment size chart (cm)', 'Wash / care instructions', 'Country of origin');
  }
  if (departmentId === 'footwear') missing.push('Foot-length size chart (cm)', 'Sole material spec', 'Country of origin');
  if (departmentId === 'home_kitchen') missing.push('Care instructions', 'Country of origin');
  if (departmentId === 'toys_stationery') missing.push('Age grading / safety certification', 'Country of origin');
  return missing;
}

export function buildCatalogueQualityRecords(liveProducts: Product[]): CatalogueQualityRecord[] {
  const liveByNormUrl = new Map<string, string>();
  for (const lp of liveProducts) {
    [lp.primaryImage, lp.secondaryImage, ...(lp.images || [])]
      .filter((u): u is string => Boolean(u && u.trim()))
      .forEach((u) => {
        const key = normalizeUrl(u);
        if (!liveByNormUrl.has(key)) liveByNormUrl.set(key, lp.id);
      });
  }

  const records: CatalogueQualityRecord[] = [];

  // 1. Existing Live Products (read-only mirror of liveProducts passed from AdminDashboard)
  for (const p of liveProducts) {
    const liveCase = PHOTOGRAPHY_CASES[p.id];
    const pCase = liveCase?.scope === 'LIVE' ? liveCase : undefined;
    const hasImage = Boolean((p.primaryImage || p.images?.[0] || '').trim());
    const hasOverlap = Boolean(pCase && pCase.classification !== 'OPTIONAL_LIFESTYLE_REPLACEMENT');
    const missing: string[] = [];
    if (!hasImage) missing.push('Primary product image');
    if (hasOverlap) missing.push('Unique verified replacement photography');
    if (!p.description?.trim()) missing.push('Product description');
    if (!p.sku?.trim()) missing.push('SKU');

    records.push({
      uid: `LIVE:${p.id}`,
      id: p.id,
      sku: p.sku || '—',
      dataset: 'LIVE',
      batchLabel: 'Live Production',
      batchNumber: null,
      name: p.name,
      department: CATEGORY_LABEL_MAP.get(p.category) || p.category,
      category: p.category,
      subCategory: p.subCategory || '—',
      material: p.fabricDetails || 'See live listing',
      colors: (p.colors || []).map((c) => c.name),
      sizes: p.sizes || [],
      description: p.description || '',
      primaryImage: p.primaryImage || p.images?.[0] || '',
      galleryCount: (p.images || []).length,
      priceDisplay: p.discountPrice,
      mrpDisplay: p.originalPrice,
      stockQuantity: p.stockQuantity ?? 0,
      inStock: Boolean(p.inStock),
      isActive: p.isActive !== false,
      imageStatus: !hasImage ? 'MISSING_PENDING' : hasOverlap ? 'OVERLAP_WARNING' : 'VERIFIED',
      vendorPhotoStatus: pCase ? 'PENDING_GENUINE_ASSET (Not Received)' : 'Existing Live Asset',
      pricingStatus: 'LIVE_VERIFIED',
      stockStatus: p.inStock && (p.stockQuantity ?? 0) > 0 ? 'CONFIRMED_IN_STOCK' : 'UNCONFIRMED_ZERO',
      approvalStatus: hasOverlap || !hasImage ? 'PENDING' : 'READY',
      overlapWarning: pCase?.warning || null,
      overlapClassification:
        pCase && pCase.classification !== 'OPTIONAL_LIFESTYLE_REPLACEMENT' ? pCase.classification : null,
      counterpartId: pCase?.counterpartId || null,
      missingInfo: missing,
      reviewNotes: pCase ? [pCase.warning] : ['Live production listing — read-only audit view.'],
      requiredShots: pCase?.requiredShots || [],
      isPendingPhotographyCase: Boolean(pCase)
    });
  }

  // 2. Historical Repository Products (exact 112 via buildAdditiveSyncPlan)
  const plan = buildAdditiveSyncPlan(liveProducts, ORDERED_CATEGORIES.map((c) => c.id));
  const histEntries = [...(plan.directInserts || []), ...(plan.collisionRemappedInserts || [])];

  for (const entry of histEntries) {
    const p = entry.product;
    const histCase = PHOTOGRAPHY_CASES[entry.targetId];
    const pCase = histCase?.scope === 'HISTORICAL' ? histCase : undefined;
    const primNorm = normalizeUrl(p.primaryImage);
    const liveHit = primNorm ? liveByNormUrl.get(primNorm) : undefined;
    const isArchivedDup =
      PHASE76_ARCHIVED_DUPLICATES.has(entry.targetId) ||
      PHASE76_ARCHIVED_DUPLICATES.has(entry.originalHistoricalId);
    const isGalleryEssen04 = entry.targetId === 'vyo-essen-04';

    let overlapClassification: CatalogueQualityRecord['overlapClassification'] = null;
    let overlapWarning: string | null = null;
    let counterpartId: string | null = null;

    if (pCase && pCase.classification !== 'OPTIONAL_LIFESTYLE_REPLACEMENT') {
      overlapClassification = pCase.classification;
      overlapWarning = pCase.warning;
      counterpartId = pCase.counterpartId;
    } else if (isGalleryEssen04) {
      overlapClassification = 'GALLERY_CONTAMINATION';
      counterpartId = liveHit || 'vyo-ess-01';
      overlapWarning = 'Shares Ashwagandha Ghee gallery photo with live vyo-ess-01.';
    } else if (isArchivedDup) {
      overlapClassification = 'SAME_PRODUCT_DUPLICATE';
      counterpartId = liveHit || null;
      overlapWarning = `Same core product line as existing live item${liveHit ? ` (${liveHit})` : ''} — kept ARCHIVED.`;
    }

    const approvalStatus: QualityApprovalStatus = isArchivedDup
      ? 'ARCHIVED'
      : pCase || isGalleryEssen04
      ? 'PENDING'
      : 'READY';

    const missing: string[] = [];
    if (pCase) missing.push('Genuine vendor replacement photography & usage permission');
    if (isArchivedDup) missing.push('Distinct physical SKU confirmation (currently archived duplicate)');
    if (entry.strategy === 'remapped_collision') {
      missing.push(`Remapped from ${entry.originalHistoricalId} → ${entry.targetId} (no live overwrite)`);
    }

    records.push({
      uid: `HIST:${entry.targetId}`,
      id: entry.targetId,
      sku: entry.targetSku || p.sku || '—',
      dataset: 'HISTORICAL',
      batchLabel: entry.strategy === 'remapped_collision' ? 'Historical (Remapped)' : 'Historical (Direct)',
      batchNumber: null,
      name: p.name,
      department: CATEGORY_LABEL_MAP.get(p.category) || p.category,
      category: p.category,
      subCategory: p.subCategory || '—',
      material: p.fabricDetails || 'See historical archive',
      colors: (p.colors || []).map((c) => c.name),
      sizes: p.sizes || [],
      description: p.description || '',
      primaryImage: p.primaryImage || p.images?.[0] || '',
      galleryCount: (p.images || []).length,
      priceDisplay: p.discountPrice,
      mrpDisplay: p.originalPrice,
      stockQuantity: p.stockQuantity ?? 0,
      inStock: Boolean(p.inStock),
      isActive: false,
      imageStatus: pCase?.classification === 'OPTIONAL_LIFESTYLE_REPLACEMENT'
        ? 'VERIFIED'
        : overlapClassification
        ? 'OVERLAP_WARNING'
        : 'VERIFIED',
      vendorPhotoStatus: pCase
        ? 'PENDING_GENUINE_ASSET (Not Received)'
        : isArchivedDup
        ? 'Archived Duplicate — No Shoot Scheduled'
        : 'Archive Image Reachable (HTTP 200)',
      pricingStatus: 'NEEDS_VENDOR_VERIFICATION',
      stockStatus: p.inStock && (p.stockQuantity ?? 0) > 0 ? 'CONFIRMED_IN_STOCK' : 'UNCONFIRMED_ZERO',
      approvalStatus,
      overlapWarning,
      overlapClassification,
      counterpartId,
      missingInfo: missing,
      reviewNotes: [
        ...(pCase ? [pCase.warning] : []),
        ...(entry.strategy === 'remapped_collision'
          ? [`Historical ID remapped from ${entry.originalHistoricalId} to ${entry.targetId} to protect live records.`]
          : []),
        ...(entry.targetId === 'vyo-jewel-08'
          ? ['Broken HTTP 404 gallery URL (SSB134_IG.jpg) removed in Phase 77; 3 remaining URLs HTTP 200 OK.']
          : [])
      ],
      requiredShots: pCase?.requiredShots || [],
      isPendingPhotographyCase: Boolean(pCase)
    });
  }

  // 3. Stage 4 Proposed Inactive Products (exact 345)
  for (const s of STAGE4_EXPANSION_BATCHES) {
    const studioNote = STUDIO_REVIEW_NOTES[s.id];
    const hasStudioAsset = s.imageStatus === 'verified_local_asset' && Boolean(s.primaryImage);
    const missing = [
      ...(hasStudioAsset
        ? ['Studio asset review / secondary or compliance packaging shot']
        : ['Unique genuine product photography (flagged pending_verification)']),
      ...getStage4MissingSpecs(s.departmentId)
    ];

    records.push({
      uid: `STAGE4:${s.id}`,
      id: s.id,
      sku: s.sku,
      dataset: 'STAGE4',
      batchLabel: `Batch ${s.batchNumber}`,
      batchNumber: s.batchNumber,
      name: s.name,
      department: s.departmentLabel,
      category: s.category,
      subCategory: s.subCategory,
      material: s.material,
      colors: s.colors,
      sizes: s.sizes,
      description: s.description,
      primaryImage: s.primaryImage,
      galleryCount: hasStudioAsset ? 1 : 0,
      priceDisplay: s.proposedPrice,
      mrpDisplay: s.originalPrice,
      stockQuantity: 0,
      inStock: false,
      isActive: false,
      imageStatus: hasStudioAsset ? 'STUDIO_REVIEW' : 'MISSING_PENDING',
      vendorPhotoStatus: hasStudioAsset
        ? 'Studio Concept Audited — Follow-Up Needed'
        : 'Pending Verification (No Photo Yet)',
      pricingStatus: 'NEEDS_VENDOR_VERIFICATION',
      stockStatus: 'UNCONFIRMED_ZERO',
      approvalStatus: 'PENDING',
      overlapWarning: studioNote ? `Studio image audit note: ${studioNote}` : null,
      overlapClassification: null,
      counterpartId: null,
      missingInfo: missing,
      reviewNotes: [
        'Proposed Stage 4 expansion SKU — strictly inactive (NOT live on storefront).',
        ...(studioNote ? [`Phase 75 Visual Audit: ${studioNote}`] : [])
      ],
      requiredShots: hasStudioAsset
        ? ['Address Phase 75 visual audit note', 'Secondary / compliance label shot']
        : ['Front hero', 'Back / side profile', 'Detail close-up', 'Packaging / compliance label'],
      isPendingPhotographyCase: false
    });
  }

  return records;
}

export interface CatalogueQualityCounts {
  liveCount: number;
  historicalCount: number;
  stage4Count: number;
  pendingPhotographyCount: number;
  archivedDuplicateCount: number;
  readyCount: number;
  pendingCount: number;
  totalRecords: number;
}

export function buildQualityOverviewCounts(records: CatalogueQualityRecord[]): CatalogueQualityCounts {
  return {
    liveCount: records.filter((r) => r.dataset === 'LIVE').length,
    historicalCount: records.filter((r) => r.dataset === 'HISTORICAL').length,
    stage4Count: records.filter((r) => r.dataset === 'STAGE4').length,
    pendingPhotographyCount: records.filter((r) => r.isPendingPhotographyCase).length,
    archivedDuplicateCount: records.filter((r) => r.approvalStatus === 'ARCHIVED').length,
    readyCount: records.filter((r) => r.approvalStatus === 'READY').length,
    pendingCount: records.filter((r) => r.approvalStatus === 'PENDING').length,
    totalRecords: records.length
  };
}

function escapeCsvCell(value: string | number | boolean): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function exportCatalogueQualityCsv(rows: CatalogueQualityRecord[]): string {
  const header = [
    'Dataset',
    'Batch',
    'Product ID',
    'SKU',
    'Department',
    'Category',
    'SubCategory',
    'Product Name',
    'Active',
    'Image Status',
    'Vendor Photo Status',
    'Pricing Status',
    'Indicative/Live Price (INR)',
    'MRP (INR)',
    'Stock Status',
    'Stock Qty',
    'Overlap Classification',
    'Counterpart ID',
    'Approval Status',
    'Missing Information'
  ].join(',');

  const lines = [header];
  for (const r of rows) {
    lines.push(
      [
        r.dataset,
        r.batchLabel,
        r.id,
        r.sku,
        r.department,
        r.category,
        r.subCategory,
        r.name,
        r.isActive ? 'YES' : 'NO',
        r.imageStatus,
        r.vendorPhotoStatus,
        r.pricingStatus,
        r.priceDisplay,
        r.mrpDisplay,
        r.stockStatus,
        r.stockQuantity,
        r.overlapClassification || 'NONE',
        r.counterpartId || '',
        r.approvalStatus,
        r.missingInfo.join('; ')
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}
