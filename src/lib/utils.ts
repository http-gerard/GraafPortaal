import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Een tijdstip (2026-12-18T23:30:00Z) wordt de kalenderdag hier; een gewone datum blijft zoals ze is. */
const localDay = (value?: string | null): string => {
  if (!value || !/^\d{4}-\d{2}-\d{2}[T ]\d/.test(value)) return value || '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('sv-SE');
};

/** Aantal kalenderdagen vanaf vandaag; null als de waarde geen ISO-datum is. */
export const daysUntil = (value?: string | null): number | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(localDay(value));
  if (!match) return null;
  const now = new Date();
  const target = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Math.round((target - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
};

export const formatDate = (value?: string | null): string => {
  const days = daysUntil(value);
  if (days === null) return value || 'Geen datum';
  if (days === 0) return 'Vandaag';
  if (days === 1) return 'Morgen';
  const [year, month, day] = localDay(value).slice(0, 10).split('-').map(Number);
  const sameYear = year === new Date().getFullYear();
  return new Date(year, month - 1, day).toLocaleDateString('nl-BE', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
};

/** Vroegste deadline eerst; zonder deadline onderaan. */
export const byDueDate = (a: { dueDate?: string | null }, b: { dueDate?: string | null }) =>
  (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
