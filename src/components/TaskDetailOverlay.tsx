import * as React from 'react';
import { X, Info, Users, Clock, Circle, FileEdit, CheckCircle2, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { supabase } from '../lib/supabase';
import { Badge, Button } from './UI';
import { Task, TaskStatus } from '../types';
import { useDatabase } from '../contexts/DatabaseContext';
import { cn, formatDate } from '../lib/utils';
import { ANY_CLIENT, clientAssignee, saveTaskClient, teamAssigneeId } from '../lib/taskAssignee';

interface TaskDetailOverlayProps {
  task: Task;
  onClose: () => void;
  onStatusChange: (taskId: string, status: TaskStatus) => void;
  onNavigateToProject?: (id: string) => void;
  onNavigateToClient?: (id: string) => void;
  viewMode?: 'agency' | 'client';
}

export const TaskDetailOverlay = ({ 
  task, 
  onClose, 
  onStatusChange, 
  onNavigateToProject, 
  onNavigateToClient,
  viewMode = 'agency'
}: TaskDetailOverlayProps) => {
  const { projects, clients, teamMembers, clientContacts, refreshData } = useDatabase();

    const handleDelete = async () => {
    if (window.confirm('Weet je zeker dat je deze taak wilt verwijderen? Deze actie is onomkeerbaar.')) {
      try {
        const { error } = await supabase.from('tasks').delete().eq('id', task.id);
        if (error) throw error;
        await refreshData();
        onClose();
      } catch (err) {
        console.error('Kon taak niet verwijderen:', err);
        alert('Er is een fout opgetreden bij het verwijderen van de taak.');
      }
    }
  };
  const [isEditing, setIsEditing] = React.useState(false);
  const [editedTask, setEditedTask] = React.useState(task);
  const statusOptions: TaskStatus[] = ['Te Doen', 'In Uitvoering', 'Klaar'];

  // Permission check: clients can only edit tasks assigned to them
  // For this prototype, we assume agency members are defined in teamMembers
  // If viewMode is client, and assignee is an agency member, disable editing
  const isReadOnly = viewMode === 'client' && task.assignee && ['Agency Beheerder', 'Creative Director', 'Software Ontwikkelaar', 'Projectmanager'].includes(task.assignee.role);

  const getLinkedEntity = (task: Task) => {
    const project = projects.find(p => p.id === task.project || p.name === task.project);
    if (project) return { type: 'Project', name: project.name, id: project.id, client: project.client };
    
    const client = clients.find(c => c.id === task.project || c.name === task.project);
    if (client) return { type: 'Client', name: client.name, id: client.id };

    return { type: 'Intern', name: task.project };
  };

  const entity = getLinkedEntity(task);
  const projectObj = projects.find(p => p.id === task.project || p.name === task.project);
  const clientObj = projectObj ? clients.find(c => c.name === projectObj.client) : clients.find(c => c.id === task.project || c.name === task.project);

  return (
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
        className="relative w-full max-w-2xl h-full bg-white shadow-overlay flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 flex-1 overflow-y-auto">
          <header className="flex justify-between items-start mb-10">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Badge variant="healthy" className="text-xs font-semibold">{task.type === 'Extern' ? 'Extern' : 'Intern'}</Badge>
              </div>
              {isEditing ? (
                <div className="space-y-4 w-full">
                  <input 
                    type="text" 
                    value={editedTask.name}
                    onChange={(e) => setEditedTask({...editedTask, name: e.target.value})}
                    className="text-2xl text-ink leading-none rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 w-full border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                  {/* Uitvoerder en deadline bepaalt het team */}
                  {viewMode === 'agency' && <div className="flex flex-wrap items-center gap-3">
                    {(() => {
                      const projectContacts = clientObj ? clientContacts.filter(c => c.client_id === clientObj.id) : [];
                      
                      return (
                        <select 
                          value={editedTask.assignee?.id || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const member = teamMembers.find(m => m.id === val);
                            if (member) {
                              setEditedTask({...editedTask, assignee: member});
                            } else {
                              const contact = clientContacts.find(c => c.id === val);
                              if (contact || val === ANY_CLIENT) {
                                setEditedTask({...editedTask, assignee: clientAssignee(val, contact?.name)});
                              } else {
                                setEditedTask({...editedTask, assignee: undefined});
                              }
                            }
                          }}
                          className="px-3 py-1.5 text-ink rounded-control text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        >
                          <option value="">Kies uitvoerende...</option>
                          {task.type === 'Intern' ? (
                            teamMembers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)
                          ) : (
                            <>
                              <optgroup label="Team Studio Graaf">
                                {teamMembers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                              </optgroup>
                              {clientObj && (
                                <optgroup label={"Klant: " + clientObj.name}>
                                  <option value={ANY_CLIENT}>Klant (algemeen)</option>
                                  {projectContacts.map(contact => (
                                    <option key={contact.id} value={contact.id}>{contact.name}</option>
                                  ))}
                                </optgroup>
                              )}
                            </>
                          )}
                        </select>
                      );
                    })()}
                    <input 
                      type="date"
                      aria-label="Deadline"
                      value={(editedTask.dueDate || '').slice(0, 10)}
                      onChange={(e) => setEditedTask({...editedTask, dueDate: e.target.value})}
                      className="px-3 py-1.5 text-ink rounded-control text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                    />
                  </div>}
                </div>
              ) : (
                <>
                  <h2 className="text-base font-semibold text-ink leading-none">
                    {task.name}
                  </h2>
                  
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-canvas text-ink rounded-control text-xs font-semibold border border-line">

                      <span>Toegewezen: <span className="text-ink">{task.assignee?.name || 'Onbekend'}</span></span>
                    </div>
                    <div className="h-4 w-px bg-selected mx-2" />
                    {entity.type === 'Project' && onNavigateToProject && (
                      <button 
                        onClick={() => { onClose(); onNavigateToProject(entity.id); }}
                        className="flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-hover text-ink rounded-control text-sm font-medium hover:bg-selected transition-colors"
                      >
                        <Info size={14} />
                        Project: {entity.name}
                      </button>
                    )}
                    {clientObj && onNavigateToClient && (
                      <button 
                        onClick={() => { onClose(); onNavigateToClient(clientObj.id); }}
                        className="flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-hover text-ink-muted rounded-control text-sm font-medium hover:bg-line-strong transition-colors"
                      >
                        <Users size={14} />
                        Klant: {clientObj.name}
                      </button>
                    )}
                    {!clientObj && entity.type === 'Client' && onNavigateToClient && (
                      <button 
                        onClick={() => { onClose(); onNavigateToClient(entity.id); }}
                        className="flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-hover text-ink-muted rounded-control text-sm font-medium hover:bg-line-strong transition-colors"
                      >
                        <Users size={14} />
                        Klant: {entity.name}
                      </button>
                    )}
                    <div className="h-4 w-px bg-selected mx-2" />
                    <div className="text-xs font-semibold text-ink-subtle">Deadline: {formatDate(task.dueDate)}</div>
                  </div>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              {!isReadOnly && (
                <button 
                  onClick={() => setIsEditing(!isEditing)}
                  className={cn(
                    "p-2 rounded-full transition-colors",
                    isEditing ? "bg-selected text-ink" : "hover:bg-hover text-ink-subtle"
                  )}
                >
                  <FileEdit size={24} />
                </button>
              )}
              {!isReadOnly && (
                <button 
                  onClick={handleDelete}
                  className="p-2 hover:bg-danger-soft hover:text-danger rounded-full text-ink-subtle transition-colors mr-1"
                  title="Taak verwijderen"
                >
                  <Trash2 size={24} />
                </button>
              )}
              <button 
                onClick={onClose}
                className="p-2 hover:bg-hover rounded-full text-ink-subtle transition-colors"
                title="Sluiten"
              >
                <X size={24} />
              </button>
            </div>
          </header>

          <div className="space-y-6">
            <section className="space-y-3">
              <h4 className="text-xs font-semibold text-ink">Beschrijving</h4>
              {isEditing ? (
                <textarea 
                  value={editedTask.description || ''}
                  onChange={(e) => setEditedTask({...editedTask, description: e.target.value})}
                  rows={4}
                  className="w-full rounded-control p-4 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  placeholder="Beschrijf de taak..."
                />
              ) : (
                <p className="text-ink-muted text-base leading-relaxed">
                  {task.description || "Geen beschrijving beschikbaar voor deze taak."}
                </p>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-ink">Fase</h4>
                {isReadOnly && (
                  <span className="text-xs font-semibold text-warning flex items-center gap-1">
                    <Info size={10} />
                    Alleen-lezen: Taak toegewezen aan agency
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3">
                {statusOptions.map((status) => {
                  const phaseLabel =
                    status === 'Te Doen' ? 'Nog starten' : status === 'In Uitvoering' ? 'Bezig' : 'Afgerond';
                  return (
                    <button
                      key={status}
                      onClick={() => !isReadOnly && onStatusChange(task.id, status)}
                      disabled={isReadOnly}
                      className={cn(
                        "px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control border text-sm font-medium transition-colors text-center",
                        task.status === status
                          ? "bg-ink border-ink text-white"
                          : "bg-white border-line text-ink-muted hover:border-line-strong hover:text-ink",
                        isReadOnly && task.status !== status && "opacity-50 grayscale cursor-not-allowed"
                      )}
                    >
                      {phaseLabel}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
        
        <div className="mt-auto bg-canvas p-6 flex justify-end gap-3 border-t border-line sticky bottom-0">
          {isEditing ? (
            <>
              <Button variant="secondary" size="md" onClick={() => setIsEditing(false)}>Annuleren</Button>
              <Button 
                size="md" 
                onClick={async () => {
                  try {
                    const { error } = await supabase.from('tasks').update({
                      name: editedTask.name,
                      description: editedTask.description,
                      ...(viewMode === 'agency' && {
                        due_date: editedTask.dueDate || null,
                        assignee_id: teamAssigneeId(editedTask.assignee?.id, teamMembers),
                      }),
                    }).eq('id', task.id);
                    if (error) throw error;
                    if (viewMode === 'agency') await saveTaskClient(task.id, editedTask.assignee?.id, teamMembers);
                    await refreshData();
                    setIsEditing(false);
                    onClose();
                  } catch (err) {
                    console.error('Kon taak niet opslaan:', err);
                    alert('Er is een fout opgetreden bij het opslaan.');
                  }
                }}
              >
                Wijzigingen Opslaan
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="md" onClick={onClose}>Sluiten</Button>
          )}
        </div>
      </motion.div>
    </div>
  );
};
