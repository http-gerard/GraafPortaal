import React, { useState, useEffect } from 'react';
import { QuoteData } from '../types';
import {
  StudioGraafSlide,
  STUDIO_GRAAF_PHOTOS,
  STUDIO_GRAAF_BUNDLES,
  buildDefaultSlidesFromQuote,
} from '../data/studioGraafSkill';
import { CustomPresentationPanel, PresentationUploadButton } from './CustomPresentationPanel';
import { StudioGraafSlideCanvas } from './StudioGraafSlideCanvas';
import {
  Sparkles,
  RefreshCw,
  Maximize2,
  X,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Send,
  Link as LinkIcon,
  Check,
  Image as ImageIcon,
  MessageSquare,
  Undo2,
  Wand2,
  FileUp,
} from 'lucide-react';

interface AiSlideUpdate {
  slideId: string;
  summary: string;
  patch: Partial<StudioGraafSlide>;
}

interface SparChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
  slideUpdates?: AiSlideUpdate[];
  newSlides?: StudioGraafSlide[];
  quoteUpdates?: Partial<QuoteData>;
  applied?: boolean;
}

interface SkillPresentationStudioProps {
  quote: QuoteData;
  onUpdateQuote: (updated: QuoteData) => void;
  onShowToast?: (msg: string) => void;
}

export const SkillPresentationStudio: React.FC<SkillPresentationStudioProps> = ({
  quote,
  onUpdateQuote,
  onShowToast,
}) => {
  const slides: StudioGraafSlide[] =
    Array.isArray(quote.presentationSlides) && quote.presentationSlides.length > 0
      ? quote.presentationSlides
      : buildDefaultSlidesFromQuote(quote, {
          minMonths: quote.minMonths ?? 3,
          externalPartner: quote.externalPartner ?? false,
        });

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSparPanel, setShowSparPanel] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [undoStack, setUndoStack] = useState<StudioGraafSlide[][]>([]);
  const [autoApplyAi, setAutoApplyAi] = useState(false);
  const [activeAiEngine, setActiveAiEngine] = useState<string>('skill-advisor');

  useEffect(() => {
    fetch('/api/ai/config')
      .then((r) => r.json())
      .then((d) => {
        if (d?.activeEngine) setActiveAiEngine(d.activeEngine);
      })
      .catch(() => {});
  }, []);

  // AI Sparring state
  const [chatMessages, setChatMessages] = useState<SparChatMessage[]>([
    {
      id: 'init-1',
      role: 'assistant',
      content:
        'Klaar om te sparren volgens de **Studio Graaf offerte-skill**. Plak je bezoekrapport of vertel wat je wilt aanpassen — ik maak concrete wijzigingen die je met **1 klik direct op de presentatie** kunt toepassen.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isSparLoading, setIsSparLoading] = useState(false);

  const safeIdx = Math.min(selectedIdx, Math.max(0, slides.length - 1));
  const activeSlide = slides[safeIdx];

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
      if (e.key === 'ArrowRight') setSelectedIdx((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setSelectedIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen, slides.length]);

  const computeQuoteSignature = (q: QuoteData) =>
    (q.items || [])
      .filter((i) => i.selected)
      .map((i) => `${i.id}:${Number(i.price) || 0}:${Number(i.quantity) || 1}:${i.billingType}`)
      .sort()
      .join('|');

  const currentQuoteSig = computeQuoteSignature(quote);
  const lastBuiltSig = (quote as any).presentationBuiltSignature as string | undefined;
  const hasSavedSlides = Array.isArray(quote.presentationSlides) && quote.presentationSlides.length > 0;
  const isPresentationOutOfSync = hasSavedSlides && lastBuiltSig !== undefined && lastBuiltSig !== currentQuoteSig;

  const saveSlides = (nextSlides: StudioGraafSlide[], extraQuoteFields?: Partial<QuoteData>) => {
    onUpdateQuote({
      ...quote,
      ...(extraQuoteFields || {}),
      presentationSlides: nextSlides,
    });
  };

  const handleRegenerateFromSkill = (minMonthsOverride?: number, externalOverride?: boolean) => {
    const mm = minMonthsOverride !== undefined ? minMonthsOverride : (quote.minMonths ?? 3);
    const ext = externalOverride !== undefined ? externalOverride : Boolean(quote.externalPartner);
    const fresh = buildDefaultSlidesFromQuote(quote, { minMonths: mm, externalPartner: ext });
    saveSlides(fresh, {
      minMonths: mm,
      externalPartner: ext,
      presentationBuiltSignature: currentQuoteSig,
    } as any);
    setSelectedIdx(0);
    onShowToast?.('Presentatie opnieuw opgebouwd met de nieuwste diensten & prijzen!');
  };

  const updateActiveSlide = (patch: Partial<StudioGraafSlide>) => {
    const next = slides.map((s, idx) => (idx === safeIdx ? { ...s, ...patch } : s));
    saveSlides(next);
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const copy = [...slides];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    const rethemed = copy.map((s, i) => ({ ...s, theme: i % 2 === 0 ? ('dark' as const) : ('light' as const) }));
    saveSlides(rethemed);
    setSelectedIdx(target);
  };

  const deleteSlide = (idx: number) => {
    if (slides.length <= 1) return;
    const copy = slides.filter((_, i) => i !== idx);
    const rethemed = copy.map((s, i) => ({ ...s, theme: i % 2 === 0 ? ('dark' as const) : ('light' as const) }));
    saveSlides(rethemed);
    setSelectedIdx(Math.max(0, idx - 1));
  };

  const addCustomSlide = () => {
    const newSlide: StudioGraafSlide = {
      id: `slide-custom-${Date.now()}`,
      kind: 'service_value',
      theme: slides.length % 2 === 0 ? 'dark' : 'light',
      eyebrow: 'EXTRA TOELICHTING',
      title: 'Nieuwe dia op maat',
      subtitle: 'Pas deze titel, subtitel en kaarten volledig naar wens aan.',
      cards: [
        { title: 'Punt 1', text: 'Korte, concrete zin zonder verkooppraat.' },
        { title: 'Punt 2', text: 'Heldere meerwaarde voor jullie bedrijf.' },
        { title: 'Punt 3', text: 'Meetbaar en transparant uitgevoerd.' },
        { title: 'Punt 4', text: 'Volledig in jullie huisstijl.' },
        { title: 'Punt 5', text: 'Eén vast aanspreekpunt bij Studio Graaf.' },
        { title: 'Punt 6', text: 'Alle accounts en data blijven van jullie.' },
      ],
    };
    const next = [...slides];
    next.splice(Math.max(1, slides.length - 1), 0, newSlide);
    const rethemed = next.map((s, i) => ({ ...s, theme: i % 2 === 0 ? ('dark' as const) : ('light' as const) }));
    saveSlides(rethemed);
    setSelectedIdx(Math.max(1, slides.length - 1));
  };

  const handleClientLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onUpdateQuote({ ...quote, clientLogo: String(reader.result || ''), presentationSlides: slides });
      onShowToast?.('Klantlogo opgeslagen op voorpagina & slotdia!');
    };
    reader.readAsDataURL(file);
  };

  const handleCopyClientLink = () => {
    const link = `${window.location.origin}/?quoteId=${quote.id}&view=client`;
    navigator.clipboard?.writeText(link).catch(() => {});
    setCopiedLink(true);
    onShowToast?.('Online klantlink gekopieerd! Klant kan presentatie + offerte bekijken en digitaal tekenen.');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const applyAiProposal = (
    msgId: string,
    slideUpdates: AiSlideUpdate[] = [],
    newSlides: StudioGraafSlide[] = [],
    quoteUpdates: Partial<QuoteData> = {}
  ) => {
    setUndoStack((prev) => [...prev.slice(-9), slides]);

    let nextSlides = slides.map((s) => {
      const match = slideUpdates.find((u) => u.slideId === s.id);
      if (!match || !match.patch) return s;
      return { ...s, ...match.patch, id: s.id };
    });

    let firstTouchedIdx = slideUpdates.length > 0
      ? nextSlides.findIndex((s) => slideUpdates.some((u) => u.slideId === s.id))
      : -1;

    if (newSlides.length > 0) {
      const insertAt = Math.max(1, nextSlides.length - 1);
      const stamped = newSlides.map((ns, idx) => ({
        ...ns,
        id: ns.id || `slide-ai-${Date.now()}-${idx}`,
      }));
      nextSlides = [
        ...nextSlides.slice(0, insertAt),
        ...stamped,
        ...nextSlides.slice(insertAt),
      ];
      if (firstTouchedIdx === -1) firstTouchedIdx = insertAt;
    }

    // Strikte afwisseling donker/licht behouden
    nextSlides = nextSlides.map((s, i) => ({
      ...s,
      theme: i % 2 === 0 ? ('dark' as const) : ('light' as const),
    }));

    const extraFields: Partial<QuoteData> = {};
    if (quoteUpdates?.projectName) extraFields.projectName = quoteUpdates.projectName;
    if (quoteUpdates?.projectSummary) extraFields.projectSummary = quoteUpdates.projectSummary;

    saveSlides(nextSlides, extraFields);
    if (firstTouchedIdx >= 0) setSelectedIdx(firstTouchedIdx);

    setChatMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, applied: true } : m))
    );

    const changeCount = slideUpdates.length + newSlides.length;
    onShowToast?.(`${changeCount} AI-wijziging${changeCount === 1 ? '' : 'en'} toegepast op de presentatie!`);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSlides = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    saveSlides(prevSlides);
    onShowToast?.('Laatste AI-wijziging ongedaan gemaakt.');
  };

  const handleIntakeFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '').trim();
      if (content) {
        onUpdateQuote({ ...quote, intakeNotes: content, presentationSlides: slides });
        onShowToast?.(`Verslag "${file.name}" ingeladen in intake-context!`);
      }
    };
    reader.readAsText(file);
  };

  const handleSendSpar = async (overrideMsg?: string) => {
    const text = (overrideMsg ?? chatInput).trim();
    if (!text || isSparLoading) return;
    const userMsg: SparChatMessage = { id: `u-${Date.now()}`, role: 'user', content: text };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatInput('');
    setIsSparLoading(true);
    try {
      const res = await fetch('/api/ai/spar-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: nextHistory.map((h) => ({ role: h.role, content: h.content })),
          slides,
          activeSlideIndex: safeIdx,
          quoteContext: {
            clientName: quote.client?.companyName,
            contactPerson: quote.client?.contactPerson,
            projectName: quote.projectName,
            minMonths: quote.minMonths ?? 3,
            externalPartner: Boolean(quote.externalPartner),
            intakeNotes: quote.intakeNotes || quote.projectSummary || '',
            items: (quote.items || [])
              .filter((i) => i.selected)
              .map((i) => ({ title: i.name, unitPrice: i.price, billingType: i.billingType })),
          },
        }),
      });
      const data = await res.json();
      if (data.provider) setActiveAiEngine(data.provider);
      const slideUpdates: AiSlideUpdate[] = Array.isArray(data.slideUpdates) ? data.slideUpdates : [];
      const newSlides: StudioGraafSlide[] = Array.isArray(data.newSlides) ? data.newSlides : [];
      const quoteUpdates: Partial<QuoteData> = data.quoteUpdates || {};
      const assistantId = `a-${Date.now()}`;
      const hasChanges = slideUpdates.length > 0 || newSlides.length > 0 || Boolean(quoteUpdates.projectName || quoteUpdates.projectSummary);

      const assistantMsg: SparChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: data.reply || data.error || 'Geen antwoord ontvangen.',
        provider: data.provider,
        slideUpdates,
        newSlides,
        quoteUpdates,
        applied: false,
      };

      setChatMessages((prev) => [...prev, assistantMsg]);

      if (autoApplyAi && hasChanges) {
        // Apply immediately when auto-apply is enabled
        setTimeout(() => applyAiProposal(assistantId, slideUpdates, newSlides, quoteUpdates), 50);
      }
    } catch (err: any) {
      setChatMessages((prev) => [
        ...prev,
        { id: `err-${Date.now()}`, role: 'assistant', content: `Kon niet verbinden met de AI sparring-service: ${err.message}` },
      ]);
    } finally {
      setIsSparLoading(false);
    }
  };

  if (quote.customPresentation) {
    return (
      <CustomPresentationPanel file={quote.customPresentation} quote={quote} onUpdateQuote={onUpdateQuote} onShowToast={onShowToast} />
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-12">
      {/* Out-of-sync banner when services/prices changed after saving slides */}
      {isPresentationOutOfSync && (
        <div className="bg-warning-soft border border-warning/25 rounded-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-warning">
            <span className="font-semibold">Je diensten of prijzen zijn gewijzigd.</span>{' '}
            De prijzen op de Investering-dia updaten automatisch, maar klik rechts om ook alle module-dia's en teksten opnieuw te genereren.
          </div>
          <button
            onClick={() => handleRegenerateFromSkill()}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-warning hover:bg-warning/85 text-white text-sm font-medium cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Presentatie opnieuw genereren</span>
          </button>
        </div>
      )}

      {/* Top Studio Controls Bar */}
      <div className="bg-white rounded-card border border-line p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <span className="text-xs font-semibold text-ink block">
              Studio Graaf Offerte-Skill
            </span>
            <h2 className="text-base font-semibold text-ink">Presentatie Deck ({slides.length} dia's)</h2>
          </div>

          <div className="h-7 w-px bg-selected hidden sm:block" />

          {/* Minimum looptijd selector */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-ink-muted">Min. looptijd:</span>
            <select
              value={quote.minMonths ?? 3}
              onChange={(e) => handleRegenerateFromSkill(Number(e.target.value), Boolean(quote.externalPartner))}
              className="rounded-control px-2.5 py-1.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            >
              <option value={3}>3 maanden (standaard)</option>
              <option value={6}>6 maanden</option>
              <option value={12}>12 maanden</option>
              <option value={0}>Geen minimum</option>
            </select>
          </div>

          {/* Externe partner checkbox */}
          <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted cursor-pointer bg-canvas border border-line rounded-control px-2.5 py-1.5">
            <input
              type="checkbox"
              checked={Boolean(quote.externalPartner)}
              onChange={(e) => handleRegenerateFromSkill(quote.minMonths ?? 3, e.target.checked)}
              className="rounded-control border-line-strong text-ink"
            />
            <span>Externe partner (geen vaste dagen)</span>
          </label>

          {/* Klantlogo Upload */}
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control border border-line bg-white hover:bg-hover text-xs font-semibold text-ink-muted cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-ink" />
            <span>{quote.clientLogo ? 'Klantlogo wijzigen' : 'Klantlogo uploaden'}</span>
            <input type="file" accept="image/*" onChange={handleClientLogoUpload} className="hidden" />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {undoStack.length > 0 && (
            <button
              onClick={handleUndo}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control border border-warning/25 bg-warning-soft hover:bg-warning-soft text-warning text-sm font-medium cursor-pointer"
              title="Maak de laatste AI-wijziging ongedaan"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Ongedaan maken</span>
            </button>
          )}

          <PresentationUploadButton quote={quote} onUpdateQuote={onUpdateQuote} onShowToast={onShowToast} />

          <button
            onClick={() => handleRegenerateFromSkill()}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control border border-line-strong bg-hover hover:bg-line-strong text-sm font-medium text-ink cursor-pointer transition-colors"
            title="Genereer alle dia's en prijzen opnieuw vanuit de gekozen diensten"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Presentatie opnieuw genereren</span>
          </button>

          <button
            onClick={() => setShowSparPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              showSparPanel
                ? 'bg-selected text-ink'
                : 'bg-selected text-ink hover:bg-line-strong'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Spar met AI</span>
          </button>

          <button
            onClick={() => setIsFullscreen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-ink hover:bg-ink/85 text-white text-sm font-medium cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Presenteer</span>
          </button>
        </div>
      </div>

      {/* Main 3-column Studio */}
      <div className={`grid gap-5 *:min-w-0 ${showSparPanel ? 'grid-cols-1 xl:grid-cols-[190px_1fr_320px]' : 'grid-cols-1 lg:grid-cols-[220px_1fr]'}`}>
        {/* Left: Slide list */}
        <div className="bg-white rounded-card border border-line p-3 flex flex-col gap-2 max-h-[760px] overflow-y-auto">
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-xs font-semibold text-ink-subtle">Volgorde dia's</span>
            <button
              onClick={addCustomSlide}
              className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Dia
            </button>
          </div>
          {slides.map((s, idx) => (
            <div
              key={s.id}
              onClick={() => setSelectedIdx(idx)}
              className={`group p-2.5 rounded-card border transition-colors cursor-pointer ${
                idx === safeIdx
                  ? 'border-ink bg-hover ring-1 ring-ink/15'
                  : 'border-line hover:border-line bg-canvas'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-xs font-semibold text-ink-muted">
                  {String(idx + 1).padStart(2, '0')} · {s.theme === 'dark' ? 'Donker' : 'Licht'}
                </span>
                <div className="flex items-center gap-0.5 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => { e.stopPropagation(); moveSlide(idx, -1); }}
                    className="p-0.5 hover:bg-line-strong rounded-control"
                    title="Omhoog"
                  >
                    <ArrowUp className="w-3 h-3 text-ink-muted" />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); moveSlide(idx, 1); }}
                    className="p-0.5 hover:bg-line-strong rounded-control"
                    title="Omlaag"
                  >
                    <ArrowDown className="w-3 h-3 text-ink-muted" />
                  </button>
                  {slides.length > 1 && (
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteSlide(idx); }}
                      className="p-0.5 hover:bg-danger-soft rounded-control text-danger"
                      title="Verwijder dia"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <div className="text-xs font-semibold text-ink truncate">{s.title}</div>
              <div className="text-xs text-ink-subtle truncate">{s.eyebrow}</div>
            </div>
          ))}
        </div>

        {/* Center: Live 16:9 Canvas + Full Inline Editor */}
        <div className="space-y-5 min-w-0">
          {activeSlide && (
            <StudioGraafSlideCanvas
              slide={activeSlide}
              slideIndex={safeIdx}
              totalSlides={slides.length}
              quote={quote}
            />
          )}

          {/* Full Editor for Active Slide */}
          {activeSlide && (
            <div className="bg-white rounded-card border border-line p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-line pb-3">
                <h3 className="text-sm font-semibold text-ink">
                  Dia {safeIdx + 1} aanpassen ({activeSlide.kind})
                </h3>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <button
                    onClick={() => updateActiveSlide({ theme: activeSlide.theme === 'dark' ? 'light' : 'dark' })}
                    className="px-3 py-1 rounded-control bg-hover hover:bg-line-strong text-xs font-medium text-ink-muted cursor-pointer"
                  >
                    Thema: {activeSlide.theme === 'dark' ? 'Donker (#14160f)' : 'Licht (#ebe8e0)'}
                  </button>
                  <select
                    value={activeSlide.photo || ''}
                    onChange={(e) => updateActiveSlide({ photo: e.target.value || undefined })}
                    className="min-w-0 max-w-full px-2.5 py-1 rounded-control text-sm text-ink-muted border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  >
                    <option value="">Geen foto</option>
                    {STUDIO_GRAAF_PHOTOS.map((p) => (
                      <option key={p.id} value={p.path}>{p.label}</option>
                    ))}
                  </select>
                  {activeSlide.photo && (
                    <button
                      onClick={() => updateActiveSlide({ photoSide: activeSlide.photoSide === 'left' ? 'right' : 'left' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-control bg-hover hover:bg-line-strong text-xs font-medium text-ink-muted cursor-pointer"
                    >
                      <ImageIcon className="w-3 h-3" /> {activeSlide.photoSide === 'left' ? 'Links' : 'Rechts'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-ink-subtle">Eyebrow (boven titel)</label>
                  <input
                    type="text"
                    value={activeSlide.eyebrow}
                    onChange={(e) => updateActiveSlide({ eyebrow: e.target.value })}
                    className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-ink-subtle">Hoofdtitel</label>
                  <input
                    type="text"
                    value={activeSlide.title}
                    onChange={(e) => updateActiveSlide({ title: e.target.value })}
                    className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-ink-subtle">Korte subtitel / toelichting</label>
                <input
                  type="text"
                  value={activeSlide.subtitle || ''}
                  onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>

              {/* Cards Editor */}
              {activeSlide.cards && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-ink-subtle">Kaarten (3×2 grid)</label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {activeSlide.cards.map((c, idx) => (
                      <div key={idx} className="p-3 bg-canvas rounded-control border border-line space-y-1.5">
                        <input
                          type="text"
                          value={c.title}
                          onChange={(e) => {
                            const next = [...(activeSlide.cards || [])];
                            next[idx] = { ...next[idx], title: e.target.value };
                            updateActiveSlide({ cards: next });
                          }}
                          className="w-full rounded-control px-2.5 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        />
                        <textarea
                          rows={2}
                          value={c.text}
                          onChange={(e) => {
                            const next = [...(activeSlide.cards || [])];
                            next[idx] = { ...next[idx], text: e.target.value };
                            updateActiveSlide({ cards: next });
                          }}
                          className="w-full rounded-control px-2.5 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Approach Rows Editor */}
              {activeSlide.rows && activeSlide.rows.length > 0 && (
                <div className="space-y-2.5">
                  <label className="text-xs font-semibold text-ink-subtle">Aanpak rijen (01 / 02 / 03)</label>
                  {activeSlide.rows.map((r, rIdx) => (
                    <div key={rIdx} className="p-3 bg-canvas rounded-control border border-line space-y-2">
                      <input
                        type="text"
                        value={r.label}
                        onChange={(e) => {
                          const next = [...(activeSlide.rows || [])];
                          next[rIdx] = { ...next[rIdx], label: e.target.value };
                          updateActiveSlide({ rows: next });
                        }}
                        className="w-full rounded-control px-2.5 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                        {r.items.map((it, iIdx) => (
                          <input
                            key={iIdx}
                            type="text"
                            value={it}
                            onChange={(e) => {
                              const next = [...(activeSlide.rows || [])];
                              const items = [...next[rIdx].items];
                              items[iIdx] = e.target.value;
                              next[rIdx] = { ...next[rIdx], items };
                              updateActiveSlide({ rows: next });
                            }}
                            className="rounded-control px-2 py-1 text-xs border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Situation 3x3 Editor */}
              {activeSlide.situationRows && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-ink-subtle">Situatie & Doel (Vandaag → Doel → Hoe)</label>
                  {activeSlide.situationRows.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-1 md:grid-cols-3 gap-2 p-2.5 bg-canvas rounded-card border border-line">
                      <textarea
                        rows={2}
                        placeholder="Vandaag..."
                        value={row.vandaag}
                        onChange={(e) => {
                          const next = [...(activeSlide.situationRows || [])];
                          next[idx] = { ...next[idx], vandaag: e.target.value };
                          updateActiveSlide({ situationRows: next });
                        }}
                        className="rounded-control px-2.5 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <textarea
                        rows={2}
                        placeholder="Doel (lime)..."
                        value={row.doel}
                        onChange={(e) => {
                          const next = [...(activeSlide.situationRows || [])];
                          next[idx] = { ...next[idx], doel: e.target.value };
                          updateActiveSlide({ situationRows: next });
                        }}
                        className="rounded-control px-2.5 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <textarea
                        rows={2}
                        placeholder="Hoe we dat doen..."
                        value={row.hoe}
                        onChange={(e) => {
                          const next = [...(activeSlide.situationRows || [])];
                          next[idx] = { ...next[idx], hoe: e.target.value };
                          updateActiveSlide({ situationRows: next });
                        }}
                        className="rounded-control px-2.5 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Promises Editor */}
              {activeSlide.kind === 'promises' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-ink-subtle">Wat we beloven (1 punt per regel)</label>
                    <textarea
                      rows={5}
                      value={(activeSlide.promisesLeft || []).join('\n')}
                      onChange={(e) => updateActiveSlide({ promisesLeft: e.target.value.split('\n').filter(Boolean) })}
                      className="mt-1 w-full rounded-control p-3 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-ink-subtle">Wat we eerlijk bespreken / kanttekeningen (1 per regel)</label>
                    <textarea
                      rows={5}
                      value={(activeSlide.promisesRight || []).join('\n')}
                      onChange={(e) => updateActiveSlide({ promisesRight: e.target.value.split('\n').filter(Boolean) })}
                      className="mt-1 w-full rounded-control p-3 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    />
                  </div>
                </div>
              )}

              {/* Planning Steps Editor */}
              {activeSlide.planningSteps && (
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-ink-subtle">Stappen in planning</label>
                  {activeSlide.planningSteps.map((ps, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-[90px_1fr_2fr] gap-2">
                      <input
                        type="text"
                        value={ps.step}
                        onChange={(e) => {
                          const next = [...(activeSlide.planningSteps || [])];
                          next[idx] = { ...next[idx], step: e.target.value };
                          updateActiveSlide({ planningSteps: next });
                        }}
                        className="rounded-control px-2.5 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <input
                        type="text"
                        value={ps.title}
                        onChange={(e) => {
                          const next = [...(activeSlide.planningSteps || [])];
                          next[idx] = { ...next[idx], title: e.target.value };
                          updateActiveSlide({ planningSteps: next });
                        }}
                        className="rounded-control px-2.5 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <input
                        type="text"
                        value={ps.detail}
                        onChange={(e) => {
                          const next = [...(activeSlide.planningSteps || [])];
                          next[idx] = { ...next[idx], detail: e.target.value };
                          updateActiveSlide({ planningSteps: next });
                        }}
                        className="rounded-control px-2.5 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Terms Editor */}
              {activeSlide.termsBlocks && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {activeSlide.termsBlocks.map((tb, idx) => (
                    <div key={idx} className="p-3 bg-canvas rounded-control border border-line space-y-1.5">
                      <input
                        type="text"
                        value={tb.title}
                        onChange={(e) => {
                          const next = [...(activeSlide.termsBlocks || [])];
                          next[idx] = { ...next[idx], title: e.target.value };
                          updateActiveSlide({ termsBlocks: next });
                        }}
                        className="w-full rounded-control px-2.5 py-1 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <textarea
                        rows={2}
                        value={tb.text}
                        onChange={(e) => {
                          const next = [...(activeSlide.termsBlocks || [])];
                          next[idx] = { ...next[idx], text: e.target.value };
                          updateActiveSlide({ termsBlocks: next });
                        }}
                        className="w-full rounded-control px-2.5 py-1 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Next Steps Editor */}
              {activeSlide.nextSteps && (
                <div>
                  <label className="text-xs font-semibold text-ink-subtle">Volgende stappen (1 per regel)</label>
                  <textarea
                    rows={3}
                    value={activeSlide.nextSteps.join('\n')}
                    onChange={(e) => updateActiveSlide({ nextSteps: e.target.value.split('\n').filter(Boolean) })}
                    className="mt-1 w-full rounded-control p-3 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
              )}

              {/* Banner Editor */}
              {activeSlide.banner !== undefined && (
                <div>
                  <label className="text-xs font-semibold text-ink-subtle">Lime pakketbalk onderaan</label>
                  <input
                    type="text"
                    value={activeSlide.banner || ''}
                    onChange={(e) => updateActiveSlide({ banner: e.target.value })}
                    className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
              )}

              {/* Quick Studio Graaf Bundles reference */}
              <div className="pt-2 border-t border-line flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <span className="font-semibold text-ink-muted">Studio Graaf pakketten (referentie):</span>
                {STUDIO_GRAAF_BUNDLES.map((b) => (
                  <span key={b.code} className="px-2 py-0.5 rounded-md bg-hover font-semibold">
                    {b.name}: €{b.price}/mnd
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: AI Sparring Panel */}
        {showSparPanel && (
          <div className="bg-white rounded-card border border-line flex flex-col h-[760px] overflow-hidden">
            <div className="p-4 border-b border-line bg-canvas flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-control bg-ink text-accent flex items-center justify-center">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                    <span>AI Offerte Sparring</span>
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded-md font-semibold ${
                        activeAiEngine === 'claude' || activeAiEngine === 'gemini'
                          ? 'bg-success-soft text-success'
                          : 'bg-warning-soft text-warning'
                      }`}
                    >
                      {activeAiEngine === 'claude'
                        ? 'Claude Live'
                        : activeAiEngine === 'gemini'
                        ? 'Gemini Live'
                        : 'Skill-engine'}
                    </span>
                  </div>
                  <div className="text-xs text-ink-muted">Past dia's live aan volgens jullie skill</div>
                </div>
              </div>
              <button onClick={() => setShowSparPanel(false)} className="text-ink-subtle hover:text-ink-muted cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Auto-apply toggle */}
            <div className="px-3 py-2 border-b border-line bg-white flex items-center justify-between text-xs">
              <label className="flex items-center gap-1.5 font-semibold text-ink-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoApplyAi}
                  onChange={(e) => setAutoApplyAi(e.target.checked)}
                  className="rounded-control border-line-strong text-ink"
                />
                <span>Wijzigingen direct toepassen op dia's</span>
              </label>
            </div>

            {/* Intake Notes Context Box */}
            <div className="p-3 border-b border-line bg-hover space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-ink">
                  Intake / gespreksverslag
                </label>
                <label className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:underline cursor-pointer">
                  <FileUp className="w-3 h-3" />
                  <span>Upload .txt/.md</span>
                  <input type="file" accept=".txt,.md,.csv" onChange={handleIntakeFileUpload} className="hidden" />
                </label>
              </div>
              <textarea
                rows={3}
                value={quote.intakeNotes || ''}
                onChange={(e) => onUpdateQuote({ ...quote, intakeNotes: e.target.value })}
                placeholder="Plak hier het bezoekrapport of intake-antwoorden van de klant..."
                className="w-full rounded-control p-2 text-xs resize-none border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>

            {/* Quick Spar Prompts */}
            <div className="px-3 py-2 border-b border-line flex flex-wrap gap-1.5">
              {[
                'Verwerk intake in situatie-dia',
                `Maak dia ${safeIdx + 1} korter en scherper`,
                'Voeg pakket-overzicht dia toe',
                'Check wat er ontbreekt',
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => handleSendSpar(prompt)}
                  className="text-xs font-medium px-2.5 py-1 rounded-control bg-hover hover:bg-selected hover:text-ink text-ink-muted cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {chatMessages.map((m) => {
                const updatesCount = (m.slideUpdates?.length || 0) + (m.newSlides?.length || 0);
                return (
                  <div
                    key={m.id}
                    className={`p-3 rounded-control text-xs whitespace-pre-wrap leading-relaxed space-y-2.5 ${
                      m.role === 'user'
                        ? 'bg-ink text-white ml-6 font-medium'
                        : 'bg-canvas border border-line text-ink mr-2'
                    }`}
                  >
                    <div>{m.content}</div>

                    {/* Actionable Slide Changes Card */}
                    {m.role === 'assistant' && updatesCount > 0 && (
                      <div className="p-2.5 rounded-control bg-white border border-line space-y-2">
                        <div className="text-xs font-semibold text-ink-muted flex items-center gap-1">
                          <Wand2 className="w-3 h-3 text-ink" />
                          Voorgestelde wijzigingen ({updatesCount})
                        </div>
                        <ul className="space-y-1 text-xs text-ink-muted">
                          {(m.slideUpdates || []).map((u, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="text-ink font-semibold">•</span>
                              <span>{u.summary || `Aanpassing op ${u.slideId}`}</span>
                            </li>
                          ))}
                          {(m.newSlides || []).map((ns, i) => (
                            <li key={`new-${i}`} className="flex items-start gap-1.5">
                              <span className="text-success font-semibold">+</span>
                              <span>Nieuwe dia: <strong>{ns.title}</strong></span>
                            </li>
                          ))}
                        </ul>

                        {m.applied ? (
                          <div className="inline-flex items-center gap-1 text-xs font-semibold text-success bg-success-soft px-2.5 py-1 rounded-md">
                            <Check className="w-3.5 h-3.5" /> Toegepast op presentatie
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => applyAiProposal(m.id, m.slideUpdates, m.newSlides, m.quoteUpdates)}
                            className="w-full min-h-11 py-1.5 sm:min-h-9 px-3.5 rounded-control bg-ink hover:bg-ink/85 text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Wand2 className="w-3.5 h-3.5" />
                            <span>Pas toe op presentatie</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {isSparLoading && (
                <div className="p-3 rounded-control bg-canvas text-xs text-ink-subtle animate-pulse">
                  Aan het meedenken & dia-aanpassingen voorbereiden...
                </div>
              )}
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendSpar();
              }}
              className="p-3 border-t border-line flex gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Spar over prijs, teksten of aanpak..."
                className="flex-1 rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
              <button
                type="submit"
                disabled={isSparLoading || !chatInput.trim()}
                className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-ink hover:bg-ink/85 text-white disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Fullscreen Presenter Modal */}
      {isFullscreen && activeSlide && (
        <div className="fixed inset-0 z-[200] bg-black flex flex-col items-center justify-center p-4">
          <div className="w-full max-w-6xl">
            <StudioGraafSlideCanvas
              slide={activeSlide}
              slideIndex={safeIdx}
              totalSlides={slides.length}
              quote={quote}
            />
          </div>
          <div className="mt-4 flex items-center gap-4 text-white">
            <button
              onClick={() => setSelectedIdx((i) => Math.max(0, i - 1))}
              disabled={safeIdx === 0}
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold">
              {safeIdx + 1} / {slides.length}
            </span>
            <button
              onClick={() => setSelectedIdx((i) => Math.min(slides.length - 1, i + 1))}
              disabled={safeIdx === slides.length - 1}
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              onClick={() => setIsFullscreen(false)}
              className="ml-4 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-white/10 hover:bg-white/20 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" /> Sluiten (Esc)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
