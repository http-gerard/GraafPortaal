const toIso = (d: Date) => d.toISOString().slice(0, 10);

/** Laatste dag van een looptijd: start 15 januari voor 3 maanden geeft 14 april. Zonder duur: doorlopend. */
export function retainerEndDate(start: string, months: number): string {
  if (!months) return '';
  const [y, m, d] = start.split('-').map(Number);
  // Een maand korter dan de startdag (bv. 31 -> februari) eindigt op de laatste dag van die maand
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  const end = new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
  if (d <= lastDay) end.setUTCDate(end.getUTCDate() - 1);
  return toIso(end);
}

export type RetainerTerm = { label: string; tone: 'neutral' | 'warning' | 'danger' };

/** Wat betekent de einddatum vandaag? Vanaf 30 dagen vooraf een waarschuwing. */
export function retainerTerm(endDate: string | undefined, todayIso: string): RetainerTerm {
  if (!endDate) return { label: 'Doorlopend', tone: 'neutral' };
  const days = Math.round((Date.parse(endDate) - Date.parse(todayIso)) / 86_400_000);
  if (days < 0) return { label: days === -1 ? 'Gisteren afgelopen' : `${-days} dagen geleden afgelopen`, tone: 'danger' };
  if (days === 0) return { label: 'Loopt vandaag af', tone: 'warning' };
  if (days <= 30) return { label: days === 1 ? 'Nog 1 dag' : `Nog ${days} dagen`, tone: 'warning' };
  return { label: `Nog ${Math.floor(days / 30.44)} ${days < 61 ? 'maand' : 'maanden'}`, tone: 'neutral' };
}

/** Einddatum van een retainer; bij oudere retainers zonder einddatum volgt die uit de minimumduur. */
export const retainerEnd = (mp: { startDate: string; minMonths: number; endDate?: string }) =>
  mp.endDate ?? retainerEndDate(mp.startDate, mp.minMonths);

export const localToday = () => new Date().toLocaleDateString('sv-SE');
