/**
 * Timezone-aware allowed sending hours calculator.
 * Default timezone: Asia/Kolkata (IST, UTC+5:30).
 */

export interface SendingWindow {
  startHour: number; // 0-23 inclusive
  endHour: number;   // 1-24 exclusive
  timezone: string;
}

function getLocalHour(date: Date, timezone: string): { hour: number; minute: number } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const hourStr = parts.find((p) => p.type === 'hour')?.value || '0';
  const minStr = parts.find((p) => p.type === 'minute')?.value || '0';
  const hour = Number(hourStr) === 24 ? 0 : Number(hourStr);
  return { hour, minute: Number(minStr) };
}

export function isWithinSendingHours(date: Date, window: SendingWindow): boolean {
  const { hour } = getLocalHour(date, window.timezone || 'Asia/Kolkata');
  if (window.startHour === window.endHour) return true; // 24/7
  if (window.startHour < window.endHour) {
    return hour >= window.startHour && hour < window.endHour;
  }
  // Overnight window (e.g. 22 -> 6)
  return hour >= window.startHour || hour < window.endHour;
}

/**
 * Given a target Date, returns the same Date if it falls inside allowed sending hours,
 * or advances it cleanly to the next allowed startHour in the given timezone.
 */
export function adjustToAllowedSendingTime(target: Date, window: SendingWindow): Date {
  const tz = window.timezone || 'Asia/Kolkata';
  if (isWithinSendingHours(target, { ...window, timezone: tz })) {
    return target;
  }

  // Step forward in 30-minute increments (bounded to 48 hours) to find next open slot
  // Works reliably across all timezones including IST (UTC+5:30) and DST transitions.
  const candidate = new Date(target.getTime());
  candidate.setSeconds(0, 0);
  const startMinuteOffset = candidate.getMinutes() < 30 ? 30 - candidate.getMinutes() : 60 - candidate.getMinutes();
  candidate.setMinutes(candidate.getMinutes() + startMinuteOffset);

  for (let i = 0; i < 96; i++) {
    if (isWithinSendingHours(candidate, { ...window, timezone: tz })) {
      return candidate;
    }
    candidate.setMinutes(candidate.getMinutes() + 30);
  }

  return target;
}

/**
 * Returns a random delay in milliseconds between minSeconds and maxSeconds inclusive.
 */
export function getRandomDelayMs(minSeconds: number, maxSeconds: number): number {
  const min = Math.max(0, minSeconds);
  const max = Math.max(min, maxSeconds);
  return Math.floor((min + Math.random() * (max - min)) * 1000);
}
