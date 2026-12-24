import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';
import {
  CELL_MENU, CELL_NAME, CELL_PHOTO, CELL_PRICE, CELL_STATUS, FROM_MEDIUM, ROW_BASE, ROW_FULL, ROW_MEDIUM, ROW_NARROW,
} from './_components/outline/row-layout';

/**
 * Menu Studio skeleton (spec §11, CLAUDE.md §40.10). Default export imported
 * by this segment, by `MenuStudio` (menu or role still loading), by the
 * `?preview=1` screen and by `dashboard/menu/loading.tsx` + `MenuHubRedirect`.
 * Same boxes as the studio: title with one state line, (<1024) the view switch
 * and the sticky bar with search, filter and category chips / (≥1024) the
 * sticky toolbar, two rows below 1600 and one from 1600, then
 * [category rail (≥1600) | outline | right column]. Rows use `row-layout.ts`,
 * so a row has the same tier geometry here as in the studio. `min-[100rem]` is
 * 1600 px written in rem so it sorts after `xl:`.
 */
export default function MenuBuilderSkeleton() {
  return (
    <SkPageShell max={1600} space={3}>
      {/* PageHeader: title and main action, then the state of the menu in one line */}
      <div>
        <div className="flex items-center justify-between gap-4">
          <SkBox className="h-8 w-28" />
          <div className="flex shrink-0 items-center gap-2">
            <SkBox className="h-11 w-11 rounded-full" />
            <SkBox className="hidden h-11 w-28 rounded-full lg:block" />
            <SkBox className="hidden h-11 w-24 rounded-full lg:block" />
            <SkBox className="h-11 w-28 rounded-full" />
          </div>
        </div>
        <SkBox className="mt-2.5 h-4 w-64 max-w-full" />
      </div>

      {/* ≥1024: sticky toolbar */}
      <div className="hidden lg:block">
        <div className="flex h-14 items-center gap-2">
          <SkBox className="h-11 w-[260px] shrink-0 rounded-full xl:w-[320px]" />
          <SkBox className="h-11 w-28 rounded-full" />
          <SkBox className="h-11 w-[168px] rounded-full" />
          <SkBox className="ml-auto h-11 w-11 rounded-full" />
        </div>
        <div className="flex h-14 items-center gap-2 min-[1600px]:hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkBox key={i} className="h-11 w-28 rounded-full" />
          ))}
        </div>
      </div>

      {/* <1024: view switch, then search, filter and category chips in one bar */}
      <SkBox className="hidden h-[50px] w-[260px] rounded-full sm:block lg:hidden" />
      <div className="flex h-[52px] items-center gap-2 overflow-hidden lg:hidden">
        <SkBox className="h-11 w-11 shrink-0 rounded-full" />
        <SkBox className="h-11 w-11 shrink-0 rounded-full" />
        {Array.from({ length: 4 }).map((_, i) => (
          <SkBox key={i} className="h-11 w-28 shrink-0 rounded-full" />
        ))}
      </div>

      {/* Category rail (≥1600) | outline | right column */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-3 xl:grid-cols-[minmax(0,1fr)_360px] min-[100rem]:grid-cols-[184px_minmax(0,1fr)_380px]">
        <div className="bz-card sticky top-[72px] hidden self-start p-2 min-[1600px]:block" aria-hidden="true">
          <SkBox className="mx-2 mb-1.5 mt-1 h-3 w-20" />
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex h-10 items-center gap-2 px-2">
              <SkBox className="h-3.5 flex-1" />
              <SkBox className="h-3 w-4" />
            </div>
          ))}
        </div>
        <div className="@container/outline min-w-0 space-y-3">
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, s) => (
              <div key={s} className="bz-card overflow-hidden p-0">
                <div className="flex min-h-[48px] items-center gap-2 border-b border-pn-line px-4 py-0.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <SkBox className="h-4 w-40" />
                    <SkBox className="h-3 w-14" />
                  </div>
                  <SkBox className="h-5 w-5" />
                  <SkBox className="ml-3 h-5 w-5" />
                </div>
                <ul className="divide-y divide-pn-line">
                  {Array.from({ length: 4 }).map((__, r) => (
                    <li key={r} className={`${ROW_BASE} ${ROW_NARROW} ${ROW_MEDIUM} ${ROW_FULL}`}>
                      <div className={CELL_PHOTO}>
                        <SkBox className="h-12 w-12 rounded-[10px] pointer-fine:@min-[480px]/outline:h-10 pointer-fine:@min-[480px]/outline:w-10" />
                      </div>
                      <div className={CELL_NAME}>
                        <SkBox className="h-4 w-40 max-w-full" />
                        <div className={`mt-1.5 ${FROM_MEDIUM}`}>
                          <SkBox className="h-3 w-56 max-w-full" />
                        </div>
                      </div>
                      <div className={`${CELL_PRICE} !my-0`}>
                        <SkBox className="mt-1.5 h-4 w-12" />
                      </div>
                      <div className={CELL_STATUS}>
                        <SkBox className="h-8 w-14 rounded-full pointer-fine:h-[28px] pointer-fine:w-[46px]" />
                      </div>
                      <div className={CELL_MENU}>
                        <SkBox className="h-5 w-5" />
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="flex h-12 items-center border-t border-pn-line px-4">
                  <SkBox className="h-3.5 w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bz-card sticky top-[128px] hidden max-h-[calc(100dvh-230px)] flex-col self-start overflow-hidden p-0 lg:flex min-[1600px]:top-[72px] min-[1600px]:max-h-[calc(100dvh-174px)]">
          <div className="flex h-12 items-center gap-2 border-b border-pn-line px-4">
            <SkBox className="h-3.5 w-36" />
            <SkBox className="ml-auto h-7 w-24 rounded-[14px]" />
          </div>
          <div className="px-4 py-4">
            <div
              className="mx-auto w-[288px] max-w-full rounded-[40px] bg-pn-line xl:w-[308px]"
              style={{ height: 'min(640px, calc(100dvh - 310px))' }}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
    </SkPageShell>
  );
}
