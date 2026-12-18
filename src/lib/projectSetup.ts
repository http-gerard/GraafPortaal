import type { ProjectMonthlyConfig, ProjectTemplateConfig } from '../components/ProjectModal';
import { applyTemplate } from './projectTemplates';
import { supabase } from './supabase';

interface NewProject {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
  quoteId?: string;
  quoteNumber?: string;
}

/** Stappen na het aanmaken van een project. Geeft terug wat niet gelukt is, zodat de gebruiker dat zelf kan aanvullen. */
export async function finishProjectSetup(
  project: NewProject,
  monthly?: ProjectMonthlyConfig,
  template?: ProjectTemplateConfig
): Promise<string[]> {
  const failed: string[] = [];

  const { error } = await supabase
    .from('project_activities')
    .insert([{ project_id: project.id, text: 'Project succesvol opgestart', type: 'start' }]);
  if (error) console.error(error);

  if (monthly?.enabled && monthly.title) {
    const res = await fetch('/api/portal/monthly-projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: project.clientId,
        clientName: project.clientName,
        projectId: project.id,
        projectName: project.name,
        quoteId: project.quoteId,
        quoteNumber: project.quoteNumber,
        title: monthly.title,
        monthlyAmount: monthly.monthlyAmount,
        billingCycle: monthly.billingCycle,
        minMonths: monthly.minMonths,
        owner: monthly.owner,
        status: 'Actief',
        deliverables: monthly.deliverables.map((title, idx) => ({ id: `del-${Date.now()}-${idx}`, title })),
      }),
    }).catch(() => null);
    if (!res?.ok) failed.push('het maandelijkse traject');
  }

  if (template) {
    try {
      await applyTemplate(project.id, template.plan, template.assigneeId);
    } catch (e) {
      console.error(e);
      failed.push('de taken en fases van het sjabloon');
    }
  }
  return failed;
}
