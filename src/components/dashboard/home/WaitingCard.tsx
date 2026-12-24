import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, Clock, Link2, Users } from 'lucide-react';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import type { DashboardTask, TaskType } from '@/lib/dashboard-tasks';

/**
 * "Sizi bekleyenler" on the owner home: the unanswered 1–3★ feedback itself
 * (who, what they wrote, where, when) instead of a counter, oldest first, and
 * one button into the inbox. Other open jobs (staff asking for leave, a review
 * link that does not open, customers who stopped coming) sit under it as
 * quiet rows.
 */
export interface WaitingItem {
  id: string;
  name: string;
  rating: number;
  /** What the customer wrote; missing when they only gave stars. */
  quote?: string;
  place?: string;
  /** "3 gün önce" */
  when: string;
  href: string;
}

const TASK_ICON: Record<TaskType, typeof Users> = { reply: ArrowRight, staff: Clock, platform: Link2, reminder: Users };

export function WaitingCard({
  items,
  total,
  inboxHref,
  tasks,
  isTr,
  className = '',
}: {
  items: WaitingItem[];
  /** Every waiting piece of feedback, not only the ones listed. */
  total: number;
  inboxHref: string;
  tasks: DashboardTask[];
  isTr: boolean;
  className?: string;
}) {
  const more = total - items.length;
  return (
    <section className={`bz-card flex min-w-0 flex-col p-5 sm:p-6 ${className}`} aria-labelledby="home-waiting">
      <header className="flex items-start justify-between gap-3">
        <h2 id="home-waiting" className="pn-card-title min-h-[44px] pt-1 text-pn-ink">
          {isTr ? 'Sizi bekleyenler' : 'Waiting for you'}
        </h2>
        {total > 0 && (
          <span
            className="inline-flex h-8 min-w-[32px] items-center justify-center rounded-full bg-pn-accent px-2.5 text-[14px] font-medium text-white"
            aria-label={isTr ? `${total} geri bildirim yanıt bekliyor` : `${total} waiting for a reply`}
          >
            {total}
          </span>
        )}
      </header>

      {items.length > 0 ? (
        <>
          <ul className="pn-list flex-1">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="pn-list-row !items-start">
                  <RatingBadge rating={item.rating} isTr={isTr} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-medium text-pn-ink">{item.name}</span>
                      <span className="shrink-0 text-[13px] text-[#737373]">{item.when}</span>
                    </span>
                    <span className={`mt-0.5 line-clamp-2 text-[14px] leading-[1.45] ${item.quote ? 'text-[#404040]' : 'text-[#737373]'}`}>
                      {item.quote ?? (isTr ? 'Yalnız puan verdi, yorum yazmadı.' : 'Rated without writing anything.')}
                    </span>
                    {item.place && <span className="mt-0.5 block truncate text-[13px] text-[#737373]">{item.place}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href={inboxHref} className="bz-btn-primary mt-3 w-full justify-center">
            {isTr ? 'Yanıtlamaya başla' : 'Start replying'}
            {more > 0 && <span className="text-white/70">{isTr ? `${more} tane daha var` : `${more} more`}</span>}
          </Link>
        </>
      ) : (
        <div className="flex items-start gap-3.5 pt-1">
          <span aria-hidden="true" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pn-olive text-pn-ink">
            <Check size={18} strokeWidth={2.4} />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-medium text-pn-ink">
              {isTr ? 'Yanıt bekleyen geri bildirim yok' : 'Nothing is waiting for a reply'}
            </p>
            <p className="mt-1 text-[14px] leading-[1.5] text-[#737373]">
              {isTr
                ? 'Bir müşteri 1-3 yıldız verip e-posta bıraktığında burada görünür.'
                : 'When a customer gives 1-3 stars and leaves an e-mail, it shows up here.'}
            </p>
          </div>
        </div>
      )}

      {tasks.length > 0 && (
        <ul className="mt-auto flex flex-col gap-2 pt-5">
          {tasks.map((task) => {
            const Icon = TASK_ICON[task.type];
            return (
              <li key={task.id}>
                <Link href={task.href} className="pn-row group">
                  <span className="pn-row-icon" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium leading-snug text-pn-ink">{task.title}</span>
                    {task.meta && <span className="mt-0.5 block text-[13px] leading-snug text-[#737373]">{task.meta}</span>}
                  </span>
                  <ArrowUpRight
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 text-[#8A8A8A] transition-transform duration-200 group-hover:rotate-45 group-hover:text-pn-ink"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default WaitingCard;
