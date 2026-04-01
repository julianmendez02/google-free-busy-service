const FREEBUSY_URL = "https://www.googleapis.com/calendar/v3/freeBusy";

/**
 * @param {string} accessToken
 * @param {{
 *   timeMin: string,
 *   timeMax: string,
 *   timeZone: string,
 *   calendarIds: string[],
 * }} params
 */
async function queryFreeBusy(accessToken, params) {
  const res = await fetch(FREEBUSY_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      timeMin: params.timeMin,
      timeMax: params.timeMax,
      timeZone: params.timeZone,
      items: params.calendarIds.map((id) => ({ id })),
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data.error?.message || data.error || res.statusText;
    throw new Error(`freeBusy failed: ${msg}`);
  }
  return data;
}

module.exports = { queryFreeBusy };
