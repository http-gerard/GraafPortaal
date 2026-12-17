import * as React from 'react';
import { motion } from 'motion/react';
import { 
  LayoutDashboard, 
  FileText, 
  Download, 
  ExternalLink, 
  Clock, 
  CheckCircle2, 
  ChevronRight,
  ArrowUpRight,
  User,
  Ticket as TicketIcon,
  AlertCircle,
  HelpCircle,
  CheckCircle,
  Mail,
  Calendar,
  Coins
} from 'lucide-react';
import { Card, Badge, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { cn, formatDate } from '../lib/utils';
import { TicketModal } from './TicketModal';
import { SocialContentCalendar } from './SocialContentCalendar';
import { TicketCreditAccount, fetchPortalState, formatCredits } from '../lib/portalApi';
import { Ticket } from '../types';

interface ClientPortalProps {
  onViewProject?: (id: string) => void;
  onViewAllProjects?: () => void;
  clientId: string;
}

export const ClientPortal = ({ onViewProject, onViewAllProjects, clientId }: ClientPortalProps) => {
  const { projects, teamMembers, tickets: dbTickets, clients, tasks, isLoading, refreshData } = useDatabase();

  // Nooit terugvallen op een andere klant: dan zou iemand andermans portaal zien
  const currentClient = clients.find(c => c.id === clientId);
  const clientName = currentClient?.name || '';
  
  const [tickets, setTickets] = React.useState<Ticket[]>(dbTickets.filter(t => t.client === clientName));
  React.useEffect(() => {
    setTickets(dbTickets.filter(t => t.client === clientName));
  }, [dbTickets, clientName]);

  const [selectedTicket, setSelectedTicket] = React.useState<Ticket | null>(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = React.useState(false);
  const [portalTab, setPortalTab] = React.useState<'overview' | 'content'>('overview');
  const [hasContentCalendar, setHasContentCalendar] = React.useState(false);
  const [creditAccount, setCreditAccount] = React.useState<TicketCreditAccount | null>(null);

  React.useEffect(() => {
    if (!currentClient?.id) return;
    fetch(`/api/buffer/client/${encodeURIComponent(currentClient.id)}/config`)
      .then((r) => r.json())
      .then((d) => setHasContentCalendar(Array.isArray(d?.channelIds) && d.channelIds.length > 0))
      .catch(() => setHasContentCalendar(false));

    fetchPortalState()
      .then((s) => {
        const acc = s.ticketAccounts?.[currentClient.id] || null;
        setCreditAccount(acc);
      })
      .catch(() => setCreditAccount(null));
  }, [currentClient?.id]);

  if (!currentClient) {
    return (
      <div className="p-6 text-center text-sm text-ink-muted">
        {isLoading ? 'Portaal wordt geladen…' : 'Je klantpagina is niet gevonden. Neem contact op met Studio Graaf.'}
      </div>
    );
  }

  const clientProjects = projects.filter(p => p.client === clientName);
  const clientProjectIds = clientProjects.map(p => p.id);
  const clientProjectNames = clientProjects.map(p => p.name);
  const accountManager = teamMembers[0] || { name: 'Studio Graaf', avatar: '' };
  
  // Filter tasks for this client's projects (match by project name or id); internal tasks stay hidden
  const clientTasks = tasks.filter(
    t => t.type === 'Extern' && (clientProjectNames.includes(t.project) || clientProjectIds.includes(t.project)) && t.status !== 'Afgerond' && t.status !== 'Klaar'
  );

  // Gérard krijgt een mail; mislukt die, dan staat het ticket nog altijd in het portaal
  const notifyTicket = (type: 'ticket_created' | 'ticket_updated', ticketData: any) =>
    fetch('/api/portal/notify-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        clientName,
        title: ticketData.title,
        description: ticketData.description || '',
        ticketType: ticketData.type,
      }),
    }).catch(() => {});

  const handleLogTicket = async (ticketData: any) => {
    if (selectedTicket) {
      const { error } = await supabase
        .from('tickets')
        .update({
          title: ticketData.title,
          description: ticketData.description,
          type: ticketData.type,
          status: ticketData.status || selectedTicket.status,
        })
        .eq('id', selectedTicket.id);
      if (error) throw error;
      setTickets(prev => prev.map(t => t.id === selectedTicket.id ? { ...t, ...ticketData } : t));
      refreshData();
      notifyTicket('ticket_updated', ticketData);
    } else {
      const { data, error } = await supabase
        .from('tickets')
        .insert({
          title: ticketData.title,
          description: ticketData.description,
          type: ticketData.type,
          priority: ticketData.priority,
          status: 'Nieuw',
          client_id: currentClient.id,
        })
        .select()
        .single();

      if (error) throw error;
      if (data) {
        const ticket: Ticket = {
          ...ticketData,
          id: data.id,
          client: clientName,
          status: 'Nieuw',
          updatedAt: new Date().toLocaleDateString('nl-BE'),
        };
        setTickets(prev => [ticket, ...prev]);
        refreshData();
        notifyTicket('ticket_created', ticketData);
      }
    }
  };

  const handleOpenTicket = (ticket?: Ticket) => {
    setSelectedTicket(ticket || null);
    setIsTicketModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <Badge variant="healthy" className="mb-2">Klantenportaal · Studio Graaf</Badge>
          <h1 className="text-2xl font-semibold text-ink">
            Welkom terug, <span className="text-ink">{clientName.split(' ')[0]}</span>.
          </h1>
          <p className="text-ink-muted max-w-xl text-sm">
            Uw partnerportaal voor <span className="text-ink font-semibold">{clientName}</span>. Bekijk actieve projecten en beheer uw support tickets.
          </p>
        </div>
        <div className="flex items-center gap-3 bg-white p-3.5 rounded-card border border-line min-w-[220px]">
          <div className="w-10 h-10 rounded-full bg-selected flex items-center justify-center overflow-hidden shrink-0">
            {accountManager.avatar ? (
              <img src={accountManager.avatar} alt={accountManager.name} className="w-full h-full object-cover" />
            ) : (
              <User size={20} className="text-ink" />
            )}
          </div>
          <div className="flex-1">
            <p className="text-xs font-semibold text-ink-subtle">Uw Aanspreekpunt</p>
            <p className="text-sm font-semibold text-ink">Studio Graaf</p>
            <a
              href="mailto:gerard@studio-graaf.be"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink hover:underline mt-0.5"
            >
              <Mail size={12} />
              <span>gerard@studio-graaf.be</span>
            </a>
          </div>
        </div>
      </header>

      {hasContentCalendar && (
        <div className="flex items-center gap-2 bg-hover p-1.5 rounded-card w-fit">
          <button
            type="button"
            onClick={() => setPortalTab('overview')}
            className={cn(
              'px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer',
              portalTab === 'overview' ? 'bg-selected text-ink' : 'text-ink-muted hover:text-ink'
            )}
          >
            <LayoutDashboard size={14} className={portalTab === 'overview' ? 'text-ink' : ''} />
            <span>Overzicht</span>
          </button>
          <button
            type="button"
            onClick={() => setPortalTab('content')}
            className={cn(
              'px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer',
              portalTab === 'content' ? 'bg-selected text-ink' : 'text-ink-muted hover:text-ink'
            )}
          >
            <Calendar size={14} className={portalTab === 'content' ? 'text-ink' : ''} />
            <span>Contentkalender</span>
          </button>
        </div>
      )}

      {portalTab === 'content' && hasContentCalendar ? (
        <SocialContentCalendar
          clientId={currentClient.id}
          clientName={currentClient.name}
          mode="client"
          currentUserName={currentClient.contactPerson?.name || currentClient.name}
        />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Projects & Tasks */}
        <div className="lg:col-span-2 space-y-6">
          {/* Projects Section */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                <LayoutDashboard size={20} className="text-ink" />
                Actieve Projecten
              </h2>
              <button 
                onClick={onViewAllProjects}
                className="text-xs font-medium text-ink hover:underline"
              >
                Alles Bekijken
              </button>
            </div>
            
            <div className="grid grid-cols-1 gap-4">
              {clientProjects.map((project) => (
                <Card 
                  key={project.id} 
                  className="p-6 transition-shadow group cursor-pointer"
                  onClick={() => onViewProject?.(project.id)}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-ink">{project.name}</h3>
                        {project.category && <Badge variant="default">{project.category}</Badge>}
                      </div>
                      <p className="text-ink-muted text-xs max-w-md">{project.description}</p>
                    </div>
                    <div className="flex items-center gap-6">
                      <div className="text-right">
                        <p className="text-xs font-semibold text-ink-subtle mb-1">Voortgang</p>
                        <div className="flex items-center gap-3">
                          <div className="w-24 h-1.5 bg-selected rounded-full overflow-hidden">
                            <div 
                              className="bg-accent h-full rounded-full" 
                              style={{ width: `${project.progress}%` }}
                            ></div>
                          </div>
                          <span className="text-xs font-semibold text-ink">{project.progress}%</span>
                        </div>
                      </div>
                      <button className="w-10 h-10 rounded-full bg-hover flex items-center justify-center text-ink-subtle group-hover:bg-ink group-hover:text-white transition-colors">
                        <ChevronRight size={20} />
                      </button>
                    </div>
                  </div>
                </Card>
              ))}
              {clientProjects.length === 0 && (
                <div className="bg-white border-2 border-dashed border-line rounded-card p-6 text-center">
                  <HelpCircle className="mx-auto text-ink-subtle mb-4" size={48} />
                  <p className="text-ink-subtle font-medium">Geen actieve projecten gevonden voor uw account.</p>
                </div>
              )}
            </div>
          </div>

          {/* Tasks Section */}
          <div className="space-y-6">
            <h2 className="text-base font-semibold text-ink flex items-center gap-2">
              <CheckCircle size={20} className="text-ink" />
              Uw Openstaande Taken
            </h2>
            
            <Card className="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse table-fixed">
                  <thead>
                    <tr className="bg-canvas border-b border-line">
                      <th className="w-1 px-0"></th>
                      <th className="px-6 py-4 text-xs font-semibold text-ink">Taak</th>
                      <th className="px-6 py-4 text-xs font-semibold text-ink">Deadline</th>
                      <th className="px-6 py-4 text-xs font-semibold text-ink">Assignee</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line bg-white">
                    {clientTasks.map((task) => {
                      const statusColor = 
                        task.status === 'Te Doen' ? 'bg-danger' : 
                        task.status === 'In Uitvoering' ? 'bg-warning' : 
                        'bg-ink';

                      return (
                        <tr key={task.id} className="group hover:bg-hover transition-colors cursor-pointer">
                          <td className={cn("w-1 p-0 transition-colors", statusColor)}></td>
                          <td className="px-6 py-4 overflow-hidden">
                            <div className="flex items-center gap-3 truncate">
                              <CheckCircle size={16} className="flex-shrink-0 text-ink-subtle group-hover:text-ink transition-colors" />
                              <div className="flex flex-col truncate">
                                <span className="text-xs font-semibold text-ink truncate">{task.name}</span>
                                {task.priority === 'Hoog' && (
                                  <span className="text-xs font-semibold text-danger">Dringend</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                              <Clock size={12} className="text-ink-subtle" />
                              {task.dueDate ? formatDate(task.dueDate) : 'Geen deadline'}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">

                              <span className="text-xs font-semibold text-ink-muted truncate">{(task.assignee?.name || 'Onbekend').split(' ')[0]}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {clientTasks.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-6 py-12 text-center text-ink-subtle text-xs">
                          Geen openstaande taken gevonden.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </div>

        {/* Sidebar / Support */}
        <div className="space-y-6">
          {/* Credit-saldo overzicht (indien gekoppeld) */}
          {creditAccount && (creditAccount.hasSubscription || creditAccount.purchasedCredits > 0 || creditAccount.currentBalance > 0) && (
            <Card className="p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-subtle flex items-center gap-1.5">
                  <Coins size={12} className="text-ink" />
                  Uw Aanpassings-saldo
                </span>
                <span className="text-base font-semibold text-ink">
                  {formatCredits(creditAccount.currentBalance)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                {creditAccount.hasSubscription && (
                  <div className="p-2.5 rounded-card bg-canvas border border-line">
                    <div className="text-xs font-semibold text-ink-subtle">Maandpakket</div>
                    <div className="text-xs font-semibold text-ink mt-0.5">
                      {formatCredits(creditAccount.monthlyRemaining ?? 0)} / {formatCredits(creditAccount.monthlyCredits ?? 0)}
                    </div>
                  </div>
                )}
                <div className="p-2.5 rounded-card bg-canvas border border-line">
                  <div className="text-xs font-semibold text-ink-subtle">Aangekocht</div>
                  <div className="text-xs font-semibold text-ink mt-0.5">
                    {formatCredits(creditAccount.purchasedCredits ?? 0)}
                  </div>
                </div>
              </div>
            </Card>
          )}

          <Card className="p-6">
            <h3 className="text-base font-semibold text-ink mb-2">Ondersteuning nodig?</h3>
            <p className="text-ink-muted text-xs leading-relaxed mb-6">
              Heeft u een vraag of een technisch probleem? Log een ticket en ons team gaat er direct mee aan de slag voor <span className="text-ink font-semibold">{clientName}</span>.
            </p>
            <div className="space-y-3">
              <button 
                onClick={() => setIsTicketModalOpen(true)}
                className="w-full flex items-center justify-between p-3 rounded-control bg-hover hover:bg-line transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <TicketIcon size={18} className="text-ink" />
                  <span className="text-xs font-semibold text-ink">Support Ticket Loggen</span>
                </div>
                <ArrowUpRight size={16} className="text-ink-subtle group-hover:text-ink transition-transform" />
              </button>
            </div>
          </Card>

          {/* Ticket Status Section */}
          <Card className="p-6">
            <h3 className="text-base font-semibold text-ink mb-6 flex items-center gap-2">
              <Clock size={18} className="text-ink" />
              Ticket Status
            </h3>
            <div className="space-y-4">
              {tickets.map((ticket) => (
                <div 
                  key={ticket.id} 
                  onClick={() => handleOpenTicket(ticket)}
                  className="p-4 rounded-card bg-canvas border border-line space-y-2 cursor-pointer hover:bg-selected hover:border-line-strong transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <Badge variant="default" className="text-xs">{ticket.type}</Badge>
                    <Badge 
                      variant={ticket.status === 'Opgelost' ? 'healthy' : ticket.status === 'Nieuw' ? 'on-hold' : 'default'}
                      className="text-xs py-0 h-4"
                    >
                      {ticket.status}
                    </Badge>
                  </div>
                  <p className="text-xs font-semibold text-ink line-clamp-1">{ticket.title}</p>
                  <p className="text-xs text-ink-subtle font-medium">Laatste update: {ticket.updatedAt}</p>
                </div>
              ))}
              {tickets.length === 0 && (
                <div className="text-center py-6">
                  <p className="text-xs text-ink-subtle">Geen actieve tickets</p>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
      )}
      
      <TicketModal 
        isOpen={isTicketModalOpen} 
        onClose={() => {
          setIsTicketModalOpen(false);
          setSelectedTicket(null);
        }} 
        onSubmit={handleLogTicket} 
        ticket={selectedTicket}
        viewMode="client"
      />
    </div>
  );
};

