import * as React from 'react';
import {
  Coins,
  Clock,
  Plus,
  Minus,
  CheckCircle2,
  History,
  Repeat,
  Trash2,
  Infinity as InfinityIcon,
} from 'lucide-react';
import { Card, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { TicketCreditAccount, fetchPortalState, formatCredits } from '../lib/portalApi';

const QUICK_MINUTE_STEPS = [
  { label: '10 min', minutes: 10 },
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '45 min', minutes: 45 },
  { label: '1 uur', minutes: 60 },
];

const CREDIT_PACK_STEPS = [
  { label: '+1u', credits: 1 },
  { label: '+2u', credits: 2 },
  { label: '+5u', credits: 5 },
  { label: '+10u', credits: 10 },
];

interface TicketCreditPanelProps {
  accounts?: Record<string, TicketCreditAccount>;
  onAccountsChange?: (accounts: Record<string, TicketCreditAccount>) => void;
  onSelectClientFilter?: (clientName: string) => void;
}

export const TicketCreditPanel: React.FC<TicketCreditPanelProps> = ({
  accounts: controlledAccounts,
  onAccountsChange,
  onSelectClientFilter,
}) => {
  const { clients, tickets } = useDatabase();
  const [internalAccounts, setInternalAccounts] = React.useState<Record<string, TicketCreditAccount>>({});
  const accounts = controlledAccounts ?? internalAccounts;
  const setAccounts = React.useCallback(
    (next: Record<string, TicketCreditAccount>) => {
      if (onAccountsChange) onAccountsChange(next);
      else setInternalAccounts(next);
    },
    [onAccountsChange]
  );

  const [selectedClientId, setSelectedClientId] = React.useState<string>('');

  // Monthly package settings
  const [hasSub, setHasSub] = React.useState(false);
  const [monthlyCredits, setMonthlyCredits] = React.useState('2');

  // Time deduction (minutes — kept as string so input can be fully cleared while typing)
  const [usageMinutesStr, setUsageMinutesStr] = React.useState('15');
  const usageMinutes = Math.max(0, parseInt(usageMinutesStr, 10) || 0);
  const [usageNote, setUsageNote] = React.useState('');
  const [usageTicketId, setUsageTicketId] = React.useState('');

  // Purchased credits top-up (hours/credits — never expire)
  const [buyCredits, setBuyCredits] = React.useState('5');
  const [buyNote, setBuyNote] = React.useState('');

  const [toast, setToast] = React.useState<string | null>(null);
  const currentMonth = new Date().toISOString().slice(0, 7);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  React.useEffect(() => {
    if (controlledAccounts !== undefined) return;
    fetchPortalState()
      .then((s) => setInternalAccounts(s.ticketAccounts || {}))
      .catch(console.error);
  }, [controlledAccounts]);

  React.useEffect(() => {
    if (!selectedClientId && clients.length > 0) {
      setSelectedClientId(clients[0].id);
    }
  }, [clients, selectedClientId]);

  const activeAccount = selectedClientId ? accounts[selectedClientId] : undefined;
  const selectedClient = clients.find((c) => c.id === selectedClientId) || null;

  React.useEffect(() => {
    if (activeAccount) {
      setHasSub(activeAccount.hasSubscription);
      setMonthlyCredits(String(activeAccount.monthlyCredits || 2));
    } else {
      setHasSub(false);
      setMonthlyCredits('2');
    }
    setUsageTicketId('');
  }, [selectedClientId, activeAccount?.hasSubscription, activeAccount?.monthlyCredits]);

  const ticketsForSelectedClient = React.useMemo(() => {
    if (!selectedClient) return [];
    const targetName = selectedClient.name.trim().toLowerCase();
    return tickets.filter((t) => (t.client || '').trim().toLowerCase() === targetName);
  }, [tickets, selectedClient]);

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    const mc = hasSub ? Math.max(0, Number(monthlyCredits.replace(',', '.')) || 0) : 0;

    const res = await fetch('/api/portal/tickets/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: selectedClient.id,
        clientName: selectedClient.name,
        hasSubscription: hasSub && mc > 0,
        monthlyCredits: mc,
      }),
    });
    const data = await res.json();
    if (data.success) {
      setAccounts(data.ticketAccounts);
      flash(
        hasSub && mc > 0
          ? `Maandpakket voor ${selectedClient.name} ingesteld op ${mc}u/mnd (vernieuwt automatisch elke maand).`
          : `Maandpakket voor ${selectedClient.name} uitgeschakeld. Aangekochte credits blijven behouden.`
      );
    }
  };

  const handleDeductTime = async () => {
    if (!selectedClient || usageMinutes <= 0) return;
    const linkedTicket = ticketsForSelectedClient.find((t) => t.id === usageTicketId);
    const res = await fetch('/api/portal/tickets/transaction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: selectedClient.id,
        clientName: selectedClient.name,
        type: 'usage',
        minutes: -Math.abs(usageMinutes),
        ticketId: linkedTicket?.id,
        ticketTitle: linkedTicket?.title,
        note: usageNote.trim() || `Aanpassing (${usageMinutes} min)`,
        author: 'Studio Graaf',
        month: currentMonth,
      }),
    });
    const data = await res.json();
    if (data.success) {
      setAccounts(data.ticketAccounts);
      setUsageNote('');
      flash(`${usageMinutes} min afgeboekt bij ${selectedClient.name}.`);
    }
  };

  const handleBuyCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    const cr = Number(buyCredits.replace(',', '.')) || 0;
    if (!selectedClient || cr <= 0) return;
    const minutes = Math.round(cr * 60);
    const res = await fetch('/api/portal/tickets/transaction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: selectedClient.id,
        clientName: selectedClient.name,
        type: 'topup',
        minutes,
        note: buyNote.trim() || `Aangekochte credits (+${cr}u — onbeperkt geldig)`,
        author: 'Studio Graaf',
        month: currentMonth,
      }),
    });
    const data = await res.json();
    if (data.success) {
      setAccounts(data.ticketAccounts);
      setBuyNote('');
      flash(`+${cr} aangekochte credit(s) toegevoegd bij ${selectedClient.name} (vervallen nooit).`);
    }
  };

  const handleUndoTransaction = async (clientId: string, txId: string) => {
    if (!window.confirm('Deze boeking ongedaan maken? Het saldo wordt direct herrekend.')) return;
    const res = await fetch(`/api/portal/tickets/transaction/${clientId}/${txId}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      setAccounts(data.ticketAccounts);
      flash('Boeking ongedaan gemaakt en saldo herrekend.');
    }
  };

  const configuredAccounts = React.useMemo(
    () => (Object.values(accounts) as TicketCreditAccount[]).filter((a) => clients.some((c) => c.id === a.clientId)),
    [accounts, clients]
  );

  const monthlyRem = activeAccount?.monthlyRemaining ?? 0;
  const purchasedRem = activeAccount?.purchasedCredits ?? 0;
  const totalRem = activeAccount?.currentBalance ?? 0;

  return (
    <Card className="p-6 md:p-8 space-y-6 border border-line">
      {toast && (
        <div className="p-3 rounded-control bg-success-soft border border-success/25 text-success text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={15} />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-card bg-ink text-accent flex items-center justify-center">
            <Coins size={20} />
          </div>
          <div>
            <span className="text-xs font-semibold text-ink">
              1 Credit = 1 Uur · Maandpakket vernieuwt automatisch · Aangekochte credits blijven altijd geldig
            </span>
            <h3 className="text-base font-semibold text-ink">Credits & Aanpassingen per Klant</h3>
          </div>
        </div>

        {/* Central Client Picker */}
        <div className="min-w-[240px]">
          <select
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
          >
            <option value="">-- Kies klant uit Client Hub --</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Overview cards for all configured client accounts */}
      {configuredAccounts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {configuredAccounts.map((acc) => {
            const clientObj = clients.find((c) => c.id === acc.clientId);
            const displayName = clientObj?.name || acc.clientName;
            return (
              <div
                key={acc.clientId}
                onClick={() => {
                  setSelectedClientId(acc.clientId);
                  onSelectClientFilter?.(displayName);
                }}
                className={`p-4 rounded-card border transition-colors cursor-pointer ${
                  selectedClientId === acc.clientId
                    ? 'border-ink bg-hover ring-1 ring-ink/15'
                    : 'border-line bg-white hover:border-line-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink truncate">{displayName}</span>
                  {acc.hasSubscription && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-success-soft text-success border border-success/25 shrink-0 flex items-center gap-1">
                      <Repeat size={9} /> {acc.monthlyCredits}u/mnd
                    </span>
                  )}
                </div>
                <div className={`text-base font-semibold mt-1.5 ${acc.currentBalance < 0 ? 'text-danger' : 'text-ink'}`}>
                  {formatCredits(acc.currentBalance)}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold text-ink-muted mt-1.5 pt-1.5 border-t border-line">
                  {acc.hasSubscription && (
                    <span>
                      Maand: <strong className="text-ink">{(acc.monthlyRemaining ?? 0).toFixed(2).replace('.', ',')} / {acc.monthlyCredits}u</strong>
                    </span>
                  )}
                  <span>
                    Aangekocht:{' '}
                    <strong className={(acc.purchasedCredits ?? 0) < 0 ? 'text-danger' : 'text-success'}>
                      {(acc.purchasedCredits ?? 0).toFixed(2).replace('.', ',')}u
                    </strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Client Live 2-Pot Balance Strip */}
      {selectedClient && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-4 rounded-card bg-ink text-white">
            <div className="text-xs font-semibold text-accent">
              Totaal beschikbaar · {selectedClient.name}
            </div>
            <div className={`text-2xl font-semibold mt-1 ${totalRem < 0 ? 'text-danger-bright' : 'text-white'}`}>
              {formatCredits(totalRem)}
            </div>
          </div>

          <div className="p-4 rounded-card bg-canvas border border-line">
            <div className="text-xs font-semibold text-ink-subtle flex items-center gap-1">
              <Repeat size={11} className="text-ink" /> Maandpakket ({currentMonth})
            </div>
            <div className="text-base font-semibold text-ink mt-1">
              {activeAccount?.hasSubscription
                ? `${monthlyRem.toFixed(2).replace('.', ',')} / ${activeAccount.monthlyCredits} cr`
                : 'Geen maandpakket'}
            </div>
            <div className="text-xs text-ink-subtle mt-0.5">
              {activeAccount?.hasSubscription
                ? 'Vernieuwt automatisch elke 1ste van de maand'
                : 'Enkel op aangekochte credits'}
            </div>
          </div>

          <div className="p-4 rounded-card bg-canvas border border-line">
            <div className="text-xs font-semibold text-ink-subtle flex items-center gap-1">
              <InfinityIcon size={12} className="text-success" /> Aangekochte credits
            </div>
            <div className={`text-base font-semibold mt-1 ${purchasedRem < 0 ? 'text-danger' : 'text-success'}`}>
              {formatCredits(purchasedRem)}
            </div>
            <div className="text-xs text-ink-subtle mt-0.5">
              Blijven altijd geldig · vervallen nooit
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT (7 cols): Daily action — Log adjustment time directly */}
        <div className="lg:col-span-7 p-5 rounded-card bg-canvas border border-line space-y-4">
          <div>
            <h4 className="text-sm font-semibold text-ink">
              Hoelang ben je bezig geweest met aanpassingen?
            </h4>
            <p className="text-xs text-ink-muted mt-0.5">
              Gaat automatisch <strong>eerst van het maandpakket</strong> en zodra dat op is van de <strong>aangekochte credits</strong>.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_MINUTE_STEPS.map((st) => (
              <button
                key={st.minutes}
                type="button"
                onClick={() => setUsageMinutesStr(String(st.minutes))}
                className={`px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
                  usageMinutes === st.minutes
                    ? 'bg-selected text-ink'
                    : 'bg-white border border-line text-ink-muted hover:border-ink'
                }`}
              >
                {st.label} ({(st.minutes / 60).toFixed(2).replace('.', ',')} cr)
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-ink-subtle">Of eigen aantal minuten</label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  step={5}
                  value={usageMinutesStr}
                  onChange={(e) => setUsageMinutesStr(e.target.value)}
                  placeholder="bv. 25"
                  className="w-24 rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
                <span className="text-xs font-semibold text-ink-muted flex items-center gap-1">
                  <Clock size={12} /> = {(usageMinutes / 60).toFixed(2).replace('.', ',')} credit
                </span>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-ink-subtle">
                Koppel aan ticket (optioneel)
              </label>
              <select
                value={usageTicketId}
                onChange={(e) => setUsageTicketId(e.target.value)}
                disabled={ticketsForSelectedClient.length === 0}
                className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm disabled:opacity-50 border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                <option value="">
                  {ticketsForSelectedClient.length > 0
                    ? '-- Optioneel: kies ticket --'
                    : '-- Geen tickets bij deze klant --'}
                </option>
                {ticketsForSelectedClient.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <input
            type="text"
            value={usageNote}
            onChange={(e) => setUsageNote(e.target.value)}
            placeholder="Wat heb je aangepast? (bv. Tekst & foto's op dienstenpagina bijgewerkt)"
            className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
          />

          <Button
            type="button"
            disabled={!selectedClient || usageMinutes <= 0}
            onClick={handleDeductTime}
            className="gap-1.5 bg-ink hover:bg-ink/85"
          >
            <Minus size={14} /> Afboeken (-{usageMinutes} min) bij {selectedClient?.name || 'klant'}
          </Button>
        </div>

        {/* RIGHT (5 cols): Monthly package setup + Buy extra non-expiring credits */}
        <div className="lg:col-span-5 space-y-4">
          {/* Monthly Package Setup */}
          <form
            onSubmit={handleSaveSubscription}
            className="p-5 rounded-card bg-canvas border border-line space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-ink-muted flex items-center gap-1.5">
                <Repeat size={13} className="text-ink" /> Maandpakket (vernieuwt elke maand)
              </h4>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-ink-muted cursor-pointer">
              <input
                type="checkbox"
                checked={hasSub}
                onChange={(e) => setHasSub(e.target.checked)}
                className="rounded-control border-line-strong text-ink"
              />
              <span>Klant heeft standaard uren in maandpakket</span>
            </label>

            {hasSub && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={monthlyCredits}
                  onChange={(e) => setMonthlyCredits(e.target.value)}
                  className="w-24 rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
                <span className="text-xs font-semibold text-ink-muted">uur / maand (reset elke 1ste)</span>
              </div>
            )}

            <Button type="submit" size="sm" variant="secondary" disabled={!selectedClient}>
              Maandpakket opslaan
            </Button>
          </form>

          {/* Buy Non-Expiring Credits */}
          <form
            onSubmit={handleBuyCredits}
            className="p-5 rounded-card bg-canvas border border-line space-y-3"
          >
            <h4 className="text-xs font-semibold text-ink-muted flex items-center gap-1.5">
              <InfinityIcon size={14} className="text-success" /> Aangekochte credits toevoegen (vervallen nooit)
            </h4>

            <div className="flex flex-wrap gap-1.5">
              {CREDIT_PACK_STEPS.map((st) => (
                <button
                  key={st.credits}
                  type="button"
                  onClick={() => setBuyCredits(String(st.credits))}
                  className={`px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium cursor-pointer ${
                    Number(buyCredits) === st.credits
                      ? 'bg-success text-white'
                      : 'bg-white border border-line text-ink-muted hover:border-success'
                  }`}
                >
                  {st.label}
                </button>
              ))}
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={buyCredits}
                onChange={(e) => setBuyCredits(e.target.value)}
                className="w-20 rounded-control px-2.5 py-1 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={buyNote}
                onChange={(e) => setBuyNote(e.target.value)}
                placeholder="Optionele notitie (bv. Strippenkaart 5u)"
                className="flex-1 rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
              <Button type="submit" size="sm" disabled={!selectedClient} className="gap-1 shrink-0">
                <Plus size={14} /> +{buyCredits || 0}u
              </Button>
            </div>
          </form>
        </div>
      </div>

      {/* Transaction History for selected client */}
      {activeAccount && activeAccount.transactions.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-line">
          <div className="text-xs font-semibold text-ink-subtle flex items-center gap-1.5">
            <History size={13} /> Historiek — {selectedClient?.name || activeAccount.clientName}
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-line border border-line rounded-card bg-white">
            {activeAccount.transactions.map((tx) => {
              const splitLabel =
                tx.minutes < 0
                  ? (tx.fromMonthly || 0) > 0 && (tx.fromPurchased || 0) > 0
                    ? `${(tx.fromMonthly || 0).toFixed(2).replace('.', ',')} cr maand + ${(tx.fromPurchased || 0).toFixed(2).replace('.', ',')} cr aangekocht`
                    : (tx.fromMonthly || 0) > 0
                    ? 'Uit maandpakket'
                    : 'Uit aangekochte credits'
                  : tx.type === 'topup'
                  ? 'Aangekocht (blijft geldig)'
                  : 'Maandpakket vernieuwd';

              return (
                <div key={tx.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{tx.note}</span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-hover text-ink-muted">
                        {splitLabel}
                      </span>
                      {tx.ticketTitle && (
                        <span className="text-xs px-2 py-0.5 rounded-md bg-selected text-ink font-semibold">
                          Ticket: {tx.ticketTitle}
                        </span>
                      )}
                    </div>
                    <span className="block text-xs text-ink-subtle mt-0.5">
                      {new Date(tx.createdAt).toLocaleString('nl-BE')} · {tx.author}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className={`font-semibold ${tx.minutes < 0 ? 'text-danger' : 'text-success'}`}>
                      {tx.minutes > 0 ? '+' : ''}
                      {tx.minutes} min ({tx.creditsDelta > 0 ? '+' : ''}
                      {tx.creditsDelta.toFixed(2).replace('.', ',')} cr)
                    </span>
                    {tx.type !== 'subscription' && (
                      <button
                        type="button"
                        title="Boeking ongedaan maken"
                        onClick={() => handleUndoTransaction(activeAccount.clientId, tx.id)}
                        className="p-1 text-ink-subtle hover:text-danger transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
};
