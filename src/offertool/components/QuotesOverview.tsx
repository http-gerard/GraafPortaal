import { formatDay, MONEY } from '../utils/format';
import React, { useState, useEffect } from 'react';
import { QuoteData } from '../types';
import { BillitOrder, fetchBillitOrders } from '../../lib/portalApi';
import { 
  Plus, 
  Search, 
  ArrowRight, 
  Copy, 
  Trash2, Link, 
  Building2, 
  Calendar,
  FileText,
  Layers,
  Sparkles,
  Receipt,
  Activity,
  CheckCircle2,
  PenTool,
  Presentation,
  RefreshCw,
  Rocket
} from 'lucide-react';

interface QuotesOverviewProps {
  onShowToast?: (msg: string) => void;
  quotes: QuoteData[];
  currentQuoteId: string;
  onSelectQuote: (id: string, targetTab?: 'builder' | 'presentation' | 'preview') => void;
  onCreateQuote: () => void;
  onOpenAiGenerator: () => void;
  onDuplicateQuote: (id: string) => void;
  onDeleteQuote: (id: string) => void;
  onLaunchProject?: (quote: QuoteData) => void;
}

export const QuotesOverview: React.FC<QuotesOverviewProps> = ({
  quotes,
  currentQuoteId,
  onSelectQuote,
  onCreateQuote,
  onOpenAiGenerator,
  onDuplicateQuote,
  onDeleteQuote,
  onShowToast,
  onLaunchProject,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [billitOrders, setBillitOrders] = useState<BillitOrder[]>([]);
  const [billitLoading, setBillitLoading] = useState(false);

  const loadBillit = async (force = false) => {
    setBillitLoading(true);
    try {
      const orders = await fetchBillitOrders(force);
      setBillitOrders(orders);
    } catch {
      // ignore if Billit unavailable
    } finally {
      setBillitLoading(false);
    }
  };

  useEffect(() => {
    loadBillit(false);
  }, []);

  const findBillitMatches = (q: QuoteData): BillitOrder[] => {
    const company = (q.client?.companyName || '').trim().toLowerCase();
    const num = (q.quoteNumber || '').trim().toLowerCase();
    if (!company && !num) return [];
    return billitOrders.filter((o) => {
      const cp = (o.counterPartyName || '').toLowerCase();
      const ref = `${o.orderNumber} ${o.reference}`.toLowerCase();
      return (company && company.length > 2 && (cp.includes(company) || company.includes(cp))) || (num && ref.includes(num));
    });
  };

  // Helper to calculate totals
  const getQuoteTotals = (q: QuoteData) => {
    const items = q?.items || [];
    const selected = items.filter(i => i.selected);
    const oneOffSubtotal = selected
      .filter(i => i.billingType === 'one_off')
      .reduce((acc, curr) => acc + ((Number(curr.price) || 0) * (Number(curr.quantity) || 1)), 0);
    
    const monthlySubtotal = selected
      .filter(i => i.billingType === 'monthly')
      .reduce((acc, curr) => acc + ((Number(curr.price) || 0) * (Number(curr.quantity) || 1)), 0);

    const discountVal = Number(q?.overallDiscountValue) || 0;
    const discount = q?.overallDiscountType === 'percentage'
      ? (oneOffSubtotal * discountVal) / 100
      : discountVal;

    const finalOneOff = Math.max(0, oneOffSubtotal - discount);
    return { finalOneOff, monthlySubtotal };
  };

  const filteredQuotes = quotes.filter(q => {
    const term = (searchQuery || '').toLowerCase();
    return (
      (q.projectName || '').toLowerCase().includes(term) ||
      (q.client?.companyName || '').toLowerCase().includes(term) ||
      (q.client?.contactPerson || '').toLowerCase().includes(term) ||
      (q.quoteNumber || '').toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">
            Offertes
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Overzicht van al uw offertes met live engagement tracking, facturatiekoppeling en AI generatie.
          </p>
        </div>

        <div className="flex items-center gap-2 sm:shrink-0 flex-wrap">
          <button
            onClick={() => loadBillit(true)}
            disabled={billitLoading}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-white hover:bg-hover border border-line text-ink-muted text-sm font-medium rounded-control transition-colors cursor-pointer"
            title="Live betaal- en verzendstatus ophalen uit Billit (alleen lezen)"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-ink ${billitLoading ? 'animate-spin' : ''}`} />
            <span>Billit Status Sync</span>
          </button>

          {/* AI Generator Button */}
          <button
            onClick={onOpenAiGenerator}
            className="inline-flex items-center justify-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-selected hover:bg-line-strong text-ink text-sm font-medium rounded-control transition-colors shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 fill-current" />
            <span>AI Offerte via Notities</span>
          </button>

          {/* New Blank Quote Button */}
          <button
            onClick={onCreateQuote}
            className="inline-flex items-center justify-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-ink hover:bg-ink/85 text-white text-sm font-medium rounded-control transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-white" />
            <span>Nieuwe Offerte</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="p-0">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Zoek op klantnaam, project of offertenummer..."
            className="w-full pl-10 pr-4 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
          />
        </div>
      </div>

      {/* List of Quotes */}
      <div className="space-y-3">
        {filteredQuotes.length === 0 ? (
          <div className="bg-white border border-line rounded-card p-6 text-center">
            <Layers className="w-10 h-10 text-ink-subtle mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-ink">Geen offertes gevonden</h3>
            <p className="text-xs text-ink-muted mt-1">
              Er zijn geen offertes die overeenkomen met uw zoekopdracht.
            </p>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="mt-3 px-3.5 min-h-11 py-1.5 sm:min-h-9 text-sm font-medium text-white bg-ink rounded-control hover:bg-ink/85 transition-colors"
              >
                Wis zoekopdracht
              </button>
            )}
          </div>
        ) : (
          filteredQuotes.map((q) => {
            const { finalOneOff, monthlySubtotal } = getQuoteTotals(q);
            const selectedServicesCount = (q.items || []).filter(i => i.selected).length;
            const isSigned = !!q.digitalSignature || q.status === 'akkoord';
            const invoiceCount = q.invoices?.length || 0;

            return (
              <div
                key={q.id}
                className="bg-white border border-line transition-colors duration-150 rounded-card p-4 hover:border-line-strong"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  
                  {/* Left: Project & Client Details */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-md bg-selected flex items-center justify-center font-semibold text-ink text-sm shrink-0">
                      {q.client?.companyName ? q.client?.companyName.substring(0, 2).toUpperCase() : 'SG'}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => onSelectQuote(q.id, isSigned ? 'preview' : 'builder')}
                          className="font-medium text-ink text-sm hover:text-ink hover:underline text-left transition-colors cursor-pointer"
                        >
                          {q.projectName || 'Naamloos project'}
                        </button>
                        <span className="text-xs tabular-nums font-semibold text-ink-muted bg-canvas px-1.5 py-0.5 rounded-md border border-line">
                          {q.quoteNumber}
                        </span>
                        
                        {/* Status Badges */}
                        {isSigned && (
                          <span className="text-xs font-semibold bg-success-soft text-success px-2 py-0.5 rounded-md flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-success" />
                            Ondertekend
                          </span>
                        )}

                        {!isSigned && q.status === 'verzonden' && (
                          <span className="text-xs font-semibold bg-info-soft text-info px-2 py-0.5 rounded-md">
                            Verzonden
                          </span>
                        )}

                        {invoiceCount > 0 && (
                          <span className="text-xs font-semibold bg-info-soft text-info px-2 py-0.5 rounded-md border border-info/25">
                            {invoiceCount}x Factuur
                          </span>
                        )}

                        {(() => {
                          const matches = findBillitMatches(q);
                          if (matches.length === 0) return null;
                          const paidOrder = matches.find((m) => m.paid);
                          const sentOrder = matches.find((m) => m.isSent);
                          const latest = paidOrder || sentOrder || matches[0];
                          return (
                            <span
                              className={`text-xs font-semibold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                                latest.paid
                                  ? 'bg-success-soft text-success border-success/25'
                                  : latest.overdue
                                  ? 'bg-danger-soft text-danger border-danger/25'
                                  : latest.isSent
                                  ? 'bg-info-soft text-info border-info/25'
                                  : 'bg-hover text-ink-muted border-line'
                              }`}
                              title={`Billit #${latest.orderNumber} (${latest.counterPartyName}) — €${latest.totalIncl.toLocaleString('nl-BE', MONEY)} incl. btw`}
                            >
                              <Receipt className="w-3 h-3" />
                              {latest.paid
                                ? `Billit: Betaald (#${latest.orderNumber})`
                                : latest.overdue
                                ? `Billit: Vervallen (#${latest.orderNumber})`
                                : latest.isSent
                                ? `Billit: Uitgestuurd (#${latest.orderNumber})`
                                : `Billit: Concept (#${latest.orderNumber})`}
                            </span>
                          );
                        })()}


                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted mt-1">
                        <span className="font-semibold text-ink flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-ink-muted" />
                          {q.client?.companyName || 'Geen klant ingevuld'}
                        </span>
                        {q.client?.contactPerson && (
                          <>
                            <span>•</span>
                            <span>{q.client?.contactPerson}</span>
                          </>
                        )}
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-ink-muted" />
                          {formatDay(q.createdAt)}
                        </span>
                        <span>•</span>
                        <span>{selectedServicesCount} diensten</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Price & Quick Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between md:justify-end gap-4 md:shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-line">
                    
                    {/* Amount */}
                    <div className="text-left md:text-right">
                      <div className="text-sm font-semibold text-ink tabular-nums">
                        € {(Number(finalOneOff) || 0).toLocaleString('nl-BE', MONEY)}
                      </div>
                      {monthlySubtotal > 0 && (
                        <div className="text-xs font-semibold text-ink bg-selected px-1.5 py-0.5 rounded-md mt-0.5">
                          + € {(Number(monthlySubtotal) || 0).toLocaleString('nl-BE', MONEY)}/mnd
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(q.status === 'akkoord' || !!q.digitalSignature) && onLaunchProject && (
                        (q as any).launchedProjectId ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-success-soft text-success border border-success/25 text-xs font-semibold rounded-md">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span className="hidden lg:inline">Gestart</span>
                          </span>
                        ) : (
                          <button
                            onClick={() => onLaunchProject(q)}
                            className="flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-success hover:bg-success/85 text-white text-sm font-medium rounded-control transition-colors cursor-pointer disabled:opacity-50"
                            title="Vul de projectgegevens in en start het project"
                          >
                            <Rocket className="w-3.5 h-3.5" />
                            <span className="hidden lg:inline">
                              Start Project
                            </span>
                          </button>
                        )
                      )}

                      <button
                        onClick={() => onSelectQuote(q.id, 'presentation')}
                        className="flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-panel border border-line-strong hover:bg-hover text-ink text-sm font-medium rounded-control transition-colors cursor-pointer"
                        title="Open Studio Graaf Presentatie & AI Sparring"
                      >
                        <Presentation className="w-3.5 h-3.5" />
                        <span className="hidden lg:inline">Presentatie</span>
                      </button>

                      <button
                        onClick={() => onSelectQuote(q.id, isSigned ? 'preview' : 'builder')}
                        className="flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-selected hover:bg-line-strong text-ink text-sm font-medium rounded-control transition-colors cursor-pointer"
                        title="Offerte openen en bewerken"
                      >
                        <span>{isSigned ? 'Bekijken' : 'Aanpassen'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => onSelectQuote(q.id, 'preview')}
                        className="p-1.5 text-ink-muted hover:text-ink hover:bg-selected rounded-control transition-colors border border-line cursor-pointer"
                        title="Bekijk PDF Voorbeeld"
                      >
                        <FileText className="w-4 h-4" />
                      </button>

                      {/* Share Link */}
                      <button
                        onClick={() => {
                          const url = window.location.origin + window.location.pathname + '?quoteId=' + q.id + '&view=client';
              const input = document.createElement('input');
              input.value = url;
              document.body.appendChild(input);
              input.select();
              try {
                document.execCommand('copy');
                if (onShowToast) {
                  onShowToast('Klant-link gekopieerd!');
                } else {
                  alert('Klant-link gekopieerd!');
                }
              } catch(e) {
                window.prompt('Kopieer deze link:', url);
              }
              document.body.removeChild(input);
                        }}
                        className="p-1.5 text-ink-muted hover:text-ink hover:bg-selected rounded-control transition-colors border border-line cursor-pointer"
                        title="Kopieer unieke link voor de klant"
                      >
                        <Link className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => onDuplicateQuote(q.id)}
                        className="p-1.5 text-ink-muted hover:text-ink hover:bg-selected rounded-control transition-colors border border-line cursor-pointer"
                        title="Dupliceer deze offerte"
                      >
                        <Copy className="w-4 h-4" />
                      </button>

                      <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm('Weet je zeker dat je deze offerte wilt verwijderen?')) {
                              onDeleteQuote(q.id);
                            }
                          }}
                          className={`flex items-center p-1.5 rounded-control transition-colors border cursor-pointer ${
                            confirmDeleteId === q.id 
                              ? 'bg-danger text-white border-danger' 
                              : 'text-ink-muted hover:text-danger hover:bg-danger-soft border-line'
                          }`}
                          title="Verwijder offerte"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                    </div>

                  </div>

                </div>
              </div>
            );
          })
        )}
      </div>

    </div>
  );
};
