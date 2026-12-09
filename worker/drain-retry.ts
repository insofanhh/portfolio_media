export function pendingRetryDelay(runAt: Date, now = Date.now()) {
  const remaining = runAt.getTime() - now;
  if (remaining <= 0) return 0;
  return remaining > 0 && remaining <= 125_000 ? Math.min(remaining, 2_000) : null;
}
