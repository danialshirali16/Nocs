export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { runStartupReconciliation } = await import("@/server/startup")
    await runStartupReconciliation()
  }
}
