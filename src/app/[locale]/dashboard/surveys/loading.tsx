/** Anketler skeleton: title, state line and the list card, in the wrapper of SurveysClient (CLAUDE.md §40.10). */
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4" aria-busy="true">
      <div className="mb-4 flex items-start justify-between gap-4 lg:mb-6">
        <div>
          <span className="bz-skeleton block h-8 w-36" />
          <span className="bz-skeleton mt-2.5 block h-4 w-52" />
        </div>
        <span className="bz-skeleton block h-11 w-[136px] !rounded-full" />
      </div>
      <ul className="bz-card pn-list px-5 py-2 sm:px-6">
        {[0, 1, 2].map((i) => (
          <li key={i} className="pn-list-row !gap-6">
            <span className="block min-w-0 flex-1 space-y-2">
              <span className="bz-skeleton block h-4 w-56 max-w-full" />
              <span className="bz-skeleton block h-3 w-32" />
            </span>
            <span className="bz-skeleton hidden h-11 w-[136px] !rounded-full sm:block" />
          </li>
        ))}
      </ul>
    </div>
  );
}
