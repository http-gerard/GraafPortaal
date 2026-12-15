import * as React from 'react';
import { ChevronRight, CloudUpload, Download, FileEdit, FileText, Info, X, Calendar, Users, FileIcon, Trash2, CheckCircle, Check, UserCircle, Activity, MessageSquare, Rocket, RefreshCw, Repeat, Plus, ArrowUpRight } from 'lucide-react';
import { Card, Badge, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { cn, formatDate } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { TaskDetailOverlay } from './TaskDetailOverlay';
import { ProjectPhaseHub } from './ProjectPhaseHub';
import { ProjectOneDriveDeliverables } from './ProjectOneDriveDeliverables';
import { TaskStatus, Task } from '../types';
import { MonthlyProject, fetchPortalState, formatEuro } from '../lib/portalApi';
import { MONTHLY_PRESETS } from '../lib/monthlyPresets';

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

interface ProjectDetailsProps {
  projectId?: string;
  /** Toon enkel projecten van deze klant (klantenportaal). */
  clientId?: string;
  onAddTask?: () => void;
  onNavigateToProject?: (id: string) => void;
  onNavigateToClient?: (id: string) => void;
  onNavigateToMonthly?: () => void;
  viewMode?: 'agency' | 'client';
}

export const ProjectDetails = ({ 
  projectId, 
  clientId,
  onAddTask,
  onNavigateToProject,
  onNavigateToClient,
  onNavigateToMonthly,
  viewMode = 'agency'
}: ProjectDetailsProps) => {
  const { projects: allProjects, clients, teamMembers, tasks: dbTasks, refreshData } = useDatabase();

  const clientName = clientId ? clients.find(c => c.id === clientId)?.name : undefined;
  const projects = clientId ? allProjects.filter(p => clientName && p.client === clientName) : allProjects;
  const project = projects.find(p => p.id === projectId) || projects[0];
  if (!project) return <div className="p-6 text-center font-semibold text-ink-muted">Geen projecten gevonden.</div>;
  const [showNotification, setShowNotification] = React.useState(false);
  const phases = ['Ontdekking', 'Ontwerp', 'Ontwikkeling', 'Laatste Beoordeling', 'Lancering'];
  const [currentPhase, setCurrentPhase] = React.useState(project.phase || 'Ontdekking');
  const activeIndex = phases.indexOf(currentPhase);
  
  const [isEditingProject, setIsEditingProject] = React.useState(false);
  const [editedProject, setEditedProject] = React.useState(project);
  const [savingProject, setSavingProject] = React.useState(false);
  const [projectSaveToast, setProjectSaveToast] = React.useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = React.useState<string>('Studio Graaf');

  React.useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const user = data?.user;
      if (!user) return;
      const metaName = user.user_metadata?.full_name || user.user_metadata?.name;
      if (metaName) {
        setCurrentUserName(String(metaName).split(' ')[0]);
        return;
      }
      const email = (user.email || '').toLowerCase();
      if (email.includes('gerard')) setCurrentUserName('Gérard');
      else if (email.includes('warre')) setCurrentUserName('Warre');
      else if (email) {
        const prefix = email.split('@')[0];
        setCurrentUserName(prefix.charAt(0).toUpperCase() + prefix.slice(1));
      }
    }).catch(() => {});
  }, []);

  const logProjectActivity = React.useCallback(
    async (text: string, type: 'status' | 'feedback' | 'start' = 'status') => {
      try {
        const { data: act } = await supabase
          .from('project_activities')
          .insert([{ project_id: project.id, text, type }])
          .select()
          .single();

        if (act) {
          setActivities((prev) => [
            {
              id: act.id,
              text: act.text,
              type: act.type,
              time: new Date(act.created_at).toLocaleString('nl-BE', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              }),
            },
            ...prev,
          ]);
        }
      } catch (e) {
        console.error('Fout bij loggen activiteit:', e);
      }
    },
    [project.id]
  );

  React.useEffect(() => {
    setEditedProject(project);
    setCurrentPhase(project.phase || 'Ontdekking');
  }, [project]);

  const handleSaveProjectEdits = async () => {
    setSavingProject(true);
    try {
      const targetClient = clients.find(
        (c) => c.name.trim().toLowerCase() === (editedProject.client || '').trim().toLowerCase()
      );
      const updatePayload: Record<string, any> = {
        name: editedProject.name,
        deadline: editedProject.deadline || null,
        category: editedProject.category,
        status: editedProject.status,
      };
      if (targetClient) {
        updatePayload.client_id = targetClient.id;
      }

      const { error } = await supabase
        .from('projects')
        .update(updatePayload)
        .eq('id', project.id);

      if (error) throw error;

      await logProjectActivity(`${currentUserName} heeft de projectgegevens bijgewerkt`, 'status');
      await refreshData();
      setIsEditingProject(false);
      setProjectSaveToast('Projectwijzigingen opgeslagen!');
      setTimeout(() => setProjectSaveToast(null), 3000);
    } catch (err: any) {
      console.error('Fout bij opslaan project:', err);
      alert('Fout bij opslaan van project: ' + (err?.message || 'Onbekende fout'));
    } finally {
      setSavingProject(false);
    }
  };

  const handleProjectStatusChange = async (newStatus: 'Open' | 'In Uitvoering' | 'Klaar') => {
    setEditedProject((prev) => ({ ...prev, status: newStatus }));
    try {
      const { error } = await supabase
        .from('projects')
        .update({ status: newStatus })
        .eq('id', project.id);
      if (error) throw error;
      await logProjectActivity(`${currentUserName} wijzigde projectstatus naar "${newStatus}"`, 'status');
      await refreshData();
    } catch (err: any) {
      console.error('Fout bij updaten projectstatus:', err);
      alert('Fout bij updaten status: ' + (err?.message || 'Onbekende fout'));
      setEditedProject(project);
    }
  };

  // Linked Monthly Retainer state (agency-only)
  const [linkedMonthly, setLinkedMonthly] = React.useState<MonthlyProject[]>([]);
  const [showStartMonthly, setShowStartMonthly] = React.useState(false);
  const [newMpTitle, setNewMpTitle] = React.useState('Hosting & Onderhoud');
  const [newMpAmount, setNewMpAmount] = React.useState('99');
  const [newMpCycle, setNewMpCycle] = React.useState<'monthly' | 'yearly'>('monthly');
  const [newMpMinMonths, setNewMpMinMonths] = React.useState('12');
  const [newMpOwner, setNewMpOwner] = React.useState('Gérard');
  const [newMpTasks, setNewMpTasks] = React.useState<string[]>(MONTHLY_PRESETS[0].tasks);
  const [savingMonthly, setSavingMonthly] = React.useState(false);

  const matchedClient = React.useMemo(
    () => clients.find((c) => c.name.trim().toLowerCase() === (project.client || '').trim().toLowerCase()),
    [clients, project.client]
  );

  React.useEffect(() => {
    if (viewMode !== 'agency') return;
    fetchPortalState()
      .then((s) => {
        const all = s.monthlyProjects || [];
        const matches = all.filter(
          (mp) =>
            mp.projectId === project.id ||
            (matchedClient && mp.clientId === matchedClient.id) ||
            mp.clientName.trim().toLowerCase() === (project.client || '').trim().toLowerCase()
        );
        setLinkedMonthly(matches);
      })
      .catch(console.error);
  }, [project.id, project.client, matchedClient, viewMode]);

  const handleStartMonthlyFromProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMpTitle.trim()) return;
    setSavingMonthly(true);
    try {
      const res = await fetch('/api/portal/monthly-projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: matchedClient?.id,
          clientName: project.client,
          projectId: project.id,
          projectName: project.name,
          title: newMpTitle.trim(),
          monthlyAmount: Number(newMpAmount.replace(',', '.')) || 0,
          billingCycle: newMpCycle,
          minMonths: Number(newMpMinMonths) || 0,
          owner: newMpOwner,
          status: 'Actief',
          deliverables: newMpTasks.map((t, idx) => ({ id: `del-${Date.now()}-${idx}`, title: t })),
        }),
      });
      const data = await res.json();
      if (data.success && data.project) {
        setLinkedMonthly((prev) => [data.project, ...prev]);
        setShowStartMonthly(false);
      }
    } finally {
      setSavingMonthly(false);
    }
  };
  
  // Klanten zien alleen externe taken
  const getVisibleTasks = () => dbTasks.filter(t =>
    (t.project === project.id || t.project === project.name) && (viewMode === 'agency' || t.type === 'Extern')
  );
  const [tasks, setTasks] = React.useState<Task[]>(getVisibleTasks);
  React.useEffect(() => {
    setTasks(getVisibleTasks());
  }, [dbTasks, project.id, project.name, viewMode]);
  
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);

  const [uploadedFiles, setUploadedFiles] = React.useState<{id: string, name: string, size: string, date: string}[]>([]);
  const [isDragging, setIsDragging] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [notes, setNotes] = React.useState("");
  const [isNoteClientFacing, setIsNoteClientFacing] = React.useState(false);
    const [noteHistory, setNoteHistory] = React.useState<{id: string, author: string, timestamp: Date, text: string, isClientFacing: boolean}[]>([]);
  const [activities, setActivities] = React.useState<{id: string, text: string, type: string, time: string}[]>([]);

  React.useEffect(() => {
    if (!project) return;
    const loadProjectData = async () => {
      const { data: notesData, error: notesError } = await supabase.from('project_notes').select('*').eq('project_id', project.id).order('created_at', { ascending: false });
      if (notesError) console.error("Error fetching notes:", notesError);
      if (notesData) {
        setNoteHistory(notesData.map((n: any) => ({
          id: n.id,
          author: n.author,
          timestamp: new Date(n.created_at),
          text: n.text,
          isClientFacing: n.is_client_facing
        })));
      }

      const { data: actData, error: actError } = await supabase.from('project_activities').select('*').eq('project_id', project.id).order('created_at', { ascending: false });
      if (actError) console.error("Error fetching activities:", actError);
      if (actData) {
        setActivities(actData.map((a: any) => ({
          id: a.id,
          text: a.text,
          type: a.type,
          time: new Date(a.created_at).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        })));
      }
    };
    loadProjectData();
  }, [project?.id]);
  const [isSavingNotes, setIsSavingNotes] = React.useState(false);
  const [showSaveSuccess, setShowSaveSuccess] = React.useState(false);

  const handleSaveNotes = async () => {
    if (!notes.trim() || !project) return;
    
    setIsSavingNotes(true);
    try {
      const authorName = viewMode === 'client' ? (project.client || 'Klant') : currentUserName;
      const { data, error } = await supabase.from('project_notes').insert([{
        project_id: project.id,
        author: authorName,
        text: notes.trim(),
        is_client_facing: viewMode === 'client' ? true : isNoteClientFacing
      }]).select().single();
      
      if (error) throw error;
      
      const newEntry = {
        id: data.id,
        author: data.author,
        timestamp: new Date(data.created_at),
        text: data.text,
        isClientFacing: data.is_client_facing
      };
      
      setNoteHistory(prev => [newEntry, ...prev]);
      setNotes("");
      setShowSaveSuccess(true);
      setTimeout(() => setShowSaveSuccess(false), 3000);
    } catch(err) {
      console.error(err);
      alert('Fout bij opslaan notitie');
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!window.confirm('Deze projectnotitie verwijderen?')) return;
    try {
      const { error } = await supabase.from('project_notes').delete().eq('id', noteId);
      if (error) throw error;
      setNoteHistory((prev) => prev.filter((n) => n.id !== noteId));
    } catch (err) {
      console.error('Fout bij verwijderen notitie:', err);
      alert('Kon notitie niet verwijderen');
    }
  };

  const handleFileUpload = (files: FileList | null) => {
    if (!files) return;
    const newFiles = Array.from(files).map(f => ({
      id: Math.random().toString(36).substr(2, 9),
      name: f.name,
      size: (f.size / 1024 / 1024).toFixed(2) + ' MB',
      date: new Date().toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' })
    }));
    setUploadedFiles(prev => [...newFiles, ...prev]);
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileUpload(e.dataTransfer.files);
  };

  const removeFile = (id: string) => {
    setUploadedFiles(prev => prev.filter(f => f.id !== id));
  };

  const handleStatusChange = async (taskId: string, newStatus: TaskStatus) => {
    const targetTask = tasks.find((t) => t.id === taskId);
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
    if (selectedTask?.id === taskId) {
      setSelectedTask(prev => prev ? { ...prev, status: newStatus } : null);
    }
    try {
      const { error } = await supabase.from('tasks').update({ status: newStatus }).eq('id', taskId);
      if (error) throw error;
      const statusLabel = newStatus === 'Klaar' ? 'Afgerond' : newStatus === 'In Uitvoering' ? 'Bezig' : 'Nog starten';
      if (targetTask) {
        await logProjectActivity(`${currentUserName} zette taak "${targetTask.name}" op ${statusLabel}`, 'status');
      }
      await refreshData();
    } catch(err: any) {
      console.error(err);
      alert('Fout bij updaten status: ' + err.message);
    }
  };

  const handlePhaseClick = async (phase: string) => {
    setCurrentPhase(phase);
    setShowNotification(true);
    setTimeout(() => setShowNotification(false), 3000);
    
    // Calculate new progress based on phase index
    const phaseIndex = phases.indexOf(phase);
    const newProgress = Math.min(100, Math.max(0, (phaseIndex + 1) * 20));
    
    try {
      // 1. Update project phase and progress
      const { error } = await supabase.from('projects').update({ phase, progress: newProgress }).eq('id', project.id);
      if (error) throw error;
      
      // 2. Log activity with real user name
      await logProjectActivity(`${currentUserName} heeft de actieve fase gewijzigd naar "${phase}"`, 'start');
      
      // 3. Refresh context
      await refreshData();
    } catch (err) {
      console.error('Fout bij opslaan projectfase:', err);
      setCurrentPhase(project.phase || 'Ontdekking');
    }
  };

  const toStartTasks = tasks.filter(t => t.status === 'Te Doen');
  const inProgressTasks = tasks.filter(t => t.status === 'In Uitvoering');
  const completedTasks = tasks.filter(t => t.status === 'Klaar');

  const TaskTable = ({ taskList }: { taskList: Task[] }) => (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse table-fixed">
        <thead>
          <tr className="bg-canvas border-b border-line">
            <th className="w-1 px-0"></th>
            <th className="px-4 py-3 text-xs font-semibold text-ink-muted">Taaknaam</th>
            <th className="w-[140px] px-4 py-3 text-xs font-semibold text-ink-muted text-center">Prioriteit</th>
            <th className="w-[160px] px-4 py-3 text-xs font-semibold text-ink-muted">Uitvoerende</th>
            <th className="w-[140px] px-4 py-3 text-xs font-semibold text-ink-muted">Deadline</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {taskList.map((task) => {
            const statusColor = 
              task.status === 'Te Doen' ? 'bg-danger' : 
              task.status === 'In Uitvoering' ? 'bg-warning' : 
              'bg-ink';

            return (
              <tr 
                key={task.id}
                className="group hover:bg-hover transition-colors duration-150 cursor-pointer"
                onClick={() => setSelectedTask(task)}
              >
                <td className={cn("w-1 p-0 transition-colors", statusColor)}></td>
                <td className="px-4 py-3 overflow-hidden">
                  <div className="flex items-center gap-3 truncate">
                    <button
                      className="focus:outline-none"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStatusChange(task.id, task.status === 'Klaar' ? 'Te Doen' : 'Klaar');
                      }}
                    >
                      <CheckCircle size={18} className={cn("flex-shrink-0 transition-colors", task.status === 'Klaar' ? "text-ink" : "text-ink-subtle group-hover:text-ink")} />
                    </button>
                    <span className={cn("font-semibold text-sm truncate", task.status === 'Klaar' ? "text-ink-subtle line-through" : "text-ink")}>
                      {task.name}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-center">
                    <Badge variant={task.priority === 'Hoog' ? 'review' : 'default'} className="px-2 py-0.5 text-xs">
                      <span className={cn("h-1.5 w-1.5 rounded-full mr-1.5", task.priority === 'Hoog' ? 'bg-danger' : 'bg-ink-subtle')}></span>
                      {task.priority}
                    </Badge>
                  </div>
                </td>
                <td className="px-4 py-3 overflow-hidden">
                  <div className="flex items-center gap-2 truncate">
                    <span className="text-xs text-ink-muted font-semibold truncate">
                      {task.assignee?.name.split(' ')[0] || 'Unassigned'}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 text-ink-muted text-sm font-medium">{formatDate(task.dueDate)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      {projectSaveToast && (
        <div className="p-3.5 rounded-card bg-success-soft border border-success/25 text-success text-xs font-semibold flex items-center gap-2">
          <CheckCircle size={16} />
          <span>{projectSaveToast}</span>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-2 p-6 flex flex-col justify-between min-h-[160px] relative">
          {viewMode === 'agency' && (
            <div className="absolute top-6 right-6 flex items-center gap-2">
              {isEditingProject ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditedProject(project);
                      setIsEditingProject(false);
                    }}
                    className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-hover hover:bg-line-strong text-ink-muted text-sm font-medium cursor-pointer"
                  >
                    Annuleren
                  </button>
                  <button
                    type="button"
                    disabled={savingProject}
                    onClick={handleSaveProjectEdits}
                    className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-ink hover:bg-ink/85 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle size={15} />
                    {savingProject ? 'Opslaan...' : 'Opslaan'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsEditingProject(true)}
                  className="p-2 rounded-full hover:bg-selected text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                  title="Bewerk Project"
                >
                  <FileEdit size={20} />
                </button>
              )}
            </div>
          )}
          <div>
            <nav className="flex items-center gap-2 text-ink-muted mb-2">
              <span className="text-xs font-semibold">Projecten</span>
              <ChevronRight size={14} />
              {isEditingProject ? (
                <select
                  value={editedProject.category || 'Website'}
                  onChange={(e) => setEditedProject({ ...editedProject, category: e.target.value })}
                  className="rounded-control px-2 py-0.5 text-xs text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  {['Branding', 'Website', 'Advertentie', 'Sociale Media'].map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              ) : (
                <span className="text-xs font-semibold text-ink">{editedProject.category || 'Website'}</span>
              )}
            </nav>
            {isEditingProject ? (
              <input 
                value={editedProject.name}
                onChange={(e) => setEditedProject({...editedProject, name: e.target.value})}
                className="text-2xl text-ink mb-4 min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control w-full max-w-lg border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            ) : (
              <h1 className="text-2xl font-semibold text-ink mb-4 pr-12">{editedProject.name}</h1>
            )}
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            <div
              className={cn(
                'flex items-center gap-2 px-3 py-1 rounded-md relative',
                editedProject.status === 'Klaar'
                  ? 'bg-success-soft text-success'
                  : editedProject.status === 'Open'
                  ? 'bg-warning-soft text-warning'
                  : 'bg-selected text-ink'
              )}
            >
              <span
                className={cn(
                  'w-2 h-2 rounded-full flex-shrink-0',
                  editedProject.status === 'Klaar'
                    ? 'bg-success'
                    : editedProject.status === 'Open'
                    ? 'bg-warning'
                    : 'bg-ink'
                )}
              ></span>
              {viewMode === 'agency' ? (
                <>
                  <select 
                    value={editedProject.status}
                    onChange={(e) => handleProjectStatusChange(e.target.value as 'Open' | 'In Uitvoering' | 'Klaar')}
                    className="text-xs font-semibold bg-transparent outline-none cursor-pointer appearance-none pr-4 z-10"
                  >
                    <option value="Open">Open</option>
                    <option value="In Uitvoering">In Uitvoering</option>
                    <option value="Klaar">Klaar</option>
                  </select>
                  <ChevronRight size={12} className="absolute right-2 opacity-50 pointer-events-none rotate-90" />
                </>
              ) : (
                <span className="text-xs font-semibold">{editedProject.status}</span>
              )}
            </div>
            
            <div className="flex items-center gap-1.5 text-ink-muted text-sm font-medium bg-hover px-3 py-1 rounded-md">
              <Calendar size={14} className="text-ink-muted" /> 
              Deadline: 
              {isEditingProject ? (
                <input 
                  type="date"
                  value={editedProject.deadline || ''}
                  onChange={(e) => setEditedProject({...editedProject, deadline: e.target.value})}
                  className="rounded-control px-2 py-0.5 ml-1 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              ) : (
                <span className="ml-1">{editedProject.deadline ? formatDate(editedProject.deadline) : 'Geen deadline'}</span>
              )}
            </div>
            
            <span className="text-ink-muted text-sm font-medium ml-auto">Laatst bijgewerkt {formatLastUpdated(project.lastUpdated)}</span>
          </div>
        </Card>

        <Card className="bg-ink p-6 flex flex-col justify-center text-white relative">
          {isEditingProject && (
             <div className="absolute inset-0 bg-selected border-2 border-ink rounded-card pointer-events-none" />
          )}
          <p className="text-xs font-semibold text-white/65 mb-2">Klant</p>
          {isEditingProject ? (
             <select
               value={editedProject.client}
               onChange={(e) => setEditedProject({ ...editedProject, client: e.target.value })}
               className="text-base font-semibold bg-white/10 min-h-11 px-3 py-1.5 sm:min-h-9 rounded-control border border-white/20 outline-none text-white w-full"
             >
               {clients.map((c) => (
                 <option key={c.id} value={c.name}>{c.name}</option>
               ))}
             </select>
          ) : matchedClient && onNavigateToClient ? (
             <button
               type="button"
               onClick={() => onNavigateToClient(matchedClient.id)}
               className="text-left text-base font-medium hover:text-accent transition-colors inline-flex items-center gap-1.5 cursor-pointer"
             >
               <span>{editedProject.client}</span>
               <ArrowUpRight size={16} className="opacity-70" />
             </button>
          ) : (
             <p className="text-base font-semibold">{editedProject.client}</p>
          )}
          
          <div className="mt-6 flex flex-wrap gap-1 text-sm font-medium text-white/80">
            {editedProject.team.map(m => m.name.split(' ')[0]).join(', ')}
          </div>
        </Card>
      </div>

      {/* Agency-only: Linked Monthly Retainer Strip + 1-click Start */}
      {viewMode === 'agency' && (
        <div
          className={cn(
            'rounded-card p-5 border transition-colors space-y-4',
            project.status === 'Klaar' || currentPhase === 'Lancering'
              ? 'bg-ink text-white border-accent/30'
              : 'bg-white text-ink border-line'
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'w-10 h-10 rounded-control flex items-center justify-center',
                  project.status === 'Klaar' || currentPhase === 'Lancering'
                    ? 'bg-accent text-ink'
                    : 'bg-selected text-ink'
                )}
              >
                <Repeat size={18} />
              </div>
              <div>
                <div className="text-xs font-semibold opacity-70">
                  Maandelijks Vervolgtraject · {project.client}
                </div>
                {linkedMonthly.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 mt-0.5">
                    {linkedMonthly.map((mp) => (
                      <span
                        key={mp.id}
                        className={cn(
                          'inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-md',
                          project.status === 'Klaar' || currentPhase === 'Lancering'
                            ? 'bg-white/10 text-accent'
                            : 'bg-success-soft text-success'
                        )}
                      >
                        {mp.title} · {formatEuro(mp.monthlyAmount)}/mnd ({mp.status})
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs font-semibold opacity-80 mt-0.5">
                    {project.status === 'Klaar' || currentPhase === 'Lancering'
                      ? 'Project is in afronding/opgeleverd — koppel nu Hosting, SEO, Social of Ads voor maandelijkse opvolging.'
                      : 'Nog geen maandelijks abonnement gekoppeld aan deze klant of dit project.'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {linkedMonthly.length > 0 && onNavigateToMonthly && (
                <button
                  type="button"
                  onClick={onNavigateToMonthly}
                  className={cn(
                    'px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                    project.status === 'Klaar' || currentPhase === 'Lancering'
                      ? 'bg-white/10 hover:bg-white/20 text-white'
                      : 'bg-hover hover:bg-line-strong text-ink-muted'
                  )}
                >
                  Open Maandelijks <ArrowUpRight size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowStartMonthly((v) => !v)}
                className={cn(
                  'px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  project.status === 'Klaar' || currentPhase === 'Lancering'
                    ? 'bg-accent text-ink hover:brightness-95'
                    : 'bg-ink text-white hover:bg-ink/85'
                )}
              >
                <Plus size={14} />
                {linkedMonthly.length > 0 ? 'Extra pakket koppelen' : 'Start maandelijks traject'}
              </button>
            </div>
          </div>

          {showStartMonthly && (
            <form
              onSubmit={handleStartMonthlyFromProject}
              className="p-4 rounded-card bg-white text-ink border border-line space-y-3"
            >
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Preset / Pakket kiezen</label>
                <select
                  defaultValue="hosting"
                  onChange={(e) => {
                    const p = MONTHLY_PRESETS.find((x) => x.id === e.target.value);
                    if (!p) return;
                    setNewMpTitle(p.shortTitle);
                    setNewMpAmount(String(p.price));
                    setNewMpCycle(p.billingCycle);
                    setNewMpMinMonths(String(p.minMonths));
                    setNewMpTasks(p.tasks);
                  }}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value="">-- Kies Studio Graaf pakket --</option>
                  {MONTHLY_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label className="text-xs font-semibold text-ink-subtle">Pakket / Dienst</label>
                  <input
                    required
                    value={newMpTitle}
                    onChange={(e) => setNewMpTitle(e.target.value)}
                    className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-ink-subtle">€ / mnd</label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={newMpAmount}
                    onChange={(e) => setNewMpAmount(e.target.value)}
                    className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-ink-subtle">Verantwoordelijke</label>
                  <select
                    value={newMpOwner}
                    onChange={(e) => setNewMpOwner(e.target.value)}
                    className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  >
                    <option value="Gérard">Gérard</option>
                    <option value="Warre">Warre</option>
                    <option value="Gérard & Warre">Gérard & Warre</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowStartMonthly(false)}>
                  Annuleren
                </Button>
                <Button type="submit" size="sm" disabled={savingMonthly}>
                  {savingMonthly ? 'Koppelen...' : 'Koppel aan Maandelijks'}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Enkele geïntegreerde Tijdlijn: Fases, Taken per Fase, Aanpassingen & Billit */}
      <ProjectPhaseHub
        project={project}
        tasks={tasks}
        viewMode={viewMode}
        currentPhase={currentPhase}
        currentUserName={currentUserName}
        onPhaseChange={handlePhaseClick}
        onTaskStatusChange={handleStatusChange}
        onSelectTask={(task) => setSelectedTask(task)}
        onActivityLog={logProjectActivity}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <ProjectOneDriveDeliverables
            projectId={project.id}
            clientName={project.client}
            projectName={project.name}
            viewMode={viewMode}
            onFilesUploaded={(names) => {
              const label =
                names.length === 1
                  ? `${currentUserName} uploadde "${names[0]}" naar OneDrive`
                  : `${currentUserName} uploadde ${names.length} bestanden naar OneDrive`;
              logProjectActivity(label, 'start');
            }}
          />
        </div>

        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white p-6 rounded-card border border-line">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                <FileEdit className="text-ink" size={20} />
                Projectnotities
              </h2>
            </div>
            
            <div className="space-y-4">
              <textarea 
                className="w-full rounded-control p-4 text-ink text-sm resize-none border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15" 
                placeholder="Nieuwe notitie toevoegen..." 
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input 
                    type="checkbox" 
                    id="client_facing" 
                    checked={viewMode === 'client' ? true : isNoteClientFacing}
                    onChange={(e) => viewMode !== 'client' && setIsNoteClientFacing(e.target.checked)}
                    disabled={viewMode === 'client'}
                    className="rounded-control border-line-strong text-ink focus:ring-ink/15 disabled:opacity-50" 
                  />
                  <label htmlFor="client_facing" className="text-xs font-semibold text-ink-muted cursor-pointer">Zichtbaar voor klant</label>
                </div>
                <Button 
                  size="sm" 
                  onClick={handleSaveNotes}
                  disabled={isSavingNotes || !notes.trim()}
                  className="relative"
                >
                  {isSavingNotes ? "Opslaan..." : "Notitie Opslaan"}
                </Button>
              </div>

              {noteHistory.length > 0 && (
                <div className="pt-6 border-t border-line">
                  <h4 className="text-xs font-semibold text-ink-muted mb-4">Historiek</h4>
                  <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin">
                    {noteHistory
                      .filter((entry) => (viewMode === 'client' ? entry.isClientFacing : true))
                      .map((entry) => (
                      <div key={entry.id} className="bg-canvas rounded-card p-4 border border-line">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-ink">{entry.author}</span>
                            <span className="text-xs text-ink-subtle">— {entry.timestamp.toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {entry.isClientFacing ? (
                              <Badge variant="healthy" className="text-xs py-0 px-1.5 h-4">Klant</Badge>
                            ) : (
                              <Badge variant="on-hold" className="text-xs py-0 px-1.5 h-4">Intern</Badge>
                            )}
                            {viewMode === 'agency' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteNote(entry.id)}
                                className="p-1 text-ink-subtle hover:text-danger transition-colors cursor-pointer"
                                title="Notitie verwijderen"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-ink-muted leading-relaxed">{entry.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      <AnimatePresence>
        {showSaveSuccess && (
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-6 right-8 z-[100]"
          >
            <div className="bg-ink text-white shadow-overlay rounded-card p-4 flex items-center gap-3">
              <CheckCircle size={20} />
              <p className="text-sm font-semibold">Notities succesvol opgeslagen</p>
            </div>
          </motion.div>
        )}
        {showNotification && (
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-6 right-8 z-[100]"
          >
            <div className="bg-white shadow-overlay rounded-card border border-line p-4 flex items-center gap-4 max-w-sm">
              <div className="w-10 h-10 rounded-full bg-selected flex items-center justify-center shrink-0">
                <Info className="text-ink" size={20} />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">Fase bijgewerkt</p>
                <p className="text-xs text-ink-muted">De klant is automatisch op de hoogte gebracht.</p>
              </div>
              <button 
                onClick={() => setShowNotification(false)}
                className="ml-auto text-ink-muted hover:text-ink"
              >
                <X size={18} />
              </button>
            </div>
          </motion.div>
        )}
        {selectedTask && (
          <TaskDetailOverlay 
            task={selectedTask}
            onClose={() => setSelectedTask(null)}
            onStatusChange={handleStatusChange}
            onNavigateToProject={onNavigateToProject}
            onNavigateToClient={onNavigateToClient}
            viewMode={viewMode}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
