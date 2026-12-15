import * as React from 'react';
import {
  Cloud,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  KeyRound,
  FolderOpen,
  HelpCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Card, Button } from './UI';

export const OneDriveSettingsCard: React.FC = () => {
  const [configured, setConfigured] = React.useState(false);
  const [tenantId, setTenantId] = React.useState('');
  const [clientId, setClientId] = React.useState('');
  const [clientSecretInput, setClientSecretInput] = React.useState('');
  const [hasClientSecret, setHasClientSecret] = React.useState(false);
  const [secretPreview, setSecretPreview] = React.useState('');
  const [userEmail, setUserEmail] = React.useState('');
  const [rootFolder, setRootFolder] = React.useState('Studio Graaf Portaal');

  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [showGuide, setShowGuide] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadConfig = React.useCallback(async () => {
    try {
      const res = await fetch('/api/onedrive/config');
      const d = await res.json();
      if (d.success) {
        setConfigured(Boolean(d.configured));
        setTenantId(d.tenantId || '');
        setClientId(d.clientId || '');
        setHasClientSecret(Boolean(d.hasClientSecret));
        setSecretPreview(d.secretPreview || '');
        setUserEmail(d.userEmail || '');
        setRootFolder(d.rootFolder || 'Studio Graaf Portaal');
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
      const res = await fetch('/api/onedrive/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId,
          clientId,
          clientSecret: clientSecretInput.trim() || undefined,
          userEmail,
          rootFolder,
        }),
      });
      const d = await res.json();
      if (d.success) {
        setClientSecretInput('');
        await loadConfig();
        setStatusMsg({ type: 'ok', text: 'OneDrive-instellingen veilig opgeslagen! Klik op "Test Verbinding" om te controleren.' });
      } else {
        setStatusMsg({ type: 'err', text: d.error || 'Kon niet opslaan' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/onedrive/test', { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        setStatusMsg({
          type: 'ok',
          text: `Verbonden met OneDrive van ${d.ownerName}! (${d.freeGB} GB vrij van ${d.totalGB} GB)`,
        });
      } else {
        setStatusMsg({ type: 'err', text: d.error || 'Verbinding mislukt' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card className="p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-card bg-info-soft text-info flex items-center justify-center shrink-0">
            <Cloud size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-ink">Microsoft OneDrive (Opleveringen)</h2>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                  configured ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'
                }`}
              >
                {configured ? 'Geconfigureerd' : 'Nog in te stellen'}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-1">
              Alle foto&apos;s, video&apos;s en PDF&apos;s worden rechtstreeks opgeslagen in jullie Microsoft 365 OneDrive (0 MB op de database). Bestanden die je in Finder/Verkenner in de projectmap sleept verschijnen automatisch bij de klant!
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-hover hover:bg-line-strong text-sm font-medium text-ink-muted cursor-pointer"
        >
          <HelpCircle size={14} />
          <span>Eenmalige Azure setup (5 stappen)</span>
          {showGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {showGuide && (
        <div className="p-5 rounded-card bg-canvas border border-line space-y-2.5 text-xs text-ink-muted">
          <div className="font-semibold text-ink">
            Eenmalig instellen in Microsoft Entra ID (blijft daarna voor altijd werken zonder opnieuw inloggen):
          </div>
          <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
            <li>
              Ga naar <strong>portal.azure.com → Microsoft Entra ID → App registrations</strong> en open jullie bestaande app (<strong>Graaf Portaal</strong>) of maak een nieuwe app aan.
            </li>
            <li>
              Kopieer op <em>Overview</em> de <strong>Directory (tenant) ID</strong> en <strong>Application (client) ID</strong> en plak ze hieronder.
            </li>
            <li>
              Ga naar <strong>Certificates &amp; secrets → New client secret</strong> (kies 24 maanden), kopieer de <strong>Value</strong> en plak die hieronder bij <em>Client Secret</em>.
            </li>
            <li>
              Ga naar <strong>API permissions → Add a permission → Microsoft Graph → Application permissions</strong> (belangrijk: <em>Application</em>, niet Delegated) → zoek en vink aan: <code>Files.ReadWrite.All</code> en <code>User.Read.All</code>.
            </li>
            <li>
              Klik bovenaan op de knop <strong>Grant admin consent for Studio Graaf</strong> (groen vinkje). Vul hieronder het Microsoft 365 e-mailadres in waarvan de OneDrive gebruikt wordt en klik <strong>Opslaan → Test Verbinding</strong>.
            </li>
          </ol>
        </div>
      )}

      {statusMsg && (
        <div
          className={`p-3.5 rounded-card text-xs font-semibold flex items-center gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-success-soft border border-success/25 text-success'
              : 'bg-danger-soft border border-danger/25 text-danger'
          }`}
        >
          {statusMsg.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-ink-subtle">Directory (Tenant) ID</label>
            <input
              type="text"
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm tabular-nums border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-ink-subtle">Application (Client) ID</label>
            <input
              type="text"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm tabular-nums border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-semibold text-ink-subtle flex items-center gap-1">
              <KeyRound size={11} /> Client Secret (Value)
            </label>
            <input
              type="password"
              value={clientSecretInput}
              onChange={(e) => setClientSecretInput(e.target.value)}
              placeholder={hasClientSecret ? `Opgeslagen (${secretPreview}) — leeg laten om te behouden` : 'Plak secret Value...'}
              className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-ink-subtle">OneDrive M365 Account (E-mail)</label>
            <input
              type="email"
              value={userEmail}
              onChange={(e) => setUserEmail(e.target.value)}
              placeholder="bv. gerard@studio-graaf.be"
              className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-ink-subtle flex items-center gap-1">
              <FolderOpen size={11} /> Hoofdmap op OneDrive
            </label>
            <input
              type="text"
              value={rootFolder}
              onChange={(e) => setRootFolder(e.target.value)}
              placeholder="Studio Graaf Portaal"
              className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? 'Opslaan...' : 'Instellingen opslaan'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={testing}
            onClick={handleTest}
            className="gap-1.5"
          >
            <RefreshCw size={14} className={testing ? 'animate-spin' : ''} />
            {testing ? 'Verbinding testen...' : 'Test Verbinding'}
          </Button>
          <span className="text-xs text-ink-subtle">
            Mapstructuur: <code>{rootFolder || 'Studio Graaf Portaal'}/Klantnaam/Projectnaam</code>
          </span>
        </div>
      </form>
    </Card>
  );
};
