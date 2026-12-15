import * as React from 'react';
import { cn } from '../lib/utils';
import { KitButton, Panel, Tag, focusRing } from './kit';

export const GranolaSettingsCard = () => {
  const [connected, setConnected] = React.useState<boolean | null>(null);
  const [apiKey, setApiKey] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    fetch('/api/granola/status')
      .then((res) => res.json())
      .then((data) => setConnected(Boolean(data.connected)))
      .catch(() => setError('De Granola-status kon niet geladen worden.'));
  }, []);

  const send = async (init: RequestInit, nextConnected: boolean) => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/granola/config', init);
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      setConnected(nextConnected);
      setApiKey('');
    } catch (err: any) {
      setError(err?.message || 'Opslaan is niet gelukt. Probeer het opnieuw.');
    } finally {
      setSaving(false);
    }
  };

  const connect = (event: React.FormEvent) => {
    event.preventDefault();
    send({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ apiKey }) }, true);
  };

  const disconnect = () => {
    if (window.confirm('Je Granola-koppeling verwijderen? Taken die je al aanmaakte, blijven bestaan.')) send({ method: 'DELETE' }, false);
  };

  return (
    <Panel title="Granola">
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-prose text-sm text-ink-muted">
            Haal taken uit je meetingnotities. De koppeling is persoonlijk: collega’s zien jouw meetings niet.
          </p>
          {connected !== null && <Tag tone={connected ? 'success' : 'neutral'}>{connected ? 'Gekoppeld' : 'Niet gekoppeld'}</Tag>}
        </div>

        {connected ? (
          <KitButton variant="secondary" disabled={saving} onClick={disconnect}>Ontkoppelen</KitButton>
        ) : (
          <form onSubmit={connect} className="space-y-1.5">
            <label htmlFor="granola-key" className="text-xs font-medium text-ink-muted">Granola API-sleutel</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="granola-key"
                type="password"
                autoComplete="off"
                required
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="grn_..."
                aria-describedby="granola-help"
                className={cn('h-11 w-full rounded-control border border-line-strong bg-panel px-3 text-sm sm:h-9', focusRing)}
              />
              <KitButton type="submit" disabled={saving || !apiKey.trim()}>{saving ? 'Controleren...' : 'Koppelen'}</KitButton>
            </div>
            <p id="granola-help" className="text-xs text-ink-subtle">
              Maak een sleutel aan in de Granola-app op je computer: Connect, Personal API keys, Create new key.
            </p>
          </form>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </Panel>
  );
};
