import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { requireMenuModuleAccess } from '@/lib/menu-access';
import { rateLimit } from '@/lib/rate-limit';
import { AI_QUOTAS, checkLayeredAiQuota } from '@/lib/ai-quota';
import { resolveOwnerUserId } from '@/lib/panel-access';
import {
  IMPORT_IMAGE_MAX_EDGE,
  IMPORT_MAX_IMAGES,
  IMPORT_MAX_IMAGE_BYTES,
  IMPORT_MAX_PDF_BYTES,
  IMPORT_MAX_PDF_PAGES,
  IMPORT_MAX_TOTAL_BYTES,
  countPdfPages,
  importedMenuToText,
  isPdfBytes,
  normalizeImportedMenu,
  type MenuImportErrorCode,
} from '@/lib/menu-photo-import';
import { menuImportAvailable, readMenuFromFiles, type ImportFile } from '@/lib/menu-photo-import-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 150;

/**
 * POST /api/restaurants/[id]/menu/import — "Fotoğraftan menü".
 *
 * multipart/form-data: `files` (1–4 photos, or one PDF of at most 8 pages),
 * `locale` (tr|en, for the price format of the returned text).
 *
 * Reads the menu with Claude and answers with paste text ("Çorbalar:" /
 * "Mercimek 90") that the Menu Studio shows for review. **Nothing is written
 * to the menu here** — the owner confirms in the setup wizard or the paste
 * sheet, which use the existing category / bulk endpoints. The files are
 * neither stored nor logged.
 *
 * Gate: write access + menu module (viewer 403, module off 403). Limits: 4
 * reads per 10 min per business, AI quota per workspace (day) and global (day).
 */

function fail(code: MenuImportErrorCode, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: code, code, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function toJpeg(buffer: Buffer): Promise<Buffer | null> {
  try {
    return await sharp(buffer, { limitInputPixels: 80_000_000 })
      .rotate() // honour EXIF orientation, then strip metadata
      .resize({ width: IMPORT_IMAGE_MAX_EDGE, height: IMPORT_IMAGE_MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await requireMenuModuleAccess(req, id);
  if (!gate.ok) return gate.res;

  if (!menuImportAvailable()) return fail('IMPORT_UNAVAILABLE', 503);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail('IMPORT_NO_FILES', 400);
  }
  const isTr = form.get('locale') !== 'en';
  const uploads = form.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
  if (uploads.length === 0) return fail('IMPORT_NO_FILES', 400);
  if (uploads.length > IMPORT_MAX_IMAGES) return fail('IMPORT_TOO_MANY_FILES', 400);
  const total = uploads.reduce((n, f) => n + f.size, 0);
  if (total > IMPORT_MAX_TOTAL_BYTES) return fail('IMPORT_FILE_TOO_LARGE', 413);

  const files: ImportFile[] = [];
  for (const upload of uploads) {
    const bytes = Buffer.from(await upload.arrayBuffer());
    if (isPdfBytes(bytes)) {
      // A PDF is the whole menu on its own: no photos next to it.
      if (uploads.length > 1) return fail('IMPORT_TOO_MANY_FILES', 400);
      if (bytes.length > IMPORT_MAX_PDF_BYTES) return fail('IMPORT_FILE_TOO_LARGE', 413);
      if (countPdfPages(bytes) > IMPORT_MAX_PDF_PAGES) return fail('IMPORT_PDF_TOO_LONG', 400);
      files.push({ kind: 'pdf', mediaType: 'application/pdf', data: bytes });
      continue;
    }
    if (bytes.length > IMPORT_MAX_IMAGE_BYTES) return fail('IMPORT_FILE_TOO_LARGE', 413);
    const jpeg = await toJpeg(bytes);
    if (!jpeg) return fail('IMPORT_FILE_TYPE', 400);
    files.push({ kind: 'image', mediaType: 'image/jpeg', data: jpeg });
  }

  // Limits after the files are known to be usable: a rejected upload costs nothing.
  const limit = await rateLimit(`menu:import:${id}`, 4, 10 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'IMPORT_RATE_LIMITED', code: 'IMPORT_RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } },
    );
  }
  const ownerKey = (await resolveOwnerUserId(gate.actor).catch(() => null)) ?? gate.actor.id;
  const quota = await checkLayeredAiQuota([
    { scope: 'menu-import:ws', identifier: ownerKey, dailyLimit: AI_QUOTAS.MENU_IMPORT_WORKSPACE_DAY },
    { scope: 'menu-import:global', identifier: 'global', dailyLimit: AI_QUOTAS.MENU_IMPORT_GLOBAL_DAY },
  ]);
  if (!quota.allowed) return fail('IMPORT_DAILY_LIMIT', 429);

  const read = await readMenuFromFiles(files);
  if (!read.ok) {
    if (read.code === 'IMPORT_UNAVAILABLE') return fail('IMPORT_UNAVAILABLE', 503);
    if (read.code === 'IMPORT_TOO_LONG') return fail('IMPORT_TOO_LONG', 422);
    return fail('IMPORT_UNREADABLE', 422);
  }

  const isMenu = !!read.raw && typeof read.raw === 'object' && (read.raw as { isMenu?: unknown }).isMenu !== false;
  if (!isMenu) return fail('IMPORT_NOT_A_MENU', 422);

  const menu = normalizeImportedMenu(read.raw, isTr);
  if (menu.itemCount === 0 && menu.unpricedCount === 0) return fail('IMPORT_EMPTY', 422);

  return NextResponse.json(
    {
      text: importedMenuToText(menu, isTr),
      categories: menu.categories.length,
      items: menu.itemCount,
      unpriced: menu.unpriced,
      unpricedCount: menu.unpricedCount,
      truncated: menu.truncated,
      foreignCurrency: menu.foreignCurrency,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
