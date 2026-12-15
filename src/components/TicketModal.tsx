import { motion, AnimatePresence } from 'motion/react';
import * as React from 'react';
import { X, Clock, Coins, Minus, Trash2, Building2, CheckCircle2 } from 'lucide-react';
import { Button } from './UI';
import { cn } from '../lib/utils';
import { TicketType, TicketStatus, Ticket } from '../types';
import { useDatabase } from '../contexts/DatabaseContext';
import { TicketCreditAccount, formatCredits } from '../lib/portalApi';

const QUICK_MINUTES = [
  { label: '10 min', minutes: 10 },
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '45 min', minutes: 45 },
  { label: '1 uur', minutes: 60 },
];

interface TicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Gooit een fout als opslaan mislukt; het venster blijft dan open. */
  onSubmit: (ticket: any) => void | Promise<void>;
  onDelete?: (ticketId: string) => void;
  ticket?: Ticket | null;
  defaultClientId?: string;
  ticketAccounts?: Record<string, TicketCreditAccount>;
  onAccountsChange?: (accounts: Record<string, TicketCreditAccount>) => void;
  /** Een klant ziet geen klantkeuze en geen tijdregistratie. */
  viewMode?: 'agency' | 'client';
}

export const TicketModal = ({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  ticket,
  defaultClientId,
  ticketAccounts = {},
  onAccountsChange,
  viewMode = 'agency',
}: TicketModalProps) => {
  const { clients } = useDatabase();

  const resolveClientId = React.useCallback(
    (t?: Ticket | null) => {
      if (t?.client) {
        const match = clients.find(
          (c) => c.name.trim().toLowerCase() === t.client.trim().toLowerCase() || c.id === t.client
        );
        if (match) return match.id;
      }
      if (defaultClientId) return defaultClientId;
      return clients[0]?.id || '';
    },
    [clients, defaultClientId]
  );

  const [clientId, setClientId] = React.useState<string>(() => resolveClientId(ticket));
  const [title, setTitle] = React.useState(ticket?.title || '');
  const [description, setDescription] = React.useState(ticket?.description || '');
  const [type, setType] = React.useState<TicketType>(ticket?.type || 'Probleem');
  const [status, setStatus] = React.useState<TicketStatus>(ticket?.status || 'Nieuw');

  // Direct time/credit logging inside ticket (string so input can be fully cleared while typing)
  const [logMinutesStr, setLogMinutesStr] = React.useState<string>('15');
  const logMinutes = Math.max(0, parseInt(logMinutesStr, 10) || 0);
  const [logNote, setLogNote] = React.useState('');
  const [loggingTime, setLoggingTime] = React.useState(false);
  const [logToast, setLogToast] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    setClientId(resolveClientId(ticket));
    if (ticket) {
      setTitle(ticket.title || '');
      setDescription(ticket.description || '');
      setType(ticket.type || 'Probleem');
      setStatus((ticket.status as string) === 'Gesloten' ? 'Opgelost' : ticket.status || 'Nieuw');
    } else {
      setTitle('');
      setDescription('');
      setType('Probleem');
      setStatus('Nieuw');
    }
    setLogMinutesStr('15');
    setLogNote('');
    setLogToast(null);
    setSaveError(false);
  }, [ticket, isOpen, resolveClientId]);

  const selectedClient = clients.find((c) => c.id === clientId) || null;
  const clientAccount = clientId ? ticketAccounts[clientId] : undefined;

  // All credit transactions already logged on this ticket
  const ticketTransactions = React.useMemo(() => {
    if (!ticket?.id) return [];
    const list: { clientId: string; tx: TicketCreditAccount['transactions'][number] }[] = [];
    Object.entries(ticketAccounts).forEach(([cid, acc]) => {
      (acc.transactions || []).forEach((tx) => {
        if (tx.ticketId === ticket.id) {
          list.push({ clientId: cid, tx });
        }
      });
    });
    return list;
  }, [ticket?.id, ticketAccounts]);

  const totalLoggedMinutes = ticketTransactions.reduce(
    (sum, item) => sum + (item.tx.minutes < 0 ? Math.abs(item.tx.minutes) : 0),
    0
  );

  const handleLogTimeOnTicket = async () => {
    if (!ticket?.id || !clientId || logMinutes <= 0) return;
    setLoggingTime(true);
    try {
      const res = await fetch('/api/portal/tickets/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId,
          clientName: selectedClient?.name || ticket.client || 'Klant',
          type: 'usage',
          minutes: -Math.abs(logMinutes),
          ticketId: ticket.id,
          ticketTitle: title || ticket.title,
          note: logNote.trim() || `Ticket afgehandeld (${logMinutes} min)`,
          author: 'Studio Graaf',
          month: new Date().toISOString().slice(0, 7),
        }),
      });
      const data = await res.json();
      if (data.success && data.ticketAccounts) {
        onAccountsChange?.(data.ticketAccounts);
        setLogNote('');
        setLogToast(`${logMinutes} min afgeboekt van saldo van ${selectedClient?.name || 'klant'}`);
        setTimeout(() => setLogToast(null), 3000);
      }
    } finally {
      setLoggingTime(false);
    }
  };

  const handleUndoTicketTx = async (cid: string, txId: string) => {
    const res = await fetch(`/api/portal/tickets/transaction/${cid}/${txId}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success && data.ticketAccounts) {
      onAccountsChange?.(data.ticketAccounts);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveError(false);
    try {
      await onSubmit({
        ...ticket,
        clientId,
        client: selectedClient?.name || ticket?.client || '',
        title,
        description,
        type,
        priority: ticket?.priority || 'Gemiddeld',
        status,
        updatedAt: new Date().toLocaleDateString('nl-BE'),
        createdAt: ticket?.createdAt || new Date().toLocaleDateString('nl-BE'),
      });
      onClose();
    } catch (err) {
      console.error('Ticket opslaan mislukt:', err);
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-ink/50"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="relative w-full max-w-2xl bg-white shadow-overlay h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-line flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {!ticket ? 'Nieuw Support Ticket' : viewMode === 'client' ? 'Ticket Bekijken' : 'Ticket Beheren & Tijd Afboeken'}
                </h2>
                <p className="text-ink-muted text-xs mt-0.5">
                  {viewMode === 'client'
                    ? 'Beschrijf je vraag of probleem. Studio Graaf krijgt meteen bericht.'
                    : 'Koppel aan een klant uit Client Hub en boek gewerkte minuten direct af van het credit-saldo.'}
                </p>
              </div>
              <button
                onClick={onClose}
                className="w-10 h-10 rounded-full bg-canvas flex items-center justify-center text-ink-subtle hover:text-ink transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto min-h-0 flex flex-col">
              <div className="p-6 space-y-6">
                {/* Klant kiezen uit Client Hub */}
                {viewMode === 'agency' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-ink-subtle flex items-center gap-1.5">
                      <Building2 size={12} className="text-ink" /> Klant (Client Hub)
                    </label>
                    {clientAccount && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {clientAccount.hasSubscription && (
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-hover text-ink-muted">
                            Maand: {(clientAccount.monthlyRemaining ?? 0).toFixed(2).replace('.', ',')} / {clientAccount.monthlyCredits}u
                          </span>
                        )}
                        <span
                          className={cn(
                            'text-xs font-semibold px-2.5 py-0.5 rounded-md',
                            clientAccount.currentBalance < 0
                              ? 'bg-danger-soft text-danger'
                              : 'bg-ink text-white'
                          )}
                        >
                          Totaal: {formatCredits(clientAccount.currentBalance)}
                        </span>
                      </div>
                    )}
                  </div>
                  <select
                    required
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  >
                    <option value="">-- Kies bestaande klant uit Client Hub --</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                )}

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-ink-subtle">Onderwerp</label>
                  <input
                    required
                    className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    placeholder="Bijv. Tekst op startpagina aanpassen of login werkt niet"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-ink-subtle">Type aanvraag</label>
                  <select
                    className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    value={type}
                    onChange={(e) => setType(e.target.value as TicketType)}
                  >
                    <option value="Probleem">Probleem</option>
                    <option value="Wijziging">Wijziging</option>
                    <option value="Vraag">Vraag</option>
                  </select>
                </div>

                {ticket && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-ink-subtle">Status</label>
                    <div className="flex bg-canvas p-1 rounded-control gap-1">
                      {(['Nieuw', 'Bezig', 'Opgelost'] as TicketStatus[]).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setStatus(s)}
                          className={cn(
                            'flex-1 py-2 text-xs font-medium rounded-control transition-colors cursor-pointer',
                            status === s ? 'bg-selected text-ink' : 'text-ink-subtle hover:text-ink-muted'
                          )}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-ink-subtle">Beschrijving</label>
                  <textarea
                    required
                    rows={3}
                    className="w-full rounded-control px-4 py-3 text-sm resize-none border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    placeholder="Beschrijf de vraag of aanpassing..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                {/* Direct Credits / Tijd afboeken op dit ticket */}
                {ticket && viewMode === 'agency' && (
                  <div className="rounded-card bg-canvas border border-line p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-control bg-ink text-accent flex items-center justify-center">
                          <Coins size={15} />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-ink">
                            Tijd afboeken op dit ticket (eerst maandpakket, daarna aangekochte credits)
                          </div>
                          <div className="text-xs text-ink-muted">
                            {totalLoggedMinutes > 0
                              ? `Al ${totalLoggedMinutes} min (${(totalLoggedMinutes / 60).toFixed(2).replace('.', ',')} cr) afgeboekt op dit ticket`
                              : 'Nog geen tijd afgeboekt op dit ticket'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {logToast && (
                      <div className="p-2.5 rounded-card bg-success-soft border border-success/25 text-success text-xs font-semibold flex items-center gap-1.5">
                        <CheckCircle2 size={14} /> {logToast}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_MINUTES.map((st) => (
                        <button
                          key={st.minutes}
                          type="button"
                          onClick={() => setLogMinutesStr(String(st.minutes))}
                          className={`px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
                            logMinutes === st.minutes
                              ? 'bg-selected text-ink'
                              : 'bg-white border border-line text-ink-muted hover:border-ink'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                      <div className="flex items-center gap-1 ml-auto">
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={logMinutesStr}
                          onChange={(e) => setLogMinutesStr(e.target.value)}
                          placeholder="min"
                          className="w-16 rounded-control px-2.5 py-1.5 text-sm text-center border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        />
                        <span className="text-xs font-semibold text-ink-subtle">min</span>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={logNote}
                        onChange={(e) => setLogNote(e.target.value)}
                        placeholder="Optionele notitie (bv. knop aangepast + getest)..."
                        className="flex-1 rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={!clientId || loggingTime || logMinutes <= 0}
                        onClick={handleLogTimeOnTicket}
                        className="gap-1.5 bg-ink hover:bg-ink/85 shrink-0"
                      >
                        <Minus size={13} />
                        {loggingTime ? 'Bezig...' : `Afboeken (-${logMinutes}m)`}
                      </Button>
                    </div>

                    {ticketTransactions.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-line">
                        <div className="text-xs font-semibold text-ink-subtle flex items-center gap-1">
                          <Clock size={11} /> Geboekte tijd op dit ticket
                        </div>
                        <div className="divide-y divide-line rounded-card border border-line bg-white overflow-hidden">
                          {ticketTransactions.map(({ clientId: cid, tx }) => (
                            <div
                              key={tx.id}
                              className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="font-semibold text-ink">{tx.note}</div>
                                <div className="text-xs text-ink-subtle">
                                  {new Date(tx.createdAt).toLocaleString('nl-BE')}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-semibold text-danger">
                                  {tx.minutes} min ({tx.creditsDelta.toFixed(2).replace('.', ',')} cr)
                                </span>
                                <button
                                  type="button"
                                  title="Boeking ongedaan maken"
                                  onClick={() => handleUndoTicketTx(cid, tx.id)}
                                  className="p-1 text-ink-subtle hover:text-danger cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="p-6 border-t border-line bg-canvas flex flex-wrap items-center justify-between gap-3 mt-auto sticky bottom-0">
                {saveError && (
                  <p role="alert" className="w-full text-sm text-danger">
                    Het ticket kon niet worden opgeslagen. Probeer het opnieuw.
                  </p>
                )}
                {ticket && onDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Dit ticket definitief verwijderen?')) {
                        onDelete(ticket.id);
                        onClose();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium text-danger hover:bg-danger-soft cursor-pointer"
                  >
                    <Trash2 size={14} /> Verwijderen
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex gap-3">
                  <Button type="button" variant="secondary" onClick={onClose}>
                    Annuleren
                  </Button>
                  <Button type="submit" disabled={saving}>{saving ? 'Opslaan...' : ticket ? 'Ticket Opslaan' : 'Ticket Aanmaken'}</Button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
