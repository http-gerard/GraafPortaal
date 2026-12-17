import * as React from 'react';
import {
  Repeat,
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  RefreshCw,
  Receipt,
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertCircle,
  ArrowUpRight,
  Sparkles,
  FolderKanban,
  FileCheck2,
  Building2,
} from 'lucide-react';
import { Card, Button, Badge } from './UI';
import {
  BillitOrder,
  MonthlyProject,
  fetchBillitOrders,
  fetchPortalState,
  formatEuro,
} from '../lib/portalApi';
import { MONTHLY_PRESETS } from '../lib/monthlyPresets';
import { localToday, retainerEnd, retainerEndDate, retainerTerm } from '../lib/retainers';
import { cn } from '../lib/utils';
import { useDatabase } from '../contexts/DatabaseContext';

interface MonthlyProjectsProps {
  onNavigateToClient?: (id: string) => void;
  onNavigateToProject?: (id: string) => void;
}

export const MonthlyProjects: React.FC<MonthlyProjectsProps> = ({
  onNavigateToClient,
  onNavigateToProject,
}) => {
  const { clients, projects: dbProjects } = useDatabase();
  const [projects, setProjects] = React.useState<MonthlyProject[]>([]);
  const [billitOrders, setBillitOrders] = React.useState<BillitOrder[]>([]);
  const [billitLoading, setBillitLoading] = React.useState(false);
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [showSuggestions, setShowSuggestions] = React.useState(true);
  const [toast, setToast] = React.useState<string | null>(null);

  const [monthDate, setMonthDate] = React.useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const monthKey = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`;
  const monthLabel = monthDate.toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' });

  // Add Form State (strictly linked to an existing Client in Client Hub)
  const [selectedClientId, setSelectedClientId] = React.useState('');
  const [title, setTitle] = React.useState('Hosting & Onderhoud');
  const [monthlyAmount, setMonthlyAmount] = React.useState('99');
  const [billingCycle, setBillingCycle] = React.useState<'monthly' | 'yearly'>('monthly');
  const [minMonths, setMinMonths] = React.useState('12');
  const [owner, setOwner] = React.useState('Gérard');
  const [deliverablesText, setDeliverablesText] = React.useState(MONTHLY_PRESETS[0].tasks.join('\n'));
  const [creating, setCreating] = React.useState(false);
  const [startDate, setStartDate] = React.useState(localToday);
  // Volgt de minimumduur, tot je zelf een datum kiest
  const [customEnd, setCustomEnd] = React.useState<string | null>(null);
  const endDate = customEnd ?? retainerEndDate(startDate || localToday(), Number(minMonths) || 0);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = React.useCallback(async (forceBillit = false) => {
    try {
      const s = await fetchPortalState();
      setProjects(s.monthlyProjects || []);
    } catch (e) {
      console.error(e);
    }
    setBillitLoading(true);
    try {
      const orders = await fetchBillitOrders(forceBillit);
      setBillitOrders(orders);
    } catch {
      // ignore
    } finally {
      setBillitLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const applyPreset = (presetId: string) => {
    const p = MONTHLY_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setTitle(p.shortTitle);
    setMonthlyAmount(String(p.price));
    setBillingCycle(p.billingCycle);
    setMinMonths(String(p.minMonths));
    setDeliverablesText(p.tasks.join('\n'));
  };

  const selectedClientObj = React.useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  // Suggestions: Existing clients that have a project (especially completed 'Klaar') without a linked MonthlyProject yet
  const suggestedProjectClients = React.useMemo(() => {
    const linkedClientIds = new Set(projects.map((mp) => mp.clientId).filter(Boolean));
    const linkedClientNames = new Set(projects.map((mp) => mp.clientName.trim().toLowerCase()));

    const byClient = new Map<
      string,
      { clientId: string; clientName: string; projectId: string; projectName: string; projectStatus: string; category: string }
    >();

    // Prioritize 'Klaar' projects first, then 'In Uitvoering', then 'Open'
    const sorted = [...dbProjects].sort((a, b) => {
      const rank = (s: string) => (s === 'Klaar' ? 0 : s === 'In Uitvoering' ? 1 : 2);
      return rank(a.status) - rank(b.status);
    });

    for (const p of sorted) {
      const cName = (p.client || '').trim();
      if (!cName) continue;
      const key = cName.toLowerCase();
      if (byClient.has(key)) continue;
      const clientObj = clients.find((c) => c.name.trim().toLowerCase() === key);
      if (!clientObj) continue;
      if (linkedClientIds.has(clientObj.id)) continue;
      if (linkedClientNames.has(key)) continue;

      byClient.set(key, {
        clientId: clientObj.id,
        clientName: clientObj.name,
        projectId: p.id,
        projectName: p.name,
        projectStatus: p.status,
        category: p.category,
      });
    }

    return Array.from(byClient.values());
  }, [dbProjects, clients, projects]);

  const handlePrefillFromSuggestion = (sug: (typeof suggestedProjectClients)[number]) => {
    setSelectedClientId(sug.clientId);
    applyPreset('hosting');
    setShowAddForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !selectedClientObj) return;

    setCreating(true);
    try {
      const delivs = deliverablesText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((t, idx) => ({ id: `del-${Date.now()}-${idx}`, title: t }));

      const res = await fetch('/api/portal/monthly-projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: selectedClientObj.id,
          clientName: selectedClientObj.name,
          title: title.trim(),
          monthlyAmount: Number(monthlyAmount.replace(',', '.')) || 0,
          billingCycle,
          minMonths: Number(minMonths) || 0,
          startDate: startDate || localToday(),
          endDate,
          owner,
          status: 'Actief',
          deliverables: delivs,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setProjects(data.monthlyProjects || []);
        setSelectedClientId('');
        setCustomEnd(null);
        setShowAddForm(false);
        flash(`Maandelijks traject gekoppeld aan ${selectedClientObj.name}.`);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleToggleDeliverable = async (mpId: string, deliverableId: string) => {
    const res = await fetch(`/api/portal/monthly-projects/${mpId}/toggle-deliverable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ month: monthKey, deliverableId }),
    });
    const data = await res.json();
    if (data.success) setProjects(data.monthlyProjects || []);
  };

  const handleUpdate = async (mpId: string, patch: Partial<MonthlyProject>) => {
    const res = await fetch(`/api/portal/monthly-projects/${mpId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.success) setProjects(data.monthlyProjects || []);
  };

  const handleDelete = async (mpId: string) => {
    if (!window.confirm('Dit maandelijks project verwijderen?')) return;
    const res = await fetch(`/api/portal/monthly-projects/${mpId}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) setProjects(data.monthlyProjects || []);
  };

  const activeProjects = projects.filter((p) => p.status === 'Actief');
  const today = localToday();
  const endingSoon = activeProjects.filter((p) => retainerTerm(retainerEnd(p), today).tone !== 'neutral');
  // Wat eerst afloopt staat bovenaan; opgezegd en gepauzeerd onderaan
  const sortedProjects = [...projects].sort((a, b) => {
    const key = (p: MonthlyProject) => `${p.status === 'Actief' ? 0 : 1}${retainerEnd(p) || '9999'}`;
    return key(a).localeCompare(key(b));
  });
  const totalMRR = activeProjects.reduce((sum, p) => sum + (Number(p.monthlyAmount) || 0), 0);
  const totalARR = totalMRR * 12;

  const totalDeliverablesCount = activeProjects.reduce((s, p) => s + (p.deliverables?.length || 0), 0);
  const doneDeliverablesCount = activeProjects.reduce(
    (s, p) => s + (p.completedByMonth?.[monthKey] || []).length,
    0
  );
  const completionPct =
    totalDeliverablesCount > 0 ? Math.round((doneDeliverablesCount / totalDeliverablesCount) * 100) : 0;

  const getLatestBillitForClient = (name: string): BillitOrder | null => {
    const q = (name || '').trim().toLowerCase();
    if (q.length < 3) return null;
    const match = billitOrders.find((o) => {
      if (o.orderType !== 'Invoice') return false;
      const cp = (o.counterPartyName || '').toLowerCase();
      return cp.includes(q) || q.includes(cp);
    });
    return match || null;
  };

  return (
    <div className="space-y-7">
      {toast && (
        <div className="p-3.5 rounded-card bg-success-soft border border-success/25 text-success text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink mt-1">Maandelijkse projecten</h1>
          <p className="text-sm text-ink-muted mt-1">
            Centrale maandcockpit over alle gekoppelde klanten (Hosting, SEO/GEO, Social, Ads), maandchecklists & live Billit-status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" onClick={() => loadAll(true)} disabled={billitLoading} className="gap-1.5">
            <RefreshCw size={15} className={`text-ink ${billitLoading ? 'animate-spin' : ''}`} />
            Billit Status
          </Button>
          <Button onClick={() => setShowAddForm((v) => !v)} className="gap-2">
            <Plus size={16} />
            Nieuw Maandelijks Project
          </Button>
        </div>
      </header>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 border border-line">
          <div className="text-xs font-semibold text-ink-subtle">Actieve Retainers</div>
          <div className="text-2xl font-semibold text-ink mt-1">{activeProjects.length}</div>
          <div className="text-xs text-ink-subtle mt-1">{endingSoon.length > 0 ? `${endingSoon.length} afgelopen of bijna afgelopen` : `${projects.length} totaal gekoppeld`}</div>
        </Card>
        <Card className="p-5 border border-line bg-ink text-white">
          <div className="text-xs font-semibold text-accent">Maandelijkse Omzet (MRR)</div>
          <div className="text-2xl font-semibold text-white mt-1">{formatEuro(totalMRR)}</div>
          <div className="text-xs text-white/60 mt-1">Excl. btw per maand</div>
        </Card>
        <Card className="p-5 border border-line">
          <div className="text-xs font-semibold text-ink-subtle">Jaarlijkse Run-rate (ARR)</div>
          <div className="text-2xl font-semibold text-ink mt-1">{formatEuro(totalARR)}</div>
          <div className="text-xs text-ink-subtle mt-1">12× actieve MRR</div>
        </Card>
        <Card className="p-5 border border-line">
          <div className="text-xs font-semibold text-ink-subtle capitalize">Voortgang {monthLabel}</div>
          <div className="text-2xl font-semibold text-success mt-1">{completionPct}%</div>
          <div className="text-xs text-ink-subtle mt-1">
            {doneDeliverablesCount} / {totalDeliverablesCount} maandtaken klaar
          </div>
        </Card>
      </div>

      {/* Smart Suggestion Banner: Project clients without a monthly retainer yet */}
      {suggestedProjectClients.length > 0 && showSuggestions && (
        <div className="rounded-card bg-hover border border-line-strong p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-ink" />
              <span className="text-xs font-semibold text-ink">
                {suggestedProjectClients.length}{' '}
                {suggestedProjectClients.length === 1 ? 'projectklant' : 'projectklanten'} zonder gekoppeld maandelijks traject
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSuggestions(false)}
              className="text-xs font-medium text-ink-subtle hover:text-ink-muted cursor-pointer"
            >
              Verbergen
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {suggestedProjectClients.map((sug) => (
              <div
                key={`${sug.clientName}-${sug.projectId}`}
                className="flex items-center gap-2.5 bg-white border border-line rounded-control px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-ink flex items-center gap-1.5">
                    <span>{sug.clientName}</span>
                    {sug.projectStatus === 'Klaar' && (
                      <span className="px-1.5 py-0.5 rounded-md bg-success-soft text-success text-xs font-semibold">
                        Opgeleverd
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-ink-muted font-medium">
                    Project: {sug.projectName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handlePrefillFromSuggestion(sug)}
                  className="ml-1 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-ink text-white hover:brightness-110 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={12} /> Koppel
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Form (Real Client + Optional Project Link) */}
      {showAddForm && (
        <Card className="p-6 border-2 border-line-strong space-y-4">
          <h3 className="text-base font-semibold text-ink">Nieuw maandelijks project koppelen</h3>

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-ink-subtle">Preset / Pakket kiezen</label>
              <select
                onChange={(e) => applyPreset(e.target.value)}
                defaultValue="hosting"
                className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                <option value="">-- Kies Studio Graaf pakket --</option>
                {MONTHLY_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Klant (Client Hub)</label>
                <select
                  required
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value="">-- Kies bestaande klant uit Client Hub --</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Dienst / Pakketnaam</label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="bv. Pakket Groei (Hosting + SEO + Social)"
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Bedrag / mnd (€)</label>
                <input
                  required
                  type="number"
                  step="1"
                  min="0"
                  value={monthlyAmount}
                  onChange={(e) => setMonthlyAmount(e.target.value)}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Facturatie</label>
                <select
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'yearly')}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value="monthly">Maandelijks</option>
                  <option value="yearly">Jaarlijks</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Verantwoordelijke</label>
                <select
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value="Gérard">Gérard</option>
                  <option value="Warre">Warre</option>
                  <option value="Gérard & Warre">Gérard & Warre</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Minimumlooptijd (mnd)</label>
                <select
                  value={minMonths}
                  onChange={(e) => setMinMonths(e.target.value)}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value="3">3 maanden</option>
                  <option value="6">6 maanden</option>
                  <option value="12">12 maanden</option>
                  <option value="0">Geen minimum</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="retainer-start" className="text-xs font-semibold text-ink-subtle">Startdatum</label>
                <input
                  id="retainer-start"
                  required
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>
              <div>
                <label htmlFor="retainer-end" className="text-xs font-semibold text-ink-subtle">Einddatum (leeg = doorlopend)</label>
                <input
                  id="retainer-end"
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-ink-subtle">Maandelijkse taken / deliverables (1 per regel)</label>
              <textarea
                rows={3}
                value={deliverablesText}
                onChange={(e) => setDeliverablesText(e.target.value)}
                className="mt-1 w-full rounded-control p-3 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShowAddForm(false)}>Annuleren</Button>
              <Button type="submit" disabled={creating}>{creating ? 'Opslaan...' : 'Opslaan & Koppelen'}</Button>
            </div>
          </form>
        </Card>
      )}

      {/* Month Switcher */}
      <div className="flex items-center justify-between bg-white p-3 rounded-card border border-line">
        <span className="text-xs font-semibold text-ink-muted pl-2">
          Maandelijkse opvolging
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMonthDate(new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1))}
            className="p-2 rounded-control bg-hover hover:bg-line-strong cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="text-sm font-semibold text-ink capitalize min-w-[150px] text-center">
            {monthLabel}
          </span>
          <button
            onClick={() => setMonthDate(new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1))}
            className="p-2 rounded-control bg-hover hover:bg-line-strong cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Projects Grid */}
      {projects.length === 0 ? (
        <Card className="p-6 text-center space-y-3 border border-dashed border-line">
          <Repeat className="w-10 h-10 text-ink-subtle mx-auto" />
          <h3 className="text-base font-semibold text-ink">Nog geen maandelijkse projecten gekoppeld</h3>
          <p className="text-xs text-ink-muted max-w-md mx-auto">
            Koppel klanten rechtstreeks vanuit een project, een klantfiche, een getekende offerte of via de knop hieronder.
          </p>
          <Button onClick={() => setShowAddForm(true)} className="gap-2">
            <Plus size={16} /> Eerste maandelijks project koppelen
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {sortedProjects.map((mp) => {
            const end = retainerEnd(mp);
            const term = retainerTerm(end, today);
            const doneIds = mp.completedByMonth?.[monthKey] || [];
            const totalDel = mp.deliverables?.length || 0;
            const latestBillit = getLatestBillitForClient(mp.billitMatchName || mp.clientName);

            const resolvedClient =
              clients.find((c) => mp.clientId && c.id === mp.clientId) ||
              clients.find((c) => c.name.trim().toLowerCase() === mp.clientName.trim().toLowerCase());

            const resolvedProject = mp.projectId
              ? dbProjects.find((p) => p.id === mp.projectId)
              : undefined;

            return (
              <Card key={mp.id} className="p-6 space-y-4 border border-line flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {resolvedClient && onNavigateToClient ? (
                          <button
                            type="button"
                            onClick={() => onNavigateToClient(resolvedClient.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-ink bg-selected hover:bg-line-strong px-2 py-0.5 rounded-control transition-colors cursor-pointer"
                            title="Open klantfiche"
                          >
                            <Building2 size={11} />
                            {resolvedClient.name}
                            <ArrowUpRight size={11} />
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-ink">
                            {mp.clientName}
                          </span>
                        )}
                        <Badge variant={mp.status === 'Actief' ? 'healthy' : 'on-hold'}>{mp.status}</Badge>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-hover text-ink-muted">
                          {mp.owner}
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-ink mt-1.5">{mp.title}</h3>

                      <div className="text-xs text-ink-muted mt-0.5">
                        <strong className="text-ink">
                          {formatEuro(mp.monthlyAmount)}/mnd
                        </strong>
                        {mp.billingCycle === 'yearly' && (
                          <span className="ml-1 text-ink font-semibold">
                            (jaarlijks vooraf: {formatEuro(mp.monthlyAmount * 12)}/jr)
                          </span>
                        )}
                        {mp.minMonths > 0 && <span className="ml-2">· Min. {mp.minMonths} mnd</span>}
                      </div>

                      {/* Linked Project / Signed Quote Badges */}
                      {(mp.projectName || mp.quoteNumber) && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {mp.projectName && (
                            <button
                              type="button"
                              onClick={() => resolvedProject && onNavigateToProject?.(resolvedProject.id)}
                              disabled={!resolvedProject || !onNavigateToProject}
                              className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-control bg-hover hover:bg-selected hover:text-ink text-ink-muted transition-colors cursor-pointer disabled:cursor-default"
                            >
                              <FolderKanban size={11} />
                              Project: {mp.projectName}
                              {resolvedProject && <ArrowUpRight size={10} />}
                            </button>
                          )}

                          {mp.quoteNumber && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-success-soft text-success">
                              <FileCheck2 size={11} />
                              Vanuit offerte {mp.quoteNumber}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={mp.status}
                        onChange={(e) => handleUpdate(mp.id, { status: e.target.value as MonthlyProject['status'] })}
                        className="rounded-control px-2 py-1 text-xs border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      >
                        <option value="Actief">Actief</option>
                        <option value="Gepauzeerd">Gepauzeerd</option>
                        <option value="Opgezegd">Opgezegd</option>
                      </select>
                      <button
                        onClick={() => handleDelete(mp.id)}
                        className="p-1.5 text-ink-subtle hover:text-danger rounded-control cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Looptijd: opslaan bij verlaten van het veld, niet bij elke toets */}
                  <div className="flex flex-wrap items-end gap-3">
                    {([['startDate', 'Start', mp.startDate], ['endDate', 'Einde', end]] as const).map(([field, label, value]) => (
                      <label key={field} className="text-xs font-semibold text-ink-subtle">
                        {label}
                        <input
                          key={value}
                          type="date"
                          defaultValue={value}
                          onBlur={(e) => {
                            const next = e.target.value;
                            if (next === value || (!next && field === 'startDate')) return;
                            handleUpdate(mp.id, { [field]: next });
                          }}
                          className="block mt-1 min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm font-normal text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        />
                      </label>
                    ))}
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold sm:mb-1.5',
                        mp.status !== 'Actief' || term.tone === 'neutral'
                          ? 'bg-hover text-ink-muted'
                          : term.tone === 'warning'
                          ? 'bg-warning-soft text-warning'
                          : 'bg-danger-soft text-danger'
                      )}
                    >
                      <Clock size={12} /> {term.label}
                    </span>
                  </div>

                  {/* Live Billit Status Strip */}
                  <div className="px-3.5 py-2 rounded-control bg-canvas border border-line flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink-muted flex items-center gap-1.5">
                      <Receipt size={13} className="text-ink" /> Laatste Billit factuur
                    </span>
                    {latestBillit ? (
                      <span
                        className={`font-semibold inline-flex items-center gap-1 ${
                          latestBillit.paid
                            ? 'text-success'
                            : latestBillit.overdue
                            ? 'text-danger'
                            : 'text-warning'
                        }`}
                      >
                        {latestBillit.paid ? (
                          <CheckCircle2 size={12} />
                        ) : latestBillit.overdue ? (
                          <AlertCircle size={12} />
                        ) : (
                          <Clock size={12} />
                        )}
                        #{latestBillit.orderNumber} ·{' '}
                        {latestBillit.paid ? 'Betaald' : latestBillit.overdue ? 'Vervallen' : 'Openstaand'} (
                        {formatEuro(latestBillit.totalIncl)})
                      </span>
                    ) : (
                      <span className="text-ink-subtle font-medium">Geen match op "{mp.clientName}"</span>
                    )}
                  </div>

                  {/* Monthly Checklist */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-ink-subtle">
                      <span className="capitalize">Checklist {monthLabel}</span>
                      <span>
                        {doneIds.length} / {totalDel}
                      </span>
                    </div>
                    {(mp.deliverables || []).map((del) => {
                      const checked = doneIds.includes(del.id);
                      return (
                        <button
                          key={del.id}
                          type="button"
                          onClick={() => handleToggleDeliverable(mp.id, del.id)}
                          className={`w-full flex items-center gap-2.5 p-2.5 rounded-control border text-left text-xs transition-colors cursor-pointer ${
                            checked
                              ? 'bg-success-soft border-success/25 text-success'
                              : 'bg-white border-line text-ink-muted hover:border-line-strong'
                          }`}
                        >
                          {checked ? (
                            <CheckCircle2 size={16} className="text-success shrink-0" />
                          ) : (
                            <Circle size={16} className="text-ink-subtle shrink-0" />
                          )}
                          <span className={checked ? 'line-through font-semibold' : 'font-semibold'}>{del.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
