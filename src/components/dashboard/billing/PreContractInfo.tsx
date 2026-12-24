import { billingText } from './billing-copy';

const LINK = 'text-pn-ink underline underline-offset-2';

/**
 * Pre-contract information next to every pay button (Mesafeli Sözleşmeler
 * Yönetmeliği), same wording as the pricing page.
 */
export default function PreContractInfo({ locale }: { locale: 'tr' | 'en' }) {
  return (
    <p className="text-[12px] leading-[1.5] text-pn-muted">
      {billingText('picker.preInfoBefore', locale)}
      <a href={`/${locale}/mesafeli-hizmet-sozlesmesi`} target="_blank" rel="noopener noreferrer" className={LINK}>
        {billingText('picker.preInfoContract', locale)}
      </a>
      {billingText('picker.preInfoMiddle', locale)}
      <a href={`/${locale}/iade-iptal-politikasi`} target="_blank" rel="noopener noreferrer" className={LINK}>
        {billingText('picker.preInfoRefund', locale)}
      </a>
      {billingText('picker.preInfoAfter', locale)}
    </p>
  );
}
