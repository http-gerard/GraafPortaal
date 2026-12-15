import * as React from 'react';
import { X, Briefcase, Users, Layout, FileText, Info, Repeat, Calendar } from 'lucide-react';
import { Button, Badge } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { Project, ProjectStatus } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { MONTHLY_PRESETS } from '../lib/monthlyPresets';

export interface ProjectMonthlyConfig {
  enabled: boolean;
  title: string;
  monthlyAmount: number;
  billingCycle: 'monthly' | 'yearly';
  minMonths: number;
  owner: string;
  deliverables: string[];
}

interface ProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (project: Project, monthlyConfig?: ProjectMonthlyConfig) => void;
}

export const ProjectModal = ({ isOpen, onClose, onSave }: ProjectModalProps) => {
  const { clients, teamMembers } = useDatabase();

  const [formData, setFormData] = React.useState<Partial<Project>>({
    name: '',
    client: clients[0]?.name || '',
    description: '',
    status: 'Open' as ProjectStatus,
    progress: 0,
    category: 'Website',
    phase: 'Ontdekking',
    deadline: '',
    team: teamMembers.length > 0 ? [teamMembers[0]] : [],
  });

  const [monthlyEnabled, setMonthlyEnabled] = React.useState(false);
  const [monthlyTitle, setMonthlyTitle] = React.useState('Hosting & Onderhoud');
  const [monthlyAmount, setMonthlyAmount] = React.useState('99');
  const [monthlyCycle, setMonthlyCycle] = React.useState<'monthly' | 'yearly'>('monthly');
  const [monthlyMinMonths, setMonthlyMinMonths] = React.useState('12');
  const [monthlyOwner, setMonthlyOwner] = React.useState('Gérard');
  const [monthlyTasks, setMonthlyTasks] = React.useState<string[]>(MONTHLY_PRESETS[0].tasks);

  const applyMonthlyPreset = (presetId: string) => {
    const p = MONTHLY_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setMonthlyTitle(p.shortTitle);
    setMonthlyAmount(String(p.price));
    setMonthlyCycle(p.billingCycle);
    setMonthlyMinMonths(String(p.minMonths));
    setMonthlyTasks(p.tasks);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const monthlyConfig: ProjectMonthlyConfig | undefined = monthlyEnabled && monthlyTitle.trim()
      ? {
          enabled: true,
          title: monthlyTitle.trim(),
          monthlyAmount: Number(monthlyAmount.replace(',', '.')) || 0,
          billingCycle: monthlyCycle,
          minMonths: Number(monthlyMinMonths) || 0,
          owner: monthlyOwner,
          deliverables: monthlyTasks,
        }
      : undefined;

    onSave(
      {
        ...formData,
        id: `PRJ-${Math.floor(Math.random() * 10000)}`,
        lastUpdated: 'Zojuist',
      } as Project,
      monthlyConfig
    );
    setMonthlyEnabled(false);
    onClose();
  };

  const categories = ['Branding', 'Website', 'Advertentie', 'Sociale Media'];
  const statuses: ProjectStatus[] = ['Open', 'In Uitvoering', 'Klaar'];
  const phases = ['Ontdekking', 'Strategie', 'Ontwerp', 'Ontwikkeling', 'QA', 'Lancering'];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex justify-end">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-ink/50" 
          />
          <motion.div 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="relative w-full max-w-2xl bg-white shadow-overlay h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="p-6 border-b border-line flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Nieuw Project Initialiseren</h2>
            <p className="text-xs text-ink-muted font-semibold mt-1">Creatief Productieproces</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-hover rounded-full text-ink-subtle transition-colors">
            <X size={24} />
          </button>
        </div>

        <form className="flex-1 overflow-y-auto min-h-0 flex flex-col" onSubmit={handleSubmit}>
          <div className="p-6 space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
              <Briefcase size={12} className="text-ink" />
              Projecttitel
            </label>
            <input 
              required
              type="text" 
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="bijv. Website Herontwerp 2024"
              className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
                <Users size={12} className="text-ink" />
                Klant (Client Hub)
              </label>
              <select 
                required
                value={formData.client}
                onChange={(e) => setFormData({ ...formData, client: e.target.value })}
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                <option value="">
                  {clients.length > 0 ? '-- Selecteer bestaande klant --' : '-- Voeg eerst een klant toe via Klanten --'}
                </option>
                {clients.map(client => (
                  <option key={client.id} value={client.name}>{client.name}</option>
                ))}
              </select>
            </div>
            
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
                <Layout size={12} className="text-ink" />
                Categorie
              </label>
              <select 
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                {categories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
              <FileText size={12} className="text-ink" />
              Beschrijving
            </label>
            <textarea 
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Beschrijf de belangrijkste doelstellingen en opleveringen..."
              className="w-full rounded-control p-4 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted">Huidige Status</label>
              <select 
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as ProjectStatus })}
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                {statuses.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted">Projectfase</label>
              <select 
                value={formData.phase}
                onChange={(e) => setFormData({ ...formData, phase: e.target.value })}
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                {phases.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-1.5">
                <Calendar size={12} className="text-ink" />
                Deadline (optioneel)
              </label>
              <input
                type="date"
                value={formData.deadline || ''}
                onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>
          </div>

          {/* Optioneel maandelijks vervolgtraject direct koppelen */}
          <div className="rounded-card border border-line bg-canvas p-5 space-y-4">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-control bg-selected text-ink flex items-center justify-center">
                  <Repeat size={16} />
                </div>
                <div>
                  <div className="text-xs font-semibold text-ink">
                    Koppel maandelijks vervolgtraject (optioneel)
                  </div>
                  <div className="text-xs text-ink-muted">
                    Voegt deze klant + project direct toe aan Intern → Maandelijks
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={monthlyEnabled}
                onChange={(e) => setMonthlyEnabled(e.target.checked)}
                className="w-5 h-5 accent-ink rounded-control cursor-pointer"
              />
            </label>

            {monthlyEnabled && (
              <div className="space-y-3 pt-3 border-t border-line">
                <div>
                  <label className="text-xs font-semibold text-ink-subtle">Preset / Pakket kiezen</label>
                  <select
                    defaultValue="hosting"
                    onChange={(e) => applyMonthlyPreset(e.target.value)}
                    className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  >
                    <option value="">-- Kies Studio Graaf pakket --</option>
                    {MONTHLY_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="text-xs font-semibold text-ink-subtle">Dienst / Pakket</label>
                    <input
                      type="text"
                      value={monthlyTitle}
                      onChange={(e) => setMonthlyTitle(e.target.value)}
                      placeholder="bv. Hosting & Onderhoud"
                      className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-ink-subtle">Bedrag / mnd (€)</label>
                    <input
                      type="number"
                      min="0"
                      value={monthlyAmount}
                      onChange={(e) => setMonthlyAmount(e.target.value)}
                      className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-ink-subtle">Facturatie</label>
                    <select
                      value={monthlyCycle}
                      onChange={(e) => setMonthlyCycle(e.target.value as 'monthly' | 'yearly')}
                      className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    >
                      <option value="monthly">Maandelijks</option>
                      <option value="yearly">Jaarlijks</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-ink-subtle">Min. looptijd</label>
                    <select
                      value={monthlyMinMonths}
                      onChange={(e) => setMonthlyMinMonths(e.target.value)}
                      className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    >
                      <option value="3">3 mnd</option>
                      <option value="6">6 mnd</option>
                      <option value="12">12 mnd</option>
                      <option value="0">Geen</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-ink-subtle">Verantwoordelijke</label>
                    <select
                      value={monthlyOwner}
                      onChange={(e) => setMonthlyOwner(e.target.value)}
                      className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    >
                      <option value="Gérard">Gérard</option>
                      <option value="Warre">Warre</option>
                      <option value="Gérard & Warre">Gérard & Warre</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          </div>
          <div className="p-6 border-t border-line bg-canvas flex flex-col md:flex-row items-center justify-between gap-6 sticky bottom-0">
            <div className="flex items-center gap-2 text-warning">
              <Info size={16} />
              <span className="text-xs font-semibold">Standaard Lead: {teamMembers[0]?.name || "Niet toegewezen"}</span>
            </div>
            <div className="flex gap-4 w-full md:w-auto">
              <Button type="button" variant="secondary" className="flex-1 md:flex-none" onClick={onClose}>Annuleren</Button>
              <Button type="submit" className="flex-1 md:flex-none">Project Starten</Button>
            </div>
          </div>
        </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
