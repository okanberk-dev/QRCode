import BusinessMark from '../BusinessMark';

/** Head of a card page: whose card this is, in one slim line. */
export default function BusinessRow({ name, logoUrl, accentColor }: { name: string; logoUrl: string | null; accentColor: string | null }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <BusinessMark name={name} logoUrl={logoUrl} accentColor={accentColor} size={36} />
      <span className="truncate text-[17px] font-semibold tracking-[-0.02em]">{name}</span>
    </span>
  );
}
