import { formatInTimeZone } from 'date-fns-tz';
import { formatDistanceToNow } from 'date-fns';

// Default to the system timezone, with fallback to UTC.
// Override by setting the TZ environment variable.
export const TIMEZONE = process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** @deprecated Use TIMEZONE instead */
export const TIMEZONE_IST = TIMEZONE;

/**
 * Parses a timestamp string from ClickHouse/API into a valid Date object in UTC.
 * ClickHouse returns strings like "2026-08-08 10:28:00" without timezone info.
 * Since ClickHouse stores UTC timestamps, we ensure it's parsed as UTC.
 */
export function parseUtcDate(input: string | number | Date | null | undefined): Date {
  if (!input) return new Date();
  if (input instanceof Date) return input;
  if (typeof input === 'number') return new Date(input);

  let str = String(input).trim();
  // If it's already an ISO string with Z or offset, parse directly
  if (str.includes('T') && (str.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(str))) {
    return new Date(str);
  }
  // Convert "2026-08-08 10:28:00" or "2026-08-08 10:28:00.123" to "2026-08-08T10:28:00Z"
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(str)) {
    str = str.replace(' ', 'T') + 'Z';
    return new Date(str);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(str) && !str.endsWith('Z') && !/[+-]\d{2}:\d{2}$/.test(str)) {
    return new Date(str + 'Z');
  }
  return new Date(str);
}

/**
 * Formats a date or UTC string into IST (Asia/Kolkata) with the specified format.
 * Examples:
 * - 'HH:mm' -> "16:15"
 * - 'MMM d, HH:mm' -> "Aug 8, 16:15"
 * - 'MMM d, yyyy HH:mm:ss' -> "Aug 8, 2026 16:15:30"
 * - 'yyyy-MM-dd' -> "2026-08-08"
 */
export function formatIST(date: string | number | Date | null | undefined, formatStr: string): string {
  if (!date) return '—';
  try {
    const d = parseUtcDate(date);
    if (isNaN(d.getTime())) return '—';
    return formatInTimeZone(d, TIMEZONE_IST, formatStr);
  } catch {
    return '—';
  }
}

/**
 * Relative distance to now (e.g. "2 minutes ago") comparing the actual UTC timestamp with now.
 */
export function formatDistanceIST(date: string | number | Date | null | undefined): string {
  if (!date) return 'Never';
  try {
    const d = parseUtcDate(date);
    if (isNaN(d.getTime())) return 'Never';
    return `${formatDistanceToNow(d)} ago`;
  } catch {
    return 'Never';
  }
}

/**
 * Checks if a device/router was seen within the given window (default 5 minutes).
 */
export function isRecentlyActive(lastSeen: string | number | Date | null | undefined, windowMs = 5 * 60 * 1000): boolean {
  if (!lastSeen) return false;
  try {
    const d = parseUtcDate(lastSeen);
    return Date.now() - d.getTime() < windowMs;
  } catch {
    return false;
  }
}
