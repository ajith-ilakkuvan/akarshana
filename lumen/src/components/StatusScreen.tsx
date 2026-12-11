import { Logo } from "./Logo";

/** Friendly full-page message for expired, unpublished or missing galleries and orders. */
export function StatusScreen({
  eyebrow,
  title,
  children,
  studioName,
}: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
  studioName?: string;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-16 text-center">
      <div className="animate-rise max-w-md">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-4 font-serif text-4xl leading-tight tracking-tight sm:text-5xl">{title}</h1>
        <div className="mt-5 text-[15px] leading-relaxed text-ink-soft">{children}</div>
        {studioName && <p className="mt-10 text-sm text-ink-mute">{studioName}</p>}
      </div>
      <div className="mt-16 opacity-60">
        <Logo />
      </div>
    </main>
  );
}
