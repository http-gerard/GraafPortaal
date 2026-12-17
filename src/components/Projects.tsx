import * as React from 'react';
import { Search, Plus, Clock, ArrowUpRight } from 'lucide-react';
import { Card, Badge, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { Project } from '../types';
import { cn } from '../lib/utils';
import { motion } from 'motion/react';
import { ProjectModal, ProjectMonthlyConfig, ProjectTemplateConfig } from './ProjectModal';
import { applyTemplate } from '../lib/projectTemplates';
import { supabase } from '../lib/supabase';

const formatLastUpdated = (dateStr: string) => {
  if (!dateStr) return 'Onbekend';
  if (dateStr.includes('T')) {
    try {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' om');
      }
    } catch(e) {}
  }
  return dateStr;
};

interface ProjectsProps {
  onViewProject: (id: string) => void;
}

export const Projects = ({ onViewProject }: ProjectsProps) => {
  const { projects, clients, refreshData } = useDatabase();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('Alle');

  const filteredProjects = projects.filter(project => {
    const matchesSearch = project.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         project.client.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'Alle' || project.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const [isProjectModalOpen, setIsProjectModalOpen] = React.useState(false);

  const handleSave = async (p: Project, monthlyConfig?: ProjectMonthlyConfig, template?: ProjectTemplateConfig) => {
    try {
      const clientId = clients.find(c => c.name === p.client)?.id;
      if (!clientId) {
        alert('Selecteer een bestaande klant uit Klanten (Client Hub).');
        return;
      }
      const { data: proj, error } = await supabase.from('projects').insert([{
        name: p.name,
        description: p.description,
        status: p.status,
        progress: p.progress,
        client_id: clientId,
        deadline: p.deadline || null,
        category: p.category,
        phase: p.phase
      }]).select().single();
      
      if (!error && proj) {
         await supabase.from('project_activities').insert([{
           project_id: proj.id,
           text: "Project succesvol opgestart",
           type: 'start'
         }]);

         const started = await fetch('/api/portal/project-started', {
           method: 'POST',
           headers: { 'Content-Type': 'application/json' },
           body: JSON.stringify({ projectId: proj.id }),
         }).catch(() => null);
         if (!started?.ok) {
           alert('Het project is aangemaakt, maar de taak voor de voorschotfactuur niet. Voeg die zelf toe bij Taken.');
         }

         if (monthlyConfig?.enabled && monthlyConfig.title) {
           await fetch('/api/portal/monthly-projects', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify({
               clientId,
               clientName: p.client.trim(),
               projectId: proj.id,
               projectName: proj.name,
               title: monthlyConfig.title,
               monthlyAmount: monthlyConfig.monthlyAmount,
               billingCycle: monthlyConfig.billingCycle,
               minMonths: monthlyConfig.minMonths,
               owner: monthlyConfig.owner,
               status: 'Actief',
               deliverables: (monthlyConfig.deliverables || []).map((t, idx) => ({
                 id: `del-${Date.now()}-${idx}`,
                 title: t,
               })),
             }),
           }).catch(console.error);
         }
      }
      if (error) throw error;
      if (template && proj) {
        try {
          await applyTemplate(proj.id, template.plan, template.assigneeId);
        } catch (templateError) {
          console.error(templateError);
          alert('Het project is aangemaakt, maar het sjabloon is niet volledig toegepast. Kijk de taken en fases na in het project.');
        }
      }
      await refreshData();
      setIsProjectModalOpen(false);
    } catch (e) {
      console.error(e);
      alert('Fout bij opslaan');
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-ink">Projecten</h1>
          <p className="text-ink-muted">Volledig overzicht van alle lopende en voltooide opdrachten.</p>
        </div>
        <Button className="w-full md:w-auto flex items-center gap-2" onClick={() => setIsProjectModalOpen(true)}>
          <Plus size={16} /> Nieuw project
        </Button>
      </header>

      {/* Modern Filter Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-center bg-white p-2 rounded-card border border-line">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-ink-subtle" size={18} />
          <input 
            type="text" 
            placeholder="Zoeken op project of klant..."
            className="w-full rounded-control min-h-11 py-1.5 sm:min-h-9 pl-14 pr-6 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 p-2">
          {['Alle', 'Open', 'In Uitvoering', 'Klaar'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={cn(
                "px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-xs font-medium transition-colors",
                statusFilter === status 
                  ? "bg-selected text-ink" 
                  : "bg-transparent text-ink-subtle hover:text-ink hover:bg-selected"
              )}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProjects.map((project) => (
          <Card 
            key={project.id} 
            className="relative flex flex-col p-0 overflow-hidden group transition-colors duration-200 cursor-pointer"
            onClick={() => onViewProject(project.id)}
          >
            <div className="flex-1 p-6 space-y-6">
              <div className="flex items-start justify-between">
                <Badge variant={project.status === 'Klaar' ? 'healthy' : project.status === 'In Uitvoering' ? 'default' : 'on-hold'}>
                  {project.status}
                </Badge>
                <div className="text-xs text-ink-muted font-medium truncate max-w-[150px] text-right">
                  {project.team.slice(0, 3).map(m => m.name.split(' ')[0]).join(', ')}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-base font-semibold text-ink transition-colors">
                  {project.name}
                </h3>
                <div className="flex items-center gap-2 text-xs font-semibold text-ink-subtle">
                  <span className="text-ink">{project.client}</span>
                  {project.category && (
                    <>
                      <span className="w-1 h-1 bg-line-strong rounded-full"></span>
                      <span>{project.category}</span>
                    </>
                  )}
                </div>
              </div>

              <p className="text-ink-muted text-xs leading-relaxed line-clamp-2 h-8">
                {project.description}
              </p>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-ink-subtle">
                  <span>Voortgang</span>
                  <span className="text-ink">{project.progress}%</span>
                </div>
                <div className="w-full h-2 bg-selected rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${project.progress}%` }}
                    className="bg-accent h-full rounded-full transition-all" 
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-5 bg-canvas border-t border-line flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                <Clock size={12} className="text-ink" />
                {formatLastUpdated(project.lastUpdated)}
              </div>
              <ArrowUpRight size={18} className="text-ink-subtle transition-colors" />
            </div>
          </Card>
        ))}
      </div>
      <ProjectModal 
        isOpen={isProjectModalOpen} 
        onClose={() => setIsProjectModalOpen(false)} 
        onSave={handleSave} 
      />
    </div>
  );
};
