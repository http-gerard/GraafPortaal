import * as React from 'react';
import { formatDate } from '../lib/utils';
import {
  Layers,
  Receipt,
  MessageSquarePlus,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  Plus,
  Trash2,
  Calendar,
  Send,
  Link2,
  Check,
  ShieldCheck,
  Globe,
  ExternalLink,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { Card, Badge, Button } from './UI';
import {
  BillitOrder,
  ProjectChangeRequest,
  ProjectPhaseItem,
  fetchBillitOrders,
  fetchPortalState,
  formatEuro,
} from '../lib/portalApi';
import { Project, Task, TaskStatus } from '../types';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { ANY_CLIENT, saveTaskClient, teamAssigneeId } from '../lib/taskAssignee';
import { notifyProjectCompleted } from '../lib/portalApi';

const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  'Te Doen': 'Nog starten',
  'In Uitvoering': 'Bezig',
  'Klaar': 'Afgerond',
};

interface ProjectPhaseHubProps {
  project: Project;
  tasks: Task[];
  viewMode: 'agency' | 'client';
  currentPhase: string;
  currentUserName?: string;
  onPhaseChange?: (phaseName: string, progress: number) => void;
  onTaskStatusChange?: (taskId: string, newStatus: TaskStatus) => void;
  onSelectTask?: (task: Task) => void;
  onActivityLog?: (text: string, type?: 'status' | 'feedback' | 'start') => void;
}

async function compressScreenshotFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Kon afbeelding niet lezen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ongeldige afbeelding'));
      img.onload = () => {
        const maxW = 1280;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const DEFAULT_PHASES: ProjectPhaseItem[] = [
  { id: 'ph-1', name: 'Ontdekking', description: 'Intake, vragenlijst en strategie bepalen.', status: 'Afgerond', deliverables: ['Intake verslag', 'Structuur & doelen'], clientVisible: true },
  { id: 'ph-2', name: 'Ontwerp', description: 'Visuele richting, wireframes en huisstijl.', status: 'Actief', deliverables: ['Design concept', 'Feedbackronde'], clientVisible: true },
  { id: 'ph-3', name: 'Ontwikkeling', description: 'Technische bouw, SEO-basis en koppelingen.', status: 'Gepland', deliverables: ['Staging versie', 'Mobiele optimalisatie'], clientVisible: true },
  { id: 'ph-4', name: 'Laatste Beoordeling', description: 'Aanpassingsmeeting en finale testen.', status: 'Gepland', deliverables: ['Aanpassingen verwerkt', 'GDPR & snelheidscheck'], clientVisible: true },
  { id: 'ph-5', name: 'Lancering', description: 'Livegang, overdracht en nazorg.', status: 'Gepland', deliverables: ['Livegang productie', 'Overdracht logins'], clientVisible: true },
];

const phaseProgress = (index: number, total: number) => Math.round(((index + 1) / total) * 100);

export const ProjectPhaseHub: React.FC<ProjectPhaseHubProps> = ({
  project,
  tasks,
  viewMode,
  currentPhase,
  currentUserName = 'Studio Graaf',
  onPhaseChange,
  onTaskStatusChange,
  onSelectTask,
  onActivityLog,
}) => {
  const { clients, clientContacts, teamMembers, refreshData } = useDatabase();
  const projectClient = clients.find((c) => c.name === project.client);
  const [subTab, setSubTab] = React.useState<'phases' | 'changes' | 'billit'>('phases');
  const [phases, setPhases] = React.useState<ProjectPhaseItem[]>(DEFAULT_PHASES);
  const [selectedPhaseName, setSelectedPhaseName] = React.useState<string>(currentPhase || DEFAULT_PHASES[0].name);
  const [taskPhases, setTaskPhases] = React.useState<Record<string, string>>({});
  const [changeRequests, setChangeRequests] = React.useState<ProjectChangeRequest[]>([]);
  const [billitOrders, setBillitOrders] = React.useState<BillitOrder[]>([]);
  const [linkedOrderIds, setLinkedOrderIds] = React.useState<string[]>([]);
  const [billitLoading, setBillitLoading] = React.useState(false);
  const [showLinkPicker, setShowLinkPicker] = React.useState(false);
  const [billitSearch, setBillitSearch] = React.useState('');

  // Quick add task directly inside the selected phase
  const [newTaskName, setNewTaskName] = React.useState('');
  const [newTaskAssigneeId, setNewTaskAssigneeId] = React.useState('');
  const [newTaskDueDate, setNewTaskDueDate] = React.useState('');
  const [creatingTask, setCreatingTask] = React.useState(false);

  // Staging URL + Structured Change Request form (no fase!)
  const [stagingUrl, setStagingUrl] = React.useState('');
  const [stagingDraft, setStagingDraft] = React.useState('');
  const [editingStaging, setEditingStaging] = React.useState(false);

  const [crTitle, setCrTitle] = React.useState('');
  const [crDesc, setCrDesc] = React.useState('');
  const [crScreenshot, setCrScreenshot] = React.useState<string>('');
  const [previewScreenshot, setPreviewScreenshot] = React.useState<{ url: string; title: string } | null>(null);
  const screenshotInputRef = React.useRef<HTMLInputElement>(null);

  const [replyDrafts, setReplyDrafts] = React.useState<Record<string, string>>({});
  const [toast, setToast] = React.useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadAll = React.useCallback(async (forceBillit = false) => {
    try {
      const state = await fetchPortalState();
      const savedPhases = state.projectPhases?.[project.id];
      if (Array.isArray(savedPhases) && savedPhases.length > 0) {
        setPhases(savedPhases);
      } else {
        setPhases(DEFAULT_PHASES);
      }
      setTaskPhases(state.taskPhases || {});
      setChangeRequests((state.projectChangeRequests || []).filter((c) => c.projectId === project.id));
      setLinkedOrderIds(state.projectBillitLinks?.[project.id] || []);
      const savedStaging = state.projectStagingUrls?.[project.id] || '';
      setStagingUrl(savedStaging);
      setStagingDraft(savedStaging);
    } catch (e) {
      console.error('Portal state load error:', e);
    }

    setBillitLoading(true);
    try {
      const orders = await fetchBillitOrders(forceBillit);
      setBillitOrders(orders);
    } catch {
      // keep empty
    } finally {
      setBillitLoading(false);
    }
  }, [project.id]);

  React.useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  React.useEffect(() => {
    if (currentPhase) {
      setSelectedPhaseName(currentPhase);
    }
  }, [currentPhase]);

  const persistPhases = async (nextPhases: ProjectPhaseItem[]) => {
    setPhases(nextPhases);
    await fetch(`/api/portal/project-phases/${project.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phases: nextPhases }),
    });
  };

  const handleCreateTaskInPhase = async (e: React.FormEvent, phaseName: string) => {
    e.preventDefault();
    if (!newTaskName.trim()) return;
    setCreatingTask(true);
    try {
      const { data, error } = await supabase
        .from('tasks')
        .insert([
          {
            name: newTaskName.trim(),
            description: '',
            type: 'Extern',
            priority: 'Gemiddeld',
            status: 'Te Doen',
            due_date: newTaskDueDate || null,
            project_id: project.id,
            assignee_id: teamAssigneeId(newTaskAssigneeId, teamMembers),
          },
        ])
        .select()
        .single();

      if (error) throw error;
      if (data?.id) {
        if (newTaskAssigneeId) await saveTaskClient(data.id, newTaskAssigneeId, teamMembers);
        await handleAssignTaskPhase(data.id, phaseName);
      }
      onActivityLog?.(`${currentUserName} voegde taak "${newTaskName.trim()}" toe in fase "${phaseName}"`, 'start');
      setNewTaskName('');
      setNewTaskDueDate('');
      await refreshData();
      flash(`Taak toegevoegd aan fase "${phaseName}"`);
    } catch (err: any) {
      console.error('Fout bij aanmaken taak in fase:', err);
      alert('Fout bij aanmaken taak: ' + (err?.message || 'Onbekende fout'));
    } finally {
      setCreatingTask(false);
    }
  };

  const handlePhaseStatusChange = async (id: string, status: ProjectPhaseItem['status']) => {
    const next = phases.map((p) => (p.id === id ? { ...p, status } : p));
    await persistPhases(next);
    const changed = next.find((p) => p.id === id);
    if (status === 'Actief' && changed && onPhaseChange) {
      onPhaseChange(changed.name, phaseProgress(next.indexOf(changed), next.length));
    }
  };

  const handleCompleteAndAdvancePhase = async (id: string) => {
    const idx = phases.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const currentItem = phases[idx];
    const nextPhase = phases[idx + 1];

    const updated = phases.map((p, i) => {
      if (i <= idx) return { ...p, status: 'Afgerond' as const };
      if (i === idx + 1) return { ...p, status: 'Actief' as const };
      return p;
    });

    await persistPhases(updated);

    if (nextPhase) {
      setSelectedPhaseName(nextPhase.name);
      onPhaseChange?.(nextPhase.name, phaseProgress(idx + 1, phases.length));
      flash(`"${currentItem.name}" afgerond — "${nextPhase.name}" is nu actief!`);
    } else {
      // Final phase completed -> mark entire project as 'Klaar' (100%)
      try {
        const { error } = await supabase
          .from('projects')
          .update({ phase: currentItem.name, progress: 100, status: 'Klaar' })
          .eq('id', project.id);
        if (error) throw error;
        notifyProjectCompleted(project.id);
        onActivityLog?.(`${currentUserName} rondde "${currentItem.name}" en het project af`, 'start');
        await refreshData();
      } catch (e) {
        console.error('Fout bij afronden project:', e);
        alert('De fase is afgerond, maar het project kon niet op Klaar gezet worden. Zet de projectstatus zelf op Klaar.');
        return;
      }
      flash(`"${currentItem.name}" afgerond — project staat nu op Klaar!`);
    }
  };

  const handleUpdatePhaseDates = async (id: string, field: 'startDate' | 'endDate', val: string) => {
    const next = phases.map((p) => (p.id === id ? { ...p, [field]: val } : p));
    await persistPhases(next);
  };

  const handleAssignTaskPhase = async (taskId: string, phaseName: string) => {
    setTaskPhases((prev) => ({ ...prev, [taskId]: phaseName }));
    await fetch('/api/portal/task-phase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, phase: phaseName }),
    });
  };

  const handleSaveStagingUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/portal/project-staging/${encodeURIComponent(project.id)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: stagingDraft.trim() }),
    });
    const d = await res.json();
    if (d.success) {
      setStagingUrl(d.url || '');
      setStagingDraft(d.url || '');
      setEditingStaging(false);
      flash(d.url ? 'Tijdelijke website-link opgeslagen!' : 'Tijdelijke website-link verwijderd');
    }
  };

  const handleScreenshotFile = async (file?: File | null) => {
    if (!file) return;
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    const allowedExt = /\.(jpe?g|png|webp|gif)$/i;
    if (!allowedMimes.includes(file.type.toLowerCase()) || !allowedExt.test(file.name)) {
      flash("Enkel foto's (JPG, PNG, WEBP, GIF) zijn toegestaan.");
      return;
    }
    try {
      const dataUrl = await compressScreenshotFile(file);
      setCrScreenshot(dataUrl);
    } catch {
      flash('Kon foto niet verwerken — kies een geldige afbeelding (JPG of PNG).');
    }
  };

  const handleFormPaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          const dataUrl = await compressScreenshotFile(file).catch(() => null);
          if (dataUrl) {
            setCrScreenshot(dataUrl);
            flash('Screenshot geplakt!');
          } else {
            flash("Enkel foto's zijn toegestaan.");
          }
          return;
        }
      } else if (items[i].kind === 'file') {
        e.preventDefault();
        flash("Enkel foto's (JPG, PNG, WEBP) zijn toegestaan.");
        return;
      }
    }
  };

  const handleAddChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crTitle.trim()) return;
    const res = await fetch('/api/portal/change-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        clientName: project.client,
        projectName: project.name,
        screenshotDataUrl: crScreenshot || undefined,
        title: crTitle.trim(),
        description: crDesc.trim(),
        author: viewMode === 'client' ? (project.client || 'Klant') : currentUserName,
        authorRole: viewMode,
      }),
    });
    const data = await res.json();
    if (data.success) {
      const actor = viewMode === 'client' ? (project.client || 'Klant') : currentUserName;
      onActivityLog?.(`${actor} diende aanpassing in: "${crTitle.trim()}"`, 'feedback');
      setChangeRequests((data.items || []).filter((c: ProjectChangeRequest) => c.projectId === project.id));
      setCrTitle('');
      setCrDesc('');
      setCrScreenshot('');
      flash(viewMode === 'client' ? 'Aanpassing doorgestuurd naar Studio Graaf!' : 'Aanpassing opgeslagen');
    }
  };

  const handleUpdateChangeRequest = async (id: string, patch: Partial<ProjectChangeRequest>) => {
    const existing = changeRequests.find((c) => c.id === id);
    const res = await fetch(`/api/portal/change-requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.success) {
      if (patch.status && existing) {
        onActivityLog?.(`${currentUserName} zette aanpassing "${existing.title}" op ${patch.status}`, 'status');
      }
      setChangeRequests((data.items || []).filter((c: ProjectChangeRequest) => c.projectId === project.id));
      flash('Status bijgewerkt');
    }
  };

  const handleDeleteChangeRequest = async (id: string) => {
    const res = await fetch(`/api/portal/change-requests/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      setChangeRequests((data.items || []).filter((c: ProjectChangeRequest) => c.projectId === project.id));
    }
  };

  const handleToggleBillitLink = async (orderId: string) => {
    const next = linkedOrderIds.includes(orderId)
      ? linkedOrderIds.filter((id) => id !== orderId)
      : [...linkedOrderIds, orderId];
    setLinkedOrderIds(next);
    await fetch(`/api/portal/billit-links/project/${project.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderIds: next }),
    });
    flash('Billit koppeling opgeslagen');
  };

  // Match Billit orders automatically on client name OR explicitly linked
  const clientNameLower = (project.client || '').trim().toLowerCase();
  const projectBillitOrders = billitOrders.filter((o) => {
    if (linkedOrderIds.includes(o.orderId)) return true;
    if (!clientNameLower || clientNameLower.length < 3 || clientNameLower === 'onbekende klant') return false;
    const cp = (o.counterPartyName || '').toLowerCase();
    return cp.includes(clientNameLower) || clientNameLower.includes(cp);
  });

  const billitTotals = projectBillitOrders.reduce(
    (acc, o) => {
      if (o.orderType === 'Invoice') {
        acc.total += o.totalIncl;
        if (o.paid) acc.paid += o.totalIncl;
        else acc.open += o.toPay || o.totalIncl;
      }
      return acc;
    },
    { total: 0, paid: 0, open: 0 }
  );

  const openChangesCount = changeRequests.filter((c) => c.status === 'Nieuw' || c.status === 'In behandeling').length;

  return (
    <Card className="p-6 md:p-8 space-y-6 border border-line">
      {toast && (
        <div className="p-3 rounded-control bg-success-soft border border-success/25 text-success text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={15} />
          <span>{toast}</span>
        </div>
      )}

      {/* Header & Sub-tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <span className="text-xs font-semibold text-ink">
            {viewMode === 'client' ? 'Uw project per fase' : 'Project Overzicht per Fase'}
          </span>
          <h3 className="text-base font-semibold text-ink">
            {viewMode === 'client' ? 'Fases en aanpassingen' : 'Fases, Aanpassingen & Billit Betaalstatus'}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-hover p-1 rounded-control">
          <button
            onClick={() => setSubTab('phases')}
            className={`flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'phases' ? 'bg-selected text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Layers size={14} className="text-ink" />
            <span>Fases & Tijdlijn ({phases.length})</span>
          </button>

          <button
            onClick={() => setSubTab('changes')}
            className={`flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'changes' ? 'bg-selected text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <MessageSquarePlus size={14} className="text-ink" />
            <span>Aanpassingen</span>
            {openChangesCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-warning-soft text-warning text-xs font-semibold">
                {openChangesCount}
              </span>
            )}
          </button>

          {viewMode === 'agency' && <button
            onClick={() => setSubTab('billit')}
            className={`flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
              subTab === 'billit' ? 'bg-selected text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Receipt size={14} className="text-ink" />
            <span>Billit Facturen ({projectBillitOrders.length})</span>
          </button>}
        </div>
      </div>

      {/* TAB 1: FASES & TIJDLIJN */}
      {subTab === 'phases' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {phases.map((p, idx) => {
              const phaseTasks = tasks.filter((t) => (taskPhases[t.id] || phases[0]?.name) === p.name);
              const doneCount = phaseTasks.filter((t) => t.status === 'Klaar').length;
              const phaseChanges = changeRequests.filter((c) => c.phaseName === p.name).length;
              const isSelected = selectedPhaseName === p.name;

              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedPhaseName(p.name)}
                  className={`p-4 rounded-card border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-ink bg-hover ring-1 ring-ink/15'
                      : 'border-line bg-white hover:border-line-strong'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-ink-subtle">FASE 0{idx + 1}</span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                          p.status === 'Afgerond'
                            ? 'bg-success-soft text-success'
                            : p.status === 'Actief'
                            ? 'bg-selected text-ink'
                            : 'bg-hover text-ink-muted'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <h4 className="font-semibold text-sm text-ink">{p.name}</h4>
                    <p className="text-xs text-ink-muted mt-1 line-clamp-2">{p.description}</p>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-line">
                    {p.endDate && (
                      <div className="flex items-center gap-1 text-xs font-semibold text-ink-muted">
                        <Calendar size={11} />
                        <span>Deadline: {formatDate(p.endDate)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
                      <span>{doneCount}/{phaseTasks.length} taken klaar</span>
                      {phaseChanges > 0 && <span className="text-warning">{phaseChanges} aanp.</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Detail view for selected phase */}
          {(() => {
            const activeIdx = phases.findIndex((p) => p.name === selectedPhaseName);
            const active = activeIdx >= 0 ? phases[activeIdx] : phases[0];
            if (!active) return null;
            const nextPhaseObj = activeIdx >= 0 ? phases[activeIdx + 1] : phases[1];
            const phaseTasks = tasks.filter((t) => (taskPhases[t.id] || phases[0]?.name) === active.name);
            const otherProjectTasks = tasks.filter((t) => (taskPhases[t.id] || phases[0]?.name) !== active.name);

            return (
              <div className="p-5 rounded-card bg-canvas border border-line space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-base font-semibold text-ink">Fase: {active.name}</h4>
                    <p className="text-xs text-ink-muted">{active.description}</p>
                  </div>

                  {viewMode === 'agency' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {active.status !== 'Afgerond' && (
                        <button
                          type="button"
                          onClick={() => handleCompleteAndAdvancePhase(active.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-ink text-white hover:brightness-110 text-sm font-medium transition-colors cursor-pointer"
                        >
                          <Check size={14} />
                          {nextPhaseObj
                            ? `Fase afronden → Start ${nextPhaseObj.name}`
                            : 'Lancering & project afronden'}
                        </button>
                      )}
                      <select
                        value={active.status}
                        onChange={(e) => handlePhaseStatusChange(active.id, e.target.value as ProjectPhaseItem['status'])}
                        className="rounded-control px-3 py-1.5 text-sm text-ink border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      >
                        <option value="Gepland">Gepland</option>
                        <option value="Actief">Actief</option>
                        <option value="Afgerond">Afgerond</option>
                      </select>
                      <label className="flex items-center gap-1.5 bg-white border border-line rounded-control px-2.5 py-1.5 text-xs font-semibold text-ink-muted">
                        <Calendar size={13} className="text-ink-subtle" />
                        <span className="text-xs font-semibold text-ink-subtle">Deadline:</span>
                        <input
                          type="date"
                          value={active.endDate || ''}
                          onChange={(e) => handleUpdatePhaseDates(active.id, 'endDate', e.target.value)}
                          className="bg-transparent text-sm font-semibold text-ink outline-none"
                          title="Einddeadline fase"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Tasks in this phase */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-ink-subtle">
                      Taken in "{active.name}" ({phaseTasks.length})
                    </div>
                    {viewMode === 'agency' && otherProjectTasks.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            handleAssignTaskPhase(e.target.value, active.name);
                            e.target.value = '';
                          }
                        }}
                        className="max-w-full min-w-0 rounded-control px-2.5 py-1 text-xs text-ink-muted cursor-pointer border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      >
                        <option value="">+ Bestaande projecttaak aan deze fase koppelen...</option>
                        {otherProjectTasks.map((ot) => (
                          <option key={ot.id} value={ot.id}>
                            {ot.name} (nu in: {taskPhases[ot.id] || phases[0]?.name})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {phaseTasks.length === 0 ? (
                    <p className="text-xs text-ink-subtle">
                      Nog geen taken in "{active.name}".{viewMode === 'agency' && ' Voeg er hieronder direct één toe of koppel een bestaande projecttaak.'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {phaseTasks.map((t) => (
                        <div
                          key={t.id}
                          onClick={() => onSelectTask?.(t)}
                          className="bg-white rounded-control p-3 border border-line hover:border-line-strong transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className={`text-xs font-semibold truncate ${t.status === 'Klaar' ? 'line-through text-ink-subtle' : 'text-ink'}`}>
                              {t.name}
                            </div>
                            <div className="text-xs text-ink-muted mt-0.5">
                              {t.assignee?.name || 'Niet toegewezen'} · {t.dueDate ? formatDate(t.dueDate) : 'Geen deadline'}
                            </div>
                          </div>
                          {viewMode === 'agency' ? (
                            <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                              {onTaskStatusChange && (
                                <select
                                  value={t.status}
                                  onChange={(e) => onTaskStatusChange(t.id, e.target.value as TaskStatus)}
                                  className={`border rounded-control px-2 py-1 text-xs font-semibold cursor-pointer ${
                                    t.status === 'Klaar'
                                      ? 'bg-success-soft border-success/25 text-success'
                                      : t.status === 'In Uitvoering'
                                      ? 'bg-warning-soft border-warning/25 text-warning'
                                      : 'bg-canvas border-line text-ink-muted'
                                  }`}
                                >
                                  <option value="Te Doen">Nog starten</option>
                                  <option value="In Uitvoering">Bezig</option>
                                  <option value="Klaar">Afgerond</option>
                                </select>
                              )}
                              <select
                                value={taskPhases[t.id] || active.name}
                                onChange={(e) => handleAssignTaskPhase(t.id, e.target.value)}
                                className="rounded-control px-2 py-1 text-xs text-ink-muted cursor-pointer border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                                title="Verplaats naar andere fase"
                              >
                                {phases.map((ph) => (
                                  <option key={ph.id} value={ph.name}>{ph.name}</option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-hover text-ink-muted">
                              {TASK_STATUS_LABEL[t.status] || t.status}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Add Task directly inside this phase */}
                  {viewMode === 'agency' && (
                    <form
                      onSubmit={(e) => handleCreateTaskInPhase(e, active.name)}
                      className="flex flex-wrap items-center gap-2 pt-3 border-t border-line"
                    >
                      <input
                        required
                        type="text"
                        value={newTaskName}
                        onChange={(e) => setNewTaskName(e.target.value)}
                        placeholder={`Nieuwe taak toevoegen in "${active.name}"...`}
                        className="flex-1 min-w-[200px] rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      />
                      <select
                        value={newTaskAssigneeId}
                        onChange={(e) => setNewTaskAssigneeId(e.target.value)}
                        className="rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm text-ink-muted border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                      >
                        <option value="">Uitvoerende...</option>
                        <option value={ANY_CLIENT}>Klant (algemeen)</option>
                        {clientContacts.filter((c) => c.client_id === projectClient?.id).map((c) => (
                          <option key={c.id} value={c.id}>{c.name} (klant)</option>
                        ))}
                        {teamMembers.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={newTaskDueDate}
                        onChange={(e) => setNewTaskDueDate(e.target.value)}
                        className="rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        title="Deadline taak"
                      />
                      <Button type="submit" size="sm" disabled={creatingTask} className="gap-1.5">
                        <Plus size={14} /> {creatingTask ? 'Bezig...' : 'Taak toevoegen'}
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 2: AANPASSINGEN (TIJDELIJKE WEBSITE + PAGINA + APPARAAT + SCREENSHOT) */}
      {subTab === 'changes' && (
        <div className="space-y-6">
          {/* Staging / Tijdelijke Website Bar */}
          {stagingUrl && !editingStaging ? (
            <div className="rounded-card bg-ink text-white p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-control bg-accent text-ink flex items-center justify-center shrink-0">
                  <Globe size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-accent">
                    Tijdelijke website / Voorbeeldlink
                  </div>
                  <div className="text-xs font-semibold text-white/80 truncate">{stagingUrl}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={stagingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-accent text-ink hover:brightness-95 text-sm font-medium transition-colors"
                >
                  Bekijk tijdelijke website <ExternalLink size={14} />
                </a>
                {viewMode === 'agency' && (
                  <button
                    type="button"
                    onClick={() => setEditingStaging(true)}
                    className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-white/10 hover:bg-white/20 text-white text-sm font-medium cursor-pointer"
                  >
                    Wijzig link
                  </button>
                )}
              </div>
            </div>
          ) : viewMode === 'agency' ? (
            <form
              onSubmit={handleSaveStagingUrl}
              className="p-4 rounded-card bg-canvas border border-line flex flex-wrap items-center gap-2.5"
            >
              <Globe size={16} className="text-ink shrink-0" />
              <input
                type="text"
                value={stagingDraft}
                onChange={(e) => setStagingDraft(e.target.value)}
                placeholder="Plak link van tijdelijke website (bv. https://klant.staging.studio-graaf.be)..."
                className="flex-1 min-w-[220px] rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
              <Button type="submit" size="sm">Link opslaan</Button>
              {editingStaging && (
                <Button type="button" variant="secondary" size="sm" onClick={() => setEditingStaging(false)}>
                  Annuleren
                </Button>
              )}
            </form>
          ) : null}

          {/* Simple Change Request Form (with Cmd+V Screenshot Paste!) */}
          <form
            onSubmit={handleAddChangeRequest}
            onPaste={handleFormPaste}
            className="p-5 rounded-card bg-canvas border border-line space-y-3.5"
          >
            <div>
              <h4 className="text-sm font-semibold text-ink">
                {viewMode === 'client' ? 'Aanpassing doorgeven' : 'Nieuwe aanpassing registreren'}
              </h4>
              <p className="text-xs text-ink-muted">
                Tip: je kan overal in dit vak rechtstreeks een screenshot plakken met <strong>Cmd+V</strong> of <strong>Ctrl+V</strong>.
              </p>
            </div>

            <input
              required
              type="text"
              value={crTitle}
              onChange={(e) => setCrTitle(e.target.value)}
              placeholder="Korte titel (bv. Foto bovenaan vervangen of tekst bij diensten aanpassen)..."
              className="w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />

            <textarea
              rows={3}
              value={crDesc}
              onChange={(e) => setCrDesc(e.target.value)}
              placeholder="Beschrijf duidelijk wat aangepast mag worden..."
              className="w-full rounded-control px-3.5 py-2.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />

            {/* Screenshot picker / preview */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3">
                <input
                  ref={screenshotInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                  className="hidden"
                  onChange={(e) => {
                    handleScreenshotFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => screenshotInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-white hover:bg-selected border border-line text-sm font-medium text-ink-muted cursor-pointer"
                >
                  <ImageIcon size={14} className="text-ink" />
                  {crScreenshot ? 'Andere foto kiezen' : 'Foto toevoegen (enkel JPG/PNG of Cmd+V)'}
                </button>
                {crScreenshot && (
                  <div className="relative group">
                    <img
                      src={crScreenshot}
                      alt="Screenshot preview"
                      className="h-12 w-20 object-cover rounded-control border border-line"
                    />
                    <button
                      type="button"
                      onClick={() => setCrScreenshot('')}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-ink text-white flex items-center justify-center cursor-pointer"
                      title="Verwijder screenshot"
                    >
                      <X size={11} />
                    </button>
                  </div>
                )}
              </div>

              <Button type="submit" size="sm" className="gap-1.5">
                <Send size={13} />
                {viewMode === 'client' ? 'Aanpassing indienen' : 'Aanpassing opslaan'}
              </Button>
            </div>
          </form>

          {/* List of Change Requests */}
          <div className="space-y-3">
            {changeRequests.length === 0 ? (
              <p className="text-xs text-ink-subtle text-center py-6">
                Nog geen aanpassingen ingediend voor dit project.
              </p>
            ) : (
              changeRequests.map((cr) => {
                const statusLabel =
                  cr.status === 'Verwerkt'
                    ? 'Aangepast'
                    : cr.status === 'In behandeling'
                    ? 'Bezig'
                    : cr.status;
                return (
                  <div key={cr.id} className="p-5 rounded-card bg-white border border-line space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                              cr.authorRole === 'client'
                                ? 'bg-info-soft text-info'
                                : 'bg-hover text-ink-muted'
                            }`}
                          >
                            {cr.authorRole === 'client' ? `Klant: ${cr.author}` : cr.author}
                          </span>
                          <span className="text-xs text-ink-subtle">
                            {new Date(cr.createdAt).toLocaleDateString('nl-BE')}
                          </span>
                        </div>
                        <h5 className="text-sm font-semibold text-ink">{cr.title}</h5>
                        {cr.description && (
                          <p className="text-xs text-ink-muted whitespace-pre-wrap leading-relaxed">
                            {cr.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {viewMode === 'agency' ? (
                          <>
                            <select
                              value={cr.status}
                              onChange={(e) =>
                                handleUpdateChangeRequest(cr.id, {
                                  status: e.target.value as ProjectChangeRequest['status'],
                                })
                              }
                              className={`border rounded-control px-2.5 py-1 text-sm font-semibold cursor-pointer ${
                                cr.status === 'Verwerkt'
                                  ? 'bg-success-soft border-success/25 text-success'
                                  : cr.status === 'In behandeling'
                                  ? 'bg-warning-soft border-warning/25 text-warning'
                                  : 'bg-canvas border-line text-ink-muted'
                              }`}
                            >
                              <option value="Nieuw">Nieuw</option>
                              <option value="In behandeling">Bezig</option>
                              <option value="Verwerkt">Aangepast</option>
                              <option value="Afgewezen">Afgewezen</option>
                            </select>
                            <button
                              onClick={() => handleDeleteChangeRequest(cr.id)}
                              className="p-1.5 text-ink-subtle hover:text-danger rounded-control hover:bg-danger-soft cursor-pointer"
                              title="Aanpassing verwijderen"
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        ) : (
                          <Badge variant={cr.status === 'Verwerkt' ? 'healthy' : cr.status === 'In behandeling' ? 'default' : 'on-hold'}>
                            {statusLabel}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {(() => {
                      const shotUrl = cr.screenshotUrl || cr.screenshotDataUrl;
                      if (!shotUrl) return null;
                      return (
                        <div>
                          <button
                            type="button"
                            onClick={() => setPreviewScreenshot({ url: shotUrl, title: cr.title })}
                            className="group relative inline-block rounded-control overflow-hidden border border-line hover:border-ink transition-colors cursor-pointer"
                            title="Klik om screenshot groot te bekijken"
                          >
                            <img
                              src={shotUrl}
                              alt={cr.title}
                              className="max-h-44 object-contain bg-canvas transition-transform"
                            />
                          </button>
                        </div>
                      );
                    })()}

                    {cr.agencyReply && (
                      <div className="p-3 rounded-control bg-success-soft border border-success/25 text-xs text-success">
                        <span className="font-semibold">Antwoord Studio Graaf: </span>
                        {cr.agencyReply}
                      </div>
                    )}

                    {viewMode === 'agency' && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={replyDrafts[cr.id] ?? cr.agencyReply ?? ''}
                          onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [cr.id]: e.target.value }))}
                          placeholder="Antwoord voor de klant toevoegen..."
                          className="flex-1 rounded-control px-3 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleUpdateChangeRequest(cr.id, { agencyReply: replyDrafts[cr.id] ?? '' })}
                        >
                          Antwoord opslaan
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Lightbox for Change Request Screenshot */}
          {previewScreenshot && (
            <div
              className="fixed inset-0 z-[160] bg-ink/50 flex items-center justify-center p-4"
              onClick={() => setPreviewScreenshot(null)}
            >
              <div
                className="relative max-w-5xl w-full bg-ink rounded-card overflow-hidden shadow-overlay border border-white/10"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between text-white">
                  <span className="text-sm font-semibold truncate">{previewScreenshot.title}</span>
                  <button
                    type="button"
                    onClick={() => setPreviewScreenshot(null)}
                    className="p-2 rounded-control bg-white/10 hover:bg-white/20 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="p-4 flex items-center justify-center bg-line0">
                  <img
                    src={previewScreenshot.url}
                    alt={previewScreenshot.title}
                    className="max-w-full max-h-[78vh] object-contain rounded-card"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BILLIT LIVE STATUS (READ-ONLY) */}
      {subTab === 'billit' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-canvas p-4 rounded-card border border-line">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-control bg-success-soft text-success flex items-center justify-center">
                <ShieldCheck size={18} />
              </div>
              <div>
                <div className="text-xs font-semibold text-ink">Live Billit Status Koppeling (Alleen Lezen)</div>
                <div className="text-xs text-ink-muted">
                  Facturen en offertes worden rechtstreeks in Billit uitgestuurd en als betaald gemarkeerd; deze app toont live de actuele status.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {viewMode === 'agency' && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowLinkPicker((v) => !v)}
                  className="gap-1.5"
                >
                  <Link2 size={14} />
                  <span>Billit factuur koppelen</span>
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => loadAll(true)}
                disabled={billitLoading}
                className="gap-1.5"
              >
                <RefreshCw size={14} className={billitLoading ? 'animate-spin' : ''} />
                <span>Ververs Billit</span>
              </Button>
            </div>
          </div>

          {/* Summary KPI strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-card bg-white border border-line">
              <div className="text-xs font-semibold text-ink-subtle">Totaal gefactureerd (incl. btw)</div>
              <div className="text-base font-semibold text-ink mt-1">{formatEuro(billitTotals.total)}</div>
            </div>
            <div className="p-4 rounded-card bg-success-soft border border-success/25">
              <div className="text-xs font-semibold text-success">Betaald in Billit</div>
              <div className="text-base font-semibold text-success mt-1">{formatEuro(billitTotals.paid)}</div>
            </div>
            <div className="p-4 rounded-card bg-warning-soft border border-warning/25">
              <div className="text-xs font-semibold text-warning">Nog openstaand</div>
              <div className="text-base font-semibold text-warning mt-1">{formatEuro(billitTotals.open)}</div>
            </div>
          </div>

          {/* Manual Link Picker (Agency) */}
          {showLinkPicker && viewMode === 'agency' && (
            <div className="p-4 rounded-card bg-white border-2 border-line-strong space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Kies Billit facturen of offertes voor dit project</span>
                <input
                  type="text"
                  value={billitSearch}
                  onChange={(e) => setBillitSearch(e.target.value)}
                  placeholder="Zoek op klantnaam of nummer..."
                  className="rounded-control px-3 py-1.5 text-sm w-64 border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-line">
                {billitOrders
                  .filter((o) =>
                    !billitSearch.trim() ||
                    `${o.counterPartyName} ${o.orderNumber} ${o.orderType}`.toLowerCase().includes(billitSearch.toLowerCase())
                  )
                  .slice(0, 30)
                  .map((o) => {
                    const isLinked = linkedOrderIds.includes(o.orderId);
                    return (
                      <div key={o.orderId} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-ink">#{o.orderNumber}</span>
                          <span className="text-ink-muted ml-2">{o.counterPartyName}</span>
                          <span className="text-xs text-ink-subtle ml-2">({o.orderType} · {formatEuro(o.totalIncl)})</span>
                        </div>
                        <button
                          onClick={() => handleToggleBillitLink(o.orderId)}
                          className={`px-3 py-1 rounded-control text-xs font-medium cursor-pointer inline-flex items-center gap-1 ${
                            isLinked ? 'bg-success-soft text-success' : 'bg-hover hover:bg-selected text-ink-muted'
                          }`}
                        >
                          {isLinked ? <><Check size={12} /> Gekoppeld</> : 'Koppel'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Matched / Linked Billit Orders Table */}
          {projectBillitOrders.length === 0 ? (
            <div className="p-6 text-center rounded-card bg-canvas border border-dashed border-line space-y-2">
              <Receipt className="w-8 h-8 text-ink-subtle mx-auto" />
              <p className="text-xs font-semibold text-ink-muted">
                Nog geen Billit-facturen automatisch gevonden voor "{project.client || 'dit project'}".
              </p>
              {viewMode === 'agency' && (
                <p className="text-xs text-ink-subtle">
                  Klik op "Billit factuur koppelen" om handmatig één of meerdere Billit-facturen of offertes aan dit project te koppelen.
                </p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-card border border-line">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-canvas border-b border-line text-xs font-semibold text-ink-muted">
                    <th className="px-4 py-3">Nummer & Type</th>
                    <th className="px-4 py-3">Klant in Billit</th>
                    <th className="px-4 py-3">Datum / Verval</th>
                    <th className="px-4 py-3 text-right">Excl. / Incl. BTW</th>
                    <th className="px-4 py-3">Verzonden</th>
                    <th className="px-4 py-3">Betaalstatus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {projectBillitOrders.map((o) => (
                    <tr key={o.orderId} className="hover:bg-hover">
                      <td className="px-4 py-3 font-semibold text-ink">
                        #{o.orderNumber}
                        <span className="ml-2 text-xs font-semibold px-1.5 py-0.5 rounded-md bg-hover text-ink-muted">
                          {o.orderType === 'Invoice' ? 'Factuur' : o.orderType === 'Offer' ? 'Offerte' : o.orderType}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-ink-muted">{o.counterPartyName}</td>
                      <td className="px-4 py-3 text-ink-muted">
                        {o.orderDate ? new Date(o.orderDate).toLocaleDateString('nl-BE') : '-'}
                        {o.expiryDate && (
                          <span className="block text-xs text-ink-subtle">
                            Vervalt: {new Date(o.expiryDate).toLocaleDateString('nl-BE')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold text-ink">{formatEuro(o.totalIncl)}</div>
                        <div className="text-xs text-ink-subtle">Excl: {formatEuro(o.totalExcl)}</div>
                      </td>
                      <td className="px-4 py-3">
                        {o.isSent ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-info-soft text-info font-semibold text-xs">
                            <CheckCircle2 size={12} /> Uitgestuurd
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-hover text-ink-muted font-semibold text-xs">
                            <Clock size={12} /> Concept
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {o.paid ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-success-soft text-success font-semibold text-xs">
                            <CheckCircle2 size={12} />
                            Betaald {o.paidDate ? `(${new Date(o.paidDate).toLocaleDateString('nl-BE')})` : ''}
                          </span>
                        ) : o.overdue ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-danger-soft text-danger font-semibold text-xs">
                            <AlertCircle size={12} /> Vervallen ({o.daysOverdue}d)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-warning-soft text-warning font-semibold text-xs">
                            <Clock size={12} /> Openstaand
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
