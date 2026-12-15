import React, { useState } from 'react';
import {
  Sparkles,
  X,
  Bot,
  FileText,
  ArrowRight,
  CheckCircle2,
  Layers,
  Building2,
  Euro,
  Zap,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { QuoteData, ServiceCategory, ServiceItem, TimelinePhase, TeamleaderCompany } from '../types';
import { DEFAULT_CATEGORIES, DEFAULT_SERVICES, DEFAULT_TIMELINE_PHASES } from '../data/defaultCatalog';

interface AiMeetingNotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onQuoteGenerated: (newQuote: QuoteData) => void;
}

const PRESET_MEETING_NOTES = [
  {
    title: 'E-commerce & Rebranding Bakkerij Vandeperre',
    tag: 'Webshop + Branding',
    notes: `Gesprek met Thomas Vandeperre (Zaakvoerder van Bakkerij Vandeperre BV te Leuven, BTW BE 0987.654.321, email: thomas@bakkerijvandeperre.be, tel: +32 479 11 22 33).
Huidige situatie:
- Oude website heeft geen bestelmogelijkheid, klanten bellen nog via telefoon voor taarten en ontbijtmanden op zondag.
- Willen een moderne webshop met online betaling (Bancontact/iDEAL via Mollie) en tijdslot-selectie voor afhalingen in 2 filialen (Leuven en Kessel-Lo).
- Nood aan circa 35 producten met varianten (maten taarten, aantal personen).
- Ook toe aan een modern en strak nieuw logo en huisstijl (logo, kleuren, typografie, visitekaartjes, e-mailhandtekening en verpakkingsstickers).
- Willen na lancering betrouwbare hosting met SSL en domeinnaam.
- Start voorzien begin volgende maand. Budgetindicatie ca. €6.500.`
  },
  {
    title: 'B2B Logistiek Portaal & API Integratie',
    tag: 'Web Applicatie',
    notes: `Intake meeting met Sophie De Graeve (Operations Director bij EuroTrans Logistics NV, Antwerpen, BTW BE 0412.334.889, email: s.degraeve@eurotrans.be).
Vraagstuk:
- Behoefte aan een beveiligd B2B klantenportaal waar transportklanten orders kunnen invoeren, vrachtbrieven downloaden en zendingen live volgen.
- Moet koppelen met hun bestaande Teamleader CRM en ERP database via REST API.
- Rollen- en rechtenbeheer nodig voor klanten vs. interne dispatchers.
- Inclusief maandelijks onderhoud, monitoring en SLA voor 99.9% uptime.
- Doel: verminderen van 60% telefonische statusvragen door klanten.`
  },
  {
    title: 'Nieuwe Website & Social Media Beheer',
    tag: 'Website + Social Media',
    notes: `Meeting met Dr. Michiel Peeters van Medisch Centrum Dijleland (Mechelen, contact: info@mcdijleland.be, tel: +32 15 20 30 40).
Wensen:
- Snelle, professionele nieuwe website (Home, Artsen/Specialisaties, Praktijkinfo, Tarieven, Contact).
- Online afsprakensysteem koppeling.
- Meertaligheid (Nederlands en Frans) wegens internationale patiënten.
- Maandelijks beheer van social media (Instagram & Facebook, 1 post per week) om tips en praktijknieuws te delen.
- Zorgeloze hosting met back-ups en support.`
  }
];

export const AiMeetingNotesModal: React.FC<AiMeetingNotesModalProps> = ({
  isOpen,
  onClose,
  onQuoteGenerated
}) => {
  const [notesInput, setNotesInput] = useState('');
  const [realCompanies, setRealCompanies] = useState<any[]>([]);

  React.useEffect(() => {
    if (isOpen) {
      fetch('/api/teamleader/companies')
        .then(res => res.json())
        .then(data => {
          if (data.data) {
            const mapped = data.data.map((c: any) => ({
              id: c.id,
              name: c.name,
              street: c.primary_address ? c.primary_address.line_1 || '' : '',
              city: c.primary_address ? c.primary_address.city || '' : '',
              country: c.primary_address ? c.primary_address.country || '' : '',
              zip: c.primary_address ? c.primary_address.postal_code || '' : '',
              email: c.emails && c.emails.length > 0 ? c.emails[0].email : '',
              phone: c.telephones && c.telephones.length > 0 ? c.telephones[0].number : '',
              website: c.website || '',
              vatNumber: c.vat_number || '',
              primaryContact: {
                name: 'Contactpersoon (TBD)',
                jobTitle: 'Onbekend',
                email: c.emails && c.emails.length > 0 ? c.emails[0].email : '',
                phone: c.telephones && c.telephones.length > 0 ? c.telephones[0].number : ''
              },
              deals: []
            }));
            setRealCompanies(mapped);
          }
        })
        .catch(console.error);
    }
  }, [isOpen]);

  const [selectedClientId, setSelectedClientId] = useState<string>('');
  

  const [isGenerating, setIsGenerating] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [generatedProposal, setGeneratedProposal] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setNotesInput('');
      setCurrentStep(1);
      setGeneratedProposal(null);
      setSelectedClientId('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleUsePreset = (presetNotes: string) => {
    setNotesInput(presetNotes);
    setGeneratedProposal(null);
    setErrorMessage(null);
  };

  const handleGenerate = async () => {
    if (!notesInput.trim()) {
      setErrorMessage('Vul eerst meeting notities of een gespreksverslag in.');
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    setGeneratedProposal(null);
    setCurrentStep(1);

    // Prepare catalog context for server
    const catalogContext = {
      categories: DEFAULT_CATEGORIES.map(c => ({ id: c.id, name: c.name, badge: c.badge, description: c.shortDescription })),
      services: DEFAULT_SERVICES.map(s => ({
        id: s.id,
        categoryId: s.categoryId,
        name: s.name,
        code: s.code,
        price: s.price,
        unit: s.unit,
        billingType: s.billingType,
        shortDescription: s.shortDescription
      }))
    };

    const stepTimer1 = setTimeout(() => setCurrentStep(2), 1200);
    const stepTimer2 = setTimeout(() => setCurrentStep(3), 2400);
    try {
      // De server roept de AI aan: API-sleutels horen nooit in code die naar de browser gaat
      const response = await fetch('/api/ai/generate-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meetingNotes: notesInput, catalogContext })
      });
      const data = await response.json();

      if (data.code === 'NO_AI_KEY') {
        setGeneratedProposal(createHeuristicProposal(notesInput));
        setCurrentStep(4);
        setErrorMessage('Er is geen AI-sleutel ingesteld (Instellingen). Dit voorstel is enkel op trefwoorden gebaseerd.');
        return;
      }
      if (!response.ok || !data.proposal) throw new Error(data.error || 'Generatie mislukt.');

      const parsedProposal = data.proposal;
      if (parsedProposal.projectName) {
        setGeneratedProposal(parsedProposal);
        setCurrentStep(4);
      } else {
        throw new Error('Generatie mislukt, verkeerde JSON structuur.');
      }
    } catch (err: any) {
      console.error('AI Error:', err);
      setErrorMessage(`Het voorstel kon niet gemaakt worden: ${err.message}`);
      setCurrentStep(1);
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      setIsGenerating(false);
    }
  };

  const handleApplyAndCreateQuote = () => {
    if (!generatedProposal) return;

    const newQuoteNumber = `SG-2026-${Math.floor(100 + Math.random() * 900)}`;
    const newId = crypto.randomUUID(); // de database aanvaardt enkel UUID's

    // Map items from catalog
    const selectedIds = new Set(generatedProposal.selectedServiceIds || []);
    const quantitiesMap = new Map<string, number>();
    if (Array.isArray(generatedProposal.serviceQuantities)) {
      generatedProposal.serviceQuantities.forEach((q: any) => {
        if (q.serviceId) quantitiesMap.set(q.serviceId, q.quantity || 1);
      });
    }

    const items: ServiceItem[] = DEFAULT_SERVICES.map(item => {
      const isSel = selectedIds.has(item.id);
      const qty = quantitiesMap.get(item.id) || (isSel ? 1 : item.quantity);
      return {
        ...item,
        selected: isSel,
        quantity: qty
      };
    });

    const newQuote: QuoteData = {
      id: newId,
      quoteNumber: newQuoteNumber,
      version: 1,
      status: 'concept',
      createdAt: new Date().toISOString().split('T')[0],
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      projectName: generatedProposal.projectName || 'Nieuw AI Geanalyseerd Project',
      projectSummary: generatedProposal.projectSummary || 'Maatwerk digitale oplossing door Studio Graaf.',
      salesRepresentative: {
        name: 'Warre Geerts',
        email: 'warre@studio-graaf.be',
        phone: '',
        role: 'Co-Founder'
      },
      client: {
        ...(selectedClientId && realCompanies.find(c => c.id === selectedClientId)
          ? {
              companyName: realCompanies.find(c => c.id === selectedClientId)!.name,
              contactPerson: realCompanies.find(c => c.id === selectedClientId)!.primaryContact.name,
              jobTitle: realCompanies.find(c => c.id === selectedClientId)!.primaryContact.jobTitle,
              email: realCompanies.find(c => c.id === selectedClientId)!.primaryContact.email,
              phone: realCompanies.find(c => c.id === selectedClientId)!.primaryContact.phone,
              vatNumber: realCompanies.find(c => c.id === selectedClientId)!.vatNumber,
              address: realCompanies.find(c => c.id === selectedClientId)!.street,
              postalCode: realCompanies.find(c => c.id === selectedClientId)!.zip,
              city: realCompanies.find(c => c.id === selectedClientId)!.city,
              country: realCompanies.find(c => c.id === selectedClientId)!.country,
              teamleaderId: selectedClientId
            }
          : {
              companyName: generatedProposal.client?.companyName || 'Bedrijf BV',
              contactPerson: generatedProposal.client?.contactPerson || 'Contactpersoon',
              jobTitle: generatedProposal.client?.jobTitle || 'Zaakvoerder',
              email: generatedProposal.client?.email || 'info@bedrijf.be',
              phone: generatedProposal.client?.phone || '+32 400 00 00 00',
              vatNumber: generatedProposal.client?.vatNumber || 'BE 0000.000.000',
              address: 'Straat 1',
              postalCode: '1000',
              city: 'Stad',
              country: 'België'
            })
      },
      categories: DEFAULT_CATEGORIES,
      items,
      overallDiscountType: 'percentage',
      overallDiscountValue: generatedProposal.overallDiscountPercent || 0,
      vatRate: 21,
      paymentTerms: '30% bij start project, rest bij oplevering. Facturen zijn betaalbaar binnen 14 dagen.',
      timelinePhases: generatedProposal.timelinePhases && generatedProposal.timelinePhases.length > 0
        ? generatedProposal.timelinePhases.map((p: any, idx: number) => ({
          id: `phase-ai-${idx + 1}`,
          phaseNumber: p.phaseNumber || idx + 1,
          title: p.title || `Fase ${idx + 1}`,
          duration: p.duration || '2 weken',
          description: p.description || '',
          deliverables: p.deliverables || ['Oplevering & validatie']
        }))
        : DEFAULT_TIMELINE_PHASES,
      customIntroMessage: generatedProposal.customIntroMessage || 'Beste,\n\nHierbij ons voorstel naar aanleiding van ons gesprek.',
      generalTermsAccepted: false,
      analytics: {
        totalViews: 0,
        uniqueDevices: 0,
        totalTimeMinutes: 0,
        firstViewedAt: '',
        lastViewedAt: '',
        lastDevice: '',
        engagementScore: 0,
        sections: [
          { sectionId: 'pricing', name: 'Investering & Prijzen', percentage: 0, timeSpentMinutes: 0, interestLevel: 'normal' },
          { sectionId: 'scope', name: 'Specificatie & Scope', percentage: 0, timeSpentMinutes: 0, interestLevel: 'normal' },
          { sectionId: 'value', name: 'Meerwaarde per Categorie', percentage: 0, timeSpentMinutes: 0, interestLevel: 'normal' },
          { sectionId: 'timeline', name: 'Tijdlijn & Fasering', percentage: 0, timeSpentMinutes: 0, interestLevel: 'normal' }
        ],
        events: []
      }
    };

    onQuoteGenerated(newQuote);
    onClose();
  };

  // Heuristic proposal parser helper in case of network fallback
  function createHeuristicProposal(notes: string) {
    const textLower = notes.toLowerCase();

    let isWebshop = textLower.includes('webshop') || textLower.includes('e-commerce') || textLower.includes('mollie') || textLower.includes('producten');
    let isBranding = textLower.includes('brand') || textLower.includes('logo') || textLower.includes('huisstijl') || textLower.includes('rebranding');
    let isApp = textLower.includes('portaal') || textLower.includes('applicatie') || textLower.includes('api') || textLower.includes('b2b');
    let isSocial = textLower.includes('social') || textLower.includes('instagram') || textLower.includes('facebook') || textLower.includes('posts');

    const selectedServiceIds: string[] = [];

    if (isWebshop) {
      selectedServiceIds.push('srv-shop-basis', 'srv-sub-hosting');
      if (textLower.includes('variant')) selectedServiceIds.push('srv-shop-variants');
      if (textLower.includes('afhaal') || textLower.includes('boeking')) selectedServiceIds.push('srv-shop-booking');
      if (textLower.includes('crm') || textLower.includes('teamleader')) selectedServiceIds.push('srv-shop-crm');
    } else if (isApp) {
      selectedServiceIds.push('srv-app-custom-tool', 'srv-app-api-integratie', 'srv-app-roles', 'srv-app-maintenance-monthly');
    } else {
      selectedServiceIds.push('srv-web-basis', 'srv-sub-hosting');
      if (textLower.includes('afspraak')) selectedServiceIds.push('srv-web-afspraak');
      if (textLower.includes('meertalig') || textLower.includes('frans') || textLower.includes('engels')) selectedServiceIds.push('srv-web-meertalig');
    }

    if (isBranding) {
      selectedServiceIds.push('srv-brand-basis', 'srv-brand-bizcard', 'srv-brand-emailsig');
    }

    if (isSocial) {
      selectedServiceIds.push('srv-soc-basis', 'srv-soc-stories');
    }

    // Extract company name if present
    let companyName = 'Nieuwe Klant BV';
    let contactPerson = 'Contactpersoon';
    let email = 'info@bedrijf.be';

    const emailMatch = notes.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9._-]+)/gi);
    if (emailMatch) email = emailMatch[0];

    if (textLower.includes('bakkerij vandeperre')) {
      companyName = 'Bakkerij Vandeperre BV';
      contactPerson = 'Thomas Vandeperre';
    } else if (textLower.includes('eurotrans')) {
      companyName = 'EuroTrans Logistics NV';
      contactPerson = 'Sophie De Graeve';
    } else if (textLower.includes('dijleland')) {
      companyName = 'Medisch Centrum Dijleland';
      contactPerson = 'Dr. Michiel Peeters';
    }

    return {
      projectName: isWebshop ? `E-Commerce Platform & Online Winkel — ${companyName}` : isApp ? `B2B Klantenportaal & API Integratie — ${companyName}` : `Nieuwe Maatwerk Website — ${companyName}`,
      projectSummary: `Ontwikkeling van een hoogwaardige, conversiegerichte digitale oplossing voor ${companyName} ter versterking van de marktpositie en automatisatie van bedrijfsprocessen.`,
      customIntroMessage: `Beste ${contactPerson},\n\nNaar aanleiding van ons intakegesprek hebben wij dit gedetailleerde offertevoorstel samengesteld voor ${companyName}.`,
      client: {
        companyName,
        contactPerson,
        jobTitle: 'Zaakvoerder',
        email,
        phone: '+32 470 00 00 00',
        vatNumber: 'BE 0123.456.789',
        address: 'Hoofdstraat 1',
        postalCode: '3000',
        city: 'Leuven',
        country: 'België'
      },
      selectedServiceIds,
      serviceQuantities: selectedServiceIds.map(id => ({ serviceId: id, quantity: 1 })),
      overallDiscountPercent: 0,
      timelinePhases: DEFAULT_TIMELINE_PHASES,
      aiRationale: 'Geselecteerd op basis van de besproken functionaliteiten (e-commerce, koppelingen, automatisatie en visuele merkpositionering).'
    };
  }

  // Calculate preview total for generated proposal
  const previewSelectedServices = generatedProposal
    ? DEFAULT_SERVICES.filter(s => generatedProposal.selectedServiceIds?.includes(s.id))
    : [];

  const previewOneOffTotal = previewSelectedServices
    .filter(s => s.billingType === 'one_off')
    .reduce((acc, curr) => acc + (Number(curr.price) || 0), 0);

  const previewMonthlyTotal = previewSelectedServices
    .filter(s => s.billingType === 'monthly')
    .reduce((acc, curr) => acc + (Number(curr.price) || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in">
      <div className="bg-white border border-line rounded-md w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">

        {/* Modal Header */}
        <div className="p-6 border-b border-line flex items-center justify-between bg-panel text-ink">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-control bg-selected flex items-center justify-center text-ink">
              <Sparkles className="w-5 h-5 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold">AI Offerte Generator</h2>
                <span className="text-xs font-semibold bg-selected text-ink-muted px-2 py-0.5 rounded-md">
                  Gemini 3.7 Flash
                </span>
              </div>
              <p className="text-xs text-ink-muted">
                Plak ruwe meeting notities of audio transcripts en laat AI automatisch een complete offerte samenstellen.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-control text-ink-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* Client Selection */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-ink">
              Koppel aan Teamleader Klant (Optioneel)
            </label>
            <select
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              className="w-full min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            >
              <option value="">-- Geen klant geselecteerd --</option>
              {realCompanies.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Notes Input Area */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-ink-muted" />
                <span>Meeting Notities, Gespreksverslag of Klantvraag:</span>
              </label>
              {notesInput && (
                <button
                  onClick={() => setNotesInput('')}
                  className="text-xs text-ink-muted hover:text-danger font-medium"
                >
                  Wissen
                </button>
              )}
            </div>

            <textarea
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              rows={6}
              placeholder="Bijvoorbeeld: 'Gesprek met Jan van Jansen Houtbouw. Willen een nieuwe website met 6 pagina's, offerte calculator tool voor tuinhuizen, meertalig NL/FR en maandelijks SEO beheer. Klant email: jan@jansen-hout.be. Budget circa 4.500 euro.'"
              className="w-full p-4 rounded-control text-sm text-ink leading-relaxed border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="p-3.5 rounded-md bg-danger-soft border border-danger/25 text-danger text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Progress / Loading Animation */}
          {isGenerating && (
            <div className="p-6 rounded-card bg-ink text-white space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Bot className="w-5 h-5 text-accent animate-bounce" />
                  <span className="text-xs font-semibold text-white/80">
                    AI Analyseert Gesprek & Bouwt Offerte...
                  </span>
                </div>
                <RefreshCw className="w-4 h-4 text-accent animate-spin" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className={`p-3 rounded-md border transition-colors ${currentStep >= 1 ? 'border-ink bg-white/10 text-white' : 'border-white/10 text-white/65'}`}>
                  <span className="block font-semibold">1. Klant & Scope</span>
                  <span className="text-xs text-white/80">Entiteiten & doelen detecteren</span>
                </div>

                <div className={`p-3 rounded-md border transition-colors ${currentStep >= 2 ? 'border-ink bg-white/10 text-white' : 'border-white/10 text-white/65'}`}>
                  <span className="block font-semibold">2. Catalogus Koppeling</span>
                  <span className="text-xs text-white/80">Beste diensten matchen</span>
                </div>

                <div className={`p-3 rounded-md border transition-colors ${currentStep >= 3 ? 'border-ink bg-white/10 text-white' : 'border-white/10 text-white/65'}`}>
                  <span className="block font-semibold">3. Investering & Tijdlijn</span>
                  <span className="text-xs text-white/80">Prijzen & fasering genereren</span>
                </div>
              </div>
            </div>
          )}

          {/* Generated Result Preview Card */}
          {generatedProposal && !isGenerating && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
              <div className="flex items-center justify-between pb-1 border-b border-line">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-success" />
                  <span className="text-xs font-semibold text-ink">
                    AI Voorstel Gegenereerd
                  </span>
                </div>
                <span className="text-xs font-semibold text-ink-muted">
                  {previewSelectedServices.length} diensten geselecteerd
                </span>
              </div>

              <div className="p-5 rounded-card bg-canvas border border-line space-y-4">

                {/* Project Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line">
                  <div>
                    <span className="text-xs font-semibold text-ink-muted block">
                      Gegenereerde Projecttitel:
                    </span>
                    <h3 className="text-sm font-semibold text-ink">
                      {generatedProposal.projectName}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold text-ink bg-white px-3 py-1.5 rounded-md border border-line">
                    <Building2 className="w-3.5 h-3.5 text-ink-muted" />
                    <span>{generatedProposal.client?.companyName}</span>
                    <span className="text-ink-muted">({generatedProposal.client?.contactPerson})</span>
                  </div>
                </div>

                {/* Summary & Rationale */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-white rounded-md border border-line space-y-1">
                    <span className="font-semibold text-ink block">Project Samenvatting:</span>
                    <p className="text-ink-muted leading-relaxed">
                      {generatedProposal.projectSummary}
                    </p>
                  </div>

                  <div className="p-3 bg-white rounded-md border border-line space-y-1">
                    <span className="font-semibold text-ink block">AI Rationale:</span>
                    <p className="text-ink-muted leading-relaxed">
                      {generatedProposal.aiRationale}
                    </p>
                  </div>
                </div>

                {/* Selected Services Preview List */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-ink block">
                    Aanbevolen Diensten ({previewSelectedServices.length}):
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {previewSelectedServices.map((srv) => (
                      <div key={srv.id} className="p-2.5 rounded-md bg-white border border-line flex items-center justify-between text-xs">
                        <div className="min-w-0 pr-2">
                          <span className="font-semibold text-ink block truncate">{srv.name}</span>
                          <span className="text-xs text-ink-muted">{srv.code} • {srv.billingType === 'monthly' ? 'Maandelijks' : 'Eenmalig'}</span>
                        </div>
                        <span className="font-semibold tabular-nums text-ink shrink-0">
                          € {(Number(srv.price) || 0).toLocaleString('nl-NL')} {srv.billingType === 'monthly' ? '/m' : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Total Preview */}
                <div className="pt-3 border-t border-line flex items-center justify-between">
                  <div className="text-xs text-ink-muted">
                    Geschatte investering:
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-base font-semibold text-white tabular-nums">
                        € {(Number(previewOneOffTotal) || 0).toLocaleString('nl-NL')} excl.
                      </span>
                      {previewMonthlyTotal > 0 && (
                        <span className="block text-xs font-semibold text-success">
                          + € {(Number(previewMonthlyTotal) || 0).toLocaleString('nl-NL')}/mnd
                        </span>
                      )}
                    </div>
                  </div>
                </div>

              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-line bg-canvas flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-ink-muted flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-ink" />
            <span>Studio Graaf AI koppeling met automatische catalogus-matching</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-initial px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium text-ink-muted hover:text-ink hover:bg-line-strong transition-colors cursor-pointer"
            >
              Annuleren
            </button>

            {!generatedProposal ? (
              <button
                onClick={handleGenerate}
                disabled={isGenerating || !notesInput.trim()}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-ink hover:bg-ink/85 text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 fill-current" />
                <span>{isGenerating ? 'AI Analyseert...' : 'Genereer Offertevoorstel'}</span>
              </button>
            ) : (
              <button
                onClick={handleApplyAndCreateQuote}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-selected hover:bg-line-strong text-ink transition-colors cursor-pointer"
              >
                <span>Maak deze Offerte aan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
