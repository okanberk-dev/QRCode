// Words of the shift plan (CLAUDE.md §68).
import { clockText, durationText } from '@/lib/attendance';
import type { PanelLocale, PlanHours, PlanPerson, PlanView } from '@/lib/attendance-panel';
import { dayNumber, periodText, weekdayShort } from './attendance-copy';

const tr = {
  title: 'Haftanın planı',
  lead: 'Bir vardiya seçip günlere dokunun. Seçim yapmadan dokunursanız o günün saatini kendiniz yazarsınız.',
  leadBrush: 'Şimdi günlere dokunun. Kişinin adına dokunursanız bugünden sonraki bütün iş günlerine yazılır.',
  paletteLabel: 'Vardiya seç',
  off: 'Boş gün',
  usual: 'Her zamanki saat',
  addShift: 'Vardiya ekle',
  editShifts: 'Vardiyaları düzenle',
  copyWeek: 'Geçen haftayı kopyala',
  copied: (n: number) => (n === 0 ? 'Bu hafta zaten geçen haftayla aynı.' : `${n} gün geçen haftadaki gibi yapıldı.`),
  undo: 'Geri al',
  share: 'Personele gönder',
  saving: 'Kaydediliyor',
  saved: 'Kaydedildi. Personel planını telefonunda görür.',
  retry: 'Tekrar dene',
  person: 'Ad soyad',
  planned: 'Toplam',
  working: 'Çalışan',
  over: (time: string) => `${time} fazla`,
  overInfo: (hours: number) => `Haftada ${hours} saati aşan süre.`,
  holiday: 'Tatil',
  leave: 'İzinli',
  sick: 'Raporlu',
  before: 'Başlamadı',
  offShort: 'Boş',
  nobody: 'Bu hafta çalışan personel yok.',
  nobodyBody: 'Personel ekleyince planı burada yaparsınız.',
  wholeWeek: (name: string, shift: string) => `${name}, bütün haftaya: ${shift}`,
  // The dialog of one day.
  other: 'Başka saat',
  from: 'Giriş',
  to: 'Çıkış',
  save: 'Kaydet',
  cancel: 'Vazgeç',
  badTimes: 'Giriş ve çıkış saatini yazın, ikisi aynı olamaz.',
  // The ready shifts.
  shiftsTitle: 'Vardiyalar',
  shiftsLead: 'Sık kullandığınız saatlere ad verin. Plan yaparken tek dokunuşla yazılır.',
  shiftName: 'Vardiyanın adı',
  shiftNamePlaceholder: 'Sabah',
  suggestions: ['Sabah', 'Akşam', 'Gece'],
  removeShift: (name: string) => `${name} vardiyasını sil`,
  oneMore: 'Bir vardiya daha',
  shiftIncomplete: 'Her vardiyanın adını ve saatlerini yazın.',
  shiftsNote: 'Vardiyayı değiştirmek, daha önce yazdığınız günleri değiştirmez.',
  // Sending it.
  shareTitle: 'Planı personele gönder',
  shareLead: 'Personel planını, kapıdaki kodu okuttuğunda telefonunda da görür.',
  shareGroup: 'WhatsApp grubuna gönder',
  shareCopy: 'Hepsini kopyala',
  shareOne: 'Gönder',
  copyDone: 'Kopyalandı',
  copyFailed: 'Kopyalanamadı',
  print: 'Yazdır',
  printTitle: (business: string) => `${business}, vardiya planı`,
};

const en: typeof tr = {
  title: 'Plan of the week',
  lead: 'Pick a shift, then tap the days. Tap a day without picking one to type its hours yourself.',
  leadBrush: 'Now tap the days. Tap a name to fill all working days of that person from today on.',
  paletteLabel: 'Pick a shift',
  off: 'Day off',
  usual: 'Usual hours',
  addShift: 'Add a shift',
  editShifts: 'Edit shifts',
  copyWeek: 'Copy last week',
  copied: (n) => (n === 0 ? 'This week is already the same as last week.' : `${n} ${n === 1 ? 'day' : 'days'} set as in last week.`),
  undo: 'Undo',
  share: 'Send to staff',
  saving: 'Saving',
  saved: 'Saved. Staff see their plan on their phone.',
  retry: 'Try again',
  person: 'Name',
  planned: 'Total',
  working: 'Working',
  over: (time) => `${time} over`,
  overInfo: (hours) => `Time above ${hours} hours a week.`,
  holiday: 'Closed',
  leave: 'Day off',
  sick: 'Sick',
  before: 'Not here yet',
  offShort: 'Off',
  nobody: 'Nobody works here this week.',
  nobodyBody: 'Add staff and plan their week here.',
  wholeWeek: (name, shift) => `${name}, the whole week: ${shift}`,
  other: 'Other hours',
  from: 'In',
  to: 'Out',
  save: 'Save',
  cancel: 'Cancel',
  badTimes: 'Enter a time in and out; they cannot be the same.',
  shiftsTitle: 'Shifts',
  shiftsLead: 'Name the hours you use often. In the plan one tap writes them.',
  shiftName: 'Name of the shift',
  shiftNamePlaceholder: 'Morning',
  suggestions: ['Morning', 'Evening', 'Night'],
  removeShift: (name) => `Delete the shift ${name}`,
  oneMore: 'One more shift',
  shiftIncomplete: 'Enter a name and the hours of every shift.',
  shiftsNote: 'Changing a shift does not change the days you planned before.',
  shareTitle: 'Send the plan to staff',
  shareLead: 'Staff also see their plan on their phone when they scan the code at the door.',
  shareGroup: 'Send to a WhatsApp group',
  shareCopy: 'Copy all',
  shareOne: 'Send',
  copyDone: 'Copied',
  copyFailed: 'Could not copy',
  print: 'Print',
  printTitle: (business) => `${business}, shift plan`,
};

export const planCopy = (locale: PanelLocale) => (locale === 'en' ? en : tr);

/** "08:00 – 16:00", "Boş". */
export function planHoursText(hours: PlanHours, locale: PanelLocale): string {
  return hours === 'off' ? planCopy(locale).offShort : `${clockText(hours[0])} – ${clockText(hours[1])}`;
}

/** What a day of somebody's plan says, for a message: nothing before they begin, and in the running week no day that is over. */
function dayLine(person: PlanPerson, index: number, view: PlanView, locale: PanelLocale, hoursOf: (person: PlanPerson, index: number) => PlanHours): string | null {
  const t = planCopy(locale);
  const day = person.days[index];
  if (day.before || (day.day < view.today && view.today <= view.to)) return null;
  const text = view.holidays.includes(day.day)
    ? t.holiday
    : // Being ill is nobody else's business: a group reads this.
      day.leave
      ? t.offShort
      : planHoursText(hoursOf(person, index), locale);
  return `${weekdayShort(day.day, locale)} ${dayNumber(day.day)}: ${text}`;
}

const weekText = (view: PlanView, locale: PanelLocale) => periodText({ period: 'week', from: view.from, to: view.to }, locale);

export function personMessage(person: PlanPerson, view: PlanView, business: string, locale: PanelLocale, hoursOf: (person: PlanPerson, index: number) => PlanHours): string {
  const first = person.name.trim().split(/\s+/)[0];
  const head =
    locale === 'tr' ? `Merhaba ${first}, ${business} vardiyanız (${weekText(view, locale)}):` : `Hi ${first}, your shifts at ${business} (${weekText(view, locale)}):`;
  return [head, ...person.days.flatMap((_, i) => dayLine(person, i, view, locale, hoursOf) ?? [])].join('\n');
}

export function teamMessage(view: PlanView, business: string, locale: PanelLocale, hoursOf: (person: PlanPerson, index: number) => PlanHours): string {
  const head = `${planCopy(locale).printTitle(business)} (${weekText(view, locale)})`;
  return [head, ...view.people.map((person) => [person.name, ...person.days.flatMap((_, i) => dayLine(person, i, view, locale, hoursOf) ?? [])].join('\n'))].join('\n\n');
}

export const hoursTotalText = (minutes: number, locale: PanelLocale) => durationText(minutes, locale);
