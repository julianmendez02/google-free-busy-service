const jwt = require("jsonwebtoken");

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/calendar.freebusy";

/** @type {Map<string, { accessToken: string, expiresAt: number }>} */
const cache = new Map();

function cacheKey(subject) {
  return subject ?? "__self__";
}

/**
 * @param {{ client_email: string, private_key: string }} serviceAccount
 * @param {{ subject?: string }} opts - If subject is set, domain-wide delegation impersonates that user.
 */
async function getAccessToken(serviceAccount, opts = {}) {
  const key = cacheKey(opts.subject);
  const now = Math.floor(Date.now() / 1000);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now + 120) {
    return cached.accessToken;
  }

  // Small negative skew helps if container clock is slightly behind Google.
  const iat = now - 90;
  const exp = now + 3600;
  /** @type {Record<string, unknown>} */
  const payload = {
    iss: serviceAccount.client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat,
    exp,
  };
  if (opts.subject) {
    payload.sub = opts.subject;
  }

  const signedJwt = jwt.sign(payload, serviceAccount.private_key, { algorithm: "RS256" });

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: signedJwt,
  });

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data.error_description || data.error || res.statusText;
    throw new Error(`Token exchange failed: ${msg}`);
  }

  const accessToken = data.access_token;
  const expiresIn = typeof data.expires_in === "number" ? data.expires_in : 3600;
  cache.set(key, { accessToken, expiresAt: now + expiresIn });
  return accessToken;
}

module.exports = { getAccessToken };
