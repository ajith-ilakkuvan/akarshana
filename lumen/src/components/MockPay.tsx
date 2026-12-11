"use client";

import { useState } from "react";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";

export function MockPay({ orderId, token, gallerySlug }: { orderId: string; token: string; gallerySlug: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState<"pay" | "cancel" | null>(null);

  async function go(action: "pay" | "cancel") {
    setBusy(action);
    try {
      await api(`/api/checkout/mock/${orderId}`, { body: { token, action } });
      window.location.href = action === "pay" ? `/order/${token}` : `/g/${gallerySlug}?checkout=cancelled`;
    } catch (e) {
      toast((e as Error).message, "error");
      setBusy(null);
    }
  }

  return (
    <div className="mt-6 space-y-3">
      <div className="rounded-lg border border-line bg-white px-3.5 py-2.5 font-mono text-sm text-ink-mute">4242 4242 4242 4242 · 12/34 · 123</div>
      <button className="btn-accent w-full py-3" disabled={!!busy} onClick={() => go("pay")}>{busy === "pay" ? "Processing…" : "Pay (test)"}</button>
      <button className="btn-ghost w-full" disabled={!!busy} onClick={() => go("cancel")}>Cancel and return to gallery</button>
    </div>
  );
}
