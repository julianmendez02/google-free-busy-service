const TOKEN_URL = "https://oauth2.googleapis.com/token";

/** @type {Map<string, { accessToken: string, expiresAt: number }>} */
const cache = new Map();

/**
 * @param {string} clientId
 * @param {string} clientSecret
 * @param {string} refreshToken
 */
async function getAccessTokenFromRefresh(clientId, clientSecret, refreshToken) {
  const now = Math.floor(Date.now() / 1000);
  const cached = cache.get(refreshToken);
  if (cached && cached.expiresAt > now + 120) {
    return cached.accessToken;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data.error_description || data.error || res.statusText;
    throw new Error(`OAuth refresh failed: ${msg}`);
  }

  const accessToken = data.access_token;
  const expiresIn = typeof data.expires_in === "number" ? data.expires_in : 3600;
  cache.set(refreshToken, { accessToken, expiresAt: now + expiresIn });
  return accessToken;
}

module.exports = { getAccessTokenFromRefresh };
