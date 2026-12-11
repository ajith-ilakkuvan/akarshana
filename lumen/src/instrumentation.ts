export async function register() {
  // Fail loudly at server start (not during `next build`) when the secret is missing.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { sessionSecret } = await import("./lib/env");
    sessionSecret();
    // Resume any face indexing left over from a restart, then keep the
    // expiry clean-up ticking.
    const { kickFaceWorker } = await import("./lib/faces/worker");
    setTimeout(kickFaceWorker, 5_000).unref?.();
    setInterval(kickFaceWorker, 60 * 60 * 1000).unref?.();
  }
}
