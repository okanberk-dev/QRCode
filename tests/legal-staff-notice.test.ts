import { test } from 'node:test';
import assert from 'node:assert/strict';
import { businessLegalVars, fillLegalText, genericBusinessVars, type LegalBusinessInfo } from '../src/lib/legal/loyalty-legal';
import { getLegalTemplateDefault } from '../src/lib/legal/templates';

/** The staff privacy notice of one business (CLAUDE.md §68): what a detail that is not entered yet does to it. */
const business = (over: Partial<LegalBusinessInfo> = {}): LegalBusinessInfo => ({
  name: 'Örnek Kafe',
  address: 'Moda Cad. 1, İstanbul',
  phone: '0216 000 00 00',
  portal: { legalName: '', legalAddress: '', legalEmail: '' },
  ...over,
});
const notice = (info: LegalBusinessInfo, locale: 'tr' | 'en') =>
  fillLegalText(getLegalTemplateDefault('mesai-aydinlatma', locale).content, businessLegalVars(info, locale, 'mesai-aydinlatma'));

test('with address and contact both stand in the notice', () => {
  const tr = notice(business({ portal: { legalName: 'Örnek Gıda Ltd. Şti.', legalAddress: '', legalEmail: 'kvkk@ornek.example' } }), 'tr');
  assert.ok(tr.includes('**Örnek Gıda Ltd. Şti.**'));
  assert.ok(tr.includes('- Adres: Moda Cad. 1, İstanbul\n- İletişim: kvkk@ornek.example, 0216 000 00 00\n'));
  assert.ok(tr.includes('İşletmeye (kvkk@ornek.example, 0216 000 00 00) iletebilirsiniz'));
  assert.ok(notice(business(), 'en').includes('Address: Moda Cad. 1, İstanbul. Contact: 0216 000 00 00. The software'));
});

test('a missing detail leaves no half sentence, no empty brackets and no stand-in', () => {
  const variants = {
    'no address': business({ address: null }),
    'no contact': business({ phone: null }),
    neither: business({ address: null, phone: null }),
  };
  for (const [what, info] of Object.entries(variants)) {
    for (const locale of ['tr', 'en'] as const) {
      const text = notice(info, locale);
      const label = `${what}, ${locale}`;
      assert.ok(!/\{\{ISLETME|\(\)|: *$|: *\.|kasas|counter|İşletmenin adresi|the business’s address/m.test(text), label);
      assert.equal(/Adres:|Address:/.test(text), info.address !== null, label);
      assert.equal(/İletişim: 0216|Contact: 0216/.test(text), info.phone !== null, label);
      assert.ok(text.includes('Örnek Kafe') && /KVKK/.test(text), label);
    }
  }
  const bare = notice(business({ address: null, phone: null }), 'tr');
  assert.ok(bare.includes('Başvurularınızı İşletmeye iletebilirsiniz.'));
  assert.ok(bare.includes('tarafından işlenir.\n\n\nMesai takibinin') || bare.includes('tarafından işlenir.\n\nMesai takibinin'));
});

test('text a business typed cannot become a heading, a link or a table', () => {
  const vars = businessLegalVars(business({ name: 'A|B\n## [x](http://y)', address: '**kalın** <b>' }), 'tr', 'mesai-aydinlatma');
  assert.ok(!/[|\n#\[\]*<>]/.test(vars.ISLETME_ADI + vars.ISLETME_ADRESI), JSON.stringify(vars));
});

test('customers still read a neutral phrase where a detail is missing, and so does the general staff notice', () => {
  const vars = businessLegalVars(business({ address: null, phone: null }), 'tr', 'sadakat-aydinlatma');
  assert.deepEqual([vars.ISLETME_ADRESI, vars.ISLETME_ILETISIM], ['İşletmenin adresi', 'işletmenin kasası ve iletişim bilgileri']);
  for (const locale of ['tr', 'en'] as const) assert.ok(Object.values(genericBusinessVars(locale, 'mesai-aydinlatma')).every((value) => value.length > 3));
});
