import * as React from 'react';
import { X, Briefcase, Users, Layout, FileText, Info, Repeat, Calendar } from 'lucide-react';
import { Button, Badge } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { Project, ProjectStatus } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { MONTHLY_PRESETS } from '../lib/monthlyPresets';
import { PROJECT_TEMPLATES, PlannedPhase, planTemplate, workingDaysBetween } from '../lib/projectTemplates';
import { cn, formatDate } from '../lib/utils';

export interface ProjectMonthlyConfig {
  enabled: boolean;
  title: string;
  monthlyAmount: number;
  billingCycle: 'monthly' | 'yearly';
  minMonths: number;
  owner: string;
  deliverables: string[];
}

export interface ProjectTemplateConfig {
  plan: PlannedPhase[];
  assigneeId?: string;
}

interface ProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Geeft false terug als opslaan mislukt: het paneel blijft dan open met de ingevulde gegevens. */
  onSave: (
    project: Project,
    monthlyConfig?: ProjectMonthlyConfig,
    template?: ProjectTemplateConfig,
    useQuotePhases?: boolean
  ) => Promise<boolean>;
  fromQuote?: {
    label: string;
    client: string;
    isNewClient: boolean;
    hasPhases: boolean;
    hasRetainer: boolean;
  };
}

const QUOTE_PHASES = 'quote';

export const ProjectModal = ({ isOpen, onClose, onSave, fromQuote }: ProjectModalProps) => {
  const { clients, teamMembers } = useDatabase();

  const [formData, setFormData] = React.useState<Partial<Project>>({
    name: '',
    client: fromQuote ? fromQuote.client : clients[0]?.name || '',
    description: '',
    status: 'Open' as ProjectStatus,
    progress: 0,
    category: 'Website',
    phase: 'Ontdekking',
    deadline: '',
    team: teamMembers.length > 0 ? [teamMembers[0]] : [],
  });

  const [isSaving, setIsSaving] = React.useState(false);
  // Een tweede klik kan binnenkomen voor React isSaving heeft verwerkt
  const savingRef = React.useRef(false);
  const [templateId, setTemplateId] = React.useState('');
  const [startDate, setStartDate] = React.useState(() => new Date().toLocaleDateString('sv-SE'));
  const [templateAssigneeId, setTemplateAssigneeId] = React.useState('');

  const template = PROJECT_TEMPLATES.find((t) => t.id === templateId);
  const deadlineTooSoon = Boolean(
    template && startDate && formData.deadline && workingDaysBetween(startDate, formData.deadline) < template.phases.length
  );
  const plan = template && startDate && !deadlineTooSoon ? planTemplate(template, startDate, formData.deadline) : undefined;
  const taskCount = plan?.reduce((sum, phase) => sum + phase.tasks.length, 0) || 0;

  const chooseTemplate = (id: string) => {
    setTemplateId(id);
    const next = PROJECT_TEMPLATES.find((t) => t.id === id);
    if (next) setFormData((prev) => ({ ...prev, category: next.category }));
  };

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current || (template && !plan)) return;
    const monthlyConfig: ProjectMonthlyConfig | undefined = monthlyEnabled && !fromQuote?.hasRetainer && monthlyTitle.trim()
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

    savingRef.current = true;
    setIsSaving(true);
    const saved = await onSave(
      {
        ...formData,
        id: `PRJ-${Math.floor(Math.random() * 10000)}`,
        lastUpdated: 'Zojuist',
        ...(plan && { phase: plan[0].name, deadline: plan[plan.length - 1].endDate }),
      } as Project,
      monthlyConfig,
      plan && { plan, assigneeId: templateAssigneeId || undefined },
      templateId === QUOTE_PHASES
    );
    savingRef.current = false;
    setIsSaving(false);
    if (!saved) return;
    setMonthlyEnabled(false);
    setTemplateId('');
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
            <h2 className="text-base font-semibold text-ink">{fromQuote ? 'Project starten' : 'Nieuw Project Initialiseren'}</h2>
            <p className="text-xs text-ink-muted font-semibold mt-1">{fromQuote ? `Offerte ${fromQuote.label}` : 'Creatief Productieproces'}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-hover rounded-full text-ink-subtle transition-colors">
            <X size={24} />
          </button>
        </div>

        <form className="flex-1 overflow-y-auto min-h-0 flex flex-col" onSubmit={handleSubmit}>
          <div className="p-6 space-y-6">
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-ink-muted">Sjabloon</legend>
            <div className="flex flex-wrap gap-2">
              {[
                { id: '', label: 'Leeg project' },
                ...(fromQuote?.hasPhases ? [{ id: QUOTE_PHASES, label: 'Fases uit de offerte' }] : []),
                ...PROJECT_TEMPLATES,
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={templateId === t.id}
                  onClick={() => chooseTemplate(t.id)}
                  className={cn(
                    'min-h-11 sm:min-h-9 px-3.5 py-1.5 rounded-control border text-sm font-medium transition-colors cursor-pointer',
                    templateId === t.id ? 'border-ink bg-selected text-ink' : 'border-line-strong text-ink-muted hover:bg-hover'
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </fieldset>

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
                {fromQuote?.isNewClient && (
                  <option value={fromQuote.client}>{fromQuote.client} (nieuwe klant uit offerte)</option>
                )}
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
            {template ? (
            <div className="space-y-2">
              <label htmlFor="project-start" className="text-xs font-semibold text-ink-muted">Startdatum</label>
              <input
                id="project-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>
            ) : templateId !== QUOTE_PHASES && (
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
            )}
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

          {template && (
            <section className="rounded-card border border-line overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-line">
                <h3 className="text-sm font-semibold text-ink">
                  Planning{plan && ` · ${plan.length} fases, ${taskCount} taken`}
                </h3>
                <label className="flex items-center gap-2 text-xs text-ink-muted">
                  Interne taken voor
                  <select
                    value={templateAssigneeId}
                    onChange={(e) => setTemplateAssigneeId(e.target.value)}
                    className="rounded-control min-h-11 px-2 sm:min-h-8 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  >
                    <option value="">Niemand</option>
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </label>
              </header>
              {deadlineTooSoon && (
                <p role="alert" className="px-4 py-3 text-sm text-danger">
                  De deadline ligt te dicht bij de startdatum voor dit sjabloon. Kies een latere deadline of laat ze leeg.
                </p>
              )}
              {plan && (
                <ol className="divide-y divide-line">
                  {plan.map((phase) => (
                    <li key={phase.name}>
                      <details>
                        <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-hover">
                          <span className="font-medium text-ink">{phase.name}</span>
                          <span className="text-xs text-ink-muted tabular-nums">
                            {phase.tasks.length} taken · tot {formatDate(phase.endDate)}
                          </span>
                        </summary>
                        <ul className="px-4 pb-3 space-y-1.5">
                          {phase.tasks.map((task) => (
                            <li key={task.name} className="flex justify-between gap-3 text-xs text-ink-muted">
                              <span>
                                {task.name}
                                {task.type === 'Extern' && <span className="text-ink-subtle"> · voor de klant</span>}
                              </span>
                              <span className="shrink-0 tabular-nums">{formatDate(task.dueDate)}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}

          {/* Optioneel maandelijks vervolgtraject direct koppelen */}
          {fromQuote?.hasRetainer ? (
            <p className="rounded-card border border-line bg-canvas p-4 text-sm text-ink-muted">
              Het maandelijkse traject van deze offerte loopt al. Je vindt het bij Intern → Maandelijks.
            </p>
          ) : (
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
          )}

          </div>
          <div className="p-6 border-t border-line bg-canvas flex flex-col md:flex-row items-center justify-between gap-6 sticky bottom-0">
            <div className="flex items-center gap-2 text-warning">
              <Info size={16} />
              <span className="text-xs font-semibold">Standaard Lead: {teamMembers[0]?.name || "Niet toegewezen"}</span>
            </div>
            <div className="flex gap-4 w-full md:w-auto">
              <Button type="button" variant="secondary" className="flex-1 md:flex-none" onClick={onClose}>Annuleren</Button>
              <Button type="submit" disabled={isSaving} className="flex-1 md:flex-none">{isSaving ? 'Bezig...' : 'Project Starten'}</Button>
            </div>
          </div>
        </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
