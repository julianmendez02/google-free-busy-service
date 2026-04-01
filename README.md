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

## Security

Do **not** commit `.env`, `service-account.json`, `oauth-client.json`, or private keys. This repo’s `.gitignore` excludes them; rotate any key that was ever committed or pasted in chat.

## License

ISC (see `package.json`).
