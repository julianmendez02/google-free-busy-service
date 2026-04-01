/**
 * @typedef {{ calendarId: string, access: 'delegation' | 'service_account' | 'oauth', oauthRefreshEnv?: string }} Participant
 */

function normalizeAccess(raw) {
  const a = String(raw || "").toLowerCase().replace(/-/g, "_");
  if (a === "impersonate" || a === "workspace" || a === "dwd" || a === "domain_wide") return "delegation";
  if (a === "sa" || a === "shared" || a === "serviceaccount") return "service_account";
  if (a === "oauth" || a === "refresh") return "oauth";
  return a;
}

/**
 * @param {Record<string, unknown>} q
 * @param {NodeJS.ProcessEnv} env
 * @returns {{ ok: true, participants: Participant[] } | { ok: false, error: string }}
 */
function parseParticipants(q, env) {
  let raw = q.participants;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return { ok: false, error: "participants must be valid JSON when sent as a string" };
    }
  }

  const accessList = Array.isArray(q.participantAccess)
    ? q.participantAccess.map((x) => normalizeAccess(x))
    : null;
  const oauthEnvList = Array.isArray(q.participantOAuthEnv) ? q.participantOAuthEnv.map(String) : null;

  if (Array.isArray(raw) && raw.length > 0) {
    /** @type {Participant[]} */
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const item = raw[i];
      if (typeof item === "string") {
        const cal = item.trim();
        if (!cal) return { ok: false, error: "Empty calendar id in participants" };
        let access = accessList?.[i] || (i === 0 ? "delegation" : "service_account");
        access = normalizeAccess(access);
        if (access !== "delegation" && access !== "service_account" && access !== "oauth") {
          return { ok: false, error: `Invalid access for ${cal}: ${access}` };
        }
        const oauthRefreshEnv = oauthEnvList?.[i];
        if (access === "oauth" && !oauthRefreshEnv) {
          return {
            ok: false,
            error: `participantOAuthEnv[${i}] required for oauth access (${cal}), or use object form with oauthRefreshEnv`,
          };
        }
        out.push({ calendarId: cal, access, oauthRefreshEnv });
        continue;
      }
      if (item && typeof item === "object") {
        const o = /** @type {Record<string, unknown>} */ (item);
        const calendarId = String(o.calendarId || o.id || o.email || "").trim();
        if (!calendarId) return { ok: false, error: "Each participant needs calendarId (or id / email)" };
        let access = normalizeAccess(o.access || o.auth || (i === 0 ? "delegation" : "service_account"));
        if (access !== "delegation" && access !== "service_account" && access !== "oauth") {
          return { ok: false, error: `Invalid access for ${calendarId}` };
        }
        const oauthRefreshEnv = o.oauthRefreshEnv ? String(o.oauthRefreshEnv) : undefined;
        if (access === "oauth" && !oauthRefreshEnv) {
          return { ok: false, error: `oauthRefreshEnv required for oauth participant ${calendarId}` };
        }
        out.push({ calendarId, access, oauthRefreshEnv });
        continue;
      }
      return { ok: false, error: "Each participant must be a string (calendar id) or an object" };
    }
    return { ok: true, participants: out };
  }

  const workspaceEmail = String(q.workspaceEmail || env.WORKSPACE_USER_EMAIL || "").trim();
  const gmailEmail = String(q.gmailEmail || env.GMAIL_CALENDAR_EMAIL || "").trim();
  if (!workspaceEmail || !gmailEmail) {
    return {
      ok: false,
      error:
        "Pass participants: [{ calendarId, access }], or workspaceEmail + gmailEmail (legacy), or set WORKSPACE_USER_EMAIL and GMAIL_CALENDAR_EMAIL",
    };
  }

  const oauthClientOk = !!(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET);
  const p1OAuth = oauthClientOk && !!env.WORKSPACE_OAUTH_REFRESH_TOKEN;
  const p2OAuth = oauthClientOk && !!env.GMAIL_OAUTH_REFRESH_TOKEN;

  return {
    ok: true,
    participants: [
      {
        calendarId: workspaceEmail,
        access: p1OAuth ? "oauth" : "delegation",
        oauthRefreshEnv: p1OAuth ? "WORKSPACE_OAUTH_REFRESH_TOKEN" : undefined,
      },
      {
        calendarId: gmailEmail,
        access: p2OAuth ? "oauth" : "service_account",
        oauthRefreshEnv: p2OAuth ? "GMAIL_OAUTH_REFRESH_TOKEN" : undefined,
      },
    ],
  };
}

/** @param {Participant[]} participants */
function serviceAccountNeeded(participants) {
  return participants.some((p) => p.access === "delegation" || p.access === "service_account");
}

/**
 * @param {Participant[]} participants
 * @returns {Map<string, { access: string, subject?: string, oauthRefreshEnv?: string, calendarIds: string[] }>}
 */
function groupIntoBuckets(participants) {
  /** @type {Map<string, { access: string, subject?: string, oauthRefreshEnv?: string, calendarIds: string[] }>} */
  const map = new Map();
  for (const p of participants) {
    const key =
      p.access === "delegation"
        ? `delegation:${p.calendarId}`
        : p.access === "service_account"
          ? "service_account"
          : `oauth:${p.oauthRefreshEnv}`;
    if (!map.has(key)) {
      map.set(key, {
        access: p.access,
        subject: p.access === "delegation" ? p.calendarId : undefined,
        oauthRefreshEnv: p.access === "oauth" ? p.oauthRefreshEnv : undefined,
        calendarIds: [],
      });
    }
    map.get(key).calendarIds.push(p.calendarId);
  }
  return map;
}

module.exports = {
  parseParticipants,
  serviceAccountNeeded,
  groupIntoBuckets,
  normalizeAccess,
};
