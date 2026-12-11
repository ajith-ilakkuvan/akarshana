/** Formatting helpers shared by server and client components. */
export function formatDate(iso: string | Date | null | undefined, withTime = false): string {
  if (!iso) return "";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
    timeZone: withTime ? undefined : "UTC",
  });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export const POLICY_LABEL: Record<string, string> = {
  NONE: "No downloads",
  WEB: "Free web-size downloads",
  FULL: "Free full-resolution downloads",
  PAID: "Paid downloads",
};
