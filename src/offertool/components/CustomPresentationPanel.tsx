import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2, Upload } from 'lucide-react';
import { CustomPresentationFile, QuoteData } from '../types';
import { CustomPresentation } from './CustomPresentation';

const MAX_MB = 40;

interface UploadProps {
  quote: QuoteData;
  onUpdateQuote: (quote: QuoteData) => void;
  onShowToast?: (message: string) => void;
  label?: string;
}

export const PresentationUploadButton: React.FC<UploadProps> = ({ quote, onUpdateQuote, onShowToast, label = 'Eigen presentatie uploaden' }) => {
  const [uploading, setUploading] = useState(false);
  // Uploaden duurt even: bewaar daarna op de offerte zoals ze dan is
  const latest = useRef(quote);
  useEffect(() => {
    latest.current = quote;
  });

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(pdf|pptx|html?)$/i.test(file.name)) return onShowToast?.('Kies een PDF-, PowerPoint- of HTML-bestand.');
    if (file.size > MAX_MB * 1024 * 1024) return onShowToast?.(`Dit bestand is groter dan ${MAX_MB} MB.`);

    const quoteId = quote.id;
    setUploading(true);
    try {
      const res = await fetch(`/api/quotes/${quoteId}/presentation?name=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Uploaden is mislukt. Probeer het opnieuw.');
      if (latest.current.id !== quoteId) throw new Error('Je opende intussen een andere offerte. Upload de presentatie opnieuw.');
      onUpdateQuote({ ...latest.current, customPresentation: data.presentation as CustomPresentationFile });
      onShowToast?.('De klant ziet nu jouw eigen presentatie.');
    } catch (err: any) {
      onShowToast?.(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <label
      className={`inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control border border-line-strong bg-white hover:bg-hover text-sm font-medium text-ink focus-within:ring-2 focus-within:ring-ink/15 ${
        uploading ? 'opacity-50' : 'cursor-pointer'
      }`}
    >
      <Upload className="w-3.5 h-3.5" />
      <span>{uploading ? 'Uploaden…' : label}</span>
      <input type="file" accept=".pdf,.pptx,.html,.htm" onChange={handleFile} disabled={uploading} className="sr-only" />
    </label>
  );
};

/** Vervangt de presentatiestudio zolang er een eigen presentatie ingesteld is. */
export const CustomPresentationPanel: React.FC<UploadProps & { file: CustomPresentationFile }> = ({ file, ...props }) => {
  const { quote, onUpdateQuote, onShowToast } = props;
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  useEffect(() => setPage(0), [file.path]);

  const handleRemove = () => {
    if (!window.confirm('Eigen presentatie verwijderen? De klant ziet dan weer de presentatie van het portaal.')) return;
    onUpdateQuote({ ...quote, customPresentation: undefined });
    onShowToast?.('De klant ziet weer de presentatie van het portaal.');
  };

  const arrow = 'p-2 min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center rounded-control bg-hover hover:bg-line-strong text-ink disabled:opacity-40 cursor-pointer';

  return (
    <div className="max-w-5xl mx-auto space-y-4 pb-12">
      <div className="bg-white rounded-card border border-line p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink">Eigen presentatie</h2>
          <p className="text-xs text-ink-muted break-words">{file.fileName} · dit ziet de klant in plaats van de presentatie van het portaal</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PresentationUploadButton {...props} label="Vervangen" />
          <button
            onClick={handleRemove}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium text-danger hover:bg-danger-soft cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Verwijderen
          </button>
        </div>
      </div>

      <CustomPresentation quoteId={quote.id} file={file} page={page} onPageCount={setPages} />

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button className={arrow} aria-label="Vorige pagina" disabled={page === 0} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={16} />
          </button>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">{page + 1} / {pages}</span>
          <button className={arrow} aria-label="Volgende pagina" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
};
