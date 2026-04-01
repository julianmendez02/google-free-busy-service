#!/usr/bin/env node
/**
 * One-time: exchange an authorization code for tokens after visiting the OAuth URL.
 *
 * Usage:
 *   GOOGLE_OAUTH_CLIENT_ID=... GOOGLE_OAUTH_CLIENT_SECRET=... OAUTH_REDIRECT_URI=... \
 *     node scripts/exchange-google-code.js 'PASTE_CODE_HERE'
 *
 * Prints refresh_token — store as GMAIL_OAUTH_REFRESH_TOKEN or WORKSPACE_OAUTH_REFRESH_TOKEN.
 */

const code = process.argv[2];
const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
const redirectUri = process.env.OAUTH_REDIRECT_URI;

if (!code || !clientId || !clientSecret || !redirectUri) {
  console.error(
    "Usage: GOOGLE_OAUTH_CLIENT_ID=... GOOGLE_OAUTH_CLIENT_SECRET=... OAUTH_REDIRECT_URI=... node scripts/exchange-google-code.js '<code>'"
  );
  process.exit(1);
}

async function main() {
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = await res.json();
  if (!res.ok) {
    console.error(JSON.stringify(data, null, 2));
    process.exit(1);
  }

  console.log(JSON.stringify({ refresh_token: data.refresh_token, scope: data.scope }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
