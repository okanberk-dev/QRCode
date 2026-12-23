import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLAN_CATALOG, RETIRED_PLAN_MATCH_NAMES, SELF_SERVE_MAX_BUSINESSES, isFreeBasePlanRow } from '../src/lib/plan-catalog';
import { MODULE_ADDON_CATALOG } from '../src/lib/module-addons';

// Plan data migrations copy src/lib/plan-catalog.ts into SQL (CLAUDE.md
// §15.2). If someone edits the catalog without a new migration, or the SQL by
// hand, production would show different prices or bullets than the code. A
// migration may write only some columns (20261209090000 writes just the
// extra-business prices), so every catalog field is checked against the NEWEST
// migration that says it was generated from the catalog AND sets that column
// for the tier.
const MIGRATIONS = join(__dirname, '..', 'prisma', 'migrations');
const MARKER = 'Generated from src/lib/plan-catalog.ts';
const catalogMigrations = readdirSync(MIGRATIONS)
  .filter((dir) => existsSync(join(MIGRATIONS, dir, 'migration.sql')))
  .sort()
  .filter((dir) => readFileSync(join(MIGRATIONS, dir, 'migration.sql'), 'utf8').includes(MARKER));
const latest = catalogMigrations[catalogMigrations.length - 1];
assert.ok(latest && latest >= '20261209090000', 'no plan catalog migration found');
const SQL = readFileSync(join(MIGRATIONS, latest, 'migration.sql'), 'utf8');
// Newest first.
const SQLS = catalogMigrations
  .slice()
  .reverse()
  .map((dir) => ({ dir, sql: readFileSync(join(MIGRATIONS, dir, 'migration.sql'), 'utf8') }));

const sqlString = (value: string) => `'${value.replace(/'/g, "''")}'`;

/** The UPDATE statement for one tier in one migration, found by its WHERE clause (null when absent). */
function statementIn(sql: string, matchNames: readonly string[]): string | null {
  const where = `WHERE lower(trim("nameEn")) IN (${matchNames.map(sqlString).join(', ')});`;
  const end = sql.indexOf(where);
  if (end < 0) return null;
  const start = sql.lastIndexOf('UPDATE "subscription_plans" SET', end);
  return start >= 0 ? sql.slice(start, end + where.length) : null;
}

/** The newest catalog migration statement for the tier that sets `column`. */
function statementSetting(matchNames: readonly string[], column: string): { dir: string; stmt: string } {
  for (const { dir, sql } of SQLS) {
    const stmt = statementIn(sql, matchNames);
    if (stmt && stmt.includes(`"${column}" =`)) return { dir, stmt };
  }
  assert.fail(`no catalog migration sets ${column} for ${matchNames.join('/')}`);
}

for (const plan of PLAN_CATALOG) {
  test(`migration matches catalog: ${plan.key}`, () => {
    const expect = (column: string, fragment: string) => {
      const { dir, stmt } = statementSetting(plan.matchNames, column);
      assert.ok(stmt.includes(fragment), `${plan.key} (${dir}): missing ${fragment}`);
    };

    expect('nameTr', `"nameTr" = ${sqlString(plan.nameTr)}`);
    expect('nameEn', `"nameEn" = ${sqlString(plan.nameEn)}`);
    expect('descriptionTr', `"descriptionTr" = ${sqlString(plan.descriptionTr)}`);
    expect('descriptionEn', `"descriptionEn" = ${sqlString(plan.descriptionEn)}`);
    expect('price_try', `"price_try" = ${plan.priceTry},`);
    expect('price_yearly_try', `"price_yearly_try" = ${plan.priceYearlyTry},`);
    expect('price_usd', `"price_usd" = ${plan.priceUsd},`);
    expect('price_yearly_usd', `"price_yearly_usd" = ${plan.priceYearlyUsd},`);
    expect('max_businesses', `"max_businesses" = ${plan.maxBusinesses ?? 'NULL'},`);
    expect('extra_business_price_try', `"extra_business_price_try" = ${plan.extraBusinessPriceTry ?? 'NULL'},`);
    expect('extra_business_price_usd', `"extra_business_price_usd" = ${plan.extraBusinessPriceUsd ?? 'NULL'},`);
    expect('max_extra_businesses', `"max_extra_businesses" = ${plan.maxExtraBusinesses ?? 'NULL'},`);
    expect('module_keys', `"module_keys" = ARRAY[${plan.moduleKeys.map(sqlString).join(', ')}]::TEXT[]`);
    expect('modules_managed', `"modules_managed" = TRUE`);
    expect('features_tr', `"features_tr" = ${sqlString(JSON.stringify(plan.featuresTr))}::JSONB`);
    expect('features_en', `"features_en" = ${sqlString(JSON.stringify(plan.featuresEn))}::JSONB`);
  });
}

test('Genel is the free base plan (modules one by one, extra businesses paid); Franchise is contact-sales', () => {
  for (const plan of PLAN_CATALOG) {
    if (plan.contactSales) {
      assert.equal(plan.maxBusinesses, null, plan.key);
      assert.equal(plan.extraBusinessPriceTry, null, plan.key);
      assert.equal(plan.priceTry, 0, plan.key);
      continue;
    }
    assert.equal(plan.key, 'genel');
    assert.equal(plan.priceTry, 0, 'Genel is free');
    assert.equal(plan.priceUsd, 0);
    assert.deepEqual(plan.moduleKeys, [], 'every module is sold one by one');
    assert.equal(plan.maxBusinesses, 1, plan.key);
    assert.ok((plan.extraBusinessPriceTry ?? 0) > 0, 'extra businesses have a TL price');
    assert.ok((plan.extraBusinessPriceUsd ?? 0) > 0);
    assert.equal(1 + (plan.maxExtraBusinesses ?? 0), SELF_SERVE_MAX_BUSINESSES, plan.key);
    assert.ok(isFreeBasePlanRow({ ...plan, paymentProvider: 'paynkolay', modulesManaged: true }));
  }
  assert.equal(PLAN_CATALOG.filter((p) => p.contactSales).length, 1);
  assert.deepEqual([...RETIRED_PLAN_MATCH_NAMES].sort(), ['growth', 'starter']);
});

test('the Genel migration retires Başlangıç and Büyüme and features Genel', () => {
  assert.match(SQL, /SET\s+"is_active" = FALSE, "is_featured" = FALSE[^;]*WHERE lower\(trim\("nameEn"\)\) IN \('starter', 'growth'\);/);
  assert.match(SQL, /"is_featured" = \(lower\(trim\("nameEn"\)\) = 'general'\)/);
  // No module switch changes: retired subscribers keep their plan until the period ends.
  assert.ok(!/UPDATE "restaurants"/.test(SQL));
});

test('migration sets contact_sales for every tier', () => {
  for (const plan of PLAN_CATALOG) {
    const stmt = statementIn(SQL, plan.matchNames);
    assert.ok(stmt, `${plan.key}: no statement in ${latest}`);
    assert.ok(stmt.includes(`"contact_sales" = ${plan.contactSales ? 'TRUE' : 'FALSE'},`), plan.key);
  }
});

test('module_addons seed matches MODULE_ADDON_CATALOG', () => {
  // The first seed and every later one that adds a module.
  const seed = readdirSync(MIGRATIONS)
    .filter((dir) => dir >= '20261209090000' && existsSync(join(MIGRATIONS, dir, 'migration.sql')))
    .map((dir) => readFileSync(join(MIGRATIONS, dir, 'migration.sql'), 'utf8'))
    .flatMap((sql) => sql.match(/INSERT INTO "module_addons"[\s\S]*?;/g) ?? [])
    .map((insert) => {
      assert.ok(/ON CONFLICT \("key"\) DO NOTHING/.test(insert), 'seed must not overwrite edited prices');
      return insert;
    })
    .join('\n');
  for (const row of MODULE_ADDON_CATALOG) {
    const n = (v: number | null) => (v == null ? 'NULL' : String(v));
    const line = `(${sqlString(row.key)}, ${n(row.priceTry)}, ${n(row.priceUsd)}, ${row.isActive ? 'TRUE' : 'FALSE'}, ${row.sortOrder})`;
    assert.ok(seed.includes(line), `seed missing ${line}`);
  }
});

test('migration leaves admin-owned plan fields alone (Franchise gets its meeting button)', () => {
  for (const plan of PLAN_CATALOG) {
    const stmt = statementIn(SQL, plan.matchNames) ?? '';
    // A contact-sales plan must not keep a sign-up button or card checkout.
    const allowed = plan.contactSales ? ['button_text_tr', 'button_href', 'payment_provider'] : [];
    for (const column of [
      'discount_active',
      'button_text_tr',
      'button_href',
      'is_active',
      'payment_provider',
      'is_featured',
      'sort_order',
    ]) {
      if (allowed.includes(column)) continue;
      assert.ok(!stmt.includes(`"${column}" =`), `${plan.key}: migration must not set ${column}`);
    }
  }
  // The only insert is Genel when it is missing (matched by English name, never a duplicate).
  const inserts = SQL.match(/INSERT\s+INTO\s+"subscription_plans"[\s\S]*?;/gi) ?? [];
  for (const ins of inserts) {
    assert.match(ins, /WHERE NOT EXISTS \(SELECT 1 FROM "subscription_plans" WHERE lower\(trim\("nameEn"\)\) IN \('general'\)\)/);
  }
  assert.ok(inserts.length <= 1, 'one plan insert at most');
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

test('per-business migration keeps renewals fair and old Zincir card subscribers reachable', () => {
  const sql = readFileSync(join(MIGRATIONS, '20261211090000_per_business_pricing', 'migration.sql'), 'utf8');
  // Growth extras follow the businesses the owner uses, never a flat +2.
  assert.ok(!/"extra_businesses" \+ 2/.test(sql), 'no flat +2 extras');
  assert.match(sql, /GREATEST\(s\."extra_businesses",\s*\(SELECT count\(\*\)::int FROM "restaurants"/);
  assert.match(sql, /UPDATE "billing_payments" AS p SET/);
  // Franchise has no card checkout: old card periods become admin-managed.
  assert.match(sql, /"source" = 'manual',\s*"auto_renew" = false/);
});
