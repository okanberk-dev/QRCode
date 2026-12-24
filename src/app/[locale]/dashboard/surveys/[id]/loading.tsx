/** Survey detail: header, tabs, the numbers and two question cards, in the wrapper of SurveyDetailClient (CLAUDE.md §40.10). */
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4" aria-busy="true">
      <div className="mb-4 lg:mb-6">
        <span className="bz-skeleton block h-4 w-24" />
        <span className="bz-skeleton mt-3 block h-8 w-56 max-w-full" />
        <span className="bz-skeleton mt-2.5 block h-4 w-64 max-w-full" />
      </div>
      <span className="bz-skeleton block h-[50px] w-[190px] !rounded-full lg:h-[42px]" />
      <div className="mt-3 space-y-3">
        <div className="bz-card grid grid-cols-2 gap-x-6 gap-y-4 p-5 sm:p-6 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="block space-y-2">
              <span className="bz-skeleton block h-3.5 w-20" />
              <span className="bz-skeleton block h-7 w-12" />
            </span>
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="bz-card space-y-3 p-5 sm:p-6">
              <span className="bz-skeleton block h-5 w-3/4" />
              <span className="bz-skeleton block h-3.5 w-20" />
              {[0, 1, 2, 3].map((n) => (
                <span key={n} className="bz-skeleton block h-3 w-full" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
