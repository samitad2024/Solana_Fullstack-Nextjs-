import { formatInTimeZone } from 'date-fns-tz';

export const TZ_NAME = 'Africa/Addis_Ababa';

export function todayInAddis(now: Date = new Date()): string {
  return formatInTimeZone(now, TZ_NAME, 'yyyy-MM-dd');
}

export function currentYearInAddis(now: Date = new Date()): number {
  return Number(formatInTimeZone(now, TZ_NAME, 'yyyy'));
}

export function formatAddisDateTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return formatInTimeZone(d, TZ_NAME, 'yyyy-MM-dd HH:mm:ss zzz');
}

export function formatAddisDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return formatInTimeZone(d, TZ_NAME, 'yyyy-MM-dd');
}

