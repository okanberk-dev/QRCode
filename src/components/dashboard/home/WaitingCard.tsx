import Link from 'next/link';
import { Clock, Link2, MessageSquare, Users } from 'lucide-react';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import type { DashboardTask, TaskType } from '@/lib/dashboard-tasks';

/**
 * "Sizi bekleyenler" on the owner home: the unanswered 1–3★ feedback itself
 * (who, what they wrote, where, when) instead of a counter, newest first, and
 * one button into the inbox. Other open jobs (staff asking for leave, a review
 * link that does not open, customers who stopped coming) follow as rows of the
 * same list. With nothing waiting it is one sentence.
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

const TASK_ICON: Record<TaskType, typeof Users> = { reply: MessageSquare, staff: Clock, platform: Link2, reminder: Users };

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
    <section className={`bz-card min-w-0 p-5 sm:p-6 ${className}`} aria-labelledby="home-waiting">
      <header className="pn-card-head !justify-start !gap-2 !mb-1">
        <h2 id="home-waiting" className="pn-card-title text-pn-ink">
          {isTr ? 'Sizi bekleyenler' : 'Waiting for you'}
        </h2>
        {total > 0 && (
          <span
            className="pn-card-title text-pn-muted"
            aria-label={isTr ? `${total} geri bildirim yanıt bekliyor` : `${total} waiting for a reply`}
          >
            {total}
          </span>
        )}
      </header>

      {items.length === 0 && tasks.length === 0 && (
        <p className="mt-1.5 text-[14px] leading-[1.55] text-pn-muted">
          {isTr
            ? 'Şu an bekleyen bir şey yok. Bir müşteri 1-3 yıldız verip e-posta bıraktığında burada görünür.'
            : 'Nothing is waiting right now. When a customer gives 1-3 stars and leaves an e-mail, it shows up here.'}
        </p>
      )}

      {items.length > 0 && (
        <>
          <ul className="pn-list">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="pn-list-row !items-start">
                  <RatingBadge rating={item.rating} isTr={isTr} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-medium text-pn-ink">{item.name}</span>
                      <span className="shrink-0 text-[13px] text-pn-muted">{item.when}</span>
                    </span>
                    <span className={`mt-0.5 line-clamp-2 text-[14px] leading-[1.45] ${item.quote ? 'text-pn-ink' : 'text-pn-muted'}`}>
                      {item.quote ?? (isTr ? 'Yalnız puan verdi, yorum yazmadı.' : 'Rated without writing anything.')}
                    </span>
                    {item.place && <span className="mt-0.5 block truncate text-[13px] text-pn-muted">{item.place}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href={inboxHref} className="bz-btn-primary mt-2 w-full justify-center">
            {isTr ? 'Yanıtlamaya başla' : 'Start replying'}
            {more > 0 && <span className="text-white/70">{isTr ? `${more} tane daha var` : `${more} more`}</span>}
          </Link>
        </>
      )}

      {tasks.length > 0 && (
        <ul className={`pn-list ${items.length > 0 ? 'mt-4 border-t border-pn-line pt-1' : ''} -mb-2`}>
          {tasks.map((task) => {
            const Icon = TASK_ICON[task.type];
            return (
              <li key={task.id}>
                <Link href={task.href} className="pn-list-row">
                  <span className="inline-flex w-10 shrink-0 justify-center text-pn-muted" aria-hidden="true">
                    <Icon size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium leading-snug text-pn-ink">{task.title}</span>
                    {task.meta && <span className="mt-0.5 block text-[13px] leading-snug text-pn-muted">{task.meta}</span>}
                  </span>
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
