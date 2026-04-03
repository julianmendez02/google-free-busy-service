# HTTP API

Base URL: `http://localhost:3000` (or your host; port from env `PORT`, default `3000`).

## Authentication (optional)

If the server sets `API_KEY`, send either:

- Header: `X-Api-Key: <API_KEY>`
- or: `Authorization: Bearer <API_KEY>`

---

## `GET /health`

Liveness check.

**Response:** `{ "ok": true }`

---

## `GET /availability` · `POST /availability`

Computes **busy** intervals from Google Calendar **FreeBusy** for one or more calendars, then returns **suggested free slots** (fixed length, work hours, weekdays) inside the requested window.

Query string and JSON body are **merged** (body wins on duplicate keys for `POST`). Use `POST` for nested `participants` arrays.

### Who to query (required — pick one style)

#### A) `participants` (flexible, N calendars)

JSON array. Each item is either:

| Form | Description |
|------|-------------|
| **String** | Calendar id (usually the person’s email). Access defaults: index `0` → `delegation`, rest → `service_account`, unless you pass `participantAccess`. |
| **Object** | `calendarId` (or `id` / `email`), `access`, and for OAuth: `oauthRefreshEnv`. |

**`access` values**

| Value | Google setup |
|--------|----------------|
| `delegation` | Service account + **domain-wide delegation** + scope `calendar.freebusy`; impersonates `calendarId`. |
| `service_account` | That calendar is **shared with** the service account email. |
| `oauth` | OAuth web client (`GOOGLE_OAUTH_CLIENT_ID` / `SECRET`) + refresh token in the env var named by `oauthRefreshEnv`. |

Aliases normalized by the server include: `impersonate`, `workspace`, `dwd` → `delegation`; `sa`, `shared` → `service_account`.

**Parallel arrays (string participants only)**

- `participantAccess`: same length as `participants` — per-index `access`.
- `participantOAuthEnv`: same length — env var **names** holding refresh tokens for `oauth` rows.

For `GET`, you can pass `participants` as a **JSON string** (URL-encoded).

#### B) Legacy: two calendars

- `workspaceEmail` + `gmailEmail` in query/body, **or** env `WORKSPACE_USER_EMAIL` + `GMAIL_CALENDAR_EMAIL`.

Behavior matches the old flow: first user `delegation` (or `WORKSPACE_OAUTH_REFRESH_TOKEN` if set), second `service_account` (or `GMAIL_OAUTH_REFRESH_TOKEN` if set).

---

### Other parameters

| Parameter | Default | Description |
|-----------|---------|-------------|
| `days` | `5` | Window length from **now**: now → now + `days` (max 31). |
| `timeZone` | `America/New_York` or `DEFAULT_TIMEZONE` | IANA zone for slots and FreeBusy. |
| `slotMinutes` | `30` | Slot length in minutes (max 240). |
| `workStartHour` | `9` | First slot start (local wall time, 0–23). |
| `workEndHour` | `17` | Work window end (local); slots end before this hour. |
| `workWeekdays` | `1,2,3,4,5` | Luxon weekdays: Mon=1 … Sun=7. |
| `merge` | `all` | `all` = keep slot only if **every** participant is free. `any` = keep if **at least one** is free. |
| `minFree` | _(unset)_ | If set (integer ≥ 0), overrides `merge`: keep slot if **at least this many** participants are free. |

---

### Response (JSON)

| Field | Meaning |
|-------|---------|
| `timeMin`, `timeMax`, `timeZone` | FreeBusy window (RFC3339 / zone). |
| `slotMinutes`, `merge`, `minFree` | Echo of rules used. |
| `participants` | Resolved list with `calendarId`, `access`, optional `oauthRefreshEnv`. |
| `participantIds` | Ordered calendar ids used for merging. |
| `auth` | Map calendar id → how the token was obtained (`service_account_impersonation`, `service_account`, `oauth_refresh`). |
| `workspaceEmail`, `gmailEmail` | Present only when exactly two participants (legacy compatibility). |
| `busy` | Map calendar id → Google `busy` blocks `{ start, end }[]`. |
| `calendarErrors` | Per-calendar Google errors, if any. |
| `availableSlotsByDate` | Map `YYYY-MM-DD` → `{ slots: string[] }` (ISO slot starts in `timeZone`). |

Errors: **`400`** validation / missing server credentials; **`401`** bad API key; **`502`** Google or token failure.

---

### Examples

**Health**

```bash
curl -s http://localhost:3000/health
```

**Legacy two-person POST**

```bash
curl -s -X POST http://localhost:3000/availability \
  -H "Content-Type: application/json" \
  -d '{
    "workspaceEmail": "junior@workwithmagnetic.com",
    "gmailEmail": "consultwithmichael@gmail.com",
    "days": 5,
    "timeZone": "America/New_York"
  }'
```

**Three calendars (explicit access)**

```bash
curl -s -X POST http://localhost:3000/availability \
  -H "Content-Type: application/json" \
  -d '{
    "participants": [
      { "calendarId": "junior@workwithmagnetic.com", "access": "delegation" },
      { "calendarId": "consultwithmichael@gmail.com", "access": "service_account" },
      { "calendarId": "other@gmail.com", "access": "service_account" }
    ],
    "days": 5,
    "timeZone": "America/New_York",
    "merge": "all"
  }'
```

**String list + parallel access**

```bash
curl -s -X POST http://localhost:3000/availability \
  -H "Content-Type: application/json" \
  -d '{
    "participants": [
      "person1@company.com",
      "person2@gmail.com"
    ],
    "participantAccess": ["delegation", "service_account"],
    "days": 5
  }'
```

**GET with URL-encoded JSON** (illustrative)

```bash
curl -s "http://localhost:3000/availability?days=5&timeZone=America%2FNew_York&participants=%5B%7B%22calendarId%22%3A%22a%40b.com%22%2C%22access%22%3A%22delegation%22%7D%5D"
```

**With API key**

```bash
curl -s -X POST http://localhost:3000/availability \
  -H "Content-Type: application/json" \
  -H "X-Api-Key: YOUR_KEY" \
  -d '{"workspaceEmail":"a@b.com","gmailEmail":"c@gmail.com"}'
```

---

### Server configuration (not sent in API calls)

The process needs Google credentials on the **server** (not your laptop path).

**Service account:** `service-account.json` next to `package.json`, or `GOOGLE_APPLICATION_CREDENTIALS`, or `GOOGLE_SERVICE_ACCOUNT_JSON_B64`.

**OAuth web client** (for refresh-token participants), in order:

1. **`GOOGLE_OAUTH_CLIENT_ID`** and **`GOOGLE_OAUTH_CLIENT_SECRET`** — set both in your host’s env/secrets (best for deploy; copy from the Google Cloud JSON).
2. **`GOOGLE_OAUTH_CLIENT_JSON_B64`** — base64 of the whole `client_secret_….json` file.
3. **`GOOGLE_OAUTH_CLIENT_JSON`** — if the value starts with `{`, treated as inline JSON; otherwise a **path relative to the app root** (e.g. `oauth-client.json`), not `/Users/…/Downloads/…`.
4. Files **`oauth-client.local.json`** or **`oauth-client.json`** in the project root (gitignored), same shape as Google’s download.

Also configure domain-wide delegation / calendar sharing / refresh token env vars as needed for each `access` mode.

Restart the Node process after changing env or key files.

If Google returns **`Token exchange failed: Invalid JWT Signature`**, the service account **private key** in `GOOGLE_SERVICE_ACCOUNT_JSON` was likely corrupted in the host UI (newlines / escaping). Use **`GOOGLE_SERVICE_ACCOUNT_JSON_B64`** instead, or redeploy with the latest code (PEM normalization). Create a **new** key in GCP if the pasted value was ever truncated.
