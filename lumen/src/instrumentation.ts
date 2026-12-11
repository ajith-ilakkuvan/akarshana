export async function register() {
  // Fail loudly at server start (not during `next build`) when the secret is missing.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { sessionSecret } = await import("./lib/env");
    sessionSecret();
  }
}
