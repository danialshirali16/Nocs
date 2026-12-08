import path from "node:path"

function env(name: string, fallback: string): string {
  const value = process.env[name]
  return value === undefined || value === "" ? fallback : value
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const value = Number.parseInt(raw, 10)
  return Number.isFinite(value) && value > 0 ? value : fallback
}

const baseUrl = env("NOCS_BASE_URL", "http://localhost:3000").replace(/\/+$/, "")
const baseOrigin = new URL(baseUrl).origin
const baseHost = new URL(baseUrl).host

export const config = {
  dataDir: path.resolve(env("NOCS_DATA_DIR", "./data")),
  baseUrl,
  baseOrigin,
  allowedOrigins: new Set(
    env("NOCS_ALLOWED_ORIGINS", baseOrigin)
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
  ),
  allowedHosts: new Set(
    env("NOCS_ALLOWED_HOSTS", baseHost)
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
  ),
  cookieName: baseUrl.startsWith("https://") ? "__Host-nocs_session" : "nocs_session",
  cookieSecure: baseUrl.startsWith("https://"),
  sessionDays: envInt("NOCS_SESSION_DAYS", 7),
  tokenMaxDays: envInt("NOCS_TOKEN_MAX_DAYS", 365),
  documentMaxBytes: envInt("NOCS_DOCUMENT_MAX_BYTES", 2 * 1024 * 1024),
  loginWindowMinutes: envInt("NOCS_LOGIN_WINDOW_MINUTES", 15),
  loginMaxAttempts: envInt("NOCS_LOGIN_MAX_ATTEMPTS", 10),
  bootstrapAdminEmail: env("NOCS_ADMIN_EMAIL", "admin@nocs.local"),
  bootstrapAdminPassword: process.env.NOCS_ADMIN_PASSWORD ?? "",
  maintenanceLockPath: path.join(path.resolve(env("NOCS_DATA_DIR", "./data")), ".maintenance.lock"),
} as const

export function workspaceRepoDir(workspaceId: string): string {
  return path.join(config.dataDir, "workspaces", workspaceId, "repo")
}

export function databasePath(): string {
  return path.join(config.dataDir, "nocs.db")
}
