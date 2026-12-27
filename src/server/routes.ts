import crypto from 'node:crypto';
import type { Express, Request, Response, NextFunction } from 'express';
import {
  addAuditLog,
  getDb,
  saveDb,
  toSafeUser,
} from './store.ts';
import type {
  AdminPrivilege,
  BuyerRequest,
  KantinkwariDatabase,
  Language,
  ResponseMatchType,
  Shop,
  UserProfile,
  UserRole,
} from './types.ts';
import {
  buildWhatsappUrl,
  checkRateLimit,
  generateRandomToken,
  generateShortCode,
  hashPassword,
  hashToken,
  normalizeNigerianPhone,
  safeCompareStrings,
  sanitizeOptionalUrl,
  sanitizeText,
  signPrivateFileToken,
  verifyPassword,
  verifyPrivateFileToken,
} from './security.ts';
import {
  parseAndSaveImageUpload,
  resolveSafePrivateFile,
  resolveSafePublicFile,
} from './storage.ts';
import { runMatchingEngine } from './matching.ts';
import { createNotification } from './notifications.ts';

interface AuthedRequest extends Request {
  authUser?: UserProfile;
}

const SESSION_TTL_MS = 7 * 24 * 3600_000;

function extractBearerUser(req: Request, db: KantinkwariDatabase): UserProfile | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  const rawToken = header.slice('Bearer '.length).trim();
  if (!rawToken) return undefined;
  const tokenHash = hashToken(rawToken);
  const nowMs = Date.now();
  const session = db.sessions.find(
    (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > nowMs
  );
  if (!session) return undefined;
  const user = db.users.find((u) => u.id === session.userId && !u.suspended);
  return user;
}

function createSessionForUser(db: KantinkwariDatabase, userId: string): string {
  const rawToken = generateRandomToken(32);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  db.sessions.push({
    tokenHash: hashToken(rawToken),
    userId,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  });
  return rawToken;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const db = getDb();
  const user = extractBearerUser(req, db);
  if (!user) {
    res.status(401).json({ error: 'AUTH_REQUIRED', messageHa: 'Don Allah ka shiga asusunka tukuna.', messageEn: 'Please sign in first.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(allowed?: AdminPrivilege[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const db = getDb();
    const user = extractBearerUser(req, db);
    if (!user || !user.roles.includes('admin')) {
      res.status(403).json({ error: 'ADMIN_REQUIRED', messageHa: 'Ba ka da izinin shiga wannan sashe.', messageEn: 'Administrator access required.' });
      return;
    }
    if (allowed && !user.adminPrivileges.includes('super_admin')) {
      const ok = allowed.some((p) => user.adminPrivileges.includes(p));
      if (!ok) {
        res.status(403).json({ error: 'INSUFFICIENT_PRIVILEGE', messageHa: 'Ba ka da izinin yin wannan aiki.', messageEn: 'Insufficient admin role privilege.' });
        return;
      }
    }
    req.authUser = user;
    next();
  };
}

function checkIdempotency(
  db: KantinkwariDatabase,
  req: Request,
  scope: string
): { key: string; hit?: { statusCode: number; responseBody: unknown } } | null {
  const raw = req.headers['idempotency-key'];
  if (typeof raw !== 'string') return null;
  const key = raw.trim().slice(0, 120);
  if (!key) return null;
  const existing = db.idempotencyRecords.find((r) => r.scope === scope && r.key === key);
  if (existing) {
    return { key, hit: { statusCode: existing.statusCode, responseBody: existing.responseBody } };
  }
  return { key };
}

function recordIdempotency(
  db: KantinkwariDatabase,
  scope: string,
  key: string | undefined,
  statusCode: number,
  responseBody: unknown
): void {
  if (!key) return;
  db.idempotencyRecords.push({
    key,
    scope,
    statusCode,
    responseBody,
    createdAt: new Date().toISOString(),
  });
}

function serializePublicShop(shop: Shop, db: KantinkwariDatabase) {
  const section = db.marketSections.find((s) => s.id === shop.sectionId);
  const market = db.markets.find((m) => m.id === shop.marketId);
  const categories = db.textileCategories.filter((c) => shop.categoryIds.includes(c.id));
  const isVerified = shop.verificationStatus === 'verified' && shop.ownershipStatus === 'claimed';
  return {
    id: shop.id,
    shopCode: shop.shopCode,
    name: shop.name,
    marketId: shop.marketId,
    marketName: market?.name ?? 'Kwari Market',
    sectionId: shop.sectionId,
    sectionName: section?.nameHa ?? section?.name ?? '',
    streetAddress: shop.streetAddress,
    landmark: shop.landmark,
    // Public business phone only displayed for verified shops
    publicPhone: isVerified ? shop.publicPhone : undefined,
    descriptionHa: shop.descriptionHa,
    descriptionEn: shop.descriptionEn,
    categoryIds: shop.categoryIds,
    categories: categories.map((c) => ({ id: c.id, nameHa: c.nameHa, nameEn: c.nameEn, patternKey: c.patternKey })),
    subcategoryIds: shop.subcategoryIds,
    patternKey: shop.patternKey,
    shopPhotoUrl: shop.shopPhotoUrl,
    ownershipStatus: shop.ownershipStatus,
    verificationStatus: shop.verificationStatus,
    available: shop.available,
    viewCount: shop.viewCount,
    hasPendingClaim: db.shopClaims.some((c) => c.shopId === shop.id && c.status === 'pending'),
    createdAt: shop.createdAt,
  };
}

function serializePublicRequest(reqRow: BuyerRequest, db: KantinkwariDatabase) {
  const category = db.textileCategories.find((c) => c.id === reqRow.categoryId);
  const subcategory = db.textileSubcategories.find((s) => s.id === reqRow.subcategoryId);
  const market = db.markets.find((m) => m.id === reqRow.marketId);
  const section = db.marketSections.find((s) => s.id === reqRow.sectionId);
  const matches = db.requestMatches.filter((m) => m.requestId === reqRow.id);
  const activeResponses = db.sellerResponses.filter(
    (r) => r.requestId === reqRow.id && r.status !== 'withdrawn'
  );
  return {
    id: reqRow.id,
    requestCode: reqRow.requestCode,
    categoryId: reqRow.categoryId,
    categoryNameHa: category?.nameHa ?? '',
    categoryNameEn: category?.nameEn ?? '',
    patternKey: category?.patternKey ?? 'ankara',
    subcategoryId: reqRow.subcategoryId,
    subcategoryNameHa: subcategory?.nameHa,
    fabricName: reqRow.fabricName,
    description: reqRow.description,
    color: reqRow.color,
    pattern: reqRow.pattern,
    material: reqRow.material,
    quantity: reqRow.quantity,
    unit: reqRow.unit,
    marketId: reqRow.marketId,
    marketName: market?.name ?? 'Kwari Market',
    sectionId: reqRow.sectionId,
    sectionName: section?.nameHa ?? section?.name,
    additionalNote: reqRow.additionalNote,
    referenceImageUrl: reqRow.referenceImageUrl,
    status: reqRow.status,
    expiresAt: reqRow.expiresAt,
    selectedResponseId: reqRow.selectedResponseId,
    selectedShopId: reqRow.selectedShopId,
    responseCount: activeResponses.length,
    matchSummary: {
      totalMatched: matches.length,
      verifiedActive: matches.filter((m) => m.classification === 'verified_active').length,
      claimedUnverified: matches.filter((m) => m.classification === 'claimed_unverified').length,
      unclaimedCoverage: matches.filter((m) => m.classification === 'unclaimed_coverage').length,
    },
    createdAt: reqRow.createdAt,
    updatedAt: reqRow.updatedAt,
  };
}

function getGuestAuthorizedRequest(
  db: KantinkwariDatabase,
  requestIdOrCode: string,
  guestToken: string | undefined,
  authUser?: UserProfile
): BuyerRequest | null {
  const row = db.buyerRequests.find(
    (r) => r.id === requestIdOrCode || r.requestCode.toUpperCase() === requestIdOrCode.toUpperCase()
  );
  if (!row) return null;
  if (authUser && (authUser.roles.includes('admin') || row.buyerUserId === authUser.id)) {
    return row;
  }
  if (!guestToken) return null;
  const candidateHash = hashToken(guestToken.trim());
  if (safeCompareStrings(candidateHash, row.guestTokenHash)) {
    return row;
  }
  return null;
}

function isRequestExpired(reqRow: BuyerRequest): boolean {
  return new Date(reqRow.expiresAt).getTime() < Date.now();
}

function computeAnalytics(db: KantinkwariDatabase) {
  const activeShops = db.shops.filter((s) => s.isActive && !s.mergedIntoShopId);
  const unclaimedShops = activeShops.filter((s) => s.ownershipStatus === 'unclaimed');
  const claimedShops = activeShops.filter((s) => s.ownershipStatus === 'claimed');
  const verifiedShops = activeShops.filter(
    (s) => s.ownershipStatus === 'claimed' && s.verificationStatus === 'verified'
  );
  const pendingShops = activeShops.filter(
    (s) => s.verificationStatus === 'pending_verification'
  );
  const totalRequests = db.buyerRequests.length;
  const activeResponses = db.sellerResponses.filter((r) => r.status !== 'withdrawn');
  const requestsWithNoResponses = db.buyerRequests.filter(
    (req) => !activeResponses.some((r) => r.requestId === req.id)
  ).length;
  const fulfilledOrSelected = db.buyerRequests.filter(
    (r) => r.status === 'fulfilled' || r.status === 'seller_selected'
  ).length;

  const categoryDemand = db.textileCategories.map((cat) => ({
    id: cat.id,
    nameHa: cat.nameHa,
    nameEn: cat.nameEn,
    requestCount: db.buyerRequests.filter((r) => r.categoryId === cat.id).length,
    verifiedShopCount: verifiedShops.filter((s) => s.categoryIds.includes(cat.id)).length,
    unclaimedShopCount: unclaimedShops.filter((s) => s.categoryIds.includes(cat.id)).length,
  })).sort((a, b) => b.requestCount - a.requestCount);

  const sectionCoverage = db.marketSections.map((sec) => {
    const inSec = activeShops.filter((s) => s.sectionId === sec.id);
    return {
      id: sec.id,
      nameHa: sec.nameHa,
      totalShops: inSec.length,
      verifiedShops: inSec.filter((s) => s.verificationStatus === 'verified').length,
      unclaimedShops: inSec.filter((s) => s.ownershipStatus === 'unclaimed').length,
      requestCount: db.buyerRequests.filter((r) => r.sectionId === sec.id).length,
    };
  }).sort((a, b) => a.verifiedShops - b.verifiedShops);

  const contributorNames = new Set(
    db.shopContributions.map((c) => c.contributorUserId || c.contributorName)
  );

  return {
    totalUsers: db.users.length,
    totalSellers: db.users.filter((u) => u.roles.includes('seller')).length,
    totalContributors: contributorNames.size,
    totalShops: activeShops.length,
    unclaimedShops: unclaimedShops.length,
    claimedShops: claimedShops.length,
    verifiedShops: verifiedShops.length,
    pendingVerificationShops: pendingShops.length,
    pendingClaims: db.shopClaims.filter((c) => c.status === 'pending').length,
    totalRequests,
    totalResponses: activeResponses.length,
    avgResponsesPerRequest:
      totalRequests > 0 ? Number((activeResponses.length / totalRequests).toFixed(1)) : 0,
    requestsWithNoResponses,
    fulfillmentRate:
      totalRequests > 0 ? Math.round((fulfilledOrSelected / totalRequests) * 100) : 0,
    openReports: db.reports.filter((r) => r.status === 'open').length,
    categoryDemand,
    sectionCoverage,
  };
}

export function registerApiRoutes(app: Express): void {
  // ---------------- PUBLIC BOOTSTRAP & DISCOVERY ----------------
  app.get('/api/bootstrap', (req, res) => {
    const db = getDb();
    const user = extractBearerUser(req, db);
    const activeShops = db.shops.filter((s) => s.isActive && !s.mergedIntoShopId);
    const hasEnvAdminPasscode = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
    );
    res.json({
      markets: db.markets.filter((m) => m.active),
      sections: db.marketSections.filter((s) => s.active),
      categories: db.textileCategories
        .filter((c) => c.active)
        .sort((a, b) => a.sortOrder - b.sortOrder),
      subcategories: db.textileSubcategories.filter((s) => s.active),
      featuredShops: activeShops
        .filter((s) => s.verificationStatus === 'verified')
        .slice(0, 6)
        .map((s) => serializePublicShop(s, db)),
      publicDemand: db.buyerRequests
        .filter((r) => !isRequestExpired(r) && r.status !== 'cancelled' && r.status !== 'draft')
        .slice(0, 6)
        .map((r) => serializePublicRequest(r, db)),
      stats: {
        totalShops: activeShops.length,
        verifiedShops: activeShops.filter((s) => s.verificationStatus === 'verified').length,
        unclaimedShops: activeShops.filter((s) => s.ownershipStatus === 'unclaimed').length,
        totalRequests: db.buyerRequests.length,
        totalResponses: db.sellerResponses.filter((r) => r.status !== 'withdrawn').length,
      },
      adminSetupAvailable: !hasEnvAdminPasscode && !db.adminSetupClaimed,
      hasEnvAdminPasscode,
      whatsappConfigured: Boolean(
        process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
      ),
      user: user ? toSafeUser(user) : null,
    });
  });

  app.get('/api/shops', (req, res) => {
    const db = getDb();
    const query = sanitizeText(req.query.q, 80).toLowerCase();
    const categoryId = sanitizeText(req.query.categoryId, 60);
    const sectionId = sanitizeText(req.query.sectionId, 60);
    const statusFilter = sanitizeText(req.query.status, 40);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    let items = db.shops.filter(
      (s) => s.isActive && !s.mergedIntoShopId && s.verificationStatus !== 'suspended'
    );

    if (query) {
      items = items.filter(
        (s) =>
          s.name.toLowerCase().includes(query) ||
          s.streetAddress.toLowerCase().includes(query) ||
          s.descriptionHa.toLowerCase().includes(query) ||
          s.descriptionEn.toLowerCase().includes(query) ||
          s.shopCode.toLowerCase().includes(query)
      );
    }
    if (categoryId) {
      items = items.filter((s) => s.categoryIds.includes(categoryId));
    }
    if (sectionId) {
      items = items.filter((s) => s.sectionId === sectionId);
    }
    if (statusFilter === 'verified') {
      items = items.filter((s) => s.ownershipStatus === 'claimed' && s.verificationStatus === 'verified');
    } else if (statusFilter === 'unclaimed') {
      items = items.filter((s) => s.ownershipStatus === 'unclaimed');
    } else if (statusFilter === 'pending') {
      items = items.filter((s) => s.verificationStatus === 'pending_verification');
    }

    const total = items.length;
    const offset = (page - 1) * limit;
    const paged = items.slice(offset, offset + limit).map((s) => serializePublicShop(s, db));

    res.json({ shops: paged, total, page, limit, hasMore: offset + limit < total });
  });

  app.get('/api/shops/:id', (req, res) => {
    const db = getDb();
    const shop = db.shops.find((s) => s.id === req.params.id && s.isActive && !s.mergedIntoShopId);
    if (!shop) {
      res.status(404).json({ error: 'SHOP_NOT_FOUND', messageHa: 'Ba a sami wannan shagon ba.', messageEn: 'Shop not found.' });
      return;
    }
    shop.viewCount += 1;
    saveDb();
    res.json({ shop: serializePublicShop(shop, db) });
  });

  // ---------------- FILE UPLOADS & CONFINED SERVING ----------------
  app.post('/api/uploads/public', (req, res) => {
    if (!checkRateLimit(req, 'upload_public', 30, 10 * 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', messageHa: 'Ka tura hotuna da yawa. Dan dakata.', messageEn: 'Too many uploads. Please wait.' });
      return;
    }
    try {
      const db = getDb();
      const user = extractBearerUser(req, db);
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const { record, publicUrl } = parseAndSaveImageUpload(dataUrl, 'public', user?.id);
      db.uploadedFiles.push(record);
      saveDb();
      res.status(201).json({ fileId: record.id, url: publicUrl, mimeType: record.mimeType, sizeBytes: record.sizeBytes });
    } catch (error) {
      const code = error instanceof Error ? error.message : 'UPLOAD_FAILED';
      res.status(400).json({ error: code, messageHa: 'An kasa ɗora hoto. Ka zaɓi JPG/PNG/WebP ƙasa da 3MB.', messageEn: 'Upload failed. Please pick JPG, PNG, or WebP under 3MB.' });
    }
  });

  app.post('/api/uploads/private', requireAuth, (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const { record } = parseAndSaveImageUpload(dataUrl, 'private', req.authUser!.id);
      db.uploadedFiles.push(record);
      saveDb();
      res.status(201).json({ fileId: record.id, mimeType: record.mimeType, sizeBytes: record.sizeBytes });
    } catch (error) {
      const code = error instanceof Error ? error.message : 'UPLOAD_FAILED';
      res.status(400).json({ error: code, messageHa: 'An kasa ɗora takardar shaida.', messageEn: 'Evidence upload failed. Please pick JPG, PNG, or WebP under 3MB.' });
    }
  });

  app.get('/api/files/public/:filename', (req, res) => {
    const resolved = resolveSafePublicFile(String(req.params.filename || ''));
    if (!resolved) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  app.get('/api/files/private/:fileId', (req, res) => {
    const fileId = sanitizeText(req.params.fileId, 80);
    const exp = sanitizeText(req.query.exp, 40);
    const sig = sanitizeText(req.query.sig, 120);
    if (!fileId || !exp || !sig || !verifyPrivateFileToken(fileId, exp, sig)) {
      res.status(403).json({ error: 'INVALID_SIGNATURE' });
      return;
    }
    const db = getDb();
    const record = db.uploadedFiles.find((f) => f.id === fileId && f.visibility === 'private');
    if (!record) {
      res.status(404).end();
      return;
    }
    const resolved = resolveSafePrivateFile(record.filename);
    if (!resolved) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(resolved);
  });

  // ---------------- AUTHENTICATION ----------------
  app.post('/api/auth/register', (req, res) => {
    if (!checkRateLimit(req, 'auth_register', 15, 10 * 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', messageHa: 'An yi yawa. Dan dakata.', messageEn: 'Too many attempts. Please wait.' });
      return;
    }
    const fullName = sanitizeText(req.body?.fullName, 100);
    const phone = sanitizeText(req.body?.phone, 24);
    const normalizedPhone = normalizeNigerianPhone(phone);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedRole = sanitizeText(req.body?.role, 20);
    const preferredLanguage: Language = req.body?.language === 'en' ? 'en' : 'ha';

    if (!fullName || fullName.length < 2) {
      res.status(400).json({ error: 'INVALID_NAME', messageHa: 'Rubuta cikakken sunanka.', messageEn: 'Please enter your full name.' });
      return;
    }
    if (!normalizedPhone || normalizedPhone.length < 10) {
      res.status(400).json({ error: 'INVALID_PHONE', messageHa: 'Rubuta lambar waya mai kyau (misali 08012345678).', messageEn: 'Enter a valid phone number.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'WEAK_PASSWORD', messageHa: 'Kalmar sirri ta kasance aƙalla haruffa 6.', messageEn: 'Password must be at least 6 characters.' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.normalizedPhone === normalizedPhone)) {
      res.status(409).json({ error: 'PHONE_EXISTS', messageHa: 'An riga an yi rajista da wannan lambar waya.', messageEn: 'This phone number is already registered.' });
      return;
    }

    const roles: UserRole[] = ['buyer'];
    if (requestedRole === 'seller') roles.push('seller');
    if (requestedRole === 'contributor') roles.push('contributor');

    const now = new Date().toISOString();
    const user: UserProfile = {
      id: crypto.randomUUID(),
      fullName,
      phone,
      normalizedPhone,
      email: sanitizeText(req.body?.email, 120) || undefined,
      passwordHash: hashPassword(password),
      roles,
      adminPrivileges: [],
      preferredLanguage,
      suspended: false,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);

    // Optional new shop creation for sellers — starts as pending_verification (NEVER auto-verified!)
    let createdShop = null;
    const shopName = sanitizeText(req.body?.shopName, 100);
    if (requestedRole === 'seller' && shopName) {
      const sectionId = sanitizeText(req.body?.sectionId, 60);
      const categoryIds = Array.isArray(req.body?.categoryIds)
        ? req.body.categoryIds.filter((c: unknown): c is string => typeof c === 'string' && db.textileCategories.some((tc) => tc.id === c))
        : [];
      const validSection = db.marketSections.find((s) => s.id === sectionId) ?? db.marketSections[0];
      const chosenCategories = categoryIds.length > 0 ? categoryIds : [db.textileCategories[0].id];
      const firstCat = db.textileCategories.find((c) => c.id === chosenCategories[0]);
      const shop: Shop = {
        id: crypto.randomUUID(),
        shopCode: generateShortCode('SHP'),
        name: shopName,
        marketId: validSection.marketId,
        sectionId: validSection.id,
        streetAddress: sanitizeText(req.body?.streetAddress, 140) || validSection.nameHa,
        publicPhone: phone,
        whatsappPhone: phone,
        descriptionHa: sanitizeText(req.body?.shopDescription, 280) || 'Sabon shago a Kasuwar Kwari, Kano.',
        descriptionEn: sanitizeText(req.body?.shopDescription, 280) || 'New textile shop in Kwari Market, Kano.',
        categoryIds: chosenCategories,
        subcategoryIds: [],
        patternKey: firstCat?.patternKey ?? 'ankara',
        ownershipStatus: 'claimed',
        verificationStatus: 'pending_verification',
        available: true,
        isActive: true,
        viewCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      db.shops.push(shop);
      db.shopOwners.push({
        id: crypto.randomUUID(),
        shopId: shop.id,
        userId: user.id,
        approvedByUserId: 'pending_review',
        approvedAt: now,
        active: false, // Becomes active only after admin verifies
      });
      db.shopClaims.push({
        id: crypto.randomUUID(),
        shopId: shop.id,
        claimantUserId: user.id,
        claimantName: user.fullName,
        claimantPhone: user.phone,
        phoneVerified: false,
        ownershipNote: 'Sabon rajistar shago — ana jiran tabbatarwa.',
        gpsLat: Number.isFinite(Number(req.body?.gpsLat)) ? Number(req.body.gpsLat) : undefined,
        gpsLng: Number.isFinite(Number(req.body?.gpsLng)) ? Number(req.body.gpsLng) : undefined,
        gpsCapturedAt: Number.isFinite(Number(req.body?.gpsLat)) ? now : undefined,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      createNotification(db, {
        recipientScope: 'admin',
        recipientId: 'admins',
        category: 'claim',
        titleHa: `Sabon shago na jiran tabbatarwa: ${shop.name}`,
        bodyHa: `${user.fullName} ya yi rajistar shago a ${validSection.nameHa}.`,
        titleEn: `New shop pending verification: ${shop.name}`,
        bodyEn: `${user.fullName} registered a shop in ${validSection.name}.`,
        relatedShopId: shop.id,
      });
      createdShop = serializePublicShop(shop, db);
    }

    const token = createSessionForUser(db, user.id);
    addAuditLog(db, {
      actorUserId: user.id,
      actorRole: roles.join(','),
      action: 'USER_REGISTERED',
      entityType: 'user',
      entityId: user.id,
      summary: `Registered ${user.fullName} (${roles.join(', ')})`,
    });
    saveDb();

    res.status(201).json({
      token,
      user: toSafeUser(user),
      shop: createdShop,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!checkRateLimit(req, 'auth_login', 20, 10 * 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', messageHa: 'An yi yawa. Dan dakata.', messageEn: 'Too many attempts. Please wait.' });
      return;
    }
    const phone = sanitizeText(req.body?.phone, 24);
    const normalizedPhone = normalizeNigerianPhone(phone);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const db = getDb();

    const user = db.users.find((u) => u.normalizedPhone === normalizedPhone);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', messageHa: 'Lambar waya ko kalmar sirri ba daidai ba ne.', messageEn: 'Incorrect phone number or password.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'ACCOUNT_SUSPENDED', messageHa: 'An dakatar da wannan asusun.', messageEn: 'This account is suspended.' });
      return;
    }

    const token = createSessionForUser(db, user.id);
    saveDb();
    res.json({ token, user: toSafeUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const db = getDb();
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const tokenHash = hashToken(header.slice('Bearer '.length).trim());
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
      saveDb();
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: toSafeUser(req.authUser!) });
  });

  // ---------------- FIRST-RUN ADMIN SETUP & ADMIN LOGIN ----------------
  app.post('/api/admin/bootstrap', (req, res) => {
    const db = getDb();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.status(403).json({ error: 'ENV_PASSCODE_ACTIVE', messageHa: 'An riga an saita lambar sirri ta mai gudanarwa a sabar.', messageEn: 'Admin passcode is configured via server environment.' });
      return;
    }
    if (db.adminSetupClaimed) {
      res.status(409).json({ error: 'ALREADY_CLAIMED', messageHa: 'An riga an kafa asusun mai gudanarwa.', messageEn: 'Admin setup has already been claimed.' });
      return;
    }
    const fullName = sanitizeText(req.body?.fullName, 100) || 'Admin KANTINKWARI';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res.status(400).json({ error: 'WEAK_ADMIN_PASSWORD', messageHa: 'Kalmar sirrin mai gudanarwa ta kasance aƙalla haruffa 8.', messageEn: 'Admin password must be at least 8 characters.' });
      return;
    }

    const now = new Date().toISOString();
    const adminUser: UserProfile = {
      id: crypto.randomUUID(),
      fullName,
      phone: 'ADMIN',
      normalizedPhone: 'admin-local',
      passwordHash: hashPassword(password),
      roles: ['buyer', 'seller', 'contributor', 'admin'],
      adminPrivileges: ['super_admin', 'verifier', 'moderator'],
      preferredLanguage: 'ha',
      suspended: false,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(adminUser);
    db.adminSetupClaimed = true;
    db.adminPasswordHash = adminUser.passwordHash;
    db.adminUserId = adminUser.id;
    const token = createSessionForUser(db, adminUser.id);
    addAuditLog(db, {
      actorUserId: adminUser.id,
      actorRole: 'super_admin',
      action: 'ADMIN_BOOTSTRAP_CLAIMED',
      entityType: 'system',
      entityId: adminUser.id,
      summary: 'First-run administrator account claimed and locked.',
    });
    saveDb();
    res.status(201).json({ token, user: toSafeUser(adminUser) });
  });

  app.post('/api/admin/login', (req, res) => {
    if (!checkRateLimit(req, 'admin_login', 15, 10 * 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', messageHa: 'An yi yawa. Dan dakata.', messageEn: 'Too many attempts. Please wait.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const db = getDb();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    let authorized = false;
    if (envPasscode) {
      authorized = safeCompareStrings(password, envPasscode);
    } else if (db.adminPasswordHash) {
      authorized = verifyPassword(password, db.adminPasswordHash);
    }

    if (!authorized) {
      res.status(401).json({ error: 'INVALID_ADMIN_PASSCODE', messageHa: 'Kalmar sirrin mai gudanarwa ba daidai ba ce.', messageEn: 'Invalid admin password.' });
      return;
    }

    let adminUser = db.adminUserId ? db.users.find((u) => u.id === db.adminUserId) : undefined;
    if (!adminUser) {
      const now = new Date().toISOString();
      adminUser = {
        id: crypto.randomUUID(),
        fullName: 'Admin KANTINKWARI',
        phone: 'ADMIN',
        normalizedPhone: 'admin-env',
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        roles: ['buyer', 'admin'],
        adminPrivileges: ['super_admin', 'verifier', 'moderator'],
        preferredLanguage: 'ha',
        suspended: false,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(adminUser);
      db.adminUserId = adminUser.id;
    }

    const token = createSessionForUser(db, adminUser.id);
    saveDb();
    res.json({ token, user: toSafeUser(adminUser) });
  });

  // ---------------- BUYER REQUEST SYSTEM (NO REGISTRATION REQUIRED) ----------------
  app.post('/api/requests', (req, res) => {
    if (!checkRateLimit(req, 'create_request', 20, 10 * 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', messageHa: 'Ka aika bukatu da yawa a lokaci guda. Dan dakata.', messageEn: 'Too many requests submitted. Please wait.' });
      return;
    }

    const db = getDb();
    const idem = checkIdempotency(db, req, 'create_request');
    if (idem?.hit) {
      res.status(idem.hit.statusCode).json(idem.hit.responseBody);
      return;
    }

    const authUser = extractBearerUser(req, db);
    const categoryId = sanitizeText(req.body?.categoryId, 60);
    const category = db.textileCategories.find((c) => c.id === categoryId && c.active);
    if (!category) {
      res.status(400).json({ error: 'INVALID_CATEGORY', messageHa: 'Zaɓi rukunin auduga.', messageEn: 'Please select a textile category.' });
      return;
    }

    const description = sanitizeText(req.body?.description, 400);
    if (description.length < 4) {
      res.status(400).json({ error: 'INVALID_DESCRIPTION', messageHa: 'Rubuta ɗan bayani game da audugar da kake so.', messageEn: 'Please add a short description of the fabric.' });
      return;
    }

    const quantity = Number(req.body?.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 100000) {
      res.status(400).json({ error: 'INVALID_QUANTITY', messageHa: 'Shigar da yawan da kake so (daga 1 zuwa 100,000).', messageEn: 'Enter a valid quantity.' });
      return;
    }

    const unit = sanitizeText(req.body?.unit, 24) || 'yards';
    const market = db.markets.find((m) => m.id === req.body?.marketId) ?? db.markets[0];
    const section = db.marketSections.find((s) => s.id === req.body?.sectionId);
    const subcategory = db.textileSubcategories.find(
      (s) => s.id === req.body?.subcategoryId && s.categoryId === category.id
    );
    const referenceImageUrl = sanitizeOptionalUrl(req.body?.referenceImageUrl);

    const now = new Date();
    const guestToken = generateRandomToken(24);
    const requestId = crypto.randomUUID();
    const buyerRequest: BuyerRequest = {
      id: requestId,
      requestCode: generateShortCode('KKW'),
      categoryId: category.id,
      subcategoryId: subcategory?.id,
      fabricName: sanitizeText(req.body?.fabricName, 100) || undefined,
      description,
      color: sanitizeText(req.body?.color, 80) || undefined,
      pattern: sanitizeText(req.body?.pattern, 80) || undefined,
      material: sanitizeText(req.body?.material, 80) || undefined,
      quantity,
      unit,
      marketId: market.id,
      sectionId: section?.id,
      additionalNote: sanitizeText(req.body?.additionalNote, 240) || undefined,
      referenceImageUrl,
      status: 'matching',
      expiresAt: new Date(now.getTime() + 72 * 3600_000).toISOString(),
      buyerUserId: authUser?.id,
      guestTokenHash: hashToken(guestToken),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    db.buyerRequests.unshift(buyerRequest);

    // Store private buyer contact information SEPARATELY!
    const rawBuyerPhone = sanitizeText(req.body?.whatsappPhone || req.body?.buyerPhone, 24);
    const normalizedBuyerPhone = rawBuyerPhone ? normalizeNigerianPhone(rawBuyerPhone) : undefined;
    db.buyerPrivateContacts.push({
      requestId,
      buyerName: sanitizeText(req.body?.buyerName, 80) || undefined,
      buyerPhone: normalizedBuyerPhone,
      whatsappPhone: normalizedBuyerPhone,
      allowSelectedSellerContact: req.body?.allowSelectedSellerContact !== false,
      createdAt: now.toISOString(),
    });

    if (referenceImageUrl) {
      db.requestImages.push({
        id: crypto.randomUUID(),
        requestId,
        url: referenceImageUrl,
        createdAt: now.toISOString(),
      });
    }

    // Run deterministic matching engine
    const matchResult = runMatchingEngine(buyerRequest, db.shops, db.requestMatches);
    db.requestMatches.push(...matchResult.matches);

    // Notify ONLY verified active matched sellers (NEVER unclaimed shops!)
    for (const match of matchResult.matches) {
      if (match.classification !== 'verified_active') continue;
      const shop = db.shops.find((s) => s.id === match.shopId);
      const owner = db.shopOwners.find((o) => o.shopId === match.shopId && o.active);
      if (shop && owner) {
        createNotification(db, {
          recipientScope: 'user',
          recipientId: owner.userId,
          category: 'request',
          titleHa: `Sabuwar bukata: ${category.nameHa}`,
          bodyHa: `${quantity} ${unit} a ${market.name}. Latsa don aika amsa.`,
          titleEn: `New matching request: ${category.nameEn}`,
          bodyEn: `${quantity} ${unit} in ${market.name}. Tap to send an offer.`,
          recipientPhone: shop.whatsappPhone,
          relatedRequestId: requestId,
          relatedShopId: shop.id,
        });
      }
    }

    // Guest confirmation notification
    createNotification(db, {
      recipientScope: 'guest_request',
      recipientId: requestId,
      category: 'request',
      titleHa: 'An aika bukatarka lafiya!',
      bodyHa: `Lambar bin diddigi: ${buyerRequest.requestCode}. Mun sanar da shaguna ${matchResult.verifiedActiveCount} da aka tabbatar.`,
      titleEn: 'Your request is live!',
      bodyEn: `Tracking code: ${buyerRequest.requestCode}. Notified ${matchResult.verifiedActiveCount} verified shops.`,
      recipientPhone: normalizedBuyerPhone,
      relatedRequestId: requestId,
    });

    // Admin awareness notification (includes unclaimed market coverage tracking!)
    createNotification(db, {
      recipientScope: 'admin',
      recipientId: 'admins',
      category: 'request',
      titleHa: `Sabuwar bukata ${buyerRequest.requestCode}`,
      bodyHa: `Shaguna ${matchResult.verifiedActiveCount} da aka tabbatar, ${matchResult.unclaimedCoverageCount} ba a mallaka ba.`,
      titleEn: `New request ${buyerRequest.requestCode}`,
      bodyEn: `${matchResult.verifiedActiveCount} verified, ${matchResult.unclaimedCoverageCount} unclaimed coverage.`,
      relatedRequestId: requestId,
    });

    const responseBody = {
      request: serializePublicRequest(buyerRequest, db),
      guestToken,
      matchSummary: {
        totalMatched: matchResult.matches.length,
        verifiedActive: matchResult.verifiedActiveCount,
        claimedUnverified: matchResult.claimedUnverifiedCount,
        unclaimedCoverage: matchResult.unclaimedCoverageCount,
      },
    };
    recordIdempotency(db, 'create_request', idem?.key, 201, responseBody);
    saveDb();

    res.status(201).json(responseBody);
  });

  app.get('/api/requests/lookup', (req, res) => {
    const db = getDb();
    const code = sanitizeText(req.query.code || req.query.id, 80);
    const guestToken =
      sanitizeText(req.headers['x-guest-token'], 120) ||
      sanitizeText(req.query.token, 120);
    const authUser = extractBearerUser(req, db);

    const requestRow = getGuestAuthorizedRequest(db, code, guestToken, authUser);
    if (!requestRow) {
      res.status(404).json({
        error: 'REQUEST_NOT_FOUND',
        messageHa: 'Ba a sami wannan bukatar ba ko kuma maɓallin sirri bai yi daidai ba.',
        messageEn: 'Request not found or invalid access token.',
      });
      return;
    }

    const responses = db.sellerResponses
      .filter((r) => r.requestId === requestRow.id && r.status !== 'withdrawn')
      .map((r) => {
        const shop = db.shops.find((s) => s.id === r.shopId);
        const isSelected = requestRow.selectedResponseId === r.id;
        // Seller contact info is released ONLY after buyer selects this seller
        let contact: { phone?: string; whatsappPhone?: string; whatsappUrl?: string | null } | undefined;
        if (isSelected && shop) {
          const waMsg = `Assalamu Alaikum ${shop.name}, na ga amsarku akan KANTINKWARI (${requestRow.requestCode}): ${requestRow.quantity} ${requestRow.unit} ${requestRow.description.slice(0, 60)}`;
          contact = {
            phone: shop.publicPhone,
            whatsappPhone: shop.whatsappPhone,
            whatsappUrl: buildWhatsappUrl(shop.whatsappPhone || shop.publicPhone, waMsg),
          };
        }
        return {
          id: r.id,
          requestId: r.requestId,
          shopId: r.shopId,
          shop: shop ? serializePublicShop(shop, db) : null,
          matchType: r.matchType,
          description: r.description,
          priceNgn: r.priceNgn,
          priceUnit: r.priceUnit,
          availableQty: r.availableQty,
          qtyUnit: r.qtyUnit,
          additionalMessage: r.additionalMessage,
          productImageUrl: r.productImageUrl,
          status: r.status,
          isSelected,
          contact,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        };
      })
      .sort((a, b) => {
        if (a.isSelected !== b.isSelected) return a.isSelected ? -1 : 1;
        if (a.matchType !== b.matchType) return a.matchType === 'exact' ? -1 : 1;
        return a.priceNgn - b.priceNgn;
      });

    const notifications = db.notifications
      .filter((n) => n.recipientScope === 'guest_request' && n.recipientId === requestRow.id)
      .slice(0, 20);

    res.json({
      request: serializePublicRequest(requestRow, db),
      responses,
      notifications,
    });
  });

  app.post('/api/requests/my-list', (req, res) => {
    const db = getDb();
    const authUser = extractBearerUser(req, db);
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 25) : [];
    const results: ReturnType<typeof serializePublicRequest>[] = [];
    const seen = new Set<string>();

    for (const item of items) {
      if (!item || typeof item.code !== 'string' || typeof item.token !== 'string') continue;
      const found = getGuestAuthorizedRequest(db, item.code, item.token, authUser);
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        results.push(serializePublicRequest(found, db));
      }
    }

    if (authUser) {
      for (const reqRow of db.buyerRequests) {
        if (reqRow.buyerUserId === authUser.id && !seen.has(reqRow.id)) {
          seen.add(reqRow.id);
          results.push(serializePublicRequest(reqRow, db));
        }
      }
    }

    results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ requests: results });
  });

  app.post('/api/requests/:id/select-seller', (req, res) => {
    const db = getDb();
    const authUser = extractBearerUser(req, db);
    const guestToken = sanitizeText(req.headers['x-guest-token'] || req.body?.guestToken, 120);
    const requestRow = getGuestAuthorizedRequest(db, req.params.id, guestToken, authUser);
    if (!requestRow) {
      res.status(403).json({ error: 'UNAUTHORIZED', messageHa: 'Ba ka da izinin zaɓar mai sayarwa don wannan bukatar.', messageEn: 'Not authorized to manage this request.' });
      return;
    }
    if (requestRow.status === 'cancelled' || isRequestExpired(requestRow)) {
      res.status(400).json({ error: 'REQUEST_CLOSED', messageHa: 'An rufe wannan bukatar.', messageEn: 'This request is closed.' });
      return;
    }

    const responseId = sanitizeText(req.body?.responseId, 80);
    const chosen = db.sellerResponses.find(
      (r) => r.id === responseId && r.requestId === requestRow.id && r.status !== 'withdrawn'
    );
    if (!chosen) {
      res.status(404).json({ error: 'RESPONSE_NOT_FOUND', messageHa: 'Ba a sami wannan amsar ba.', messageEn: 'Seller offer not found.' });
      return;
    }
    const shop = db.shops.find((s) => s.id === chosen.shopId);
    if (!shop || shop.verificationStatus !== 'verified') {
      res.status(400).json({ error: 'SHOP_UNVERIFIED', messageHa: 'Wannan shagon ba a tabbatar da shi ba.', messageEn: 'Shop is not verified.' });
      return;
    }

    const shareBuyerContact = req.body?.shareBuyerContact !== false;
    const now = new Date().toISOString();

    for (const r of db.sellerResponses) {
      if (r.requestId !== requestRow.id || r.status === 'withdrawn') continue;
      r.status = r.id === chosen.id ? 'selected' : 'not_selected';
      r.updatedAt = now;
    }

    requestRow.selectedResponseId = chosen.id;
    requestRow.selectedShopId = chosen.shopId;
    requestRow.status = 'seller_selected';
    requestRow.updatedAt = now;

    const privateContact = db.buyerPrivateContacts.find((c) => c.requestId === requestRow.id);
    if (privateContact) {
      privateContact.allowSelectedSellerContact = shareBuyerContact;
    }

    db.buyerSelections.push({
      id: crypto.randomUUID(),
      requestId: requestRow.id,
      responseId: chosen.id,
      shopId: chosen.shopId,
      sellerId: chosen.sellerId,
      shareBuyerContactWithSeller: shareBuyerContact,
      selectedAt: now,
    });

    db.contactAccessLogs.push({
      id: crypto.randomUUID(),
      requestId: requestRow.id,
      actorType: 'buyer',
      actorId: authUser?.id || `guest:${requestRow.id}`,
      targetType: 'seller_contact',
      createdAt: now,
    });

    createNotification(db, {
      recipientScope: 'user',
      recipientId: chosen.sellerId,
      category: 'response',
      titleHa: `An zaɓi shagonka! (${requestRow.requestCode})`,
      bodyHa: `Mai saye ya zaɓi amsarka don ${requestRow.quantity} ${requestRow.unit}.`,
      titleEn: `Your offer was selected! (${requestRow.requestCode})`,
      bodyEn: `The buyer selected your offer for ${requestRow.quantity} ${requestRow.unit}.`,
      recipientPhone: shop.whatsappPhone,
      relatedRequestId: requestRow.id,
      relatedShopId: shop.id,
    });

    createNotification(db, {
      recipientScope: 'guest_request',
      recipientId: requestRow.id,
      category: 'response',
      titleHa: `Ka zaɓi ${shop.name}`,
      bodyHa: 'Yanzu za ka iya tuntuɓar mai sayarwa ta WhatsApp kai tsaye.',
      titleEn: `Selected ${shop.name}`,
      bodyEn: 'You can now contact the seller directly on WhatsApp.',
      relatedRequestId: requestRow.id,
      relatedShopId: shop.id,
    });

    const waMsg = `Assalamu Alaikum ${shop.name}, na zaɓi amsarku akan KANTINKWARI (${requestRow.requestCode}): ${requestRow.quantity} ${requestRow.unit} ${requestRow.description.slice(0, 60)}`;
    saveDb();

    res.json({
      ok: true,
      request: serializePublicRequest(requestRow, db),
      selectedContact: {
        shopName: shop.name,
        phone: shop.publicPhone,
        whatsappPhone: shop.whatsappPhone,
        whatsappUrl: buildWhatsappUrl(shop.whatsappPhone || shop.publicPhone, waMsg),
      },
    });
  });

  app.post('/api/requests/:id/status', (req, res) => {
    const db = getDb();
    const authUser = extractBearerUser(req, db);
    const guestToken = sanitizeText(req.headers['x-guest-token'] || req.body?.guestToken, 120);
    const requestRow = getGuestAuthorizedRequest(db, req.params.id, guestToken, authUser);
    if (!requestRow) {
      res.status(403).json({ error: 'UNAUTHORIZED' });
      return;
    }
    const nextStatus = sanitizeText(req.body?.status, 30);
    if (nextStatus !== 'cancelled' && nextStatus !== 'fulfilled') {
      res.status(400).json({ error: 'INVALID_STATUS' });
      return;
    }
    requestRow.status = nextStatus;
    requestRow.updatedAt = new Date().toISOString();
    saveDb();
    res.json({ request: serializePublicRequest(requestRow, db) });
  });

  // ---------------- CONTRIBUTOR: ADD UNCLAIMED SHOP ----------------
  app.post('/api/shops/contribute', (req, res) => {
    if (!checkRateLimit(req, 'contribute_shop', 20, 10 * 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', messageHa: 'An yi yawa. Dan dakata.', messageEn: 'Too many submissions. Please wait.' });
      return;
    }
    const db = getDb();
    const authUser = extractBearerUser(req, db);

    const name = sanitizeText(req.body?.name, 100);
    const sectionId = sanitizeText(req.body?.sectionId, 60);
    const section = db.marketSections.find((s) => s.id === sectionId);
    const categoryIds = Array.isArray(req.body?.categoryIds)
      ? req.body.categoryIds.filter((c: unknown): c is string => typeof c === 'string' && db.textileCategories.some((tc) => tc.id === c))
      : [];

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'INVALID_SHOP_NAME', messageHa: 'Rubuta sunan shagon.', messageEn: 'Enter the shop name.' });
      return;
    }
    if (!section) {
      res.status(400).json({ error: 'INVALID_SECTION', messageHa: 'Zaɓi layin kasuwa.', messageEn: 'Select a market section.' });
      return;
    }
    if (categoryIds.length === 0) {
      res.status(400).json({ error: 'INVALID_CATEGORY', messageHa: 'Zaɓi aƙalla rukunin auduga ɗaya.', messageEn: 'Select at least one textile category.' });
      return;
    }

    // Detect potential duplicates
    const potentialDuplicate = db.shops.find(
      (s) =>
        s.isActive &&
        s.sectionId === section.id &&
        s.name.toLowerCase().trim() === name.toLowerCase().trim()
    );

    const firstCat = db.textileCategories.find((c) => c.id === categoryIds[0]);
    const now = new Date().toISOString();
    const shop: Shop = {
      id: crypto.randomUUID(),
      shopCode: generateShortCode('SHP'),
      name,
      marketId: section.marketId,
      sectionId: section.id,
      streetAddress: sanitizeText(req.body?.streetAddress, 140) || section.nameHa,
      landmark: sanitizeText(req.body?.landmark, 120) || undefined,
      descriptionHa: sanitizeText(req.body?.description, 260) || `Shagon ${firstCat?.nameHa ?? 'auduga'} a ${section.nameHa}.`,
      descriptionEn: sanitizeText(req.body?.description, 260) || `${firstCat?.nameEn ?? 'Textile'} shop at ${section.name}.`,
      categoryIds,
      subcategoryIds: [],
      patternKey: firstCat?.patternKey ?? 'ankara',
      shopPhotoUrl: sanitizeOptionalUrl(req.body?.shopPhotoUrl),
      // NON-NEGOTIABLE BUSINESS RULE: Contributed shops are ALWAYS unclaimed & listed.
      // Adding a shop NEVER grants ownership or seller permissions!
      ownershipStatus: 'unclaimed',
      verificationStatus: 'listed',
      available: true,
      isActive: true,
      viewCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.shops.push(shop);

    const contribution = {
      id: crypto.randomUUID(),
      shopId: shop.id,
      contributorUserId: authUser?.id,
      contributorName: authUser?.fullName || sanitizeText(req.body?.contributorName, 80) || 'Mai Taimako',
      contributorPhone: authUser?.phone || sanitizeText(req.body?.contributorPhone, 24) || undefined,
      note: sanitizeText(req.body?.note, 220) || undefined,
      createdAt: now,
    };
    db.shopContributions.unshift(contribution);

    // Promote user role to include contributor if signed in (NOT owner!)
    if (authUser && !authUser.roles.includes('contributor')) {
      authUser.roles.push('contributor');
    }

    createNotification(db, {
      recipientScope: 'admin',
      recipientId: 'admins',
      category: 'admin',
      titleHa: potentialDuplicate
        ? `An ƙara shago (yiwuwar kamanni): ${shop.name}`
        : `An ƙara sabon shago a kundin kasuwa: ${shop.name}`,
      bodyHa: `A ${section.nameHa}. Matsayi: Ba a mallaka ba.`,
      titleEn: potentialDuplicate
        ? `Possible duplicate shop added: ${shop.name}`
        : `New unclaimed shop added: ${shop.name}`,
      bodyEn: `Section: ${section.name}. Status: Unclaimed.`,
      relatedShopId: shop.id,
    });

    saveDb();
    res.status(201).json({
      shop: serializePublicShop(shop, db),
      contribution,
      possibleDuplicate: Boolean(potentialDuplicate),
    });
  });

  // ---------------- SHOP CLAIMING (STRICT OWNERSHIP RULES) ----------------
  app.post('/api/shops/:id/claim', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.authUser!;
    const shop = db.shops.find((s) => s.id === req.params.id && s.isActive && !s.mergedIntoShopId);
    if (!shop) {
      res.status(404).json({ error: 'SHOP_NOT_FOUND', messageHa: 'Ba a sami wannan shagon ba.', messageEn: 'Shop not found.' });
      return;
    }
    if (shop.ownershipStatus === 'claimed' && shop.verificationStatus === 'verified') {
      res.status(409).json({ error: 'ALREADY_OWNED', messageHa: 'An riga an tabbatar da mai wannan shagon.', messageEn: 'This shop already has a verified owner.' });
      return;
    }

    // Prevent duplicate active ownership claims
    const existingClaim = db.shopClaims.find(
      (c) => c.shopId === shop.id && (c.status === 'pending' || c.status === 'needs_info')
    );
    if (existingClaim) {
      res.status(409).json({
        error: 'CLAIM_ALREADY_PENDING',
        messageHa: 'Akwai neman mallaka da ake dubawa akan wannan shagon.',
        messageEn: 'There is already an active ownership claim under review for this shop.',
      });
      return;
    }

    const phone = sanitizeText(req.body?.claimantPhone, 24) || user.phone;
    const ownershipNote = sanitizeText(req.body?.ownershipNote, 400);
    if (ownershipNote.length < 6) {
      res.status(400).json({ error: 'NOTE_REQUIRED', messageHa: 'Bayyana dalilin da ya sa wannan shagon naka ne.', messageEn: 'Please provide ownership details.' });
      return;
    }

    const gpsLat = Number.isFinite(Number(req.body?.gpsLat)) ? Number(req.body.gpsLat) : undefined;
    const gpsLng = Number.isFinite(Number(req.body?.gpsLng)) ? Number(req.body.gpsLng) : undefined;
    const gpsAccuracyMeters = Number.isFinite(Number(req.body?.gpsAccuracyMeters))
      ? Number(req.body.gpsAccuracyMeters)
      : undefined;
    const privateEvidenceFileId = sanitizeText(req.body?.privateEvidenceFileId, 80) || undefined;
    if (
      privateEvidenceFileId &&
      !db.uploadedFiles.some((f) => f.id === privateEvidenceFileId && f.visibility === 'private' && f.ownerUserId === user.id)
    ) {
      res.status(400).json({ error: 'INVALID_EVIDENCE_FILE', messageHa: 'Takardar shaida ba ta yi daidai ba.', messageEn: 'Invalid evidence file.' });
      return;
    }

    const now = new Date().toISOString();
    const claim = {
      id: crypto.randomUUID(),
      shopId: shop.id,
      claimantUserId: user.id,
      claimantName: user.fullName,
      claimantPhone: phone,
      phoneVerified: req.body?.phoneVerified === true,
      ownershipNote,
      gpsLat,
      gpsLng,
      gpsAccuracyMeters,
      gpsCapturedAt: gpsLat !== undefined && gpsLng !== undefined ? now : undefined,
      privateEvidenceFileId,
      status: 'pending' as const,
      createdAt: now,
      updatedAt: now,
    };
    db.shopClaims.unshift(claim);

    // Move shop verification status to pending_verification while ownership awaits admin approval
    const prev = shop.verificationStatus;
    shop.verificationStatus = 'pending_verification';
    shop.updatedAt = now;
    db.shopVerificationLogs.unshift({
      id: crypto.randomUUID(),
      shopId: shop.id,
      previousStatus: prev,
      newStatus: 'pending_verification',
      actorUserId: user.id,
      reason: 'Ownership claim submitted for administrator review.',
      createdAt: now,
    });

    createNotification(db, {
      recipientScope: 'admin',
      recipientId: 'admins',
      category: 'claim',
      titleHa: `Neman mallakar shago: ${shop.name}`,
      bodyHa: `${user.fullName} ya nemi mallakar ${shop.name}.`,
      titleEn: `Ownership claim: ${shop.name}`,
      bodyEn: `${user.fullName} submitted an ownership claim.`,
      relatedShopId: shop.id,
      relatedClaimId: claim.id,
    });

    saveDb();
    res.status(201).json({ claim, shop: serializePublicShop(shop, db) });
  });

  app.get('/api/my/activity', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.authUser!;
    const claims = db.shopClaims
      .filter((c) => c.claimantUserId === user.id)
      .map((c) => ({
        ...c,
        shopName: db.shops.find((s) => s.id === c.shopId)?.name ?? '',
      }));
    const contributions = db.shopContributions
      .filter((c) => c.contributorUserId === user.id)
      .map((c) => ({
        ...c,
        shopName: db.shops.find((s) => s.id === c.shopId)?.name ?? '',
      }));
    res.json({ claims, contributions });
  });

  // ---------------- SELLER DASHBOARD & RESPONSES ----------------
  app.get('/api/seller/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.authUser!;

    // Owned or pending-claim shops for this user
    const ownershipLinks = db.shopOwners.filter((o) => o.userId === user.id);
    const ownedShopIds = new Set(ownershipLinks.filter((o) => o.active).map((o) => o.shopId));
    const claimedShopIds = new Set(
      db.shopClaims.filter((c) => c.claimantUserId === user.id && c.status !== 'rejected').map((c) => c.shopId)
    );

    const allMyShopIds = new Set([...ownedShopIds, ...claimedShopIds]);
    const myShops = db.shops.filter((s) => allMyShopIds.has(s.id) && s.isActive && !s.mergedIntoShopId);
    const verifiedMyShops = myShops.filter(
      (s) => ownedShopIds.has(s.id) && s.ownershipStatus === 'claimed' && s.verificationStatus === 'verified'
    );
    const activeShopIds = new Set(verifiedMyShops.map((s) => s.id));

    // Only verified active shops receive actionable matched buyer requests!
    const matchedRequestIds = new Set<string>();
    for (const m of db.requestMatches) {
      if (m.classification === 'verified_active' && activeShopIds.has(m.shopId)) {
        matchedRequestIds.add(m.requestId);
      }
    }

    const matchedRequests = db.buyerRequests
      .filter((r) => matchedRequestIds.has(r.id) && r.status !== 'cancelled' && r.status !== 'draft')
      .map((r) => {
        const myResponse = db.sellerResponses.find(
          (resp) => resp.requestId === r.id && activeShopIds.has(resp.shopId) && resp.status !== 'withdrawn'
        );
        const isSelectedForMe = myResponse ? r.selectedResponseId === myResponse.id : false;
        // STRICT PRIVACY: No buyer phone/name returned on dashboard feed!
        return {
          ...serializePublicRequest(r, db),
          myResponse: myResponse || null,
          isSelectedForMe,
          expired: isRequestExpired(r),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const myResponses = db.sellerResponses
      .filter((r) => activeShopIds.has(r.shopId))
      .map((r) => ({
        ...r,
        requestCode: db.buyerRequests.find((br) => br.id === r.requestId)?.requestCode ?? '',
        requestDescription: db.buyerRequests.find((br) => br.id === r.requestId)?.description ?? '',
      }))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    const selectedCount = myResponses.filter((r) => r.status === 'selected').length;
    const totalViews = myShops.reduce((sum, s) => sum + s.viewCount, 0);

    res.json({
      shops: myShops.map((s) => serializePublicShop(s, db)),
      verifiedShopIds: Array.from(activeShopIds),
      matchedRequests,
      myResponses,
      stats: {
        requestsMatched: matchedRequests.length,
        responsesSent: myResponses.filter((r) => r.status !== 'withdrawn').length,
        selectedCount,
        shopViews: totalViews,
      },
    });
  });

  app.post('/api/seller/responses', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.authUser!;
    const idem = checkIdempotency(db, req, `seller_response:${user.id}`);
    if (idem?.hit) {
      res.status(idem.hit.statusCode).json(idem.hit.responseBody);
      return;
    }

    const requestId = sanitizeText(req.body?.requestId, 80);
    const shopId = sanitizeText(req.body?.shopId, 80);
    const matchType: ResponseMatchType = req.body?.matchType === 'alternative' ? 'alternative' : 'exact';
    const priceNgn = Number(req.body?.priceNgn);
    const availableQty = Number(req.body?.availableQty);
    const description = sanitizeText(req.body?.description, 320);

    // 1. Confirm user actively owns this shop
    const ownership = db.shopOwners.find((o) => o.shopId === shopId && o.userId === user.id && o.active);
    const shop = db.shops.find((s) => s.id === shopId && s.isActive && !s.mergedIntoShopId);
    if (!ownership || !shop) {
      res.status(403).json({
        error: 'NOT_SHOP_OWNER',
        messageHa: 'Ba ka da izinin aika amsa da wannan shagon.',
        messageEn: 'You do not have active ownership of this shop.',
      });
      return;
    }
    // 2. NON-NEGOTIABLE: Only verified active shops can respond!
    if (shop.ownershipStatus !== 'claimed' || shop.verificationStatus !== 'verified') {
      res.status(403).json({
        error: 'SHOP_NOT_VERIFIED',
        messageHa: 'Shagonka yana buƙatar tabbatarwa daga mai gudanarwa kafin aika amsa.',
        messageEn: 'Only verified shops can respond to buyer requests.',
      });
      return;
    }
    // 3. Confirm request exists, is open, and is matched to this shop
    const requestRow = db.buyerRequests.find((r) => r.id === requestId);
    if (!requestRow || requestRow.status === 'cancelled' || isRequestExpired(requestRow)) {
      res.status(400).json({ error: 'REQUEST_CLOSED', messageHa: 'An rufe wannan bukatar.', messageEn: 'Request is closed or expired.' });
      return;
    }
    const isMatched = db.requestMatches.some(
      (m) => m.requestId === requestId && m.shopId === shopId && m.classification === 'verified_active'
    );
    if (!isMatched) {
      res.status(403).json({ error: 'NOT_MATCHED', messageHa: 'Wannan bukatar ba ta dace da rukunin shagonka ba.', messageEn: 'This request is not matched to your shop.' });
      return;
    }
    // 4. Prevent duplicate active responses from the same shop
    const duplicate = db.sellerResponses.find(
      (r) => r.requestId === requestId && r.shopId === shopId && r.status !== 'withdrawn'
    );
    if (duplicate) {
      res.status(409).json({ error: 'DUPLICATE_RESPONSE', messageHa: 'Ka riga ka aika amsa. Za ka iya sabunta ta maimakon sabuwa.', messageEn: 'You already responded to this request. Update your existing offer instead.' });
      return;
    }
    if (!Number.isFinite(priceNgn) || priceNgn <= 0) {
      res.status(400).json({ error: 'INVALID_PRICE', messageHa: 'Shigar da farashi mai kyau.', messageEn: 'Enter a valid price in Naira.' });
      return;
    }
    if (!Number.isFinite(availableQty) || availableQty <= 0) {
      res.status(400).json({ error: 'INVALID_QTY', messageHa: 'Shigar da yawan audugar da kake da ita.', messageEn: 'Enter a valid available quantity.' });
      return;
    }

    const now = new Date().toISOString();
    const responseRow = {
      id: crypto.randomUUID(),
      requestId,
      shopId,
      sellerId: user.id,
      matchType,
      description: description || `${shop.name} na da ${matchType === 'exact' ? 'ainihin wannan audugar' : 'makamanciyar wannan audugar'}.`,
      priceNgn,
      priceUnit: sanitizeText(req.body?.priceUnit, 24) || 'yard',
      availableQty,
      qtyUnit: sanitizeText(req.body?.qtyUnit, 24) || requestRow.unit,
      additionalMessage: sanitizeText(req.body?.additionalMessage, 240) || undefined,
      productImageUrl: sanitizeOptionalUrl(req.body?.productImageUrl),
      status: 'submitted' as const,
      createdAt: now,
      updatedAt: now,
    };

    db.sellerResponses.unshift(responseRow);
    if (requestRow.status === 'published' || requestRow.status === 'matching') {
      requestRow.status = 'responses_received';
      requestRow.updatedAt = now;
    }

    const buyerContact = db.buyerPrivateContacts.find((c) => c.requestId === requestId);
    createNotification(db, {
      recipientScope: 'guest_request',
      recipientId: requestId,
      category: 'response',
      titleHa: `Sabuwar amsa daga ${shop.name}!`,
      bodyHa: `Farashi: ₦${priceNgn.toLocaleString('en-NG')} / ${responseRow.priceUnit}. Akwai: ${availableQty} ${responseRow.qtyUnit}.`,
      titleEn: `New offer from ${shop.name}!`,
      bodyEn: `Price: ₦${priceNgn.toLocaleString('en-NG')} / ${responseRow.priceUnit}. Available: ${availableQty} ${responseRow.qtyUnit}.`,
      recipientPhone: buyerContact?.whatsappPhone,
      relatedRequestId: requestId,
      relatedShopId: shop.id,
    });

    const responseBody = { response: responseRow };
    recordIdempotency(db, `seller_response:${user.id}`, idem?.key, 201, responseBody);
    saveDb();
    res.status(201).json(responseBody);
  });

  app.patch('/api/seller/responses/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.authUser!;
    const existing = db.sellerResponses.find((r) => r.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'RESPONSE_NOT_FOUND' });
      return;
    }
    if (existing.sellerId !== user.id) {
      res.status(403).json({ error: 'FORBIDDEN' });
      return;
    }
    if (existing.status === 'selected') {
      res.status(400).json({ error: 'ALREADY_SELECTED', messageHa: 'Ba za a iya sauya amsar da mai saye ya zaɓa ba.', messageEn: 'Selected offers cannot be withdrawn or altered.' });
      return;
    }
    const now = new Date().toISOString();
    if (req.body?.withdraw === true) {
      existing.status = 'withdrawn';
      existing.updatedAt = now;
      saveDb();
      res.json({ response: existing });
      return;
    }
    if (Number.isFinite(Number(req.body?.priceNgn)) && Number(req.body.priceNgn) > 0) {
      existing.priceNgn = Number(req.body.priceNgn);
    }
    if (Number.isFinite(Number(req.body?.availableQty)) && Number(req.body.availableQty) > 0) {
      existing.availableQty = Number(req.body.availableQty);
    }
    if (typeof req.body?.description === 'string') {
      existing.description = sanitizeText(req.body.description, 320);
    }
    if (typeof req.body?.additionalMessage === 'string') {
      existing.additionalMessage = sanitizeText(req.body.additionalMessage, 240);
    }
    if (req.body?.matchType === 'exact' || req.body?.matchType === 'alternative') {
      existing.matchType = req.body.matchType;
    }
    existing.status = 'updated';
    existing.updatedAt = now;
    saveDb();
    res.json({ response: existing });
  });

  // Server-authorized buyer contact reveal — ONLY for the selected seller!
  app.post('/api/seller/requests/:id/buyer-contact', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.authUser!;
    const requestRow = db.buyerRequests.find((r) => r.id === req.params.id);
    if (!requestRow) {
      res.status(404).json({ error: 'REQUEST_NOT_FOUND' });
      return;
    }
    const selectedResponse = db.sellerResponses.find(
      (r) => r.id === requestRow.selectedResponseId && r.sellerId === user.id
    );
    if (!selectedResponse) {
      res.status(403).json({
        error: 'CONTACT_PROTECTED',
        messageHa: 'Ba a yarda ka ga lambar mai saye ba har sai ya zaɓi amsarka.',
        messageEn: 'Buyer contact details are protected until the buyer selects your offer.',
      });
      return;
    }
    const privateContact = db.buyerPrivateContacts.find((c) => c.requestId === requestRow.id);
    if (!privateContact || !privateContact.allowSelectedSellerContact) {
      res.status(403).json({
        error: 'BUYER_PRIVACY_ENABLED',
        messageHa: 'Mai saye ya zaɓi shi da kansa ya tuntuɓe ka.',
        messageEn: 'The buyer chose to contact you first.',
      });
      return;
    }

    db.contactAccessLogs.push({
      id: crypto.randomUUID(),
      requestId: requestRow.id,
      actorType: 'seller',
      actorId: user.id,
      targetType: 'buyer_contact',
      createdAt: new Date().toISOString(),
    });
    saveDb();

    res.json({
      buyerName: privateContact.buyerName || 'Mai Saye',
      phone: privateContact.buyerPhone,
      whatsappUrl: buildWhatsappUrl(
        privateContact.whatsappPhone || privateContact.buyerPhone,
        `Assalamu Alaikum, na gode da zaɓar shagona akan KANTINKWARI (${requestRow.requestCode}).`
      ),
    });
  });

  // ---------------- NOTIFICATIONS & PREFERENCES ----------------
  app.get('/api/notifications', (req, res) => {
    const db = getDb();
    const user = extractBearerUser(req, db);
    const items = [];

    if (user) {
      items.push(
        ...db.notifications.filter((n) => n.recipientScope === 'user' && n.recipientId === user.id)
      );
      if (user.roles.includes('admin')) {
        items.push(...db.notifications.filter((n) => n.recipientScope === 'admin'));
      }
    }

    // Optional guest tokens passed via query header for current session requests
    const guestPairsHeader = req.headers['x-guest-requests'];
    if (typeof guestPairsHeader === 'string' && guestPairsHeader.trim()) {
      try {
        const pairs = JSON.parse(guestPairsHeader) as Array<{ code: string; token: string }>;
        if (Array.isArray(pairs)) {
          for (const pair of pairs.slice(0, 20)) {
            const matched = getGuestAuthorizedRequest(db, pair.code, pair.token, user);
            if (matched) {
              items.push(
                ...db.notifications.filter(
                  (n) => n.recipientScope === 'guest_request' && n.recipientId === matched.id
                )
              );
            }
          }
        }
      } catch {
        // Ignore malformed header
      }
    }

    const dedup = new Map<string, (typeof db.notifications)[number]>();
    for (const item of items) dedup.set(item.id, item);
    const sorted = Array.from(dedup.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 60);

    const pref = user
      ? db.notificationPreferences.find((p) => p.ownerId === user.id)
      : undefined;

    res.json({
      notifications: sorted,
      preferences: pref ?? { inAppEnabled: true, whatsappEnabled: true },
    });
  });

  app.patch('/api/notifications/:id/read', (req, res) => {
    const db = getDb();
    const user = extractBearerUser(req, db);
    const notif = db.notifications.find((n) => n.id === req.params.id);
    if (!notif) {
      res.status(404).json({ error: 'NOT_FOUND' });
      return;
    }
    if (notif.recipientScope === 'user' && (!user || user.id !== notif.recipientId)) {
      res.status(403).json({ error: 'FORBIDDEN' });
      return;
    }
    if (notif.recipientScope === 'admin' && (!user || !user.roles.includes('admin'))) {
      res.status(403).json({ error: 'FORBIDDEN' });
      return;
    }
    notif.isRead = true;
    saveDb();
    res.json({ ok: true });
  });

  app.patch('/api/notifications/preferences', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const inAppEnabled = req.body?.inAppEnabled !== false;
    const whatsappEnabled = req.body?.whatsappEnabled !== false;
    const now = new Date().toISOString();
    const existing = db.notificationPreferences.find((p) => p.ownerId === userId);
    if (existing) {
      existing.inAppEnabled = inAppEnabled;
      existing.whatsappEnabled = whatsappEnabled;
      existing.updatedAt = now;
    } else {
      db.notificationPreferences.push({
        ownerId: userId,
        inAppEnabled,
        whatsappEnabled,
        updatedAt: now,
      });
    }
    saveDb();
    res.json({ inAppEnabled, whatsappEnabled });
  });

  // ---------------- REPORTS ----------------
  app.post('/api/reports', (req, res) => {
    if (!checkRateLimit(req, 'create_report', 15, 10 * 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED' });
      return;
    }
    const db = getDb();
    const user = extractBearerUser(req, db);
    const targetType = req.body?.targetType;
    const targetId = sanitizeText(req.body?.targetId, 80);
    const reason = sanitizeText(req.body?.reason, 320);
    if (!['shop', 'request', 'response'].includes(targetType) || !targetId || reason.length < 4) {
      res.status(400).json({ error: 'INVALID_REPORT', messageHa: 'Rubuta dalilin rahotonka.', messageEn: 'Provide a reason for your report.' });
      return;
    }
    const now = new Date().toISOString();
    const report = {
      id: crypto.randomUUID(),
      targetType: targetType as 'shop' | 'request' | 'response',
      targetId,
      reason,
      reporterName: user?.fullName || sanitizeText(req.body?.reporterName, 80) || 'Mai Amfani',
      reporterUserId: user?.id,
      status: 'open' as const,
      createdAt: now,
      updatedAt: now,
    };
    db.reports.unshift(report);
    createNotification(db, {
      recipientScope: 'admin',
      recipientId: 'admins',
      category: 'admin',
      titleHa: 'An aika sabon rahoto',
      bodyHa: `Rahoto akan ${targetType}: ${reason.slice(0, 80)}`,
      titleEn: 'New platform report submitted',
      bodyEn: `Report on ${targetType}: ${reason.slice(0, 80)}`,
    });
    saveDb();
    res.status(201).json({ report });
  });

  // ---------------- ADMINISTRATOR SYSTEM ----------------
  app.get('/api/admin/overview', requireAdmin(), (_req, res) => {
    const db = getDb();
    res.json({ analytics: computeAnalytics(db) });
  });

  app.get('/api/admin/claims', requireAdmin(['verifier']), (_req, res) => {
    const db = getDb();
    const claims = db.shopClaims.map((c) => {
      const shop = db.shops.find((s) => s.id === c.shopId);
      const isContributorClaimant = db.shopContributions.some(
        (sc) => sc.shopId === c.shopId && sc.contributorUserId === c.claimantUserId
      );
      let privateEvidenceSignedUrl: string | undefined;
      if (c.privateEvidenceFileId) {
        const exp = Date.now() + 10 * 60_000;
        const sig = signPrivateFileToken(c.privateEvidenceFileId, exp);
        privateEvidenceSignedUrl = `/api/files/private/${c.privateEvidenceFileId}?exp=${exp}&sig=${sig}`;
      }
      return {
        ...c,
        shopName: shop?.name ?? '',
        shopCode: shop?.shopCode ?? '',
        shopSection: db.marketSections.find((s) => s.id === shop?.sectionId)?.nameHa ?? '',
        isContributorClaimant,
        privateEvidenceSignedUrl,
      };
    });
    res.json({ claims });
  });

  app.post('/api/admin/claims/:id/review', requireAdmin(['verifier']), (req: AuthedRequest, res) => {
    const db = getDb();
    const admin = req.authUser!;
    const claim = db.shopClaims.find((c) => c.id === req.params.id);
    if (!claim) {
      res.status(404).json({ error: 'CLAIM_NOT_FOUND' });
      return;
    }
    const decision = sanitizeText(req.body?.decision, 20);
    if (!['approved', 'rejected', 'needs_info'].includes(decision)) {
      res.status(400).json({ error: 'INVALID_DECISION' });
      return;
    }
    // Prevent self-approval by contributor/claimant
    if (claim.claimantUserId === admin.id && !admin.adminPrivileges.includes('super_admin')) {
      res.status(403).json({ error: 'CANNOT_SELF_APPROVE' });
      return;
    }
    const shop = db.shops.find((s) => s.id === claim.shopId);
    if (!shop) {
      res.status(404).json({ error: 'SHOP_NOT_FOUND' });
      return;
    }
    const now = new Date().toISOString();
    const reviewNote = sanitizeText(req.body?.reviewNote, 300);
    const prevVerification = shop.verificationStatus;

    claim.status = decision as 'approved' | 'rejected' | 'needs_info';
    claim.reviewNote = reviewNote || undefined;
    claim.reviewedByUserId = admin.id;
    claim.reviewedAt = now;
    claim.updatedAt = now;

    if (decision === 'approved') {
      shop.ownershipStatus = 'claimed';
      shop.verificationStatus = 'verified';
      shop.publicPhone = claim.claimantPhone;
      shop.whatsappPhone = claim.claimantPhone;
      shop.updatedAt = now;

      // Deactivate previous ownership links
      for (const own of db.shopOwners) {
        if (own.shopId === shop.id) own.active = false;
      }
      db.shopOwners.push({
        id: crypto.randomUUID(),
        shopId: shop.id,
        userId: claim.claimantUserId,
        approvedByUserId: admin.id,
        approvedAt: now,
        active: true,
      });

      // Grant seller role to verified owner
      const claimantUser = db.users.find((u) => u.id === claim.claimantUserId);
      if (claimantUser && !claimantUser.roles.includes('seller')) {
        claimantUser.roles.push('seller');
      }

      createNotification(db, {
        recipientScope: 'user',
        recipientId: claim.claimantUserId,
        category: 'claim',
        titleHa: `An amince da mallakar ${shop.name}!`,
        bodyHa: 'Yanzu an tabbatar da shagonka. Za ka iya karɓa da amsa bukatun masu saye.',
        titleEn: `Ownership approved for ${shop.name}!`,
        bodyEn: 'Your shop is now verified. You can receive and respond to buyer requests.',
        recipientPhone: claim.claimantPhone,
        relatedShopId: shop.id,
        relatedClaimId: claim.id,
      });
    } else {
      shop.verificationStatus = decision === 'rejected' ? 'rejected' : 'pending_verification';
      shop.updatedAt = now;
      createNotification(db, {
        recipientScope: 'user',
        recipientId: claim.claimantUserId,
        category: 'claim',
        titleHa:
          decision === 'rejected'
            ? `Ba a amince da mallakar ${shop.name} ba`
            : `Ana buƙatar karin bayani game da ${shop.name}`,
        bodyHa: reviewNote || 'Duba bayanan neman mallakarka ka sake gwadawa.',
        titleEn:
          decision === 'rejected'
            ? `Ownership claim rejected for ${shop.name}`
            : `More info needed for ${shop.name}`,
        bodyEn: reviewNote || 'Please review your claim details.',
        recipientPhone: claim.claimantPhone,
        relatedShopId: shop.id,
        relatedClaimId: claim.id,
      });
    }

    db.shopVerificationLogs.unshift({
      id: crypto.randomUUID(),
      shopId: shop.id,
      previousStatus: prevVerification,
      newStatus: shop.verificationStatus,
      actorUserId: admin.id,
      reason: `Claim ${decision}: ${reviewNote || 'Admin review'}`,
      createdAt: now,
    });

    addAuditLog(db, {
      actorUserId: admin.id,
      actorRole: admin.adminPrivileges.join(','),
      action: `CLAIM_${decision.toUpperCase()}`,
      entityType: 'shop_claim',
      entityId: claim.id,
      summary: `${decision} claim for ${shop.name} (${claim.claimantName})`,
    });

    saveDb();
    res.json({ claim, shop: serializePublicShop(shop, db) });
  });

  app.get('/api/admin/shops', requireAdmin(), (_req, res) => {
    const db = getDb();
    res.json({
      shops: db.shops.map((s) => ({
        ...serializePublicShop(s, db),
        isActive: s.isActive,
        mergedIntoShopId: s.mergedIntoShopId,
        contributorCount: db.shopContributions.filter((c) => c.shopId === s.id).length,
      })),
    });
  });

  app.post('/api/admin/shops/:id/status', requireAdmin(['verifier', 'moderator']), (req: AuthedRequest, res) => {
    const db = getDb();
    const admin = req.authUser!;
    const shop = db.shops.find((s) => s.id === req.params.id);
    if (!shop) {
      res.status(404).json({ error: 'SHOP_NOT_FOUND' });
      return;
    }
    const nextStatus = sanitizeText(req.body?.verificationStatus, 30);
    if (!['verified', 'rejected', 'suspended', 'listed', 'pending_verification'].includes(nextStatus)) {
      res.status(400).json({ error: 'INVALID_STATUS' });
      return;
    }
    const prev = shop.verificationStatus;
    shop.verificationStatus = nextStatus as Shop['verificationStatus'];
    shop.updatedAt = new Date().toISOString();
    db.shopVerificationLogs.unshift({
      id: crypto.randomUUID(),
      shopId: shop.id,
      previousStatus: prev,
      newStatus: shop.verificationStatus,
      actorUserId: admin.id,
      reason: sanitizeText(req.body?.reason, 200) || `Status changed to ${nextStatus}`,
      createdAt: shop.updatedAt,
    });
    addAuditLog(db, {
      actorUserId: admin.id,
      actorRole: admin.adminPrivileges.join(','),
      action: 'SHOP_STATUS_CHANGED',
      entityType: 'shop',
      entityId: shop.id,
      summary: `${shop.name}: ${prev} -> ${nextStatus}`,
    });
    saveDb();
    res.json({ shop: serializePublicShop(shop, db) });
  });

  app.post('/api/admin/shops/merge', requireAdmin(['super_admin', 'moderator']), (req: AuthedRequest, res) => {
    const db = getDb();
    const admin = req.authUser!;
    const sourceId = sanitizeText(req.body?.sourceShopId, 80);
    const targetId = sanitizeText(req.body?.targetShopId, 80);
    if (!sourceId || !targetId || sourceId === targetId) {
      res.status(400).json({ error: 'INVALID_MERGE' });
      return;
    }
    const source = db.shops.find((s) => s.id === sourceId);
    const target = db.shops.find((s) => s.id === targetId && s.isActive && !s.mergedIntoShopId);
    if (!source || !target) {
      res.status(404).json({ error: 'SHOP_NOT_FOUND' });
      return;
    }
    source.mergedIntoShopId = target.id;
    source.isActive = false;
    source.updatedAt = new Date().toISOString();
    for (const c of source.categoryIds) {
      if (!target.categoryIds.includes(c)) target.categoryIds.push(c);
    }
    addAuditLog(db, {
      actorUserId: admin.id,
      actorRole: admin.adminPrivileges.join(','),
      action: 'SHOPS_MERGED',
      entityType: 'shop',
      entityId: target.id,
      summary: `Merged duplicate shop ${source.name} (${source.shopCode}) into ${target.name} (${target.shopCode})`,
    });
    saveDb();
    res.json({ ok: true });
  });

  app.get('/api/admin/requests', requireAdmin(), (_req, res) => {
    const db = getDb();
    const requests = db.buyerRequests.map((r) => ({
      ...serializePublicRequest(r, db),
      matches: db.requestMatches
        .filter((m) => m.requestId === r.id)
        .map((m) => ({
          id: m.id,
          shopName: db.shops.find((s) => s.id === m.shopId)?.name ?? '',
          classification: m.classification,
          score: m.score,
        })),
    }));
    res.json({ requests });
  });

  app.post('/api/admin/categories', requireAdmin(['super_admin']), (req: AuthedRequest, res) => {
    const db = getDb();
    const nameHa = sanitizeText(req.body?.nameHa, 60);
    const nameEn = sanitizeText(req.body?.nameEn, 60) || nameHa;
    if (!nameHa) {
      res.status(400).json({ error: 'INVALID_NAME' });
      return;
    }
    const slug = nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || crypto.randomUUID().slice(0, 8);
    const category = {
      id: `cat-${slug}-${crypto.randomInt(10, 99)}`,
      slug,
      nameHa,
      nameEn,
      descriptionHa: sanitizeText(req.body?.descriptionHa, 160) || nameHa,
      descriptionEn: sanitizeText(req.body?.descriptionEn, 160) || nameEn,
      patternKey: (['ankara', 'damask', 'lapa', 'satin', 'shadda', 'voile'].includes(req.body?.patternKey)
        ? req.body.patternKey
        : 'ankara') as 'ankara' | 'damask' | 'lapa' | 'satin' | 'shadda' | 'voile',
      accentColor: '#0E532F',
      active: true,
      sortOrder: db.textileCategories.length + 1,
    };
    db.textileCategories.push(category);
    addAuditLog(db, {
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.adminPrivileges.join(','),
      action: 'CATEGORY_ADDED',
      entityType: 'textile_category',
      entityId: category.id,
      summary: `Added category ${nameHa}`,
    });
    saveDb();
    res.status(201).json({ category });
  });

  app.get('/api/admin/reports', requireAdmin(['moderator']), (_req, res) => {
    const db = getDb();
    res.json({ reports: db.reports });
  });

  app.post('/api/admin/reports/:id/resolve', requireAdmin(['moderator']), (req: AuthedRequest, res) => {
    const db = getDb();
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'NOT_FOUND' });
      return;
    }
    report.status = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved';
    report.resolutionNote = sanitizeText(req.body?.resolutionNote, 240);
    report.resolvedByUserId = req.authUser!.id;
    report.updatedAt = new Date().toISOString();
    saveDb();
    res.json({ report });
  });

  app.get('/api/admin/delivery-logs', requireAdmin(), (_req, res) => {
    const db = getDb();
    const logs = db.notificationDeliveryLogs.slice(0, 80).map((l) => {
      const notif = db.notifications.find((n) => n.id === l.notificationId);
      return { ...l, titleHa: notif?.titleHa ?? '' };
    });
    res.json({ logs });
  });

  app.post('/api/admin/delivery-logs/:id/retry', requireAdmin(), (req, res) => {
    const db = getDb();
    const log = db.notificationDeliveryLogs.find((l) => l.id === req.params.id);
    if (!log) {
      res.status(404).json({ error: 'NOT_FOUND' });
      return;
    }
    log.attempts += 1;
    const hasWA = Boolean(process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
    log.status = hasWA ? 'queued_whatsapp' : 'pending';
    log.lastError = hasWA ? undefined : 'WhatsApp API key not configured; retained for delivery.';
    log.updatedAt = new Date().toISOString();
    saveDb();
    res.json({ log });
  });

  app.get('/api/admin/audit-logs', requireAdmin(), (_req, res) => {
    const db = getDb();
    res.json({ logs: db.auditLogs.slice(0, 120) });
  });
}
