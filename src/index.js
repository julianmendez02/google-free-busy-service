require("dotenv").config();

const { applyOAuthClientFromEnv } = require("./loadOAuthClient");
applyOAuthClientFromEnv();

const express = require("express");
const { DateTime } = require("luxon");
const { loadServiceAccount, serviceAccountCredentialsConfigured } = require("./loadServiceAccount");
const { parseParticipants, serviceAccountNeeded } = require("./participants");
const { fetchBusyByCalendar } = require("./fetchBusy");
const { buildAvailabilitySlots } = require("./availability");

const app = express();
app.use(express.json());

function parseIntEnv(name, fallback) {
  const v = process.env[name];
  if (v === undefined || v === "") return fallback;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

function parseWeekdays() {
  const raw = process.env.WORK_WEEKDAYS || "1,2,3,4,5";
  return raw
    .split(",")
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => n >= 1 && n <= 7);
}

function requireApiKey(req, res, next) {
  const expected = process.env.API_KEY;
  if (!expected) return next();
  const got = req.get("x-api-key") || req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (got !== expected) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

let serviceAccount;
function getServiceAccount() {
  if (!serviceAccount) {
    serviceAccount = loadServiceAccount();
  }
  return serviceAccount;
}

function oauthClientConfigured() {
  return !!(
    process.env.GOOGLE_OAUTH_CLIENT_ID &&
    process.env.GOOGLE_OAUTH_CLIENT_SECRET
  );
}

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

/**
 * GET/POST /availability
 * N calendars: pass participants (see parseParticipants). Legacy: workspaceEmail + gmailEmail.
 * merge=all (default): everyone free. merge=any: at least one free. minFree=N: at least N free.
 */
async function handleAvailability(req, res) {
  const q = { ...req.query, ...(req.body && typeof req.body === "object" ? req.body : {}) };

  const parsed = parseParticipants(q, process.env);
  if (!parsed.ok) {
    return res.status(400).json({ error: parsed.error });
  }
  const participants = parsed.participants;

  for (const p of participants) {
    if (p.access === "oauth") {
      if (!oauthClientConfigured()) {
        return res.status(400).json({
          error: "OAuth participant requires GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET (or GOOGLE_OAUTH_CLIENT_JSON)",
        });
      }
      const rt = p.oauthRefreshEnv ? process.env[p.oauthRefreshEnv] : "";
      if (!rt) {
        return res.status(400).json({
          error: `OAuth participant ${p.calendarId}: set env ${p.oauthRefreshEnv} to the refresh token`,
        });
      }
    }
  }

  const needSa = serviceAccountNeeded(participants);
  if (needSa && !serviceAccountCredentialsConfigured()) {
    return res.status(400).json({
      error: "Missing service account credentials",
      hint:
        "Delegation or service_account participants need service-account.json (or GOOGLE_APPLICATION_CREDENTIALS / B64). OAuth-only: use access oauth for every participant.",
    });
  }

  const timeZone = q.timeZone || process.env.DEFAULT_TIMEZONE || "America/New_York";
  const days = Math.min(31, Math.max(1, parseInt(String(q.days ?? "5"), 10) || 5));
  const slotMinutes = Math.min(240, Math.max(5, parseInt(String(q.slotMinutes ?? ""), 10) || parseIntEnv("SLOT_DURATION_MINUTES", 30)));
  const workStartHour = Math.min(23, Math.max(0, parseInt(String(q.workStartHour ?? ""), 10) || parseIntEnv("WORKDAY_START_HOUR", 9)));
  const workEndHour = Math.min(24, Math.max(1, parseInt(String(q.workEndHour ?? ""), 10) || parseIntEnv("WORKDAY_END_HOUR", 17)));
  const merge = q.merge === "any" ? "any" : "all";
  const minFreeRaw = q.minFree;
  const minFreeParsed =
    minFreeRaw === undefined || minFreeRaw === "" || minFreeRaw === null
      ? undefined
      : parseInt(String(minFreeRaw), 10);
  const minFree =
    Number.isFinite(minFreeParsed) && minFreeParsed >= 0 ? minFreeParsed : undefined;

  const workWeekdays = q.workWeekdays
    ? String(q.workWeekdays)
        .split(",")
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => n >= 1 && n <= 7)
    : parseWeekdays();

  const now = DateTime.now().setZone(timeZone);
  const timeMin = now.toISO();
  const timeMax = now.plus({ days }).toISO();

  if (!timeMin || !timeMax) {
    return res.status(400).json({ error: "Invalid timezone or date range" });
  }

  const participantIds = participants.map((p) => p.calendarId);

  try {
    const sa = needSa ? getServiceAccount() : null;
    const { busyById, calendarErrors, authPerCalendar } = await fetchBusyByCalendar(
      participants,
      sa,
      timeMin,
      timeMax,
      timeZone
    );

    const validatedSlots = buildAvailabilitySlots({
      timeMin,
      timeMax,
      timeZone,
      slotMinutes,
      workStartHour,
      workEndHour,
      workWeekdays,
      busyByCalendarId: busyById,
      participantIds,
      merge,
      minFree,
    });

    const busy = {};
    for (const id of participantIds) {
      busy[id] = busyById[id] || [];
    }

    const legacy =
      participants.length === 2
        ? {
            workspaceEmail: participants[0].calendarId,
            gmailEmail: participants[1].calendarId,
          }
        : {};

    res.json({
      timeMin,
      timeMax,
      timeZone,
      slotMinutes,
      merge,
      minFree: minFree ?? null,
      participants,
      participantIds,
      auth: authPerCalendar,
      ...legacy,
      busy,
      calendarErrors,
      availableSlotsByDate: validatedSlots,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(message);
    res.status(502).json({ error: message });
  }
}

app.get("/availability", requireApiKey, (req, res) => {
  void handleAvailability(req, res);
});

app.post("/availability", requireApiKey, (req, res) => {
  void handleAvailability(req, res);
});

const port = parseIntEnv("PORT", 3000);
app.listen(port, () => {
  console.log(`Listening on http://localhost:${port}`);
});
