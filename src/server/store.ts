import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  KantinkwariDatabase,
  SafeUser,
  UserProfile,
} from './types.ts';
import { hashToken } from './security.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.resolve(DATA_DIR, 'kantinkwari-db.json');

let memoryDb: KantinkwariDatabase | null = null;

function buildSeedDatabase(): KantinkwariDatabase {
  const now = Date.now();
  const isoAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const isoAhead = (hours: number) => new Date(now + hours * 3600_000).toISOString();

  // Market hierarchy: Nigeria -> Kano State -> Kano -> Kwari Market -> Sections
  const countryId = 'country-ng';
  const stateId = 'state-kano';
  const cityId = 'city-kano';
  const marketId = 'market-kwari';

  const marketSections = [
    {
      id: 'sec-yan-kifi',
      marketId,
      name: 'Layin Yan Kifi',
      nameHa: 'Layin Yan Kifi',
      streetHint: 'Kusa da tsohuwar kofa',
      active: true,
    },
    {
      id: 'sec-gadar-kowa',
      marketId,
      name: 'Layin Gadar Kowa',
      nameHa: 'Layin Gadar Kowa',
      streetHint: 'Bakin titin Ibrahim Taiwo',
      active: true,
    },
    {
      id: 'sec-main-hall',
      marketId,
      name: 'Kantin Kwari Main',
      nameHa: 'Babban Layin Kwari',
      streetHint: 'Tsakiyar kasuwa',
      active: true,
    },
    {
      id: 'sec-yan-atamfa',
      marketId,
      name: 'Layin Yan Atamfa',
      nameHa: 'Layin Yan Atamfa',
      streetHint: 'Bangaren atamfa da ankara',
      active: true,
    },
    {
      id: 'sec-shadda',
      marketId,
      name: 'Layin Yan Shadda',
      nameHa: 'Layin Yan Shadda',
      streetHint: 'Kusa da Masallacin Kwari',
      active: true,
    },
    {
      id: 'sec-lapa',
      marketId,
      name: 'Sabon Layi (Lapa)',
      nameHa: 'Sabon Layi (Lapa)',
      streetHint: 'Bangaren yaduddukan mata',
      active: true,
    },
  ];

  const textileCategories = [
    {
      id: 'cat-ankara',
      slug: 'ankara',
      nameHa: 'Ankara / Atamfa',
      nameEn: 'Ankara / Wax Print',
      descriptionHa: 'Zanen atamfa da ankara na biki da yau da kullum',
      descriptionEn: 'Vibrant wax prints for ceremonies and everyday wear',
      patternKey: 'ankara' as const,
      accentColor: '#1B5E3A',
      active: true,
      sortOrder: 1,
    },
    {
      id: 'cat-damask',
      slug: 'damask',
      nameHa: 'Damask',
      nameEn: 'Damask / Jacquard',
      descriptionHa: 'Damask mai kyau na aure da taro',
      descriptionEn: 'Rich woven damask for weddings and occasions',
      patternKey: 'damask' as const,
      accentColor: '#1E3A8A',
      active: true,
      sortOrder: 2,
    },
    {
      id: 'cat-lapa',
      slug: 'lapa',
      nameHa: 'Lapa / Les',
      nameEn: 'Lace / Wrapper',
      descriptionHa: 'Les da zani na mata masu kyau',
      descriptionEn: 'Embroidered lace and quality women wrappers',
      patternKey: 'lapa' as const,
      accentColor: '#991B1B',
      active: true,
      sortOrder: 3,
    },
    {
      id: 'cat-satin',
      slug: 'satin',
      nameHa: 'Satin / Siliki',
      nameEn: 'Satin / Silk',
      descriptionHa: 'Yadi mai santsi da sheƙi na alfarma',
      descriptionEn: 'Smooth glossy satin and silk fabrics',
      patternKey: 'satin' as const,
      accentColor: '#7E22CE',
      active: true,
      sortOrder: 4,
    },
    {
      id: 'cat-shadda',
      slug: 'shadda',
      nameHa: 'Shadda / Getzner',
      nameEn: 'Shadda / Brocade',
      descriptionHa: 'Shaddar maza da mata mai inganci',
      descriptionEn: 'Polished cotton brocade and Getzner shadda',
      patternKey: 'shadda' as const,
      accentColor: '#B45309',
      active: true,
      sortOrder: 5,
    },
    {
      id: 'cat-voile',
      slug: 'voile',
      nameHa: 'Boil / Cotton',
      nameEn: 'Voile / Cotton',
      descriptionHa: 'Yadi mara nauyi mai sanyi a jiki',
      descriptionEn: 'Lightweight breathable voile and cotton',
      patternKey: 'voile' as const,
      accentColor: '#0F766E',
      active: true,
      sortOrder: 6,
    },
  ];

  const textileSubcategories = [
    { id: 'sub-ankara-super', categoryId: 'cat-ankara', nameHa: 'Super Wax', nameEn: 'Super Wax', material: 'Cotton', active: true },
    { id: 'sub-ankara-hitarget', categoryId: 'cat-ankara', nameHa: 'Hi-Target', nameEn: 'Hi-Target', material: 'Cotton', active: true },
    { id: 'sub-ankara-holland', categoryId: 'cat-ankara', nameHa: 'Hollandis', nameEn: 'Hollandais', material: 'Cotton', active: true },
    { id: 'sub-damask-swiss', categoryId: 'cat-damask', nameHa: 'Swiss Damask', nameEn: 'Swiss Damask', material: 'Jacquard', active: true },
    { id: 'sub-damask-dry', categoryId: 'cat-damask', nameHa: 'Dry Lace', nameEn: 'Dry Lace', material: 'Cotton', active: true },
    { id: 'sub-lapa-atiku', categoryId: 'cat-lapa', nameHa: 'Lapa mai zane', nameEn: 'Patterned Wrapper', material: 'Cotton blend', active: true },
    { id: 'sub-satin-bridal', categoryId: 'cat-satin', nameHa: 'Bridal Satin', nameEn: 'Bridal Satin', material: 'Silk blend', active: true },
    { id: 'sub-shadda-getzner', categoryId: 'cat-shadda', nameHa: 'Getzner Magnum', nameEn: 'Getzner Magnum', material: 'Cotton brocade', active: true },
    { id: 'sub-shadda-wagambari', categoryId: 'cat-shadda', nameHa: 'Shadda mai laushi', nameEn: 'Soft Brocade', material: 'Cotton', active: true },
    { id: 'sub-voile-swiss', categoryId: 'cat-voile', nameHa: 'Swiss Voile', nameEn: 'Swiss Voile', material: 'Cotton', active: true },
  ];

  // Realistic Kwari Market shops across verified, claimed_unverified, and unclaimed states.
  // NOTE: No hardcoded login passwords are seeded so no unreachable credentials exist.
  const shops = [
    {
      id: 'shop-hausa-fabrics',
      shopCode: 'SHP-1001',
      name: 'Hausa Fabrics Kwari',
      marketId,
      sectionId: 'sec-yan-atamfa',
      streetAddress: 'Lamba 14, Layin Yan Atamfa',
      landmark: 'Kusa da ginin banki',
      publicPhone: '08034561001',
      whatsappPhone: '08034561001',
      descriptionHa: 'Muna sayar da Ankara, Super Wax da Damask mai inganci da sari ko guda-guda.',
      descriptionEn: 'Wholesale and retail quality Ankara, Super Wax, and Damask fabrics.',
      categoryIds: ['cat-ankara', 'cat-damask'],
      subcategoryIds: ['sub-ankara-super', 'sub-ankara-holland', 'sub-damask-swiss'],
      patternKey: 'ankara' as const,
      ownershipStatus: 'claimed' as const,
      verificationStatus: 'verified' as const,
      available: true,
      isActive: true,
      viewCount: 128,
      createdAt: isoAgo(14400),
      updatedAt: isoAgo(120),
    },
    {
      id: 'shop-royal-textiles',
      shopCode: 'SHP-1002',
      name: 'Royal Textiles Kano',
      marketId,
      sectionId: 'sec-main-hall',
      streetAddress: 'Lamba 7B, Babban Layin Kwari',
      landmark: 'Fuskantar kofar yamma',
      publicPhone: '08023451002',
      whatsappPhone: '08023451002',
      descriptionHa: 'Kwararrun masu kawo Satin, Les da Damask na biki daga waje.',
      descriptionEn: 'Specialists in bridal Satin, Lace, and ceremonial Damask.',
      categoryIds: ['cat-ankara', 'cat-satin', 'cat-lapa'],
      subcategoryIds: ['sub-ankara-hitarget', 'sub-satin-bridal', 'sub-lapa-atiku'],
      patternKey: 'satin' as const,
      ownershipStatus: 'claimed' as const,
      verificationStatus: 'verified' as const,
      available: true,
      isActive: true,
      viewCount: 94,
      createdAt: isoAgo(13200),
      updatedAt: isoAgo(300),
    },
    {
      id: 'shop-alhaji-sani',
      shopCode: 'SHP-1003',
      name: 'Alhaji Sani Textiles',
      marketId,
      sectionId: 'sec-shadda',
      streetAddress: 'Lamba 22, Layin Yan Shadda',
      landmark: 'Kusa da Masallacin Kwari',
      publicPhone: '08091231003',
      whatsappPhone: '08091231003',
      descriptionHa: 'Shadda Getzner, Ankara da Boil mai sanyi a farashin sari.',
      descriptionEn: 'Getzner Shadda, Ankara, and cool cotton Voile at wholesale rates.',
      categoryIds: ['cat-ankara', 'cat-shadda', 'cat-voile'],
      subcategoryIds: ['sub-shadda-getzner', 'sub-ankara-super', 'sub-voile-swiss'],
      patternKey: 'shadda' as const,
      ownershipStatus: 'claimed' as const,
      verificationStatus: 'verified' as const,
      available: true,
      isActive: true,
      viewCount: 156,
      createdAt: isoAgo(12500),
      updatedAt: isoAgo(90),
    },
    {
      id: 'shop-dandalin-auduga',
      shopCode: 'SHP-1004',
      name: 'Dandalin Auduga',
      marketId,
      sectionId: 'sec-yan-kifi',
      streetAddress: 'Lamba 9, Layin Yan Kifi',
      landmark: 'Bayan shagunan atamfa',
      descriptionHa: 'Shagon atamfa da lapa a Layin Yan Kifi (ba a karɓi mallaka ba tukuna).',
      descriptionEn: 'Neighborhood Ankara and wrapper shop on Layin Yan Kifi (unclaimed listing).',
      categoryIds: ['cat-ankara', 'cat-lapa'],
      subcategoryIds: ['sub-ankara-hitarget', 'sub-lapa-atiku'],
      patternKey: 'lapa' as const,
      ownershipStatus: 'unclaimed' as const,
      verificationStatus: 'listed' as const,
      available: true,
      isActive: true,
      viewCount: 41,
      createdAt: isoAgo(9800),
      updatedAt: isoAgo(9800),
    },
    {
      id: 'shop-amina-collection',
      shopCode: 'SHP-1005',
      name: 'Amina Lace & Damask',
      marketId,
      sectionId: 'sec-lapa',
      streetAddress: 'Lamba 31, Sabon Layi',
      landmark: 'Kusa da gadar Lapa',
      descriptionHa: 'Les da Damask na amarya (ana jiran tabbatar da mallaka).',
      descriptionEn: 'Bridal Lace and Damask trader (pending owner verification).',
      categoryIds: ['cat-damask', 'cat-lapa', 'cat-satin'],
      subcategoryIds: ['sub-damask-dry', 'sub-damask-swiss'],
      patternKey: 'damask' as const,
      ownershipStatus: 'claimed' as const,
      verificationStatus: 'pending_verification' as const,
      available: true,
      isActive: true,
      viewCount: 33,
      createdAt: isoAgo(7200),
      updatedAt: isoAgo(600),
    },
    {
      id: 'shop-gidan-shadda',
      shopCode: 'SHP-1006',
      name: 'Gidan Shadda na Malam Musa',
      marketId,
      sectionId: 'sec-shadda',
      streetAddress: 'Lamba 45, Layin Yan Shadda',
      landmark: 'Kusa da kofar arewa',
      descriptionHa: 'Shadda da yaduddukan maza masu kyau (ba a mallaka ba tukuna).',
      descriptionEn: 'Traditional men brocade and cotton shop (unclaimed directory record).',
      categoryIds: ['cat-shadda', 'cat-voile'],
      subcategoryIds: ['sub-shadda-wagambari', 'sub-voile-swiss'],
      patternKey: 'shadda' as const,
      ownershipStatus: 'unclaimed' as const,
      verificationStatus: 'listed' as const,
      available: true,
      isActive: true,
      viewCount: 27,
      createdAt: isoAgo(6400),
      updatedAt: isoAgo(6400),
    },
    {
      id: 'shop-nasara-fabrics',
      shopCode: 'SHP-1007',
      name: 'Nasara Textiles & Atamfa',
      marketId,
      sectionId: 'sec-gadar-kowa',
      streetAddress: 'Lamba 18, Layin Gadar Kowa',
      landmark: 'Bakin titi',
      descriptionHa: 'Atamfa da ankara iri-iri (mai shago bai shigo ba tukuna).',
      descriptionEn: 'Mixed prints and cotton trader on Layin Gadar Kowa (unclaimed listing).',
      categoryIds: ['cat-ankara', 'cat-voile'],
      subcategoryIds: ['sub-ankara-super'],
      patternKey: 'voile' as const,
      ownershipStatus: 'unclaimed' as const,
      verificationStatus: 'listed' as const,
      available: true,
      isActive: true,
      viewCount: 19,
      createdAt: isoAgo(4800),
      updatedAt: isoAgo(4800),
    },
    {
      id: 'shop-khalifa-brocade',
      shopCode: 'SHP-1008',
      name: 'Khalifa Damask & Voile',
      marketId,
      sectionId: 'sec-main-hall',
      streetAddress: 'Lamba 11, Babban Layin Kwari',
      landmark: 'Kusa da ginin kwari',
      publicPhone: '08056781008',
      whatsappPhone: '08056781008',
      descriptionHa: 'Swiss Damask da Boil na sallah da biki.',
      descriptionEn: 'Swiss Damask and festive cotton Voile.',
      categoryIds: ['cat-damask', 'cat-voile', 'cat-shadda'],
      subcategoryIds: ['sub-damask-swiss', 'sub-voile-swiss'],
      patternKey: 'damask' as const,
      ownershipStatus: 'claimed' as const,
      verificationStatus: 'verified' as const,
      available: true,
      isActive: true,
      viewCount: 72,
      createdAt: isoAgo(8500),
      updatedAt: isoAgo(240),
    },
  ];

  // Track a contribution history record separate from ownership
  const shopContributions = [
    {
      id: 'contrib-1',
      shopId: 'shop-dandalin-auduga',
      contributorName: 'Yusuf Ibrahim (Mai Taimako)',
      contributorPhone: '08030009911',
      note: 'Na ga wannan shagon yana da sabbin atamfa a Layin Yan Kifi.',
      createdAt: isoAgo(9800),
    },
    {
      id: 'contrib-2',
      shopId: 'shop-gidan-shadda',
      contributorName: 'Balarabe Usman (Mai Taimako)',
      contributorPhone: '08020008822',
      note: 'Shagon shadda da ke kusa da kofar arewa.',
      createdAt: isoAgo(6400),
    },
    {
      id: 'contrib-3',
      shopId: 'shop-nasara-fabrics',
      contributorName: 'Zainab Bello (Mai Taimako)',
      note: 'Shago a bakin titin Gadar Kowa.',
      createdAt: isoAgo(4800),
    },
  ];

  // Sample buyer requests (public-safe) — guests can inspect public market demand without private phone exposure!
  const sampleGuestToken1Hash = hashToken('public-sample-request-1-token');
  const sampleGuestToken2Hash = hashToken('public-sample-request-2-token');

  const buyerRequests = [
    {
      id: 'req-demo-1',
      requestCode: 'KKW-2041A',
      categoryId: 'cat-ankara',
      subcategoryId: 'sub-ankara-super',
      fabricName: 'Ankara Super Wax',
      description: 'Ina neman irin wannan ankara mai shudi da zinariya don bikin aure, yards 20.',
      color: 'Shudi da Zinariya',
      pattern: 'Zanen furen gargajiya',
      material: 'Cotton',
      quantity: 20,
      unit: 'yards',
      marketId,
      sectionId: 'sec-yan-atamfa',
      additionalNote: 'Idan babu ainihin irin wannan, ina iya duba makamancinsa.',
      status: 'responses_received' as const,
      expiresAt: isoAhead(48),
      guestTokenHash: sampleGuestToken1Hash,
      createdAt: isoAgo(95),
      updatedAt: isoAgo(18),
    },
    {
      id: 'req-demo-2',
      requestCode: 'KKW-2042B',
      categoryId: 'cat-shadda',
      subcategoryId: 'sub-shadda-getzner',
      fabricName: 'Getzner Shadda',
      description: 'Ina bukatar farar shadda Getzner mai sheƙi, yadi 10 don sallah.',
      color: 'Fari',
      pattern: 'Mai tsari',
      material: 'Cotton brocade',
      quantity: 10,
      unit: 'yards',
      marketId,
      sectionId: 'sec-shadda',
      status: 'matching' as const,
      expiresAt: isoAhead(72),
      guestTokenHash: sampleGuestToken2Hash,
      createdAt: isoAgo(210),
      updatedAt: isoAgo(200),
    },
  ];

  // Separated private buyer contacts (NEVER exposed on public or unselected seller endpoints)
  const buyerPrivateContacts = [
    {
      requestId: 'req-demo-1',
      buyerName: 'Mai Saye (Bayanai a ɓoye)',
      allowSelectedSellerContact: true,
      createdAt: isoAgo(95),
    },
    {
      requestId: 'req-demo-2',
      buyerName: 'Mai Saye (Bayanai a ɓoye)',
      allowSelectedSellerContact: true,
      createdAt: isoAgo(210),
    },
  ];

  const requestMatches = [
    { id: 'm-1', requestId: 'req-demo-1', shopId: 'shop-hausa-fabrics', classification: 'verified_active' as const, score: 95, reasons: ['category', 'subcategory', 'market', 'section'], createdAt: isoAgo(94) },
    { id: 'm-2', requestId: 'req-demo-1', shopId: 'shop-royal-textiles', classification: 'verified_active' as const, score: 75, reasons: ['category', 'market'], createdAt: isoAgo(94) },
    { id: 'm-3', requestId: 'req-demo-1', shopId: 'shop-alhaji-sani', classification: 'verified_active' as const, score: 85, reasons: ['category', 'subcategory', 'market'], createdAt: isoAgo(94) },
    { id: 'm-4', requestId: 'req-demo-1', shopId: 'shop-dandalin-auduga', classification: 'unclaimed_coverage' as const, score: 65, reasons: ['category', 'market'], createdAt: isoAgo(94) },
    { id: 'm-5', requestId: 'req-demo-1', shopId: 'shop-nasara-fabrics', classification: 'unclaimed_coverage' as const, score: 70, reasons: ['category', 'subcategory', 'market'], createdAt: isoAgo(94) },
    { id: 'm-6', requestId: 'req-demo-2', shopId: 'shop-alhaji-sani', classification: 'verified_active' as const, score: 100, reasons: ['category', 'subcategory', 'market', 'section'], createdAt: isoAgo(209) },
    { id: 'm-7', requestId: 'req-demo-2', shopId: 'shop-khalifa-brocade', classification: 'verified_active' as const, score: 75, reasons: ['category', 'market'], createdAt: isoAgo(209) },
    { id: 'm-8', requestId: 'req-demo-2', shopId: 'shop-gidan-shadda', classification: 'unclaimed_coverage' as const, score: 80, reasons: ['category', 'market', 'section'], createdAt: isoAgo(209) },
  ];

  const sellerResponses = [
    {
      id: 'resp-demo-1',
      requestId: 'req-demo-1',
      shopId: 'shop-hausa-fabrics',
      sellerId: 'seed-owner-1',
      matchType: 'exact' as const,
      description: 'Muna da wannan ainihin Ankara Super Wax mai shudi da zinariya, sabo dal!',
      priceNgn: 3500,
      priceUnit: 'yard',
      availableQty: 30,
      qtyUnit: 'yards',
      additionalMessage: 'Za mu iya raba muku yards 20 a yau.',
      status: 'submitted' as const,
      createdAt: isoAgo(65),
      updatedAt: isoAgo(65),
    },
    {
      id: 'resp-demo-2',
      requestId: 'req-demo-1',
      shopId: 'shop-royal-textiles',
      sellerId: 'seed-owner-2',
      matchType: 'alternative' as const,
      description: 'Muna da irinsa mai haske a ruwan shudi da fari, ingantaccen auduga ne.',
      priceNgn: 3200,
      priceUnit: 'yard',
      availableQty: 50,
      qtyUnit: 'yards',
      additionalMessage: 'Zan iya turo karin hotuna a WhatsApp.',
      status: 'submitted' as const,
      createdAt: isoAgo(42),
      updatedAt: isoAgo(42),
    },
    {
      id: 'resp-demo-3',
      requestId: 'req-demo-1',
      shopId: 'shop-alhaji-sani',
      sellerId: 'seed-owner-3',
      matchType: 'exact' as const,
      description: 'Super Wax na gaskiya ne, yana nan a shagonmu yanzu.',
      priceNgn: 3000,
      priceUnit: 'yard',
      availableQty: 40,
      qtyUnit: 'yards',
      additionalMessage: 'Farashin sari ne idan zaka dauki duka yards 20.',
      status: 'submitted' as const,
      createdAt: isoAgo(18),
      updatedAt: isoAgo(18),
    },
  ];

  const notifications = [
    {
      id: 'notif-seed-1',
      recipientScope: 'admin' as const,
      recipientId: 'admins',
      category: 'request' as const,
      titleHa: 'Sabuwar bukata: Ankara Super Wax',
      bodyHa: 'An sami shaguna 5 masu dacewa (3 da aka tabbatar, 2 ba a mallaka ba).',
      titleEn: 'New request: Ankara Super Wax',
      bodyEn: 'Matched 5 shops (3 verified active, 2 unclaimed coverage).',
      relatedRequestId: 'req-demo-1',
      isRead: false,
      createdAt: isoAgo(94),
    },
    {
      id: 'notif-seed-2',
      recipientScope: 'admin' as const,
      recipientId: 'admins',
      category: 'claim' as const,
      titleHa: 'Shagon Amina Lace & Damask na jiran tabbatarwa',
      bodyHa: 'An gabatar da bayanai na mallaka da wurin GPS don dubawa.',
      titleEn: 'Amina Lace & Damask awaits verification',
      bodyEn: 'Ownership details and GPS evidence submitted for review.',
      relatedShopId: 'shop-amina-collection',
      isRead: false,
      createdAt: isoAgo(600),
    },
  ];

  const shopClaims = [
    {
      id: 'claim-seed-1',
      shopId: 'shop-amina-collection',
      claimantUserId: 'pending-owner-amina',
      claimantName: 'Amina Abdullahi',
      claimantPhone: '08065551234',
      phoneVerified: true,
      ownershipNote: 'Ni ce mai shagon Amina Lace & Damask a Sabon Layi Lamba 31.',
      gpsLat: 11.9964,
      gpsLng: 8.5167,
      gpsAccuracyMeters: 18,
      gpsCapturedAt: isoAgo(605),
      status: 'pending' as const,
      createdAt: isoAgo(605),
      updatedAt: isoAgo(605),
    },
  ];

  return {
    version: 1,
    adminSetupClaimed: false,
    countries: [{ id: countryId, name: 'Nigeria', code: 'NG' }],
    states: [{ id: stateId, countryId, name: 'Kano State' }],
    cities: [{ id: cityId, stateId, name: 'Kano' }],
    markets: [{ id: marketId, cityId, name: 'Kwari Market', nameHa: 'Kasuwar Kwari, Kano', active: true }],
    marketSections,
    textileCategories,
    textileSubcategories,
    users: [],
    sessions: [],
    shops,
    shopOwners: [
      { id: 'own-seed-1', shopId: 'shop-hausa-fabrics', userId: 'seed-owner-1', approvedByUserId: 'system', approvedAt: isoAgo(14000), active: true },
      { id: 'own-seed-2', shopId: 'shop-royal-textiles', userId: 'seed-owner-2', approvedByUserId: 'system', approvedAt: isoAgo(13000), active: true },
      { id: 'own-seed-3', shopId: 'shop-alhaji-sani', userId: 'seed-owner-3', approvedByUserId: 'system', approvedAt: isoAgo(12000), active: true },
      { id: 'own-seed-4', shopId: 'shop-khalifa-brocade', userId: 'seed-owner-4', approvedByUserId: 'system', approvedAt: isoAgo(8000), active: true },
    ],
    shopClaims,
    shopVerificationLogs: [
      {
        id: 'vlog-1',
        shopId: 'shop-hausa-fabrics',
        previousStatus: 'pending_verification',
        newStatus: 'verified',
        actorUserId: 'system',
        reason: 'Directory seed verified trader',
        createdAt: isoAgo(14000),
      },
    ],
    shopContributions,
    buyerRequests,
    buyerPrivateContacts,
    requestImages: [],
    requestMatches,
    sellerResponses,
    buyerSelections: [],
    contactAccessLogs: [],
    notifications,
    notificationPreferences: [],
    notificationDeliveryLogs: [
      {
        id: 'dlog-seed-1',
        notificationId: 'notif-seed-1',
        channel: 'in_app',
        status: 'delivered',
        attempts: 1,
        createdAt: isoAgo(94),
        updatedAt: isoAgo(94),
      },
      {
        id: 'dlog-seed-2',
        notificationId: 'notif-seed-1',
        channel: 'whatsapp',
        recipientPhone: '2348034561001',
        status: 'pending',
        attempts: 0,
        lastError: 'WhatsApp API key not configured; retained in database for delivery.',
        createdAt: isoAgo(94),
        updatedAt: isoAgo(94),
      },
    ],
    reports: [],
    auditLogs: [
      {
        id: 'audit-seed-1',
        actorUserId: 'system',
        actorRole: 'system',
        action: 'DIRECTORY_INITIALIZED',
        entityType: 'market',
        entityId: marketId,
        summary: 'Initialized Kwari Market, Kano taxonomy, sections, and starter shop directory.',
        createdAt: isoAgo(14400),
      },
    ],
    idempotencyRecords: [],
    uploadedFiles: [],
  };
}

export function getDb(): KantinkwariDatabase {
  if (memoryDb) return memoryDb;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as KantinkwariDatabase;
      if (parsed && Array.isArray(parsed.shops) && Array.isArray(parsed.textileCategories)) {
        memoryDb = parsed;
        return memoryDb;
      }
    } catch (error) {
      console.error('Failed to parse persisted KANTINKWARI database, re-seeding:', error);
    }
  }

  memoryDb = buildSeedDatabase();
  saveDb();
  return memoryDb;
}

export function saveDb(): void {
  if (!memoryDb) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  // Prune expired sessions & old idempotency keys gently
  const nowMs = Date.now();
  memoryDb.sessions = memoryDb.sessions.filter((s) => new Date(s.expiresAt).getTime() > nowMs);
  if (memoryDb.idempotencyRecords.length > 500) {
    memoryDb.idempotencyRecords = memoryDb.idempotencyRecords.slice(-500);
  }
  const tmpFile = `${DB_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(memoryDb, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function toSafeUser(user: UserProfile): SafeUser {
  return {
    id: user.id,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    roles: user.roles,
    adminPrivileges: user.adminPrivileges,
    preferredLanguage: user.preferredLanguage,
    createdAt: user.createdAt,
  };
}

export function addAuditLog(
  db: KantinkwariDatabase,
  entry: {
    actorUserId: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    metadata?: Record<string, unknown>;
  }
): void {
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorUserId: entry.actorUserId,
    actorRole: entry.actorRole,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    summary: entry.summary,
    metadata: entry.metadata,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 1000) {
    db.auditLogs = db.auditLogs.slice(0, 1000);
  }
}
