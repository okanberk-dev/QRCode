// Denetim Merkezi — tek dokunuşla eklenen hazır maddeler.
//
// Boş bir kontrol listesi ya da test açan kişi, işletmesinin türüne göre konu
// konu hazır maddeler görür ve dokunduğu madde listeye girer. Hepsi olağan
// maddelerdir: eklendikten sonra metni, cevabı, sırası değişir.
//
// Yazım kuralı: "Evet" her zaman uygun cevaptır (yes_no), sayı ve sınır yalnız
// yerleşik kurala dayanıyorsa yazılır, müşteriye yorum ya da puan yaptırmayı
// isteyen madde konmaz.

import type { AuditKind } from './kind';
import { makeDefaultQuestion, type AuditBuilderQuestion } from './question-normalize';
import type { AuditSector } from './types';

type Text = { tr: string; en: string };
type Lang = 'tr' | 'en';

export type SuggestedItem = {
  id: string;
  type: 'yes_no' | 'scale' | 'single' | 'file';
  text: Text;
  /** Yalnız `single`: seçenekler ve doğru olanın sırası. */
  options?: Array<Text>;
  correct?: number;
};

export type SuggestedGroup = { id: string; label: Text; items: SuggestedItem[] };

const yes = (tr: string, en: string): Omit<SuggestedItem, 'id'> => ({ type: 'yes_no', text: { tr, en } });
const score = (tr: string, en: string): Omit<SuggestedItem, 'id'> => ({ type: 'scale', text: { tr, en } });
const photo = (tr: string, en: string): Omit<SuggestedItem, 'id'> => ({ type: 'file', text: { tr, en } });
const pick = (
  tr: string,
  en: string,
  correct: number,
  ...options: Array<[string, string]>
): Omit<SuggestedItem, 'id'> => ({
  type: 'single',
  text: { tr, en },
  options: options.map(([a, b]) => ({ tr: a, en: b })),
  correct,
});

const group = (id: string, tr: string, en: string, ...items: Array<Omit<SuggestedItem, 'id'>>): SuggestedGroup => ({
  id,
  label: { tr, en },
  items: items.map((item, i) => ({ id: `${id}.${i + 1}`, ...item })),
});

// ─── Her işletmede işe yarayanlar ───────────────────────────────────────

const SAFETY = group(
  'safety',
  'Güvenlik',
  'Safety',
  yes('Acil çıkışların önü açık mı?', 'Are the emergency exits clear?'),
  yes('Yangın söndürücü yerinde ve son kullanma tarihi geçmemiş mi?', 'Is the fire extinguisher in place and in date?'),
  yes('İlk yardım çantası yerinde ve eksiksiz mi?', 'Is the first aid kit in place and complete?'),
  yes('Kaygan zemin levhası kullanıma hazır mı?', 'Is the wet floor sign ready to use?'),
  yes('Elektrik kabloları sağlam ve toplu mu?', 'Are electric cables undamaged and tidy?'),
);

const TEAM = group(
  'team',
  'Ekip',
  'Team',
  yes('Vardiyadaki herkes zamanında geldi mi?', 'Did everyone on the shift arrive on time?'),
  yes('Kıyafetler temiz ve kurala uygun mu?', 'Are uniforms clean and as agreed?'),
  yes('Bugünün işleri ekiple konuşuldu mu?', "Has today's work been talked through with the team?"),
  score('Ekibin müşteriye karşı tavrı', "The team's manner with customers"),
);

const CLOSING = group(
  'closing',
  'Kapanış',
  'Closing',
  yes('Kasa sayıldı ve fişlerle tuttu mu?', 'Was the till counted and does it match the receipts?'),
  yes('Çöpler dışarı çıkarıldı mı?', 'Has the rubbish been taken out?'),
  yes('Işıklar ve cihazlar kapatıldı mı?', 'Are lights and equipment switched off?'),
  yes('Kapılar kilitlendi, alarm kuruldu mu?', 'Are the doors locked and the alarm set?'),
  yes('Yarın için eksikler yazıldı mı?', "Is tomorrow's shopping list written down?"),
);

const FRONT = group(
  'front',
  'Açılış',
  'Opening',
  yes('Giriş ve kapının önü temiz mi?', 'Are the entrance and pavement clean?'),
  yes('Bütün ışıklar çalışıyor mu?', 'Are all lights working?'),
  yes('Kasada yeterli bozuk para var mı?', 'Is there enough change in the till?'),
  yes('Kart cihazı şarjlı ve bağlı mı?', 'Is the card reader charged and connected?'),
  score('İçerinin genel düzeni', 'How tidy the place is overall'),
);

const RESTROOM = group(
  'restroom',
  'Tuvalet',
  'Restrooms',
  yes('Sabun ve kâğıt havlu dolu mu?', 'Are soap and paper towels filled?'),
  yes('Zemin temiz ve kuru mu?', 'Is the floor clean and dry?'),
  yes('Çöp kutusu boşaltıldı mı?', 'Has the bin been emptied?'),
  score('Tuvaletin temizliği', 'How clean the restroom is'),
);

// ─── Sektöre göre konular ───────────────────────────────────────────────

const CHECKLIST: Record<AuditSector, SuggestedGroup[]> = {
  food: [
    group(
      'kitchen',
      'Mutfak',
      'Kitchen',
      yes('Buzdolapları 4 °C ve altında mı?', 'Are the fridges at 4 °C or below?'),
      yes('Dondurucular -18 °C ve altında mı?', 'Are the freezers at -18 °C or below?'),
      yes('Bütün ürünlerin üzerinde tarih etiketi var mı?', 'Does every product carry a date label?'),
      yes('Çiğ ve pişmiş ürünler ayrı yerde mi?', 'Are raw and cooked foods kept apart?'),
      yes('Tezgâh ve kesme tahtaları temizlendi mi?', 'Are worktops and cutting boards cleaned?'),
      photo('Buzdolabının içinin fotoğrafı', 'A photo of the inside of the fridge'),
    ),
    group(
      'dining',
      'Salon',
      'Dining area',
      yes('Masalar ve sandalyeler temiz mi?', 'Are tables and chairs clean?'),
      yes('Menüler temiz ve eksiksiz mi?', 'Are the menus clean and complete?'),
      yes('Masalardaki QR kartları yerinde mi?', 'Are the QR cards on the tables?'),
      yes('Bitmiş ürünler servise bildirildi mi?', 'Does the team know which items are sold out?'),
      score('Salonun genel temizliği', 'How clean the dining area is'),
    ),
    group(
      'bar',
      'Kahve ve bar',
      'Coffee and bar',
      yes('Kahve makinesi temizlendi mi?', 'Has the coffee machine been cleaned?'),
      yes('Öğütücü ayarı kontrol edildi mi?', 'Has the grinder setting been checked?'),
      yes('Süt ürünlerinin tarihi geçmemiş mi?', 'Are all milk products in date?'),
      yes('Bardaklar lekesiz ve yeterli sayıda mı?', 'Are the glasses spotless and enough in number?'),
    ),
    FRONT,
    RESTROOM,
    CLOSING,
    SAFETY,
    TEAM,
  ],
  hotel: [
    group(
      'rooms',
      'Oda',
      'Rooms',
      yes('Çarşaflar ve havlular değiştirildi mi?', 'Have sheets and towels been changed?'),
      yes('Banyo temiz ve kuru mu?', 'Is the bathroom clean and dry?'),
      yes('Su, şampuan ve sabun tamamlandı mı?', 'Are water, shampoo and soap topped up?'),
      yes('Klima, televizyon ve ışıklar çalışıyor mu?', 'Do the air conditioning, TV and lights work?'),
      yes('Dolap ve çekmeceler boş mu?', 'Are the wardrobe and drawers empty?'),
      photo('Hazır odanın fotoğrafı', 'A photo of the finished room'),
    ),
    group(
      'reception',
      'Resepsiyon',
      'Reception',
      yes('Bugünün girişleri ve çıkışları kontrol edildi mi?', "Have today's arrivals and departures been checked?"),
      yes('Hazır odaların listesi güncel mi?', 'Is the list of ready rooms up to date?'),
      yes('Misafirlerin özel istekleri ekibe iletildi mi?', "Have guests' special requests been passed on?"),
      score('Lobinin düzeni ve temizliği', 'How tidy and clean the lobby is'),
    ),
    group(
      'breakfast',
      'Kahvaltı',
      'Breakfast',
      yes('Sıcak yemekler sıcak, soğuklar soğuk mu?', 'Is hot food hot and cold food cold?'),
      yes('Alerjen bilgisi yemeklerin yanında yazıyor mu?', 'Is allergen information shown next to the dishes?'),
      yes('Boşalan tepsiler tamamlanıyor mu?', 'Are empty trays being refilled?'),
      yes('Her yemeğin kendi servis kaşığı var mı?', 'Does every dish have its own serving spoon?'),
    ),
    RESTROOM,
    SAFETY,
    TEAM,
  ],
  retail: [
    group(
      'shelves',
      'Raflar',
      'Shelves',
      yes('Bütün ürünlerde fiyat etiketi var mı?', 'Does every product have a price label?'),
      yes('Raftaki fiyatlar kasadakiyle aynı mı?', 'Do shelf prices match the till?'),
      yes('Raflar dolu mu?', 'Are the shelves full?'),
      yes('Tarihi yaklaşan ürünler öne alındı mı?', 'Are products close to their date moved to the front?'),
      photo('Vitrinin fotoğrafı', 'A photo of the shop window'),
    ),
    group(
      'checkout',
      'Kasa',
      'Checkout',
      yes('Poşet ve fiş rulosu yeterli mi?', 'Are there enough bags and receipt rolls?'),
      yes('İade ve değişim kuralı görünür yerde mi?', 'Is the return policy on display?'),
      yes('Kasa çevresi düzenli mi?', 'Is the checkout area tidy?'),
      score('Kasadaki bekleme süresi', 'Waiting time at the checkout'),
    ),
    group(
      'stock',
      'Depo',
      'Stock room',
      yes('Gelen ürünler irsaliyeyle karşılaştırıldı mı?', 'Were deliveries checked against the delivery note?'),
      yes('Depo yolu açık mı?', 'Is the way through the stock room clear?'),
      yes('Hasarlı ürünler ayrıldı mı?', 'Have damaged products been set aside?'),
      yes('Azalan ürünler sipariş listesine yazıldı mı?', 'Are items running low on the order list?'),
    ),
    FRONT,
    CLOSING,
    SAFETY,
    TEAM,
  ],
  health: [
    group(
      'treatment',
      'Muayene odası',
      'Treatment room',
      yes('Yüzeyler her hastadan sonra temizleniyor mu?', 'Are surfaces cleaned after every patient?'),
      yes('Tek kullanımlık malzeme yeterli mi?', 'Are there enough disposables?'),
      yes('Aletlerin sterilizasyon kaydı tutuldu mu?', 'Was the sterilisation of instruments recorded?'),
      yes('Tıbbi atıklar ayrı kutuda mı?', 'Is medical waste in its own container?'),
      yes('El antiseptiği dolu mu?', 'Is the hand sanitiser filled?'),
    ),
    group(
      'waiting',
      'Bekleme alanı',
      'Waiting area',
      yes('Oturma alanı temiz mi?', 'Is the seating area clean?'),
      yes('Hastalar gecikmeden haberdar ediliyor mu?', 'Are patients told about delays?'),
      score('Bekleme süresi', 'Waiting time'),
      score('Bekleme alanının düzeni', 'How tidy the waiting area is'),
    ),
    group(
      'records',
      'Hasta bilgisi',
      'Patient records',
      yes('Dosyalar başkalarının göremeyeceği yerde mi?', 'Are files kept out of sight of others?'),
      yes('Boş kalan bilgisayarların ekranı kilitli mi?', 'Are unattended computer screens locked?'),
      yes('Onam formları imzalatıldı mı?', 'Have consent forms been signed?'),
      yes('Yarının randevuları teyit edildi mi?', "Have tomorrow's appointments been confirmed?"),
    ),
    RESTROOM,
    SAFETY,
    TEAM,
  ],
  beauty: [
    group(
      'stations',
      'Koltuk ve alet',
      'Chairs and tools',
      yes('Aletler her müşteriden sonra temizleniyor mu?', 'Are tools cleaned after every customer?'),
      yes('Temiz havlu yeterli mi?', 'Are there enough clean towels?'),
      yes('Tek kullanımlık ürünler yenileniyor mu?', 'Are single-use items replaced each time?'),
      yes('Koltuk ve ayna temiz mi?', 'Are the chair and mirror clean?'),
      photo('Hazır koltuğun fotoğrafı', 'A photo of a station that is ready'),
    ),
    group(
      'products',
      'Ürünler',
      'Products',
      yes('Açık ürünlerin tarihi yazılı mı?', 'Do opened products carry a date?'),
      yes('Boya öncesi alerji testi soruluyor mu?', 'Is an allergy test asked about before colouring?'),
      yes('Azalan ürünler sipariş listesine yazıldı mı?', 'Are items running low on the order list?'),
      yes('Kimyasallar kapalı ve ayrı yerde mi?', 'Are chemicals closed and kept apart?'),
    ),
    group(
      'bookings',
      'Randevu',
      'Bookings',
      yes('Bugünün randevuları kontrol edildi mi?', "Have today's bookings been checked?"),
      yes('Müşteriler zamanında alındı mı?', 'Were customers seen on time?'),
      yes('Fiyat işlemden önce söyleniyor mu?', 'Is the price given before the service?'),
      score('Müşterinin karşılanması', 'How the customer was welcomed'),
    ),
    FRONT,
    RESTROOM,
    CLOSING,
    SAFETY,
  ],
  other: [FRONT, RESTROOM, TEAM, SAFETY, CLOSING],
};

// ─── Test soruları ──────────────────────────────────────────────────────

const SERVICE_QUIZ = group(
  'service-quiz',
  'Müşteriyle ilişki',
  'With customers',
  pick(
    'Müşteri bir şeyden şikâyet etti. İlk ne yaparsınız?',
    'A customer complains. What do you do first?',
    0,
    ['Sözünü kesmeden dinler, özür dilerim', 'Listen without interrupting and apologise'],
    ['Neden haksız olduğunu anlatırım', 'Explain why they are wrong'],
    ['Başka bir müşteriye geçerim', 'Move on to another customer'],
  ),
  pick(
    'Cevabını bilmediğiniz bir soru soruldu. Ne dersiniz?',
    'You are asked something you do not know. What do you say?',
    1,
    ['Tahminimi söylerim', 'I give my best guess'],
    ['Hemen öğrenip döneceğimi söyler, dönerim', 'I say I will find out and come back, and I do'],
    ['Bilmediğimi söyler, bırakırım', 'I say I do not know and leave it'],
  ),
  pick(
    'Müşteri yöneticiyle konuşmak istiyor. Ne yaparsınız?',
    'A customer asks for the manager. What do you do?',
    2,
    ['Yöneticinin meşgul olduğunu söylerim', 'Say the manager is busy'],
    ['Önce beni ikna etmesini isterim', 'Ask them to convince me first'],
    ['Durumu kısaca anlatıp yöneticiyi çağırırım', 'Sum up the situation and call the manager'],
  ),
);

const SAFETY_QUIZ = group(
  'safety-quiz',
  'Acil durum',
  'Emergencies',
  pick(
    'Yangın çıktı. İlk ne yaparsınız?',
    'A fire breaks out. What do you do first?',
    0,
    ['Herkesi uyarır, çıkışa yönlendirir, 112’yi ararım', 'Warn everyone, lead them out and call the emergency number'],
    ['Eşyaları kurtarırım', 'Save the equipment'],
    ['Kendi başına sönmesini beklerim', 'Wait for it to go out'],
  ),
  pick(
    'Yere su döküldü. Ne yaparsınız?',
    'Water is spilled on the floor. What do you do?',
    1,
    ['Vardiya sonunda silerim', 'Mop it at the end of the shift'],
    ['Levhayı koyar, hemen silerim', 'Put the sign out and mop it straight away'],
    ['Müşterilerin görmesini beklerim', 'Wait for customers to notice'],
  ),
  pick(
    'Bir müşteri bayıldı. İlk ne yaparsınız?',
    'A customer faints. What do you do first?',
    2,
    ['Su içiririm', 'Give them water to drink'],
    ['Ayağa kaldırırım', 'Get them on their feet'],
    ['112’yi arar, çevresini açarım', 'Call the emergency number and keep the space clear'],
  ),
);

const QUIZ: Record<AuditSector, SuggestedGroup[]> = {
  food: [
    group(
      'food-quiz',
      'Gıda güvenliği',
      'Food safety',
      pick(
        'Misafir yemekte fındık olup olmadığını sordu. Ne yaparsınız?',
        'A guest asks whether a dish contains nuts. What do you do?',
        0,
        ['Mutfağa sorar, kesin bilgiyi veririm', 'Ask the kitchen and give a definite answer'],
        ['“Sanırım yok” derim', 'Say “I don’t think so”'],
        ['Yerse anlaşılacağını söylerim', 'Tell them they will find out'],
      ),
      pick(
        'Buzdolabı en çok kaç derece olmalı?',
        'What is the highest temperature a fridge should have?',
        1,
        ['10 °C', '10 °C'],
        ['4 °C', '4 °C'],
        ['15 °C', '15 °C'],
      ),
      pick(
        'Çiğ tavuk kesilen tahtada salata doğranır mı?',
        'Can salad be cut on a board used for raw chicken?',
        2,
        ['Bezle silinirse evet', 'Yes, after a wipe with a cloth'],
        ['Acele varsa evet', 'Yes, when in a hurry'],
        ['Hayır, ayrı tahta kullanılır', 'No, a separate board is used'],
      ),
      pick(
        'Eller ne zaman yıkanır?',
        'When do you wash your hands?',
        1,
        ['Yalnız vardiya başında', 'Only at the start of the shift'],
        ['İşe başlarken, tuvaletten sonra ve çiğ ürüne dokununca', 'Before work, after the toilet and after touching raw food'],
        ['Kirli göründüğünde', 'When they look dirty'],
      ),
    ),
    SERVICE_QUIZ,
    SAFETY_QUIZ,
  ],
  hotel: [
    group(
      'hotel-quiz',
      'Misafir ve oda',
      'Guests and rooms',
      pick(
        'Biri bir misafirin oda numarasını sordu. Ne yaparsınız?',
        "Someone asks for a guest's room number. What do you do?",
        0,
        ['Söylemem, misafiri arayıp sorarım', 'Do not say it; call the guest and ask'],
        ['Tanıyorsa söylerim', 'Say it if they know the guest'],
        ['Listeden bakmasını isterim', 'Let them look at the list'],
      ),
      pick(
        'Odada unutulmuş bir eşya buldunuz. Ne yaparsınız?',
        'You find something a guest left behind. What do you do?',
        1,
        ['Odada bırakırım', 'Leave it in the room'],
        ['Kayda yazar, resepsiyona teslim ederim', 'Write it down and hand it to reception'],
        ['Çöpe atarım', 'Throw it away'],
      ),
      pick(
        'Kapıda “Rahatsız etmeyin” yazıyor. Ne yaparsınız?',
        'The door says “Do not disturb”. What do you do?',
        2,
        ['Hızlıca girip çıkarım', 'Go in and out quickly'],
        ['Kapıyı çalıp girerim', 'Knock and go in'],
        ['Girmez, resepsiyona haber veririm', 'Do not go in; tell reception'],
      ),
    ),
    SERVICE_QUIZ,
    SAFETY_QUIZ,
  ],
  retail: [
    group(
      'retail-quiz',
      'Kasa ve ürün',
      'Checkout and products',
      pick(
        'Raftaki fiyat kasadakinden düşük. Müşteriye hangisi uygulanır?',
        'The shelf price is lower than the till price. Which one applies?',
        0,
        ['Raftaki düşük fiyat', 'The lower shelf price'],
        ['Kasadaki yüksek fiyat', 'The higher till price'],
        ['İkisinin ortası', 'Halfway between the two'],
      ),
      pick(
        'Kart cihazının şifresini soran biri var. Ne yaparsınız?',
        'Someone asks for the card reader password. What do you do?',
        1,
        ['Çalışansa söylerim', 'Tell them if they work here'],
        ['Söylemem, yöneticiye yönlendiririm', 'Do not say it; send them to the manager'],
        ['Kâğıda yazarım', 'Write it down for them'],
      ),
      pick(
        'Tarihi geçmiş bir ürün gördünüz. Ne yaparsınız?',
        'You notice a product past its date. What do you do?',
        2,
        ['İndirimle satarım', 'Sell it at a discount'],
        ['Rafın arkasına alırım', 'Move it to the back of the shelf'],
        ['Raftan alır, yöneticiye bildiririm', 'Take it off the shelf and tell the manager'],
      ),
    ),
    SERVICE_QUIZ,
    SAFETY_QUIZ,
  ],
  health: [
    group(
      'health-quiz',
      'Hasta bilgisi',
      'Patient information',
      pick(
        'Bir hastanın yakını telefonda sonucu sordu. Ne yaparsınız?',
        "A patient's relative asks for the results on the phone. What do you do?",
        0,
        ['Söylemem, bilgiyi hastaya veririz', 'Do not say; we tell the patient'],
        ['Adını söylerse okurum', 'Read them out if they give the name'],
        ['Mesajla gönderirim', 'Send them by message'],
      ),
      pick(
        'Eller ne zaman yıkanır ya da antiseptikle temizlenir?',
        'When are hands washed or sanitised?',
        1,
        ['Günde bir kez', 'Once a day'],
        ['Her hastadan önce ve sonra', 'Before and after every patient'],
        ['Eldiven varsa gerekmez', 'Not needed with gloves'],
      ),
      pick(
        'Randevu gecikiyor. Ne yaparsınız?',
        'An appointment is running late. What do you do?',
        2,
        ['Hasta sorarsa söylerim', 'Tell the patient if they ask'],
        ['Bir şey söylemem', 'Say nothing'],
        ['Hastaya gecikmeyi ve yaklaşık süreyi söylerim', 'Tell the patient about the delay and roughly how long'],
      ),
    ),
    SERVICE_QUIZ,
    SAFETY_QUIZ,
  ],
  beauty: [
    group(
      'beauty-quiz',
      'Hijyen ve ürün',
      'Hygiene and products',
      pick(
        'Bir müşteriden sonra makas ve fırçaya ne yapılır?',
        'What happens to scissors and brushes after a customer?',
        0,
        ['Temizlenip dezenfekte edilir', 'They are cleaned and disinfected'],
        ['Silkelenir', 'They are shaken out'],
        ['Gün sonunda yıkanır', 'They are washed at the end of the day'],
      ),
      pick(
        'Müşteri saç boyasına alerjisi olabileceğini söyledi. Ne yaparsınız?',
        'A customer says they may be allergic to hair dye. What do you do?',
        1,
        ['Az boya kullanırım', 'Use less dye'],
        ['Boyamadan önce alerji testi yaparım', 'Do an allergy test before colouring'],
        ['Hızlı boyarım', 'Work quickly'],
      ),
      pick(
        'Fiyat ne zaman söylenir?',
        'When is the price given?',
        2,
        ['İşlem bitince', 'After the service'],
        ['Yalnız sorulursa', 'Only when asked'],
        ['İşleme başlamadan önce', 'Before starting'],
      ),
    ),
    SERVICE_QUIZ,
    SAFETY_QUIZ,
  ],
  other: [SERVICE_QUIZ, SAFETY_QUIZ],
};

/** İşletme türüne ve denetim türüne göre hazır maddeler, konu konu. */
export function suggestedGroups(sector: AuditSector, kind: AuditKind): SuggestedGroup[] {
  return (kind === 'quiz' ? QUIZ : CHECKLIST)[sector];
}

/** Hazır maddeden olağan, düzenlenebilir bir madde. */
export function questionFromSuggestion(item: SuggestedItem, lang: Lang, sortOrder: number): AuditBuilderQuestion {
  const options = item.options?.map((o) => o[lang]);
  return makeDefaultQuestion(item.type, lang, {
    prompt: item.text[lang],
    sortOrder,
    ...(options ? { options, correctAnswer: options[item.correct ?? 0] } : {}),
  });
}

const plain = (s: string) => s.trim().toLocaleLowerCase('tr-TR');

/** Listede bu maddeyle aynı metni taşıyan soru (hangi dilde eklendiyse). */
export function findSuggestion<Q extends { prompt: string }>(item: SuggestedItem, questions: readonly Q[]): Q | null {
  const texts = [plain(item.text.tr), plain(item.text.en)];
  return questions.find((q) => texts.includes(plain(q.prompt))) ?? null;
}
