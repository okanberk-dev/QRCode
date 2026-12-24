'use client';

// "Program" tab (§60): the rule as one sentence the owner can read out, the
// fields that change it, the look, and the rest folded with its value. The
// card stands beside it. Nothing is saved until "Kaydet"; the bar with it
// shows only while there is something to save.
import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { WizardFooter } from '@/components/ui/WizardSteps';
import { programProblems, ruleComplete, ruleHeadline } from '@/lib/loyalty-rule';
import { useUnsavedGuard } from '../../surveys/_components/useUnsavedGuard';
import { CardPreview, DetailFields, LookFields, RuleFields, focusRuleProblem } from './ProgramFields';
import { draftFromProgram, draftToBody, loyaltyMessage, saveProgram, type ProgramDraft, type ProgramDto, type StatsDto } from './loyalty-client';

export default function ProgramEditor({
  locale,
  restaurantId,
  restaurantName,
  program,
  kindLocked,
  canManage,
  onSaved,
}: {
  locale: 'tr' | 'en';
  restaurantId: string;
  restaurantName: string;
  program: ProgramDto;
  /** Members already exist: the card type can no longer change. */
  kindLocked: boolean;
  canManage: boolean;
  onSaved: (program: ProgramDto, stats: StatsDto) => void;
}) {
  const tr = locale === 'tr';
  const [draft, setDraft] = useState<ProgramDraft>(() => draftFromProgram(program));
  const [saved, setSaved] = useState<ProgramDraft>(draft);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ good: boolean; text: string } | null>(null);
  const dirty = useMemo(() => JSON.stringify(draftToBody(draft)) !== JSON.stringify(draftToBody(saved)), [draft, saved]);
  const { dialog } = useUnsavedGuard(dirty, locale);
  const problems = programProblems(draft, locale);
  const shown = tried ? problems : null;
  const logoUrl = program.portal.logoUrl;
  const sentence = ruleHeadline(draft, locale);

  const set = (patch: Partial<ProgramDraft>) => {
    setMessage(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const save = async () => {
    if (!ruleComplete(problems) || problems.name) {
      setTried(true);
      if (ruleComplete(problems)) document.getElementById('loyalty-name')?.focus();
      else focusRuleProblem(problems);
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      // Publishing and pausing are their own buttons; saving keeps what is so now.
      const res = await saveProgram(restaurantId, draft, program.isActive);
      const next = draftFromProgram(res.program);
      setDraft(next);
      setSaved(next);
      setTried(false);
      setMessage({ good: true, text: tr ? 'Kaydedildi, müşterilerin kartında görünüyor.' : 'Saved; customers see it on their card.' });
      onSaved(res.program, res.stats);
    } catch (err) {
      setMessage({ good: false, text: loyaltyMessage(err, locale) });
    } finally {
      setSaving(false);
    }
  };

  const preview = <CardPreview locale={locale} draft={draft} businessName={restaurantName} logoUrl={logoUrl} />;

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <div className="min-w-0 space-y-3">
        <section className="bz-card p-5 sm:p-6" aria-labelledby="program-rule">
          <h2 id="program-rule" className="max-w-[34ch] text-[20px] font-medium leading-[1.35] tracking-[-0.015em] text-pn-ink [text-wrap:balance]">
            {sentence}
          </h2>
          {canManage ? (
            <div className="mt-6">
              <RuleFields locale={locale} draft={draft} set={set} kindLocked={kindLocked} problems={shown} />
            </div>
          ) : (
            <p className="mt-2 text-[14px] text-pn-muted">{tr ? 'Programı işletme sahibi ya da yönetici değiştirir.' : 'The owner or a manager changes the programme.'}</p>
          )}
        </section>

        {canManage && (
          <>
            <section className="bz-card p-5 sm:p-6" aria-labelledby="program-look">
              <h2 id="program-look" className="pn-card-title mb-5 text-pn-ink">
                {tr ? 'Görünüm' : 'Look'}
              </h2>
              <LookFields locale={locale} draft={draft} set={set} logoUrl={logoUrl} problems={shown} />
              <div className="mt-6 lg:hidden">{preview}</div>
            </section>
            <section className="bz-card px-5 pb-2 pt-5 sm:px-6 sm:pt-6" aria-labelledby="program-details">
              <h2 id="program-details" className="pn-card-title mb-1 text-pn-ink">
                {tr ? 'Ayrıntılar' : 'Details'}
              </h2>
              <DetailFields locale={locale} draft={draft} set={set} />
            </section>
          </>
        )}

        {message && !dirty && (
          <p role="status" className={`px-1 text-[14px] ${message.good ? 'text-pn-positive' : 'text-pn-negative'}`}>
            {message.text}
          </p>
        )}
        {canManage && dirty && (
          <WizardFooter
            variant="float"
            top={
              message && !message.good ? (
                <p role="alert" className="text-[13px] leading-[1.45] text-pn-negative">
                  {message.text}
                </p>
              ) : undefined
            }
          >
            <span className="flex-1 pl-3 text-[13px] text-pn-muted max-sm:hidden">{tr ? 'Kaydedilmemiş değişiklikler var.' : 'There are unsaved changes.'}</span>
            <button
              type="button"
              className="bz-btn !bg-pn-canvas max-sm:flex-1"
              disabled={saving}
              onClick={() => {
                setDraft(saved);
                setTried(false);
                setMessage(null);
              }}
            >
              {tr ? 'Vazgeç' : 'Discard'}
            </button>
            <button type="button" className="bz-btn-primary max-sm:flex-1" disabled={saving} aria-busy={saving || undefined} onClick={() => void save()}>
              {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {tr ? 'Kaydet' : 'Save'}
            </button>
          </WizardFooter>
        )}
      </div>

      <aside className="max-lg:hidden lg:sticky lg:top-4" aria-label={tr ? 'Müşterinin göreceği kart' : 'What the customer sees'}>
        {preview}
        <p className="mt-3 text-center text-[13px] text-pn-muted">{tr ? 'Müşterinin göreceği kart' : 'What the customer sees'}</p>
      </aside>
      {dialog}
    </div>
  );
}
