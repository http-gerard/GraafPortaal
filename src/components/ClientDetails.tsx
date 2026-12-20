import * as React from 'react';
import { 
  Building2, 
  MapPin, 
  Globe, CheckCircle2, Lock, 
  User, 
  Link as LinkIcon, 
  Calendar,
  LayoutGrid,
  ClipboardCheck,
  Ticket as TicketIcon,
  Search,
  ArrowUpRight,
  Clock,
  FileText,
  Plus,
  X,
  Mail,
  Phone,
  Users,
  CreditCard,
  Repeat,
  Circle,
  Trash2,
  Pencil,
  Coins,
} from 'lucide-react';
import { Card, Badge, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { cn, formatDate } from '../lib/utils';
import { Project, Task, Ticket, Meeting, Client } from '../types';
import { ClientModal } from './ClientModal';
import { TicketModal } from './TicketModal';
import { SocialContentCalendar } from './SocialContentCalendar';
import { MonthlyProject, TicketCreditAccount, fetchPortalState, formatEuro, formatCredits } from '../lib/portalApi';
import { localToday, retainerEnd, retainerTerm } from '../lib/retainers';
import { MONTHLY_PRESETS } from '../lib/monthlyPresets';

interface ClientDetailsProps {
  clientId?: string;
  onNavigateToProject?: (id: string) => void;
  onNavigateToMonthly?: () => void;
}

export const ClientDetails = ({ clientId, onNavigateToProject, onNavigateToMonthly }: ClientDetailsProps) => {
  const { clients, projects, tasks, tickets, meetings, invoices, clientContacts, refreshData } = useDatabase();

  const [activeTab, setActiveTab] = React.useState('projects');
  const [isAddingContact, setIsAddingContact] = React.useState(false);
  const [newContact, setNewContact] = React.useState({ name: '', email: '', role: '', phone: '' });
  const [editingContactId, setEditingContactId] = React.useState<string | null>(null);
  const [isSubmittingContact, setIsSubmittingContact] = React.useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = React.useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = React.useState(false);
  const [inviteEmail, setInviteEmail] = React.useState('');
  const [isInviting, setIsInviting] = React.useState(false);
  const [inviteSuccess, setInviteSuccess] = React.useState(false);
  const [inviteError, setInviteError] = React.useState<string | null>(null);

  const closeContactForm = () => {
    setIsAddingContact(false);
    setEditingContactId(null);
    setNewContact({ name: '', email: '', role: '', phone: '' });
  };

  const handleSaveContact = async () => {
    setIsSubmittingContact(true);
    const contact = {
      name: newContact.name.trim(),
      email: newContact.email.trim(),
      role: newContact.role.trim(),
      phone: newContact.phone.trim(),
    };
    try {
      const { error } = editingContactId
        ? await supabase.from('client_contacts').update(contact).eq('id', editingContactId)
        : await supabase.from('client_contacts').insert([{ ...contact, client_id: displayClient.id }]);
      if (error) throw error;

      let inviteProblem = '';
      if (!editingContactId && contact.email) {
        try {
          const res = await fetch('/api/auth/invite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: contact.email,
              clientName: displayClient.name,
              data: { role: 'client', client_id: displayClient.id, name: contact.name },
            }),
          });
          if (!res.ok) inviteProblem = (await res.json().catch(() => null))?.error || 'De uitnodiging kon niet verstuurd worden.';
        } catch {
          inviteProblem = 'De uitnodiging kon niet verstuurd worden.';
        }
      }

      await refreshData();
      closeContactForm();
      if (inviteProblem) alert(`${contact.name} is toegevoegd, maar niet uitgenodigd voor het portaal.\n\n${inviteProblem}`);
    } catch (err: any) {
      alert('Fout bij opslaan: ' + err.message);
    } finally {
      setIsSubmittingContact(false);
    }
  };

  const handleInviteClient = async () => {
    if (!inviteEmail) return;
    setIsInviting(true);
    setInviteError(null);
    try {
      const res = await fetch('/api/auth/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: inviteEmail,
          clientName: displayClient.name,
          data: { role: 'client', client_id: displayClient.id },
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Er is een fout opgetreden');
      
      setInviteSuccess(true);
      setTimeout(() => {
        setIsInviteModalOpen(false);
        setInviteSuccess(false);
        setInviteEmail('');
      }, 3000);
    } catch (e: any) {
      setInviteError(e.message);
    } finally {
      setIsInviting(false);
    }
  };
  const [localClient, setLocalClient] = React.useState<Client | null>(null);
  const [monthlyProjects, setMonthlyProjects] = React.useState<MonthlyProject[]>([]);
  const [ticketAccounts, setTicketAccounts] = React.useState<Record<string, TicketCreditAccount>>({});
  const [billitOrders, setBillitOrders] = React.useState<any[]>([]);
  const [billitLoading, setBillitLoading] = React.useState(false);
  const [isTicketModalOpen, setIsTicketModalOpen] = React.useState(false);
  const [selectedClientTicket, setSelectedClientTicket] = React.useState<Ticket | null>(null);
  const [quickMinsStr, setQuickMinsStr] = React.useState<string>('15');
  const quickMins = Math.max(0, parseInt(quickMinsStr, 10) || 0);
  const [quickNote, setQuickNote] = React.useState<string>('');
  const [quickSaving, setQuickSaving] = React.useState<boolean>(false);
  const [showAddMonthly, setShowAddMonthly] = React.useState(false);
  const [mpTitle, setMpTitle] = React.useState('Hosting & Onderhoud');
  const [mpAmount, setMpAmount] = React.useState('99');
  const [mpCycle, setMpCycle] = React.useState<'monthly' | 'yearly'>('monthly');
  const [mpMinMonths, setMpMinMonths] = React.useState('12');
  const [mpOwner, setMpOwner] = React.useState('Gérard');
  const [mpDeliverables, setMpDeliverables] = React.useState(MONTHLY_PRESETS[0].tasks.join('\n'));
  const currentMonthKey = React.useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const loadBillitOrders = React.useCallback((force = false) => {
    setBillitLoading(true);
    fetch(`/api/billit/orders${force ? '?refresh=1' : ''}`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.orders)) setBillitOrders(d.orders);
      })
      .catch(() => {})
      .finally(() => setBillitLoading(false));
  }, []);

  React.useEffect(() => {
    fetchPortalState()
      .then((s) => {
        setMonthlyProjects(s.monthlyProjects || []);
        setTicketAccounts(s.ticketAccounts || {});
      })
      .catch(console.error);
    loadBillitOrders(false);
  }, [clientId, loadBillitOrders]);

  const initialClient = clientId ? clients.find(c => c.id === clientId) : undefined;

  React.useEffect(() => {
    if (initialClient && !localClient) {
      setLocalClient(initialClient);
    }
  }, [initialClient, localClient]);

  if (!clientId) return null;
  if (!initialClient) return <div className="p-6 text-center text-ink-muted">Klant niet gevonden.</div>;

  const displayClient = localClient || initialClient;

  const handleSaveClient = (updatedClient: Client) => {
    setLocalClient(updatedClient);
    setIsEditModalOpen(false);
  };

  const clientProjects = projects.filter(p => p.client === displayClient.name);
  const clientTasks = tasks.filter(t => clientProjects.some(cp => cp.name === t.project));
  const clientTickets = tickets.filter(t => t.client === displayClient.name);
  const clientMeetings = meetings.filter(m => m.clientId === displayClient.id);
  const clientMonthly = monthlyProjects.filter(
    (mp) =>
      mp.clientId === displayClient.id ||
      mp.clientName.trim().toLowerCase() === displayClient.name.trim().toLowerCase()
  );
  const clientMRR = clientMonthly
    .filter((m) => m.status === 'Actief')
    .reduce((sum, m) => sum + (Number(m.monthlyAmount) || 0), 0);

  const handleApplyClientPreset = (presetId: string) => {
    const p = MONTHLY_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setMpTitle(p.shortTitle);
    setMpAmount(String(p.price));
    setMpCycle(p.billingCycle);
    setMpMinMonths(String(p.minMonths));
    setMpDeliverables(p.tasks.join('\n'));
  };

  const handleCreateClientMonthly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mpTitle.trim()) return;
    const delivs = mpDeliverables
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((t, idx) => ({ id: `del-${Date.now()}-${idx}`, title: t }));
    const res = await fetch('/api/portal/monthly-projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: displayClient.id,
        clientName: displayClient.name,
        title: mpTitle.trim(),
        monthlyAmount: Number(mpAmount.replace(',', '.')) || 0,
        billingCycle: mpCycle,
        minMonths: Number(mpMinMonths) || 0,
        owner: mpOwner,
        status: 'Actief',
        deliverables: delivs,
      }),
    });
    const data = await res.json();
    if (data.success) {
      setMonthlyProjects(data.monthlyProjects || []);
      setShowAddMonthly(false);
    }
  };

  const handleToggleClientDeliverable = async (mpId: string, deliverableId: string) => {
    const res = await fetch(`/api/portal/monthly-projects/${mpId}/toggle-deliverable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ month: currentMonthKey, deliverableId }),
    });
    const data = await res.json();
    if (data.success) setMonthlyProjects(data.monthlyProjects || []);
  };

  const handleClientMonthlyStatus = async (mpId: string, status: MonthlyProject['status']) => {
    const res = await fetch(`/api/portal/monthly-projects/${mpId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (data.success) setMonthlyProjects(data.monthlyProjects || []);
  };

  const handleDeleteClientMonthly = async (mpId: string) => {
    if (!window.confirm('Dit maandelijks pakket verwijderen?')) return;
    const res = await fetch(`/api/portal/monthly-projects/${mpId}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) setMonthlyProjects(data.monthlyProjects || []);
  };

  const normalizeCompany = (name?: string) =>
    (name || '')
      .toLowerCase()
      .replace(/\b(bv|bvba|nv|vof|commv|cv|vzw|gcv|srl|sa)\b/g, '')
      .replace(/[^a-z0-9]/g, '');

  const targetClientNorm = normalizeCompany(displayClient.name);
  const clientInvoices = !targetClientNorm
    ? []
    : billitOrders
        .filter((o: any) => {
          if (o.orderType !== 'Invoice' && o.orderType !== 'CreditNote') return false;
          const orderNorm = normalizeCompany(o.customerName);
          if (!orderNorm) return false;
          return orderNorm === targetClientNorm || orderNorm.includes(targetClientNorm) || targetClientNorm.includes(orderNorm);
        })
        .sort((a: any, b: any) => String(b.orderDate || '').localeCompare(String(a.orderDate || '')));

  const tabs = [
    { id: 'projects', label: 'Projecten', count: clientProjects.length as number | null, icon: LayoutGrid },
    { id: 'monthly', label: 'Maandelijks', count: clientMonthly.length as number | null, icon: Repeat },
    { id: 'content', label: 'Contentkalender', count: null as number | null, icon: Calendar },
    { id: 'tasks', label: 'Taken', count: clientTasks.length as number | null, icon: ClipboardCheck },
    { id: 'tickets', label: 'Tickets', count: clientTickets.length as number | null, icon: TicketIcon },
    { id: 'meetings', label: 'Meetings', count: clientMeetings.length as number | null, icon: Calendar },
    // { id: 'documents', label: 'Documenten', count: 5, icon: FileText },
    { id: 'invoices', label: 'Facturen', count: clientInvoices.length as number | null, icon: CreditCard },
    { id: 'contacts', label: 'Contactpersonen', count: clientContacts.filter(c => c.client_id === displayClient.id).length as number | null, icon: Users },
  ];

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-start">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <div className="size-16 shrink-0 sm:size-24 rounded-card bg-white border border-line flex items-center justify-center text-2xl font-semibold text-ink">
            {displayClient.logo ? <img src={displayClient.logo} alt={displayClient.name} className="w-full h-full object-cover rounded-card" /> : displayClient.name.charAt(0)}
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-semibold text-ink leading-none">{displayClient.name}</h2>
              <Badge variant={displayClient.status === 'Actief' ? 'healthy' : 'on-hold'}>
                {displayClient.status}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium text-ink-muted">
              <span className="flex items-center gap-1.5"><Building2 size={16}/> {displayClient.industry}</span>
              <span className="flex items-center gap-1.5"><MapPin size={16}/> {displayClient.address}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-start gap-4 sm:items-end">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-2 border-ink text-ink hover:bg-selected" onClick={() => { setIsInviteModalOpen(true); setInviteEmail(clientContacts.find(c => c.client_id === displayClient.id && c.email)?.email || ''); }}>
              <Lock size={16} />
              Activeer Portaal
            </Button>
            <Button variant="secondary" className="gap-2" onClick={() => setIsEditModalOpen(true)}>
              Bewerk Klant
            </Button>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-line pb-px overflow-x-auto">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-3 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer",
              activeTab === tab.id 
                ? "border-ink text-ink" 
                : "border-transparent text-ink-muted hover:text-ink hover:border-line-strong"
            )}
          >
            <tab.icon size={16} />
            {tab.label}
            {tab.count !== null && (
              <span className={cn(
                "px-2 py-0.5 rounded-md text-xs ml-1",
                activeTab === tab.id ? "bg-selected" : "bg-hover"
              )}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="min-h-[400px]">
        
        

        {/* Contacts Tab */}
        {activeTab === 'contacts' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-ink">Contactpersonen</h3>
              <Button onClick={() => { closeContactForm(); setIsAddingContact(true); }} size="sm" className="gap-2">
                <Plus size={16} /> Contact toevoegen
              </Button>
            </div>
            {isAddingContact && (
              <Card className="p-6 bg-canvas border border-line">
                <h4 className="font-semibold text-ink mb-4">{editingContactId ? 'Contact bewerken' : 'Nieuw contact toevoegen'}</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="text-xs font-semibold text-ink-muted mb-1 block">Naam *</label>
                    <input type="text" value={newContact.name} onChange={e => setNewContact({...newContact, name: e.target.value})} className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-ink-muted mb-1 block">E-mail (vereist voor portaal)</label>
                    <input type="email" value={newContact.email} onChange={e => setNewContact({...newContact, email: e.target.value})} className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-ink-muted mb-1 block">Functie</label>
                    <input type="text" value={newContact.role} onChange={e => setNewContact({...newContact, role: e.target.value})} className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-ink-muted mb-1 block">Telefoon</label>
                    <input type="text" value={newContact.phone} onChange={e => setNewContact({...newContact, phone: e.target.value})} className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" />
                  </div>
                </div>
                {editingContactId && (
                  <p className="mb-4 text-xs text-ink-muted">
                    Een nieuw e-mailadres geldt voor mails en offertes. Het verandert niet waarmee iemand inlogt: nodig het nieuwe adres daarvoor uit via "Activeer Portaal".
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={closeContactForm}>Annuleren</Button>
                  <Button 
                    size="sm" 
                    disabled={!newContact.name || isSubmittingContact}
                    onClick={handleSaveContact}
                  >
                    {isSubmittingContact ? 'Bezig...' : editingContactId || !newContact.email.trim() ? 'Opslaan' : 'Opslaan & Uitnodigen'}
                  </Button>
                </div>
              </Card>
            )}
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {clientContacts.filter(c => c.client_id === displayClient.id).length > 0 ? (
                clientContacts.filter(c => c.client_id === displayClient.id).map(contact => (
                  <Card key={contact.id} className="p-6 transition-colors group">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-hover flex items-center justify-center text-ink-subtle font-semibold">
                          {contact.name.substring(0,2)}
                        </div>
                        <div>
                          <h4 className="font-semibold text-ink">{contact.name}</h4>
                          <p className="text-xs font-semibold text-ink">{contact.role || 'Contact'}</p>
                        </div>
                      </div>
                      <div className="flex items-center">
                      <button
                        type="button"
                        aria-label={`${contact.name} bewerken`}
                        title="Bewerken"
                        onClick={() => {
                          setNewContact({ name: contact.name || '', email: contact.email || '', role: contact.role || '', phone: contact.phone || '' });
                          setEditingContactId(contact.id);
                          setIsAddingContact(true);
                        }}
                        className="cursor-pointer p-2 text-ink-subtle transition-colors hover:text-ink"
                      >
                        <Pencil size={15} />
                      </button>
                      <button 
                        type="button"
                        aria-label={`${contact.name} verwijderen`}
                        title="Verwijderen"
                        onClick={() => {
                          if(window.confirm(`${contact.name} verwijderen als contactpersoon?`)) {
                            import('../lib/supabase').then(({ supabase }) => {
                              supabase.from('client_contacts').delete().eq('id', contact.id).then(() => refreshData());
                            });
                          }
                        }}
                        className="cursor-pointer p-2 text-ink-subtle transition-colors hover:text-danger"
                      >
                        <X size={16} />
                      </button>
                      </div>
                    </div>
                    <div className="space-y-2 mt-4 text-xs text-ink-muted font-medium">
                      {contact.email && <div className="flex items-center gap-2"><Mail size={14} className="text-ink-subtle"/> {contact.email}</div>}
                      {contact.phone && <div className="flex items-center gap-2"><Phone size={14} className="text-ink-subtle"/> {contact.phone}</div>}
                    </div>
                  </Card>
                ))
              ) : (
                <p className="text-ink-subtle text-sm col-span-full">Geen contactpersonen gevonden.</p>
              )}
            </div>
          </div>
        )}

        {/* Projects Tab */}
        {activeTab === 'projects' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {clientProjects.length > 0 ? clientProjects.map(project => (
              <Card
                key={project.id}
                onClick={() => onNavigateToProject?.(project.id)}
                className="p-6 transition-colors cursor-pointer group"
              >
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-semibold text-ink transition-colors">{project.name}</h3>
                    <p className="text-xs font-medium text-ink-muted mt-1">{project.category}</p>
                  </div>
                  <Badge variant={project.status === 'Klaar' ? 'healthy' : 'default'}>{project.status}</Badge>
                </div>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-xs font-semibold text-ink-muted mb-2">
                      <span>Voortgang</span>
                      <span>{project.progress}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-hover rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-accent" style={{width: `${project.progress}%`}} />
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs font-medium text-ink-muted pt-4 border-t border-line">
                    <span className="flex items-center gap-1.5"><Calendar size={14}/> {project.deadline ? formatDate(project.deadline) : 'Geen deadline'}</span>
                    <ArrowUpRight size={16} className="text-ink-subtle transition-colors" />
                  </div>
                </div>
              </Card>
            )) : (
              <p className="text-ink-subtle text-sm col-span-full">Geen projecten gevonden.</p>
            )}
          </div>
        )}

        {/* Maandelijks / Abonnementen Tab */}
        {activeTab === 'monthly' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-card border border-line">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-card bg-ink text-accent flex items-center justify-center">
                  <Repeat size={20} />
                </div>
                <div>
                  <div className="text-xs font-semibold text-ink-subtle">
                    Maandelijkse Retainers · {displayClient.name}
                  </div>
                  <div className="text-2xl font-semibold text-ink">
                    {formatEuro(clientMRR)} <span className="text-xs font-semibold text-ink-subtle">/ maand (excl. btw)</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onNavigateToMonthly && (
                  <Button variant="secondary" size="sm" onClick={onNavigateToMonthly} className="gap-1.5">
                    Alle maandprojecten <ArrowUpRight size={14} />
                  </Button>
                )}
                <Button size="sm" onClick={() => setShowAddMonthly((v) => !v)} className="gap-1.5">
                  <Plus size={15} /> Maandelijks pakket toevoegen
                </Button>
              </div>
            </div>

            {showAddMonthly && (
              <Card className="p-6 border-2 border-line-strong space-y-4">
                <h4 className="font-semibold text-sm text-ink">
                  Nieuw maandelijks pakket voor {displayClient.name}
                </h4>

                <form onSubmit={handleCreateClientMonthly} className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-ink-subtle">Preset / Pakket kiezen</label>
                    <select
                      defaultValue="hosting"
                      onChange={(e) => handleApplyClientPreset(e.target.value)}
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
                      <label className="text-xs font-semibold text-ink-subtle">Dienst / Pakketnaam</label>
                      <input
                        required
                        type="text"
                        value={mpTitle}
                        onChange={(e) => setMpTitle(e.target.value)}
                        className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs font-semibold text-ink-subtle">€ / mnd</label>
                        <input
                          required
                          type="number"
                          min="0"
                          value={mpAmount}
                          onChange={(e) => setMpAmount(e.target.value)}
                          className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-ink-subtle">Facturatie</label>
                        <select
                          value={mpCycle}
                          onChange={(e) => setMpCycle(e.target.value as 'monthly' | 'yearly')}
                          className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        >
                          <option value="monthly">Maandelijks</option>
                          <option value="yearly">Jaarlijks</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-ink-subtle">Verantwoordelijke</label>
                      <select
                        value={mpOwner}
                        onChange={(e) => setMpOwner(e.target.value)}
                        className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      >
                        <option value="Gérard">Gérard</option>
                        <option value="Warre">Warre</option>
                        <option value="Gérard & Warre">Gérard & Warre</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-ink-subtle">Min. looptijd</label>
                      <select
                        value={mpMinMonths}
                        onChange={(e) => setMpMinMonths(e.target.value)}
                        className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      >
                        <option value="3">3 maanden</option>
                        <option value="6">6 maanden</option>
                        <option value="12">12 maanden</option>
                        <option value="0">Geen minimum</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-ink-subtle">Maandelijkse taken (1 per regel)</label>
                    <textarea
                      rows={3}
                      value={mpDeliverables}
                      onChange={(e) => setMpDeliverables(e.target.value)}
                      className="mt-1 w-full rounded-control p-3 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={() => setShowAddMonthly(false)}>
                      Annuleren
                    </Button>
                    <Button type="submit" size="sm">Opslaan</Button>
                  </div>
                </form>
              </Card>
            )}

            {clientMonthly.length === 0 ? (
              <Card className="p-6 text-center border-dashed border-2 bg-canvas space-y-3">
                <Repeat className="w-8 h-8 text-ink-subtle mx-auto" />
                <p className="text-sm font-semibold text-ink-muted">
                  Nog geen maandelijks traject gekoppeld aan {displayClient.name}.
                </p>
                <p className="text-xs text-ink-muted">
                  Koppel Hosting, SEO, Social of Advertentiebeheer zodat deze klant automatisch in het maandoverzicht meedraait.
                </p>
                <Button size="sm" onClick={() => setShowAddMonthly(true)} className="gap-1.5">
                  <Plus size={15} /> Eerste pakket koppelen
                </Button>
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {clientMonthly.map((mp) => {
                  const doneIds = mp.completedByMonth?.[currentMonthKey] || [];
                  return (
                    <Card key={mp.id} className="p-6 space-y-4 border border-line">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={mp.status === 'Actief' ? 'healthy' : 'on-hold'}>{mp.status}</Badge>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-hover text-ink-muted">
                              {mp.owner}
                            </span>
                            {mp.projectName && (
                              <button
                                type="button"
                                onClick={() => mp.projectId && onNavigateToProject?.(mp.projectId)}
                                className="text-xs font-medium px-2 py-0.5 rounded-control bg-selected text-ink hover:underline cursor-pointer"
                              >
                                Project: {mp.projectName}
                              </button>
                            )}
                            {mp.quoteNumber && (
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-success-soft text-success">
                                Offerte {mp.quoteNumber}
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-semibold text-ink mt-1.5">{mp.title}</h4>
                          <div className="text-xs text-ink-muted mt-0.5">
                            <strong className="text-ink">{formatEuro(mp.monthlyAmount)}/mnd</strong>
                            {mp.billingCycle === 'yearly' && (
                              <span className="ml-1 text-ink font-semibold">
                                (jaarlijks: {formatEuro(mp.monthlyAmount * 12)}/jr)
                              </span>
                            )}
                            {mp.minMonths > 0 && <span className="ml-2">· Min. {mp.minMonths} mnd</span>}
                          </div>
                          <div className="text-xs text-ink-muted mt-0.5">
                            {retainerEnd(mp)
                              ? `Loopt tot ${formatDate(retainerEnd(mp))} (${retainerTerm(retainerEnd(mp), localToday()).label.toLowerCase()})`
                              : 'Doorlopend, zonder einddatum'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={mp.status}
                            onChange={(e) => handleClientMonthlyStatus(mp.id, e.target.value as MonthlyProject['status'])}
                            className="rounded-control px-2 py-1 text-xs border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                          >
                            <option value="Actief">Actief</option>
                            <option value="Gepauzeerd">Gepauzeerd</option>
                            <option value="Opgezegd">Opgezegd</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDeleteClientMonthly(mp.id)}
                            className="p-1.5 text-ink-subtle hover:text-danger rounded-control cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold text-ink-subtle">
                          <span>Checklist deze maand ({currentMonthKey})</span>
                          <span>{doneIds.length} / {(mp.deliverables || []).length}</span>
                        </div>
                        {(mp.deliverables || []).map((del) => {
                          const checked = doneIds.includes(del.id);
                          return (
                            <button
                              key={del.id}
                              type="button"
                              onClick={() => handleToggleClientDeliverable(mp.id, del.id)}
                              className={`w-full flex items-center gap-2.5 p-2.5 rounded-control border text-left text-xs transition-colors cursor-pointer ${
                                checked
                                  ? 'bg-success-soft border-success/25 text-success'
                                  : 'bg-white border-line text-ink-muted hover:border-line-strong'
                              }`}
                            >
                              {checked ? (
                                <CheckCircle2 size={15} className="text-success shrink-0" />
                              ) : (
                                <Circle size={15} className="text-ink-subtle shrink-0" />
                              )}
                              <span className={checked ? 'line-through font-semibold' : 'font-semibold'}>{del.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Meetings Tab */}
        {activeTab === 'meetings' && (
          <div className="space-y-4">
            {clientMeetings.length > 0 ? clientMeetings.map(meeting => (
              <Card key={meeting.id} className="p-6 flex items-center justify-between transition-colors cursor-pointer group">
                <div className="flex items-center gap-6">
                  <div className="bg-hover p-4 rounded-card text-center min-w-[100px]">
                    <p className="text-ink text-xs font-semibold mb-1">{formatDate(meeting.date)}</p>
                    <p className="text-ink text-base font-semibold leading-none">{meeting.time}</p>
                  </div>
                  <div>
                    <h4 className="text-base font-semibold text-ink transition-colors">{meeting.title}</h4>
                    <div className="flex items-center gap-4 mt-2 text-xs font-medium text-ink-muted">
                      <span className="flex items-center gap-1.5"><MapPin size={14}/> {meeting.location}</span>
                      <span className="flex items-center gap-1.5"><Clock size={14}/> {meeting.duration} min</span>
                    </div>
                  </div>
                </div>
                <Badge variant={meeting.status === 'Voltooid' ? 'healthy' : meeting.status === 'Gepland' ? 'default' : 'on-hold'}>
                  {meeting.status}
                </Badge>
              </Card>
            )) : (
              <p className="text-ink-subtle text-sm">Geen meetings gevonden.</p>
            )}
          </div>
        )}

        {/* Tasks */}
        {activeTab === 'tasks' && (
          <Card className="p-6 text-center border-dashed border-2 bg-canvas">
            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4">
              <Search className="text-ink-subtle" size={24} />
            </div>
            <h3 className="text-base font-semibold text-ink mb-2">Lijst met taken</h3>
            <p className="text-ink-muted text-sm">
              Hier komt een overzicht (tabel) van alle taken gekoppeld aan {displayClient.name}.
            </p>
          </Card>
        )}

        {/* Tickets & Credit Saldo Tab */}
        {activeTab === 'tickets' && (() => {
          const acc = ticketAccounts[displayClient.id];
          const loggedByTicket = new Map<string, number>();
          (acc?.transactions || []).forEach((tx) => {
            if (tx.ticketId && tx.minutes < 0) {
              loggedByTicket.set(tx.ticketId, (loggedByTicket.get(tx.ticketId) || 0) + Math.abs(tx.minutes));
            }
          });
          const handleQuickDeductOnClient = async () => {
            if (quickMins <= 0) return;
            setQuickSaving(true);
            try {
              const res = await fetch('/api/portal/tickets/transaction', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  clientId: displayClient.id,
                  clientName: displayClient.name,
                  type: 'usage',
                  minutes: -Math.abs(quickMins),
                  note: quickNote.trim() || `Aanpassing (${quickMins} min)`,
                  author: 'Studio Graaf',
                  month: currentMonthKey,
                }),
              });
              const data = await res.json();
              if (data.success && data.ticketAccounts) {
                setTicketAccounts(data.ticketAccounts);
                setQuickNote('');
              }
            } finally {
              setQuickSaving(false);
            }
          };

          return (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-5 rounded-card bg-ink text-white flex flex-col justify-between">
                  <div className="text-xs font-semibold text-accent">
                    Totaal beschikbaar · {displayClient.name}
                  </div>
                  <div className={`text-2xl font-semibold mt-1 ${(acc?.currentBalance || 0) < 0 ? 'text-danger-bright' : 'text-white'}`}>
                    {acc ? formatCredits(acc.currentBalance) : '0,00 credits (0m)'}
                  </div>
                  <div className="text-xs text-white/60 mt-1">1 credit = 1 uur</div>
                </div>

                <div className="p-5 rounded-card bg-white border border-line flex flex-col justify-between">
                  <div className="text-xs font-semibold text-ink-subtle">
                    Maandpakket ({currentMonthKey})
                  </div>
                  <div className="text-base font-semibold text-ink mt-1">
                    {acc?.hasSubscription
                      ? `${(acc.monthlyRemaining ?? 0).toFixed(2).replace('.', ',')} / ${acc.monthlyCredits}u`
                      : 'Geen maandpakket'}
                  </div>
                  <div className="text-xs text-ink-muted mt-1">
                    {acc?.hasSubscription ? 'Vernieuwt automatisch elke 1ste van de maand' : 'Stel in via Tickets'}
                  </div>
                </div>

                <div className="p-5 rounded-card bg-white border border-line flex flex-col justify-between">
                  <div className="text-xs font-semibold text-ink-subtle">
                    Aangekochte credits
                  </div>
                  <div className={`text-base font-semibold mt-1 ${(acc?.purchasedCredits || 0) < 0 ? 'text-danger' : 'text-success'}`}>
                    {formatCredits(acc?.purchasedCredits ?? 0)}
                  </div>
                  <div className="text-xs text-ink-muted mt-1">Blijven altijd geldig · vervallen nooit</div>
                </div>
              </div>

              {/* Quick log adjustment time directly on client */}
              <Card className="p-5 border border-line bg-canvas space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-ink">
                      Snel aanpassingstijd afboeken voor {displayClient.name}
                    </h4>
                    <p className="text-xs text-ink-muted">
                      Gaat eerst van maandpakket-uren, daarna van aangekochte credits.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSelectedClientTicket(null);
                      setIsTicketModalOpen(true);
                    }}
                    className="gap-1.5"
                  >
                    <Plus size={15} /> Nieuw Ticket
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[10, 15, 30, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setQuickMinsStr(String(m))}
                      className={`px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium cursor-pointer ${
                        quickMins === m
                          ? 'bg-selected text-ink'
                          : 'bg-white border border-line text-ink-muted hover:border-ink'
                      }`}
                    >
                      {m === 60 ? '1 uur' : `${m} min`}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    step={5}
                    value={quickMinsStr}
                    onChange={(e) => setQuickMinsStr(e.target.value)}
                    placeholder="min"
                    className="w-20 rounded-control px-2.5 py-1.5 text-sm text-center border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                  <input
                    type="text"
                    value={quickNote}
                    onChange={(e) => setQuickNote(e.target.value)}
                    placeholder="Korte omschrijving aanpassing..."
                    className="flex-1 min-w-[200px] rounded-control px-3 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={quickSaving || quickMins <= 0}
                    onClick={handleQuickDeductOnClient}
                    className="bg-ink hover:bg-ink/85"
                  >
                    {quickSaving ? 'Bezig...' : `Afboeken (-${quickMins} min)`}
                  </Button>
                </div>
              </Card>

              {clientTickets.length === 0 ? (
                <Card className="p-6 text-center border-dashed border-2 bg-canvas space-y-2">
                  <TicketIcon className="w-8 h-8 text-ink-subtle mx-auto" />
                  <p className="text-sm font-semibold text-ink-muted">Nog geen support tickets voor {displayClient.name}.</p>
                </Card>
              ) : (
                <div className="space-y-3">
                  {clientTickets.map((t) => {
                    const mins = loggedByTicket.get(t.id) || 0;
                    return (
                      <Card
                        key={t.id}
                        onClick={() => {
                          setSelectedClientTicket(t);
                          setIsTicketModalOpen(true);
                        }}
                        className="p-5 flex flex-wrap items-center justify-between gap-4 transition-colors cursor-pointer border border-line"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-ink-subtle">{t.type}</span>
                            {mins > 0 && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-success-soft text-success">
                                <Coins size={10} /> {mins} min ({(mins / 60).toFixed(2).replace('.', ',')} cr)
                              </span>
                            )}
                          </div>
                          <h4 className="font-semibold text-ink">{t.title}</h4>
                          <p className="text-xs text-ink-muted line-clamp-1">{t.description}</p>
                        </div>
                        <div className="flex items-center gap-4">
                          <Badge variant={t.status === 'Opgelost' ? 'healthy' : t.status === 'Nieuw' ? 'on-hold' : 'default'}>
                            {t.status}
                          </Badge>
                          <span className="text-xs font-semibold text-ink-subtle">{formatDate(t.updatedAt || t.createdAt)}</span>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Social Media Contentkalender (Buffer) */}
        {activeTab === 'content' && (
          <SocialContentCalendar
            clientId={displayClient.id}
            clientName={displayClient.name}
            mode="agency"
            currentUserName="Studio Graaf"
          />
        )}

        {/* Documents */}
        {activeTab === 'documents' && (
          <Card className="p-6 text-center border-dashed border-2 bg-canvas">
            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4">
              <FileText className="text-ink" size={24} />
            </div>
            <h3 className="text-base font-semibold text-ink mb-2">Documenten</h3>
            <p className="text-ink-muted text-sm mb-6">Beheer offertes, contracten en opleverdocumenten voor {displayClient.name}.</p>
            <Button className="mx-auto gap-2">
              <Search size={16} /> Upload Document
            </Button>
          </Card>
        )}

        {/* Invoices (Live Read-Only from Billit) */}
        {activeTab === 'invoices' && (() => {
          const totalExcl = clientInvoices.reduce((s: number, inv: any) => s + (Number(inv.totalExcl) || 0), 0);
          const totalPaid = clientInvoices.filter((i: any) => i.paid).reduce((s: number, inv: any) => s + (Number(inv.totalIncl) || 0), 0);
          const totalOpen = clientInvoices.filter((i: any) => !i.paid).reduce((s: number, inv: any) => s + (Number(inv.totalIncl) || 0), 0);

          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-ink">Billit Facturen · {displayClient.name}</h3>
                  <p className="text-xs text-ink-muted">Live alleen-lezen overzicht rechtstreeks uit Billit (betaalstatus wordt automatisch gesynchroniseerd).</p>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => loadBillitOrders(true)}
                  disabled={billitLoading}
                  className="text-xs py-2 px-3.5 gap-1.5"
                >
                  <span>{billitLoading ? 'Laden...' : 'Vernieuw uit Billit'}</span>
                </Button>
              </div>

              {clientInvoices.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Card className="p-4 border-none">
                    <div className="text-xs font-semibold text-ink-subtle">Gefactureerd (excl. BTW)</div>
                    <div className="text-base font-semibold text-ink mt-1">{formatEuro(totalExcl)}</div>
                  </Card>
                  <Card className="p-4 border-none">
                    <div className="text-xs font-semibold text-success">Betaald (incl. BTW)</div>
                    <div className="text-base font-semibold text-success mt-1">{formatEuro(totalPaid)}</div>
                  </Card>
                  <Card className="p-4 border-none">
                    <div className="text-xs font-semibold text-warning">Openstaand (incl. BTW)</div>
                    <div className="text-base font-semibold text-warning mt-1">{formatEuro(totalOpen)}</div>
                  </Card>
                </div>
              )}

              {billitLoading && clientInvoices.length === 0 ? (
                <Card className="p-6 text-center border-none text-xs text-ink-subtle">
                  Facturen ophalen uit Billit...
                </Card>
              ) : clientInvoices.length > 0 ? (
                <div className="space-y-3">
                  {clientInvoices.map((invoice: any) => {
                    const isPaid = Boolean(invoice.paid);
                    const isOverdue = !isPaid && invoice.expiryDate && new Date(invoice.expiryDate) < new Date();
                    const statusLabel = isPaid ? 'Betaald' : isOverdue ? 'Vervallen' : (invoice.statusLabel || 'Openstaand');
                    return (
                      <Card key={invoice.id} className="p-5 flex flex-wrap items-center justify-between gap-4 border-none">
                        <div className="flex items-center gap-4">
                          <div className="w-11 h-11 rounded-control bg-selected flex items-center justify-center text-ink shrink-0">
                            <CreditCard size={20} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-semibold text-ink">
                                {invoice.orderNumber || `Billit #${invoice.id}`}
                              </h4>
                              {invoice.orderType === 'CreditNote' && (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-hover text-ink-muted">Creditnota</span>
                              )}
                            </div>
                            <p className="text-xs font-medium text-ink-muted mt-0.5">
                              Factuurdatum: {invoice.orderDate ? String(invoice.orderDate).slice(0, 10) : '—'}
                              {invoice.expiryDate ? ` · Vervaldatum: ${String(invoice.expiryDate).slice(0, 10)}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-5">
                          <div className="text-right">
                            <div className="text-base font-semibold text-ink">{formatEuro(Number(invoice.totalIncl) || 0)}</div>
                            <div className="text-xs font-medium text-ink-subtle">{formatEuro(Number(invoice.totalExcl) || 0)} excl. BTW</div>
                          </div>
                          <Badge
                            variant={isPaid ? 'healthy' : 'on-hold'}
                            className={isOverdue ? '!bg-danger-soft !text-danger' : ''}
                          >
                            {statusLabel}
                          </Badge>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <Card className="p-6 text-center border-none space-y-1">
                  <p className="text-sm font-semibold text-ink-muted">Geen Billit-facturen gevonden voor {displayClient.name}</p>
                  <p className="text-xs text-ink-subtle">Facturen worden automatisch gekoppeld op bedrijfsnaam zodra ze in Billit staan.</p>
                </Card>
              )}
            </div>
          );
        })()}

      </div>
      <ClientModal 
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        client={displayClient}
        onSave={handleSaveClient}
      />

      <TicketModal
        isOpen={isTicketModalOpen}
        onClose={() => {
          setIsTicketModalOpen(false);
          setSelectedClientTicket(null);
        }}
        ticket={selectedClientTicket}
        defaultClientId={displayClient.id}
        ticketAccounts={ticketAccounts}
        onAccountsChange={setTicketAccounts}
        onSubmit={async (ticketData) => {
          const values = {
            title: ticketData.title,
            description: ticketData.description,
            type: ticketData.type,
            priority: ticketData.priority,
            status: ticketData.status,
            client_id: ticketData.clientId || displayClient.id,
          };
          const { error } = selectedClientTicket
            ? await supabase.from('tickets').update(values).eq('id', selectedClientTicket.id)
            : await supabase.from('tickets').insert(values);
          if (error) throw error;
          await refreshData();
        }}
        onDelete={async (tid) => {
          await supabase.from('tickets').delete().eq('id', tid);
          await refreshData();
        }}
      />
    
      {/* Invite Modal */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 animate-in fade-in">
          <div className="bg-white rounded-card shadow-overlay w-full max-w-md overflow-hidden">
            <div className="p-5 border-b border-line flex items-center justify-between">
              <h3 className="font-semibold text-ink flex items-center gap-2">
                <Lock className="w-4 h-4 text-ink" />
                Geef Klant Portaal Toegang
              </h3>
              <button onClick={() => setIsInviteModalOpen(false)} className="text-ink-subtle hover:text-ink-muted">✕</button>
            </div>
            <div className="p-6 space-y-4">
              {inviteSuccess ? (
                <div className="text-center py-6 space-y-3">
                  <div className="w-12 h-12 bg-success-soft rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6 text-success" />
                  </div>
                  <h4 className="font-semibold text-ink">Uitnodiging Verzonden!</h4>
                  <p className="text-sm text-ink-muted">De klant ontvangt nu een e-mail om veilig een eigen wachtwoord in te stellen.</p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-ink-muted">
                    Stuur een uitnodiging naar <strong>{displayClient.name}</strong>. Zij ontvangen een e-mail met een eenmalige link om hun wachtwoord in te stellen.
                  </p>
                  {inviteError && (
                    <div className="p-3 bg-danger-soft text-danger text-xs font-semibold rounded-control border border-danger/25">
                      {inviteError}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-muted">E-mailadres Klant</label>
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className="w-full px-3 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      placeholder="naam@bedrijf.be"
                    />
                  </div>
                  <div className="pt-4 flex justify-end gap-3">
                    <Button variant="ghost" onClick={() => setIsInviteModalOpen(false)}>Annuleren</Button>
                    <Button 
                      variant="primary" 
                      onClick={handleInviteClient} 
                      disabled={isInviting || !inviteEmail}
                      className="bg-ink hover:bg-ink/85"
                    >
                      {isInviting ? 'Verzenden...' : 'Verstuur Uitnodiging'}
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
