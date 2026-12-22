import { llmsFullResponse } from '@/app/llms-full.txt/_data';
import { llmsFullUrl } from '@/lib/seo/llms-full';

// /tr/llms-full.txt. The English text lives at the root address AI systems
// look for (/llms-full.txt), so /en/llms-full.txt redirects there.
export const revalidate = 3600;
export const dynamic = 'force-static';

export function generateStaticParams() {
  return [{ locale: 'tr' }];
}

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }): Promise<Response> {
  const { locale } = await params;
  if (locale !== 'tr') return Response.redirect(llmsFullUrl('en'), 308);
  return llmsFullResponse('tr');
}
