import Link from "next/link";
import { Logo } from "@/components/Logo";
import { APP_NAME } from "@/lib/config";
import { getStudioId } from "@/lib/auth";

const FEATURES = [
  { n: "01", t: "Deliver", d: "Drag in a whole shoot. Clients get a private, PIN-protected gallery that looks as good as your work." },
  { n: "02", t: "Proof", d: "Clients heart their favourites and send a selection straight back to you. No spreadsheets of file names." },
  { n: "03", t: "Protect", d: "Watermarked previews, expiry dates and per-gallery download rules. Originals are never public." },
  { n: "04", t: "Sell", d: "Prints and paid downloads with a price list you control. Checkout through Stripe, payouts to you." },
];

export default async function Home() {
  const signedIn = !!(await getStudioId());
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          {signedIn ? (
            <Link href="/studio" className="btn-primary">Open studio</Link>
          ) : (
            <>
              <Link href="/login" className="btn px-4 text-ink-soft hover:text-ink">Sign in</Link>
              <Link href="/signup" className="btn-primary">Start free</Link>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-6 pb-20 pt-16 sm:pt-24">
          <p className="eyebrow animate-rise">Client galleries for photo studios</p>
          <h1 className="animate-rise mt-6 max-w-4xl font-serif text-5xl leading-[1.04] tracking-tight sm:text-7xl">
            Hand over the shoot<br />
            <em className="font-normal text-accent">the way it deserves.</em>
          </h1>
          <p className="animate-rise mt-8 max-w-xl text-lg leading-relaxed text-ink-soft">
            {APP_NAME} turns a folder of photographs into a calm, editorial delivery page — with favourites, proofing,
            downloads and a print shop built in.
          </p>
          <div className="animate-rise mt-10 flex flex-wrap gap-3">
            <Link href="/signup" className="btn-accent px-6 py-3 text-[15px]">Create your studio</Link>
            <Link href="/login" className="btn-ghost px-6 py-3 text-[15px]">Try the demo account</Link>
          </div>
          <p className="mt-4 text-xs text-ink-mute">Demo: demo@lumen.test / demo1234 (after running the seed)</p>
        </section>

        <section className="border-t border-line bg-paper-card">
          <div className="mx-auto grid max-w-6xl gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.n} className="bg-paper-card p-8">
                <p className="font-serif text-sm text-accent">{f.n}</p>
                <h2 className="mt-3 font-serif text-2xl">{f.t}</h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-soft">{f.d}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-6 py-10 text-xs text-ink-mute">
        © {new Date().getFullYear()} {APP_NAME}
      </footer>
    </div>
  );
}
