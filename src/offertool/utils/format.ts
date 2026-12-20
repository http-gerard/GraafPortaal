/** Bedragen altijd met precies twee cijfers na de komma; zonder maximum toont de browser er drie. */
export const MONEY: Intl.NumberFormatOptions = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

export const formatNumber = (val: number | undefined | null, minimumFractionDigits: number = 0): string => {
  const num = typeof val === 'number' && !isNaN(val) ? val : Number(val) || 0;
  return num.toLocaleString('nl-NL', { minimumFractionDigits });
};

export const formatCurrency = (val: number | undefined | null, minimumFractionDigits: number = 2): string => {
  const num = typeof val === 'number' && !isNaN(val) ? val : Number(val) || 0;
  return `€ ${num.toLocaleString('nl-NL', { minimumFractionDigits, maximumFractionDigits: Math.max(2, minimumFractionDigits) })}`;
};

/** 2026-12-18 wordt 18 december 2026; andere tekst blijft staan. */
export const formatDay = (value?: string | null): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  if (!match) return value || '';
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' });
};
