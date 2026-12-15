import React, { useState } from 'react';
import { QuoteData, ServiceItem, BillingType, TimelinePhase } from '../types';
import { BrandLogo } from './BrandLogo';
import {
  CheckCircle2,
  Check,
  ShieldCheck,
  Pencil,
  Eye,
  Plus,
  Trash2,
} from 'lucide-react';

interface QuotePreviewProps {
  quote: QuoteData;
  onUpdateQuote?: (updated: QuoteData) => void;
  onExportPdf: () => void;
  onExportPptx: () => void;
  onPrint: () => void;
  onAcceptQuote: () => void;
  onOpenSignatureModal?: () => void;
  onOpenInvoiceModal?: () => void;
  isExportingPdf: boolean;
  isExportingPptx: boolean;
}

const cleanCategoryName = (name?: string): string => {
  if (!name) return '';
  return name.replace(/^\d+\.\s*/, '').trim();
};

export const QuotePreview: React.FC<QuotePreviewProps> = ({
  quote,
  onUpdateQuote,
}) => {
  const [isEditing, setIsEditing] = useState(false);

  const isSigned = !!quote.digitalSignature || quote.status === 'akkoord';
  const canEdit = Boolean(onUpdateQuote) && !isSigned;

  // Helpers to update quote fields cleanly (persisted straight to Supabase via App.tsx)
  const updateField = <K extends keyof QuoteData>(key: K, value: QuoteData[K]) => {
    if (!onUpdateQuote) return;
    onUpdateQuote({ ...quote, [key]: value });
  };

  const updateClient = (patch: Partial<QuoteData['client']>) => {
    if (!onUpdateQuote) return;
    onUpdateQuote({ ...quote, client: { ...quote.client, ...patch } });
  };

  const updateSalesRep = (patch: Partial<QuoteData['salesRepresentative']>) => {
    if (!onUpdateQuote) return;
    onUpdateQuote({ ...quote, salesRepresentative: { ...quote.salesRepresentative, ...patch } });
  };

  const updateItem = (itemId: string, patch: Partial<ServiceItem>) => {
    if (!onUpdateQuote) return;
    onUpdateQuote({
      ...quote,
      items: quote.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
    });
  };

  const removeItem = (itemId: string) => {
    if (!onUpdateQuote) return;
    onUpdateQuote({
      ...quote,
      items: quote.items.map((it) => (it.id === itemId ? { ...it, selected: false } : it)),
    });
  };

  const addCustomLine = () => {
    if (!onUpdateQuote) return;
    const defaultCatId =
      activeCategories[0]?.id || quote.categories[0]?.id || 'website-ontwikkeling';
    const newItem: ServiceItem = {
      id: `custom-${Date.now()}`,
      categoryId: defaultCatId,
      name: 'Nieuwe regel / dienst',
      shortDescription: 'Omschrijving van deze dienst of aanpassing',
      detailedScope: ['Concrete oplevering'],
      billingType: 'one_off',
      defaultPrice: 0,
      price: 0,
      quantity: 1,
      unit: 'project',
      selected: true,
      isCustom: true,
    };
    onUpdateQuote({ ...quote, items: [...quote.items, newItem] });
  };

  const updateCategoryValue = (catId: string, patch: { description?: string; businessImpacts?: string[] }) => {
    if (!onUpdateQuote) return;
    onUpdateQuote({
      ...quote,
      categories: quote.categories.map((c) =>
        c.id === catId
          ? { ...c, valueProposition: { ...c.valueProposition, ...patch } }
          : c
      ),
    });
  };

  const updatePhase = (phaseId: string, patch: Partial<TimelinePhase>) => {
    if (!onUpdateQuote) return;
    onUpdateQuote({
      ...quote,
      timelinePhases: (quote.timelinePhases || []).map((p) =>
        p.id === phaseId ? { ...p, ...patch } : p
      ),
    });
  };

  const addPhase = () => {
    if (!onUpdateQuote) return;
    const current = quote.timelinePhases || [];
    const nextPhase: TimelinePhase = {
      id: `phase-${Date.now()}`,
      phaseNumber: current.length + 1,
      title: `Fase ${current.length + 1}`,
      duration: 'Week ' + (current.length + 1),
      description: 'Korte beschrijving van deze fase',
      deliverables: ['Oplevering'],
    };
    onUpdateQuote({ ...quote, timelinePhases: [...current, nextPhase] });
  };

  const removePhase = (phaseId: string) => {
    if (!onUpdateQuote) return;
    const next = (quote.timelinePhases || [])
      .filter((p) => p.id !== phaseId)
      .map((p, idx) => ({ ...p, phaseNumber: idx + 1 }));
    onUpdateQuote({ ...quote, timelinePhases: next });
  };

  // Active categories
  const activeCategories = (quote.categories || []).filter((cat) =>
    quote.items.some((item) => item.categoryId === cat.id && item.selected)
  );

  // Calculations
  const selectedItems = (quote.items || []).filter((i) => i.selected);
  const oneOffItems = selectedItems.filter((i) => i.billingType === 'one_off');
  const monthlyItems = selectedItems.filter((i) => i.billingType === 'monthly');
  const yearlyItems = selectedItems.filter((i) => i.billingType === 'yearly');

  const oneOffSubtotal = oneOffItems.reduce((acc, curr) => acc + (Number(curr.price) || 0) * (Number(curr.quantity) || 1), 0);
  const monthlySubtotal = monthlyItems.reduce((acc, curr) => acc + (Number(curr.price) || 0) * (Number(curr.quantity) || 1), 0);
  const yearlySubtotal = yearlyItems.reduce((acc, curr) => acc + (Number(curr.price) || 0) * (Number(curr.quantity) || 1), 0);

  const discountVal = Number(quote.overallDiscountValue) || 0;
  const discountAmount =
    quote.overallDiscountType === 'percentage'
      ? (oneOffSubtotal * discountVal) / 100
      : discountVal;

  const finalOneOff = Math.max(0, oneOffSubtotal - discountAmount);
  const vatRate = quote.vatRate ?? 21;
  const vatAmount = (finalOneOff * vatRate) / 100;
  const totalInclVat = finalOneOff + vatAmount;

  const repName = quote.salesRepresentative?.name || 'Warre Geerts';
  const repEmail = quote.salesRepresentative?.email || 'warre@studio-graaf.be';

  const inputCls =
    'bg-warning-soft border border-warning/25 rounded-md px-2 py-1 text-ink focus:outline-none focus:ring-2 focus:ring-ink/15 transition-colors';

  return (
    <div className="max-w-[1100px] mx-auto px-4 pb-12 space-y-5">
      {/* Compact Single Control Bar */}
      <div className="no-print bg-white border border-line rounded-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {isSigned ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-success-soft text-success border border-success/25">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Digitaal Ondertekend (vergrendeld)
            </span>
          ) : isEditing ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-warning-soft text-warning border border-warning/25">
              <Pencil className="w-3.5 h-3.5" />
              Bewerkmodus actief — elke aanpassing wordt direct opgeslagen voor de PDF
            </span>
          ) : (
            <span className="text-xs text-ink-muted font-medium">
              {selectedItems.length} geselecteerde diensten · Alle teksten, prijzen en fases zijn handmatig aanpasbaar
            </span>
          )}
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setIsEditing((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              isEditing
                ? 'bg-success hover:bg-success/85 text-white'
                : 'bg-ink hover:bg-ink/85 text-white'
            }`}
          >
            {isEditing ? (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Klaar — Voorbeeld bekijken</span>
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5" />
                <span>Offerte handmatig aanpassen</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Styled Printable Proposal Canvas */}
      <div
        id="quote-printable-document"
        className="bg-white text-ink rounded-card shadow-overlay overflow-hidden border border-line print:border-none print:shadow-none p-6 sm:p-14 space-y-6"
      >
        {/* Top Decorative Brand Bar */}
        <div className="h-2.5 -mx-8 sm:-mx-14 -mt-8 sm:-mt-14 bg-ink" />

        {/* Document Header */}
        <div className="flex flex-col sm:flex-row items-start justify-between gap-6 pb-6 border-b border-line">
          <div className="space-y-2">
            <BrandLogo size="lg" theme="light" />
            {isEditing ? (
              <input
                type="text"
                value={quote.projectName}
                onChange={(e) => updateField('projectName', e.target.value)}
                placeholder="Projectnaam..."
                className={`${inputCls} text-sm font-semibold w-full sm:w-80 block`}
              />
            ) : (
              quote.projectName && (
                <p className="text-xs font-semibold text-ink-muted">{quote.projectName}</p>
              )
            )}
          </div>

          <div className="text-right text-xs text-ink-muted space-y-0.5">
            <p className="font-semibold text-ink">Studio Graaf VOF</p>
            <p>Maaiwanters 10, 2230 Herselt</p>
            <p>BTW: BE 1035.446.987</p>
            <p className="text-ink font-semibold">{repEmail} • www.studio-graaf.be</p>
          </div>
        </div>

        {/* Client Details & Quote Metadata Box */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-canvas p-6 rounded-card border border-line">
          {/* Left: Client info */}
          <div className="space-y-1.5 text-xs">
            <span className="text-xs font-semibold text-ink-subtle block">
              Offerte Bestemd Voor:
            </span>
            {isEditing ? (
              <div className="space-y-2 pt-1">
                <input
                  value={quote.client.companyName}
                  onChange={(e) => updateClient({ companyName: e.target.value })}
                  placeholder="Bedrijfsnaam"
                  className={`${inputCls} w-full font-semibold text-sm`}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={quote.client.contactPerson}
                    onChange={(e) => updateClient({ contactPerson: e.target.value })}
                    placeholder="Contactpersoon"
                    className={`${inputCls} w-full`}
                  />
                  <input
                    value={quote.client.jobTitle || ''}
                    onChange={(e) => updateClient({ jobTitle: e.target.value })}
                    placeholder="Functie (optioneel)"
                    className={`${inputCls} w-full`}
                  />
                </div>
                <input
                  value={quote.client.address}
                  onChange={(e) => updateClient({ address: e.target.value })}
                  placeholder="Straat + nummer"
                  className={`${inputCls} w-full`}
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    value={quote.client.postalCode}
                    onChange={(e) => updateClient({ postalCode: e.target.value })}
                    placeholder="Postcode"
                    className={`${inputCls} w-full`}
                  />
                  <input
                    value={quote.client.city}
                    onChange={(e) => updateClient({ city: e.target.value })}
                    placeholder="Stad"
                    className={`${inputCls} w-full`}
                  />
                  <input
                    value={quote.client.country}
                    onChange={(e) => updateClient({ country: e.target.value })}
                    placeholder="Land"
                    className={`${inputCls} w-full`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={quote.client.vatNumber}
                    onChange={(e) => updateClient({ vatNumber: e.target.value })}
                    placeholder="BTW-nummer"
                    className={`${inputCls} w-full tabular-nums`}
                  />
                  <input
                    value={quote.client.email}
                    onChange={(e) => updateClient({ email: e.target.value })}
                    placeholder="E-mailadres"
                    className={`${inputCls} w-full`}
                  />
                </div>
              </div>
            ) : (
              <>
                <h3 className="text-base font-semibold text-ink">{quote.client.companyName}</h3>
                <p className="text-ink font-medium">
                  T.a.v. {quote.client.contactPerson} {quote.client.jobTitle ? `(${quote.client.jobTitle})` : ''}
                </p>
                <p className="text-ink-muted">{quote.client.address}</p>
                <p className="text-ink-muted">
                  {quote.client.postalCode} {quote.client.city}, {quote.client.country}
                </p>
                <p className="tabular-nums text-ink-muted pt-1">
                  BTW: {quote.client.vatNumber || 'Niet gespecificeerd'} • {quote.client.email}
                </p>
              </>
            )}
          </div>

          {/* Right: Quote Metadata */}
          <div className="space-y-2 text-xs md:border-l md:border-line md:pl-6">
            <span className="text-xs font-semibold text-ink-subtle block">
              Offerte Specificaties:
            </span>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-ink-muted block text-xs">Offertenummer:</span>
                {isEditing ? (
                  <input
                    value={quote.quoteNumber}
                    onChange={(e) => updateField('quoteNumber', e.target.value)}
                    className={`${inputCls} w-full tabular-nums font-semibold mt-0.5`}
                  />
                ) : (
                  <span className="font-semibold tabular-nums text-ink">{quote.quoteNumber}</span>
                )}
              </div>
              <div>
                <span className="text-ink-muted block text-xs">Offertedatum:</span>
                {isEditing ? (
                  <input
                    type="date"
                    value={quote.createdAt}
                    onChange={(e) => updateField('createdAt', e.target.value)}
                    className={`${inputCls} w-full font-semibold mt-0.5`}
                  />
                ) : (
                  <span className="font-semibold text-ink">{quote.createdAt}</span>
                )}
              </div>
              <div>
                <span className="text-ink-muted block text-xs">Geldig tot:</span>
                {isEditing ? (
                  <input
                    type="date"
                    value={quote.validUntil}
                    onChange={(e) => updateField('validUntil', e.target.value)}
                    className={`${inputCls} w-full font-semibold mt-0.5`}
                  />
                ) : (
                  <span className="font-semibold text-ink">{quote.validUntil}</span>
                )}
              </div>
              <div>
                <span className="text-ink-muted block text-xs">Contactpersoon:</span>
                {isEditing ? (
                  <input
                    value={repName}
                    onChange={(e) => updateSalesRep({ name: e.target.value })}
                    className={`${inputCls} w-full font-semibold mt-0.5`}
                  />
                ) : (
                  <span className="font-semibold text-ink">{repName}</span>
                )}
              </div>
            </div>

            <div className="pt-2">
              <span className="text-xs text-ink-muted">Status: </span>
              <span
                className={`inline-flex items-center gap-1 font-semibold text-xs px-2.5 py-0.5 rounded-md border ${
                  (quote.status || 'concept') === 'akkoord'
                    ? 'bg-success-soft text-success border-success/25'
                    : 'bg-white text-ink border-line'
                }`}
              >
                {(quote.status || 'concept').toUpperCase()}
              </span>
            </div>
          </div>
        </div>

        {/* SECTION 1: SPECIFICATION OF SERVICES & PRICING TABLE */}
        <div className="space-y-4 pt-2 page-break-inside-avoid">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-selected text-ink flex items-center justify-center text-xs font-semibold">
                1
              </span>
              <h3 className="text-base font-semibold text-ink">
                Specificatie van Geselecteerde Diensten
              </h3>
            </div>
            {isEditing && (
              <button
                type="button"
                onClick={addCustomLine}
                className="inline-flex items-center gap-1 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-selected hover:bg-line-strong text-ink text-sm font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Eigen regel toevoegen
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-ink text-ink">
                  <th className="py-3 px-3 font-semibold">Dienst / Onderdeel</th>
                  <th className="py-3 px-3 font-semibold">Omschrijving & Scope</th>
                  <th className="py-3 px-3 font-semibold text-center">Aantal</th>
                  <th className="py-3 px-3 font-semibold text-right">Prijs excl.</th>
                  <th className="py-3 px-3 font-semibold text-right">Totaal excl.</th>
                  {isEditing && <th className="py-3 px-2 w-8"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {activeCategories.map((cat) => {
                  const catItems = quote.items.filter((i) => i.categoryId === cat.id && i.selected);
                  if (catItems.length === 0) return null;

                  return (
                    <React.Fragment key={cat.id}>
                      <tr className="bg-canvas font-semibold text-ink">
                        <td colSpan={isEditing ? 6 : 5} className="py-2.5 px-3">
                          <span className="text-xs">{cleanCategoryName(cat.name)}</span>
                        </td>
                      </tr>

                      {catItems.map((item) => {
                        const itemPrice = Number(item.price) || 0;
                        const itemQty = Number(item.quantity) || 1;
                        const lineTotal = itemPrice * itemQty;

                        return (
                          <tr key={item.id} className="hover:bg-hover">
                            <td className="py-3 px-3 font-semibold text-ink align-top min-w-[160px]">
                              {isEditing ? (
                                <div className="space-y-1.5">
                                  <input
                                    value={item.name}
                                    onChange={(e) => updateItem(item.id, { name: e.target.value })}
                                    className={`${inputCls} w-full font-semibold`}
                                  />
                                  <select
                                    value={item.billingType}
                                    onChange={(e) => updateItem(item.id, { billingType: e.target.value as BillingType })}
                                    className={`${inputCls} w-full text-xs font-semibold`}
                                  >
                                    <option value="one_off">Eenmalig</option>
                                    <option value="monthly">Maandelijks (/mnd)</option>
                                    <option value="yearly">Jaarlijks (/jr)</option>
                                  </select>
                                </div>
                              ) : (
                                <>
                                  {item.name}
                                  {item.billingType === 'monthly' && (
                                    <span className="block text-xs text-warning font-semibold mt-0.5">
                                      Maandelijkse Service (SLA)
                                    </span>
                                  )}
                                  {item.billingType === 'yearly' && (
                                    <span className="block text-xs text-ink font-semibold mt-0.5">
                                      Jaarlijkse Service
                                    </span>
                                  )}
                                </>
                              )}
                            </td>

                            <td className="py-3 px-3 text-ink-muted align-top min-w-[240px]">
                              {isEditing ? (
                                <div className="space-y-2">
                                  <textarea
                                    rows={2}
                                    value={item.shortDescription || ''}
                                    onChange={(e) => updateItem(item.id, { shortDescription: e.target.value })}
                                    placeholder="Korte omschrijving..."
                                    className={`${inputCls} w-full text-sm`}
                                  />
                                  <textarea
                                    rows={Math.max(2, (item.detailedScope || []).length)}
                                    value={(item.detailedScope || []).join('\n')}
                                    onChange={(e) =>
                                      updateItem(item.id, {
                                        detailedScope: e.target.value.split('\n'),
                                      })
                                    }
                                    placeholder="Scope-punten (1 per regel)..."
                                    className={`${inputCls} w-full text-xs`}
                                  />
                                </div>
                              ) : (
                                <>
                                  {item.shortDescription && (
                                    <p className="text-ink font-medium leading-relaxed mb-1.5">
                                      {item.shortDescription}
                                    </p>
                                  )}
                                  {item.detailedScope && item.detailedScope.length > 0 && (
                                    <div className="space-y-1">
                                      {item.detailedScope.filter(Boolean).map((sc, si) => (
                                        <div key={si} className="flex items-start gap-1.5 text-xs text-ink-muted leading-snug">
                                          <Check className="w-3 h-3 text-success shrink-0 mt-0.5" />
                                          <span>{sc}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </>
                              )}
                            </td>

                            <td className="py-3 px-3 text-center text-ink align-top font-semibold whitespace-nowrap">
                              {isEditing ? (
                                <div className="flex flex-col items-center gap-1">
                                  <input
                                    type="number"
                                    min={1}
                                    value={item.quantity}
                                    onChange={(e) => updateItem(item.id, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                                    className={`${inputCls} w-16 text-center font-semibold`}
                                  />
                                  <input
                                    value={item.unit || ''}
                                    onChange={(e) => updateItem(item.id, { unit: e.target.value })}
                                    placeholder="eenheid"
                                    className={`${inputCls} w-16 text-center text-xs`}
                                  />
                                </div>
                              ) : (
                                <>
                                  {itemQty}{' '}
                                  {item.billingType === 'yearly' && (item.unit === 'mnd' || item.unit === 'maand')
                                    ? 'jr'
                                    : item.billingType === 'monthly' && (item.unit === 'jr' || item.unit === 'jaar')
                                    ? 'mnd'
                                    : item.unit || 'project'}
                                </>
                              )}
                            </td>

                            <td className="py-3 px-3 text-right text-ink-muted align-top tabular-nums font-medium whitespace-nowrap">
                              {isEditing ? (
                                <input
                                  type="number"
                                  step="0.01"
                                  value={item.price}
                                  onChange={(e) => updateItem(item.id, { price: Number(e.target.value) || 0 })}
                                  className={`${inputCls} w-24 text-right tabular-nums font-semibold`}
                                />
                              ) : (
                                <>€ {itemPrice.toLocaleString('nl-NL', { minimumFractionDigits: 2 })}</>
                              )}
                            </td>

                            <td className="py-3 px-3 text-right font-semibold text-ink align-top tabular-nums whitespace-nowrap">
                              € {lineTotal.toLocaleString('nl-NL', { minimumFractionDigits: 2 })}
                              {item.billingType === 'monthly' ? ' / mnd' : item.billingType === 'yearly' ? ' / jr' : ''}
                            </td>

                            {isEditing && (
                              <td className="py-3 px-2 align-top">
                                <button
                                  type="button"
                                  onClick={() => removeItem(item.id)}
                                  className="p-1 text-ink-subtle hover:text-danger cursor-pointer"
                                  title="Regel verwijderen van offerte"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* SECTION 2: INVESTMENT BREAKDOWN & PAYMENT TERMS */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 page-break-inside-avoid">
          {/* Left: Payment terms & SLA terms */}
          <div className="md:col-span-7 space-y-4">
            <div className="p-5 rounded-card bg-canvas border border-line text-xs space-y-2">
              <span className="font-semibold text-ink block text-xs">
                Betalingsvoorwaarden & Facturatie:
              </span>
              {isEditing ? (
                <textarea
                  rows={4}
                  value={quote.paymentTerms}
                  onChange={(e) => updateField('paymentTerms', e.target.value)}
                  className={`${inputCls} w-full text-sm leading-relaxed`}
                />
              ) : (
                <p className="text-ink-muted leading-relaxed whitespace-pre-wrap">{quote.paymentTerms}</p>
              )}
            </div>

            {yearlySubtotal > 0 && (
              <div className="p-4 rounded-card bg-canvas border border-line text-xs space-y-1.5">
                <span className="font-semibold text-ink block text-xs">
                  Jaarlijkse Service (SLA / Licenties):
                </span>
                <p className="text-ink leading-relaxed font-medium">
                  Het jaarlijkse bedrag van <strong>€ {yearlySubtotal.toFixed(2)} excl. BTW</strong> start na oplevering.
                </p>
              </div>
            )}

            {monthlySubtotal > 0 && (
              <div className="p-4 rounded-card bg-canvas border border-line text-xs space-y-1.5">
                <span className="font-semibold text-ink block text-xs">
                  Maandelijks Hosting & Onderhoudscontract:
                </span>
                <p className="text-ink leading-relaxed font-medium">
                  Het maandelijkse SLA bedrag van <strong>€ {monthlySubtotal.toFixed(2)} excl. BTW</strong> start na oplevering en acceptatie van het hoofdproject.
                </p>
              </div>
            )}
          </div>

          {/* Right: Calculations Summary Box */}
          <div className="md:col-span-5 bg-ink text-white p-6 rounded-card space-y-3">
            <span className="text-xs font-semibold text-accent block">
              Investeringssamenvatting
            </span>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-white/80">
                <span>Subtotaal Eenmalig:</span>
                <span className="tabular-nums font-semibold text-white">
                  € {oneOffSubtotal.toLocaleString('nl-NL', { minimumFractionDigits: 2 })}
                </span>
              </div>

              {isEditing ? (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-white/80">Korting:</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={quote.overallDiscountValue || 0}
                      onChange={(e) => updateField('overallDiscountValue', Math.max(0, Number(e.target.value) || 0))}
                      className="w-16 bg-white/10 border border-white/15 rounded-control px-2 py-1 text-right text-sm tabular-nums text-white"
                    />
                    <select
                      value={quote.overallDiscountType}
                      onChange={(e) => updateField('overallDiscountType', e.target.value as 'percentage' | 'fixed')}
                      className="bg-white/10 border border-white/15 rounded-control px-1.5 py-1 text-sm text-white"
                    >
                      <option value="percentage">%</option>
                      <option value="fixed">€</option>
                    </select>
                  </div>
                </div>
              ) : (
                discountVal > 0 && (
                  <div className="flex justify-between text-accent">
                    <span>
                      Korting ({quote.overallDiscountType === 'percentage' ? `${discountVal}%` : `€ ${discountVal}`}):
                    </span>
                    <span className="tabular-nums font-semibold">
                      - € {discountAmount.toLocaleString('nl-NL', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )
              )}

              <div className="flex items-center justify-between text-white/65">
                {isEditing ? (
                  <>
                    <span>BTW tarief:</span>
                    <select
                      value={vatRate}
                      onChange={(e) => updateField('vatRate', Number(e.target.value))}
                      className="bg-white/10 border border-white/15 rounded-control px-2 py-1 text-sm tabular-nums text-white"
                    >
                      <option value={21}>21%</option>
                      <option value={6}>6%</option>
                      <option value={0}>0% (medecontractant)</option>
                    </select>
                  </>
                ) : (
                  <>
                    <span>BTW ({vatRate}%):</span>
                    <span className="tabular-nums text-white/80">
                      € {vatAmount.toLocaleString('nl-NL', { minimumFractionDigits: 2 })}
                    </span>
                  </>
                )}
              </div>

              <div className="pt-3 border-t border-white/15">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-semibold text-white">Totaal Eenmalig (incl. BTW):</span>
                  <span className="text-2xl font-semibold text-accent tabular-nums">
                    € {totalInclVat.toLocaleString('nl-NL', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <span className="text-xs text-white/65 block text-right">
                  (€ {finalOneOff.toLocaleString('nl-NL', { minimumFractionDigits: 2 })} excl. BTW)
                </span>
              </div>

              {monthlySubtotal > 0 && (
                <div className="pt-3 border-t border-white/15 flex justify-between items-center text-accent">
                  <span className="text-xs font-semibold text-white">Doorlopend / Maand:</span>
                  <span className="text-sm font-semibold tabular-nums">
                    € {monthlySubtotal.toLocaleString('nl-NL', { minimumFractionDigits: 2 })} / mnd
                  </span>
                </div>
              )}

              {yearlySubtotal > 0 && (
                <div className="pt-2 flex justify-between items-center text-accent">
                  <span className="text-xs font-semibold text-white">Doorlopend / Jaar:</span>
                  <span className="text-sm font-semibold tabular-nums">
                    € {yearlySubtotal.toLocaleString('nl-NL', { minimumFractionDigits: 2 })} / jr
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SECTION 3: CATEGORY VALUE EXPLANATIONS (MEERWAARDE) */}
        {activeCategories.length > 0 && (
          <div className="space-y-4 pt-4 page-break-inside-avoid">
            <div className="flex items-center gap-2 pb-2 border-b border-line">
              <span className="w-6 h-6 rounded-full bg-selected text-ink flex items-center justify-center text-xs font-semibold">
                2
              </span>
              <h3 className="text-base font-semibold text-ink">
                Strategische Meerwaarde & Aanpak per Categorie
              </h3>
            </div>

            <div className="space-y-4">
              {activeCategories.map((cat) => (
                <div key={cat.id} className="p-5 rounded-card bg-canvas border border-line space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: cat.color || '#14160f' }} />
                    <h4 className="text-sm font-semibold text-ink">{cleanCategoryName(cat.name)}</h4>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={cat.valueProposition?.description || ''}
                        onChange={(e) => updateCategoryValue(cat.id, { description: e.target.value })}
                        className={`${inputCls} w-full text-sm`}
                      />
                      <textarea
                        rows={3}
                        value={(cat.valueProposition?.businessImpacts || []).join('\n')}
                        onChange={(e) =>
                          updateCategoryValue(cat.id, {
                            businessImpacts: e.target.value.split('\n'),
                          })
                        }
                        placeholder="Meerwaarde-punten (1 per regel)..."
                        className={`${inputCls} w-full text-sm`}
                      />
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-ink-muted leading-relaxed">
                        {cat.valueProposition?.description || ''}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-line text-xs">
                        {(cat.valueProposition?.businessImpacts || []).filter(Boolean).map((impact, i) => (
                          <div key={i} className="flex items-start gap-1.5 text-ink">
                            <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0 mt-0.5" />
                            <span className="font-medium">{impact}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECTION 4: TIMELINE ROADMAP */}
        <div className="space-y-4 pt-4 page-break-inside-avoid">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-selected text-ink flex items-center justify-center text-xs font-semibold">
                3
              </span>
              <h3 className="text-base font-semibold text-ink">Tijdlijn & Fasering</h3>
            </div>
            {isEditing && (
              <button
                type="button"
                onClick={addPhase}
                className="inline-flex items-center gap-1 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-selected hover:bg-line-strong text-ink text-sm font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Fase toevoegen
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(quote.timelinePhases || []).map((phase) => (
              <div key={phase.id} className="p-4 rounded-card bg-canvas border border-line text-xs space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-ink bg-white border border-line px-2 py-0.5 rounded-md">
                    Fase {phase.phaseNumber}
                  </span>
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <input
                        value={phase.duration}
                        onChange={(e) => updatePhase(phase.id, { duration: e.target.value })}
                        className={`${inputCls} w-20 text-xs tabular-nums font-semibold`}
                      />
                      <button
                        type="button"
                        onClick={() => removePhase(phase.id)}
                        className="p-1 text-ink-subtle hover:text-danger cursor-pointer"
                        title="Fase verwijderen"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <span className="tabular-nums font-semibold text-ink-muted text-xs">{phase.duration}</span>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-1.5">
                    <input
                      value={phase.title}
                      onChange={(e) => updatePhase(phase.id, { title: e.target.value })}
                      className={`${inputCls} w-full font-semibold`}
                    />
                    <textarea
                      rows={2}
                      value={phase.description}
                      onChange={(e) => updatePhase(phase.id, { description: e.target.value })}
                      className={`${inputCls} w-full text-xs`}
                    />
                    <textarea
                      rows={2}
                      value={(phase.deliverables || []).join('\n')}
                      onChange={(e) =>
                        updatePhase(phase.id, { deliverables: e.target.value.split('\n') })
                      }
                      placeholder="Opleveringen (1 per regel)..."
                      className={`${inputCls} w-full text-xs`}
                    />
                  </div>
                ) : (
                  <>
                    <h5 className="font-semibold text-ink">{phase.title}</h5>
                    <p className="text-ink-muted leading-relaxed">{phase.description}</p>
                    <div className="pt-2 border-t border-line space-y-1">
                      {(phase.deliverables || []).filter(Boolean).map((d, i) => (
                        <p key={i} className="text-xs text-ink font-medium flex items-center gap-1.5">
                          <Check className="w-3 h-3 text-success shrink-0" /> <span>{d}</span>
                        </p>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* SECTION 5: SIGNATURE & ACCEPTANCE */}
        <div className="space-y-4 pt-4 page-break-inside-avoid">
          <div className="flex items-center gap-2 pb-2 border-b border-line">
            <span className="w-6 h-6 rounded-full bg-ink text-white flex items-center justify-center text-xs font-semibold">
              4
            </span>
            <h3 className="text-base font-semibold text-ink">Akkoordverklaring & Handtekening</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Studio Graaf Signature Box */}
            <div className="p-6 rounded-card bg-canvas border border-line text-xs space-y-4">
              <span className="font-semibold text-ink block text-xs">
                Voor akkoord namens Studio Graaf VOF:
              </span>
              <div className="space-y-2 text-ink">
                <p className="font-semibold">
                  Bedrijf: <span className="font-normal text-ink-muted">Studio Graaf VOF</span>
                </p>
                <p className="font-semibold">
                  Naam: <span className="font-normal text-ink-muted">{repName}</span>
                </p>
                <p className="font-semibold">
                  Datum: <span className="font-normal text-ink-muted">{quote.createdAt}</span>
                </p>
              </div>

              <div className="pt-6 border-t border-dashed border-line-strong">
                <div className="text-ink-muted text-xs">
                  Handtekening:
                  <div className="h-14 mt-2 border-b border-ink/30 flex items-end pb-1 text-ink-subtle text-xs">
                    (Handtekening {repName})
                  </div>
                </div>
              </div>
            </div>

            {/* Client Signature Box */}
            <div
              className={`p-6 rounded-card text-xs space-y-4 border transition-colors ${
                quote.digitalSignature
                  ? 'bg-success-soft border-success/25'
                  : 'bg-canvas border-line'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink block text-xs">
                  Voor akkoord namens {quote.client.companyName}:
                </span>
                {quote.digitalSignature && (
                  <span className="text-xs font-semibold bg-success text-white px-2 py-0.5 rounded-md flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    Gevalideerd
                  </span>
                )}
              </div>

              {quote.digitalSignature ? (
                <div className="space-y-3 text-ink">
                  <div className="space-y-1">
                    <p className="font-semibold">
                      Ondertekenaar:{' '}
                      <span className="font-normal text-ink-muted">
                        {quote.digitalSignature.signedBy} ({quote.digitalSignature.jobTitle})
                      </span>
                    </p>
                    <p className="font-semibold">
                      E-mail: <span className="font-normal text-ink-muted">{quote.digitalSignature.email}</span>
                    </p>
                    <p className="font-semibold">
                      Tijdstip: <span className="font-normal text-ink-muted">{quote.digitalSignature.signedAt}</span>
                    </p>
                  </div>

                  <div className="pt-3 border-t border-success/25">
                    <span className="text-xs font-semibold text-success block mb-1">Digitale Handtekening:</span>
                    {quote.digitalSignature.signatureImage?.startsWith('data:image') ? (
                      <div className="h-14 bg-white p-2 rounded-md border border-success/25 flex items-center justify-center">
                        <img
                          src={quote.digitalSignature.signatureImage}
                          alt="Handtekening"
                          className="max-h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="h-14 bg-white px-4 rounded-md border border-success/25 flex items-center font-serif italic text-base text-ink">
                        {quote.digitalSignature.signedBy}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-2 text-ink">
                    <p className="font-semibold">
                      Bedrijf: <span className="font-normal text-ink-muted">{quote.client.companyName}</span>
                    </p>
                    <p className="font-semibold">
                      Naam: <span className="font-normal text-ink-muted">{quote.client.contactPerson}</span>
                    </p>
                    <p className="font-semibold">
                      Datum: <span className="font-normal text-ink-muted">.....................................................</span>
                    </p>
                  </div>

                  <div className="pt-6 border-t border-dashed border-line-strong">
                    <div className="text-ink-muted text-xs">
                      Handtekening:
                      <div className="h-14 mt-2 border-b border-ink/30 flex items-end pb-1 text-ink-subtle text-xs">
                        (Handtekening {quote.client.contactPerson})
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-6 border-t border-line text-center text-xs text-ink-muted font-medium">
          Studio Graaf VOF • Algemene Voorwaarden van toepassing • Bedankt voor het vertrouwen in ons team
        </div>
      </div>
    </div>
  );
};
