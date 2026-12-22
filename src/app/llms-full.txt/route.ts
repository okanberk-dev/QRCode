import { llmsFullResponse } from './_data';

// Full text of the site for AI systems, in English (CLAUDE.md §35.3). The
// Turkish text is at /tr/llms-full.txt; /llms.txt is the short overview.
export const revalidate = 3600;

export function GET() {
  return llmsFullResponse('en');
}
