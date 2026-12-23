/**
 * Whom the staff privacy notice names (CLAUDE.md §68): the notice itself
 * (/mesai/<slug>/aydinlatma) and the owner's settings, which say what is
 * still missing in it. Server only.
 */
import { businessLegalVars, type LegalBusinessInfo } from '@/lib/legal/loyalty-legal';
import { readLoyaltyPortal } from '@/lib/loyalty-portal';
import { prisma } from '@/lib/prisma';

export async function loadStaffNoticeInfo(restaurantId: string): Promise<LegalBusinessInfo> {
  const business = await prisma.restaurant.findUniqueOrThrow({
    where: { id: restaurantId },
    select: { name: true, address: true, city: true, phone: true, loyaltyProgram: { select: { portal: true } } },
  });
  return {
    name: business.name,
    // A city alone is no address.
    address: business.address ? [business.address, business.city].filter(Boolean).join(', ') : null,
    phone: business.phone,
    // The registered name and address, when the owner entered them for the loyalty card.
    portal: readLoyaltyPortal(business.loyaltyProgram?.portal ?? null),
  };
}

/** Which details the notice has to leave out. */
export function staffNoticeGaps(info: LegalBusinessInfo): { address: boolean; contact: boolean } {
  const vars = businessLegalVars(info, 'tr', 'mesai-aydinlatma');
  return { address: vars.ISLETME_ADRESI === '', contact: vars.ISLETME_ILETISIM === '' };
}
