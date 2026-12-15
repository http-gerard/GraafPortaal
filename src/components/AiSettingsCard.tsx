import * as React from 'react';
import { Sparkles, CheckCircle2, KeyRound, RefreshCw, Trash2 } from 'lucide-react';
import { Card, Button } from './UI';

export const AiSettingsCard: React.FC = () => {
  const [provider, setProvider] = React.useState<'auto' | 'claude' | 'gemini'>('auto');
  const [activeEngine, setActiveEngine] = React.useState<string>('skill-advisor');
  const [hasAnthropicKey, setHasAnthropicKey] = React.useState(false);
  const [hasGeminiKey, setHasGeminiKey] = React.useState(false);
  const [anthropicPreview, setAnthropicPreview] = React.useState('');
  const [geminiPreview, setGeminiPreview] = React.useState('');

  const [anthropicInput, setAnthropicInput] = React.useState('');
  const [geminiInput, setGeminiInput] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadConfig = React.useCallback(async () => {
    try {
      const res = await fetch('/api/ai/config');
      const d = await res.json();
      if (d.success) {
        setProvider(d.provider || 'auto');
        setActiveEngine(d.activeEngine || 'skill-advisor');
        setHasAnthropicKey(Boolean(d.hasAnthropicKey));
        setHasGeminiKey(Boolean(d.hasGeminiKey));
        setAnthropicPreview(d.anthropicKeyPreview || '');
        setGeminiPreview(d.geminiKeyPreview || '');
      }
    } catch {
      // ignore
    }
  }, []);

  React.useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/ai/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          anthropicApiKey: anthropicInput.trim() || undefined,
          geminiApiKey: geminiInput.trim() || undefined,
        }),
      });
      const d = await res.json();
      if (d.success) {
        setAnthropicInput('');
        setGeminiInput('');
        await loadConfig();
        setStatusMsg({ type: 'ok', text: 'AI-instellingen veilig opgeslagen!' });
      } else {
        setStatusMsg({ type: 'err', text: d.error || 'Kon niet opslaan' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async (which: 'anthropic' | 'gemini') => {
    await fetch('/api/ai/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(which === 'anthropic' ? { clearAnthropicKey: true } : { clearGeminiKey: true }),
    });
    await loadConfig();
    setStatusMsg({ type: 'ok', text: `${which === 'anthropic' ? 'Claude' : 'Gemini'} API-key verwijderd.` });
  };

  const handleTest = async () => {
    setTesting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/ai/test', { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        setStatusMsg({ type: 'ok', text: `${d.message} (${d.model})` });
      } else {
        setStatusMsg({ type: 'err', text: d.error || 'Test mislukt' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card className="p-6 mt-6">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-control bg-ink text-accent flex items-center justify-center">
            <Sparkles size={20} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink">AI Offerte Sparring (Claude / Gemini)</h3>
            <p className="text-xs text-ink-muted">
              Koppel een Claude (Anthropic) of Gemini API-key zodat de AI rechtstreeks met je spart en dia's in presentaties live aanpast.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border ${
            activeEngine === 'claude' || activeEngine === 'gemini'
              ? 'bg-success-soft text-success border-success/25'
              : 'bg-warning-soft text-warning border-warning/25'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              activeEngine === 'claude' || activeEngine === 'gemini' ? 'bg-success animate-pulse' : 'bg-warning'
            }`}
          />
          {activeEngine === 'claude'
            ? 'Claude (Anthropic) Actief'
            : activeEngine === 'gemini'
            ? 'Gemini (Google) Actief'
            : 'Lokale Skill-engine (geen key)'}
        </span>
      </div>

      {statusMsg && (
        <div
          className={`mb-4 p-3 rounded-control text-xs font-semibold flex items-center gap-2 border ${
            statusMsg.type === 'ok'
              ? 'bg-success-soft border-success/25 text-success'
              : 'bg-danger-soft border-danger/25 text-danger'
          }`}
        >
          <CheckCircle2 size={15} />
          <span>{statusMsg.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="text-xs font-semibold text-ink-muted block mb-1.5">Voorkeur AI-motor</label>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'auto', label: 'Automatisch (Claude eerst)' },
              { id: 'claude', label: 'Claude (Anthropic — aanbevolen)' },
              { id: 'gemini', label: 'Gemini (Google)' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setProvider(opt.id as 'auto' | 'claude' | 'gemini')}
                className={`px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium border transition-colors cursor-pointer ${
                  provider === opt.id
                    ? 'bg-ink text-white border-ink'
                    : 'bg-canvas text-ink-muted border-line hover:bg-selected'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-1">
                <KeyRound size={11} /> Claude API-key (Anthropic)
              </label>
              {hasAnthropicKey && (
                <button
                  type="button"
                  onClick={() => handleClearKey('anthropic')}
                  className="text-xs font-medium text-danger hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Trash2 size={10} /> Wis ({anthropicPreview})
                </button>
              )}
            </div>
            <input
              type="password"
              value={anthropicInput}
              onChange={(e) => setAnthropicInput(e.target.value)}
              placeholder={hasAnthropicKey ? `Opgeslagen (${anthropicPreview}) — laat leeg om te behouden` : 'sk-ant-api03-...'}
              className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm tabular-nums border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-1">
                <KeyRound size={11} /> Gemini API-key (Google, optioneel)
              </label>
              {hasGeminiKey && (
                <button
                  type="button"
                  onClick={() => handleClearKey('gemini')}
                  className="text-xs font-medium text-danger hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Trash2 size={10} /> Wis ({geminiPreview})
                </button>
              )}
            </div>
            <input
              type="password"
              value={geminiInput}
              onChange={(e) => setGeminiInput(e.target.value)}
              placeholder={hasGeminiKey ? `Opgeslagen (${geminiPreview}) — laat leeg om te behouden` : 'AIzaSy...'}
              className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm tabular-nums border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button type="submit" disabled={saving} className="gap-1.5 text-xs">
            {saving ? 'Opslaan...' : 'AI-instellingen Opslaan'}
          </Button>
          <Button type="button" variant="secondary" onClick={handleTest} disabled={testing} className="gap-1.5 text-xs">
            <RefreshCw size={13} className={testing ? 'animate-spin text-ink' : 'text-ink'} />
            {testing ? 'Testen...' : 'Test AI Verbinding'}
          </Button>
        </div>
      </form>
    </Card>
  );
};
