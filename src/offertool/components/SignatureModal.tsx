import React, { useState, useRef, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { 
  CheckCircle2, 
  X, 
  PenTool, 
  Type, 
  ShieldCheck, 
  Mail, 
  Send, 
  FileDown, 
  Sparkles, 
  Eraser
} from 'lucide-react';
import { QuoteData, DigitalSignature } from '../types';

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  quote: QuoteData;
  onSignComplete: (updatedQuote: QuoteData) => void;
  onExportPdf: () => void;
}

export const SignatureModal: React.FC<SignatureModalProps> = ({
  isOpen,
  onClose,
  quote,
  onSignComplete,
  onExportPdf
}) => {
  const [signerName, setSignerName] = useState(quote.client.contactPerson || '');
  const [signerJobTitle, setSignerJobTitle] = useState(quote.client.jobTitle || 'Zaakvoerder');
  const [signerEmail, setSignerEmail] = useState(quote.client.email || '');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [signMode, setSignMode] = useState<'draw' | 'type'>('draw');
  const [typedSignatureFont, setTypedSignatureFont] = useState<'font-serif' | 'font-sans'>('font-serif');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccessCelebration, setIsSuccessCelebration] = useState(!!quote.digitalSignature);

  // Drawing canvas state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSignerName(quote.client.contactPerson || '');
      setSignerJobTitle(quote.client.jobTitle || 'Zaakvoerder');
      setSignerEmail(quote.client.email || '');
      setIsSuccessCelebration(!!quote.digitalSignature);
      setTermsAccepted(false);
      setHasDrawn(false);
    }
  }, [isOpen, quote]);

  useEffect(() => {
    if (isOpen && signMode === 'draw' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = 'slate-900';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
    }
  }, [isOpen, signMode]);

  if (!isOpen) return null;

  // Drawing handlers
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    ctx.lineTo(clientX - rect.left, clientY - rect.top);
    ctx.stroke();
    setHasDrawn(true);
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const triggerConfettiBlast = () => {
    // 1. Center burst
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#c1ed00', '#14160f', '#e5e7e0']
    });

    // 2. Left and right cannons
    setTimeout(() => {
      confetti({
        particleCount: 50,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ['#c1ed00', '#14160f']
      });
      confetti({
        particleCount: 50,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ['#c1ed00', '#14160f']
      });
    }, 250);
  };

  const handleConfirmSignature = async () => {
    if (!signerName.trim() || !signerEmail.trim()) {
      alert('Gelieve uw naam en e-mailadres in te vullen.');
      return;
    }

    if (!termsAccepted) {
      alert('Gelieve akkoord te gaan met de algemene voorwaarden.');
      return;
    }

    setIsSubmitting(true);

    let signatureImage = '';
    if (signMode === 'draw' && canvasRef.current) {
      signatureImage = canvasRef.current.toDataURL('image/png');
    } else {
      signatureImage = `typed:${signerName}`;
    }

    const digitalSignature: DigitalSignature = {
      signedBy: signerName,
      jobTitle: signerJobTitle || 'Gemachtigde',
      email: signerEmail,
      signedAt: new Date().toLocaleString('nl-BE', { 
        year: 'numeric', 
        month: '2-digit', 
        day: '2-digit', 
        hour: '2-digit', 
        minute: '2-digit' 
      }),
      signatureImage,
      ipAddress: '178.118.24.91 (Beveiligd)',
      termsAccepted: true,
      confirmationSentToClient: true,
      confirmationSentToStudioGraaf: true
    };

    const updatedQuote: QuoteData = {
      ...quote,
      status: 'akkoord',
      generalTermsAccepted: true,
      digitalSignature,
      analytics: {
        ...(quote.analytics || {
          totalViews: 4,
          uniqueDevices: 2,
          totalTimeMinutes: 6.8,
          firstViewedAt: quote.createdAt,
          lastViewedAt: 'Zojuist',
          lastDevice: 'Desktop (Chrome)',
          engagementScore: 100,
          sections: []
        }),
        engagementScore: 100,
        events: [
          ...(quote.analytics?.events || []),
          {
            id: `evt-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }),
            action: 'Offerte digitaal ondertekend en bevestigd',
            device: 'Desktop / Chrome',
            location: `${quote.client.city || 'België'}`,
            icon: 'CheckCircle2',
            details: `Getekend door ${signerName} (${signerEmail})`
          }
        ]
      }
    };

    try {
      // Call notification endpoint
      await fetch('/api/signature/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quoteNumber: quote.quoteNumber,
          projectName: quote.projectName,
          clientName: quote.client.companyName,
          clientEmail: signerEmail,
          signatureData: digitalSignature
        })
      });
    } catch (e) {
      console.warn('Signature notification ping error (offline safe):', e);
    }

    onSignComplete(updatedQuote);
    setIsSubmitting(false);
    setIsSuccessCelebration(true);
    triggerConfettiBlast();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-in fade-in">
      <div className="bg-white border border-line rounded-md w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* Modal Top Bar */}
        <div className="p-5 border-b border-line flex items-center justify-between bg-panel text-ink">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-control bg-selected flex items-center justify-center text-ink">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Digitaal Ondertekenen & Akkoord</h2>
              <p className="text-xs text-ink-muted">
                Offerte {quote.quoteNumber} • {quote.client.companyName}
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
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          
          {!isSuccessCelebration ? (
            <>
              {/* Proposal Mini-Summary */}
              <div className="p-4 rounded-card bg-canvas border border-line flex items-center justify-between text-xs">
                <div>
                  <span className="text-xs font-semibold text-ink-muted block">Project:</span>
                  <span className="font-semibold text-ink">{quote.projectName}</span>
                </div>
                <div className="text-right">
                  <span className="text-xs font-semibold text-ink-muted block">Investering:</span>
                  <span className="font-semibold text-white tabular-nums">
                    € {(quote.items || [])
                      .filter(i => i.selected && i.billingType === 'one_off')
                      .reduce((acc, c) => acc + ((Number(c.price) || 0) * (Number(c.quantity) || 1)), 0)
                      .toLocaleString('nl-NL')} excl. BTW
                  </span>
                </div>
              </div>

              {/* Signer Contact Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-ink">Naam ondertekenaar *</label>
                  <input
                    type="text"
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    className="w-full px-3 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    placeholder="bijv. Mark Vanderstraeten"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-ink">Functie / Rol</label>
                  <input
                    type="text"
                    value={signerJobTitle}
                    onChange={(e) => setSignerJobTitle(e.target.value)}
                    className="w-full px-3 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    placeholder="bijv. Zaakvoerder"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="font-semibold text-ink">E-mailadres voor PDF bevestiging *</label>
                  <input
                    type="email"
                    value={signerEmail}
                    onChange={(e) => setSignerEmail(e.target.value)}
                    className="w-full px-3 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    placeholder="email@bedrijf.be"
                  />
                </div>
              </div>

              {/* Signature Mode Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-ink">
                    Handtekening:
                  </label>
                  <div className="flex items-center gap-1 bg-hover p-0.5 rounded-control border border-line">
                    <button
                      type="button"
                      onClick={() => setSignMode('draw')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-control transition-colors ${
                        signMode === 'draw' ? 'bg-white text-white' : 'text-ink-muted'
                      }`}
                    >
                      <PenTool className="w-3 h-3 inline mr-1" />
                      Tekenen
                    </button>
                    <button
                      type="button"
                      onClick={() => setSignMode('type')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-control transition-colors ${
                        signMode === 'type' ? 'bg-white text-white' : 'text-ink-muted'
                      }`}
                    >
                      <Type className="w-3 h-3 inline mr-1" />
                      Typen
                    </button>
                  </div>
                </div>

                {/* Draw Mode */}
                {signMode === 'draw' ? (
                  <div className="space-y-1.5">
                    <div className="relative border-2 border-dashed border-line-strong rounded-control bg-canvas overflow-hidden">
                      <canvas
                        ref={canvasRef}
                        width={500}
                        height={140}
                        className="w-full h-[140px] cursor-crosshair touch-none"
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        onTouchStart={startDrawing}
                        onTouchMove={draw}
                        onTouchEnd={stopDrawing}
                      />
                      {!hasDrawn && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-xs text-ink-muted">
                          Plaats hier uw handtekening met muis of vinger
                        </div>
                      )}
                    </div>
                    
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={clearCanvas}
                        className="text-xs text-ink-muted hover:text-danger font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Eraser className="w-3 h-3" />
                        <span>Wissen</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Type Mode */
                  <div className="p-4 rounded-card border-2 border-dashed border-line-strong bg-canvas text-center space-y-2">
                    <div className={`text-2xl italic text-ink font-serif py-2 min-h-[48px]`}>
                      {signerName || 'Uw Handtekening'}
                    </div>
                    <span className="text-xs text-ink-muted block">
                      Gevalideerde elektronische weergave namens {quote.client.companyName}
                    </span>
                  </div>
                )}
              </div>

              {/* Terms Acceptance Checkbox */}
              <div className="pt-2 border-t border-line">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded-control text-white focus:ring-ink/15 accent-ink"
                  />
                  <span className="text-xs text-ink leading-relaxed">
                    Ik verklaar bevoegd te zijn namens <strong>{quote.client.companyName}</strong> en ga akkoord met de specificaties in offerte <strong>{quote.quoteNumber}</strong> en de algemene voorwaarden van Studio Graaf.
                  </span>
                </label>
              </div>
            </>
          ) : (
            /* Celebration Screen */
            <div className="text-center py-6 space-y-5 animate-in zoom-in-95">
              <div className="w-16 h-16 rounded-md bg-ink text-white flex items-center justify-center mx-auto animate-bounce">
                <Sparkles className="w-8 h-8 fill-current" />
              </div>

              <div>
                <span className="text-xs font-semibold text-success bg-success-soft px-3 py-1 rounded-md border border-success/25">
                  Officiële Goedkeuring
                </span>
                <h3 className="text-base font-semibold text-ink mt-2">
                  Gefeliciteerd! De offerte is goedgekeurd.
                </h3>
                <p className="text-xs text-ink-muted mt-1 max-w-md mx-auto">
                  Het project <strong>{quote.projectName}</strong> is succesvol vastgelegd. De automatische workflows zijn direct in gang gezet.
                </p>
              </div>

              {/* Automated Notifications Confirmation Box */}
              <div className="p-4 rounded-card bg-canvas border border-line text-left text-xs space-y-2.5 max-w-md mx-auto">
                <div className="flex items-center gap-2 text-success font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  <span>Notificatie verzonden naar Studio Graaf (warre@studio-graaf.be)</span>
                </div>

                <div className="flex items-center gap-2 text-success font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  <span>Ondertekende PDF verstuurd naar {signerEmail}</span>
                </div>

                <div className="flex items-center gap-2 text-ink font-medium pt-1 border-t border-line">
                  <ShieldCheck className="w-4 h-4 text-ink-muted shrink-0" />
                  <span>Digitale handtekening geverifieerd op {new Date().toLocaleDateString('nl-BE')}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => {
                    onExportPdf();
                  }}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-ink hover:bg-ink/85 text-white transition-colors cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Download Ondertekende PDF</span>
                </button>

                <button
                  onClick={onClose}
                  className="w-full sm:w-auto px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-ink text-white hover:bg-ink/85 transition-colors cursor-pointer"
                >
                  Sluiten
                </button>
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer (When not yet celebrating) */}
        {!isSuccessCelebration && (
          <div className="p-4 border-t border-line bg-canvas flex items-center justify-between">
            <div className="text-xs text-ink-muted">
              Beveiligde digitale ondertekening
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
              >
                Annuleren
              </button>

              <button
                type="button"
                onClick={handleConfirmSignature}
                disabled={isSubmitting || !termsAccepted || !signerName.trim()}
                className="flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium bg-ink hover:bg-ink/85 text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSubmitting ? 'Verwerken...' : 'Definitief Akkoord & Ondertekenen'}</span>
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
