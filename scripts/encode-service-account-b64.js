#!/usr/bin/env node
/**
 * Prints base64(service-account.json) as a single line (no trailing newline).
 * For Railway / hosting: set variable GOOGLE_SERVICE_ACCOUNT_JSON_B64 to this output.
 *
 * Usage:
 *   npm run encode-sa-b64
 *   npm run encode-sa-b64 -- /path/to/key.json
 *   npm run encode-sa-b64 | pbcopy
 */

const fs = require("fs");
const path = require("path");

const file = process.argv[2] || path.join(process.cwd(), "service-account.json");

if (!fs.existsSync(file)) {
  console.error(`Missing file: ${file}`);
  console.error("Usage: npm run encode-sa-b64 [path-to-service-account.json]");
  process.exit(1);
}

const b64 = fs.readFileSync(file).toString("base64");
process.stdout.write(b64);
