import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ExternalLink } from 'lucide-react';
import { CustomPresentationFile } from '../types';

interface Props {
  quoteId: string;
  file: CustomPresentationFile;
  /** Pagina vanaf 0; enkel voor PDF. Een HTML-presentatie heeft haar eigen navigatie. */
  page: number;
  onPageCount: (count: number) => void;
}

const loadPdf = async (url: string) => {
  // Pas laden wanneer er echt een PDF getoond wordt: de meeste offertes hebben er geen
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs.getDocument({ url });
};

/** Toont een zelf gemaakte presentatie. PDF per pagina, zodat het ook op een telefoon werkt. */
export const CustomPresentation: React.FC<Props> = ({ quoteId, file, page, onPageCount }) => {
  const url = `/api/quotes/${quoteId}/presentation?v=${encodeURIComponent(file.uploadedAt)}`;
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setPdf(null);
    setFailed(false);
    onPageCount(0);
    if (file.type !== 'pdf') return;

    let task: Awaited<ReturnType<typeof loadPdf>> | undefined;
    let cancelled = false;
    (async () => {
      try {
        task = await loadPdf(url);
        if (cancelled) return void task.destroy();
        const doc = await task.promise;
        if (cancelled) return;
        setPdf(doc);
        onPageCount(doc.numPages);
      } catch (err) {
        if (cancelled) return;
        console.error('Presentatie laden mislukt:', err);
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      task?.destroy();
    };
  }, [url, file.type]);

  useEffect(() => {
    if (!frameRef.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(frameRef.current);
    return () => observer.disconnect();
  }, [file.type]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!pdf || !canvas || !width) return;
    let render: { cancel: () => void } | undefined;
    let cancelled = false;
    (async () => {
      try {
        const current = await pdf.getPage(Math.min(page, pdf.numPages - 1) + 1);
        if (cancelled) return;
        const scale = (width / current.getViewport({ scale: 1 }).width) * Math.min(window.devicePixelRatio || 1, 2);
        const viewport = current.getViewport({ scale });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const job = current.render({ canvas, viewport });
        render = job;
        await job.promise;
      } catch (err: any) {
        if (cancelled || err?.name === 'RenderingCancelledException') return;
        console.error('Pagina tonen mislukt:', err);
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      render?.cancel();
    };
  }, [pdf, page, width]);

  if (file.type === 'html') {
    return (
      <div className="space-y-2">
        <iframe
          src={url}
          title="Presentatie"
          sandbox="allow-scripts allow-popups"
          allowFullScreen
          className="w-full aspect-video min-h-[420px] bg-white border border-line rounded-card"
        />
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink">
          <ExternalLink size={13} /> Op volledig scherm openen
        </a>
      </div>
    );
  }

  return (
    <div ref={frameRef} className="w-full bg-white border border-line rounded-card overflow-hidden">
      {failed ? (
        <p role="alert" className="p-6 text-sm text-ink-muted text-center">
          De presentatie kon niet geladen worden. <a href={url} target="_blank" rel="noreferrer" className="text-ink underline">Open ze hier</a>.
        </p>
      ) : (
        <>
          {!pdf && <div className="aspect-video flex items-center justify-center text-sm text-ink-muted">Presentatie wordt geladen…</div>}
          <canvas ref={canvasRef} role="img" aria-label={`Presentatie, pagina ${page + 1}`} className={pdf ? 'block w-full h-auto' : 'hidden'} />
        </>
      )}
    </div>
  );
};
