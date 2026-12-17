import * as React from 'react';
import { X, AlertTriangle, Info } from 'lucide-react';
import { Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { cn } from '../lib/utils';
import { ANY_CLIENT, saveTaskClient, teamAssigneeId } from '../lib/taskAssignee';
import { motion, AnimatePresence } from 'motion/react';

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TaskModal = ({ isOpen, onClose }: TaskModalProps) => {
    const { projects, clients, teamMembers, clientContacts, refreshData } = useDatabase();
  const [taskType, setTaskType] = React.useState<'Intern' | 'Extern'>('Intern');
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [priority, setPriority] = React.useState<'Laag' | 'Gemiddeld' | 'Hoog'>('Gemiddeld');
  const [phase, setPhase] = React.useState<'Te Doen' | 'In Uitvoering' | 'Klaar'>('Te Doen');
  const [dueDate, setDueDate] = React.useState('');
  const [projectId, setProjectId] = React.useState('');
  const [assigneeId, setAssigneeId] = React.useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const pId = taskType === 'Extern' ? (projectId || (projects.length > 0 ? projects[0].id : null)) : (projectId || null);
      const { data: created, error } = await supabase.from('tasks').insert([{
        name: title,
        description,
        type: taskType,
        priority,
        due_date: dueDate || null,
        status: phase,
        project_id: pId,
        assignee_id: teamAssigneeId(assigneeId, teamMembers)
      }]).select('id').single();
      if (error) throw error;
      if (assigneeId) await saveTaskClient(created.id, assigneeId, teamMembers);
      setTitle('');
      setDescription('');
      setPriority('Gemiddeld');
      setPhase('Te Doen');
      setDueDate('');
      await refreshData();
      onClose();
    } catch(err) {
      console.error(err);
      alert('Fout bij opslaan taak');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex justify-end">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-ink/50"
            onClick={onClose}
          />
          <motion.div 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="relative bg-white w-full max-w-xl shadow-overlay overflow-hidden h-full flex flex-col"
          >
        <div className="p-6 border-b border-line flex items-center justify-between flex-shrink-0">
          <div>
            <h2 className="text-base font-semibold text-ink">Nieuwe Taak Aanmaken</h2>
            <p className="text-xs text-ink-muted mt-1">Agency Werkstroom</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-hover rounded-full text-ink-subtle transition-colors">
            <X size={24} />
          </button>
        </div>

        <form className="flex-1 overflow-y-auto min-h-0" onSubmit={handleSubmit}>
          <div className="p-6 space-y-6">
            <div className="space-y-4">
              <label className="text-xs font-semibold text-ink-muted">Taak Intent</label>
              <div className="grid grid-cols-2 gap-3 p-1 bg-canvas rounded-control">
                <button
                  type="button"
                  onClick={() => { setTaskType('Intern'); setAssigneeId(''); }}
                  className={cn(
                    "py-2.5 rounded-control text-xs font-medium transition-colors",
                    taskType === 'Intern' ? "bg-selected text-ink" : "text-ink-subtle hover:text-ink"
                  )}
                >
                  Intern
                </button>
                <button
                  type="button"
                  onClick={() => { setTaskType('Extern'); setAssigneeId(ANY_CLIENT); }}
                  className={cn(
                    "py-2.5 rounded-control text-xs font-medium transition-colors",
                    taskType === 'Extern' ? "bg-selected text-ink" : "text-ink-subtle hover:text-ink"
                  )}
                >
                  Extern
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted">Taaktitel</label>
              <input 
                required
                type="text" 
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="bijv. Brand Guidelines Afronden"
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted">Beschrijving</label>
              <textarea 
                rows={2}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Beschrijf kort de vereisten..."
                className="w-full rounded-control p-4 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>

            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-ink-muted">Prioriteit</label>
                <select
                  value={priority}
                  onChange={e => setPriority(e.target.value as 'Laag' | 'Gemiddeld' | 'Hoog')}
                  className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value="Laag">Laag</option>
                  <option value="Gemiddeld">Gemiddeld</option>
                  <option value="Hoog">Hoog</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-ink-muted">Fase</label>
                <select
                  value={phase}
                  onChange={e => setPhase(e.target.value as 'Te Doen' | 'In Uitvoering' | 'Klaar')}
                  className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value="Te Doen">Nog starten</option>
                  <option value="In Uitvoering">Bezig</option>
                  <option value="Klaar">Afgerond</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6">
              
              <div className="space-y-2">
                <label className="text-xs font-semibold text-ink-muted">Deadline</label>
                <input 
                  type="date"
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                  className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-ink-muted">Uitvoerende</label>
                {(() => {
                  const selectedProject = projects.find(p => p.id === projectId);
                  const clientObj = selectedProject ? clients.find(c => c.name === selectedProject.client || c.id === selectedProject.client) : null;
                  const projectContacts = clientObj ? clientContacts.filter(c => c.client_id === clientObj.id) : [];
                  
                  return (
                    <select value={assigneeId} onChange={e => setAssigneeId(e.target.value)} className="w-full border border-line-strong bg-panel rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm focus:ring-2 focus:ring-ink/15 transition-colors">
                      <option value="">Niet toegewezen (Open)</option>
                      {taskType === 'Intern' ? (
                        teamMembers.map(member => (
                          <option key={member.id} value={member.id}>{member.name}</option>
                        ))
                      ) : (
                        <>
                          <optgroup label="Team Studio Graaf">
                            {teamMembers.map(member => (
                              <option key={member.id} value={member.id}>{member.name}</option>
                            ))}
                          </optgroup>
                          <optgroup label={clientObj ? "Klant: " + clientObj.name : "Klant"}>
                            <option value={ANY_CLIENT}>Klant (algemeen)</option>
                            {projectContacts.map(contact => (
                              <option key={contact.id} value={contact.id}>{contact.name}</option>
                            ))}
                          </optgroup>
                        </>
                      )}
                    </select>
                  );
                })()}
                {taskType === 'Extern' && assigneeId && !teamAssigneeId(assigneeId, teamMembers) && (
                  <p className="text-xs text-ink-muted">
                    {dueDate ? 'Staat de taak na de deadline nog open, dan krijgt de klant automatisch een herinnering per mail.' : 'Kies een deadline om de klant automatisch een herinnering te sturen.'}
                  </p>
                )}
              </div>
            </div>

            {taskType === 'Extern' && (
              <div className="space-y-2 animate-in fade-in slide-in-from-left-4 duration-300">
                <label className="text-xs font-semibold text-ink-muted">Gekoppeld aan</label>
                <select value={projectId} onChange={e => setProjectId(e.target.value)} className="w-full border border-line-strong bg-panel rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm focus:ring-2 focus:ring-ink/15 transition-colors">
                  <optgroup label="Projecten">
                    {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </optgroup>
                </select>
              </div>
            )}
          </div>

          <div className="p-6 pt-4 flex items-center justify-end border-t border-line bg-white sticky bottom-0">
            <div className="flex gap-3">
              <Button type="button" variant="secondary" onClick={onClose}>Annuleren</Button>
              <Button type="submit">Taak Aanmaken</Button>
            </div>
          </div>
        </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
