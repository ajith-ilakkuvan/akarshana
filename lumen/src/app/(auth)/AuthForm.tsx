"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      await api(`/api/auth/${mode}`, {
        body: { name: f.get("name") ?? undefined, email: f.get("email"), password: f.get("password") },
      });
      router.replace("/studio");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {mode === "signup" && (
        <div>
          <label className="label" htmlFor="name">Studio name</label>
          <input id="name" name="name" className="input" required minLength={2} autoComplete="organization" placeholder="Northlight Studio" />
        </div>
      )}
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" className="input" required autoComplete="email" placeholder="you@studio.com" />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          className="input"
          required
          minLength={mode === "signup" ? 8 : 1}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          placeholder={mode === "signup" ? "At least 8 characters" : ""}
        />
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
        {busy ? "One moment…" : mode === "signup" ? "Create studio" : "Sign in"}
      </button>
      <p className="pt-2 text-center text-sm text-ink-soft">
        {mode === "signup" ? (
          <>Already have a studio? <Link className="text-accent underline-offset-4 hover:underline" href="/login">Sign in</Link></>
        ) : (
          <>New here? <Link className="text-accent underline-offset-4 hover:underline" href="/signup">Create a studio</Link></>
        )}
      </p>
    </form>
  );
}
