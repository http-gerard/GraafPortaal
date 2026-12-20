import * as React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, MessageSquare, Plus } from 'lucide-react';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { byDueDate, cn, daysUntil, formatDate } from '../lib/utils';
import { Meeting, Priority, Task, Ticket, TicketType } from '../types';
import { AnimatePresence } from 'motion/react';
import { TicketModal } from './TicketModal';
import { MeetingDrawer } from './MeetingDrawer';
import { TaskDetailOverlay } from './TaskDetailOverlay';
import { EmptyState, KitButton, Panel, PanelRow, ProgressBar, SkeletonRows, Tag, Tone } from './kit';

interface DashboardProps {
  onViewProject: (id: string) => void;
  onNavigate: (tab: string) => void;
  onAddTask: () => void;
}

const priorityTone: Record<Priority, Tone> = { Hoog: 'danger', Gemiddeld: 'warning', Laag: 'neutral' };
const ticketTone: Record<TicketType, Tone> = { Probleem: 'danger', Wijziging: 'info', Vraag: 'neutral' };

const notificationIcons: Record<string, { icon: React.ElementType; className: string }> = {
  success: { icon: CheckCircle2, className: 'text-success' },
  alert: { icon: AlertTriangle, className: 'text-warning' },
  warning: { icon: AlertTriangle, className: 'text-warning' },
  error: { icon: AlertCircle, className: 'text-danger' },
  mention: { icon: MessageSquare, className: 'text-ink-subtle' },
  info: { icon: Info, className: 'text-info' },
};

const DueDate = ({ value }: { value?: string | null }) => {
  const days = daysUntil(value);
  const late = days !== null && days < 0;
  return (
    <span className={cn('whitespace-nowrap text-sm tabular-nums', late ? 'font-medium text-danger' : 'text-ink-muted')}>
      {formatDate(value)}
      {late && <span className="sr-only"> (te laat)</span>}
    </span>
  );
};

export const Dashboard = ({ onViewProject, onNavigate, onAddTask }: DashboardProps) => {
  const { projects, clients, tasks, tickets: dbTickets, meetings, isLoading, refreshData } = useDatabase();

  const [tickets, setTickets] = React.useState<Ticket[]>(dbTickets);
  const [notifications, setNotifications] = React.useState<any[]>([]);
  const [selectedTicket, setSelectedTicket] = React.useState<Ticket | null>(null);
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = React.useState(false);
  const [selectedMeeting, setSelectedMeeting] = React.useState<Meeting | null>(null);
  const [isMeetingDrawerOpen, setIsMeetingDrawerOpen] = React.useState(false);

  React.useEffect(() => setTickets(dbTickets), [dbTickets]);
  React.useEffect(() => {
    fetch('/api/notifications')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.notifications) setNotifications(data.notifications);
      })
      .catch(console.error);
  }, []);

  const handleUpdateTicket = (updatedTicket: any) => {
    setTickets(prev => prev.map(t => (t.id === updatedTicket.id ? { ...t, ...updatedTicket } : t)));
  };

  const handleTaskStatusChange = async (taskId: string, newStatus: any) => {
    try {
      await supabase.from('tasks').update({ status: newStatus }).eq('id', taskId);
      await refreshData();
      if (selectedTask?.id === taskId) {
        setSelectedTask(prev => (prev ? { ...prev, status: newStatus } : null));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const openTasks = tasks.filter(t => t.status !== 'Klaar');
  const notStartedTasks = tasks.filter(t => t.status === 'Te Doen').sort(byDueDate);
  const newTickets = tickets.filter(t => t.status === 'Nieuw');
  const plannedMeetings = meetings.filter(m => m.status === 'Gepland' && (daysUntil(m.date) ?? 0) >= 0);
  const isThisWeek = (date?: string) => {
    const days = daysUntil(date);
    return days !== null && days >= 0 && days <= 7;
  };
  const projectsNearDeadline = projects.filter(p => p.status !== 'Klaar' && isThisWeek(p.deadline));
  const tasksNearDeadline = openTasks.filter(t => isThisWeek(t.dueDate)).sort(byDueDate);
  const nearDeadlineCount = projectsNearDeadline.length + tasksNearDeadline.length;

  // Enkel bij de eerste keer laden, niet bij elke verversing op de achtergrond.
  const isFirstLoad = isLoading && projects.length === 0 && tasks.length === 0;

  const stats = [
    { label: 'Open taken', value: openTasks.length, tab: 'tasks' },
    { label: 'Deadlines binnen 7 dagen', value: nearDeadlineCount, tab: projectsNearDeadline.length ? 'projects' : 'tasks' },
    { label: 'Nieuwe tickets', value: newTickets.length, tab: 'tickets' },
    { label: 'Geplande meetings', value: plannedMeetings.length, tab: 'agenda' },
  ];

  const todayLabel = new Date().toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Overzicht</h1>
          <p className="mt-0.5 text-sm text-ink-muted first-letter:uppercase">{todayLabel}</p>
        </div>
        <KitButton onClick={onAddTask}>
          <Plus size={16} aria-hidden />
          Nieuwe taak
        </KitButton>
      </header>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-4">
        {stats.map(stat => (
          <PanelRow key={stat.label} onClick={() => onNavigate(stat.tab)} className="flex flex-col justify-between gap-1 bg-panel">
            <span className="text-sm text-ink-muted">{stat.label}</span>
            <span className="text-2xl font-semibold tabular-nums text-ink">{isFirstLoad ? '–' : stat.value}</span>
          </PanelRow>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <Panel title="Nog te starten" count={isFirstLoad ? undefined : notStartedTasks.length} action={{ label: 'Alle taken', onClick: () => onNavigate('tasks') }}>
            {isFirstLoad ? (
              <SkeletonRows rows={5} />
            ) : notStartedTasks.length === 0 ? (
              <EmptyState>Alle taken zijn gestart of afgerond.</EmptyState>
            ) : (
              <table className="w-full table-fixed text-left">
                <thead>
                  <tr className="border-b border-line text-xs text-ink-subtle">
                    <th scope="col" className="px-4 py-2 font-medium">Taak</th>
                    <th scope="col" className="hidden w-[30%] px-4 py-2 font-medium sm:table-cell">Project</th>
                    <th scope="col" className="hidden w-28 px-4 py-2 font-medium sm:table-cell">Prioriteit</th>
                    <th scope="col" className="w-32 px-4 py-2 text-right font-medium">Deadline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {notStartedTasks.slice(0, 6).map(task => (
                    <tr key={task.id} onClick={() => setSelectedTask(task)} className="cursor-pointer transition-colors duration-150 hover:bg-hover">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          title={task.name}
                          className="block max-w-full cursor-pointer truncate rounded-sm text-left text-sm font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink"
                        >
                          {task.name}
                        </button>
                        <span className="mt-0.5 block truncate text-xs text-ink-subtle sm:hidden">{task.project}</span>
                      </td>
                      <td className="hidden truncate px-4 py-3 text-sm text-ink-muted sm:table-cell" title={task.project}>{task.project || 'Geen project'}</td>
                      <td className="hidden px-4 py-3 sm:table-cell">
                        {task.priority && <Tag tone={priorityTone[task.priority]}>{task.priority}</Tag>}
                      </td>
                      <td className="px-4 py-3 text-right"><DueDate value={task.dueDate} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title="Deadlines binnen 7 dagen" count={isFirstLoad ? undefined : nearDeadlineCount} action={{ label: 'Alle projecten', onClick: () => onNavigate('projects') }}>
            {isFirstLoad ? (
              <SkeletonRows />
            ) : nearDeadlineCount === 0 ? (
              <EmptyState>Geen projecten of taken met een deadline deze week.</EmptyState>
            ) : (
              <div className="divide-y divide-line">
                {projectsNearDeadline.map(project => (
                  <PanelRow key={project.id} onClick={() => onViewProject(project.id)} className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    <span className="min-w-0 flex-1 basis-48">
                      <span className="block truncate text-sm font-medium text-ink">{project.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-ink-subtle">{project.client}</span>
                    </span>
                    <ProgressBar value={project.progress} label={`Voortgang ${project.name}`} />
                    <span className="w-20 text-right"><DueDate value={project.deadline} /></span>
                  </PanelRow>
                ))}
                {tasksNearDeadline.slice(0, 6).map(task => (
                  <PanelRow key={task.id} onClick={() => setSelectedTask(task)} className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    <span className="min-w-0 flex-1 basis-48">
                      <span className="block truncate text-sm font-medium text-ink">{task.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-ink-subtle">Taak{task.project ? ` · ${task.project}` : ''}</span>
                    </span>
                    <span className="w-20 text-right"><DueDate value={task.dueDate} /></span>
                  </PanelRow>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Nieuwe tickets" count={isFirstLoad ? undefined : newTickets.length} action={{ label: 'Alle tickets', onClick: () => onNavigate('tickets') }}>
            {isFirstLoad ? (
              <SkeletonRows />
            ) : newTickets.length === 0 ? (
              <EmptyState>Geen nieuwe tickets.</EmptyState>
            ) : (
              <div className="divide-y divide-line">
                {newTickets.slice(0, 4).map(ticket => (
                  <PanelRow
                    key={ticket.id}
                    onClick={() => {
                      setSelectedTicket(ticket);
                      setIsTicketModalOpen(true);
                    }}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="text-sm font-medium text-ink">{ticket.title}</span>
                      <Tag tone={ticketTone[ticket.type]}>{ticket.type}</Tag>
                    </span>
                    <span className="mt-1 block text-xs text-ink-subtle">
                      {[ticket.client, formatDate(ticket.createdAt)].filter(Boolean).join(' · ')}
                    </span>
                  </PanelRow>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Geplande meetings" count={isFirstLoad ? undefined : plannedMeetings.length} action={{ label: 'Agenda', onClick: () => onNavigate('agenda') }}>
            {isFirstLoad ? (
              <SkeletonRows />
            ) : plannedMeetings.length === 0 ? (
              <EmptyState>Geen geplande meetings.</EmptyState>
            ) : (
              <div className="divide-y divide-line">
                {plannedMeetings.slice(0, 3).map(meeting => {
                  const client = clients.find(c => c.id === meeting.clientId);
                  return (
                    <PanelRow
                      key={meeting.id}
                      onClick={() => {
                        setSelectedMeeting(meeting);
                        setIsMeetingDrawerOpen(true);
                      }}
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="text-sm font-medium text-ink">{meeting.title}</span>
                        <span className="text-sm tabular-nums text-ink-muted">{meeting.time}</span>
                      </span>
                      <span className="mt-1 block text-xs text-ink-subtle">
                        {[formatDate(meeting.date), client?.name].filter(Boolean).join(' · ')}
                      </span>
                    </PanelRow>
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel title="Recente meldingen">
            {notifications.length === 0 ? (
              <EmptyState>Geen recente meldingen.</EmptyState>
            ) : (
              <div className="divide-y divide-line">
                {notifications.slice(0, 4).map(notification => {
                  const { icon: Icon, className } = notificationIcons[notification.type] || notificationIcons.info;
                  return (
                    <PanelRow
                      key={notification.id}
                      onClick={() => notification.targetTab && onNavigate(notification.targetTab)}
                      className="flex gap-3"
                    >
                      <Icon size={16} aria-hidden className={cn('mt-0.5 shrink-0', className)} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink">{notification.title}</span>
                        <span className="mt-0.5 block text-xs text-ink-muted">{notification.description}</span>
                        <span className="mt-1 block text-xs text-ink-subtle">{notification.time}</span>
                      </span>
                    </PanelRow>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>
      </div>

      <AnimatePresence>
        {isTicketModalOpen && (
          <TicketModal
            isOpen={isTicketModalOpen}
            onClose={() => {
              setIsTicketModalOpen(false);
              setSelectedTicket(null);
            }}
            onSubmit={handleUpdateTicket}
            ticket={selectedTicket}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {selectedTask && (
          <TaskDetailOverlay
            task={selectedTask}
            onClose={() => setSelectedTask(null)}
            onStatusChange={handleTaskStatusChange}
            onNavigateToProject={onViewProject}
            onNavigateToClient={() => {}}
          />
        )}
      </AnimatePresence>
      <MeetingDrawer isOpen={isMeetingDrawerOpen} onClose={() => setIsMeetingDrawerOpen(false)} meeting={selectedMeeting} />
    </div>
  );
};
