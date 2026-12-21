'use client';

import { useEffect, useState } from 'react';
import { Badge, type BadgeKind } from '@/components/ui';
import { moduleIcon } from '@/components/dashboard/modules/module-ui';
import { moduleSource, type ModuleOverview, type ModuleOverviewRow, type ModuleSource } from '@/lib/module-overview';

/**
 * The owner's modules on /admin/members/[id] → Genel (CLAUDE.md §5.2, §15.2):
 * what opens each one (package, add-on, trial or nothing) and whether it is
 * on in the owner's businesses, from the same overview as the owner's
 * Modüller page (GET /api/admin/members/[id]/modules). The switches are
 * changed per business on the business page.
 */

const SOURCE_LABEL: Record<ModuleSource, string> = {
  plan: 'Pakette',
  addon: 'Ek modül',
  trial: 'Denemede',
  none: 'Pakette yok',
};

/** On / off in the owner's active businesses, as the overview row tells it. */
function stateOf(row: ModuleOverviewRow): { kind: BadgeKind; label: string } {
  switch (row.status) {
    case 'active': {
      const a = row.activeIn;
      const where = a && a.on < a.total ? ` · ${a.total} işletmeden ${a.on}` : '';
      return { kind: 'warn', label: `Elle açık${where}` };
    }
    case 'included':
    case 'addon':
    case 'trial':
      return { kind: 'ok', label: 'Açık' };
    case 'switched_off':
      return { kind: 'danger', label: 'Kapalı (hakkı var)' };
    default:
      return { kind: 'off', label: 'Kapalı' };
  }
}

function planLine(o: ModuleOverview): string {
  const plan = o.planName ? `${o.planName} paketi` : 'Paket yok';
  if (o.planManagesModules) {
    return `${plan}. Paket modülleri yönetir: ödeme, paket değişikliği ya da yeni işletmede şalterler pakete göre yeniden ayarlanır; işletme sayfasında elle sabitlenen şalterler korunur.`;
  }
  if (o.isTrial) {
    const days = o.trialDaysLeft != null ? ` (${o.trialDaysLeft} gün kaldı)` : '';
    return `Deneme sürüyor${days}. Deneme bitince şalterler ödenen pakete, ödeme yoksa ücretsiz Genel pakete göre ayarlanır.`;
  }
  return `${plan}. Paket şalterleri yönetmiyor: işletme sayfasında açtığınız modül açık kalır.`;
}

export default function MemberModulesPanel({ userId, onManage }: { userId: string; onManage?: () => void }) {
  const [data, setData] = useState<ModuleOverview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    fetch(`/api/admin/members/${encodeURIComponent(userId)}/modules`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (cancelled) return;
        if (body && Array.isArray(body.rows)) setData(body as ModuleOverview);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (failed) return <p className="text-[12px] text-[#737373]">Modüller yüklenemedi.</p>;
  if (!data) {
    return (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bz-skeleton h-[44px] rounded-[16px]" />
        ))}
      </div>
    );
  }

  return (
    <div>
      <p className="mb-3 text-[12px] leading-relaxed text-[#525252]">{planLine(data)}</p>
      <ul className="space-y-1.5">
        {data.rows.map((row) => {
          const state = stateOf(row);
          return (
            <li key={row.key} className="flex items-center gap-3 rounded-[16px] bg-pn-canvas px-3 py-2">
              <span className="text-[#737373]">{moduleIcon(row.key, 16)}</span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-pn-ink">{row.name}</span>
              <span className="hidden text-[12px] text-[#737373] sm:inline">{SOURCE_LABEL[moduleSource(row)]}</span>
              <Badge kind={state.kind}>{state.label}</Badge>
            </li>
          );
        })}
      </ul>
      {onManage && (
        <button
          type="button"
          onClick={onManage}
          className="mt-3 text-[12px] text-[#737373] underline underline-offset-4 hover:text-pn-ink"
        >
          Şalterleri işletme sayfasında değiştirin
        </button>
      )}
    </div>
  );
}
