import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import FeaturePageLayout, { type FeaturePageCopy, type FeatureSchemaInfo } from '@/components/marketing/FeaturePageLayout';
import { buildFeatureMetadata, isFeatureLocale, type FeatureLocale } from '@/lib/seo/feature-schema';
import { relatedFeatureLinks } from '../_components/feature-catalog';

// /features/attendance — staff hours ("Mesai takibi", CLAUDE.md §68). Facts
// from src/lib/attendance.ts (tolerance, night shifts, shift plan, overtime above
// the weekly hours, forgotten check-out,
// the marks a record carries), attendance-door.ts (fixed code, 30-second code
// on a tablet), attendance-server.ts (position compared at the tap, only the
// distance kept; same phone / new phone notes) and /mesai/<slug> (number typed
// once, time card, no app), staff-account.ts + staff-requests.ts (the staff
// panel /personel, CLAUDE.md §69: three ways in, requests the owner answers).
// It comes with every plan and the trial, never alone (MEMBERSHIP_MODULES). Not payroll, no biometrics. The
// page never says cheating is impossible: it says what is checked and what
// the owner sees.

const SLUG = 'attendance';

const META = {
  tr: {
    title: 'QR kod ile personel giriş çıkış ve mesai takibi',
    description:
      'Personel kapıdaki QR kodu telefonuyla okutup girer ve çıkar. Kim ne zaman geldi, kim geç kaldı, kaç saat çalıştı: panelde ve haftalık raporda görürsünüz.',
  },
  en: {
    title: 'QR code staff clock-in and time tracking',
    description:
      'Staff scan the QR code at the door with their own phone on the way in and out. See who came when, who was late and the hours worked, with a weekly report.',
  },
} as const;

const SCHEMA: Record<FeatureLocale, FeatureSchemaInfo> = {
  tr: { name: 'Mesai takibi', serviceType: 'QR kodlu personel giriş çıkış takibi', howToName: 'QR kodlu mesai takibi nasıl kurulur' },
  en: { name: 'Staff hours', serviceType: 'QR code staff attendance tracking', howToName: 'How to set up staff clock-in with a QR code' },
};

const PLAN_NOTE = {
  module: 'attendance',
  extra: {
    tr: 'Kaç personel eklediğiniz fiyatı değiştirmez. Paket almazsanız deneme bitince kapanır, kayıtlarınız silinmez.',
    en: 'The number of people you add does not change the price. Without a plan it turns off after the trial, and your records are not deleted.',
  },
};

function getCopy(locale: FeatureLocale): FeaturePageCopy {
  const base = `/${locale}`;
  if (locale === 'tr') {
    return {
      title: 'QR kod ile personel giriş çıkış takibi',
      lead: 'Kapıya bir QR kod asarsınız; personel girerken ve çıkarken kendi telefonuyla okutur. Kimin geldiğini, kimin geç kaldığını ve kaç saat çalışıldığını panelde görürsünüz.',
      secondary: { href: `${base}/pricing`, label: 'Paketleri görün' },
      definition: {
        title: 'QR kodlu mesai takibi nedir?',
        paragraphs: [
          'QR kodlu mesai takibi, personelin iş yerinin kapısındaki kodu telefonuyla okutarak giriş ve çıkış saatini kaydettiği yöntemdir. İmza föyünün ve kart basma cihazının yerini tutar. Buaze’de kodu bir kez yazdırıp kapıya asarsınız; personel numarasını yalnız ilk seferde yazar, saati sistem kaydeder. Uygulama indirmek ya da cihaz almak gerekmez.',
          'Kodu yalnız işe gelirken ve işten çıkarken okuturlar. Ekranda tek bir büyük düğme çıkar: içeride değilse “Giriş yap”, içerideyse “Çıkış yap”. İsterseniz her çalışana kendi panelini de açarsınız; orada yalnız kendi vardiyasını ve saatlerini görür, izin ister.',
          'Siz çalışma saatlerini bir kez yazarsınız. Panel planla gerçeği yan yana koyar: geç kalan, erken çıkan, gelmeyen ve çıkışını okutmayı unutan kişi ayrı ayrı görünür. Buaze bordro programı değildir; ücret hesaplamaz, saatleri tablo olarak verir.',
        ],
      },
      capabilities: {
        title: 'Mesai takibinde neler var',
        items: [
          {
            title: 'Kod sabittir',
            body: 'Afişi A4, A5 ya da çıkartma olarak bir kez yazdırıp kapıya asarsınız. Kod her gün değişmez, yeniden yazdırmanız gerekmez. İsterseniz panelden yenilersiniz; o zaman eski kâğıt geçersiz olur.',
          },
          {
            title: 'Konum kontrolü',
            body: 'Düğmeye dokunulunca telefonun yeri bir kez okunur ve kapının yeriyle karşılaştırılır; uzaktaysa kayıt yapılmaz. Konum saklanmaz, yalnız kapıya kaç metre olduğu yazılır. Bunun için personelin konum izni vermesi gerekir.',
          },
          {
            title: 'NFC etiketi',
            body: 'Aynı bağlantıyı bir NFC etiketine yazıp kodun yanına yapıştırabilirsiniz. Personel telefonunu etikete yaklaştırır, aynı sayfa açılır. Etiketi Android telefonda Chrome ile panelden yazarsınız.',
          },
          {
            title: 'Bugün kim içeride',
            body: 'Gün çizelgesi her kişiyi bir satırda gösterir: planlanan mesai soluk, gerçek çalışma dolu. Kimin içeride olduğunu, kimin beklendiğini ve kimin geciktiğini tek bakışta görürsünüz.',
          },
          {
            title: 'Geç kalma ve tolerans',
            body: 'Kaç dakikaya kadar geç sayılmayacağını siz seçersiniz. Bu sürenin üstündeki gecikmeler rapora kaç kez ve toplam kaç dakika olarak yazılır.',
          },
          {
            title: 'Kişiye özel saatler, gece vardiyası',
            body: 'İşletmenin saatleri herkes için geçerlidir; yarı zamanlı ya da vardiyalı çalışana kendi gün ve saatlerini verirsiniz. Bitişi ertesi güne sarkan vardiyalar tek gün olarak hesaplanır.',
          },
          {
            title: 'Değişen haftalar için vardiya planı',
            body: 'Sık kullandığınız vardiyalara ad verir, seçip günlere dokunursunuz. Geçen haftayı kopyalayabilir, planı WhatsApp’tan gönderebilir ya da yazdırabilirsiniz. Geç kalma o günün planına göre hesaplanır.',
          },
          {
            title: 'Personel paneli',
            body: 'Çalışan kendi telefonunda bugünkü vardiyasını, gelecek haftaların planını ve ay ay saatlerini görür. Uygulama indirmez, başkasının kaydını göremez. Paneli olmayan kişi de kodu okutunca o haftaki saatlerini görür.',
          },
          {
            title: 'Personeli kolayca ekleme',
            body: 'Adları yazar ya da listenizi yapıştırırsınız. E-postası olana davet kendiliğinden gider; diğerlerine WhatsApp’tan bağlantı gönderir, ekranınızdaki QR kodu okutur ya da bir şifre verirsiniz.',
          },
          {
            title: 'İzin ve saat düzeltme istekleri',
            body: 'Personel izni, raporlu gününü ve unuttuğu çıkışı panelinden gönderir. İstek panelinizde bekler; onaylayınca plana ve kayda kendiliğinden yazılır. Siz onaylamadan hiçbir şey değişmez.',
          },
          {
            title: 'Fazla mesai özeti',
            body: 'Haftalık çalışma süresini (varsayılan 45 saat) aşan zaman kişi başına toplanır. Mola için okutulmayan günlerden mola süresi düşülür; süreyi ve molayı ayarlardan değiştirirsiniz.',
          },
          {
            title: 'Haftalık rapor ve puantaj tablosu',
            body: 'Her pazartesi geçen haftanın özeti e-postanıza gelir: geç kalanlar, gelmeyenler, eksik çıkışlar ve çalışma süreleri. Haftanın ya da ayın tablosunu istediğiniz an indirir, muhasebecinize gönderir ya da yazdırırsınız.',
          },
          {
            title: 'Tatil, izin ve düzeltme',
            body: 'Kapalı olduğunuz günleri takvimden bir kez seçer, izinli ya da raporlu günleri kişiye işaretlersiniz; o günlere “gelmedi” yazılmaz. Unutulan bir girişi ya da çıkışı elle eklersiniz; elle eklendiği kayıtta görünür.',
          },
          {
            title: 'Dikkat isteyen kayıtlar',
            body: 'Aynı gün iki kişi için aynı telefon kullanıldıysa ya da biri yeni bir telefondan okuttuysa rapor bunu ayrı bir listede gösterir. Konum net değilken kayda izin verdiyseniz o kayıtlar da bu listededir. Kararı siz verirsiniz.',
          },
          {
            title: 'Kapıda tablet (isteğe bağlı)',
            body: 'Kapıya bir tablet koyabilirsiniz: ekrandaki kod 30 saniyede bir değişir, isterseniz yalnız o kodu geçerli kılarsınız. Telefonu olmayan personel için numara yazarak girişi açarsınız.',
          },
        ],
      },
      steps: {
        title: 'Mesai takibini dört adımda kurun',
        items: [
          { title: 'Çalışma saatlerini yazın', body: 'Haftanın günleri için başlangıç ve bitiş saatini, bir de geç kalma toleransını girin. Saati farklı olan kişiye kendi saatlerini verirsiniz.' },
          { title: 'Personeli ekleyin', body: 'Adları tek tek yazın ya da listenizi yapıştırın. Herkese kapı için bir numara verilir; isterseniz panelini davetle, QR kodla ya da şifreyle açarsınız.' },
          { title: 'Kodu kapıya asın', body: 'Afişi yazdırıp personelin girip çıktığı kapıya asın. Kapının önünde durup telefonunuzla konumunu bir kez kaydedin.' },
          { title: 'Raporu okuyun', body: 'Günü panelden izleyin, her pazartesi gelen özete bakın, ay sonunda tabloyu indirin.' },
        ],
      },
      facts: {
        title: 'Mesai takibi bir bakışta',
        items: [
          { value: '1 kez', label: 'Personel numarasını telefonuna yazar, telefon hatırlar' },
          { value: '0', label: 'İndirilmesi gereken uygulama ya da alınması gereken cihaz' },
          { value: '3 yol', label: 'Personele panel açmak için: davet bağlantısı, QR kod ya da şifre' },
          { value: 'TR + EN', label: 'Personel ekranı iki dilde' },
        ],
      },
      sectors: {
        title: 'Vardiyayla çalışan işletmeler için',
        lead: 'Ekibi belirli saatlerde çalışan her işletmede aynı şekilde işler.',
        items: [
          { slug: 'restaurants', use: 'Mutfak ve servis farklı saatte başlar; gece yarısını geçen kapanış vardiyası tek gün sayılır.' },
          { slug: 'retail', use: 'Her mağazanın kendi kapı kodu ve kendi personel listesi olur.' },
          { slug: 'hotels', use: 'Kat hizmetleri, mutfak ve ön büro için kişiye özel çalışma saatleri.' },
          { slug: 'beauty-salon', use: 'Yarı zamanlı çalışanların günlerini ve saatlerini ayrı ayrı yazarsınız.' },
        ],
      },
      faq: {
        title: 'Mesai takibi hakkında sorular',
        items: [
          {
            q: 'Personel kodu evden okutabilir mi?',
            a: 'Konum kontrolü açıkken ve kapının yeri kayıtlıyken, telefonu kapıdan uzakta olan kişinin girişi kaydedilmez; kodun fotoğrafı bu yüzden işe yaramaz. Hiçbir yöntem kötüye kullanımı tümüyle önlemez. Bu nedenle rapor, iki kişinin aynı telefonla okutmasını ve yeni bir telefonun kullanılmasını ayrıca gösterir.',
          },
          {
            q: 'Personel kendi vardiyasını ve saatlerini görebilir mi?',
            a: 'Evet. Davet bağlantısı, QR kod ya da şifreyle kendi panelini açar; vardiyasını, saatlerini ve isteklerini görür, başkalarının kaydını göremez. Panel açmak zorunlu değildir: yalnız numarasıyla giriş çıkış yapan personel de olur.',
          },
          {
            q: 'QR kod her gün değişiyor mu, yeniden yazdırmam gerekir mi?',
            a: 'Hayır. Yazdırdığınız kod sabittir; bir kez asarsınız, aynı kâğıt kalır. Kodu yalnız siz panelden yenilerseniz değişir. Sürekli değişen kod isterseniz kapıya bir tablet koyabilirsiniz, bu isteğe bağlıdır.',
          },
          {
            q: 'Telefonu olmayan ya da konumunu açmak istemeyen personel ne yapacak?',
            a: 'Kapıya bir tablet koyup numara yazarak girişi açarsanız orada numarasını yazarak girip çıkar. Tablet yoksa saatini siz ya da yönetici panelden elle eklersiniz; kayıtta elle eklendiği görünür.',
          },
          {
            q: 'Personelin konumu saklanıyor mu, gün boyu izleniyor mu?',
            a: 'Hayır. Telefonun yeri yalnız “Giriş yap” ya da “Çıkış yap” düğmesine dokunulduğu anda bir kez okunur ve kapının yeriyle karşılaştırılır. Konum kaydedilmez, yalnız kapıya kaç metre olduğu yazılır. Bunun dışında telefon izlenmez.',
          },
          {
            q: 'Personel çıkışta okutmayı unutursa ne olur?',
            a: 'O gün raporda “Çıkış yok” diye görünür ve süresi çalışma saatlerine eklenmez. Doğru saati siz elle yazarsınız. Ertesi gün kodu yine okutup yeni girişini yapar; eksik çıkış siz düzeltene kadar listede kalır.',
          },
          {
            q: 'Gece yarısını geçen vardiyalarda çalışır mı?',
            a: 'Evet. Bitiş saatini başlangıçtan önce yazarsanız vardiya ertesi güne uzar. 18:00 ile 02:00 arası çalışan kişinin gece 02:05’teki çıkışı, vardiyanın başladığı güne yazılır.',
          },
          {
            q: 'Parmak izi alınıyor mu, KVKK açısından nasıl işler?',
            a: 'Parmak izi, yüz ya da başka bir biyometrik veri alınmaz. Kayıtların veri sorumlusu işletmenizdir, Buaze sizin adınıza işler. Personel, giriş ekranındaki bağlantıdan işletmenizin adıyla hazırlanan aydınlatma metnini açabilir ve o haftaki saatlerini telefonunda görebilir. Ekibinizi baştan bilgilendirmenizi öneririz.',
          },
          {
            q: 'Mesai takibi ücretli mi?',
            a: 'Her pakette vardır: Standart, Premium ve Franchise. Personel başına ücret alınmaz, ayrı satılmaz. 14 günlük ücretsiz denemede de açıktır. Deneme bitince paket almazsanız kapanır; kayıtlarınız silinmez.',
          },
          {
            q: 'Maaş ya da fazla mesai ücreti hesaplıyor mu?',
            a: 'Ücret hesaplamaz. Haftalık çalışma süresini aşan zamanı kişi başına gösterir; bu bir ön bilgidir, ücret, prim ve yasal fazla çalışma hesabının yerini tutmaz. İndirdiğiniz tabloyu bordronuzu hazırlayan kişiye verirsiniz.',
          },
          {
            q: 'Birden çok şubem var, nasıl kullanırım?',
            a: 'Her işletmenin kendi kapı kodu, kapı konumu, çalışma saatleri ve personel listesi vardır. Panelde işletmeler arasında geçerek her birinin gününü ve raporunu ayrı görürsünüz.',
          },
        ],
        more: { href: `${base}/faq`, label: 'Tüm soruları görün' },
      },
      related: {
        title: 'Ekibiniz için diğer araçlar',
        items: relatedFeatureLinks(['audit-center', 'multi-location', 'menu'], locale),
      },
      ctaTitle: 'Kapıya kodu asın, saatleri panelden izleyin',
    };
  }

  return {
    title: 'Staff clock-in with a QR code',
    lead: 'Put one QR code by the door and staff scan it with their own phone on the way in and out. In the panel you see who is in, who was late and how many hours were worked.',
    secondary: { href: `${base}/pricing`, label: 'See plans' },
    definition: {
      title: 'What is QR code time tracking?',
      paragraphs: [
        'QR code time tracking lets staff record when they arrive and leave by scanning a code at the door. It replaces the sign-in sheet and the punch clock. With Buaze you print the code once, staff type their number only the first time, and the system writes the time. There is no app to install and no device to buy.',
        'They scan only on the way in and on the way out. The screen shows one big button: “Check in” for someone who is not in yet, “Check out” for someone who is. If you like, you open a panel for each employee as well; there they see only their own shifts and hours, and ask for leave.',
        'You enter the working hours once. The panel puts the plan next to what happened: late arrivals, early leaves, no-shows and forgotten check-outs each stand out. Buaze is not a payroll program; it does not calculate pay, it gives you the hours as a table.',
      ],
    },
    capabilities: {
      title: 'What staff hours include',
      items: [
        {
          title: 'The code stays the same',
          body: 'Print the poster once as A4, A5 or a sticker and put it by the door. The code does not change every day and never needs reprinting. You can renew it in the panel if you want to; the old paper then stops working.',
        },
        {
          title: 'A location check',
          body: 'When the button is tapped, the phone’s position is read once and compared with the location of the door; from far away nothing is recorded. The position is not stored, only the distance to the door in metres. Staff have to allow location access for this.',
        },
        {
          title: 'NFC tag',
          body: 'Write the same link to an NFC tag and stick it next to the code. Staff hold their phone to the tag and the same page opens. You write the tag from the panel in Chrome on an Android phone.',
        },
        {
          title: 'Who is in today',
          body: 'The day line shows each person in one row: planned hours pale, real hours solid. You see at a glance who is in, who is expected and who is late.',
        },
        {
          title: 'Lateness and tolerance',
          body: 'You choose how many minutes do not count as late. Anything past that goes into the report as how many times and how many minutes in total.',
        },
        {
          title: 'Personal hours and night shifts',
          body: 'The business hours apply to everyone; part-time and shift workers can have their own days and hours. A shift that ends on the next day counts as one day.',
        },
        {
          title: 'A shift plan for changing weeks',
          body: 'Name the shifts you use often, pick one and tap the days. You can copy last week, send the plan by WhatsApp or print it. Late arrivals are counted against the plan of that day.',
        },
        {
          title: 'A panel for your staff',
          body: 'On their own phone employees see today’s shift, the plan of the coming weeks and their hours month by month. They install no app and cannot see anyone else’s records. Without a panel, a scan still shows their times of that week.',
        },
        {
          title: 'Adding staff is quick',
          body: 'Type the names or paste your list. Whoever has an e-mail address is invited by itself; to the others you send a link on WhatsApp, show a QR code on your screen or give a password.',
        },
        {
          title: 'Requests for leave and corrected times',
          body: 'Staff send leave, sick days and a forgotten check-out from their panel. The request waits in yours; once you approve it, the plan and the record are filled in for you. Nothing changes until you do.',
        },
        {
          title: 'A summary of overtime',
          body: 'Time above your weekly hours (45 unless you change it) is added up for each person. A break is taken off on days without a scan for one; both the hours and the break can be changed in the settings.',
        },
        {
          title: 'Weekly report and timesheet table',
          body: 'Every Monday a summary of last week arrives by e-mail: late arrivals, no-shows, missing check-outs and hours worked. Download the week or the month as a table whenever you need it, for your accountant or to print.',
        },
        {
          title: 'Closed days, leave and corrections',
          body: 'Choose the days you are closed once in a calendar and mark days off and sick days per person; none of them reads as a no-show. Add a forgotten check-in or check-out by hand; the record says it was added by hand.',
        },
        {
          title: 'Records worth a look',
          body: 'If one phone was used for two people on the same day or someone scanned from a new phone, the report lists it separately. If you allow scans with an unclear position, those are on the list too. The decision is yours.',
        },
        {
          title: 'A tablet at the door (optional)',
          body: 'You can put a tablet at the door: the code on it changes every 30 seconds, and you can make it the only valid one. For staff without a phone you switch on checking in by number.',
        },
      ],
    },
    steps: {
      title: 'Set up staff hours in four steps',
      items: [
        { title: 'Enter the working hours', body: 'Type the start and end for each day of the week and how many minutes do not count as late. People with different hours get their own.' },
        { title: 'Add your staff', body: 'Type the names or paste your list. Everyone gets a number for the door; if you like, you open their panel with an invite, a QR code or a password.' },
        { title: 'Put the code by the door', body: 'Print the poster and hang it at the door your staff use. Stand in front of it and save the location of the door once with your phone.' },
        { title: 'Read the report', body: 'Follow the day in the panel, look at the summary that comes every Monday and download the table at the end of the month.' },
      ],
    },
    facts: {
      title: 'Staff hours at a glance',
      items: [
        { value: 'Once', label: 'Staff type their number on their phone, then it remembers them' },
        { value: '0', label: 'Apps you must install or devices you must buy' },
        { value: '3 ways', label: 'To open the staff panel: an invite link, a QR code or a password' },
        { value: 'EN + TR', label: 'The staff screen works in two languages' },
      ],
    },
    sectors: {
      title: 'For businesses that work in shifts',
      lead: 'It works the same way wherever a team works set hours.',
      items: [
        { slug: 'restaurants', use: 'Kitchen and floor start at different times; a closing shift past midnight counts as one day.' },
        { slug: 'retail', use: 'Every store has its own door code and its own staff list.' },
        { slug: 'hotels', use: 'Personal working hours for housekeeping, the kitchen and the front desk.' },
        { slug: 'beauty-salon', use: 'Enter the days and hours of part-time staff one by one.' },
      ],
    },
    faq: {
      title: 'Questions about staff hours',
      items: [
        {
          q: 'Can staff scan the code from home?',
          a: 'With the location check on and the location of the door saved, a scan from a phone that is far from the door is not recorded, so a photo of the code is not enough. No method rules out misuse completely. That is why the report also points out one phone used for two people and scans from a new phone.',
        },
        {
          q: 'Can staff see their own shifts and hours?',
          a: 'Yes. With an invite link, a QR code or a password they open their own panel and see their shifts, hours and requests, and nobody else’s records. The panel is optional: people can also check in and out with just their number.',
        },
        {
          q: 'Does the QR code change every day, and do I have to print it again?',
          a: 'No. The printed code is fixed; you put it up once and the same paper stays. It changes only if you renew it in the panel. If you prefer a code that keeps changing, you can put a tablet at the door, which is optional.',
        },
        {
          q: 'What about staff without a phone, or who do not want to share their location?',
          a: 'If you put a tablet at the door and switch on checking in by number, they type their number there. Without a tablet, you or a manager add their times by hand in the panel, and the record shows that they were added by hand.',
        },
        {
          q: 'Is the location of my staff stored or tracked during the day?',
          a: 'No. The phone’s position is read once, only when “Check in” or “Check out” is tapped, and compared with the location of the door. The position is not saved; only the distance to the door in metres is. The phone is not tracked at any other time.',
        },
        {
          q: 'What happens when someone forgets to check out?',
          a: 'The day shows as “No scan out” in the report and its time is left out of the hours worked. You type the right time by hand. The next day they scan again and check in; the missing check-out stays on the list until you correct it.',
        },
        {
          q: 'Does it work for shifts past midnight?',
          a: 'Yes. If the end time is earlier than the start time, the shift runs into the next day. Someone who works from 18:00 to 02:00 and checks out at 02:05 has it recorded on the day the shift began.',
        },
        {
          q: 'Are fingerprints taken, and what about data protection?',
          a: 'No fingerprint, face or other biometric data is taken. Your business is the data controller of these records and Buaze processes them for you. Staff can open a privacy notice prepared in your business’s name from the check-in screen and see their own times of the week on their phone. We recommend telling your team before you start.',
        },
        {
          q: 'Does it cost extra?',
          a: 'They are in every plan: Standard, Premium and Franchise. There is no fee per person and they are not sold on their own. They are also on during the 14-day free trial. Without a plan they turn off when the trial ends; your records are not deleted.',
        },
        {
          q: 'Does it calculate pay or overtime?',
          a: 'It does not calculate pay. It shows the time above your weekly hours for each person; that is a first look and does not replace the calculation of wages, bonuses or legal overtime. You give the table you download to whoever prepares your payroll.',
        },
        {
          q: 'I have several branches. How does it work?',
          a: 'Each business has its own door code, location of the door, working hours and staff list. Switch between your businesses in the panel to see the day and the report of each one.',
        },
      ],
      more: { href: `${base}/faq`, label: 'See all questions' },
    },
    related: {
      title: 'More tools for your team',
      items: relatedFeatureLinks(['audit-center', 'multi-location', 'menu'], locale),
    },
    ctaTitle: 'Put the code by the door and follow the hours',
  };
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) return {};
  return buildFeatureMetadata({ locale, slug: SLUG, ...META[locale] });
}

export default async function AttendanceFeaturePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) notFound();
  return (
    <FeaturePageLayout
      locale={locale}
      slug={SLUG}
      planNote={PLAN_NOTE}
      copy={getCopy(locale)}
      schema={SCHEMA[locale]}
      scenes={[{ figure: 'staff-hours' }, { figure: 'staff-panel' }]}
    />
  );
}
