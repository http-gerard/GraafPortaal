import React, { useState } from 'react';
import { QuoteData, ServiceCategory, ServiceItem } from '../types';
import { CategoryValueExplainer } from './CategoryValueExplainer';
import { 
  Sparkles, 
  Layers, 
  Tag, 
  DollarSign, 
  Plus, 
  Edit3, 
  Trash2, 
  ShieldCheck, 
  Info,
  CheckCircle2
} from 'lucide-react';

interface CatalogManagerProps {
  quote: QuoteData;
  onUpdateQuote: (quote: QuoteData) => void;
}

export const CatalogManager: React.FC<CatalogManagerProps> = ({
  quote,
  onUpdateQuote
}) => {
  const [selectedCatId, setSelectedCatId] = useState<string>(quote.categories[0]?.id || '');

  const selectedCategory = quote.categories.find(c => c.id === selectedCatId);
  const itemsInCat = quote.items.filter(i => i.categoryId === selectedCatId);

  const handleUpdateCategory = (updatedCat: ServiceCategory) => {
    const updated = quote.categories.map(c => c.id === updatedCat.id ? updatedCat : c);
    onUpdateQuote({ ...quote, categories: updated });
  };

  const handleUpdateItemInCatalog = (itemId: string, updates: Partial<ServiceItem>) => {
    const updatedItems = quote.items.map(item =>
      item.id === itemId ? { ...item, ...updates } : item
    );
    onUpdateQuote({ ...quote, items: updatedItems });
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="bg-white p-6 rounded-card border border-line flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-ink" />
            <h3 className="text-base font-semibold text-ink">Catalogus & Meerwaarde Beheer</h3>
          </div>
          <p className="text-xs text-ink-muted mt-0.5">
            Beheer de strategische waarde-uitleg, beschrijvingen en standaardprijzen van de Studio Graaf dienstencatalogus.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-ink-muted font-semibold">
          <span className="w-2.5 h-2.5 rounded-full bg-ink" />
          <span>{quote.categories.length} Categorieën • {quote.items.length} Diensten</span>
        </div>
      </div>

      {/* Category Picker Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {quote.categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCatId(cat.id)}
            className={`flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors whitespace-nowrap border cursor-pointer ${
              selectedCatId === cat.id
                ? 'bg-selected text-ink border-ink'
                : 'bg-white text-ink-muted border-line hover:text-ink hover:bg-hover'
            }`}
          >
            <div 
              className="w-2.5 h-2.5 rounded-full" 
              style={{ backgroundColor: selectedCatId === cat.id ? '#14160f' : (cat.color || '#14160f') }} 
            />
            <span>{cat.name}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded-md border ${
              selectedCatId === cat.id ? 'bg-selected text-ink border-line-strong' : 'bg-canvas text-ink-muted border-line'
            }`}>
              {quote.items.filter(i => i.categoryId === cat.id).length}
            </span>
          </button>
        ))}
      </div>

      {/* Selected Category Details */}
      {selectedCategory && (
        <div className="space-y-6">
          {/* Explainer / Value Proposition Editor */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-ink" />
              Strategische Meerwaarde Uitleg voor {selectedCategory.name}
            </h4>
            <CategoryValueExplainer
              category={selectedCategory}
              onUpdateCategory={handleUpdateCategory}
            />
          </div>

          {/* Services list in this category */}
          <div className="bg-white border border-line rounded-card p-6 space-y-4">
            <h4 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Layers className="w-4 h-4 text-ink" />
              Standaard Diensten & Modules in deze Categorie ({itemsInCat.length})
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {itemsInCat.map((item) => (
                <div
                  key={item.id}
                  className="bg-canvas p-4 rounded-card border border-line flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleUpdateItemInCatalog(item.id, { name: e.target.value })}
                        className="text-sm font-semibold text-ink bg-transparent hover:bg-white focus:bg-white border border-transparent hover:border-line-strong focus:border-ink rounded-control px-1.5 py-0.5 outline-none flex-1 transition-colors"
                        placeholder="Dienstnaam..."
                      />
                      <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-control border border-line shrink-0">
                        <span className="text-xs text-ink-muted font-semibold">€</span>
                        <input
                          type="number"
                          value={item.price}
                          onChange={(e) => handleUpdateItemInCatalog(item.id, { price: parseFloat(e.target.value) || 0 })}
                          className="w-16 text-right text-sm tabular-nums font-semibold text-ink bg-transparent outline-none"
                        />
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={item.shortDescription || ''}
                      onChange={(e) => handleUpdateItemInCatalog(item.id, { shortDescription: e.target.value })}
                      placeholder="Beschrijving van de dienst of module..."
                      className="w-full text-sm text-ink-muted focus:text-ink bg-transparent hover:bg-white focus:bg-white border border-transparent hover:border-line-strong focus:border-ink rounded-control p-1.5 outline-none transition-colors resize-none leading-relaxed"
                    />
                  </div>

                  <div className="pt-2.5 border-t border-line flex items-center justify-between text-xs text-ink-muted">
                    <span className="tabular-nums font-semibold text-ink-muted">{item.code || 'CODE'}</span>
                    <span className="font-semibold">{item.billingType === 'monthly' ? 'Maandelijks (SLA)' : 'Eenmalig'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
