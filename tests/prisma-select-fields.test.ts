import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { Prisma } from '@prisma/client';

/**
 * Every field named in a `select` exists in the schema.
 *
 * The generated Prisma types let an unknown field through (`SelectSubset`
 * only checks the top-level keys), so the type check stays green while the
 * query throws at run time. In a query wrapped in try/catch, such as the
 * sitemap or the RSS feed, that means an empty list and no error on screen.
 */

type Model = (typeof Prisma.dmmf.datamodel.models)[number];

const byDelegate = new Map<string, Model>(
  Prisma.dmmf.datamodel.models.map((m) => [m.name[0].toLowerCase() + m.name.slice(1), m]),
);
const byName = new Map<string, Model>(Prisma.dmmf.datamodel.models.map((m) => [m.name, m]));

const OPERATIONS = new Set([
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUnique',
  'findUniqueOrThrow',
  'create',
  'update',
  'upsert',
  'delete',
]);
const CLIENTS = /^(prisma|tx|db|client)$/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

function property(object: ts.ObjectLiteralExpression, name: string): ts.ObjectLiteralExpression | null {
  for (const p of object.properties) {
    if (ts.isPropertyAssignment(p) && p.name.getText() === name && ts.isObjectLiteralExpression(p.initializer)) {
      return p.initializer;
    }
  }
  return null;
}

function checkSelect(select: ts.ObjectLiteralExpression, model: Model, where: string, problems: string[]) {
  const fields = new Map(model.fields.map((f) => [f.name, f]));
  for (const p of select.properties) {
    if (!ts.isPropertyAssignment(p) || ts.isComputedPropertyName(p.name)) continue;
    const name = p.name.getText().replace(/^['"]|['"]$/g, '');
    if (name === '_count') continue;
    const field = fields.get(name);
    if (!field) {
      problems.push(`${where}: ${model.name}.${name}`);
      continue;
    }
    if (field.kind === 'object' && ts.isObjectLiteralExpression(p.initializer)) {
      const nested = property(p.initializer, 'select');
      const target = byName.get(field.type);
      if (nested && target) checkSelect(nested, target, where, problems);
    }
  }
}

test('database fields named in a select exist in the schema', () => {
  const problems: string[] = [];
  let checked = 0;
  for (const file of sourceFiles('src')) {
    const text = fs.readFileSync(file, 'utf8');
    if (!text.includes('select:')) continue;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        OPERATIONS.has(node.expression.name.text) &&
        ts.isPropertyAccessExpression(node.expression.expression) &&
        CLIENTS.test(node.expression.expression.expression.getText())
      ) {
        const model = byDelegate.get(node.expression.expression.name.text);
        const arg = node.arguments[0];
        if (model && arg && ts.isObjectLiteralExpression(arg)) {
          const select = property(arg, 'select');
          if (select) {
            checked += 1;
            const line = source.getLineAndCharacterOfPosition(select.getStart()).line + 1;
            checkSelect(select, model, `${file}:${line}`, problems);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.ok(checked > 200, `only ${checked} queries were found; the scan is broken`);
  assert.deepEqual(problems, []);
});
