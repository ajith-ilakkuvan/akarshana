"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/studio", label: "Galleries", match: (p: string) => p === "/studio" || p.startsWith("/studio/galleries") },
  { href: "/studio/orders", label: "Orders", match: (p: string) => p.startsWith("/studio/orders") },
  { href: "/studio/settings", label: "Settings", match: (p: string) => p.startsWith("/studio/settings") },
];

export function StudioNav() {
  const path = usePathname();
  return (
    <nav className="flex items-center gap-1 text-sm">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={`rounded-full px-3 py-1.5 transition ${l.match(path) ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-deep hover:text-ink"}`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
