const { DateTime } = require("luxon");

/**
 * @param {string} slotStartIso
 * @param {number} durationMin
 * @param {{ start: string, end: string }[]} busyBlocks
 */
function slotOverlapsBusy(slotStartIso, durationMin, busyBlocks) {
  const slotStart = new Date(slotStartIso).getTime();
  const slotEnd = slotStart + durationMin * 60 * 1000;
  for (const block of busyBlocks) {
    const busyStart = new Date(block.start).getTime();
    const busyEnd = new Date(block.end).getTime();
    if (slotStart < busyEnd && slotEnd > busyStart) return true;
  }
  return false;
}

function participantFree(slotIso, durationMin, busyByCalendarId, calendarId) {
  return !slotOverlapsBusy(slotIso, durationMin, busyByCalendarId[calendarId] || []);
}

/**
 * @param {{
 *   timeMin: string,
 *   timeMax: string,
 *   timeZone: string,
 *   slotMinutes: number,
 *   workStartHour: number,
 *   workEndHour: number,
 *   workWeekdays: number[],
 *   busyByCalendarId: Record<string, { start: string, end: string }[]>,
 *   participantIds: string[],
 *   merge: "all" | "any",
 *   minFree?: number,
 * }} opts
 */
function buildAvailabilitySlots(opts) {
  const {
    timeMin,
    timeMax,
    timeZone,
    slotMinutes,
    workStartHour,
    workEndHour,
    workWeekdays,
    busyByCalendarId,
    participantIds,
    merge,
    minFree,
  } = opts;

  const ids =
    participantIds.length > 0
      ? participantIds
      : Object.keys(busyByCalendarId);

  const rangeStart = DateTime.fromISO(timeMin, { zone: timeZone });
  const rangeEnd = DateTime.fromISO(timeMax, { zone: timeZone });

  /** @type {Record<string, { slots: string[] }>} */
  const byDate = {};

  let day = rangeStart.startOf("day");
  const lastDay = rangeEnd.startOf("day");

  while (day <= lastDay) {
    const weekday = day.weekday;
    if (!workWeekdays.includes(weekday)) {
      day = day.plus({ days: 1 });
      continue;
    }

    let cursor = day.set({ hour: workStartHour, minute: 0, second: 0, millisecond: 0 });
    const dayEnd = day.set({ hour: workEndHour, minute: 0, second: 0, millisecond: 0 });

    const dateKey = cursor.toISODate();
    if (!dateKey) {
      day = day.plus({ days: 1 });
      continue;
    }

    const slots = [];

    while (cursor < dayEnd) {
      const slotEnd = cursor.plus({ minutes: slotMinutes });
      if (slotEnd > dayEnd) break;

      if (cursor < rangeStart || slotEnd > rangeEnd) {
        cursor = cursor.plus({ minutes: slotMinutes });
        continue;
      }

      const slotIso = cursor.toISO();
      if (!slotIso) {
        cursor = cursor.plus({ minutes: slotMinutes });
        continue;
      }

      const freeCount = ids.filter((id) =>
        participantFree(slotIso, slotMinutes, busyByCalendarId, id)
      ).length;

      let keep;
      if (typeof minFree === "number" && Number.isFinite(minFree) && minFree >= 0) {
        keep = freeCount >= minFree;
      } else if (merge === "any") {
        keep = freeCount >= 1;
      } else {
        keep = freeCount === ids.length;
      }

      if (keep) slots.push(slotIso);

      cursor = cursor.plus({ minutes: slotMinutes });
    }

    if (slots.length > 0) {
      byDate[dateKey] = { slots };
    }

    day = day.plus({ days: 1 });
  }

  return byDate;
}

module.exports = { buildAvailabilitySlots, slotOverlapsBusy, participantFree };
