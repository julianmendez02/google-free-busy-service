const crypto = require("crypto");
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
 * Fixes PEM after env/JSON quirks: literal \n, CRLF, one-line PEM, UTF-8 BOM on whole JSON.
 * @param {string} pk
 */
function normalizePrivateKeyPem(pk) {
  let k = String(pk).replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  k = k.replace(/\\n/g, "\n").trim();

  const begin = "-----BEGIN PRIVATE KEY-----";
  const end = "-----END PRIVATE KEY-----";
  if (!k.includes(begin) || !k.includes(end)) {
    return k;
  }

  const i0 = k.indexOf(begin);
  const i1 = k.indexOf(end);
  const body = k
    .slice(i0 + begin.length, i1)
    .replace(/\s+/g, "")
    .trim();
  if (!body) return k;

  const lines = body.match(/.{1,64}/g) || [];
  return `${begin}\n${lines.join("\n")}\n${end}\n`;
}

/**
 * Loads service account JSON from (first match wins):
 * 1) GOOGLE_SERVICE_ACCOUNT_JSON_B64 — best for Railway (base64 of entire JSON file)
 * 2) GOOGLE_SERVICE_ACCOUNT_JSON — raw JSON string
 * 3) GOOGLE_APPLICATION_CREDENTIALS — file path
 * 4) service-account.local.json / service-account.json in project root
 *
 * B64 is checked before GOOGLE_APPLICATION_CREDENTIALS so a bad path on the host
 * cannot override a correct B64 secret.
 */
function loadServiceAccount() {
  const b64 = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON_B64 || "").trim().replace(/\s+/g, "");
  let raw = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || "").trim().replace(/^\uFEFF/, "");
  const filePath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim();

  let json;
  if (b64) {
    let b64Decoded = Buffer.from(b64, "base64").toString("utf8").replace(/^\uFEFF/, "");
    json = JSON.parse(b64Decoded);
  } else if (raw) {
    json = JSON.parse(raw);
  } else if (filePath) {
    const abs = path.isAbsolute(filePath) ? filePath : path.join(PROJECT_ROOT, filePath);
    json = JSON.parse(fs.readFileSync(abs, "utf8"));
  } else {
    const localPath = resolveImplicitServiceAccountPath();
    if (localPath) {
      json = JSON.parse(fs.readFileSync(localPath, "utf8"));
    } else {
      throw new Error(
        "No service account: set GOOGLE_SERVICE_ACCOUNT_JSON_B64, GOOGLE_SERVICE_ACCOUNT_JSON, GOOGLE_APPLICATION_CREDENTIALS, or add service-account.json in the project folder. Or use OAuth refresh tokens for both users."
      );
    }
  }

  if (!json.client_email || !json.private_key) {
    throw new Error("Service account JSON must include client_email and private_key");
  }

  const private_key = normalizePrivateKeyPem(json.private_key);
  try {
    crypto.createPrivateKey({ key: private_key, format: "pem" });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(
      `Service account private_key is not valid PEM (fix GOOGLE_SERVICE_ACCOUNT_JSON_B64 or use a new GCP key). Crypto: ${msg}`
    );
  }

  return {
    client_email: String(json.client_email).trim(),
    private_key,
  };
}

/** True if any configured source exists (used before calling loadServiceAccount). */
function serviceAccountCredentialsConfigured() {
  if ((process.env.GOOGLE_SERVICE_ACCOUNT_JSON_B64 || "").trim()) return true;
  if ((process.env.GOOGLE_SERVICE_ACCOUNT_JSON || "").trim().length > 0) return true;
  if ((process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim()) return true;
  return resolveImplicitServiceAccountPath() !== null;
}

module.exports = { loadServiceAccount, serviceAccountCredentialsConfigured };
