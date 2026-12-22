import { legalRoute } from '@/components/marketing/legal-route';

const route = legalRoute('mesafeli-hizmet-sozlesmesi');

// Refreshed at once after an admin edit (revalidateLegalDocument).
export const revalidate = 86400;
export const generateMetadata = route.generateMetadata;
export default route.Page;
