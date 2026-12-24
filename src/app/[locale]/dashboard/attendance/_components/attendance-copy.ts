// Words of the staff hours page (CLAUDE.md §68): page frame, Bugün, Rapor and
// the day dialog. Setup, staff and settings have their own file (setup-copy).
//
// Dates are written from day keys with fixed month / weekday names, so the
// server and every browser print the same text. Names never carry a Turkish
// suffix (vowel harmony on a name cannot be guessed safely); the suffix sits
// on the date or the clock time, where it is known.
import { durationText, weekdayOf } from '@/lib/attendance';
import type { PanelDay, PanelLocale, PanelShift, ReportCheck, ReportView, ScanVia, TodayPerson } from '@/lib/attendance-panel';

const MONTHS = {
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
} as const;
/** "Aralık" + "'ta". */
const MONTH_AT = ['ta', 'ta', 'ta', 'da', 'ta', 'da', 'da', 'ta', 'de', 'de', 'da', 'ta'] as const;
const WEEKDAYS = {
  tr: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
} as const;
/** Monday first. */
export const WEEKDAY_NAMES = {
  tr: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
} as const;

const monthOf = (day: string) => Number(day.slice(5, 7)) - 1;
export const dayNumber = (day: string) => Number(day.slice(8, 10));

export function weekdayShort(day: string, locale: PanelLocale): string {
  return WEEKDAY_NAMES[locale][weekdayOf(day)];
}

/** "22 Aralık". */
export function dayText(day: string, locale: PanelLocale): string {
  return `${dayNumber(day)} ${MONTHS[locale][monthOf(day)]}`;
}

/** "22 Aralık Salı" / "Tuesday 22 December". */
export function dayLongText(day: string, locale: PanelLocale): string {
  const weekday = WEEKDAYS[locale][weekdayOf(day)];
  return locale === 'tr' ? `${dayText(day, locale)} ${weekday}` : `${weekday} ${dayText(day, locale)}`;
}

/** A day in a form: "Bugün, 23 Aralık Çarşamba", "3 Ocak 2025 Cuma". The year only when it is another one. */
export function chosenDayText(day: string, today: string, locale: PanelLocale): string {
  const weekday = WEEKDAYS[locale][weekdayOf(day)];
  const date = `${dayText(day, locale)}${day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`}`;
  const text = locale === 'tr' ? `${date} ${weekday}` : `${weekday} ${date}`;
  return day === today ? `${locale === 'tr' ? 'Bugün' : 'Today'}, ${text}` : text;
}

/** "22 Aralık'ta" / "on 22 December". */
export function onDayText(day: string, locale: PanelLocale): string {
  return locale === 'tr' ? `${dayText(day, locale)}'${MONTH_AT[monthOf(day)]}` : `on ${dayText(day, locale)}`;
}

/** "21 – 27 Aralık", "28 Aralık – 3 Ocak", "Aralık 2026". */
export function periodText(view: Pick<ReportView, 'period' | 'from' | 'to'>, locale: PanelLocale): string {
  if (view.period === 'month') return `${MONTHS[locale][monthOf(view.from)]} ${view.from.slice(0, 4)}`;
  const from = monthOf(view.from) === monthOf(view.to) ? String(dayNumber(view.from)) : dayText(view.from, locale);
  return `${from} – ${dayText(view.to, locale)}`;
}

const UNIT_AT = ['da', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'] as const;
const TEN_AT: Record<number, string> = { 10: 'da', 20: 'de', 30: 'da', 40: 'ta', 50: 'de' };

/** "09:02'de": the suffix follows the last spoken number of the time. */
export function atClockTr(clock: string): string {
  const [h, m] = clock.split(':').map(Number);
  const spoken = m || h;
  return `${clock}'${spoken % 10 ? UNIT_AT[spoken % 10] : TEN_AT[spoken] ?? 'da'}`;
}

/** "Ayşe", "Ayşe ve Can", "Ayşe, Can ve Elif". */
export function listNames(names: readonly string[], locale: PanelLocale): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${locale === 'tr' ? 've' : 'and'} ${names[names.length - 1]}`;
}

const people = (n: number) => (n === 1 ? 'person' : 'people');

export const COPY = {
  tr: {
    title: 'Mesai takibi',
    description: 'Personel kapıdaki kodu girerken ve çıkarken okutur. Kim geldi, kim gecikti burada görürsünüz.',
    printDoor: 'Kapı kodunu yazdır',
    addStaff: 'Personel ekle',
    tabs: { today: 'Bugün', plan: 'Vardiya planı', report: 'Rapor', staff: 'Personel', settings: 'Ayarlar' },
    tabsLabel: 'Mesai takibi bölümleri',
    noBusiness: 'Önce bir işletme ekleyin',
    noBusinessBody: 'Mesai takibi bir işletmeye bağlıdır.',
    addBusiness: 'İşletme ekle',
    noAccess: 'Bu sayfayı işletme sahibi ve yöneticiler görebilir',
    noAccessBody: 'Kendi saatlerinizi, kapıdaki kodu okuttuğunuzda telefonunuzda görürsünüz.',
    recordsKept: 'Kayıtlarınız duruyor.',
    download: 'Tabloyu indir',
    print: 'Yazdır',
    businessPaused: (business: string) => `${business} duraklatıldı, kapıdaki kod giriş çıkış kaydetmiyor.`,
    businessStatus: 'Durumu değiştir',
    paused: 'Okutma durduruldu, giriş çıkış kaydedilmiyor.',
    restart: 'Yeniden başlat',
    noPlace: 'Kapının konumu kayıtlı değil. Kodun fotoğrafını çeken uzaktan da okutabilir.',
    savePlace: 'Konumu kaydet',
    unsavedHours: 'Çalışma saatlerinde kaydetmediğiniz bir değişiklik var.',
    openSettings: 'Ayarları aç',
    leaveTitle: 'Kaydetmeden çıkılsın mı?',
    leaveBody: 'Çalışma saatlerinde yaptığınız değişiklikler kaybolur.',
    leaveDo: 'Çık',

    noStaff: 'Personelinizi ekleyin',
    noStaffBody: 'Adlarını yazmanız yeterli. Telefonu ya da e-postası olana panel daveti gider, herkes kapıdaki kodu okutarak giriş çıkış yapar.',
    allOff: 'Bugün kimse çalışmıyor',
    holidayToday: 'Bugün tatil',
    allOffBody: 'Yine de gelen olursa kapıdaki kodu okutması yeterlidir, kaydı burada görünür.',
    nobodyInside: 'İçeride kimse yok',
    inside: (_n: number) => 'kişi içeride',
    running: (n: number) => `${n} kişi gecikiyor`,
    waiting: (n: number) => `${n} kişi bekleniyor`,
    left: (n: number) => `${n} kişi çıktı`,
    peopleToday: 'Bugünün personeli',
    nowAt: (clock: string) => `Şu an ${clock}`,
    legendPlan: 'Çalışma saati',
    legendReal: 'İçeride',
    legendLate: 'Gecikme',
    openDay: (name: string) => `${name}, günü aç`,
    more: (name: string) => `${name} için işlemler`,
    addTime: 'Saat ekle',
    offToday: 'Bugün izinli',
    sickToday: 'Bugün raporlu',
    // The row can stand for last night's shift: then "today" would be the wrong day.
    offShift: 'Bu vardiyada izinli',
    sickShift: 'Bu vardiyada raporlu',
    clearLeave: 'İzni kaldır',
    clearSick: 'Raporu kaldır',

    overtimeTitle: 'Fazla mesai',
    overtimeEmpty: (hours: number) => `Haftada ${hours} saati aşan yok.`,
    overtimeInfo: (hours: number, breaks: boolean) =>
      `Pazartesiden pazara ${hours} saati aşan çalışma. ${breaks ? 'Mola için kod okutulmadıysa yasal ara dinlenmesi düşülür. ' : ''}Ay sınırındaki hafta, pazar gününün olduğu ayda sayılır. Bordro yerine geçmez.`,

    week: 'Hafta',
    month: 'Ay',
    periodLabel: 'Rapor dönemi',
    previous: 'Önceki dönem',
    next: 'Sonraki dönem',
    worked: 'Çalışma',
    late: 'Geç kalma',
    early: 'Erken çıkış',
    absent: 'Gelmedi',
    leaveDays: 'İzinli gün',
    planned: (text: string) => `planlanan ${text}`,
    times: (n: number) => `${n} kez`,
    days: (n: number) => `${n} gün`,
    lateTitle: 'Geç kalanlar',
    lateEmpty: 'Bu dönemde geç kalan yok.',
    checksTitle: 'Kontrol edin',
    checksEmpty: 'Kontrol edilecek bir şey yok.',
    markHoliday: 'Tatil olarak işaretle',
    showAll: (n: number) => `Hepsini göster (${n})`,
    showLess: 'Daha az göster',
    gridWeek: 'Gün gün saatler',
    gridMonth: 'Gün gün durum',
    person: 'Personel',
    total: 'Toplam',
    nobody: 'Bu dönemde çalışan personel yok.',
    noOut: 'Çıkış yok',
    insideNow: 'İçeride',
    lateNow: 'Gecikiyor',
    leave: 'İzinli',
    sick: 'Raporlu',
    leftJob: 'Ayrıldı',
    // Not "Henüz gelmedi": next to "gelmedi" that reads as a person who is missing.
    holiday: 'Tatil',
    legend: { worked: 'Çalıştı', late: 'Geç kaldı', early: 'Erken çıktı', problem: 'Çıkış yok ya da gelmedi', leave: 'İzinli ya da raporlu', plan: 'Sıradaki gün' },
    reportOf: (business: string) => `${business}, mesai raporu`,

    workday: 'Çalışma günü',
    freeDay: 'Boş gün',
    dayKind: 'Günün durumu',
    plannedHours: (text: string) => `Çalışma saati ${text}`,
    notPlanned: 'Bu gün için çalışma saati yok.',
    onHoliday: 'Bu gün tatil olarak işaretli.',
    monthBefore: 'Önceki ay',
    monthAfter: 'Sonraki ay',
    leaveUntil: 'Son gün',
    in: 'Giriş',
    out: 'Çıkış',
    nextDay: 'ertesi gün',
    dayBefore: 'önceki gün',
    note: 'Not',
    noteOptional: 'Not (isteğe bağlı)',
    clockHint: 'ss:dd',
    addStay: 'Giriş çıkış ekle',
    remove: 'Kaydı sil',
    removed: (text: string) => `${text} kaydı silinecek.`,
    undo: 'Geri al',
    noStays: 'Bu gün için giriş çıkış kaydı yok.',
    stillIn: 'Hâlâ içerideyse çıkışı boş bırakın.',
    outNeeded: 'Çıkış saatini yazın.',
    inNeeded: 'Giriş saatini yazın.',
    sameTimes: 'Giriş ve çıkış aynı saat olamaz.',
    save: 'Kaydet',
    cancel: 'Vazgeç',
    edited: 'elle düzeltildi',
    discardTitle: 'Kaydetmeden kapatılsın mı?',
    discardBody: 'Bu günde yaptığınız değişiklikler kaybolur.',
    discard: 'Kapat',
    keep: 'Düzenlemeye dön',
  },
  en: {
    title: 'Staff hours',
    description: 'Staff scan the code at the door on the way in and out. See here who has arrived and who is late.',
    printDoor: 'Print the door code',
    addStaff: 'Add staff',
    tabs: { today: 'Today', plan: 'Shift plan', report: 'Report', staff: 'Staff', settings: 'Settings' },
    tabsLabel: 'Sections of staff hours',
    noBusiness: 'Add a business first',
    noBusinessBody: 'Staff hours belong to a business.',
    addBusiness: 'Add business',
    noAccess: 'Only the owner and managers can see this page',
    noAccessBody: 'You see your own hours on your phone when you scan the code at the door.',
    recordsKept: 'Your records are kept.',
    download: 'Download table',
    print: 'Print',
    businessPaused: (business: string) => `${business} is paused, so the code at the door records nobody.`,
    businessStatus: 'Change the status',
    paused: 'Scanning is stopped, nobody is being recorded.',
    restart: 'Start again',
    noPlace: 'The location of the door is not saved. Someone with a photo of the code could scan it from anywhere.',
    savePlace: 'Save the location',
    unsavedHours: 'You changed the working hours and have not saved them.',
    openSettings: 'Open settings',
    leaveTitle: 'Leave without saving?',
    leaveBody: 'The changes you made to the working hours will be lost.',
    leaveDo: 'Leave',

    noStaff: 'Add your staff',
    noStaffBody: 'Their names are enough. Whoever has a phone number or an e-mail address gets an invitation to the panel, and everybody checks in and out with the code at the door.',
    allOff: 'Nobody works today',
    holidayToday: 'Closed today',
    allOffBody: 'If someone comes in anyway, they just scan the code at the door and show up here.',
    nobodyInside: 'Nobody is inside',
    inside: (n: number) => `${people(n)} inside`,
    running: (n: number) => `${n} ${people(n)} running late`,
    waiting: (n: number) => `${n} ${people(n)} expected`,
    left: (n: number) => `${n} ${people(n)} left`,
    peopleToday: 'Staff today',
    nowAt: (clock: string) => `Now ${clock}`,
    legendPlan: 'Working hours',
    legendReal: 'Inside',
    legendLate: 'Late',
    openDay: (name: string) => `${name}, open the day`,
    more: (name: string) => `Actions for ${name}`,
    addTime: 'Add times',
    offToday: 'Day off today',
    sickToday: 'Sick today',
    offShift: 'Day off for this shift',
    sickShift: 'Sick for this shift',
    clearLeave: 'Remove day off',
    clearSick: 'Remove sick day',

    overtimeTitle: 'Overtime',
    overtimeEmpty: (hours: number) => `Nobody worked more than ${hours} hours a week.`,
    overtimeInfo: (hours: number, breaks: boolean) =>
      `Work above ${hours} hours from Monday to Sunday. ${breaks ? 'Without a scan for a break, the legal break is taken off. ' : ''}A week that crosses two months counts in the month of its Sunday. This is not a payroll.`,

    week: 'Week',
    month: 'Month',
    periodLabel: 'Report period',
    previous: 'Previous period',
    next: 'Next period',
    worked: 'Worked',
    late: 'Late',
    early: 'Left early',
    absent: 'Absent',
    leaveDays: 'Days off',
    planned: (text: string) => `${text} planned`,
    times: (n: number) => (n === 1 ? 'once' : `${n} times`),
    days: (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`,
    lateTitle: 'Late arrivals',
    lateEmpty: 'Nobody was late in this period.',
    checksTitle: 'Please check',
    checksEmpty: 'Nothing to check.',
    markHoliday: 'Mark as closed',
    showAll: (n: number) => `Show all (${n})`,
    showLess: 'Show fewer',
    gridWeek: 'Hours by day',
    gridMonth: 'Day by day',
    person: 'Staff',
    total: 'Total',
    nobody: 'Nobody was working here in this period.',
    noOut: 'No scan out',
    insideNow: 'Inside',
    lateNow: 'Running late',
    leave: 'Day off',
    sick: 'Sick',
    leftJob: 'Left the job',
    holiday: 'Closed',
    legend: { worked: 'Worked', late: 'Late', early: 'Left early', problem: 'No scan out or absent', leave: 'Day off or sick', plan: 'Coming day' },
    reportOf: (business: string) => `${business}, staff hours`,

    workday: 'Working day',
    freeDay: 'Free day',
    dayKind: 'What kind of day',
    plannedHours: (text: string) => `Working hours ${text}`,
    notPlanned: 'No working hours on this day.',
    onHoliday: 'This day is marked as closed.',
    monthBefore: 'Previous month',
    monthAfter: 'Next month',
    leaveUntil: 'Last day',
    in: 'In',
    out: 'Out',
    nextDay: 'next day',
    dayBefore: 'day before',
    note: 'Note',
    noteOptional: 'Note (optional)',
    clockHint: 'hh:mm',
    addStay: 'Add times in and out',
    remove: 'Delete record',
    removed: (text: string) => `The record ${text} will be deleted.`,
    undo: 'Undo',
    noStays: 'No times recorded on this day.',
    stillIn: 'Leave the time out empty if they are still inside.',
    outNeeded: 'Enter the time out.',
    inNeeded: 'Enter the time in.',
    sameTimes: 'The times in and out cannot be the same.',
    save: 'Save',
    cancel: 'Cancel',
    edited: 'corrected by hand',
    discardTitle: 'Close without saving?',
    discardBody: 'The changes you made to this day will be lost.',
    discard: 'Close',
    keep: 'Keep editing',
  },
} as const;

export type AttendanceCopy = (typeof COPY)[PanelLocale];

export function leaveText(kind: PanelDay['leave'], locale: PanelLocale): string {
  return kind === 'sick' ? COPY[locale].sick : COPY[locale].leave;
}

export interface StatusText {
  main: string;
  /** Second line; red when `alert`. */
  detail: string | null;
  tone: 'ink' | 'quiet' | 'alert';
  detailAlert: boolean;
}

/** Where a person stands now, in words. Their day can be yesterday's or tomorrow's: a night shift. */
export function statusText(person: TodayPerson, locale: PanelLocale): StatusText {
  const tr = locale === 'tr';
  const { day } = person;
  const d = (minutes: number) => durationText(minutes, locale);
  // The line above already says "geldi" / "çıktı".
  const marks =
    [...(day.late > 0 ? [`${d(day.late)} ${tr ? 'geç' : 'late'}`] : []), ...(day.early > 0 ? [`${d(day.early)} ${tr ? 'erken' : 'early'}`] : [])].join(', ') || null;
  const plan = day.plan ? day.plan.text.slice(0, 5) : null;
  // Both count from this midnight, whatever day the shift belongs to.
  const cameYesterday = (person.bars[0]?.start ?? 0) < 0;
  const dueYesterday = (person.plan?.start ?? 0) < 0;
  switch (person.group) {
    case 'inside':
      return {
        main: tr
          ? `${cameYesterday ? 'Dün ' : ''}${atClockTr(day.in ?? '')} geldi`
          : `Arrived at ${day.in}${cameYesterday ? ' yesterday' : ''}`,
        detail: marks,
        tone: 'ink',
        detailAlert: day.late > 0,
      };
    case 'done':
      return {
        main: tr ? `${atClockTr(day.out ?? '')} çıktı` : `Left at ${day.out}`,
        detail: marks,
        tone: 'ink',
        detailAlert: day.late > 0 || day.early > 0,
      };
    case 'late':
      return {
        main: tr ? `${d(person.waitingFor)} gecikti` : `${d(person.waitingFor)} late`,
        detail: plan ? (tr ? `${dueYesterday ? 'Dün ' : ''}${atClockTr(plan)} bekleniyordu` : `Expected at ${plan}${dueYesterday ? ' yesterday' : ''}`) : null,
        tone: 'alert',
        detailAlert: false,
      };
    case 'waiting':
      return { main: plan ? (tr ? `${atClockTr(plan)} bekleniyor` : `Expected at ${plan}`) : '', detail: null, tone: 'quiet', detailAlert: false };
    case 'missing_out':
      return { main: tr ? 'Çıkış okutmadı' : 'Did not scan out', detail: marks, tone: 'alert', detailAlert: day.late > 0 };
    case 'absent':
      return { main: tr ? 'Gelmedi' : 'Absent', detail: null, tone: 'alert', detailAlert: false };
    case 'leave':
      return { main: leaveText(day.leave, locale), detail: null, tone: 'quiet', detailAlert: false };
    default:
      if (day.holiday) return { main: COPY[locale].holiday, detail: null, tone: 'quiet', detailAlert: false };
      // Added this morning, after their hours had begun: nobody is late yet.
      if (day.joined) return { main: tr ? 'Bugün eklendi' : 'Added today', detail: null, tone: 'quiet', detailAlert: false };
      if (day.paused) return { main: tr ? 'Okutma kapalıydı' : 'Scanning was off', detail: null, tone: 'quiet', detailAlert: false };
      return { main: tr ? 'Bugün çalışmıyor' : 'Not working today', detail: null, tone: 'quiet', detailAlert: false };
  }
}

/** "25 dk geç", "10 dk erken çıktı". */
export function dayMarks(day: Pick<PanelDay, 'late' | 'early'>, locale: PanelLocale): string[] {
  const tr = locale === 'tr';
  return [
    ...(day.late > 0 ? [tr ? `${durationText(day.late, locale)} geç geldi` : `arrived ${durationText(day.late, locale)} late`] : []),
    ...(day.early > 0 ? [tr ? `${durationText(day.early, locale)} erken çıktı` : `left ${durationText(day.early, locale)} early`] : []),
  ];
}

/** The period in a sentence: "Bu hafta", "14 – 20 Aralık haftasında", "Kasım ayında". */
function periodWhen(view: ReportView, locale: PanelLocale): string {
  const current = view.today >= view.from && view.today <= view.to;
  if (locale === 'tr') {
    if (current) return view.period === 'week' ? 'Bu hafta' : 'Bu ay';
    return view.period === 'week' ? `${periodText(view, locale)} haftasında` : `${MONTHS.tr[monthOf(view.from)]} ayında`;
  }
  if (current) return view.period === 'week' ? 'this week' : 'this month';
  return view.period === 'week' ? `in the week ${periodText(view, locale)}` : `in ${MONTHS.en[monthOf(view.from)]}`;
}

/** A period that lies ahead: only its days off are known (and a shift that begins tonight, once somebody came for it). */
export function isAhead(view: ReportView): boolean {
  return view.from > view.today && view.sum.workedDays === 0;
}

/** The one sentence on top of the report. */
export function reportSentence(view: ReportView, locale: PanelLocale): string {
  if (isAhead(view)) {
    const name = view.period === 'week' ? periodText(view, locale) : MONTHS[locale][monthOf(view.from)];
    if (locale === 'tr') return `${name} ${view.period === 'week' ? 'haftası' : 'ayı'} henüz başlamadı.`;
    return `${view.period === 'week' ? `The week ${name}` : name} has not begun yet.`;
  }
  const when = periodWhen(view, locale);
  const tr = locale === 'tr';
  const { late, sum } = view;
  if (late.length === 0) {
    if (sum.workedDays === 0 && sum.absentCount === 0) {
      return tr ? `${when} giriş çıkış kaydı yok.` : `No times were recorded ${when}.`;
    }
    // "Nobody was late" alone would hide a week in which people stayed away.
    if (sum.absentCount > 0) {
      const days = `${sum.absentCount} ${sum.absentCount === 1 ? 'day' : 'days'}`;
      return tr ? `${when} geç kalan olmadı, ${sum.absentCount} gün devamsızlık var.` : `Nobody was late ${when}, but there ${sum.absentCount === 1 ? 'was' : 'were'} ${days} of absence.`;
    }
    return tr ? `${when} geç kalan olmadı.` : `Nobody was late ${when}.`;
  }
  const [first, second] = late;
  if (late.length === 1) return tr ? `${when} yalnız ${first.name} geç kaldı.` : `Only ${first.name} was late ${when}.`;
  if (late.length === 2) {
    const both = listNames([first.name, second.name], locale);
    return tr ? `${when} ${both} geç kaldı.` : `${both} were late ${when}.`;
  }
  // Two people level at the top: naming one of them as the worst would be wrong.
  const tie = first.count === second.count;
  if (tie) return tr ? `${when} ${late.length} kişi geç kaldı.` : `${late.length} people were late ${when}.`;
  return tr
    ? `${when} ${late.length} kişi geç kaldı, en sık ${first.name}.`
    : `${late.length} people were late ${when}, ${first.name} most often.`;
}

/** Days nobody came although people were expected: "29 Ekim Perşembe günü kimse gelmedi." */
export function emptyDaysText({ from, to }: { from: string; to: string }, locale: PanelLocale): string {
  if (from === to) return locale === 'tr' ? `${dayLongText(from, locale)} günü kimse gelmedi` : `Nobody came on ${dayLongText(from, locale)}`;
  const days = periodText({ period: 'week', from, to }, locale);
  return locale === 'tr' ? `${days} arasında kimse gelmedi` : `Nobody came on ${days}`;
}

export function checkText(check: ReportCheck, locale: PanelLocale): string {
  const tr = locale === 'tr';
  const on = onDayText(check.day, locale);
  switch (check.kind) {
    case 'missing_out':
      return tr ? `${check.name} ${on} çıkış okutmadı` : `${check.name} did not scan out ${on}`;
    case 'shared_phone': {
      const all = listNames([check.name, ...check.others], locale);
      return tr ? `${all} ${on} aynı telefonu kullandı` : `${all} used the same phone ${on}`;
    }
    case 'new_phone':
      return tr ? `${check.name} ${on} yeni bir telefondan okuttu` : `${check.name} scanned with a new phone ${on}`;
    case 'unclear_place':
      return tr ? `${check.name}, ${dayText(check.day, locale)}: telefonun konumu net değildi` : `${check.name}, ${dayText(check.day, locale)}: the phone's position was not clear`;
  }
}

/** How each number of the report is counted (behind the ⓘ). */
export function countedText(key: 'worked' | 'late' | 'early' | 'absent' | 'leave', grace: number, locale: PanelLocale): string {
  const tr = locale === 'tr';
  switch (key) {
    case 'worked':
      return tr
        ? 'Giriş ile çıkış arasındaki süre. Çıkışı olmayan kayıtlar eklenmez. Planlanan süre bugüne kadar olan çalışma saatleridir, izinli günler ve tatiller sayılmaz.'
        : 'Time between the way in and the way out. Records without a way out are not added. Planned time is the working hours up to today, without days off and closed days.';
    case 'late':
      return grace > 0
        ? tr
          ? `Çalışma saati başladıktan ${grace} dakikadan daha geç gelinen günler. Süre, çalışma saatinin başından sayılır.`
          : `Days when someone arrived more than ${grace} minutes after their hours began. The time counts from the beginning of the hours.`
        : tr
          ? 'Çalışma saati başladıktan sonra gelinen günler.'
          : 'Days when someone arrived after their hours began.';
    case 'early':
      return grace > 0
        ? tr
          ? `Çalışma saati bitmeden ${grace} dakikadan daha önce çıkılan günler.`
          : `Days when someone left more than ${grace} minutes before their hours ended.`
        : tr
          ? 'Çalışma saati bitmeden çıkılan günler.'
          : 'Days when someone left before their hours ended.';
    case 'absent':
      return tr
        ? 'Çalışma günü olduğu halde hiç giriş okutulmayan, izin ya da rapor da yazılmayan günler. Tatil günleri sayılmaz.'
        : 'Working days without a single scan and without a day off or sick day. Closed days do not count.';
    case 'leave':
      return tr ? 'Çalışma günlerinden izinli ya da raporlu yazılanlar.' : 'Working days marked as day off or sick.';
  }
}

const VIA: Record<ScanVia, { tr: string; en: string }> = {
  qr: { tr: 'QR ile', en: 'by QR' },
  nfc: { tr: 'NFC ile', en: 'by NFC' },
  screen: { tr: 'kapıdaki tabletten', en: 'on the tablet at the door' },
  manual: { tr: 'elle eklendi', en: 'entered by hand' },
};

function scanText(via: ScanVia, distance: number | null, locale: PanelLocale): string {
  if (distance === null || via === 'manual') return VIA[via][locale];
  return locale === 'tr' ? `${VIA[via].tr}, kapıya ${distance} m` : `${VIA[via].en}, ${distance} m from the door`;
}

/** How a stay was recorded: "Giriş QR ile, kapıya 12 m. Çıkış NFC ile." */
export function howText(shift: PanelShift, locale: PanelLocale): string {
  const t = COPY[locale];
  const came = scanText(shift.inVia, shift.inDistance, locale);
  const left = shift.outVia ? scanText(shift.outVia, shift.outDistance, locale) : null;
  const text =
    left === null
      ? `${t.in} ${came}.`
      : left !== came
        ? `${t.in} ${came}. ${t.out} ${left}.`
        : shift.inVia === 'manual'
          ? `${came.charAt(0).toLocaleUpperCase(locale)}${came.slice(1)}.`
          : `${locale === 'tr' ? 'Giriş ve çıkış' : 'In and out'} ${came}.`;
  return shift.edited && shift.inVia !== 'manual' ? `${text.slice(0, -1)}, ${t.edited}.` : text;
}

/** What stands out on a day, one sentence each. */
export function dayNotes(day: PanelDay, locale: PanelLocale): { text: string; alert: boolean }[] {
  const tr = locale === 'tr';
  const cap = (s: string) => `${s.charAt(0).toLocaleUpperCase(locale)}${s.slice(1)}.`;
  const flag = (name: PanelShift['flags'][number]) => day.shifts.some((s) => s.flags.includes(name));
  return [
    ...dayMarks(day, locale).map((text) => ({ text: cap(text), alert: true })),
    ...(day.state === 'missing_out' ? [{ text: tr ? 'Çıkış okutulmadı.' : 'The way out was not scanned.', alert: true }] : []),
    ...(day.state === 'absent' ? [{ text: tr ? 'Bu gün gelmedi.' : 'Absent on this day.', alert: true }] : []),
    ...(day.extra
      ? [
          {
            text: day.holiday
              ? tr ? 'Tatil gününde çalıştı.' : 'Worked on a closed day.'
              : tr ? 'Çalışma günü olmadığı halde çalıştı.' : 'Worked on a day without working hours.',
            alert: false,
          },
        ]
      : []),
    ...(day.joined
      ? [
          {
            text: tr
              ? 'Çalışma saati başlarken henüz listede değildi, gelmedi ya da geç sayılmaz.'
              : 'Not on the list yet when the hours began, so nothing counts as late or absent.',
            alert: false,
          },
        ]
      : []),
    ...(day.paused && !day.leave
      ? [
          {
            text: tr
              ? 'Çalışma saati başlarken okutma kapalıydı, gelmedi ya da geç sayılmaz.'
              : 'Scanning was off when the shift began, so nothing counts as late or absent.',
            alert: false,
          },
        ]
      : []),
    ...(day.sharedWith.length > 0
      ? [
          {
            text: tr
              ? `Aynı telefonu kullanan başka biri var: ${listNames(day.sharedWith, locale)}.`
              : `Someone else used the same phone: ${listNames(day.sharedWith, locale)}.`,
            alert: false,
          },
        ]
      : []),
    ...(flag('new_phone') ? [{ text: tr ? 'Yeni bir telefondan okuttu.' : 'Scanned with a new phone.', alert: false }] : []),
    ...(flag('unclear_place') ? [{ text: tr ? 'Telefonun konumu net değildi.' : "The phone's position was not clear.", alert: false }] : []),
  ];
}

/** A day of the month grid in words, for the tooltip and screen readers. */
export function daySummary(day: PanelDay, today: string, locale: PanelLocale): string {
  const t = COPY[locale];
  const tr = locale === 'tr';
  const times = day.in ? `${day.in} – ${day.out ?? '…'}` : null;
  switch (day.state) {
    case 'done':
      return [times, ...dayMarks(day, locale)].join(', ');
    case 'inside':
      return [`${times}`, t.insideNow, ...dayMarks(day, locale)].join(', ');
    case 'missing_out':
      return [`${times}`, t.noOut, ...dayMarks(day, locale)].join(', ');
    case 'absent':
      return t.absent;
    case 'late':
      return t.lateNow;
    case 'leave':
      return leaveText(day.leave, locale);
    case 'waiting':
      return day.day >= today && day.plan ? t.plannedHours(day.plan.text) : '';
    default:
      if (day.holiday) return t.holiday;
      if (day.joined) return tr ? 'Henüz listede değildi' : 'Not on the list yet';
      if (day.paused) return tr ? 'Okutma kapalıydı' : 'Scanning was off';
      return tr ? 'Çalışma günü değil' : 'Not a working day';
  }
}
