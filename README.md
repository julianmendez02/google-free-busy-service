# GoHighLevel round-robin availability checker (Google FreeBusy)

Node service that calls Google Calendar **FreeBusy** for one or many calendars (Workspace delegation, service-account shared calendars, or OAuth refresh tokens), then returns merged **available** time slots.

## Quick start

```bash
cp .env.example .env
# Add service-account.json (gitignored) or env-based credentials — see API.md
npm install
npm start
```

## API

See **[API.md](./API.md)** for endpoints, `participants` format, and curl examples.

## Railway / hosting: `GOOGLE_SERVICE_ACCOUNT_JSON_B64`

The app already reads this variable (see `src/loadServiceAccount.js`). Generate a one-line value from your local key file:

```bash
cd /Users/dapti/google-free-busy-service
npm run encode-sa-b64 | pbcopy
```

In Railway → Variables add **`GOOGLE_SERVICE_ACCOUNT_JSON_B64`** and paste. Remove **`GOOGLE_SERVICE_ACCOUNT_JSON`** if you switch to B64. Redeploy.

Optional custom path: `npm run encode-sa-b64 -- /path/to/key.json`

## Security

Do **not** commit `.env`, `service-account.json`, `oauth-client.json`, or private keys. This repo’s `.gitignore` excludes them; rotate any key that was ever committed or pasted in chat.

## License

ISC (see `package.json`).
