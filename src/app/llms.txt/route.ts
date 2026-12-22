import { loadLlmsPrices } from '@/lib/seo/llms-prices';
import { buildLlmsTxt } from '@/lib/seo/llms-txt';

// Site overview for AI systems (CLAUDE.md §35.3). Prices from the database,
// regenerated hourly and on every admin plan / module price save
// (revalidatePricing → '/llms.txt'). Catalogue prices when the DB is unavailable.
export const revalidate = 3600;

export async function GET() {
  const body = buildLlmsTxt(await loadLlmsPrices());
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
