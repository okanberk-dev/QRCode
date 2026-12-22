'use client';

import { useState } from 'react';
import { Link2, Check } from 'lucide-react';
import { copyToClipboard } from '@/lib/clipboard';

interface Props {
  url: string;
  locale: 'tr' | 'en';
}

export default function BlogCopyLinkButton({ url, locale }: Props) {
  const isTr = locale === 'tr';
  const [copied, setCopied] = useState(false);

  const onClick = async () => {
    const ok = await copyToClipboard(url);
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        aria-label={isTr ? 'Bağlantıyı kopyala' : 'Copy link'}
        title={isTr ? 'Bağlantıyı kopyala' : 'Copy link'}
      >
        {copied ? (
          <Check size={18} strokeWidth={2.25} aria-hidden="true" />
        ) : (
          <Link2 size={18} strokeWidth={2} aria-hidden="true" />
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? (isTr ? 'Bağlantı kopyalandı' : 'Link copied') : ''}
      </span>
    </>
  );
}
