'use client';

import { Segmented } from '@/components/ui/Segmented';
import { useMenuCopy } from '../kit/useMenuCopy';

export type StudioView = 'edit' | 'service' | 'preview';

/** Below 1024 px: Düzenle | Servis | Önizle, over the whole width on phones. */
export function ViewSwitch({ value, onChange }: { value: StudioView; onChange: (v: StudioView) => void }) {
  const copy = useMenuCopy();
  return (
    <Segmented<StudioView>
      fill
      ariaLabel={copy.view.label}
      value={value}
      onChange={onChange}
      items={[
        { id: 'edit', label: copy.view.edit },
        { id: 'service', label: copy.view.service },
        { id: 'preview', label: copy.view.preview },
      ]}
    />
  );
}

/** From 1024 px: Düzenle | Servis (the preview is always in the right column). */
export function ModeSwitch({ value, onChange }: { value: 'edit' | 'service'; onChange: (v: 'edit' | 'service') => void }) {
  const copy = useMenuCopy();
  return (
    <Segmented<'edit' | 'service'>
      ariaLabel={copy.view.label}
      value={value}
      onChange={onChange}
      className="shrink-0"
      items={[
        { id: 'edit', label: copy.view.edit },
        { id: 'service', label: copy.view.service },
      ]}
    />
  );
}
