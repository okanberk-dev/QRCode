import AuditBuilderSkeleton from '@/components/audits/AuditBuilderSkeleton';

/** Yeni denetim: sayfa ilk adımda (şablon ya da boş başlangıç) açılır (CLAUDE.md §40.10). */
export default function Loading() {
  return <AuditBuilderSkeleton mode="create" />;
}
