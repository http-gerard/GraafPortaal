import * as React from 'react';
import { Plus, UserPlus, Search, PlusCircle, Link as LinkIcon, Copy, Check, RefreshCw, Building2 } from 'lucide-react';
import { Card, Badge, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { ClientModal } from './ClientModal';
import { Client, ClientStatus } from '../types';
import { AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

interface ClientsProps {
  onViewClient: (id: string) => void;
}

export const Clients = ({ onViewClient }: ClientsProps) => {
  const { clients, refreshData } = useDatabase();
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [selectedClient, setSelectedClient] = React.useState<Client | null>(null);
  const [copyingId, setCopyingId] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | ClientStatus>('all');
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [syncToast, setSyncToast] = React.useState<string | null>(null);

  const handleSyncTeamleader = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/sync/teamleader', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setSyncToast(data.message || 'Teamleader gesynchroniseerd!');
        await refreshData();
      } else {
        setSyncToast('Fout bij syncen: ' + (data.error || 'Onbekende fout'));
      }
    } catch (e: any) {
      setSyncToast('Fout: ' + e.message);
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncToast(null), 5000);
    }
  };
  
  const filteredClients = clients.filter(client => 
    (statusFilter === 'all' || client.status === statusFilter) &&
    (client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      client.industry.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleOpenAdd = () => {
    setSelectedClient(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (client: Client) => {
    setSelectedClient(client);
    setIsModalOpen(true);
  };

  const handleCopyPortalLink = (e: React.MouseEvent, clientId: string) => {
    e.stopPropagation();
    const link = `${window.location.origin}/?portal=${clientId}`;
    
    const fallbackCopy = () => {
      const input = document.createElement('input');
      input.value = link;
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand('copy');
        setCopyingId(clientId);
        setTimeout(() => setCopyingId(null), 2000);
      } catch(e) {
        window.prompt('Kopieer deze link:', link);
      }
      document.body.removeChild(input);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(() => {
        setCopyingId(clientId);
        setTimeout(() => setCopyingId(null), 2000);
      }).catch(() => fallbackCopy());
    } else {
      fallbackCopy();
    }
  };

  const handleSave = async (client: Client) => {
    try {
      const isNew = client.id.startsWith('new-') || client.id.startsWith('CLI-') || client.id.length < 10;
      
      const payload: any = {
        name: client.name,
        industry: client.industry || '',
        status: client.status,
        address: client.address,
      };

      let savedClientId = client.id;

      if (!isNew) {
        const { error } = await supabase.from('clients').update(payload).eq('id', client.id);
        if (error) throw error;
      } else {
        const { data: inserted, error } = await supabase.from('clients').insert([payload]).select('id').single();
        if (error) throw error;
        if (inserted?.id) savedClientId = inserted.id;
      }

      // Save chosen/entered primary client contact into client_contacts (if not already an existing db contact)
      const cp: any = client.contactPerson;
      if (savedClientId && cp?.name && !(typeof cp.id === 'string' && cp.id.startsWith('db:'))) {
        await supabase.from('client_contacts').insert([{
          client_id: savedClientId,
          name: cp.name,
          email: cp.email || '',
          phone: cp.phone || '',
          role: 'Primair contact',
        }]);
      }

      await refreshData();
      setIsModalOpen(false);
    } catch (e) {
      console.error(e);
      alert('Fout bij opslaan');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await supabase.from('clients').delete().eq('id', id);
      await refreshData();
      setIsModalOpen(false);
    } catch(e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6">
      {syncToast && (
        <div className="p-4 rounded-card bg-selected border border-line-strong flex items-center justify-between animate-in fade-in duration-300">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-ink" />
            <span className="text-xs font-semibold text-ink">{syncToast}</span>
          </div>
          <button 
            onClick={() => setSyncToast(null)}
            className="text-xs font-medium text-ink-subtle hover:text-ink-muted"
          >
            Sluiten
          </button>
        </div>
      )}

      <header className="flex justify-between items-start">
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl font-semibold text-ink leading-none mb-2">Klanten</h2>
          <p className="text-ink-muted max-w-2xl text-sm leading-relaxed">Hier staan enkel klanten waarvoor een project of klantenportaal actief is. Bedrijven uit Teamleader worden niet automatisch gesynchroniseerd.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={handleOpenAdd} className="gap-3">
            <Plus size={16} />
            Klant toevoegen
          </Button>
        </div>
      </header>

      <section className="flex flex-col items-end gap-4">
        <div className="flex items-center gap-3">
           <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-card border border-line text-ink-subtle">
             <Search size={16} />
             <input type="text" placeholder="Klanten zoeken..." className="bg-transparent border-none text-sm font-semibold outline-none placeholder:text-ink-subtle w-32" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
           </div>
           <select
             aria-label="Filter op status"
             value={statusFilter}
             onChange={(e) => setStatusFilter(e.target.value as 'all' | ClientStatus)}
             className="rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15 cursor-pointer"
           >
             <option value="all">Alle statussen</option>
             <option value="Actief">Actief</option>
             <option value="Niet-actief">Niet-actief</option>
           </select>
        </div>
      </section>

      <Card className="p-0 overflow-hidden border border-line">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-canvas border-b border-line text-xs font-semibold text-ink">
                <th className="px-6 py-4">Bedrijfsnaam</th>
                <th className="px-4 py-4">Status</th>
                <th className="px-4 py-4">Portaal Toegang</th>
                <th className="px-4 py-4">Locatie</th>
                <th className="px-6 py-4 text-right">Acties</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredClients.length === 0 && clients.length > 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center">
                    <p className="text-sm font-semibold text-ink-muted">Geen klanten gevonden</p>
                    <p className="mt-1 text-xs text-ink-subtle">Pas je zoekterm of statusfilter aan.</p>
                  </td>
                </tr>
              ) : filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center">
                    <div className="max-w-md mx-auto space-y-3">
                      <Building2 className="w-10 h-10 text-ink-subtle mx-auto" />
                      <p className="text-sm font-semibold text-ink-muted">Nog geen klanten in het portaal</p>
                      <p className="text-xs text-ink-subtle">Klanten verschijnen hier pas zodra je er een project of klantenportaal voor opzet. Je kunt bij het toevoegen wel één specifiek bedrijf uit Teamleader ophalen.</p>
                      <div className="pt-2">
                        <Button onClick={handleOpenAdd} size="sm" className="gap-2">
                          <Plus size={16} />
                          Eerste Klant Toevoegen
                        </Button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : filteredClients.map((client) => (
                <tr 
                  key={client.id} 
                  onClick={() => onViewClient(client.id)}
                  className="group hover:bg-hover transition-colors duration-300 cursor-pointer"
                >
                  <td className="px-6 py-4">
                    <div className="font-semibold text-ink text-sm">{client.name}</div>
                    <div className="text-xs font-semibold text-ink-subtle mt-0.5">{client.industry}</div>
                  </td>
                  <td className="px-4 py-4">
                    <Badge variant={client.status === 'Actief' ? 'healthy' : 'on-hold'}>
                      {client.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-4">
                    <button
                      onClick={(e) => handleCopyPortalLink(e, client.id)}
                      className={cn(
                        "flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control border text-xs font-medium transition-colors",
                        copyingId === client.id 
                          ? "bg-success border-success text-white" 
                          : "bg-white border-line text-ink-muted hover:text-ink hover:border-line-strong"
                      )}
                    >
                      {copyingId === client.id ? <Check size={12} /> : <LinkIcon size={12} />}
                      {copyingId === client.id ? 'Gekopieerd' : 'Kopieer Link'}
                    </button>
                  </td>
                  <td className="px-4 py-4 font-semibold text-xs text-ink-muted truncate max-w-[150px]">
                    {client.address}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex flex-col items-end">
                      <span className="text-sm font-semibold text-ink leading-none mb-0.5">{client.contactPerson?.name || "Geen contactpersoon"}</span>
                      <span className="text-xs font-semibold text-ink-subtle">{client.contactPerson?.role || ""}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredClients.length > 20 && (
          <div className="px-6 py-6 bg-canvas border-t border-line flex justify-between items-center">
            <div className="flex items-center gap-3">
               <span className="text-xs font-semibold text-ink">Pagina 01</span>
               <span className="text-xs font-semibold text-ink-subtle opacity-60">Toont {filteredClients.length} actieve records</span>
            </div>
            <div className="flex gap-4">
              <button className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control border border-line text-xs font-medium text-ink-subtle hover:bg-selected transition-colors disabled:opacity-30" disabled>Vorige</button>
              <button className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control border border-line text-xs font-medium text-ink hover:bg-selected transition-colors">Volgende</button>
            </div>
          </div>
        )}
      </Card>

      <AnimatePresence>
        {isModalOpen && (
          <ClientModal 
            isOpen={isModalOpen}
            client={selectedClient}
            onClose={() => setIsModalOpen(false)}
            onSave={handleSave}
            onDelete={handleDelete}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

