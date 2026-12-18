const ZONE = { timeZone: 'Europe/Brussels' };
const dayKey = (ms: number) => new Date(ms).toLocaleDateString('sv-SE', ZONE);

/** Tijdstip van een bezoek. Zonder tijdstempel (heel oude bezoeken) tonen we de bewaarde tekst. */
export function formatViewedAt(ms: number | undefined, fallback = ''): string {
  if (!ms) return fallback;
  const time = new Date(ms).toLocaleTimeString('nl-BE', { ...ZONE, hour: '2-digit', minute: '2-digit' });
  // Kalenderdagen vergelijken, zodat ook de dagen met een uurwissel kloppen
  const days = Math.round((Date.parse(dayKey(Date.now())) - Date.parse(dayKey(ms))) / 86_400_000);
  if (days === 0) return `Vandaag, ${time}`;
  if (days === 1) return `Gisteren, ${time}`;
  return `${new Date(ms).toLocaleDateString('nl-BE', { ...ZONE, day: 'numeric', month: 'short', year: 'numeric' })}, ${time}`;
}
