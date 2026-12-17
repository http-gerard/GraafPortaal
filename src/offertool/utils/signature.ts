/** Nieuwe handtekeningen hebben een ISO-tijdstip, oudere soms al leesbare tekst. */
export function formatSignedAt(value?: string): string {
  if (!value) return '';
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) return value;
  return new Date(value).toLocaleString('nl-BE', { dateStyle: 'long', timeStyle: 'short' });
}

/** Legt een handtekening vast op de server. Gooit een leesbare fout als dat niet lukt. */
export async function submitSignature(quoteId: string, signatureData: object) {
  let res: Response;
  try {
    res = await fetch('/api/signature/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quoteId, signatureData }),
    });
  } catch {
    throw new Error('Geen verbinding. Je handtekening is nog niet opgeslagen, probeer het opnieuw.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Je handtekening is nog niet opgeslagen. Probeer het opnieuw.');
  }
  return data.signature;
}
