const fs = require("fs");
const path = require("path");

/** Repo root (folder with package.json), not process.cwd() — fixes missing key when npm/node is started elsewhere. */
const PROJECT_ROOT = path.join(__dirname, "..");

/** Project-root JSON files checked when GOOGLE_APPLICATION_CREDENTIALS is unset (first match wins). */
const DEFAULT_LOCAL_CANDIDATES = ["service-account.local.json", "service-account.json"];

/**
 * Resolves optional local key file: explicit GOOGLE_SERVICE_ACCOUNT_LOCAL_FILE, else first existing default name.
 * @returns {string | null}
 */
function resolveImplicitServiceAccountPath() {
  const override = (process.env.GOOGLE_SERVICE_ACCOUNT_LOCAL_FILE || "").trim();
  if (override) {
    const p = path.isAbsolute(override) ? override : path.join(PROJECT_ROOT, override);
    return fs.existsSync(p) ? p : null;
  }
  for (const name of DEFAULT_LOCAL_CANDIDATES) {
    const p = path.join(PROJECT_ROOT, name);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Loads service account JSON from:
 * 1) GOOGLE_APPLICATION_CREDENTIALS — file path (GCP download)
 * 2) service-account.local.json or service-account.json in project root (or GOOGLE_SERVICE_ACCOUNT_LOCAL_FILE)
 * 3) GOOGLE_SERVICE_ACCOUNT_JSON_B64 — base64 of the whole JSON (one line in .env)
 * 4) GOOGLE_SERVICE_ACCOUNT_JSON — raw JSON string (must be one line in .env)
 */
function loadServiceAccount() {
  const filePath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim();
  const b64 = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON_B64 || "").trim().replace(/\s+/g, "");
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;

  let json;
  if (filePath) {
    const abs = path.isAbsolute(filePath) ? filePath : path.join(PROJECT_ROOT, filePath);
    json = JSON.parse(fs.readFileSync(abs, "utf8"));
  } else if (b64) {
    json = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
  } else if (raw) {
    json = JSON.parse(raw);
  } else {
    const localPath = resolveImplicitServiceAccountPath();
    if (localPath) {
      json = JSON.parse(fs.readFileSync(localPath, "utf8"));
    } else {
      throw new Error(
        "No service account: set GOOGLE_APPLICATION_CREDENTIALS, add service-account.json or service-account.local.json in the project folder, GOOGLE_SERVICE_ACCOUNT_JSON_B64, or GOOGLE_SERVICE_ACCOUNT_JSON. Or use OAuth refresh tokens for both users."
      );
    }
  }

  if (!json.client_email || !json.private_key) {
    throw new Error("Service account JSON must include client_email and private_key");
  }

  return {
    client_email: json.client_email,
    private_key: String(json.private_key).replace(/\\n/g, "\n"),
  };
}

/** True if any configured source exists (used before calling loadServiceAccount). */
function serviceAccountCredentialsConfigured() {
  if ((process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim()) return true;
  if ((process.env.GOOGLE_SERVICE_ACCOUNT_JSON_B64 || "").trim()) return true;
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return true;
  return resolveImplicitServiceAccountPath() !== null;
}

module.exports = { loadServiceAccount, serviceAccountCredentialsConfigured };
