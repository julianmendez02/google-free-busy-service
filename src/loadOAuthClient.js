const fs = require("fs");
const path = require("path");

const PROJECT_ROOT = path.join(__dirname, "..");

const DEFAULT_OAUTH_FILES = ["oauth-client.local.json", "oauth-client.json"];

/**
 * Fills GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET when missing.
 * Order (first hit wins):
 * 1) Already set in env — no-op
 * 2) GOOGLE_OAUTH_CLIENT_JSON_B64 — base64 of the whole client_secret JSON
 * 3) GOOGLE_OAUTH_CLIENT_JSON — if value starts with "{", parse as inline JSON; else treat as file path (relative to app root or absolute)
 * 4) oauth-client.local.json or oauth-client.json next to package.json
 */
function applyOAuthClientFromEnv() {
  if (process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET) {
    return;
  }

  /** @type {Record<string, unknown> | null} */
  let raw = null;

  const b64 = (process.env.GOOGLE_OAUTH_CLIENT_JSON_B64 || "").trim().replace(/\s+/g, "");
  if (b64) {
    try {
      raw = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
    } catch {
      console.warn("loadOAuthClient: GOOGLE_OAUTH_CLIENT_JSON_B64 is not valid base64 JSON");
    }
  }

  const inline = (process.env.GOOGLE_OAUTH_CLIENT_JSON || "").trim();
  if (!raw && inline.startsWith("{")) {
    try {
      raw = JSON.parse(inline);
    } catch {
      console.warn("loadOAuthClient: GOOGLE_OAUTH_CLIENT_JSON inline JSON parse failed");
    }
  }

  if (!raw && inline && !inline.startsWith("{")) {
    const abs = path.isAbsolute(inline) ? inline : path.join(PROJECT_ROOT, inline);
    if (fs.existsSync(abs)) {
      raw = JSON.parse(fs.readFileSync(abs, "utf8"));
    }
  }

  if (!raw) {
    for (const name of DEFAULT_OAUTH_FILES) {
      const p = path.join(PROJECT_ROOT, name);
      if (fs.existsSync(p)) {
        raw = JSON.parse(fs.readFileSync(p, "utf8"));
        break;
      }
    }
  }

  if (!raw) return;

  const web = raw.web || raw.installed;
  if (web && typeof web === "object" && web.client_id && web.client_secret) {
    if (!process.env.GOOGLE_OAUTH_CLIENT_ID) {
      process.env.GOOGLE_OAUTH_CLIENT_ID = String(web.client_id);
    }
    if (!process.env.GOOGLE_OAUTH_CLIENT_SECRET) {
      process.env.GOOGLE_OAUTH_CLIENT_SECRET = String(web.client_secret);
    }
  }
}

module.exports = { applyOAuthClientFromEnv };
