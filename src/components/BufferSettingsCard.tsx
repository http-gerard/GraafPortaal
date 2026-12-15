import * as React from 'react';
import { Calendar, CheckCircle2, AlertCircle, KeyRound, ExternalLink, RefreshCw, Unplug } from 'lucide-react';
import { Card, Button } from './UI';

export const BufferSettingsCard: React.FC = () => {
  const [status, setStatus] = React.useState<{
    configured: boolean;
    organizationName?: string;
    channelsCount?: number;
    error?: string;
  } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [apiKey, setApiKey] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadStatus = React.useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/buffer/status');
      const d = await r.json();
      setStatus(d);
    } catch {
      setStatus({ configured: false, error: 'Kon Buffer-status niet laden' });
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      const r = await fetch('/api/buffer/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim() }),
      });
      const d = await r.json();
      if (!r.ok || !d.success) {
        setMessage({ type: 'err', text: d.error || 'Kon niet verbinden met Buffer.' });
      } else {
        setApiKey('');
        setMessage({
          type: 'ok',
          text: `Gekoppeld met ${d.organizationName || 'Buffer'} (${d.channelsCount ?? 0} kanalen gevonden)!`,
        });
        await loadStatus();
      }
    } catch (err: any) {
      setMessage({ type: 'err', text: err?.message || 'Netwerkfout bij verbinden met Buffer.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Buffer-koppeling verwijderen? Bestaande klantfeedback blijft bewaard.')) return;
    await fetch('/api/buffer/config', { method: 'DELETE' });
    setMessage(null);
    await loadStatus();
  };

  const isConnected = Boolean(status?.configured && !status?.error);

  return (
    <Card className="p-6 border-none space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-card bg-ink text-accent flex items-center justify-center shrink-0">
            <Calendar size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-base font-semibold text-ink">Buffer (Social Media Contentkalender)</h3>
              {!loading && isConnected && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-success-soft text-success border border-success/25">
                  <CheckCircle2 size={12} />
                  Gekoppeld · {status?.organizationName} ({status?.channelsCount ?? 0} kanalen)
                </span>
              )}
              {!loading && status?.configured && status?.error && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-warning-soft text-warning border border-warning/25">
                  <AlertCircle size={12} />
                  Verbindingsfout
                </span>
              )}
            </div>
            <p className="text-xs text-ink-muted mt-1 max-w-2xl">
              Koppel jullie Buffer-account zodat ingeplande posts automatisch in de <strong>Contentkalender</strong> per klant verschijnen. Klanten kunnen daar goedkeuren of opmerkingen geven.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="https://publish.buffer.com/settings/api"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-hover hover:bg-line-strong text-ink-muted transition-colors"
          >
            <span>Buffer API Key ophalen</span>
            <ExternalLink size={13} />
          </a>
          {isConnected && (
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium text-danger hover:bg-danger-soft transition-colors cursor-pointer"
              title="Koppeling verbreken"
            >
              <Unplug size={13} />
              <span>Ontkoppelen</span>
            </button>
          )}
        </div>
      </div>

      {status?.error && (
        <div className="p-3.5 rounded-card bg-warning-soft border border-warning/25 text-xs font-semibold text-warning flex items-center gap-2">
          <AlertCircle size={15} className="shrink-0" />
          <span>{status.error}</span>
        </div>
      )}

      {message && (
        <div
          className={`p-3.5 rounded-card text-xs font-semibold flex items-center gap-2 border ${
            message.type === 'ok'
              ? 'bg-success-soft border-success/25 text-success'
              : 'bg-danger-soft border-danger/25 text-danger'
          }`}
        >
          {message.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{message.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
        <div className="flex-1 space-y-1.5">
          <label className="text-xs font-semibold text-ink-subtle flex items-center gap-1.5">
            <KeyRound size={11} className="text-ink" />
            {isConnected ? 'Nieuwe Buffer API Key (overschrijft huidige)' : 'Buffer API Key (Personal Access Token)'}
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Plak hier je Buffer API Key..."
            className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm tabular-nums border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
          />
        </div>
        <Button type="submit" disabled={saving || !apiKey.trim()} className="gap-2 shrink-0 py-3 px-5">
          {saving ? <RefreshCw size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
          <span>{saving ? 'Testen...' : 'Opslaan & Testen'}</span>
        </Button>
      </form>
    </Card>
  );
};
