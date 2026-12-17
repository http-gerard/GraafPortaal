import * as React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useDatabase } from '../contexts/DatabaseContext';
import { saveTaskClients } from '../lib/portalApi';
import { ANY_CLIENT } from '../lib/taskAssignee';
import { supabase } from '../lib/supabase';
import { cn, formatDate } from '../lib/utils';
import { EmptyState, KitButton, Panel, PanelRow, SkeletonRows, Tag, focusRing } from './kit';

interface Meeting {
  id: string;
  title: string;
  date: string;
  taskCount?: number;
}

interface Draft {
  key: number;
  selected: boolean;
  title: string;
  description: string;
  projectId: string;
  assigneeId: string;
  dueDate: string;
  type: 'Intern' | 'Extern';
}

interface ApiError extends Error {
  code?: string;
}

const api = async (path: string, body?: unknown) => {
  const res = await fetch(`/api/granola${path}`, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!data?.success) throw Object.assign(new Error(data?.error || 'Er ging iets mis. Probeer het opnieuw.'), { code: data?.code });
  return data;
};

const taskLabel = (count: number) => (count === 1 ? '1 taak' : `${count} taken`);

const field = cn('h-11 w-full min-w-0 rounded-control border border-line-strong bg-panel px-3 text-sm sm:h-9', focusRing);

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block min-w-0 space-y-1 text-xs font-medium text-ink-muted">
    <span>{label}</span>
    {children}
  </label>
);

interface MeetingActionsProps {
  onBack: () => void;
  onOpenSettings: () => void;
}

export const MeetingActions = ({ onBack, onOpenSettings }: MeetingActionsProps) => {
  const { projects, teamMembers, refreshData } = useDatabase();
  const [meetings, setMeetings] = React.useState<Meeting[] | null>(null);
  const [cursor, setCursor] = React.useState<string | null>(null);
  const [meeting, setMeeting] = React.useState<Meeting | null>(null);
  const [drafts, setDrafts] = React.useState<Draft[] | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<ApiError | null>(null);
  const [notice, setNotice] = React.useState('');
  const requestRef = React.useRef(0);

  const loadMeetings = async (from?: string) => {
    setError(null);
    setBusy(true);
    try {
      const data = await api(`/notes${from ? `?cursor=${encodeURIComponent(from)}` : ''}`);
      setMeetings((prev) => [...((from && prev) || []), ...data.notes]);
      setCursor(data.cursor);
    } catch (err: any) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  React.useEffect(() => {
    loadMeetings();
  }, []);

  const openMeeting = async (next: Meeting) => {
    const request = ++requestRef.current;
    setMeeting(next);
    setDrafts(null);
    setError(null);
    setNotice('');
    try {
      const { actions } = await api(`/notes/${next.id}/actions`, {
        projects: projects
          .filter((project) => project.status !== 'Klaar')
          .map((project) => ({ id: project.id, name: [project.name, project.client].filter(Boolean).join(' - ') })),
        team: teamMembers.map(({ id, name }) => ({ id, name })),
      });
      if (request !== requestRef.current) return; // intussen een andere meeting gekozen
      setDrafts(actions.map((action: any, key: number) => ({ ...action, key, selected: true, type: 'Intern' })));
    } catch (err: any) {
      if (request === requestRef.current) setError(err);
    }
  };

  const closeMeeting = () => {
    requestRef.current++;
    setMeeting(null);
    setDrafts(null);
    setError(null);
  };

  const update = (key: number, patch: Partial<Draft>) =>
    setDrafts((prev) => prev && prev.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)));

  const chosen = (drafts || []).filter((draft) => draft.selected);

  const createTasks = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!meeting || !chosen.length || busy) return;
    setBusy(true);
    setError(null);
    const taskIds = chosen.map(() => crypto.randomUUID());
    const { error: insertError } = await supabase.from('tasks').insert(
      chosen.map((draft, i) => ({
        id: taskIds[i],
        name: draft.title.trim(),
        description: draft.description,
        type: draft.type,
        priority: 'Gemiddeld',
        status: 'Te Doen',
        due_date: draft.dueDate || null,
        project_id: draft.projectId || null,
        assignee_id: draft.assigneeId || null,
      }))
    );
    if (insertError) {
      console.error(insertError);
      setError(new Error('De taken konden niet opgeslagen worden. Probeer het opnieuw.'));
      setBusy(false);
      return;
    }
    const forClient = taskIds.filter((_, i) => chosen[i].type === 'Extern' && !chosen[i].assigneeId);
    if (forClient.length) await saveTaskClients(Object.fromEntries(forClient.map((id) => [id, ANY_CLIENT]))).catch(console.error);
    const taskCount = chosen.length;
    await api(`/notes/${meeting.id}/processed`, { taskCount }).catch(console.error);
    setMeetings((prev) => prev && prev.map((m) => (m.id === meeting.id ? { ...m, taskCount: (m.taskCount || 0) + taskCount } : m)));
    setNotice(`${taskLabel(taskCount)} aangemaakt uit “${meeting.title}”.`);
    closeMeeting();
    setBusy(false);
    refreshData();
  };

  const needsSettings = error?.code === 'NO_GRANOLA_KEY' || error?.code === 'NO_AI_KEY';

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <KitButton variant="ghost" onClick={meeting ? closeMeeting : onBack} className="-ml-3.5">
          <ArrowLeft size={16} aria-hidden />
          {meeting ? 'Alle meetings' : 'Taken'}
        </KitButton>
        <h1 className="text-2xl font-semibold text-ink">{meeting ? meeting.title : 'Taken uit een meeting'}</h1>
        <p className="text-sm text-ink-muted">
          {meeting
            ? 'Kijk de voorstellen na. Pas na jouw goedkeuring worden het taken.'
            : 'Kies een meeting uit Granola. De AI zoekt de actiepunten, jij beslist wat een taak wordt.'}
        </p>
      </header>

      {notice && <p role="status" className="rounded-card bg-success-soft px-4 py-3 text-sm text-success">{notice}</p>}
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-panel px-4 py-3">
          <p className={cn('text-sm', needsSettings ? 'text-ink' : 'text-danger')}>{error.message}</p>
          {needsSettings ? (
            <KitButton onClick={onOpenSettings}>Naar instellingen</KitButton>
          ) : (
            !drafts && (
              <KitButton variant="secondary" onClick={() => (meeting ? openMeeting(meeting) : loadMeetings())}>Opnieuw proberen</KitButton>
            )
          )}
        </div>
      )}

      {!meeting && !(error && !meetings) && (
        <Panel title="Meetings">
          {!meetings && <SkeletonRows rows={5} />}
          {meetings?.length === 0 && <EmptyState>Nog geen meetings met notities in Granola.</EmptyState>}
          <div className="divide-y divide-line">
            {meetings?.map((item) => (
              <PanelRow key={item.id} onClick={() => openMeeting(item)} className="flex items-center justify-between gap-4">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                  <span className="block text-xs text-ink-muted">{formatDate(item.date)}</span>
                </span>
                {!!item.taskCount && <Tag tone="success">{taskLabel(item.taskCount)} aangemaakt</Tag>}
              </PanelRow>
            ))}
          </div>
          {cursor && (
            <div className="border-t border-line p-3">
              <KitButton variant="ghost" disabled={busy} onClick={() => loadMeetings(cursor)}>Oudere meetings</KitButton>
            </div>
          )}
        </Panel>
      )}

      {meeting && !drafts && !error && (
        <Panel title="Actiepunten zoeken...">
          <SkeletonRows rows={4} />
        </Panel>
      )}

      {meeting && drafts && (
        <form onSubmit={createTasks} className="space-y-4">
          {!!meeting.taskCount && (
            <p className="rounded-card bg-warning-soft px-4 py-3 text-sm text-warning">
              Uit deze meeting zijn al {taskLabel(meeting.taskCount)} aangemaakt. Let op dubbele taken.
            </p>
          )}
          <Panel title="Voorgestelde taken" count={drafts.length}>
            {!drafts.length && <EmptyState>Geen actiepunten gevonden in deze notities.</EmptyState>}
            <ul className="divide-y divide-line">
              {drafts.map((draft) => (
                <li key={draft.key} className="flex gap-3 p-4">
                  <label className="-m-2 flex size-11 shrink-0 cursor-pointer items-center justify-center sm:size-9">
                    <input
                      type="checkbox"
                      aria-label={`“${draft.title}” aanmaken`}
                      checked={draft.selected}
                      onChange={(event) => update(draft.key, { selected: event.target.checked })}
                      className="size-4 cursor-pointer accent-ink"
                    />
                  </label>
                  <fieldset disabled={!draft.selected} className="min-w-0 flex-1 space-y-3 disabled:opacity-45">
                    <Field label="Taak">
                      <input required maxLength={200} value={draft.title} onChange={(event) => update(draft.key, { title: event.target.value })} className={cn(field, 'font-medium text-ink')} />
                    </Field>
                    {draft.description && <p className="text-sm text-ink-muted">{draft.description}</p>}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Field label="Project">
                        <select value={draft.projectId} onChange={(event) => update(draft.key, { projectId: event.target.value, ...(!event.target.value && { type: 'Intern' }) })} className={field}>
                          <option value="">Geen project</option>
                          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                        </select>
                      </Field>
                      <Field label="Voor wie">
                        <select value={draft.assigneeId} onChange={(event) => update(draft.key, { assigneeId: event.target.value })} className={field}>
                          <option value="">Niemand</option>
                          {teamMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                        </select>
                      </Field>
                      <Field label="Deadline">
                        <input type="date" value={draft.dueDate} onChange={(event) => update(draft.key, { dueDate: event.target.value })} className={field} />
                      </Field>
                      <Field label="Zichtbaar voor">
                        <select value={draft.type} onChange={(event) => update(draft.key, { type: event.target.value as Draft['type'] })} className={field}>
                          <option value="Intern">Enkel het team</option>
                          <option value="Extern" disabled={!draft.projectId}>Team en klant</option>
                        </select>
                      </Field>
                    </div>
                  </fieldset>
                </li>
              ))}
            </ul>
          </Panel>
          {drafts.length > 0 && (
            <KitButton type="submit" disabled={!chosen.length || busy}>
              {busy ? 'Aanmaken...' : `${taskLabel(chosen.length)} aanmaken`}
            </KitButton>
          )}
        </form>
      )}
    </div>
  );
};
