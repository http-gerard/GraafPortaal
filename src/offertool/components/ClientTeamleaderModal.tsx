import { openTeamleaderAuth } from '../../lib/apiAuth';
import React, { useState, useEffect } from 'react';
import { ClientInfo } from '../types';
import { splitAddress } from '../utils/quote';
import { supabase } from '../../lib/supabase';
import { 
  Building2, 
  Search, 
  X, 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  Database,
  PlusCircle,
  FileText,
  AlertCircle,
  ExternalLink,
  Briefcase
} from 'lucide-react';

interface ClientTeamleaderModalProps {
  isOpen: boolean;
  onClose: () => void;
  client?: ClientInfo;
  onUpdateClient?: (client: ClientInfo) => void;
  mode?: 'edit_client' | 'new_quote';
  onCreateNewQuote?: (title: string, client: ClientInfo) => void;
}

export const ClientTeamleaderModal: React.FC<ClientTeamleaderModalProps> = ({
  isOpen,
  onClose,
  client,
  onUpdateClient,
  mode = 'edit_client',
  onCreateNewQuote
}) => {
  const [sourceTab, setSourceTab] = useState<'teamleader' | 'database' | 'manual'>('teamleader');
  const [step, setStep] = useState<'select_company' | 'select_contact'>('select_company');
  const [quoteTitle, setQuoteTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Data states
  const [companies, setCompanies] = useState<any[]>([]);
  const [dbClients, setDbClients] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  
  // Status states
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<any | null>(null);

  // Manual client form state
  const [manualForm, setManualForm] = useState({
    companyName: client?.companyName || '',
    contactPerson: client?.contactPerson || '',
    jobTitle: client?.jobTitle || '',
    email: client?.email || '',
    phone: client?.phone || '',
    vatNumber: client?.vatNumber || '',
    address: client?.address || '',
    postalCode: client?.postalCode || '',
    city: client?.city || '',
    country: client?.country || 'België'
  });

  const fetchTeamleaderCompanies = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/teamleader/companies');
      const data = await res.json();
      if (data && data.success && Array.isArray(data.data)) {
        setCompanies(data.data);
        setSyncMessage(`Live CRM gesynchroniseerd (${data.data.length} bedrijven)`);
      } else if (data && data.error) {
        setErrorMessage(`Teamleader melding: ${data.error}`);
      } else if (data && Array.isArray(data.data)) {
        setCompanies(data.data);
      }
    } catch (err: any) {
      console.error('Fout bij ophalen Teamleader bedrijven:', err);
      setErrorMessage('Kon geen verbinding maken met Teamleader API. Controleer of de server actief is.');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchDbClients = async () => {
    try {
      const [{ data }, { data: people }] = await Promise.all([
        supabase.from('clients').select('*').order('name'),
        supabase.from('client_contacts').select('id, client_id, name, email, phone, role').order('created_at'),
      ]);
      if (data) {
        setDbClients(data.map(c => {
          const own = (people || []).filter(p => p.client_id === c.id);
          return { ...c, contactPerson: own.find(p => p.id === c.contact_person_id) || own.find(p => p.email) || own[0] };
        }));
      }
    } catch (e) {
      console.error('Fout bij ophalen database klanten:', e);
    }
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    setErrorMessage(null);
    try {
      // 1. Fetch live from Teamleader API
      const res = await fetch('/api/teamleader/companies');
      const data = await res.json();
      if (data && data.success && Array.isArray(data.data)) {
        setCompanies(data.data);
        setSyncMessage(`Succesvol gesynchroniseerd! (${data.data.length} bedrijven)`);
        setTimeout(() => setSyncMessage(null), 4000);
      } else if (data && data.error) {
        setErrorMessage(data.error);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Fout bij synchroniseren');
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setStep('select_company');
      setQuoteTitle(mode === 'new_quote' ? '' : (client?.companyName ? `Offerte voor ${client.companyName}` : ''));
      setSelectedCompany(null);
      setSearchQuery('');
      setErrorMessage(null);
      
      // Auto-sync Teamleader and Supabase clients automatically on modal open
      fetchTeamleaderCompanies();
      fetchDbClients();

      if (client) {
        setManualForm({
          companyName: client.companyName || '',
          contactPerson: client.contactPerson || '',
          jobTitle: client.jobTitle || '',
          email: client.email || '',
          phone: client.phone || '',
          vatNumber: client.vatNumber || '',
          address: client.address || '',
          postalCode: client.postalCode || '',
          city: client.city || '',
          country: client.country || 'België'
        });
      }
    }
  }, [isOpen, mode]);

  // When a company is selected, load its contacts from Teamleader
  useEffect(() => {
    if (step === 'select_contact' && selectedCompany && selectedCompany.id) {
      setIsLoading(true);
      fetch(`/api/teamleader/contacts?company_id=${selectedCompany.id}`)
        .then(res => res.json())
        .then(data => {
          if (data && data.data && Array.isArray(data.data)) {
            setContacts(data.data);
          } else {
            setContacts([]);
          }
        })
        .catch((e) => {
          console.error(e);
          setContacts([]);
        })
        .finally(() => setIsLoading(false));
    }
  }, [step, selectedCompany]);

  if (!isOpen) return null;

  const handleSelectCompany = (comp: any) => {
    setSelectedCompany(comp);
    setStep('select_contact');
  };

  const handleSelectDbClient = (dbClient: any) => {
    const updatedClient: ClientInfo = {
      companyName: dbClient.name || '',
      contactPerson: dbClient.contactPerson?.name || '',
      jobTitle: dbClient.contactPerson?.role || '',
      email: dbClient.contactPerson?.email || '',
      phone: dbClient.contactPerson?.phone || '',
      vatNumber: dbClient.vat_number || '',
      ...splitAddress(dbClient.address),
      teamleaderId: dbClient.id
    };

    finishSelection(updatedClient);
  };

  const handleSelectContact = (contact: any | null) => {
    if (!selectedCompany) return;

    const contactName = contact 
      ? `${contact.first_name || ''} ${contact.last_name || ''}`.trim() 
      : '';

    const contactEmail = (contact && contact.emails && contact.emails.length > 0 && contact.emails[0].email) ||
      (selectedCompany.emails && selectedCompany.emails.length > 0 && selectedCompany.emails[0].email) || '';

    const contactPhone = (contact && contact.telephones && contact.telephones.length > 0 && contact.telephones[0].number) ||
      (selectedCompany.telephones && selectedCompany.telephones.length > 0 && selectedCompany.telephones[0].number) || '';

    const contactJobTitle = contact?.primary_address?.job_title || contact?.salutation || '';

    const updatedClient: ClientInfo = {
      companyName: selectedCompany.name || '',
      contactPerson: contactName,
      jobTitle: contactJobTitle,
      email: contactEmail,
      phone: contactPhone,
      vatNumber: selectedCompany.vat_number || selectedCompany.national_identification_number || '',
      address: selectedCompany.primary_address ? selectedCompany.primary_address.line_1 || '' : '',
      postalCode: selectedCompany.primary_address ? selectedCompany.primary_address.postal_code || '' : '',
      city: selectedCompany.primary_address ? selectedCompany.primary_address.city || '' : '',
      country: selectedCompany.primary_address ? selectedCompany.primary_address.country || 'België' : 'België',
      teamleaderId: selectedCompany.id
    };

    finishSelection(updatedClient);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.companyName.trim()) return;

    const updatedClient: ClientInfo = {
      companyName: manualForm.companyName.trim(),
      contactPerson: manualForm.contactPerson.trim(),
      jobTitle: manualForm.jobTitle.trim(),
      email: manualForm.email.trim(),
      phone: manualForm.phone.trim(),
      vatNumber: manualForm.vatNumber.trim(),
      address: manualForm.address.trim(),
      postalCode: manualForm.postalCode.trim(),
      city: manualForm.city.trim(),
      country: manualForm.country.trim() || 'België'
    };

    finishSelection(updatedClient);
  };

  const finishSelection = (finalClient: ClientInfo) => {
    const finalTitle = quoteTitle.trim() || `Offerte voor ${finalClient.companyName}`;
    if (mode === 'new_quote' && onCreateNewQuote) {
      onCreateNewQuote(finalTitle, finalClient);
    } else if (onUpdateClient) {
      onUpdateClient(finalClient);
    }
    onClose();
  };

  // Filter companies from Teamleader
  const filteredTeamleaderCompanies = companies.filter(comp => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const name = (comp.name || '').toLowerCase();
    const city = (comp.primary_address?.city || '').toLowerCase();
    const line1 = (comp.primary_address?.line_1 || '').toLowerCase();
    const vat = (comp.vat_number || '').toLowerCase();
    const email = (comp.emails?.[0]?.email || '').toLowerCase();
    return name.includes(q) || city.includes(q) || line1.includes(q) || vat.includes(q) || email.includes(q);
  });

  // Filter local Supabase clients
  const filteredDbClients = dbClients.filter(client => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const name = (client.name || '').toLowerCase();
    const industry = (client.industry || '').toLowerCase();
    const address = (client.address || '').toLowerCase();
    return name.includes(q) || industry.includes(q) || address.includes(q);
  });

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/50 animate-in fade-in duration-200" onClick={onClose} />
      
      <div className="relative w-full max-w-3xl bg-white rounded-card shadow-overlay overflow-hidden flex flex-col max-h-[90vh] border border-line animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-line flex items-center justify-between bg-white z-10 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-control bg-selected flex items-center justify-center text-ink shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-semibold text-ink leading-none">
                  {mode === 'new_quote' ? 'Nieuwe Offerte Aanmaken' : 'Klant Kennisbank & CRM'}
                </h3>
                {companies.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold bg-success-soft text-success border border-success/25">
                    <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                    Live Teamleader ({companies.length})
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-ink-muted mt-1">
                {step === 'select_contact' 
                  ? `Selecteer een contactpersoon van ${selectedCompany?.name}` 
                  : 'Koppel live CRM bedrijfsgegevens direct aan deze offerte'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {step === 'select_company' && sourceTab === 'teamleader' && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing || isLoading}
                title="Synchroniseer live met Teamleader"
                className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control border border-line bg-white hover:bg-hover text-ink-muted text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-ink ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncen...' : 'Sync Nu'}</span>
              </button>
            )}
            <button 
              onClick={onClose} 
              className="p-2 text-ink-subtle hover:text-ink-muted hover:bg-selected rounded-control transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sync or Error Feedback Bar */}
        {syncMessage && (
          <div className="bg-success-soft border-b border-success/25 px-6 py-2 flex items-center gap-2 text-xs font-semibold text-success">
            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
            <span>{syncMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="bg-warning-soft border-b border-warning/25 px-6 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-warning">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-warning shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
                  type="button"
                  onClick={openTeamleaderAuth}
              className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:underline"
            >
              Koppel Teamleader <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto bg-canvas p-6 space-y-5">

          {/* Project Title Input (Always prominent in new_quote mode) */}
          {mode === 'new_quote' && step === 'select_company' && (
            <div className="bg-white border border-line rounded-card p-4">
              <label className="block text-xs font-semibold text-ink-muted mb-2 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-ink" />
                Project / Offerte Titel
              </label>
              <input
                type="text"
                autoFocus
                placeholder="Bijv. Maatwerk Website, Webshop & Branding 2026"
                value={quoteTitle}
                onChange={(e) => setQuoteTitle(e.target.value)}
                className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>
          )}

          {/* Step 1: Select Company */}
          {step === 'select_company' && (
            <div className="space-y-4">
              {/* Source Tabs */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center p-1 bg-selected rounded-control">
                  <button
                    type="button"
                    onClick={() => setSourceTab('teamleader')}
                    className={`flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
                      sourceTab === 'teamleader' 
                        ? 'bg-selected text-ink' 
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Teamleader CRM</span>
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-md text-xs bg-hover text-ink-muted">
                      {companies.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSourceTab('database')}
                    className={`flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
                      sourceTab === 'database' 
                        ? 'bg-selected text-ink' 
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Database Klanten</span>
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-md text-xs bg-hover text-ink-muted">
                      {dbClients.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSourceTab('manual')}
                    className={`flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
                      sourceTab === 'manual' 
                        ? 'bg-selected text-ink' 
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Handmatig Invoeren</span>
                  </button>
                </div>

                <div className="text-xs font-semibold text-ink-muted">
                  {sourceTab === 'teamleader' ? 'Direct gesynchroniseerd met Focus CRM' : sourceTab === 'database' ? 'Klanten in Supabase' : 'Directe lead invoer'}
                </div>
              </div>

              {/* Search Bar for Teamleader or Database Tab */}
              {sourceTab !== 'manual' && (
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-subtle" />
                  <input
                    type="text"
                    placeholder={sourceTab === 'teamleader' ? "Zoek op bedrijfsnaam, stad, BTW-nummer of adres..." : "Zoek in database klanten..."}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-control pl-10 pr-4 min-h-11 py-1.5 sm:min-h-9 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-subtle hover:text-ink-muted"
                    >
                      Wis
                    </button>
                  )}
                </div>
              )}

              {/* Teamleader List */}
              {sourceTab === 'teamleader' && (
                <div>
                  {isLoading ? (
                    <div className="py-12 text-center bg-white rounded-card border border-line">
                      <RefreshCw className="w-6 h-6 text-ink animate-spin mx-auto mb-2" />
                      <div className="text-xs font-semibold text-ink-muted">Bedrijven synchroniseren uit Teamleader...</div>
                      <p className="text-xs text-ink-subtle mt-1">Live verbinding wordt opgebouwd</p>
                    </div>
                  ) : filteredTeamleaderCompanies.length > 0 ? (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      {filteredTeamleaderCompanies.map(comp => (
                        <div
                          key={comp.id}
                          onClick={() => handleSelectCompany(comp)}
                          className="p-3.5 bg-white border border-line hover:border-ink hover:bg-hover rounded-card cursor-pointer transition-colors duration-150 flex items-center justify-between group"
                        >
                          <div className="min-w-0 flex-1 pr-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-ink text-xs truncate group-hover:text-ink transition-colors">
                                {comp.name}
                              </span>
                              {comp.vat_number && (
                                <span className="text-xs font-semibold text-ink-muted bg-hover px-1.5 py-0.5 rounded-md border border-line">
                                  {comp.vat_number}
                                </span>
                              )}
                            </div>
                            
                            <div className="flex items-center gap-3 text-xs text-ink-muted mt-1.5 flex-wrap">
                              {(comp.primary_address?.city || comp.primary_address?.country) && (
                                <span className="flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-ink-subtle" />
                                  {comp.primary_address?.line_1 ? `${comp.primary_address.line_1}, ` : ''}
                                  {comp.primary_address?.city || ''} {comp.primary_address?.country ? `(${comp.primary_address.country})` : ''}
                                </span>
                              )}
                              {comp.emails && comp.emails.length > 0 && (
                                <span className="flex items-center gap-1">
                                  <Mail className="w-3 h-3 text-ink-subtle" />
                                  {comp.emails[0].email}
                                </span>
                              )}
                              {comp.telephones && comp.telephones.length > 0 && (
                                <span className="flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-ink-subtle" />
                                  {comp.telephones[0].number}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-semibold text-ink opacity-0 group-hover:opacity-100 transition-opacity hidden sm:inline">
                              Kiezen
                            </span>
                            <div className="w-7 h-7 rounded-control bg-hover group-hover:bg-ink group-hover:text-white text-ink-subtle flex items-center justify-center transition-colors">
                              <ArrowRight className="w-3.5 h-3.5" />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-12 text-center bg-white rounded-card border border-line">
                      <Building2 className="w-8 h-8 text-ink-subtle mx-auto mb-2" />
                      <div className="text-xs font-semibold text-ink-muted">Geen bedrijven gevonden in Teamleader</div>
                      <p className="text-xs text-ink-subtle mt-1">
                        {searchQuery ? `Geen resultaten voor "${searchQuery}"` : 'Controleer of uw Teamleader account is gekoppeld.'}
                      </p>
                      <div className="mt-4 flex items-center justify-center gap-2">
                        <button
                          onClick={handleManualSync}
                          className="px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-ink text-white text-sm font-medium rounded-control hover:bg-ink/85 transition-colors cursor-pointer"
                        >
                          Opnieuw laden
                        </button>
                        <button
                          onClick={() => setSourceTab('manual')}
                          className="px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-hover text-ink-muted text-sm font-medium rounded-control hover:bg-line-strong transition-colors cursor-pointer"
                        >
                          Handmatig invoeren
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Database Clients List */}
              {sourceTab === 'database' && (
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {filteredDbClients.length > 0 ? (
                    filteredDbClients.map(c => (
                      <div
                        key={c.id}
                        onClick={() => handleSelectDbClient(c)}
                        className="p-3.5 bg-white border border-line hover:border-ink hover:bg-hover rounded-card cursor-pointer transition-colors flex items-center justify-between group"
                      >
                        <div>
                          <div className="font-semibold text-ink text-xs group-hover:text-ink transition-colors">{c.name}</div>
                          <div className="flex items-center gap-3 text-xs text-ink-muted mt-1">
                            <span>{c.industry || 'Klant'}</span>
                            {c.address && <span>• {c.address}</span>}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-ink-subtle group-hover:text-ink group-hover:translate-x-0.5 transition-colors" />
                      </div>
                    ))
                  ) : (
                    <div className="py-10 text-center bg-white rounded-card border border-line text-xs text-ink-muted">
                      Geen database klanten gevonden.
                    </div>
                  )}
                </div>
              )}

              {/* Manual Form */}
              {sourceTab === 'manual' && (
                <form onSubmit={handleManualSubmit} className="bg-white rounded-card border border-line p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1 md:col-span-2">
                      <label className="text-xs font-semibold text-ink-muted">Bedrijfsnaam *</label>
                      <input
                        type="text"
                        required
                        placeholder="Bijv. Acme Corporation BV"
                        value={manualForm.companyName}
                        onChange={(e) => setManualForm({ ...manualForm, companyName: e.target.value })}
                        className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-ink-muted">Contactpersoon</label>
                      <input
                        type="text"
                        placeholder="Bijv. Jan Janssen"
                        value={manualForm.contactPerson}
                        onChange={(e) => setManualForm({ ...manualForm, contactPerson: e.target.value })}
                        className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-ink-muted">Functietitel</label>
                      <input
                        type="text"
                        placeholder="Bijv. Marketing Manager"
                        value={manualForm.jobTitle}
                        onChange={(e) => setManualForm({ ...manualForm, jobTitle: e.target.value })}
                        className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-ink-muted">E-mailadres</label>
                      <input
                        type="email"
                        placeholder="jan@acme.be"
                        value={manualForm.email}
                        onChange={(e) => setManualForm({ ...manualForm, email: e.target.value })}
                        className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-ink-muted">Telefoonnummer</label>
                      <input
                        type="tel"
                        placeholder="+32 456 78 90 12"
                        value={manualForm.phone}
                        onChange={(e) => setManualForm({ ...manualForm, phone: e.target.value })}
                        className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-ink-muted">BTW-nummer</label>
                      <input
                        type="text"
                        placeholder="BE 0123.456.789"
                        value={manualForm.vatNumber}
                        onChange={(e) => setManualForm({ ...manualForm, vatNumber: e.target.value })}
                        className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-ink-muted">Adres & Huisnummer</label>
                      <input
                        type="text"
                        placeholder="Kerkstraat 12"
                        value={manualForm.address}
                        onChange={(e) => setManualForm({ ...manualForm, address: e.target.value })}
                        className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-ink-muted">Postcode & Gemeente</label>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="2800"
                          value={manualForm.postalCode}
                          onChange={(e) => setManualForm({ ...manualForm, postalCode: e.target.value })}
                          className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        />
                        <input
                          type="text"
                          placeholder="Mechelen"
                          value={manualForm.city}
                          onChange={(e) => setManualForm({ ...manualForm, city: e.target.value })}
                          className="col-span-2 w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-3 border-t border-line">
                    <button
                      type="submit"
                      disabled={!manualForm.companyName.trim()}
                      className="px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-ink hover:bg-ink/85 text-white text-sm font-medium rounded-control transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {mode === 'new_quote' ? 'Offerte Aanmaken met Deze Klant' : 'Klant Opslaan'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Step 2: Select Contact Person */}
          {step === 'select_contact' && selectedCompany && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button 
                  type="button"
                  onClick={() => setStep('select_company')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Terug naar bedrijven
                </button>

                <div className="text-xs font-semibold text-ink bg-selected px-2.5 py-1 rounded-md">
                  {selectedCompany.name}
                </div>
              </div>

              <div className="bg-white rounded-card border border-line p-4">
                <h4 className="text-xs font-semibold text-ink mb-3">
                  Kies een contactpersoon
                </h4>

                {isLoading ? (
                  <div className="py-8 text-center text-xs font-semibold text-ink-muted">
                    <RefreshCw className="w-5 h-5 text-ink animate-spin mx-auto mb-2" />
                    Contactpersonen ophalen uit Teamleader...
                  </div>
                ) : (
                  <div className="space-y-2">
                    {contacts.map(contact => (
                      <div
                        key={contact.id}
                        onClick={() => handleSelectContact(contact)}
                        className="p-3.5 bg-canvas border border-line hover:border-ink hover:bg-white rounded-card cursor-pointer transition-colors flex flex-col gap-1.5 group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-ink text-xs group-hover:text-ink transition-colors">
                            {contact.first_name} {contact.last_name}
                          </span>
                          <span className="text-xs font-semibold text-ink opacity-0 group-hover:opacity-100 transition-opacity">
                            Selecteer
                          </span>
                        </div>

                        <div className="flex items-center gap-4 text-xs text-ink-muted flex-wrap">
                          {contact.emails && contact.emails.length > 0 && (
                            <span className="flex items-center gap-1">
                              <Mail className="w-3 h-3 text-ink-subtle" />
                              {contact.emails[0].email}
                            </span>
                          )}
                          {contact.telephones && contact.telephones.length > 0 && (
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3 text-ink-subtle" />
                              {contact.telephones[0].number}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Generic / No specific contact option */}
                    <div
                      onClick={() => handleSelectContact(null)}
                      className="p-3.5 bg-white border border-dashed border-line-strong hover:border-ink hover:bg-selected rounded-card cursor-pointer transition-colors flex items-center justify-center gap-2 text-xs font-semibold text-ink-muted hover:text-ink"
                    >
                      <User className="w-4 h-4 text-ink-subtle" />
                      <span>Geen specifieke contactpersoon (Algemeen / Beste klant)</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
