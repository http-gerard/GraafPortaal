import * as React from 'react';
import { Plus, CheckCircle, Clock, Circle, MoreHorizontal, Filter, SortAsc, X, Info, ChevronRight, Users, User, UserCircle, PlusCircle, Trash2, Edit2, NotebookPen } from 'lucide-react';
import { Card, Badge, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { byDueDate, cn, formatDate } from '../lib/utils';
import { Task, TaskStatus, TeamMember } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { TaskDetailOverlay } from './TaskDetailOverlay';
import { fetchPortalState } from '../lib/portalApi';

export const Tasks = ({ 
  onNavigateToProject, 
  onNavigateToClient,
  onAddTask,
  onFromMeeting
}: { 
  onNavigateToProject: (id: string) => void, 
  onNavigateToClient: (id: string) => void,
  onAddTask?: () => void,
  onFromMeeting?: () => void
}) => {
  const { tasks: dbTasks, projects, clients, teamMembers, refreshData } = useDatabase();
  const [taskType, setTaskType] = React.useState<'Alle' | 'Extern' | 'Intern'>('Alle');
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);
  const [tasks, setTasks] = React.useState<Task[]>(dbTasks);
  React.useEffect(() => setTasks(dbTasks), [dbTasks]);
  const [selectedAssigneeId, setSelectedAssigneeId] = React.useState<string | 'all'>('all');
  const [taskPhases, setTaskPhases] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    fetchPortalState()
      .then((s) => setTaskPhases(s.taskPhases || {}))
      .catch(() => {});
  }, [dbTasks]);

  const handlePhaseChange = async (e: React.ChangeEvent<HTMLSelectElement>, taskId: string) => {
    e.stopPropagation();
    const nextPhase = e.target.value;
    setTaskPhases((prev) => ({ ...prev, [taskId]: nextPhase }));
    await fetch('/api/portal/task-phase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, phase: nextPhase }),
    }).catch(() => {});
  };

  const filteredByType = tasks.filter((t) => taskType === 'Alle' || (t.type || 'Extern') === taskType);
  const filteredByAssignee = filteredByType.filter(t => 
    selectedAssigneeId === 'all' || t.assignee?.id === selectedAssigneeId
  );

  const toStartTasks = filteredByAssignee.filter(t => t.status === 'Te Doen').sort(byDueDate);
  const inProgressTasks = filteredByAssignee.filter(t => t.status === 'In Uitvoering').sort(byDueDate);
  const completedTasks = filteredByAssignee.filter(t => t.status === 'Klaar');

  const handleStatusChange = async (taskId: string, newStatus: TaskStatus) => {
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
    if (selectedTask?.id === taskId) {
      setSelectedTask(prev => prev ? { ...prev, status: newStatus } : null);
    }
    try {
      const { error } = await supabase.from('tasks').update({ status: newStatus }).eq('id', taskId);
      await refreshData();
      if (error) {
        console.error("Supabase update error:", error);
        alert('Fout bij updaten status: ' + error.message);
      }
    } catch (err) {
      console.error('Kon status niet updaten', err);
    }
  };

  const statusOptions: TaskStatus[] = ['Te Doen', 'In Uitvoering', 'Klaar'];

  const getLinkedEntity = (task: Task) => {
    const project = projects.find(p => p.id === task.project || p.name === task.project);
    if (project) return { type: 'Project', name: project.name, id: project.id, client: project.client };
    
    // If not a project, check if it's a client directly (using task.project as name or ID)
    const client = clients.find(c => c.id === task.project || c.name === task.project);
    if (client) return { type: 'Client', name: client.name, id: client.id };

    return { type: 'Intern', name: task.project };
  };

  const handleDeleteTask = async (e: React.MouseEvent, taskId: string) => {
    e.stopPropagation();
    if (window.confirm('Weet je zeker dat je deze taak wilt verwijderen?')) {
      try {
        await supabase.from('tasks').delete().eq('id', taskId);
        await refreshData();
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleEditTask = (e: React.MouseEvent, task: Task) => {
    e.stopPropagation();
    setSelectedTask(task);
  };

  const TaskTable = ({ taskList }: { taskList: Task[] }) => (
    <Card className="p-0 overflow-hidden w-full">
      <div className="overflow-x-auto w-full">
        <table className="w-full text-left border-collapse whitespace-nowrap min-w-[800px]">
          <thead>
            <tr className="bg-canvas border-b border-line">
              <th className="w-1 px-0"></th>
              <th className="px-4 py-3 text-xs text-ink-muted font-semibold w-1/4">Taaknaam</th>
              <th className="px-4 py-3 text-xs text-ink-muted font-semibold w-[130px]">Fase</th>
              <th className="px-4 py-3 text-xs text-ink-muted font-semibold w-[100px]">Prioriteit</th>
              <th className="px-4 py-3 text-xs text-ink-muted font-semibold w-1/6">Gekoppeld aan</th>
              <th className="px-4 py-3 text-xs text-ink-muted font-semibold w-[110px]">Uitvoerende</th>
              <th className="px-4 py-3 text-xs text-ink-muted font-semibold w-[100px]">Deadline</th>
              <th className="px-4 py-3 w-[90px]"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {taskList.map((task) => {
              const entity = getLinkedEntity(task);
              const statusColor = 
                task.status === 'Te Doen' ? 'bg-line-strong' : 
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
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStatusChange(task.id, task.status === 'Klaar' ? 'Te Doen' : 'Klaar');
                        }}
                        aria-label={task.status === 'Klaar' ? `${task.name} terug openzetten` : `${task.name} afronden`}
                        title={task.status === 'Klaar' ? 'Terug openzetten' : 'Afronden'}
                        className="-m-2 shrink-0 cursor-pointer rounded-control p-2 text-ink-subtle transition-colors hover:bg-selected hover:text-ink"
                      >
                        {task.status === 'Klaar' ? <CheckCircle size={18} className="text-ink" aria-hidden /> : <Circle size={18} aria-hidden />}
                      </button>
                      <div className="min-w-0">
                        <span className={cn("font-semibold text-sm truncate block", task.status === 'Klaar' ? "text-ink-subtle line-through" : "text-ink")}>{task.name}</span>
                        {task.description && <span className="text-xs text-ink-subtle truncate block max-w-[240px]">{task.description}</span>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={task.status}
                      onChange={(e) => handleStatusChange(task.id, e.target.value as TaskStatus)}
                      className={cn(
                        "border rounded-control px-2.5 py-1 text-xs font-semibold cursor-pointer",
                        task.status === 'Te Doen' ? "bg-hover border-line-strong text-ink-muted" :
                        task.status === 'In Uitvoering' ? "bg-warning-soft border-warning/25 text-warning" :
                        "bg-success-soft border-success/25 text-success"
                      )}
                    >
                      <option value="Te Doen">Nog starten</option>
                      <option value="In Uitvoering">Bezig</option>
                      <option value="Klaar">Afgerond</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      "px-2 py-0.5 rounded-md text-xs font-semibold",
                      task.priority === 'Hoog' ? "bg-danger-soft text-danger" :
                      task.priority === 'Laag' ? "bg-hover text-ink-muted" :
                      "bg-warning-soft text-warning"
                    )}>
                      {task.priority || 'Gemiddeld'}
                    </span>
                  </td>
                  <td className="px-4 py-3 overflow-hidden">
                    <div className="flex items-center gap-2 truncate">
                      <Badge variant="default" className="text-xs shrink-0 truncate max-w-[120px]">{entity.name}</Badge>
                      {entity.client && (
                        <span className="text-xs font-semibold text-ink-subtle truncate">
                          {entity.client}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 overflow-hidden">
                    <div className="flex items-center gap-2 truncate">
                      <span className="text-xs text-ink-muted font-semibold truncate">
                        {task.assignee?.name.split(' ')[0] || 'Niemand'}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-ink-muted text-sm font-medium">{formatDate(task.dueDate)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={(e) => handleEditTask(e, task)}
                        className="p-1.5 text-ink-subtle hover:text-ink hover:bg-selected rounded-control transition-colors"
                        title="Taak bewerken"
                      >
                        <Edit2 size={16} />
                      </button>
                      <button 
                        onClick={(e) => handleDeleteTask(e, task.id)}
                        className="p-1.5 text-ink-subtle hover:text-danger hover:bg-danger-soft rounded-control transition-colors"
                        title="Taak verwijderen"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );

  return (
    <div className="space-y-6">
      <header className="flex justify-between items-start">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-ink leading-none mb-2">Taken</h1>
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-success"></span>
            <p className="text-ink-muted text-sm">
              {(toStartTasks.length + inProgressTasks.length)} openstaande {taskType === 'Alle' ? 'taken' : taskType === 'Extern' ? 'externe taken' : 'interne taken'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {onFromMeeting && (
            <Button variant="secondary" onClick={onFromMeeting} className="gap-2">
              <NotebookPen size={16} />
              Uit meeting
            </Button>
          )}
          {onAddTask && (
            <Button onClick={onAddTask} className="gap-3">
              <Plus size={16} />
              Nieuwe taak
            </Button>
          )}
        </div>
      </header>

      <section>
        <div className="flex flex-wrap items-center gap-4">
          {/* Assignee Filter */}
            <div className="flex items-center gap-1 bg-white p-1.5 rounded-card border border-line overflow-x-auto max-w-full no-scrollbar">
              <button
                onClick={() => setSelectedAssigneeId('all')}
                className={cn(
                  "px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-xs font-medium transition-colors whitespace-nowrap",
                  selectedAssigneeId === 'all' 
                    ? "bg-selected text-ink" 
                    : "text-ink-subtle hover:text-ink hover:bg-hover"
                )}
              >
                Iedereen
              </button>
              <div className="w-px h-4 bg-line mx-1" />
              {teamMembers.map((member) => (
                <button
                  key={member.id}
                  onClick={() => setSelectedAssigneeId(member.id)}
                  className={cn(
                    "flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control transition-colors whitespace-nowrap group",
                    selectedAssigneeId === member.id 
                      ? "bg-selected text-ink ring-1 ring-ink/15" 
                      : "text-ink-subtle hover:text-ink"
                  )}
                  title={member.name}
                >

                  <span className="text-xs font-semibold">
                    {member.id === '1' ? 'Ik' : member.name.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>

            {/* Type Filter */}
            <div className="flex items-center gap-1 bg-panel p-1 rounded-card border border-line">
              <button
                onClick={() => setTaskType('Alle')}
                className={cn(
                  "px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-xs font-medium transition-colors",
                  taskType === 'Alle' ? "bg-selected text-ink" : "text-ink-muted hover:text-ink"
                )}
              >
                Alle
              </button>
              <button
                onClick={() => setTaskType('Extern')}
                className={cn(
                  "px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-xs font-medium transition-colors",
                  taskType === 'Extern' ? "bg-selected text-ink" : "text-ink-muted hover:text-ink"
                )}
              >
                Extern
              </button>
              <button
                onClick={() => setTaskType('Intern')}
                className={cn(
                  "px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-xs font-medium transition-colors",
                  taskType === 'Intern' ? "bg-selected text-ink" : "text-ink-muted hover:text-ink"
                )}
              >
                Intern
              </button>
            </div>
          </div>
      </section>

      <div className="space-y-6">
        {toStartTasks.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-6 pb-2 border-b border-line">
              <h3 className="text-sm font-semibold text-ink">Nog starten</h3>
            </div>
            <TaskTable taskList={toStartTasks} />
          </div>
        )}

        {inProgressTasks.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-6 pb-2 border-b border-line">
              <h3 className="text-sm font-semibold text-ink">Bezig</h3>
            </div>
            <TaskTable taskList={inProgressTasks} />
          </div>
        )}

        {completedTasks.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-6 pb-2 border-b border-line">
              <h3 className="text-sm font-semibold text-ink">Afgerond</h3>
            </div>
            <div className="opacity-70">
              <TaskTable taskList={completedTasks} />
            </div>
          </div>
        )}

        {toStartTasks.length === 0 && inProgressTasks.length === 0 && completedTasks.length === 0 && (
          <div className="bg-white rounded-card p-6 text-center border border-line">
            <p className="text-ink-subtle text-sm">Geen taken gevonden in deze selectie.</p>
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedTask && (
          <TaskDetailOverlay 
            task={selectedTask}
            onClose={() => setSelectedTask(null)}
            onStatusChange={handleStatusChange}
            onNavigateToProject={onNavigateToProject}
            onNavigateToClient={onNavigateToClient}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

