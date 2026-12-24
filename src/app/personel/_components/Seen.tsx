'use client';

import { useEffect } from 'react';
import { send } from '@/app/mesai/_lib/send';

/** Tells the server that the page is really on a screen; a page fetched ahead never says so. */
export default function Seen({ plan = false, answers = false }: { plan?: boolean; answers?: boolean }) {
  useEffect(() => {
    if (plan || answers) void send('/personel/api/seen', { plan, answers });
  }, [plan, answers]);
  return null;
}
