import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SignOutButton } from "@/components/studio/SignOutButton";
import { StudioNav } from "@/components/studio/StudioNav";
import { requireStudioPage } from "@/lib/auth";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const studio = await requireStudioPage();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3.5">
          <Logo href="/studio" />
          <StudioNav />
          <div className="ml-auto flex items-center gap-3">
            <Link href="/studio/settings" className="hidden max-w-[12rem] truncate text-sm text-ink-soft hover:text-ink sm:block">
              {studio.name}
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 sm:py-10">{children}</main>
    </div>
  );
}
