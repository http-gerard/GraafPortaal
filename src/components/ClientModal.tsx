import * as React from 'react';
import { X, Trash2, Shield, Globe, MapPin, Building2, User, Link as LinkIcon, Copy, Check, Search, Sparkles } from 'lucide-react';
import { Button, Badge } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { Client, ClientStatus } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

interface ClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  client?: Client | null;
  onSave: (client: Client) => void;
  onDelete?: (id: string) => void;
}

export const ClientModal = ({ isOpen, onClose, client, onSave, onDelete }: ClientModalProps) => {
  const { clientContacts } = useDatabase();

  const [formData, setFormData] = React.useState<Partial<Client>>({
    name: '',
    industry: '',
    address: '',
    status: 'Actief' as ClientStatus,
    activeProjects: 0,
    logo: '/logo.png',
    lastActivity: 'Zojuist',
  });

  const [primaryContactName, setPrimaryContactName] = React.useState('');
  const [primaryContactEmail, setPrimaryContactEmail] = React.useState('');
  const [primaryContactPhone, setPrimaryContactPhone] = React.useState('');
  const [selectedContactKey, setSelectedContactKey] = React.useState<string>('');

  const [copied, setCopied] = React.useState(false);
  const [tlCompanies, setTlCompanies] = React.useState<any[]>([]);
  const [tlContacts, setTlContacts] = React.useState<any[]>([]);
  const [tlContactsLoading, setTlContactsLoading] = React.useState(false);
  const [tlLoading, setTlLoading] = React.useState(false);
  const [tlSearch, setTlSearch] = React.useState('');
  const [showTlResults, setShowTlResults] = React.useState(false);

  const existingClientContacts = React.useMemo(() => {
    if (!client?.id) return [];
    return (clientContacts || []).filter((c: any) => c.client_id === client.id);
  }, [clientContacts, client?.id]);

  React.useEffect(() => {
    if (isOpen && !client) {
      setTlSearch('');
      setShowTlResults(false);
      setTlContacts([]);
      setPrimaryContactName('');
      setPrimaryContactEmail('');
      setPrimaryContactPhone('');
      setSelectedContactKey('');
      setTlLoading(true);
      fetch('/api/teamleader/companies')
        .then(r => r.json())
        .then(d => {
          if (d?.success && Array.isArray(d.data)) setTlCompanies(d.data);
        })
        .catch(() => {})
        .finally(() => setTlLoading(false));
    }
    if (client) {
      setFormData(client);
      setTlContacts([]);
      const firstContact = (clientContacts || []).find((c: any) => c.client_id === client.id);
      if (firstContact) {
        setSelectedContactKey(`db:${firstContact.id}`);
        setPrimaryContactName(firstContact.name || '');
        setPrimaryContactEmail(firstContact.email || '');
        setPrimaryContactPhone(firstContact.phone || '');
      } else {
        setSelectedContactKey('');
        setPrimaryContactName(client.contactPerson?.name || '');
        setPrimaryContactEmail('');
        setPrimaryContactPhone('');
      }
    } else {
      setFormData({
        name: '',
        industry: '',
        address: '',
        status: 'Actief' as ClientStatus,
        activeProjects: 0,
        logo: '/logo.png',
        lastActivity: 'Zojuist',
      });
    }
  }, [client, isOpen]);

  const filteredTlCompanies = React.useMemo(() => {
    if (!tlSearch.trim()) return tlCompanies.slice(0, 8);
    const q = tlSearch.toLowerCase();
    return tlCompanies
      .filter(c => (c.name || '').toLowerCase().includes(q) || (c.primary_address?.city || '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [tlCompanies, tlSearch]);

  const handleSelectTeamleaderCompany = (c: any) => {
    const addr = c.primary_address
      ? `${c.primary_address.line_1 || ''}${c.primary_address.line_1 ? ', ' : ''}${c.primary_address.postal_code || ''} ${c.primary_address.city || ''}`.trim()
      : '';
    setFormData(prev => ({
      ...prev,
      name: c.name || prev.name,
      address: addr || prev.address,
    }));
    setTlSearch(c.name || '');
    setShowTlResults(false);

    // Fetch contacts belonging to this Teamleader company
    if (c.id) {
      setTlContactsLoading(true);
      setTlContacts([]);
      fetch(`/api/teamleader/contacts?company_id=${encodeURIComponent(c.id)}`)
        .then(r => r.json())
        .then(d => {
          if (d?.success && Array.isArray(d.data)) {
            setTlContacts(d.data);
            if (d.data.length > 0) {
              const first = d.data[0];
              const fullName = `${first.first_name || ''} ${first.last_name || ''}`.trim() || first.email || '';
              const email = first.emails?.[0]?.email || first.email || '';
              const phone = first.telephones?.[0]?.number || '';
              setSelectedContactKey(`tl:${first.id}`);
              setPrimaryContactName(fullName);
              setPrimaryContactEmail(email);
              setPrimaryContactPhone(phone);
            }
          }
        })
        .catch(() => {})
        .finally(() => setTlContactsLoading(false));
    }
  };

  const generatePortalLink = () => {
    if (!client?.id && !formData.name) return 'Link wordt gegenereerd...';
    const id = client?.id || 'NEW-ID';
    return `${window.location.origin}/?portal=${id}`;
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(generatePortalLink());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedContactName = primaryContactName.trim();
    onSave({
      ...formData,
      industry: formData.industry || '',
      contactPerson: trimmedContactName
        ? {
            id: selectedContactKey || `contact-${Date.now()}`,
            name: trimmedContactName,
            role: 'Primair contact',
            avatar: '',
            ...(primaryContactEmail.trim() ? { email: primaryContactEmail.trim() } : {}),
            ...(primaryContactPhone.trim() ? { phone: primaryContactPhone.trim() } : {}),
          } as any
        : undefined,
      id: client?.id || `CLI-${Math.floor(Math.random() * 10000)}`,
    } as Client);
    onClose();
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
        <div className="p-6 border-b border-line flex items-center justify-between flex-shrink-0">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {client ? 'Klantrecord Wijzigen' : 'Nieuwe Klant Registreren'}
            </h2>
            <div className="flex items-center gap-2 mt-2">
              <Badge variant={formData.status === 'Actief' ? 'healthy' : 'on-hold'}>
                {formData.status}
              </Badge>
              <span className="text-xs text-ink-muted font-semibold leading-none">
                {client ? client.name : 'Profiel Concept'}
              </span>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-hover rounded-full text-ink-subtle transition-colors">
            <X size={24} />
          </button>
        </div>

        <form className="flex-1 overflow-y-auto" onSubmit={handleSubmit}>
          <div className="p-6 space-y-6">
            {!client && (
              <div className="p-5 bg-canvas rounded-card border border-line space-y-3 relative">
                <label className="text-xs font-semibold text-ink flex items-center gap-2">
                  <Sparkles size={13} />
                  Optioneel: Overnemen uit Teamleader (enkel deze klant)
                </label>
                <div className="relative">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-subtle" />
                  <input
                    type="text"
                    value={tlSearch}
                    onFocus={() => setShowTlResults(true)}
                    onChange={(e) => { setTlSearch(e.target.value); setShowTlResults(true); }}
                    placeholder={tlLoading ? 'Teamleader bedrijven laden...' : 'Zoek een bedrijf in Teamleader om gegevens in te vullen...'}
                    className="w-full rounded-control pl-10 pr-4 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
                {showTlResults && filteredTlCompanies.length > 0 && (
                  <div className="max-h-48 overflow-y-auto bg-white border border-line rounded-card divide-y divide-line">
                    {filteredTlCompanies.map((c: any) => (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => handleSelectTeamleaderCompany(c)}
                        className="w-full text-left px-4 py-2.5 hover:bg-selected flex items-center justify-between transition-colors"
                      >
                        <div>
                          <div className="text-xs font-semibold text-ink">{c.name}</div>
                          <div className="text-xs text-ink-subtle">{c.primary_address?.city || c.business_type || 'Teamleader bedrijf'}</div>
                        </div>
                        <span className="text-xs font-semibold text-ink">Selecteer</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
                <Building2 size={12} className="text-ink" />
                Bedrijfsnaam
              </label>
              <input 
                required
                type="text" 
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="bijv. Luminary Digital"
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
                <MapPin size={12} className="text-ink" />
                Hoofdkantoor Adres
              </label>
              <input 
                required
                type="text" 
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Volledig kantooradres..."
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
                  <Shield size={12} className="text-ink" />
                  Account Status
                </label>
                <select 
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as ClientStatus })}
                  className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value="Actief">Actief</option>
                  <option value="Niet-actief">Niet-actief</option>
                </select>
              </div>
              
              <div className="space-y-2">
                <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
                  <User size={12} className="text-ink" />
                  Primair Contactpersoon (klant)
                </label>
                {tlContactsLoading ? (
                  <div className="w-full bg-canvas rounded-card p-4 text-xs font-semibold text-ink-subtle">
                    Contactpersonen ophalen uit Teamleader...
                  </div>
                ) : (tlContacts.length > 0 || existingClientContacts.length > 0) ? (
                  <select
                    value={selectedContactKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedContactKey(val);
                      if (!val) {
                        setPrimaryContactName('');
                        setPrimaryContactEmail('');
                        setPrimaryContactPhone('');
                        return;
                      }
                      if (val.startsWith('tl:')) {
                        const found = tlContacts.find((c: any) => `tl:${c.id}` === val);
                        if (found) {
                          setPrimaryContactName(`${found.first_name || ''} ${found.last_name || ''}`.trim() || found.email || '');
                          setPrimaryContactEmail(found.emails?.[0]?.email || found.email || '');
                          setPrimaryContactPhone(found.telephones?.[0]?.number || '');
                        }
                      } else if (val.startsWith('db:')) {
                        const found = existingClientContacts.find((c: any) => `db:${c.id}` === val);
                        if (found) {
                          setPrimaryContactName(found.name || '');
                          setPrimaryContactEmail(found.email || '');
                          setPrimaryContactPhone(found.phone || '');
                        }
                      }
                    }}
                    className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  >
                    <option value="">Kies een contactpersoon...</option>
                    {tlContacts.map((c: any) => {
                      const fullName = `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.email || 'Contact';
                      const email = c.emails?.[0]?.email || c.email || '';
                      return (
                        <option key={`tl:${c.id}`} value={`tl:${c.id}`}>
                          {fullName}{email ? ` (${email})` : ''}
                        </option>
                      );
                    })}
                    {existingClientContacts.map((c: any) => (
                      <option key={`db:${c.id}`} value={`db:${c.id}`}>
                        {c.name}{c.email ? ` (${c.email})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="w-full bg-canvas rounded-card p-4 text-xs font-semibold text-ink-subtle">
                    {client
                      ? 'Geen contactpersonen gekoppeld aan deze klant.'
                      : 'Selecteer eerst een bedrijf uit Teamleader om contactpersonen te kiezen.'}
                  </div>
                )}
              </div>
            </div>

            {/* Portal Link Section */}
            <div className="p-6 bg-hover rounded-card border border-line-strong space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-ink flex items-center gap-2">
                  <LinkIcon size={12} />
                  Gegenereerde Portaal Link
                </label>
                {client && (
                  <Badge variant="healthy" className="text-xs h-4">Actief Portaal</Badge>
                )}
              </div>
              <div className="relative group">
                <input 
                  readOnly
                  type="text" 
                  value={generatePortalLink()}
                  className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 pr-24 text-sm tabular-nums text-ink-muted border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={cn(
                    "absolute right-2 top-2 bottom-2 px-4 rounded-control flex items-center gap-2 text-xs font-medium transition-colors",
                    copied ? "bg-success text-white" : "bg-ink text-white hover:bg-success"
                  )}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Gekopieerd' : 'Kopieer'}
                </button>
              </div>
              <p className="text-xs text-ink-subtle font-medium">
                Deel deze link met de klant om ze toegang te geven tot hun afgeschermde omgeving.
              </p>
            </div>

            </div>


            
          <div className="p-6 border-t border-line bg-canvas flex flex-col md:flex-row items-center justify-between gap-6 sticky bottom-0">
              {client && onDelete && (
                <button 
                  type="button"
                  onClick={() => { onDelete(client.id); onClose(); }}
                  className="text-danger flex items-center gap-2 text-xs font-medium hover:opacity-70 transition-opacity"
                >
                  <Trash2 size={16} />
                  Account Beëindigen
                </button>
              )}
              {!client && <div className="flex-1" />}
              <div className="flex gap-4 w-full md:w-auto">
                <Button type="button" variant="secondary" className="flex-1 md:flex-none" onClick={onClose}>Annuleren</Button>
                <Button type="submit" className="flex-1 md:flex-none">
                  {client ? 'Record Bijwerken' : 'Account Aanmaken'}
                </Button>
              </div>
            </div>
        </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

