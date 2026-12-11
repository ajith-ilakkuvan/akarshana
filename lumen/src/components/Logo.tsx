import Link from "next/link";
import { APP_NAME } from "@/lib/config";

export function Logo({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`group inline-flex items-center gap-2 ${className}`}>
      <span aria-hidden className="relative inline-block h-5 w-5 rounded-full bg-accent">
        <span className="absolute inset-[5px] rounded-full bg-paper" />
      </span>
      <span className="font-serif text-xl tracking-tight">{APP_NAME}</span>
    </Link>
  );
}
