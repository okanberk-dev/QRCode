import { legalRoute } from '@/components/marketing/legal-route';

const route = legalRoute('kabul-edilebilir-kullanim');

// Refreshed at once after an admin edit (revalidateLegalDocument).
export const revalidate = 86400;
export const generateMetadata = route.generateMetadata;
export default route.Page;
