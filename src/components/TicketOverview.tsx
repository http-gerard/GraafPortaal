import * as React from 'react';
import { Plus,
  Ticket as TicketIcon,
  Search,
  Clock,
  CheckCircle2,
  ChevronRight,
  AlertCircle,
  PlusCircle,
  Coins,
  Building2,
  X,
} from 'lucide-react';
import { Card, Badge, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { cn, formatDate } from '../lib/utils';
import { Ticket, TicketStatus } from '../types';
import { AnimatePresence } from 'motion/react';
import { TicketModal } from './TicketModal';
import { TicketCreditPanel } from './TicketCreditPanel';
import { TicketCreditAccount, fetchPortalState } from '../lib/portalApi';

interface TicketOverviewProps {
  openTicketId?: string | null;
  onTicketOpened?: () => void;
}

export const TicketOverview = ({ openTicketId, onTicketOpened }: TicketOverviewProps) => {
  const { tickets: dbTickets, clients, refreshData } = useDatabase();

  const [tickets, setTickets] = React.useState<Ticket[]>(dbTickets);
  React.useEffect(() => setTickets(dbTickets), [dbTickets]);

  const [ticketAccounts, setTicketAccounts] = React.useState<Record<string, TicketCreditAccount>>({});
  const [filterStatus, setFilterStatus] = React.useState<string>('Alle');
  const [filterClient, setFilterClient] = React.useState<string>('Alle');
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [isCreditsOpen, setIsCreditsOpen] = React.useState(false);
  const [selectedTicket, setSelectedTicket] = React.useState<Ticket | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');

  React.useEffect(() => {
    fetchPortalState()
      .then((s) => setTicketAccounts(s.ticketAccounts || {}))
      .catch(console.error);
  }, []);

  // Pre-compute logged minutes per ticketId across all client credit accounts
  const minutesByTicketId = React.useMemo(() => {
    const map = new Map<string, number>();
    (Object.values(ticketAccounts) as TicketCreditAccount[]).forEach((acc) => {
      (acc.transactions || []).forEach((tx) => {
        if (tx.ticketId && tx.minutes < 0) {
          map.set(tx.ticketId, (map.get(tx.ticketId) || 0) + Math.abs(tx.minutes));
        }
      });
    });
    return map;
  }, [ticketAccounts]);

  const handleAddTicket = async (ticketData: any) => {
    const matchedClient =
      clients.find((c) => c.id === ticketData.clientId) ||
      clients.find((c) => c.name === ticketData.client);

    if (selectedTicket) {
      const { error } = await supabase
        .from('tickets')
        .update({
          title: ticketData.title,
          description: ticketData.description,
          type: ticketData.type,
          priority: ticketData.priority,
          status: ticketData.status,
          client_id: matchedClient?.id || null,
        })
        .eq('id', selectedTicket.id);

      if (error) throw error;
      setTickets(
        tickets.map((t) =>
          t.id === selectedTicket.id
            ? { ...t, ...ticketData, client: matchedClient?.name || t.client }
            : t
        )
      );
      refreshData();
    } else {
      const { data, error } = await supabase
        .from('tickets')
        .insert({
          title: ticketData.title,
          description: ticketData.description,
          type: ticketData.type,
          priority: ticketData.priority,
          status: ticketData.status,
          client_id: matchedClient?.id || null,
        })
        .select()
        .single();

      if (error) throw error;
      if (data) {
        setTickets([
          {
            ...ticketData,
            id: data.id,
            client: matchedClient?.name || 'Onbekende klant',
            createdAt: data.created_at,
          },
          ...tickets,
        ]);
        refreshData();
      }
    }
  };

  const handleDeleteTicket = async (ticketId: string) => {
    try {
      const { error } = await supabase.from('tickets').delete().eq('id', ticketId);
      if (!error) {
        setTickets((prev) => prev.filter((t) => t.id !== ticketId));
        refreshData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenModal = (ticket?: Ticket) => {
    setSelectedTicket(ticket || null);
    setIsModalOpen(true);
  };

  React.useEffect(() => {
    const ticket = openTicketId && dbTickets.find((t) => t.id === openTicketId);
    if (!ticket) return;
    handleOpenModal(ticket);
    onTicketOpened?.();
  }, [openTicketId, dbTickets]);

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedTicket(null);
  };

  const filteredTickets = tickets.filter((t) => {
    const matchesStatus = filterStatus === 'Alle' || t.status === filterStatus;
    const matchesClient =
      filterClient === 'Alle' || (t.client || '').trim().toLowerCase() === filterClient.trim().toLowerCase();
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      t.title.toLowerCase().includes(q) ||
      (t.client || '').toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q);
    return matchesStatus && matchesClient && matchesSearch;
  });

  const stats = {
    total: tickets.length,
    new: tickets.filter((t) => t.status === 'Nieuw').length,
    inProgress: tickets.filter((t) => t.status === 'Bezig').length,
    resolved: tickets.filter((t) => t.status === 'Opgelost').length,
  };

  const getStatusColor = (status: TicketStatus) => {
    switch (status) {
      case 'Nieuw':
        return 'on-hold';
      case 'Bezig':
        return 'default';
      case 'Opgelost':
        return 'healthy';
      default:
        return 'default';
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-ink leading-none mb-2">
            Tickets
          </h1>
          <p className="text-ink-muted max-w-2xl text-sm leading-relaxed">
            Beheer klantvragen, koppel ze aan een klant en boek gewerkte minuten rechtstreeks af van het credit-saldo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            onClick={() => setIsCreditsOpen(true)}
            className="gap-2"
          >
            <Coins size={17} className="text-ink" />
            Credits & Aanpassingen
          </Button>
          <Button onClick={() => handleOpenModal()} className="gap-2.5 shadow-overlay">
            <Plus size={16} />
            Nieuw ticket
          </Button>
        </div>
      </header>

      {/* Status tabs */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1 bg-panel border border-line p-1 rounded-card w-fit">
          {['Alle', 'Nieuw', 'Bezig', 'Opgelost'].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={cn(
                'px-3.5 min-h-11 py-1.5 sm:min-h-9 text-xs font-medium rounded-control transition-colors cursor-pointer',
                filterStatus === status
                  ? 'bg-selected text-ink'
                  : 'text-ink-subtle hover:text-ink-muted'
              )}
            >
              {status}
            </button>
          ))}
        </div>
        {filterClient !== 'Alle' && (
          <button
            type="button"
            onClick={() => setFilterClient('Alle')}
            className="text-sm font-medium text-ink bg-selected px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control hover:bg-line-strong cursor-pointer"
          >
            Gefilterd op: {filterClient} ✕
          </button>
        )}
      </section>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Totaal', value: stats.total, icon: TicketIcon, color: 'text-ink' },
          { label: 'Nieuw', value: stats.new, icon: AlertCircle, color: 'text-warning' },
          { label: 'In Behandeling', value: stats.inProgress, icon: Clock, color: 'text-info' },
          { label: 'Opgelost', value: stats.resolved, icon: CheckCircle2, color: 'text-success' },
        ].map((stat, i) => (
          <Card key={i} className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-ink-subtle mb-1">{stat.label}</p>
              <p className="text-2xl font-semibold text-ink">{stat.value}</p>
            </div>
            <div className={cn('w-11 h-11 rounded-card flex items-center justify-center bg-hover', stat.color)}>
              <stat.icon size={22} />
            </div>
          </Card>
        ))}
      </div>

      {/* Tickets List */}
      <Card className="overflow-hidden p-0">
        <div className="bg-canvas p-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" size={16} />
            <input
              placeholder="Zoeken op onderwerp of klant..."
              className="w-full rounded-control pl-9 pr-4 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Building2 size={14} className="text-ink-subtle" />
            <select
              value={filterClient}
              onChange={(e) => setFilterClient(e.target.value)}
              className="rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm text-ink-muted border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            >
              <option value="Alle">Alle klanten</option>
              {clients.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="divide-y divide-line">
          {filteredTickets.map((ticket) => {
            const loggedMins = minutesByTicketId.get(ticket.id) || 0;
            return (
              <div
                key={ticket.id}
                className="group hover:bg-hover transition-colors p-5 cursor-pointer"
                onClick={() => handleOpenModal(ticket)}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex gap-4">
                    <div
                      className={cn(
                        'w-11 h-11 rounded-card flex items-center justify-center flex-shrink-0',
                        ticket.status === 'Opgelost'
                          ? 'bg-success-soft text-success'
                          : ticket.status === 'Bezig'
                          ? 'bg-info-soft text-info'
                          : 'bg-selected text-ink'
                      )}
                    >
                      <TicketIcon size={18} />
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-ink bg-selected px-2 py-0.5 rounded-md">
                          {ticket.client}
                        </span>
                        <span className="text-xs font-semibold text-ink-subtle">{ticket.type}</span>
                        {loggedMins > 0 && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-success bg-success-soft px-2 py-0.5 rounded-md">
                            <Coins size={10} /> {loggedMins} min ({(loggedMins / 60).toFixed(2).replace('.', ',')} cr)
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-ink">{ticket.title}</h3>
                      <p className="text-ink-muted text-xs line-clamp-1">{ticket.description}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <p className="text-xs font-semibold text-ink-subtle mb-1">Status</p>
                      <Badge variant={getStatusColor(ticket.status)}>{ticket.status}</Badge>
                    </div>
                    <div className="text-right whitespace-nowrap">
                      <p className="text-xs font-semibold text-ink-subtle mb-1">Datum</p>
                      <p className="text-xs font-semibold text-ink">{formatDate(ticket.updatedAt || ticket.createdAt)}</p>
                    </div>
                    <button className="w-9 h-9 rounded-control bg-white border border-line flex items-center justify-center text-ink-subtle group-hover:text-ink group-hover:border-line-strong transition-colors">
                      <ChevronRight size={18} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredTickets.length === 0 && (
            <div className="p-16 text-center text-ink-subtle text-sm font-medium">
              Geen tickets gevonden voor deze selectie.
            </div>
          )}
        </div>
      </Card>

      <AnimatePresence>
        {isModalOpen && (
          <TicketModal
            isOpen={isModalOpen}
            onClose={handleCloseModal}
            onSubmit={handleAddTicket}
            onDelete={handleDeleteTicket}
            ticket={selectedTicket}
            ticketAccounts={ticketAccounts}
            onAccountsChange={setTicketAccounts}
          />
        )}
      </AnimatePresence>

      {/* Credits & Aanpassingen per Klant Modal */}
      {isCreditsOpen && (
        <div
          className="fixed inset-0 z-[105] bg-ink/50 flex items-start justify-center p-4 sm:p-8 overflow-y-auto"
          onClick={() => setIsCreditsOpen(false)}
        >
          <div
            className="w-full max-w-6xl bg-canvas rounded-card shadow-overlay border border-line overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-white border-b border-line flex items-center justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-9 h-9 rounded-control bg-selected text-ink flex items-center justify-center">
                  <Coins size={18} />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-ink">Credits & Aanpassingen per Klant</h2>
                  <p className="text-xs text-ink-muted">Beheer maandpakketten, aangekochte credits en gewerkte tijd</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreditsOpen(false)}
                className="p-2 rounded-control text-ink-subtle hover:text-ink-muted hover:bg-selected transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 max-h-[82vh] overflow-y-auto">
              <TicketCreditPanel
                accounts={ticketAccounts}
                onAccountsChange={setTicketAccounts}
                onSelectClientFilter={(name) => {
                  setFilterClient((prev) => (prev === name ? 'Alle' : name));
                  setIsCreditsOpen(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
