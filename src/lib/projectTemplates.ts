import { supabase } from './supabase';
import { saveTaskClients, type ProjectPhaseItem } from './portalApi';
import { ANY_CLIENT } from './taskAssignee';

/**
 * Projectsjablonen. `days` is de duur van een fase en `day` de deadline van een
 * taak binnen die fase, allebei in werkdagen. Externe taken zijn zichtbaar voor
 * de klant; interne taken enkel voor het team.
 */
interface TemplateTask {
  name: string;
  day: number;
  type: 'Intern' | 'Extern';
}

interface TemplatePhase {
  name: string;
  description: string;
  days: number;
  deliverables: string[];
  tasks: TemplateTask[];
}

export interface ProjectTemplate {
  id: string;
  label: string;
  category: string;
  phases: TemplatePhase[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'website',
    label: 'Website',
    category: 'Website',
    phases: [
      {
        name: 'Ontdekking',
        description: 'Intake, doelen en structuur vastleggen.',
        days: 5,
        deliverables: ['Intakeverslag', 'Sitemap'],
        tasks: [
          { name: 'Kick-offgesprek houden', day: 1, type: 'Intern' },
          { name: 'Logo, teksten en foto’s aanleveren', day: 4, type: 'Extern' },
          { name: 'Toegang tot domein en hosting regelen', day: 4, type: 'Extern' },
          { name: 'Sitemap en paginastructuur uitwerken', day: 5, type: 'Intern' },
        ],
      },
      {
        name: 'Ontwerp',
        description: 'Visuele richting en ontwerp van de belangrijkste pagina’s.',
        days: 10,
        deliverables: ['Ontwerp homepage', 'Ontwerp vervolgpagina’s'],
        tasks: [
          { name: 'Homepage ontwerpen', day: 5, type: 'Intern' },
          { name: 'Vervolgpagina’s ontwerpen', day: 8, type: 'Intern' },
          { name: 'Ontwerp nakijken en goedkeuren', day: 10, type: 'Extern' },
        ],
      },
      {
        name: 'Ontwikkeling',
        description: 'Technische bouw, inhoud en SEO-basis.',
        days: 15,
        deliverables: ['Testversie van de website', 'Mobiele versie'],
        tasks: [
          { name: 'Website opzetten en pagina’s bouwen', day: 9, type: 'Intern' },
          { name: 'Teksten en beelden plaatsen', day: 12, type: 'Intern' },
          { name: 'Formulieren en koppelingen instellen', day: 13, type: 'Intern' },
          { name: 'SEO-basis en snelheid in orde brengen', day: 15, type: 'Intern' },
        ],
      },
      {
        name: 'Feedback & testen',
        description: 'Samen nakijken, aanpassen en testen.',
        days: 7,
        deliverables: ['Verwerkte feedback', 'Test- en GDPR-controle'],
        tasks: [
          { name: 'Feedback op de testversie doorgeven', day: 3, type: 'Extern' },
          { name: 'Feedback verwerken', day: 6, type: 'Intern' },
          { name: 'Testen op gsm, tablet en computer', day: 7, type: 'Intern' },
          { name: 'Cookies, privacy en GDPR controleren', day: 7, type: 'Intern' },
        ],
      },
      {
        name: 'Lancering',
        description: 'Livegang, overdracht en nazorg.',
        days: 3,
        deliverables: ['Website online', 'Overdracht'],
        tasks: [
          { name: 'Goedkeuring geven voor livegang', day: 1, type: 'Extern' },
          { name: 'Website online zetten', day: 2, type: 'Intern' },
          { name: 'Uitleg en overdracht geven', day: 3, type: 'Intern' },
        ],
      },
    ],
  },
  {
    id: 'branding',
    label: 'Branding',
    category: 'Branding',
    phases: [
      {
        name: 'Ontdekking',
        description: 'Merk, doelgroep en concurrentie leren kennen.',
        days: 5,
        deliverables: ['Merkbriefing'],
        tasks: [
          { name: 'Merkgesprek houden', day: 1, type: 'Intern' },
          { name: 'Voorbeelden en voorkeuren aanleveren', day: 3, type: 'Extern' },
          { name: 'Doelgroep en concurrentie analyseren', day: 5, type: 'Intern' },
        ],
      },
      {
        name: 'Richting',
        description: 'Sfeer en stijlrichting bepalen.',
        days: 5,
        deliverables: ['Moodboards'],
        tasks: [
          { name: 'Moodboards uitwerken', day: 3, type: 'Intern' },
          { name: 'Stijlrichting kiezen', day: 5, type: 'Extern' },
        ],
      },
      {
        name: 'Ontwerp',
        description: 'Logo, kleuren en typografie ontwerpen.',
        days: 8,
        deliverables: ['Logovoorstellen', 'Kleuren en typografie'],
        tasks: [
          { name: 'Logovoorstellen ontwerpen', day: 5, type: 'Intern' },
          { name: 'Kleuren en typografie bepalen', day: 6, type: 'Intern' },
          { name: 'Feedback op de logovoorstellen geven', day: 8, type: 'Extern' },
        ],
      },
      {
        name: 'Uitwerking',
        description: 'Gekozen richting verfijnen en toepassen.',
        days: 7,
        deliverables: ['Definitief logo', 'Huisstijltoepassingen'],
        tasks: [
          { name: 'Logo verfijnen', day: 3, type: 'Intern' },
          { name: 'Huisstijltoepassingen ontwerpen', day: 6, type: 'Intern' },
          { name: 'Huisstijl goedkeuren', day: 7, type: 'Extern' },
        ],
      },
      {
        name: 'Oplevering',
        description: 'Stijlgids en alle bestanden overdragen.',
        days: 3,
        deliverables: ['Stijlgids', 'Logobestanden'],
        tasks: [
          { name: 'Stijlgids opmaken', day: 2, type: 'Intern' },
          { name: 'Logo- en drukbestanden opleveren', day: 3, type: 'Intern' },
        ],
      },
    ],
  },
];

// --- Datums (JJJJ-MM-DD, gerekend in UTC zodat de zomertijd niets verschuift) ---

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (date: Date) => date.toISOString().slice(0, 10);
const isWeekend = (date: Date) => date.getUTCDay() === 0 || date.getUTCDay() === 6;

export function addWorkingDays(start: string, days: number): string {
  const date = toDate(start);
  while (isWeekend(date)) date.setUTCDate(date.getUTCDate() + 1);
  for (let left = days; left > 0; ) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (!isWeekend(date)) left--;
  }
  return toIso(date);
}

export function workingDaysBetween(start: string, end: string): number {
  const date = toDate(addWorkingDays(start, 0));
  const last = toDate(end);
  let count = 0;
  while (date < last) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date <= last && !isWeekend(date)) count++;
  }
  return count;
}

export interface PlannedPhase extends Omit<TemplatePhase, 'tasks' | 'days'> {
  startDate: string;
  endDate: string;
  tasks: (Omit<TemplateTask, 'day'> & { dueDate: string })[];
}

/** Zet een sjabloon om naar echte datums. Met een deadline wordt de planning daarop uitgerekt of ingekort. */
export function planTemplate(template: ProjectTemplate, start: string, deadline?: string): PlannedPhase[] {
  const total = template.phases.reduce((sum, phase) => sum + phase.days, 0);
  const scale = deadline ? workingDaysBetween(start, deadline) / total : 1;
  const dateOf = (day: number) => addWorkingDays(start, Math.round(day * scale));

  let elapsed = 0;
  return template.phases.map(({ tasks, days, ...phase }) => {
    const begin = elapsed;
    elapsed += days;
    return {
      ...phase,
      startDate: dateOf(begin),
      endDate: dateOf(elapsed),
      tasks: tasks.map(({ day, ...task }) => ({ ...task, dueDate: dateOf(begin + day) })),
    };
  });
}

/** Maakt de taken en fases van een gepland sjabloon aan in een bestaand project. */
export async function applyTemplate(projectId: string, plan: PlannedPhase[], assigneeId?: string) {
  const taskPhases: Record<string, string> = {};
  const tasks = plan.flatMap((phase) =>
    phase.tasks.map((task) => {
      const id = crypto.randomUUID();
      taskPhases[id] = phase.name;
      return {
        id,
        name: task.name,
        description: '',
        type: task.type,
        priority: 'Gemiddeld',
        status: 'Te Doen',
        due_date: task.dueDate,
        project_id: projectId,
        assignee_id: (task.type === 'Intern' && assigneeId) || null,
      };
    })
  );
  const phases: ProjectPhaseItem[] = plan.map(({ tasks: _tasks, ...phase }, index) => ({
    ...phase,
    id: `phase-${projectId}-${index + 1}`,
    status: index === 0 ? 'Actief' : 'Gepland',
    clientVisible: true,
  }));

  const { error } = await supabase.from('tasks').insert(tasks);
  if (error) throw error;

  const res = await fetch(`/api/portal/project-template/${projectId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phases, taskPhases }),
  });
  if (!res.ok) throw new Error('Kon de projectfases niet opslaan');

  // Externe taken uit een sjabloon zijn altijd voor de klant
  await saveTaskClients(Object.fromEntries(tasks.filter((t) => t.type === 'Extern').map((t) => [t.id, ANY_CLIENT])));
}
