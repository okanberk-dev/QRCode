// Surveys editor skeletons: the same wrapper and cards as SurveyEditorClient,
// so the swap has no layout shift (CLAUDE.md §40.10).

const SHELL = 'relative mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4';

function Head() {
  return (
    <div className="mb-4 lg:mb-6">
      <span className="bz-skeleton block h-4 w-32" />
      <span className="bz-skeleton mt-3 block h-8 w-44" />
      <span className="bz-skeleton mt-2.5 block h-4 w-40" />
    </div>
  );
}

/** `/surveys/new`: ready surveys to choose from. */
export function SurveyPickSkeleton() {
  return (
    <div className={SHELL} aria-busy="true">
      <Head />
      <ul className="grid gap-3 md:grid-cols-2">
        {[0, 1, 2].map((i) => (
          <li key={i} className="bz-card p-5 sm:p-6">
            <span className="bz-skeleton block h-5 w-44" />
            <span className="bz-skeleton mt-2 block h-3.5 w-28" />
            <span className="mt-6 block space-y-4">
              {[0, 1, 2].map((n) => (
                <span key={n} className="bz-skeleton block h-4 w-full" />
              ))}
            </span>
            <span className="mt-7 flex gap-2">
              <span className="bz-skeleton block h-11 flex-1 !rounded-full" />
              <span className="bz-skeleton block h-11 w-24 !rounded-full" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** `/surveys/[id]/edit`: the form and, on a wide and tall screen, the phone. */
export default function SurveyEditorSkeleton() {
  return (
    <div className={SHELL} aria-busy="true">
      <Head />
      <div className="[@media(min-width:1024px)_and_(min-height:740px)]:grid [@media(min-width:1024px)_and_(min-height:740px)]:grid-cols-[minmax(0,1fr)_380px] [@media(min-width:1024px)_and_(min-height:740px)]:items-start [@media(min-width:1024px)_and_(min-height:740px)]:gap-6">
        <div className="min-w-0 space-y-3">
          <div className="bz-card space-y-3 p-5 sm:p-6">
            <span className="bz-skeleton block h-4 w-20" />
            <span className="bz-skeleton block h-[46px] w-full !rounded-full" />
            <span className="bz-skeleton block h-4 w-28" />
          </div>
          <div className="bz-card p-5 sm:p-6">
            <span className="bz-skeleton block h-5 w-24" />
            <ul className="pn-list">
              {[0, 1, 2].map((i) => (
                <li key={i} className="space-y-3 py-5">
                  <span className="bz-skeleton block h-3.5 w-16" />
                  <span className="bz-skeleton block h-[46px] w-full !rounded-full" />
                  <span className="bz-skeleton block h-4 w-40" />
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="hidden self-start [@media(min-width:1024px)_and_(min-height:740px)]:block">
          <div className="mx-auto aspect-[9/16] w-full max-w-[360px] rounded-[32px] bg-pn-line" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
