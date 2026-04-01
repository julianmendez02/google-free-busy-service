const { getAccessToken } = require("./googleToken");
const { getAccessTokenFromRefresh } = require("./googleOAuthClient");
const { queryFreeBusy } = require("./freeBusy");
const { groupIntoBuckets } = require("./participants");

/**
 * @param {Array<{ calendarId: string, access: string, oauthRefreshEnv?: string }>} participants
 * @param {{ client_email: string, private_key: string } | null} sa
 * @param {string} timeMin
 * @param {string} timeMax
 * @param {string} timeZone
 */
async function fetchBusyByCalendar(participants, sa, timeMin, timeMax, timeZone) {
  const buckets = groupIntoBuckets(participants);

  /** @type {Record<string, { start: string, end: string }[]>} */
  const busyById = {};
  /** @type {Record<string, unknown>} */
  const calendarErrors = {};
  /** @type {Record<string, string>} */
  const authPerCalendar = {};

  await Promise.all(
    Array.from(buckets.values()).map(async (spec) => {
      let token;
      if (spec.access === "delegation") {
        if (!sa) throw new Error("Service account required for delegation");
        token = await getAccessToken(sa, { subject: spec.subject });
        for (const id of spec.calendarIds) {
          authPerCalendar[id] = "service_account_impersonation";
        }
      } else if (spec.access === "service_account") {
        if (!sa) throw new Error("Service account required for service_account access");
        token = await getAccessToken(sa, {});
        for (const id of spec.calendarIds) {
          authPerCalendar[id] = "service_account";
        }
      } else {
        const rt = spec.oauthRefreshEnv ? process.env[spec.oauthRefreshEnv] : "";
        if (!rt) {
          throw new Error(`Missing refresh token env: ${spec.oauthRefreshEnv}`);
        }
        token = await getAccessTokenFromRefresh(
          process.env.GOOGLE_OAUTH_CLIENT_ID,
          process.env.GOOGLE_OAUTH_CLIENT_SECRET,
          rt
        );
        for (const id of spec.calendarIds) {
          authPerCalendar[id] = "oauth_refresh";
        }
      }

      const fb = await queryFreeBusy(token, {
        timeMin,
        timeMax,
        timeZone,
        calendarIds: spec.calendarIds,
      });

      for (const id of spec.calendarIds) {
        const cal = fb.calendars?.[id];
        busyById[id] = cal?.busy || [];
        if (cal?.errors) {
          calendarErrors[id] = cal.errors;
        }
      }
    })
  );

  return { busyById, calendarErrors, authPerCalendar };
}

module.exports = { fetchBusyByCalendar };
