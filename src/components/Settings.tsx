import { openTeamleaderAuth } from '../lib/apiAuth';
import * as React from 'react';
import { supabase } from '../lib/supabase';
import { 
  User, 
  Bell, 
  Lock, 
  Shield, 
  Mail, 
  Smartphone,
  ChevronRight,
  Check,
  Users,
  Building2,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  Layers,
  Trash2
} from 'lucide-react';
import { Card, Button } from './UI';
import { cn } from '../lib/utils';
import { motion } from 'motion/react';
import { TeamMembers } from './TeamMembers';
import { AiSettingsCard } from './AiSettingsCard';
import { OneDriveSettingsCard } from './OneDriveSettingsCard';
import { GranolaSettingsCard } from './GranolaSettingsCard';
import { BufferSettingsCard } from './BufferSettingsCard';
import { AccountManager } from './AccountManager';
import {
  DEFAULT_INVITE_BODY,
  DEFAULT_INVITE_SUBJECT, withoutOldInviteClosing,
  DEFAULT_QUOTE_BODY,
  DEFAULT_QUOTE_SUBJECT,
  DEFAULT_SIGNATURES,
  getSignatures,
  MailSignature,
  renderSignature,
} from '../lib/emailTemplate';

const SETTINGS_TABS = [
  { id: 'profile', label: 'Profiel', icon: User },
  { id: 'team', label: 'Mijn Team', icon: Users },
  { id: 'notifications', label: 'Meldingen', icon: Bell },
  { id: 'security', label: 'Beveiliging', icon: Lock },
  { id: 'emails', label: 'E-mail Sjablonen', icon: Mail },
  { id: 'timelines', label: 'Tijdlijn Sjablonen', icon: Layers },
];

export const Settings = ({ viewMode = 'agency' }: { viewMode?: 'agency' | 'client' }) => {
  const [activeTab, setActiveTab] = React.useState('profile');
  const [profileName, setProfileName] = React.useState('');
  const [profileEmail, setProfileEmail] = React.useState('');
  const [profilePhone, setProfilePhone] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [icsUrl, setIcsUrl] = React.useState('');
  // Email Templates State
  const defaultTemplates = {
    quote_invite: { subject: DEFAULT_QUOTE_SUBJECT, body: DEFAULT_QUOTE_BODY },
    quote_reminder: { subject: 'Heb je ons voorstel goed ontvangen?', body: 'Hoi {klantnaam},\n\nEven een kort berichtje om te checken of je alles goed hebt ontvangen.\nMocht je vragen hebben over {offerte_nummer}, dan plannen we graag een call in.\n\nPortaal: {portaal_link}' },
    portal_invite: { subject: DEFAULT_INVITE_SUBJECT, body: DEFAULT_INVITE_BODY },
    feedback_request: { subject: 'We horen graag jouw mening', body: 'Hoi {klantnaam},\n\nWe hebben nieuwe updates of documenten voor je klaargezet in het portaal.\nZou je hier even naar willen kijken en ons van feedback voorzien?\n\n{portaal_link}' },
    internal_signed: { subject: '🎉 Offerte Getekend: {bedrijfsnaam}', body: 'Hoera!\n\nDe offerte {offerte_nummer} is zojuist digitaal ondertekend door {klantnaam} van {bedrijfsnaam}.\n\nBekijk de details in het systeem.' },
    internal_viewed: { subject: '👀 Offerte Bekeken: {bedrijfsnaam}', body: 'Klant {klantnaam} is op dit moment de offerte {offerte_nummer} aan het bekijken.\n\nDit is een goed moment voor sales om stand-by te staan!' },
    internal_feedback: { subject: '💬 Nieuwe reactie van {bedrijfsnaam}', body: '{klantnaam} heeft zojuist een reactie of vraag achtergelaten in het portaal.\n\nLog in om deze direct te beantwoorden.' },
  };

  const [templates, setTemplates] = React.useState(defaultTemplates);
  const [signatures, setSignatures] = React.useState<MailSignature[]>(DEFAULT_SIGNATURES);
  const [activeEmailTab, setActiveEmailTab] = React.useState('quote_invite');

  // Timeline Templates State
  const defaultTimelineTemplates = {
    website: [
      { id: "p-web-1", phaseNumber: 1, title: 'Discovery & Design', duration: 'Week 1 - 2', description: 'Onderzoek, wireframing en het opmaken van het visuele design.', deliverables: ['Sitemap', 'Wireframes', 'Design Mockups'] },
      { id: "p-web-2", phaseNumber: 2, title: 'Development', duration: 'Week 3 - 5', description: 'Programmeren van de website en koppelen van CMS.', deliverables: ['Testlink', 'CMS Oplevering'] },
      { id: "p-web-3", phaseNumber: 3, title: 'Testing & Content', duration: 'Week 6', description: 'Vullen van de website en uitvoerig testen op mobiel/desktop.', deliverables: ['Ingevulde pagina\'s', 'QA Rapport'] },
      { id: "p-web-4", phaseNumber: 4, title: 'Go-Live & Opleiding', duration: 'Week 7', description: 'Lancering van de website en training voor het beheer.', deliverables: ['Live Website', 'Opleiding'] },
    ],
    marketing: [
      { id: "p-mark-1", phaseNumber: 1, title: 'Strategie & Onderzoek', duration: 'Week 1 - 2', description: 'Analyse van de doelgroep en opzet van de marketingstrategie.', deliverables: ['Strategiedocument', 'Kanaalkeuze'] },
      { id: "p-mark-2", phaseNumber: 2, title: 'Setup & Creatie', duration: 'Week 3 - 4', description: 'Aanmaken van accounts en ontwerpen van advertenties.', deliverables: ['Ad Creatives', 'Campagne Setup'] },
      { id: "p-mark-3", phaseNumber: 3, title: 'Lancering', duration: 'Week 5', description: 'Live zetten van de eerste campagnes.', deliverables: ['Live Campagnes'] },
      { id: "p-mark-4", phaseNumber: 4, title: 'Optimalisatie', duration: 'Doorlopend', description: 'Monitoren en bijsturen van de campagnes voor maximaal resultaat.', deliverables: ['Maandelijkse Rapportage'] },
    ],
    branding: [
      { id: "p-brand-1", phaseNumber: 1, title: 'Brand Discovery', duration: 'Week 1 - 2', description: 'Workshops en bepalen van de merkidentiteit.', deliverables: ['Brand Strategie'] },
      { id: "p-brand-2", phaseNumber: 2, title: 'Concept Creatie', duration: 'Week 3 - 4', description: 'Ontwerpen van logo en visuele stijl.', deliverables: ['Logo Concepten', 'Kleurpalet'] },
      { id: "p-brand-3", phaseNumber: 3, title: 'Uitwerking', duration: 'Week 5 - 6', description: 'Uitwerken van huisstijl over alle dragers.', deliverables: ['Brandbook', 'Visitekaartjes'] },
      { id: "p-brand-4", phaseNumber: 4, title: 'Oplevering', duration: 'Week 7', description: 'Overdracht van alle bronbestanden.', deliverables: ['Source Files'] },
    ]
  };
  const [timelineTemplates, setTimelineTemplates] = React.useState(defaultTimelineTemplates);
  const [activeTimelineTab, setActiveTimelineTab] = React.useState('website');

  
  // Teamleader Integration State
  const [tlStatus, setTlStatus] = React.useState<{ connected: boolean; count?: number }>({ connected: false });
  const [tlSyncing, setTlSyncing] = React.useState(false);
  const [tlSyncMsg, setTlSyncMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setProfileEmail(session.user.email || '');
        const metaName = session.user.user_metadata?.full_name || session.user.user_metadata?.name;
        if (metaName) setProfileName(metaName);
        if (session.user.user_metadata?.phone) setProfilePhone(session.user.user_metadata.phone);
        if (!metaName && session.user.email) {
          const emailName = session.user.email.split('@')[0];
          setProfileName(emailName.charAt(0).toUpperCase() + emailName.slice(1));
        }
      }
    });

    // De instellingen van Studio Graaf zijn er niet voor klanten
    if (viewMode === 'client') return;

    fetch('/api/settings')
      .then(res => res.json())
      .then(data => {
        if (data.settings?.outlook_ics_url) setIcsUrl(data.settings.outlook_ics_url);
        const savedTemplates = data.settings?.graaf_email_templates;
        if (savedTemplates) {
          setTemplates(prev => {
            const next = { ...prev, ...savedTemplates };
            return { ...next, portal_invite: { ...next.portal_invite, body: withoutOldInviteClosing(next.portal_invite.body || '') } };
          });
        }
        setSignatures(getSignatures(data.settings));
        if (data.settings?.graaf_timeline_templates) setTimelineTemplates(data.settings.graaf_timeline_templates);
      })
      .catch(console.error);

    // Check Teamleader status and count
    fetch('/api/teamleader/companies')
      .then(res => res.json())
      .then(data => {
        if (data && data.success && Array.isArray(data.data)) {
          setTlStatus({ connected: true, count: data.data.length });
        } else {
          setTlStatus({ connected: false });
        }
      })
      .catch(() => setTlStatus({ connected: false }));
  }, []);

  const handleSyncTeamleaderToDb = async () => {
    setTlSyncing(true);
    setTlSyncMsg(null);
    try {
      const res = await fetch('/api/sync/teamleader', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setTlSyncMsg(data.message || 'Succesvol gesynchroniseerd!');
        setTlStatus({ connected: true, count: data.count });
      } else {
        setTlSyncMsg('Fout: ' + (data.error || 'Onbekend'));
      }
    } catch (e: any) {
      setTlSyncMsg('Fout: ' + e.message);
    } finally {
      setTlSyncing(false);
      setTimeout(() => setTlSyncMsg(null), 5000);
    }
  };

  
  const updateTemplate = (key: string, field: 'subject' | 'body', value: string) => {
    setTemplates(prev => ({ ...prev, [key]: { ...prev[key], [field]: value } }));
  };

  const [isSaving, setIsSaving] = React.useState(false);
  const [showSuccess, setShowSuccess] = React.useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Update profile name in Supabase Auth
      if (profileName || profilePhone !== undefined) {
        await supabase.auth.updateUser({
          data: { full_name: profileName, name: profileName, phone: profilePhone }
        });
        window.dispatchEvent(new Event('profileUpdated'));
      }
      
      if (newPassword) {
        if (newPassword !== confirmPassword) {
          alert("Nieuwe wachtwoorden komen niet overeen!");
          setIsSaving(false);
          return;
        }
        const { error: pwError } = await supabase.auth.updateUser({ password: newPassword });
        if (pwError) {
          alert("Fout bij updaten wachtwoord: " + pwError.message);
          setIsSaving(false);
          return;
        }
        setNewPassword('');
        setConfirmPassword('');
      }

      if (viewMode === 'agency') await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          outlook_ics_url: icsUrl, 
          graaf_email_templates: templates,
          graaf_mail_signatures: signatures,
          graaf_timeline_templates: timelineTemplates
        })
      });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch(e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink mb-2">Instellingen</h1>
          <p className="text-ink-muted text-sm">{viewMode === 'client' ? 'Uw gegevens en wachtwoord.' : 'Beheer uw accountvoorkeuren en applicatie-instellingen.'}</p>
        </div>
        <div className="flex gap-3">
          {showSuccess && (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2 px-4 py-2 rounded-card bg-success-soft text-success text-xs font-semibold border border-success/25"
            >
              <Check size={16} />
              Wijzigingen opgeslagen
            </motion.div>
          )}
          <Button 
            variant="primary" 
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? "Opslaan..." : "Opslaan"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6">
        {/* Sidebar Nav */}
        <aside className="space-y-1">
          {SETTINGS_TABS.filter(t => viewMode === 'agency' || ['profile', 'security'].includes(t.id)).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "w-full flex items-center gap-3 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors duration-200",
                activeTab === tab.id 
                  ? "bg-selected text-ink" 
                  : "text-ink-muted hover:bg-hover hover:text-ink"
              )}
            >
              <tab.icon size={18} />
              {tab.label}
              {activeTab === tab.id && <ChevronRight size={14} className="ml-auto opacity-50" />}
            </button>
          ))}
        </aside>

        {/* Content Area */}
        <div className="space-y-6">
          {activeTab === 'profile' && (
            <>
            <Card className="p-6">
              <h2 className="text-base font-semibold text-ink mb-6">Persoonlijke Gegevens</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs font-semibold text-ink-subtle">Volledige Naam</label>
                  <input 
                    type="text" 
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs font-semibold text-ink-subtle">E-mailadres</label>
                  <div className="relative">
                    <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
                    <input 
                      type="email" 
                      value={profileEmail}
                      disabled
                      title="Je e-mailadres is gekoppeld aan je account en kan hier niet worden gewijzigd"
                      className="w-full pl-10 pr-3 min-h-11 py-1.5 sm:min-h-9 rounded-control text-ink-muted text-sm cursor-not-allowed border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    />
                  </div>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs font-semibold text-ink-subtle">Telefoonnummer</label>
                  <div className="relative">
                    <Smartphone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
                    <input 
                      type="tel"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      placeholder="+32 456 78 90 12"
                      className="w-full pl-10 pr-3 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    />
                  </div>
                </div>
              </div>
            </Card>
            
            {viewMode === 'agency' && (
            <>
            <Card className="p-6 mt-6">
              <h2 className="text-base font-semibold text-ink mb-6">Microsoft Outlook Koppeling</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-ink-muted mb-1">Agenda ICS (iCal) Link</label>
                  <input 
                    type="url" 
                    value={icsUrl}
                    onChange={(e) => setIcsUrl(e.target.value)}
                    placeholder="https://outlook.office365.com/owa/calendar/.../reachcalendar.ics"
                    className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                  <p className="text-xs text-ink-subtle mt-2">
                    Genereer deze link in Outlook via: Instellingen &gt; Agenda &gt; Gedeelde Agenda's &gt; Een agenda publiceren (Kies 'Kan alle details bekijken').
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-6 mt-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-control bg-selected flex items-center justify-center text-ink">
                    <Building2 size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-ink">Teamleader Focus CRM Koppeling</h2>
                    <p className="text-xs text-ink-muted">Synchroniseer klanten, contactpersonen en bedrijven automatisch met uw offertes.</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {tlStatus.connected ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-success-soft text-success border border-success/25">
                      <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
                      Gekoppeld ({tlStatus.count || 0} bedrijven)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-warning-soft text-warning border border-warning/25">
                      Niet gekoppeld
                    </span>
                  )}
                </div>
              </div>

              {tlSyncMsg && (
                <div className="mb-4 p-3 rounded-control bg-selected border border-line-strong text-xs font-semibold text-ink flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-ink" />
                  <span>{tlSyncMsg}</span>
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={openTeamleaderAuth}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium text-ink hover:bg-selected border border-line-strong transition-colors"
                >
                  <span>{tlStatus.connected ? 'Opnieuw Verifiëren / Inloggen' : 'Koppel Teamleader Focus'}</span>
                  <ExternalLink size={14} />
                </button>
                <span className="text-xs text-ink-subtle font-medium">
                  Teamleader bedrijven worden enkel op aanvraag opgehaald bij een nieuwe offerte of klantportaal (geen automatische bulk-sync).
                </span>
              </div>
            </Card>

            <OneDriveSettingsCard />
            <BufferSettingsCard />
            <GranolaSettingsCard />

            <AiSettingsCard />
            </>
          )}
            </>
          )}

          {activeTab === 'team' && (
            <div className="space-y-6">
              <div className="bg-white rounded-card border border-line p-6">
                <TeamMembers />
              </div>
              <AccountManager />
            </div>
          )}

          {activeTab === 'notifications' && (
            <Card className="p-6">
              <h2 className="text-base font-semibold text-ink mb-6">Meldingen Voorkeuren</h2>
              <div className="space-y-6">
                {[
                  { title: "E-mail Meldingen", desc: "Ontvang updates via e-mail bij belangrijke wijzigingen." },
                  { title: "Browser Meldingen", desc: "Toon real-time notificaties in uw browser." },
                  { title: "Ticket Updates", desc: "Melding krijgen wanneer een ticket status verandert." },
                  { title: "Project Deadlines", desc: "Waarschuwing wanneer een deadline naderbij komt." }
                ].map((item, i) => (
                  <div key={i} className="flex items-center justify-between pb-6 border-b border-line last:border-0 last:pb-0">
                    <div>
                      <h4 className="text-xs font-semibold text-ink mb-1">{item.title}</h4>
                      <p className="text-xs text-ink-muted">{item.desc}</p>
                    </div>
                    <div className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-ink/15 focus:ring-offset-2 bg-ink">
                      <span className="translate-x-5 pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white ring-0 transition duration-200 ease-in-out"></span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {activeTab === 'security' && (
            <Card className="p-6">
              <h2 className="text-base font-semibold text-ink mb-6">Account Beveiliging</h2>
              <div className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-3 p-4 rounded-card bg-warning-soft border border-warning/25">
                    <Shield className="text-warning" size={20} />
                    <div>
                      <p className="text-xs font-semibold text-warning">Twee-factor Authenticatie</p>
                      <p className="text-xs text-warning">Verhoog uw accountbeveiliging door 2FA in te schakelen.</p>
                    </div>
                    <Button variant="secondary" size="sm" className="ml-auto bg-white hover:bg-warning-soft">Inschakelen</Button>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-ink-subtle">Huidig Wachtwoord</label>
                    <input type="password" placeholder="••••••••" className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-ink-subtle text-sm cursor-not-allowed border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" disabled title="Niet nodig" />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-ink-subtle">Nieuw Wachtwoord</label>
                      <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="••••••••" className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-ink-subtle">Bevestig Wachtwoord</label>
                      <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="••••••••" className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" />
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          )}

                            
          {activeTab === 'timelines' && (
            <Card className="p-0 overflow-hidden flex flex-col md:flex-row min-h-[600px]">
              
              {/* Left sidebar: List of templates */}
              <div className="w-full md:w-1/3 bg-canvas border-r border-line flex flex-col">
                <div className="p-4 border-b border-line">
                  <h2 className="text-sm font-semibold text-ink">Tijdlijn Sjablonen</h2>
                </div>
                
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {[
                    { id: 'website', label: 'Website Project' },
                    { id: 'marketing', label: 'Marketing Traject' },
                    { id: 'branding', label: 'Branding & Identiteit' }
                  ].map(t => (
                    <button key={t.id} onClick={() => setActiveTimelineTab(t.id)} className={`w-full text-left px-3 py-2.5 rounded-control text-xs font-medium transition-colors ${activeTimelineTab === t.id ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-line-strong'}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Right side: Editor */}
              <div className="flex-1 p-6 bg-white flex flex-col overflow-y-auto">
                <div className="p-4 rounded-card bg-hover border border-line-strong mb-6 flex justify-between items-center">
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Pas hier de standaard fases, looptijden en deliverables aan.
                  </p>
                  <button 
                    onClick={() => {
                      const newPhases = [...(timelineTemplates[activeTimelineTab as keyof typeof timelineTemplates] || [])];
                      newPhases.push({ id: `p-${Date.now()}`, phaseNumber: newPhases.length + 1, title: 'Nieuwe Fase', duration: '', description: '', deliverables: [] });
                      setTimelineTemplates(prev => ({ ...prev, [activeTimelineTab]: newPhases }));
                    }}
                    className="px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-ink text-white rounded-control text-xs font-medium hover:bg-ink/85 transition-colors"
                  >
                    + Fase Toevoegen
                  </button>
                </div>

                <div className="space-y-6">
                  {(timelineTemplates[activeTimelineTab as keyof typeof timelineTemplates] || []).map((phase, index) => (
                    <div key={phase.id} className="p-4 bg-canvas border border-line rounded-card relative group">
                      <button 
                        onClick={() => {
                          const newPhases = (timelineTemplates[activeTimelineTab as keyof typeof timelineTemplates] || []).filter((_, i) => i !== index);
                          setTimelineTemplates(prev => ({ ...prev, [activeTimelineTab]: newPhases.map((p, i) => ({ ...p, phaseNumber: i + 1 })) }));
                        }}
                        className="absolute top-2 right-2 p-1.5 bg-white text-danger rounded-control border border-line md:opacity-0 md:group-hover:opacity-100 hover:bg-danger-soft transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>

                      <div className="flex items-center gap-2 mb-3">
                        <span className="w-6 h-6 rounded-md bg-selected text-ink flex items-center justify-center font-semibold text-xs">{index + 1}</span>
                        <input 
                          type="text" 
                          value={phase.title} 
                          onChange={(e) => {
                            const newPhases = [...timelineTemplates[activeTimelineTab as keyof typeof timelineTemplates]];
                            newPhases[index].title = e.target.value;
                            setTimelineTemplates(prev => ({ ...prev, [activeTimelineTab]: newPhases }));
                          }}
                          className="flex-1 min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" 
                          placeholder="Fase titel (bijv. Discovery & Design)"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3 ml-8">
                        <div>
                          <label className="text-xs font-semibold text-ink-subtle">Doorlooptijd</label>
                          <input 
                            type="text" 
                            value={phase.duration} 
                            onChange={(e) => {
                              const newPhases = [...timelineTemplates[activeTimelineTab as keyof typeof timelineTemplates]];
                              newPhases[index].duration = e.target.value;
                              setTimelineTemplates(prev => ({ ...prev, [activeTimelineTab]: newPhases }));
                            }}
                            className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" 
                            placeholder="bijv. Week 1 - 2"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-ink-subtle">Omschrijving</label>
                          <textarea 
                            value={phase.description} 
                            onChange={(e) => {
                              const newPhases = [...timelineTemplates[activeTimelineTab as keyof typeof timelineTemplates]];
                              newPhases[index].description = e.target.value;
                              setTimelineTemplates(prev => ({ ...prev, [activeTimelineTab]: newPhases }));
                            }}
                            className="w-full p-2 rounded-control text-sm text-ink resize-y border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" 
                            rows={2}
                          ></textarea>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-ink-subtle">Deliverables (komma gescheiden)</label>
                          <input 
                            type="text" 
                            value={phase.deliverables.join(', ')} 
                            onChange={(e) => {
                              const newPhases = [...timelineTemplates[activeTimelineTab as keyof typeof timelineTemplates]];
                              newPhases[index].deliverables = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                              setTimelineTemplates(prev => ({ ...prev, [activeTimelineTab]: newPhases }));
                            }}
                            className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" 
                            placeholder="Sitemap, Wireframes, ..."
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </Card>
          )}

          {activeTab === 'emails' && (
            <Card className="p-0 overflow-hidden flex flex-col md:flex-row min-h-[600px]">
              
              {/* Left sidebar: List of templates */}
              <div className="w-full md:w-1/3 bg-canvas border-r border-line flex flex-col">
                <div className="p-4 border-b border-line">
                  <h2 className="text-sm font-semibold text-ink">E-mail Sjablonen</h2>
                </div>
                
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  <div className="text-xs font-semibold text-ink-subtle px-3 py-2 mt-2">Naar de Klant</div>
                  {[
                    { id: 'quote_invite', label: 'Offerte Uitnodiging' },
                    { id: 'quote_reminder', label: 'Offerte Herinnering' },
                    { id: 'portal_invite', label: 'Portaal Uitnodiging' },
                    { id: 'feedback_request', label: 'Feedback Verzoek' }
                  ].map(t => (
                    <button key={t.id} onClick={() => setActiveEmailTab(t.id)} className={`w-full text-left px-3 py-2.5 rounded-control text-xs font-medium transition-colors ${activeEmailTab === t.id ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-line-strong'}`}>
                      {t.label}
                    </button>
                  ))}

                  <div className="text-xs font-semibold text-ink-subtle px-3 py-2 mt-4">Interne Meldingen (Naar Studio Graaf)</div>
                  {[
                    { id: 'internal_signed', label: 'Offerte getekend' },
                    { id: 'internal_viewed', label: 'Offerte bekeken' },
                    { id: 'internal_feedback', label: 'Nieuwe reactie' }
                  ].map(t => (
                    <button key={t.id} onClick={() => setActiveEmailTab(t.id)} className={`w-full text-left px-3 py-2.5 rounded-control text-xs font-medium transition-colors ${activeEmailTab === t.id ? 'bg-selected text-ink' : 'text-ink-muted hover:bg-line-strong'}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Right side: Editor */}
              <div className="flex-1 p-6 bg-white flex flex-col">
                <div className="p-4 rounded-card bg-hover border border-line-strong mb-6">
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Gebruik <strong className="text-ink">{'{klantnaam}'}</strong>, <strong className="text-ink">{'{bedrijfsnaam}'}</strong>, <strong className="text-ink">{'{portaal_link}'}</strong> of <strong className="text-ink">{'{offerte_nummer}'}</strong> om de mails te personaliseren.
                  </p>
                </div>

                <div className="space-y-4 flex-1">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink-subtle">Onderwerp</label>
                    <input 
                      type="text" 
                      value={templates[activeEmailTab].subject} 
                      onChange={(e) => updateTemplate(activeEmailTab, 'subject', e.target.value)} 
                      className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" 
                    />
                  </div>
                  <div className="space-y-1.5 h-full flex flex-col">
                    <label className="text-xs font-semibold text-ink-subtle">Bericht</label>
                    <textarea 
                      value={templates[activeEmailTab].body} 
                      onChange={(e) => updateTemplate(activeEmailTab, 'body', e.target.value)} 
                      className="w-full flex-1 min-h-[300px] p-4 rounded-control text-sm text-ink resize-none leading-relaxed border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    ></textarea>
                  </div>
                </div>
              </div>

            </Card>
          )}

          {activeTab === 'emails' && (
            <Card className="p-6 mt-6 space-y-5">
              <div>
                <h2 className="text-sm font-semibold text-ink">Mailhandtekeningen</h2>
                <p className="text-xs text-ink-muted mt-1">
                  Staan onder de offertemail. Herinneringen aan klanten krijgen de eerste handtekening.
                </p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 *:min-w-0">
                {signatures.map((signature, index) => (
                  <div key={index} className="space-y-3">
                    {([
                      ['name', 'Naam', 'text'],
                      ['role', 'Functie', 'text'],
                      ['phone', 'Telefoon', 'tel'],
                      ['email', 'E-mailadres', 'email'],
                    ] as const).map(([field, label, type]) => (
                      <div key={field} className="space-y-1.5">
                        <label htmlFor={`signature-${index}-${field}`} className="text-xs font-semibold text-ink-subtle">{label}</label>
                        <input
                          id={`signature-${index}-${field}`}
                          type={type}
                          value={signature[field]}
                          onChange={(e) =>
                            setSignatures((prev) => prev.map((s, i) => (i === index ? { ...s, [field]: e.target.value } : s)))
                          }
                          className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        />
                      </div>
                    ))}
                    <div
                      className="px-4 pb-4 rounded-card border border-line bg-white overflow-x-auto"
                      dangerouslySetInnerHTML={{ __html: renderSignature(signature) }}
                    />
                  </div>
                ))}
              </div>
            </Card>
          )}

        </div>
      </div>
    </div>
  );
};
