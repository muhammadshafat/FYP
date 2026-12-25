const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Parses a time string ("15:00:00", "15:30", "3 PM", "3:30 PM")
 * into { hours24, minutes } or null if invalid.
 */
export const parseTimeParts = (value) => {
  const raw = String(value || '').trim().toUpperCase();
  if (!raw) return null;

  const match = raw.match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(AM|PM)?$/);
  if (!match) return null;

  let hour = Number(match[1]);
  const minutes = Number(match[2] || 0);
  const period = match[3];

  if (Number.isNaN(hour) || Number.isNaN(minutes) || minutes < 0 || minutes > 59) {
    return null;
  }

  if (period) {
    if (hour < 1 || hour > 12) return null;
    if (period === 'AM') {
      hour = hour === 12 ? 0 : hour;
    } else {
      hour = hour === 12 ? 12 : hour + 12;
    }
  } else if (hour < 0 || hour > 23) {
    return null;
  }

  return { hours24: hour, minutes };
};

export const toTimeSpan = (value) => {
  const parts = parseTimeParts(value);
  if (!parts) return null;
  return `${pad2(parts.hours24)}:${pad2(parts.minutes)}:00`;
};

export const toMinutes = (value) => {
  const parts = parseTimeParts(value);
  if (!parts) return -1;
  return parts.hours24 * 60 + parts.minutes;
};

export const formatTimeLabel = (value) => {
  const parts = parseTimeParts(value);
  if (!parts) return null;

  const displayHour = parts.hours24 % 12 || 12;
  const displayPeriod = parts.hours24 >= 12 ? 'PM' : 'AM';

  if (parts.minutes === 0) {
    return `${displayHour} ${displayPeriod}`;
  }
  return `${displayHour}:${pad2(parts.minutes)} ${displayPeriod}`;
};

export const formatSlotLabel = (startValue, endValue) => {
  const start = formatTimeLabel(startValue);
  const end = formatTimeLabel(endValue);
  if (!start || !end) return '';
  return `${start} - ${end}`;
};

export const normalizeScheduleLabel = (value) => {
  if (!value) return '';
  const cleaned = String(value)
    .trim()
    .toUpperCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ');

  const parts = cleaned.split('-');
  if (parts.length !== 2) return cleaned;

  const start = formatTimeLabel(parts[0]);
  const end = formatTimeLabel(parts[1]);
  if (!start || !end) return cleaned;
  return `${start} - ${end}`;
};

export const normalizeSlot = (item) => {
  if (!item) return null;

  let rawStart = item.startTime ?? item.StartTime ?? item.starttime;
  let rawEnd = item.endTime ?? item.EndTime ?? item.endtime;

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
    startTime,
    endTime,
    label: formatSlotLabel(startTime, endTime),
  };
};

export const normalizeFlexibleHoursList = (payload) => {
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.Data)
        ? payload.Data
        : [];

  const seen = new Set();
  const normalized = [];

  rawList.forEach((entry) => {
    const slot = normalizeSlot(entry);
    if (!slot) return;
    const key = `${slot.startTime}-${slot.endTime}`;
    if (seen.has(key)) return;
    seen.add(key);
    normalized.push(slot);
  });

  return normalized.sort((a, b) => {
    const diff = toMinutes(a.startTime) - toMinutes(b.startTime);
    if (diff !== 0) return diff;
    return toMinutes(a.endTime) - toMinutes(b.endTime);
  });
};

// Preset 1-hour flexible slots from 8 AM to 10 PM
export const PRESET_FLEXIBLE_SLOTS = Array.from({ length: 14 }, (_, idx) => {
  const startHour = 8 + idx;
  const endHour = startHour + 1;
  const startTime = `${pad2(startHour)}:00:00`;
  const endTime = `${pad2(endHour)}:00:00`;
  return {
    startTime,
    endTime,
    label: formatSlotLabel(startTime, endTime),
  };
});

// 30-minute increments from 7:00 AM to 10:30 PM for custom flexible hour ranges
export const CUSTOM_TIME_OPTIONS = Array.from({ length: 32 }, (_, idx) => {
  const totalMins = 7 * 60 + idx * 30;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const timeSpan = `${pad2(hours)}:${pad2(mins)}:00`;
  return {
    timeSpan,
    label: formatTimeLabel(timeSpan),
  };
});
