import React, { useState } from 'react';
import { QuoteData } from '../types';
import {
  Mail,
  Play,
  Link,
  Presentation,
  Clock,
  FileText,
  Sliders,
  ChevronDown,
  Download,
  PenTool,
  Activity,
  ArrowLeft,
  MoreHorizontal,
  Rocket,
  CheckCircle2,
} from 'lucide-react';

interface HeaderProps {
  onShowToast?: (msg: string) => void;
  quote: QuoteData;
  activeTab: 'dashboard' | 'builder' | 'presentation' | 'preview' | 'timeline' | 'activity';
  setActiveTab: (tab: 'dashboard' | 'builder' | 'presentation' | 'preview' | 'timeline' | 'activity') => void;
  onOpenPresentation: () => void;
  onOpenEmailModal: () => void;
  onOpenSignatureModal?: () => void;
  onOpenInvoiceModal?: () => void;
  onExportPdf: () => void;
  onExportPptx: () => void;
  onPrint: () => void;
  isExportingPdf: boolean;
  isExportingPptx: boolean;
  onLaunchProject?: () => void;
  isLaunchingProject?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  quote,
  activeTab,
  setActiveTab,
  onOpenPresentation,
  onOpenEmailModal,
  onOpenSignatureModal,
  onExportPdf,
  isExportingPdf,
  onShowToast,
  onLaunchProject,
  isLaunchingProject,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const isSigned = !!quote.digitalSignature || quote.status === 'akkoord';
  const isLaunched = Boolean((quote as any).launchedProjectId);

  const handleCopyClientLink = (mode: 'both' | 'presentation' | 'formal') => {
    const modeParam = mode === 'both' ? '' : `&mode=${mode}`;
    const url = `${window.location.origin}${window.location.pathname}?quoteId=${quote.id}&view=client${modeParam}`;
    const label =
      mode === 'presentation'
        ? 'Alleen Presentatie'
        : mode === 'formal'
          ? 'Alleen Formele Offerte'
          : 'Presentatie + Formele Offerte';
    setShareOpen(false);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => onShowToast?.(`Klantlink gekopieerd (${label})!`))
        .catch(() => window.prompt('Kopieer deze link:', url));
    } else {
      window.prompt('Kopieer deze link:', url);
    }
  };

  return (
    <div className="w-full no-print">
      <div className="bg-white px-4 py-3 rounded-card border border-line mb-6 w-full max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Back + Clean Step Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium text-ink-muted hover:text-ink hover:bg-selected transition-colors shrink-0 cursor-pointer mr-1"
            title="Terug naar overzicht"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Overzicht</span>
          </button>

          <div className="h-5 w-px bg-selected mr-1 shrink-0" />

          {!isSigned && (
            <button
              onClick={() => setActiveTab('builder')}
              className={`flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors shrink-0 cursor-pointer ${
                activeTab === 'builder'
                  ? 'bg-selected text-ink'
                  : 'text-ink-muted hover:text-ink hover:bg-hover'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>1. Samenstellen</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('presentation')}
            className={`flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors shrink-0 cursor-pointer ${
              activeTab === 'presentation'
                ? 'bg-selected text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-hover'
            }`}
          >
            <Presentation className="w-3.5 h-3.5" />
            <span>2. Presentatie</span>
          </button>

          <button
            onClick={() => setActiveTab('preview')}
            className={`flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors shrink-0 cursor-pointer ${
              activeTab === 'preview'
                ? 'bg-selected text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-hover'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>3. PDF Offerte</span>
            {isSigned && <span className="w-2 h-2 rounded-full bg-success" title="Digitaal ondertekend" />}
          </button>

          <button
            onClick={() => setActiveTab('timeline')}
            className={`flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors shrink-0 cursor-pointer ${
              activeTab === 'timeline'
                ? 'bg-hover text-ink'
                : 'text-ink-subtle hover:text-ink hover:bg-hover'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Fasering</span>
          </button>

          <button
            onClick={() => setActiveTab('activity')}
            className={`flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors shrink-0 cursor-pointer ${
              activeTab === 'activity'
                ? 'bg-hover text-ink'
                : 'text-ink-subtle hover:text-ink hover:bg-hover'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Activiteit</span>
          </button>
        </div>

        {/* Right: Primary Actions + Compact "Meer" Dropdown */}
        <div className="flex flex-wrap items-center gap-2 relative">
          {isSigned && onLaunchProject && (
            isLaunched ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-control text-xs font-semibold bg-success-soft text-success border border-success/25">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Project gestart</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onLaunchProject}
                disabled={isLaunchingProject}
                className="flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-success hover:bg-success/85 text-white transition-colors cursor-pointer disabled:opacity-50"
                title="Maak in 1 klik klant, project (5 fases) en OneDrive-map aan"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>{isLaunchingProject ? 'Opstarten...' : 'Start Project'}</span>
              </button>
            )
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                setShareOpen((v) => !v);
              }}
              className="flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-selected hover:bg-line-strong text-ink transition-colors cursor-pointer"
              title="Kies wat je met de klant wilt delen"
            >
              <Link className="w-3.5 h-3.5" />
              <span>Deel met klant</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {shareOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShareOpen(false)} />
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-card shadow-overlay border border-line p-2 z-40 space-y-1">
                  <div className="px-2.5 py-1 text-xs font-semibold text-ink-subtle">
                    Kies link voor klant
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyClientLink('both')}
                    className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-control hover:bg-selected text-left cursor-pointer transition-colors"
                  >
                    <Link className="w-3.5 h-3.5 text-ink mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-ink">Presentatie + Formele offerte</div>
                      <div className="text-xs text-ink-muted">Allebei zichtbaar + digitaal tekenen</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyClientLink('presentation')}
                    className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-control hover:bg-selected text-left cursor-pointer transition-colors"
                  >
                    <Presentation className="w-3.5 h-3.5 text-ink mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-ink">Alleen Presentatie</div>
                      <div className="text-xs text-ink-muted">Enkel doorklik-presentatie + tekenen</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyClientLink('formal')}
                    className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-control hover:bg-selected text-left cursor-pointer transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-ink mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-ink">Alleen Formele offerte</div>
                      <div className="text-xs text-ink-muted">Direct naar offerte, PDF + tekenen</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            onClick={onExportPdf}
            disabled={isExportingPdf}
            className="flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-ink hover:bg-ink/85 text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExportingPdf ? 'Genereren...' : 'Download PDF'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className="flex items-center gap-1 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-hover hover:bg-line-strong text-ink-muted transition-colors cursor-pointer"
              title="Meer acties"
            >
              <MoreHorizontal className="w-4 h-4" />
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>

            {moreOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMoreOpen(false)} />
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-card shadow-overlay border border-line p-1.5 z-40 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      onOpenPresentation();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-control text-xs font-medium text-ink-muted hover:bg-selected cursor-pointer text-left"
                  >
                    <Play className="w-3.5 h-3.5 text-ink" />
                    <span>Fullscreen presenteren</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      onOpenEmailModal();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-control text-xs font-medium text-ink-muted hover:bg-selected cursor-pointer text-left"
                  >
                    <Mail className="w-3.5 h-3.5 text-ink" />
                    <span>E-mail naar klant sturen</span>
                  </button>
                  {onOpenSignatureModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        onOpenSignatureModal();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-control text-xs font-medium text-ink-muted hover:bg-selected cursor-pointer text-left"
                    >
                      <PenTool className="w-3.5 h-3.5 text-success" />
                      <span>{isSigned ? 'Handtekening bekijken' : 'Digitaal ondertekenen'}</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
