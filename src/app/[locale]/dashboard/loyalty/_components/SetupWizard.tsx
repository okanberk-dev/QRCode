'use client';

// First loyalty card of a business (§60): a ready card for the sector, its
// rule as sentences, its look; then it is live. Everything is filled in from
// the first step on, so three presses are enough. What the template brings
// beside the rule (birthday gift, tiers …) stands folded under the rule with
// its value, because publishing promises it to customers.
import { useRef, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import {
  WIZARD_BACK_CLASS,
  WIZARD_NEXT_CLASS,
  WizardChoice,
  WizardDraftNote,
  WizardFooter,
  WizardPanel,
  WizardSteps,
} from '@/components/ui/WizardSteps';
import { useStepHistory } from '@/components/ui/useStepHistory';
import { useWizardDraft } from '@/components/ui/useWizardDraft';
import { LOYALTY_TEMPLATES, type LoyaltyTemplate } from '@/lib/loyalty';
import { programProblems, ruleComplete, ruleHeadline, ruleSentence } from '@/lib/loyalty-rule';
import { CardPreview, DetailFields, LookFields, PublishTerms, RuleFields, draftFromTemplate, focusRuleProblem } from './ProgramFields';
import { loyaltyMessage, saveProgram, type ProgramDraft, type ProgramDto, type StatsDto } from './loyalty-client';

interface Kept {
  step: number;
  draft: ProgramDraft;
}

const LAST = 2;

export default function SetupWizard({
  locale,
  restaurantId,
  restaurantName,
  suggested,
  intro,
  onSaved,
}: {
  locale: 'tr' | 'en';
  restaurantId: string;
  restaurantName: string;
  suggested: LoyaltyTemplate['key'];
  /** The other way: join a card the owner already has. Shown on the first step. */
  intro?: ReactNode;
  onSaved: (program: ProgramDto, stats: StatsDto) => void;
}) {
  const tr = locale === 'tr';
  const [first] = useState<Kept>(() => ({ step: 0, draft: draftFromTemplate(suggested, locale) }));
  const [state, setState] = useState<Kept>(first);
  const { step, draft } = state;
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState<'draft' | 'publish' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const headings = useRef<(HTMLHeadingElement | null)[]>([]);

  const go = (to: number) => {
    setTried(false);
    setError(null);
    setState((s) => ({ ...s, step: to }));
    window.requestAnimationFrame(() => {
      headings.current[to]?.focus({ preventScroll: true });
      root.current?.scrollIntoView({ block: 'start' });
    });
  };
  const { leave } = useStepHistory({
    step,
    goTo: (to) => {
      if (to < step && !saving) go(to);
    },
  });
  const kept = useWizardDraft<Kept>({
    name: `loyalty:${restaurantId}`,
    version: 1,
    value: state,
    active: state !== first,
    restore: (value) => {
      if (!value?.draft || !Array.isArray(value.draft.rewards) || !Array.isArray(value.draft.tiers)) return false;
      setState({ step: Math.min(LAST, Math.max(0, Number(value.step) || 0)), draft: value.draft });
    },
  });

  const set = (patch: Partial<ProgramDraft>) => {
    setError(null);
    setState((s) => ({ ...s, draft: { ...s.draft, ...patch } }));
  };
  const problems = programProblems(draft, locale);
  const shown = tried ? problems : null;
  const ruleOk = ruleComplete(problems);

  const next = () => {
    if (step === 1 && !ruleOk) {
      setTried(true);
      focusRuleProblem(problems);
      return;
    }
    go(step + 1);
  };

  const save = async (kind: 'draft' | 'publish') => {
    if (!ruleOk) {
      go(1);
      setTried(true);
      return;
    }
    if (problems.name) {
      setTried(true);
      document.getElementById('loyalty-name')?.focus();
      return;
    }
    setSaving(kind);
    setError(null);
    try {
      const res = await saveProgram(restaurantId, draft, kind === 'publish');
      kept.clear();
      await leave();
      onSaved(res.program, res.stats);
    } catch (err) {
      setError(loyaltyMessage(err, locale));
      setSaving(null);
    }
  };

  const preview = <CardPreview locale={locale} draft={draft} businessName={restaurantName} logoUrl={null} />;
  // The one for this sector first.
  const templates = [...LOYALTY_TEMPLATES].sort((a, b) => Number(b.key === suggested) - Number(a.key === suggested));

  return (
    <div ref={root} className="scroll-mt-20 space-y-5 lg:scroll-mt-4">
      <WizardSteps
        steps={(tr ? ['Hazır kart', 'Kural', 'Görünüm'] : ['Ready card', 'Rule', 'Look']).map((label) => ({ label }))}
        current={step}
        canSelect={(i) => !saving && (i < step || (i === step + 1 && (step !== 1 || ruleOk)))}
        onSelect={go}
        ariaLabel={tr ? 'Kurulum adımları' : 'Setup steps'}
        locale={locale}
      />
      {kept.restored && (
        <WizardDraftNote
          locale={locale}
          onRestart={() => {
            setState(first);
            setTried(false);
            setError(null);
            kept.clear();
          }}
        />
      )}
      {step === 0 && intro}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="min-w-0 space-y-3">
          <div hidden={step !== 0}>
            <WizardPanel
              title={tr ? 'İşinize en yakın kartı seçin' : 'Pick the card closest to your business'}
              description={tr ? 'Her şeyini sonraki adımlarda değiştirebilirsiniz.' : 'You can change all of it in the next steps.'}
              headingId="loyalty-ready"
              headingRef={(el) => void (headings.current[0] = el)}
            >
              <div className="grid gap-2 xl:grid-cols-2">
                {templates.map((t) => {
                  const on = draft.template === t.key;
                  return (
                    <WizardChoice
                      key={t.key}
                      aria-pressed={on}
                      selected={on}
                      title={t.label[locale]}
                      description={ruleSentence(draftFromTemplate(t.key, locale), locale)}
                      onClick={() => {
                        // What was already typed survives a second look at this step.
                        if (!on) set({ ...draftFromTemplate(t.key, locale), accentColor: draft.accentColor });
                      }}
                      className="!px-4"
                    />
                  );
                })}
              </div>
            </WizardPanel>
          </div>

          <div hidden={step !== 1} className="space-y-3">
            {/* The rule itself is the title: it changes with every field under it. */}
            <WizardPanel title={ruleHeadline(draft, locale)} headingId="loyalty-rule" headingRef={(el) => void (headings.current[1] = el)}>
              <RuleFields locale={locale} draft={draft} set={set} problems={shown} />
            </WizardPanel>
            <section className="bz-card px-5 pb-2 pt-5 sm:px-7 sm:pt-6" aria-labelledby="loyalty-extra">
              <h2 id="loyalty-extra" className="pn-card-title mb-1 text-pn-ink">
                {tr ? 'Hazır gelenler' : 'Already filled in'}
              </h2>
              <DetailFields locale={locale} draft={draft} set={set} />
            </section>
          </div>

          <div hidden={step !== 2}>
            <WizardPanel title={tr ? 'Kartın görünümü' : 'The look of the card'} headingId="loyalty-look" headingRef={(el) => void (headings.current[2] = el)}>
              <div className="mb-6 lg:hidden">{preview}</div>
              <LookFields locale={locale} draft={draft} set={set} logoUrl={null} problems={shown} />
              <PublishTerms locale={locale} className="mt-6 border-t border-pn-line pt-4" />
            </WizardPanel>
          </div>
        </div>

        <aside className="max-lg:hidden lg:sticky lg:top-4" aria-label={tr ? 'Müşterinin göreceği kart' : 'What the customer sees'}>
          {preview}
        </aside>
      </div>

      <WizardFooter
        top={
          error ? (
            <p role="alert" className="text-[13px] leading-[1.45] text-pn-negative">
              {error}
            </p>
          ) : undefined
        }
      >
        {step > 0 && (
          <button type="button" className={`${WIZARD_BACK_CLASS} ${step === LAST ? 'max-sm:hidden' : ''}`} disabled={saving !== null} onClick={() => go(step - 1)}>
            {tr ? 'Geri' : 'Back'}
          </button>
        )}
        <span className="flex-1 max-sm:hidden" />
        {step < LAST ? (
          <button type="button" className={WIZARD_NEXT_CLASS} onClick={next}>
            {tr ? 'İleri' : 'Next'}
          </button>
        ) : (
          <>
            <button type="button" className={WIZARD_BACK_CLASS} disabled={saving !== null} aria-busy={saving === 'draft' || undefined} onClick={() => void save('draft')}>
              {saving === 'draft' && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              <span className="sm:hidden">{tr ? 'Taslak' : 'Draft'}</span>
              <span className="max-sm:hidden">{tr ? 'Taslak olarak kaydet' : 'Save as a draft'}</span>
            </button>
            <button type="button" className={WIZARD_NEXT_CLASS} disabled={saving !== null} aria-busy={saving === 'publish' || undefined} onClick={() => void save('publish')}>
              {saving === 'publish' && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {tr ? 'Kartı yayınla' : 'Publish the card'}
            </button>
          </>
        )}
      </WizardFooter>
    </div>
  );
}
