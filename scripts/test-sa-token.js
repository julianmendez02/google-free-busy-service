#!/usr/bin/env node
/**
 * Proves whether a B64 service-account payload can get an access token from Google.
 * Use the EXACT string from Railway (save to a file, one line).
 *
 *   node scripts/test-sa-token.js /tmp/railway-b64.txt
 *   cat /tmp/railway-b64.txt | node scripts/test-sa-token.js
 *
 * Requires network. Does not print the private key.
 */

const fs = require("fs");

let b64;
const arg = process.argv[2];
if (arg) {
  b64 = fs.readFileSync(arg, "utf8").trim().replace(/\s+/g, "");
} else {
  b64 = fs.readFileSync(0, "utf8").trim().replace(/\s+/g, "");
}

if (!b64) {
  console.error("Usage: node scripts/test-sa-token.js <b64-one-line-file>");
  console.error("   or: cat b64.txt | node scripts/test-sa-token.js");
  process.exit(1);
}

process.env.GOOGLE_SERVICE_ACCOUNT_JSON_B64 = b64;
delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;

const { loadServiceAccount } = require("../src/loadServiceAccount");
const { getAccessToken } = require("../src/googleToken");

(async () => {
  try {
    const sa = loadServiceAccount();
    console.log("Loaded client_email:", sa.client_email);
    const tok = await getAccessToken(sa, {});
    console.log("SUCCESS: Google returned an access token (prefix):", tok.slice(0, 16) + "...");
    process.exit(0);
  } catch (e) {
    console.error("FAILED:", e instanceof Error ? e.message : e);
    console.error(
      "\nIf Invalid JWT Signature: regenerate key in GCP, run npm run encode-sa-b64, update Railway, or B64 is truncated/wrong."
    );
    process.exit(1);
  }
})();
