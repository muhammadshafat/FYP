// Helper function to add a leading zero for single-digit numbers (e.g. 5 -> "05")
function padTwoDigits(number) {
  if (number < 10) {
    return '0' + number;
  }
  return String(number);
}

/**
 * Parses a time string ("15:00:00", "15:30", "3 PM", "3:30 PM")
 * into { hours24, minutes } or null if invalid.
 */
export function parseTimeParts(value) {
  let raw = '';
  if (value !== null && value !== undefined) {
    raw = String(value).trim().toUpperCase();
  }
  if (!raw) {
    return null;
  }

  // Matches formats like "15:00:00", "15:30", "3 PM", or "3:30 PM"
  const match = raw.match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(AM|PM)?$/);
  if (!match) {
    return null;
  }

  let hour = Number(match[1]);
  const minutes = match[2] ? Number(match[2]) : 0;
  const period = match[3];

  if (Number.isNaN(hour) || Number.isNaN(minutes) || minutes < 0 || minutes > 59) {
    return null;
  }

  if (period) {
    if (hour < 1 || hour > 12) {
      return null;
    }
    if (period === 'AM') {
      if (hour === 12) {
        hour = 0;
      }
    } else {
      if (hour !== 12) {
        hour = hour + 12;
      }
    }
  } else if (hour < 0 || hour > 23) {
    return null;
  }

  return { hours24: hour, minutes: minutes };
}

// Converts a time string into "HH:MM:00" format for the backend
export function toTimeSpan(value) {
  const parts = parseTimeParts(value);
  if (!parts) {
    return null;
  }
  return padTwoDigits(parts.hours24) + ':' + padTwoDigits(parts.minutes) + ':00';
}

// Converts a time string into total minutes since midnight (or -1 if invalid)
export function toMinutes(value) {
  const parts = parseTimeParts(value);
  if (!parts) {
    return -1;
  }
  return parts.hours24 * 60 + parts.minutes;
}

// Converts a time string into friendly 12-hour format (e.g. "3 PM" or "3:30 PM")
export function formatTimeLabel(value) {
  const parts = parseTimeParts(value);
  if (!parts) {
    return null;
  }

  let displayHour = parts.hours24 % 12;
  if (displayHour === 0) {
    displayHour = 12;
  }

  let displayPeriod = 'AM';
  if (parts.hours24 >= 12) {
    displayPeriod = 'PM';
  }

  if (parts.minutes === 0) {
    return displayHour + ' ' + displayPeriod;
  }
  return displayHour + ':' + padTwoDigits(parts.minutes) + ' ' + displayPeriod;
}

// Combines start and end times into a label like "3 PM - 4 PM"
export function formatSlotLabel(startValue, endValue) {
  const start = formatTimeLabel(startValue);
  const end = formatTimeLabel(endValue);
  if (!start || !end) {
    return '';
  }
  return start + ' - ' + end;
}

// Cleans up a schedule range label like "3:00pm – 4:00pm" into "3 PM - 4 PM"
export function normalizeScheduleLabel(value) {
  if (!value) {
    return '';
  }
  const cleaned = String(value)
    .trim()
    .toUpperCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ');

  const parts = cleaned.split('-');
  if (parts.length !== 2) {
    return cleaned;
  }

  const start = formatTimeLabel(parts[0]);
  const end = formatTimeLabel(parts[1]);
  if (!start || !end) {
    return cleaned;
  }
  return start + ' - ' + end;
}

// Converts a slot object or string into { startTime, endTime, label }
export function normalizeSlot(item) {
  if (!item) {
    return null;
  }

  let rawStart = item.startTime;
  if (rawStart === undefined || rawStart === null) {
    rawStart = item.StartTime;
  }
  if (rawStart === undefined || rawStart === null) {
    rawStart = item.starttime;
  }

  let rawEnd = item.endTime;
  if (rawEnd === undefined || rawEnd === null) {
    rawEnd = item.EndTime;
  }
  if (rawEnd === undefined || rawEnd === null) {
    rawEnd = item.endtime;
  }

  if ((!rawStart || !rawEnd) && typeof item === 'string') {
    const parts = item.replace(/[–—]/g, '-').split('-');
    if (parts.length === 2) {
      rawStart = parts[0];
      rawEnd = parts[1];
    }
  }

  const startTime = toTimeSpan(rawStart);
  const endTime = toTimeSpan(rawEnd);
  if (!startTime || !endTime || toMinutes(endTime) <= toMinutes(startTime)) {
    return null;
  }

  return {
    startTime: startTime,
    endTime: endTime,
    label: formatSlotLabel(startTime, endTime),
  };
}

// Cleans, removes duplicates, and sorts a list of flexible time slots from the API
export function normalizeFlexibleHoursList(payload) {
  let rawList = [];
  if (Array.isArray(payload)) {
    rawList = payload;
  } else if (payload && Array.isArray(payload.data)) {
    rawList = payload.data;
  } else if (payload && Array.isArray(payload.Data)) {
    rawList = payload.Data;
  }

  const seenKeys = [];
  const normalized = [];

  for (let i = 0; i < rawList.length; i++) {
    const slot = normalizeSlot(rawList[i]);
    if (!slot) {
      continue;
    }

    const key = slot.startTime + '-' + slot.endTime;
    if (seenKeys.includes(key)) {
      continue;
    }

    seenKeys.push(key);
    normalized.push(slot);
  }

  normalized.sort(function (a, b) {
    const diff = toMinutes(a.startTime) - toMinutes(b.startTime);
    if (diff !== 0) {
      return diff;
    }
    return toMinutes(a.endTime) - toMinutes(b.endTime);
  });

  return normalized;
}

// Build preset 1-hour flexible slots from 8 AM to 10 PM
const presetSlots = [];
for (let startHour = 8; startHour < 22; startHour++) {
  const endHour = startHour + 1;
  const startTime = padTwoDigits(startHour) + ':00:00';
  const endTime = padTwoDigits(endHour) + ':00:00';
  presetSlots.push({
    startTime: startTime,
    endTime: endTime,
    label: formatSlotLabel(startTime, endTime),
  });
}
export const PRESET_FLEXIBLE_SLOTS = presetSlots;

// Build 30-minute time options from 7:00 AM to 10:30 PM
const customTimeOptions = [];
for (let i = 0; i < 32; i++) {
  const totalMins = 7 * 60 + i * 30;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const timeSpan = padTwoDigits(hours) + ':' + padTwoDigits(mins) + ':00';
  customTimeOptions.push({
    timeSpan: timeSpan,
    label: formatTimeLabel(timeSpan),
  });
}
export const CUSTOM_TIME_OPTIONS = customTimeOptions;
