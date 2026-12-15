import React, { useState } from 'react';
import { ServiceCategory } from '../types';
import { 
  Sparkles, 
  TrendingUp, 
  ShieldCheck, 
  CheckCircle2, 
  Info, 
  Edit3, 
  Check, 
  X,
  Target,
  Award
} from 'lucide-react';

interface CategoryValueExplainerProps {
  category: ServiceCategory;
  onUpdateCategory?: (updated: ServiceCategory) => void;
  isCompact?: boolean;
}

export const CategoryValueExplainer: React.FC<CategoryValueExplainerProps> = ({
  category,
  onUpdateCategory,
  isCompact = false
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(category.valueProposition.title);
  const [editedDescription, setEditedDescription] = useState(category.valueProposition.description);
  const [editedWhy, setEditedWhy] = useState(category.valueProposition.whyStudioGraaf);
  const [editedRoi, setEditedRoi] = useState(category.valueProposition.roiFocus);
  const [editedImpacts, setEditedImpacts] = useState<string[]>([...category.valueProposition.businessImpacts]);

  const handleSave = () => {
    if (onUpdateCategory) {
      onUpdateCategory({
        ...category,
        valueProposition: {
          ...category.valueProposition,
          title: editedTitle,
          description: editedDescription,
          whyStudioGraaf: editedWhy,
          roiFocus: editedRoi,
          businessImpacts: editedImpacts.filter(i => i.trim().length > 0)
        }
      });
    }
    setIsEditing(false);
  };

  const handleAddImpact = () => {
    setEditedImpacts([...editedImpacts, 'Nieuw voordeel voor de klant...']);
  };

  const handleRemoveImpact = (index: number) => {
    setEditedImpacts(editedImpacts.filter((_, i) => i !== index));
  };

  const handleImpactChange = (index: number, val: string) => {
    const updated = [...editedImpacts];
    updated[index] = val;
    setEditedImpacts(updated);
  };

  if (isCompact) {
    return (
      <div className="bg-white p-3.5 rounded-md border border-line text-xs">
        <div className="flex items-center gap-2 mb-1.5">
          <Sparkles className="w-3.5 h-3.5 text-white" />
          <span className="font-semibold text-white text-xs">
            Meerwaarde: {category.name}
          </span>
        </div>
        <p className="text-ink-muted leading-relaxed line-clamp-2">
          {category.valueProposition.description}
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-line rounded-card p-5 relative overflow-hidden transition-colors">
      {/* Decorative top accent line with category color */}
      <div 
        className="absolute top-0 left-0 right-0 h-1" 
        style={{ backgroundColor: category.color || '#14160f' }} 
      />

      {/* Header with Title & Edit Toggle */}
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="flex items-center gap-2.5">
          <div 
            className="w-8 h-8 rounded-control flex items-center justify-center font-semibold text-xs bg-selected text-ink"
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-selected text-ink">
                {category.badge}
              </span>
              <span className="text-xs font-semibold text-ink-muted">Strategische Meerwaarde</span>
            </div>
            {isEditing ? (
              <input
                type="text"
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                className="mt-1 w-full rounded-control px-2.5 py-1 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            ) : (
              <h4 className="text-sm sm:text-base font-semibold text-ink mt-0.5">
                {category.valueProposition.title}
              </h4>
            )}
          </div>
        </div>

        {onUpdateCategory && (
          <div>
            {isEditing ? (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleSave}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-control text-xs font-medium bg-ink text-white hover:bg-ink/85 transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" /> Opslaan
                </button>
                <button
                  onClick={() => setIsEditing(false)}
                  className="p-1 rounded-control text-xs text-ink-muted hover:text-ink bg-white border border-line-strong cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIsEditing(true)}
                className="flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink px-2 py-1 rounded-control hover:bg-hover transition-colors cursor-pointer"
                title="Pas de meerwaarde uitleg aan voor deze klant"
              >
                <Edit3 className="w-3 h-3" />
                <span>Aanpassen</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Pitch Narrative */}
      <div className="mb-4">
        {isEditing ? (
          <textarea
            value={editedDescription}
            onChange={(e) => setEditedDescription(e.target.value)}
            rows={3}
            className="w-full rounded-control p-2.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
          />
        ) : (
          <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
            {category.valueProposition.description}
          </p>
        )}
      </div>

      {/* Grid: Business Impacts & Why Studio Graaf */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-line">
        {/* Left: Business Impacts */}
        <div className="bg-canvas p-3.5 rounded-md border border-line">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-white" />
              Zakelijke voordelen (ROI)
            </span>
            {isEditing && (
              <button
                onClick={handleAddImpact}
                className="text-xs text-white hover:underline font-medium"
              >
                + Voordeel
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            {isEditing ? (
              editedImpacts.map((impact, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={impact}
                    onChange={(e) => handleImpactChange(idx, e.target.value)}
                    className="flex-1 rounded-control px-2 py-1 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                  <button
                    onClick={() => handleRemoveImpact(idx)}
                    className="text-danger hover:text-danger p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            ) : (
              category.valueProposition.businessImpacts.map((impact, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0 mt-0.5" />
                  <span className="text-xs text-ink font-medium leading-snug">{impact}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Studio Graaf Advantage & ROI Focus */}
        <div className="bg-canvas p-3.5 rounded-md border border-line flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-ink flex items-center gap-1.5 mb-1.5">
              <Award className="w-3.5 h-3.5 text-white" />
              Waarom Studio Graaf
            </span>
            {isEditing ? (
              <textarea
                value={editedWhy}
                onChange={(e) => setEditedWhy(e.target.value)}
                rows={2}
                className="w-full rounded-control p-1.5 text-sm text-ink mb-2 border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            ) : (
              <p className="text-xs text-ink-muted leading-relaxed mb-2">
                {category.valueProposition.whyStudioGraaf}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-control border border-line">
            <TrendingUp className="w-3.5 h-3.5 text-white shrink-0" />
            <div className="text-xs">
              <span className="text-ink-muted">Focus: </span>
              {isEditing ? (
                <input
                  type="text"
                  value={editedRoi}
                  onChange={(e) => setEditedRoi(e.target.value)}
                  className="bg-transparent border-b border-line-strong text-sm text-white font-semibold"
                />
              ) : (
                <span className="font-semibold text-white">{category.valueProposition.roiFocus}</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
