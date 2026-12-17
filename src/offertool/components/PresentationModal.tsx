import React, { useState, useEffect } from 'react';
import { QuoteData } from '../types';
import { buildDefaultSlidesFromQuote, StudioGraafSlide } from '../data/studioGraafSkill';
import { StudioGraafSlideCanvas } from './StudioGraafSlideCanvas';
import { CustomPresentation } from './CustomPresentation';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface PresentationModalProps {
  isOpen: boolean;
  onClose: () => void;
  quote: QuoteData;
}

export const PresentationModal: React.FC<PresentationModalProps> = ({ isOpen, onClose, quote }) => {
  const [slideIdx, setSlideIdx] = useState(0);

  const slides: StudioGraafSlide[] =
    Array.isArray(quote.presentationSlides) && quote.presentationSlides.length > 0
      ? quote.presentationSlides
      : buildDefaultSlidesFromQuote(quote, {
          minMonths: quote.minMonths ?? 3,
          externalPartner: Boolean(quote.externalPartner),
        });
  const [customPages, setCustomPages] = useState(0);
  const slideCount = quote.customPresentation ? customPages : slides.length;

  useEffect(() => {
    if (!isOpen) return;
    setSlideIdx(0);
  }, [isOpen, quote.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === ' ') setSlideIdx((i) => Math.min(slideCount - 1, i + 1));
      if (e.key === 'ArrowLeft') setSlideIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, slideCount]);

  if (!isOpen) return null;

  const safeIdx = Math.min(slideIdx, Math.max(0, slideCount - 1));
  const activeSlide = slides[safeIdx];

  return (
    <div className="fixed inset-0 z-[200] bg-black flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[1440px]">
        {quote.customPresentation ? (
          <CustomPresentation quoteId={quote.id} file={quote.customPresentation} page={safeIdx} onPageCount={setCustomPages} />
        ) : activeSlide && (
          <StudioGraafSlideCanvas
            slide={activeSlide}
            slideIndex={safeIdx}
            totalSlides={slideCount}
            quote={quote}
          />
        )}
      </div>

      <div className="mt-4 flex items-center gap-4 text-white">
        <button
          onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
          disabled={safeIdx === 0}
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer transition-colors"
          title="Vorige dia (←)"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <span className="text-sm font-semibold">
          {String(safeIdx + 1).padStart(2, '0')} / {String(slideCount).padStart(2, '0')}
        </span>

        <button
          onClick={() => setSlideIdx((i) => Math.min(slideCount - 1, i + 1))}
          disabled={safeIdx >= slideCount - 1}
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer transition-colors"
          title="Volgende dia (→)"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <button
          onClick={onClose}
          className="ml-4 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-white/10 hover:bg-white/20 text-sm font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" /> Sluiten (Esc)
        </button>
      </div>
    </div>
  );
};
