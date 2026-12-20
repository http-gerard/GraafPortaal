import { MONEY } from '../utils/format';
import React, { useState } from 'react';
import { QuoteData, ServiceCategory, ServiceItem, BillingType } from '../types';
import { CategoryValueExplainer } from './CategoryValueExplainer';
import { 
  Check, 
  Plus, 
  Trash2, 
  ChevronDown, 
  ChevronRight, 
  Sparkles, 
  Building2,
  Percent,
  Calendar,
  PenTool,
  Receipt,
  Activity,
  CheckCircle2,
  X,
  ListPlus
} from 'lucide-react';

interface BuilderViewProps {
  quote: QuoteData;
  onUpdateQuote: (quote: QuoteData) => void;
  onOpenTeamleader: () => void;
  onOpenSignatureModal?: () => void;
  onOpenInvoiceModal?: () => void;
}

export const BuilderView: React.FC<BuilderViewProps> = ({
  quote,
  onUpdateQuote,
  onOpenTeamleader,
  onOpenSignatureModal,
  onOpenInvoiceModal,
}) => {
  const [explainerOpenCategoryId, setExplainerOpenCategoryId] = useState<string | null>(null);

  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  // Custom Service Drawer/Modal State
  const [isAddingServiceToCat, setIsAddingServiceToCat] = useState<string | null>(null);
  const [newServiceName, setNewServiceName] = useState('');
  const [newServicePrice, setNewServicePrice] = useState<number>(750);
  const [newServiceDesc, setNewServiceDesc] = useState('');
  const [newServiceBilling, setNewServiceBilling] = useState<BillingType>('one_off');
  const [newServiceUnit, setNewServiceUnit] = useState('pakket');

  const toggleCategory = (catId: string) => {
    setExpandedCategories(prev => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handleToggleItem = (itemId: string) => {
    const updatedItems = quote.items.map(item =>
      item.id === itemId ? { ...item, selected: !item.selected } : item
    );
    onUpdateQuote({ ...quote, items: updatedItems });
  };

  const handleUpdateItem = (itemId: string, updates: Partial<ServiceItem>) => {
    const updatedItems = quote.items.map(item =>
      item.id === itemId ? { ...item, ...updates } : item
    );
    onUpdateQuote({ ...quote, items: updatedItems });
  };

  const handleDeleteItem = (itemId: string) => {
    const updatedItems = quote.items.filter(item => item.id !== itemId);
    onUpdateQuote({ ...quote, items: updatedItems });
  };

  const handleAddCustomService = (categoryId: string) => {
    if (!newServiceName.trim()) return;

    const newItem: ServiceItem = {
      id: `custom-srv-${Date.now()}`,
      categoryId,
      name: newServiceName,
      code: `CUST-${Math.floor(100 + Math.random() * 900)}`,
      shortDescription: newServiceDesc || 'Aanvullende maatwerkdienst conform klantvraag.',
      detailedScope: ['Op maat uitgewerkte oplevering', 'Inclusief revisieronde'],
      deliverables: ['Gereed product / dienst'],
      billingType: newServiceBilling,
      defaultPrice: Number(newServicePrice) || 0,
      price: Number(newServicePrice) || 0,
      quantity: 1,
      unit: newServiceUnit || 'stuk',
      selected: true,
      isCustom: true
    };

    onUpdateQuote({ ...quote, items: [...quote.items, newItem] });
    setIsAddingServiceToCat(null);
    setNewServiceName('');
    setNewServiceDesc('');
    setNewServicePrice(750);
  };

  const handleUpdateCategoryValueProp = (updatedCat: ServiceCategory) => {
    const updatedCategories = quote.categories.map(c =>
      c.id === updatedCat.id ? updatedCat : c
    );
    onUpdateQuote({ ...quote, categories: updatedCategories });
  };

  // Calculations
  const selectedItems = (quote.items || []).filter(i => i.selected);
  const oneOffItems = selectedItems.filter(i => i.billingType === 'one_off');
  const monthlyItems = selectedItems.filter(i => i.billingType === 'monthly');
  const yearlyItems = selectedItems.filter(i => i.billingType === 'yearly');

  const oneOffSubtotal = oneOffItems.reduce((acc, curr) => acc + ((Number(curr.price) || 0) * (Number(curr.quantity) || 1)), 0);
  const monthlySubtotal = monthlyItems.reduce((acc, curr) => acc + ((Number(curr.price) || 0) * (Number(curr.quantity) || 1)), 0);
  const yearlySubtotal = yearlyItems.reduce((acc, curr) => acc + ((Number(curr.price) || 0) * (Number(curr.quantity) || 1)), 0);

  const discountVal = Number(quote.overallDiscountValue) || 0;
  const discountAmount = quote.overallDiscountType === 'percentage'
    ? (oneOffSubtotal * discountVal) / 100
    : discountVal;

  const finalOneOff = Math.max(0, oneOffSubtotal - discountAmount);
  const vatRate = Number(quote.vatRate) || 21;
  const vatAmount = (finalOneOff * vatRate) / 100;
  const totalInclVat = finalOneOff + vatAmount;

  return (
    <div className="space-y-6">
      
      {/* Slim, Clean Project Info Banner */}
      <div className="bg-white border border-line rounded-card p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          {/* Left: Project title & Client */}
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={quote.projectName}
                onChange={(e) => onUpdateQuote({ ...quote, projectName: e.target.value })}
                className="text-base font-semibold text-ink bg-transparent border-b border-transparent hover:border-line-strong focus:border-ink focus:ring-1 focus:ring-ink/15 focus:bg-canvas px-1 py-0.5 rounded-control transition-colors w-full max-w-xl focus:outline-none"
                placeholder="Projectnaam..."
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-ink-muted flex-wrap">
              <div className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-ink" />
                <span>Klant: <strong className="text-ink font-semibold">{quote.client.companyName}</strong>{quote.client.contactPerson ? ` (${quote.client.contactPerson})` : ''}</span>
                <button
                  onClick={onOpenTeamleader}
                  className="ml-1 text-xs text-ink hover:bg-line-strong font-medium bg-selected px-2 py-0.5 rounded-control cursor-pointer transition-colors"
                >
                  Wijzigen
                </button>
              </div>

              <span className="text-ink-subtle">•</span>

              <div className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-ink-muted" />
                <span>Geldig t/m:</span>
                <input
                  type="date"
                  value={quote.validUntil}
                  onChange={(e) => onUpdateQuote({ ...quote, validUntil: e.target.value })}
                  className="rounded-control px-1.5 py-0.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        
        {/* Left Column: Clean Service Lists (8 of 12 cols on desktop) */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-ink-muted">Diensten & Modules ({quote.categories.length} categorieën)</span>
            <button
              onClick={() => {
                const allExpanded = quote.categories.every(c => expandedCategories[c.id]);
                const nextState: Record<string, boolean> = {};
                quote.categories.forEach(c => {
                  nextState[c.id] = !allExpanded;
                });
                setExpandedCategories(nextState);
              }}
              className="text-xs font-medium text-ink hover:underline cursor-pointer"
            >
              {quote.categories.every(c => expandedCategories[c.id]) ? 'Alles inklappen' : 'Alles uitklappen'}
            </button>
          </div>

          {quote.categories.map((category) => {
            const isExpanded = expandedCategories[category.id] ?? false;
            const categoryItems = (quote.items || []).filter(item => item.categoryId === category.id);
            const selectedCatItems = categoryItems.filter(item => item.selected);
            
            const catTotalOneOff = selectedCatItems
              .filter(i => i.billingType === 'one_off')
              .reduce((acc, curr) => acc + ((Number(curr.price) || 0) * (Number(curr.quantity) || 1)), 0);
            
            const catTotalMonthly = selectedCatItems
              .filter(i => i.billingType === 'monthly')
              .reduce((acc, curr) => acc + ((Number(curr.price) || 0) * (Number(curr.quantity) || 1)), 0);
            const catTotalYearly = selectedCatItems
              .filter(i => i.billingType === 'yearly')
              .reduce((acc, curr) => acc + ((Number(curr.price) || 0) * (Number(curr.quantity) || 1)), 0);

            const isExplainerOpen = explainerOpenCategoryId === category.id;

            return (
              <div
                key={category.id}
                className="bg-white border border-line rounded-control overflow-hidden"
              >
                {/* Clean Category Header */}
                <div 
                  onClick={() => toggleCategory(category.id)}
                  className="p-3.5 bg-canvas border-b border-line flex items-center justify-between gap-3 cursor-pointer hover:bg-selected transition-colors select-none"
                >
                  
                  {/* Left: Title & Selected count */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="p-1 rounded-control text-ink-muted">
                      {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </span>

                    <div
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: category.color || '#14160f' }}
                    />

                    <h4 className="text-sm font-semibold text-ink truncate">
                      {category.name}
                    </h4>

                    <span className="text-xs font-semibold text-ink-muted px-2 py-0.5 rounded-md bg-white border border-line">
                      {selectedCatItems.length}/{categoryItems.length}
                    </span>
                  </div>

                  {/* Right: Subtotal & Actions */}
                  <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {/* Category Total */}
                    <span className="text-xs tabular-nums font-semibold text-ink">
                      € {(Number(catTotalOneOff) || 0).toLocaleString('nl-BE', MONEY)}
                      {catTotalMonthly > 0 && <span className="text-ink font-semibold bg-selected px-1.5 py-0.5 rounded-md text-xs ml-1">+ €{(Number(catTotalMonthly) || 0).toLocaleString('nl-BE', MONEY)}/m</span>}
                    </span>

                    {/* Explainer Toggle */}
                    <button
                      onClick={() => setExplainerOpenCategoryId(isExplainerOpen ? null : category.id)}
                      className={`p-1.5 rounded-control text-xs font-medium transition-colors cursor-pointer ${
                        isExplainerOpen
                          ? 'bg-selected text-ink'
                          : 'text-ink-muted hover:text-ink hover:bg-selected'
                      }`}
                      title="Meerwaarde uitleg voor deze categorie"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>

                    {/* Add Item */}
                    <button
                      onClick={() => setIsAddingServiceToCat(category.id)}
                      className="p-1.5 rounded-control text-xs font-medium text-ink-muted hover:text-ink hover:bg-selected transition-colors cursor-pointer"
                      title="Dienst toevoegen aan categorie"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                </div>

                {/* Explainer Panel if opened */}
                {isExplainerOpen && (
                  <div className="p-4 bg-canvas border-b border-line">
                    <CategoryValueExplainer
                      category={category}
                      onUpdateCategory={handleUpdateCategoryValueProp}
                    />
                  </div>
                )}

                {/* Clean, Scannable Services List */}
                {isExpanded && (
                  <div className="divide-y divide-line">
                    {categoryItems.map((item) => {
                      const itemPrice = Number(item.price) || 0;
                      const itemQty = Number(item.quantity) || 1;
                      const lineTotal = itemPrice * itemQty;

                      return (
                        <div
                          key={item.id}
                          className={`px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-4 transition-colors group ${
                            item.selected
                              ? 'bg-white hover:bg-hover'
                              : 'bg-canvas hover:bg-hover opacity-60'
                          }`}
                        >
                          {/* Left: Checkbox + Title & Description */}
                          <div className="flex items-start md:items-center gap-3 min-w-0 flex-1">
                            <button
                              onClick={() => handleToggleItem(item.id)}
                              className={`w-5 h-5 rounded-control border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                item.selected
                                  ? 'bg-ink border-ink text-white'
                                  : 'border-line-strong hover:border-ink bg-white'
                              }`}
                            >
                              {item.selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                            </button>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(e) => handleUpdateItem(item.id, { name: e.target.value })}
                                  placeholder="Dienstnaam..."
                                  title="Klik om dienstnaam aan te passen"
                                  className={`text-sm font-semibold bg-transparent hover:bg-selected focus:bg-white border border-transparent hover:border-line focus:border-ink focus:ring-1 focus:ring-ink/15 rounded-control px-1.5 py-0.5 transition-colors outline-none flex-1 min-w-0 ${
                                    item.selected ? 'text-ink' : 'text-ink-muted'
                                  }`}
                                />
                                {(item.billingType === 'monthly' || item.billingType === 'yearly') && (
                                  <select
                                    value={item.billingType}
                                    onChange={(e) => {
                                      const newBillingType = e.target.value as any;
                                      let newUnit = item.unit;
                                      if (newBillingType === 'yearly' && (newUnit === 'mnd' || newUnit === 'maand')) newUnit = 'jr';
                                      if (newBillingType === 'monthly' && (newUnit === 'jr' || newUnit === 'jaar')) newUnit = 'mnd';
                                      handleUpdateItem(item.id, { billingType: newBillingType, unit: newUnit });
                                    }}
                                    className="text-xs px-1.5 py-0.5 rounded-control hover:bg-warning-soft text-warning shrink-0 cursor-pointer appearance-none border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                                  >
                                    <option value="monthly">Maandelijks</option>
                                    <option value="yearly">Jaarlijks</option>
                                  </select>
                                )}
                                {item.isCustom && (
                                  <span className="text-xs font-semibold px-1.5 py-0.2 rounded-md bg-info-soft text-info border border-info/25 shrink-0">
                                    Maatwerk
                                  </span>
                                )}
                              </div>

                              <div className="relative">
                                <textarea
                                  rows={1}
                                  value={item.shortDescription || ''}
                                  placeholder="Beschrijving van deze dienst aanpassen..."
                                  title="Klik om beschrijving aan te passen"
                                  onChange={(e) => {
                                    handleUpdateItem(item.id, { shortDescription: e.target.value });
                                    e.target.style.height = 'auto';
                                    e.target.style.height = e.target.scrollHeight + 'px';
                                  }}
                                  className="w-full text-xs text-ink-muted focus:text-ink bg-transparent hover:bg-selected focus:bg-white border border-transparent hover:border-line focus:border-ink focus:ring-1 focus:ring-ink/15 rounded-control px-1.5 py-0.5 transition-colors outline-none resize-none leading-relaxed field-sizing-content"
                                />
                              </div>

                              {/* Detailed Scope Bullets (Editable) */}
                              <div className="pt-1 space-y-1">
                                {(item.detailedScope || []).map((scopePoint, scopeIdx) => (
                                  <div key={scopeIdx} className="flex items-center gap-1.5 group/scope">
                                    <span className="text-xs text-success font-semibold shrink-0">✓</span>
                                    <input
                                      type="text"
                                      value={scopePoint}
                                      placeholder="Specificatie / scope punt (bv. 5 pagina's, CMS, SEO...)"
                                      title="Klik om dit scope-punt aan te passen"
                                      onChange={(e) => {
                                        const newScope = [...(item.detailedScope || [])];
                                        newScope[scopeIdx] = e.target.value;
                                        handleUpdateItem(item.id, { detailedScope: newScope });
                                      }}
                                      className="w-full text-xs text-ink-muted focus:text-ink bg-transparent hover:bg-selected focus:bg-white border border-transparent hover:border-line focus:border-ink focus:ring-1 focus:ring-ink/15 rounded-control px-1.5 py-0.5 outline-none transition-colors"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const newScope = (item.detailedScope || []).filter((_, idx) => idx !== scopeIdx);
                                        handleUpdateItem(item.id, { detailedScope: newScope });
                                      }}
                                      className="text-ink-subtle hover:text-danger p-0.5 rounded-control md:opacity-0 group-hover/scope:opacity-100 transition-opacity shrink-0 cursor-pointer"
                                      title="Verwijder dit punt"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                ))}

                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentScope = item.detailedScope || [];
                                    handleUpdateItem(item.id, { detailedScope: [...currentScope, ''] });
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:text-ink hover:underline pt-0.5 cursor-pointer opacity-80 hover:opacity-100"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Scope-punt toevoegen (✓)</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Right: Quantity, Price & Total */}
                          <div className="flex flex-wrap items-center gap-2.5 shrink-0 pl-8 md:pl-0">
                            {/* Quantity Input */}
                            <div className="flex items-center bg-canvas rounded-control border border-line px-1.5 py-0.5">
                              <input
                                type="number"
                                min={1}
                                max={99}
                                value={item.quantity}
                                onChange={(e) => handleUpdateItem(item.id, { quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                                className="w-9 text-center rounded-control text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                              />
                              <span className="text-xs text-ink-muted ml-1 font-medium">{item.billingType === 'yearly' && (item.unit === 'mnd' || item.unit === 'maand') ? 'jr' : item.billingType === 'monthly' && (item.unit === 'jr' || item.unit === 'jaar') ? 'mnd' : item.unit}</span>
                            </div>

                            {/* Unit Price */}
                            <div className="flex items-center gap-1 text-xs">
                              <span className="text-ink-muted text-xs">€</span>
                              <input
                                type="number"
                                min={0}
                                step={50}
                                value={item.price}
                                onChange={(e) => handleUpdateItem(item.id, { price: parseFloat(e.target.value) || 0 })}
                                className="w-18 text-right rounded-control py-1 px-1.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                              />
                            </div>

                            {/* Line Total */}
                            <div className="w-20 text-right tabular-nums">
                              <span className="text-xs font-semibold text-ink">
                                € {(Number(lineTotal) || 0).toLocaleString('nl-BE', MONEY)}
                              </span>
                            </div>

                            {/* Delete button on hover */}
                            <button
                              onClick={() => handleDeleteItem(item.id)}
                              className="p-1 rounded-control text-ink-muted hover:text-danger md:opacity-0 md:group-hover:opacity-100 transition-opacity cursor-pointer"
                              title="Verwijder dienst"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Add Custom Service Form */}
                {isAddingServiceToCat === category.id && (
                  <div className="p-4 bg-canvas border-t border-line space-y-3 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-ink">
                        Dienst toevoegen aan {category.name}
                      </span>
                      <button
                        onClick={() => setIsAddingServiceToCat(null)}
                        className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                      >
                        Sluiten
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        placeholder="Dienstnaam..."
                        value={newServiceName}
                        onChange={(e) => setNewServiceName(e.target.value)}
                        className="sm:col-span-4 rounded-control px-3 py-1.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <input
                        type="text"
                        placeholder="Beschrijving van de dienst..."
                        value={newServiceDesc}
                        onChange={(e) => setNewServiceDesc(e.target.value)}
                        className="sm:col-span-4 rounded-control px-3 py-1.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <input
                        type="number"
                        placeholder="Prijs €"
                        value={newServicePrice}
                        onChange={(e) => setNewServicePrice(parseFloat(e.target.value) || 0)}
                        className="sm:col-span-2 rounded-control px-2 py-1.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <select
                        value={newServiceBilling}
                        onChange={(e) => setNewServiceBilling(e.target.value as BillingType)}
                        className="sm:col-span-2 rounded-control px-2 py-1.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      >
                        <option value="one_off">Eenmalig</option>
                        <option value="monthly">Maandelijks</option>
                      </select>
                      <div className="sm:col-span-12 flex justify-end">
                        <button
                          onClick={() => handleAddCustomService(category.id)}
                          className="px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-ink hover:bg-ink/85 text-white font-medium text-sm rounded-control cursor-pointer"
                        >
                          Dienst Toevoegen
                        </button>
                      </div>
                    </div>
                  </div>
                )}

              </div>
            );
          })}
        </div>

        {/* Right Column: Sticky Investeringssamenvatting (4 of 12 cols on desktop) */}
        <div className="lg:col-span-4 sticky top-20 space-y-4">
          
          <div className="bg-white border border-line rounded-card p-5 space-y-4">
            
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <h4 className="text-xs font-semibold text-white">
                Investeringsberekening
              </h4>
              <span className="text-xs text-ink-muted font-semibold">
                {selectedItems.length} diensten geselecteerd
              </span>
            </div>

            {/* Financial Rows */}
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-ink-muted">
                <span>Subtotaal Eenmalig:</span>
                <span className="tabular-nums font-semibold text-ink">
                  € {(Number(oneOffSubtotal) || 0).toLocaleString('nl-BE', MONEY)}
                </span>
              </div>

              {/* Discount Input */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                <span className="text-ink-muted font-semibold flex items-center gap-1">
                  <Percent className="w-3 h-3 text-warning" /> Korting:
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={quote.overallDiscountValue || 0}
                    onChange={(e) => onUpdateQuote({ ...quote, overallDiscountValue: parseFloat(e.target.value) || 0 })}
                    className="w-14 rounded-control px-2 py-0.5 text-right text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                  <span className="text-ink-muted text-xs font-semibold">%</span>
                </div>
              </div>

              {(quote.overallDiscountValue || 0) > 0 && (
                <div className="flex items-center justify-between text-danger text-xs font-semibold">
                  <span>Kortingsbedrag:</span>
                  <span className="tabular-nums">- € {(Number(discountAmount) || 0).toLocaleString('nl-BE', MONEY)}</span>
                </div>
              )}

              {/* VAT Rate */}
              <div className="flex items-center justify-between text-ink-muted pt-1">
                <span className="font-semibold">BTW Tarief:</span>
                <select
                  value={quote.vatRate || 21}
                  onChange={(e) => onUpdateQuote({ ...quote, vatRate: parseInt(e.target.value) || 21 })}
                  className="rounded-control px-2 py-0.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value={21}>21% BTW</option>
                  <option value={6}>6% BTW</option>
                  <option value={0}>0% BTW</option>
                </select>
              </div>

              <div className="flex items-center justify-between text-ink-muted">
                <span>BTW Bedrag ({quote.vatRate || 21}%):</span>
                <span className="tabular-nums font-semibold text-ink">
                  € {(Number(vatAmount) || 0).toLocaleString('nl-BE', MONEY)}
                </span>
              </div>
            </div>

            {/* Total Highlight Box */}
            <div className="p-4 rounded-md bg-ink text-white space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs font-semibold text-accent">
                  Totaal Eenmalig (incl. BTW)
                </span>
                <span className="text-base font-semibold text-accent tabular-nums whitespace-nowrap">
                  € {(Number(totalInclVat) || 0).toLocaleString('nl-BE', MONEY)}
                </span>
              </div>
              <div className="text-right text-xs text-white/65">
                (€ {(Number(finalOneOff) || 0).toLocaleString('nl-BE', MONEY)} excl. BTW)
              </div>
            </div>

            {/* Monthly Retainer */}
            
            {/* Yearly Retainer */}
            {yearlySubtotal > 0 && (
              <div className="p-3 rounded-md bg-canvas border border-line flex items-center justify-between text-xs">
                <div>
                  <span className="text-xs text-ink-muted font-semibold block">
                    Jaarlijkse Service (SLA/Licenties)
                  </span>
                  <span className="text-sm font-semibold text-ink tabular-nums">
                    € {(Number(yearlySubtotal) || 0).toLocaleString('nl-BE', MONEY)} / jaar
                  </span>
                </div>
                <span className="text-xs text-ink-muted font-semibold">excl. BTW</span>
              </div>
            )}
{monthlySubtotal > 0 && (
              <div className="p-3 rounded-md bg-canvas border border-line flex items-center justify-between text-xs">
                <div>
                  <span className="text-xs text-ink-muted font-semibold block">
                    Maandelijkse Service (SLA)
                  </span>
                  <span className="text-sm font-semibold text-ink tabular-nums">
                    € {(Number(monthlySubtotal) || 0).toLocaleString('nl-BE', MONEY)} / mnd
                  </span>
                </div>
                <span className="text-xs text-ink-muted font-semibold">excl. BTW</span>
              </div>
            )}

            {/* Payment Terms & Terms Info */}
            <div className="pt-2 border-t border-line space-y-1.5">
              <label className="block text-xs font-semibold text-ink-muted">
                Betalingsvoorwaarden:
              </label>
              <textarea
                rows={2}
                value={quote.paymentTerms}
                onChange={(e) => onUpdateQuote({ ...quote, paymentTerms: e.target.value })}
                className="w-full rounded-control p-2.5 text-sm text-ink leading-relaxed resize-none border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                placeholder="bv. 30% bij start project, rest bij oplevering. Betaalbaar binnen 14 dagen."
              />
            </div>

          </div>

          {/* Persoonlijk Woord Card */}
          <div className="bg-white border border-line rounded-card p-5 space-y-2">
            <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-ink" />
              Persoonlijk Woord (Klantportaal)
            </h4>
            <textarea
              rows={4}
              value={quote.customIntroMessage || ''}
              onChange={(e) => onUpdateQuote({ ...quote, customIntroMessage: e.target.value })}
              className="w-full rounded-control p-2.5 text-sm text-ink leading-relaxed resize-y border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              placeholder="Typ hier een persoonlijke welkomstboodschap voor in het klantenportaal..."
            />
          </div>

        </div>

      </div>

    </div>
  );
};

