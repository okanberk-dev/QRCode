import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLAN_CATALOG } from '../src/lib/plan-catalog';

// Plan data migrations copy src/lib/plan-catalog.ts into SQL (CLAUDE.md
// §15.2). If someone edits the catalog without a new migration, or the SQL by
// hand, production would show different prices or bullets than the code: this
// test checks the newest migration that says it was generated from the catalog.
const MIGRATIONS = join(__dirname, '..', 'prisma', 'migrations');
const MARKER = 'Generated from src/lib/plan-catalog.ts';
const latest = readdirSync(MIGRATIONS)
  .filter((dir) => existsSync(join(MIGRATIONS, dir, 'migration.sql')))
  .sort()
  .filter((dir) => readFileSync(join(MIGRATIONS, dir, 'migration.sql'), 'utf8').includes(MARKER))
  .pop();
assert.ok(latest && latest >= '20261207090000', 'no plan catalog migration found');
const SQL = readFileSync(join(MIGRATIONS, latest, 'migration.sql'), 'utf8');

const sqlString = (value: string) => `'${value.replace(/'/g, "''")}'`;

/** The UPDATE statement for one tier, found by its WHERE clause. */
function statementFor(matchNames: readonly string[]): string {
  const where = `WHERE lower(trim("nameEn")) IN (${matchNames.map(sqlString).join(', ')});`;
  const end = SQL.indexOf(where);
  assert.ok(end > 0, `missing UPDATE for ${matchNames.join('/')}`);
  const start = SQL.lastIndexOf('UPDATE "subscription_plans" SET', end);
  assert.ok(start >= 0);
  return SQL.slice(start, end + where.length);
}

for (const plan of PLAN_CATALOG) {
  test(`migration matches catalog: ${plan.key}`, () => {
    const stmt = statementFor(plan.matchNames);
    const expect = (fragment: string) => assert.ok(stmt.includes(fragment), `${plan.key}: missing ${fragment}`);

    expect(`"nameTr" = ${sqlString(plan.nameTr)}`);
    expect(`"nameEn" = ${sqlString(plan.nameEn)}`);
    expect(`"descriptionTr" = ${sqlString(plan.descriptionTr)}`);
    expect(`"descriptionEn" = ${sqlString(plan.descriptionEn)}`);
    expect(`"price_try" = ${plan.priceTry},`);
    expect(`"price_yearly_try" = ${plan.priceYearlyTry},`);
    expect(`"price_usd" = ${plan.priceUsd},`);
    expect(`"price_yearly_usd" = ${plan.priceYearlyUsd},`);
    expect(`"max_businesses" = ${plan.maxBusinesses ?? 'NULL'},`);
    expect(`"extra_business_price_try" = ${plan.extraBusinessPriceTry ?? 'NULL'},`);
    expect(`"extra_business_price_usd" = ${plan.extraBusinessPriceUsd ?? 'NULL'},`);
    expect(`"max_extra_businesses" = ${plan.maxExtraBusinesses ?? 'NULL'},`);
    expect(`"module_keys" = ARRAY[${plan.moduleKeys.map(sqlString).join(', ')}]::TEXT[]`);
    expect(`"modules_managed" = TRUE`);
    expect(`"features_tr" = ${sqlString(JSON.stringify(plan.featuresTr))}::JSONB`);
    expect(`"features_en" = ${sqlString(JSON.stringify(plan.featuresEn))}::JSONB`);
  });
}

test('migration leaves admin-owned plan fields alone', () => {
  for (const column of [
    'discount_active',
    'button_text_tr',
    'button_href',
    'is_active',
    'payment_provider',
    'is_featured',
    'sort_order',
  ]) {
    assert.ok(!SQL.includes(`"${column}" =`), `migration must not set ${column}`);
  }
  assert.ok(!/INSERT\s+INTO\s+"subscription_plans"/i.test(SQL), 'migration must not insert plans');
});

test('catalog migrations only switch the menu on, never off', () => {
  const refresh = readFileSync(join(MIGRATIONS, '20261206090000_plan_catalog_refresh', 'migration.sql'), 'utf8');
  assert.ok(refresh.includes('SET "menu_enabled" = TRUE'));
  for (const sql of [refresh, SQL]) {
    assert.ok(!/"menu_enabled"\s*=\s*FALSE\s*,/.test(sql));
    assert.ok(!/SET[^;]*"menu_published"/.test(sql), 'menu_published is the owner’s choice');
    assert.ok(!/(pulse_ai|surveys|loyalty|ai_analytics)_enabled"\s*=\s*FALSE/.test(sql));
  }
});
