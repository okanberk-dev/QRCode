/**
 * Demo data for looking at the panels on this machine (README.md here). It
 * replaces everything that belongs to `@test.local` and `demo-…`, so it only
 * runs against a database on localhost.
 */
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { prisma } from '@/lib/prisma';
import { getActivePlans } from '@/lib/subscription-plans';

let s = 42;
const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const NOW = Date.now();
const DAY = 86_400_000;
const ago = (days: number, h = int(9, 22), m = int(0, 59)) => { const d = new Date(NOW - days * DAY); d.setUTCHours(h - 3, m, int(0, 59), 0); return d.getTime() > NOW ? new Date(NOW - int(5, 120) * 60_000) : d; };
const key = (days: number) => new Date(NOW + 3 * 3600_000 - days * DAY).toISOString().slice(0, 10);

const PLACE = 'ChIJN1t_tDeuEmsRUsoyG83frY4';

async function photo(hue: number, seed: number): Promise<string> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"><defs><radialGradient id="g" cx="50%" cy="45%" r="70%"><stop offset="0%" stop-color="hsl(${hue},45%,78%)"/><stop offset="100%" stop-color="hsl(${hue},38%,46%)"/></radialGradient></defs><rect width="480" height="480" fill="url(#g)"/><circle cx="240" cy="250" r="150" fill="#fff" opacity=".94"/><circle cx="240" cy="250" r="118" fill="hsl(${(hue + 20) % 360},48%,${32 + (seed % 4) * 8}%)"/><ellipse cx="205" cy="215" rx="42" ry="24" fill="#fff" opacity=".28"/></svg>`;
  const buf = await sharp(Buffer.from(svg)).webp({ quality: 70 }).toBuffer();
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? 'postgres://unset').hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') throw new Error(`Yalnız yerel veritabanı: ${host}`);
  await prisma.user.deleteMany({ where: { email: { endsWith: '@test.local' } } });
  await prisma.customerAccount.deleteMany({ where: { email: { endsWith: '@test.local' } } });
  await prisma.adminUser.deleteMany({ where: { email: { endsWith: '@test.local' } } });
  await prisma.restaurant.deleteMany({ where: { slug: { startsWith: 'demo-' } } });
  const passwordHash = await bcrypt.hash('Test1234!', 10);

  const owner = await prisma.user.create({ data: { email: 'owner@test.local', passwordHash, name: 'Elif Kaya', position: 'İşletme sahibi', plan: 'trial', trialEndsAt: new Date(NOW + 9 * DAY), emailVerified: true, phoneNumber: '+90 532 111 22 33', createdAt: new Date(NOW - 120 * DAY), lastPanelSeenAt: new Date() } });
  const fresh = await prisma.user.create({ data: { email: 'yeni@test.local', passwordHash, name: 'Mert Aydın', plan: 'trial', trialEndsAt: new Date(NOW + 14 * DAY), emailVerified: true } });
  const single = await prisma.user.create({ data: { email: 'tek@test.local', passwordHash, name: 'Seda Çelik', plan: 'trial', trialEndsAt: new Date(NOW + 13 * DAY), emailVerified: true } });

  const shops = [
    { slug: 'demo-moda', name: 'Kahve Durağı Moda', category: 'Kafe', city: 'İstanbul', address: 'Caferağa Mah. Moda Cad. No: 48, Kadıköy / İstanbul', phone: '+90 216 345 67 89', color: '#1F4D3A' },
    { slug: 'demo-karakoy', name: 'Kahve Durağı Karaköy', category: 'Kafe', city: 'İstanbul', address: 'Kemankeş Cad. No: 12, Beyoğlu / İstanbul', phone: '+90 212 245 11 22', color: '#1F4D3A' },
    { slug: 'demo-firin', name: 'Taş Fırın 1923', category: 'Restoran', city: 'İzmir', address: 'Alsancak, Kıbrıs Şehitleri Cad. No: 80, Konak / İzmir', phone: '+90 232 463 00 10', color: '#8A3B12' },
  ];
  const rs: { id: string; slug: string; name: string }[] = [];
  for (const [i, sh] of shops.entries()) {
    rs.push(await prisma.restaurant.create({
      data: {
        slug: sh.slug, name: sh.name, category: sh.category, city: sh.city, address: sh.address, phone: sh.phone, primaryColor: sh.color, userId: owner.id,
        description: 'Üçüncü nesil kahve, ev yapımı tatlı ve kahvaltı.', website: 'https://www.kahveduragi.com.tr', workingHours: 'Her gün 08:00 – 23:00', notificationEmail: 'owner@test.local',
        googlePlaceId: i < 2 ? PLACE : null, googleReviewUrl: i < 2 ? `https://search.google.com/local/writereview?placeid=${PLACE}` : null,
        yemekSepetiUrl: i === 0 ? 'https://www.yemeksepeti.com/restaurant/abcd/kahve-duragi-moda' : null,
        getirYemekUrl: i === 0 ? 'https://getir.com/yemek/restoran/kahve-duragi-moda/' : null,
        tripAdvisorUrl: i === 1 ? 'https://www.tripadvisor.com.tr/Restaurant_Review-g293974-d123-Reviews-Kahve_Duragi.html' : null,
        instagramUrl: 'https://www.instagram.com/kahveduragi', whatsappUrl: 'https://wa.me/905321112233',
        googleReviewManagementEnabled: i === 0, menuPublished: i === 0, menuUpdatedAt: new Date(), menuAccentColor: i === 0 ? '#1F4D3A' : null,
        initialGoogleRating: 4.2, currentGoogleRating: 4.5, createdAt: new Date(NOW - (110 - i * 20) * DAY),
        brandSettings: { create: { primaryColor: sh.color, accentColor: sh.color, slogan: 'Her fincan bir mola' } },
      }, select: { id: true, slug: true, name: true },
    }));
  }
  const one = await prisma.restaurant.create({ data: { slug: 'demo-cicek', name: 'Çiçek Kuaför', category: 'Güzellik Salonu', city: 'Ankara', userId: single.id, primaryColor: '#111110' }, select: { id: true } });
  await prisma.qrGeneration.create({ data: { restaurantId: one.id, qrUrl: 'http://localhost:3000/r/demo-cicek', type: 'feedback' } });

  // --- link checks
  for (const p of ['google', 'yemeksepeti', 'getir', 'instagram', 'whatsapp', 'website']) await prisma.platformLinkCheck.create({ data: { restaurantId: rs[0].id, provider: p, url: 'https://example.com', ok: p !== 'getir', statusCode: p === 'getir' ? 404 : 200, latencyMs: int(90, 400), source: 'cron', checkedAt: new Date(NOW - 5 * 3600_000) } });

  // --- QR points + scans + feedback
  const tables = ['1', '2', '3', '4', '5', '6', 'kasa', 'bahce', null];
  for (const r of rs) for (const t of tables) await prisma.qrGeneration.create({ data: { restaurantId: r.id, tableNumber: t, qrUrl: `http://localhost:3000/r/${r.slug}${t ? `?table=${t}` : ''}`, type: 'feedback', darkColor: '#111110', lightColor: '#FFFFFF', createdAt: ago(int(60, 100)) } });
  const good = ['Filtre kahve harikaydı, ekip çok ilgiliydi.', 'San Sebastian cheesecake efsane.', 'Moda\'da en sevdiğim mekan.', 'Sakin ve temiz, çalışmak için ideal.'];
  const bad = ['Kahve soğuk geldi, yenisini istediğimizde de uzun sürdü.', 'Masamız temizlenmemişti ve kimse ilgilenmedi.', 'Hesap yanlış geldi, düzeltmek için iki kez söylemek gerekti.', 'Tuvalet temiz değildi. Yiyecekler güzeldi ama servis çok yavaştı.', 'Rezervasyonumuz olmasına rağmen 25 dakika bekledik.', 'Müzik çok yüksekti, konuşamadık.', 'Garson nazikti ama sipariş eksik geldi.', 'Fiyatlar menüdekinden farklıydı.'];
  const names = ['Ayşe Demir', 'Burak Yıldız', 'Zeynep Arslan', 'Can Öztürk', 'Deniz Şahin', 'Ece Koç', 'Hakan Kılıç', 'İrem Aksoy', 'Kerem Polat', 'Leyla Güneş', 'Murat Tan', 'Nazlı Er', 'Onur Bulut', 'Pelin Sarı', 'Selin Uçar', 'Tolga Avcı'];
  for (const [ri, r] of rs.entries()) {
    const per = [7, 4, 3][ri];
    for (let d = 0; d < 110; d++) {
      const weekday = new Date(NOW - d * DAY).getUTCDay();
      const n = Math.max(0, int(0, per) + (weekday === 0 || weekday === 6 ? 2 : 0));
      const scans = n * 2 + int(0, 5);
      await prisma.qrScan.createMany({ data: Array.from({ length: scans }, () => ({ restaurantId: r.id, tableNumber: pick(tables), source: 'qr', sessionId: randomBytes(6).toString('hex'), createdAt: ago(d) })) });
      for (let k = 0; k < n; k++) {
        const roll = rnd();
        const rating = roll < 0.55 ? 5 : roll < 0.74 ? 4 : roll < 0.86 ? 3 : roll < 0.94 ? 2 : 1;
        const at = ago(d);
        if (rating === 5) {
          const platform = ri === 0 ? pick(['google', 'google', 'google', 'yemeksepeti', 'getir']) : 'google';
          await prisma.feedback.create({ data: { restaurantId: r.id, rating, redirected: true, platform, tableNumber: pick(tables), source: 'qr', createdAt: at, isRead: true } });
          await prisma.platformRedirectEvent.create({ data: { restaurantId: r.id, provider: platform, source: 'qr', createdAt: at } });
        } else {
          const name = pick(names);
          const withMail = rnd() < 0.55;
          const fb = await prisma.feedback.create({ data: { restaurantId: r.id, rating, redirected: false, comment: rating >= 4 ? pick(good) : pick(bad), name: rnd() < 0.8 ? name : null, email: withMail ? `${name.split(' ')[0].toLowerCase().replace(/[^a-z]/g, 'x')}${int(1, 9)}@ornek.com` : null, phone: rnd() < 0.3 ? `+90532${int(1000000, 9999999)}` : null, tableNumber: pick(tables), source: 'qr', createdAt: at, isRead: d > 2 || rnd() < 0.4 } });
          if (withMail && rating <= 3 && (d > 4 || rnd() < 0.3) && rnd() < 0.72) await prisma.feedbackReply.create({ data: { feedbackId: fb.id, authorUserId: owner.id, body: `Merhaba ${name.split(' ')[0]} Bey/Hanım, yaşadığınız durum için üzgünüz. Ekibimizle görüştük, bir sonraki ziyaretinizde sizi ağırlamak isteriz.`, channel: 'email', status: 'sent', source: rnd() < 0.5 ? 'ai_copilot' : 'manual', createdAt: new Date(at.getTime() + int(20, 2800) * 60_000) } });
          if (rnd() < 0.06) await prisma.feedbackFlag.create({ data: { feedbackId: fb.id, flaggedBy: owner.id } });
        }
      }
    }
  }

  // --- menu
  const cats: [string, [string, number, string?, string[]?, string[]?][]][] = [
    ['Sıcak Kahveler', [['Filtre Kahve', 11000, 'Günün çekirdeği, V60 ya da French press.', ['popular'], []], ['Flat White', 13500, 'Çift shot espresso, ipeksi süt.', [], ['milk']], ['Türk Kahvesi', 9000, 'Közde, lokum ile.', [], []], ['Latte', 13000, undefined, [], ['milk']]]],
    ['Soğuk İçecekler', [['Cold Brew', 14000, '18 saat demleme.', ['new'], []], ['Ev Yapımı Limonata', 12000, 'Nane ve taze limon.', [], []], ['Buzlu Matcha', 15500, undefined, ['vegan'], []]]],
    ['Kahvaltı', [['Serpme Kahvaltı (2 kişilik)', 68000, 'Peynir çeşitleri, zeytin, bal, kaymak, menemen.', ['popular'], ['milk', 'egg', 'gluten']], ['Avokadolu Tost', 24500, 'Ekşi mayalı ekmek, poşe yumurta.', [], ['egg', 'gluten']], ['Menemen', 19000, undefined, ['vegetarian'], ['egg']]]],
    ['Tatlılar', [['San Sebastian Cheesecake', 21000, 'Belçika çikolatası ile.', ['popular'], ['milk', 'egg']], ['Fıstıklı Magnolia', 18500, undefined, [], ['milk', 'nuts']], ['Brownie', 16000, 'Ilık, dondurma ile.', [], ['milk', 'egg', 'gluten']]]],
  ];
  const catIds: string[] = []; const itemIds: { id: string; c: string }[] = [];
  let n = 0;
  for (const [ci, [cname, items]] of cats.entries()) {
    const c = await prisma.menuCategory.create({ data: { restaurantId: rs[0].id, name: cname, sortOrder: ci } });
    catIds.push(c.id);
    for (const [ii, it] of items.entries()) {
      n++;
      const row = await prisma.menuItem.create({ data: { restaurantId: rs[0].id, categoryId: c.id, name: it[0], priceCents: it[1], description: it[2] ?? null, badges: it[3] ?? [], allergens: it[4] ?? [], sortOrder: ii, imageUrl: ci !== 0 || ii < 2 ? await photo((ci * 60 + ii * 25 + 20) % 360, n) : null, isOutOfStock: n === 7 } });
      itemIds.push({ id: row.id, c: c.id });
    }
  }
  const ev: any[] = [];
  for (let d = 0; d < 60; d++) for (let k = 0; k < int(6, 24); k++) {
    const sid = randomBytes(8).toString('hex'); const src = pick(['qr', 'qr', 'qr', 'direct', 'table', 'link']); const at = ago(d);
    ev.push({ restaurantId: rs[0].id, eventType: 'menu_view', sessionId: sid, sourceType: src, createdAt: at });
    for (let q = 0; q < int(1, 3); q++) ev.push({ restaurantId: rs[0].id, eventType: 'menu_category_click', categoryId: pick(catIds), sessionId: sid, sourceType: src, createdAt: at });
    for (let q = 0; q < int(2, 6); q++) { const it = itemIds[Math.min(itemIds.length - 1, Math.floor(rnd() * rnd() * itemIds.length))]; ev.push({ restaurantId: rs[0].id, eventType: 'menu_product_view', productId: it.id, categoryId: it.c, sessionId: sid, sourceType: src, createdAt: at }); if (rnd() < 0.3) ev.push({ restaurantId: rs[0].id, eventType: 'menu_product_click', productId: it.id, categoryId: it.c, sessionId: sid, sourceType: src, createdAt: at }); }
  }
  await prisma.menuAnalyticsEvent.createMany({ data: ev });

  // --- google reviews
  await prisma.googleIntegration.create({ data: { userId: owner.id, accessToken: 'x', refreshToken: 'y', expiresAt: new Date(NOW + DAY), accountId: 'accounts/1', clientId: process.env.GOOGLE_CLIENT_ID ?? 'local', locationsJson: { restaurantLocations: { [rs[0].id]: { name: 'accounts/1/locations/2', title: 'Kahve Durağı Moda', verified: true } } } } }).catch((e: Error) => console.log('gi', e.message.slice(0, 80)));
  for (let k = 0; k < 64; k++) {
    const rating = rnd() < 0.7 ? 5 : rnd() < 0.6 ? 4 : int(1, 3); const text = rnd() < 0.8 ? (rating >= 4 ? pick(good) : pick(bad)) : null; const at = ago(int(0, 300)); const replied = rnd() < 0.55;
    await prisma.googleReview.create({ data: { restaurantId: rs[0].id, reviewId: `r${k}`, reviewName: `accounts/1/locations/2/reviews/r${k}`, reviewerName: pick(names), rating, comment: text, originalText: text, hasText: !!text, language: 'tr', createTime: at, updateTime: at, hasReply: replied, replyComment: replied ? 'Teşekkür ederiz, tekrar bekleriz.' : null, replyUpdateTime: replied ? new Date(at.getTime() + int(1, 90) * 3600_000) : null, lastSeenAt: new Date(), notifiedAt: at } });
  }
  await prisma.googleReviewCache.create({ data: { restaurantId: rs[0].id, locationName: 'accounts/1/locations/2', averageRating: 4.5, totalReviewCount: 64, fetchedAt: new Date(), lastAttemptAt: new Date(), nextAttemptAt: new Date(NOW + 6 * 3600_000), fullFetchedAt: new Date(), reviews: [] } });

  // --- loyalty
  const accounts = await Promise.all([
    prisma.customerAccount.create({ data: { email: 'musteri@test.local', passwordHash, firstName: 'Zeynep', lastName: 'Arslan', phone: '+905321234567', birthMonth: 12, birthDay: 28, emailVerifiedAt: new Date(), locale: 'tr' } }),
    prisma.customerAccount.create({ data: { email: 'bos@test.local', passwordHash, firstName: 'Kaan', lastName: 'Tuna', emailVerifiedAt: null, locale: 'tr' } }),
  ]);
  const programs: [number, string, 'stamps' | 'points', string, [string, number, string?][], number][] = [
    [0, 'Kahve Kartı', 'stamps', '#1F4D3A', [['Ücretsiz filtre kahve', 6], ['Bir dilim cheesecake', 10, 'Günün tatlısı']], 7],
    [2, 'Fırın Puan', 'points', '#8A3B12', [['Ücretsiz pide', 500], ['Tatlı ikramı', 250]], 310],
  ];
  const cards: string[] = [];
  for (const [ri, name, kind, color, rewards, bal] of programs) {
    const p = await prisma.loyaltyProgram.create({ data: { restaurantId: rs[ri].id, slug: rs[ri].slug, name, kind, accentColor: color, isActive: true, visitCooldownMinutes: 60, birthdayReward: 'Doğum gününde bir dilim pasta', expiryDays: 180, pointsPerVisit: kind === 'points' ? 10 : 0, pointsPerSpend: kind === 'points' ? 1 : 0, spendStep: kind === 'points' ? 10 : 0, tiers: [{ name: 'Müdavim', minVisits: 10, perk: 'Yeni çekirdekleri ilk siz denersiniz' }, { name: 'Ev sahibi', minVisits: 25, perk: 'Yılda bir atölye daveti' }], terms: 'Kart kişiye özeldir. Kampanyalar birleştirilemez.', portal: { theme: 'brand', headline: 'Her fincan sizi bir sonrakine yaklaştırır', welcome: 'Kahve Durağı ailesine hoş geldiniz.', showMenu: true, showContact: true, showSocial: true, news: [{ title: 'Kasım çekirdeği: Etiyopya', body: 'Çiçeksi ve hafif. Barda deneyin.' }] }, rewards: { create: rewards.map(([title, cost, description], i) => ({ title, cost, description: description ?? null, sortOrder: i })) } }, include: { rewards: true } });
    for (let m = 0; m < 38; m++) {
      const nm = m === 0 ? 'Zeynep Arslan' : pick(names); const [fn, ln] = nm.split(' '); const visits = m === 0 ? 17 : int(1, 28);
      const token = randomBytes(24).toString('base64url'); if (m === 0) cards.push(`/l/${rs[ri].slug}/k/${token}`);
      const mem = await prisma.loyaltyMember.create({ data: { programId: p.id, cardToken: token, code: randomBytes(4).toString('hex').slice(0, 6).toUpperCase(), name: nm, firstName: fn, lastName: ln, phone: m % 3 === 0 ? null : `+90533${1000000 + m * 7919}`, email: rnd() < 0.5 ? `u${m}@ornek.com` : null, customerAccountId: m === 0 ? accounts[0].id : null, balance: m === 0 ? bal : kind === 'stamps' ? int(0, 9) : int(0, 600), visits, lifetimeEarned: visits * 2, rewardsRedeemed: Math.floor(visits / 8), lastVisitAt: ago(int(0, 70)), marketingConsent: rnd() < 0.4, joinedVia: pick(['qr', 'staff', 'nfc', 'account']), createdAt: ago(int(70, 100)) } });
      const evs = Math.min(visits, 8);
      for (let e = 0; e < evs; e++) await prisma.loyaltyEvent.create({ data: { programId: p.id, memberId: mem.id, type: e === 3 ? 'redeem' : 'earn', amount: e === 3 ? -rewards[0][1] : kind === 'stamps' ? 1 : int(10, 60), visit: e !== 3, rewardTitle: e === 3 ? rewards[0][0] : null, restaurantId: rs[ri].id, createdAt: ago(int(0, 60)) } });
    }
  }

  // --- surveys
  const sv = await prisma.survey.create({ data: { restaurantId: rs[0].id, slug: 'demo-memnuniyet', title: 'Bugün nasıldı?', description: 'Bir dakikanızı ayırır mısınız?', isPublished: true, publishedAt: ago(40), accentColor: '#1F4D3A', thankYouMessage: 'Teşekkürler!', questions: { create: [{ text: 'Genel olarak ne kadar memnun kaldınız?', type: 'rating', sortOrder: 0 }, { text: 'Bizi bir arkadaşınıza önerir misiniz?', type: 'nps', sortOrder: 1 }, { text: 'Bizi nereden duydunuz?', type: 'multiple_choice', sortOrder: 2, options: ['Google', 'Instagram', 'Arkadaş', 'Yoldan geçerken'] }, { text: 'Eklemek istedikleriniz', type: 'long_text', sortOrder: 3, required: false }] } }, include: { questions: true } });
  await prisma.survey.create({ data: { restaurantId: rs[0].id, slug: 'demo-taslak', title: 'Yeni menü anketi', isPublished: false, questions: { create: [{ text: 'Hangi tatlıyı görmek istersiniz?', type: 'short_text', sortOrder: 0 }] } } });
  for (let k = 0; k < 46; k++) { const at = ago(int(0, 38)); const [q0, q1, q2, q3] = sv.questions.sort((a, b) => a.sortOrder - b.sortOrder); await prisma.surveyResponse.create({ data: { surveyId: sv.id, sessionId: randomBytes(8).toString('hex'), completedAt: rnd() < 0.88 ? at : null, createdAt: at, hasKvkkConsent: true, answers: { create: [{ questionId: q0.id, numberValue: rnd() < 0.7 ? 5 : int(2, 4) }, { questionId: q1.id, numberValue: rnd() < 0.6 ? int(9, 10) : int(3, 8) }, { questionId: q2.id, optionValue: pick(['Google', 'Instagram', 'Arkadaş', 'Yoldan geçerken']) }, ...(rnd() < 0.4 ? [{ questionId: q3.id, textValue: pick(good) }] : [])] } } }); }

  // --- attendance
  const week = [[480, 1020], [480, 1020], [480, 1020], [480, 1020], [480, 1080], [540, 1080], null];
  const people: [string, string | null, string | null, [number, number] | null][] = [['Ahmet Yılmaz', 'Barista', '+905321110001', null], ['Ayşe Demir', 'Vardiya şefi', '+905321110002', null], ['Berk Aslan', 'Garson', null, [960, 1440 % 1440]], ['Ceren Usta', 'Garson', '+905321110004', null], ['Emre Şen', 'Mutfak', null, [600, 1140]], ['Fatma Nur Özdemir', 'Pastacı', '+905321110006', [360, 900]], ['Gökhan Çetin', 'Bulaşık', null, null], ['Hatice Yurt', 'Kasa', '+905321110008', null], ['İlker Doğan', 'Barista', null, [960, 60]]];
  for (const ri of [0, 1]) {
    await prisma.attendanceSettings.create({ data: { restaurantId: rs[ri].id, doorKey: randomBytes(16).toString('base64url'), screenKey: randomBytes(16).toString('base64url'), hours: week, latitude: 40.9861, longitude: 29.0256, placeAccuracy: 12, placeSetAt: ago(20), shiftTypes: [{ name: 'Sabah', start: 480, end: 960 }, { name: 'Akşam', start: 960, end: 60 }, { name: 'Ara', start: 660, end: 1200 }], holidays: [key(-9)], createdAt: ago(45) } });
    const list = ri === 0 ? people : people.slice(0, 4).map((p, i) => [`${p[0].split(' ')[0]} ${['Kurt', 'Bal', 'Ateş', 'Güler'][i]}`, p[1], null, p[3]] as typeof p);
    for (const [pi, [name, title, phone, hrs]] of list.entries()) {
      const own = hrs ? week.map((d) => (d ? [hrs[0], hrs[1]] : null)) : undefined;
      const st = await prisma.staffMember.create({ data: { restaurantId: rs[ri].id, name, title, phone, code: String(1000 + ri * 500 + pi * 137), hours: own, startedOn: key(44), createdAt: ago(44) } });
      const dev = await prisma.staffDevice.create({ data: { restaurantId: rs[ri].id, staffId: st.id, tokenHash: randomBytes(32).toString('hex') } });
      for (let d = 40; d >= 0; d--) {
        const day = key(d); const wd = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7; const plan = hrs ? (week[wd] ? hrs : null) : week[wd];
        if (!plan) continue;
        const r = rnd();
        if (r < 0.035) { await prisma.staffLeave.create({ data: { restaurantId: rs[ri].id, staffId: st.id, day, kind: rnd() < 0.5 ? 'sick' : 'leave' } }); continue; }
        if (r < 0.05) continue;
        const mid = new Date(`${day}T00:00:00+03:00`).getTime(); const late = rnd() < 0.16 ? int(6, 38) : int(-12, 4);
        const inAt = new Date(mid + (plan[0] + late) * 60_000); const endMin = plan[1] > plan[0] ? plan[1] : plan[1] + 1440;
        const outAt = new Date(mid + (endMin + int(-6, 25)) * 60_000);
        if (inAt.getTime() > NOW) continue;
        const forgot = rnd() < 0.015 && d > 0;
        await prisma.staffShift.create({ data: { restaurantId: rs[ri].id, staffId: st.id, day, inAt, outAt: outAt.getTime() > NOW || forgot ? null : outAt, inVia: pick(['qr', 'qr', 'nfc']), outVia: outAt.getTime() > NOW || forgot ? null : 'qr', inDeviceId: dev.id, outDeviceId: dev.id, inDistance: int(3, 60), outDistance: int(3, 60), flags: forgot ? ['no_out'] : [] } });
      }
      for (let d = 1; d < 12; d++) if (rnd() < 0.35) { const day = key(-d); const t = pick([[480, 960], [960, 60], [660, 1200], [null, null]]); await prisma.staffDayPlan.create({ data: { restaurantId: rs[ri].id, staffId: st.id, day, start: t[0], end: t[1] } }); }
    }
  }

  // --- team, templates, announcement, snapshots, notifications
  await prisma.teamMember.create({ data: { ownerId: owner.id, email: 'sef@test.local', name: 'Ayşe Demir', role: 'manager', status: 'active', lastSeenAt: ago(0), locations: [rs[0].id] } });
  await prisma.teamMember.create({ data: { ownerId: owner.id, email: 'garson@test.local', name: 'Ceren Usta', role: 'staff', status: 'invited', inviteToken: randomBytes(32).toString('hex'), inviteTokenExpiresAt: new Date(NOW + 5 * DAY), lastInvitedAt: new Date() } });
  await prisma.user.create({ data: { email: 'sef@test.local', passwordHash, name: 'Ayşe Demir', role: 'team_member', plan: 'team', emailVerified: true } });
  for (const [title, body] of [['Geç servis', 'Merhaba {ad}, beklettiğimiz için üzgünüz. Yoğun saatlere ek personel planladık.'], ['Soğuk kahve', 'Merhaba {ad}, kahvenizin sıcak gelmemesi bizi üzdü. Bir sonraki kahveniz bizden.']]) await prisma.replyTemplate.create({ data: { ownerUserId: owner.id, title, body } });
  await prisma.restaurantHealthSnapshot.create({ data: { restaurantId: rs[0].id, kind: 'baseline', capturedAt: ago(100), googleRating: 4.2, googleReviewCount: 31, googleMediaCount: 3, profileComplete: 60, feedbackTotal: 0, healthScore: 41 } });
  await prisma.adminUser.create({ data: { username: 'yerel', email: 'admin@test.local', passwordHash, role: 'superadmin' } }).catch((e: Error) => console.log('admin', e.message.slice(0, 200)));
  const plans = await getActivePlans('tr');
  console.log(JSON.stringify({ restaurants: rs, fresh: fresh.id, single: one.id, cards, plans: plans.map((p) => p.name), feedback: await prisma.feedback.count(), scans: await prisma.qrScan.count() }, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
