import * as React from 'react';
import {
  FileText,
  Folder,
  Plus,
  Search,
  Pin,
  Trash2,
  Save,
  CheckCircle2,
  Tag,
} from 'lucide-react';
import { Card, Button } from './UI';
import { SharedNote, fetchPortalState } from '../lib/portalApi';
import { supabase } from '../lib/supabase';

const FOLDERS = ['Alle', 'Algemeen', 'Sales', 'Klanten', 'Marketing', 'Techniek', 'Vergaderingen'];

export const SharedNotes: React.FC = () => {
  const [notes, setNotes] = React.useState<SharedNote[]>([]);
  const [selectedFolder, setSelectedFolder] = React.useState('Alle');
  const [search, setSearch] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [draftTitle, setDraftTitle] = React.useState('');
  const [draftFolder, setDraftFolder] = React.useState('Algemeen');
  const [draftContent, setDraftContent] = React.useState('');
  const [draftTags, setDraftTags] = React.useState('');
  const [authorName, setAuthorName] = React.useState('Studio Graaf');
  const [savedMsg, setSavedMsg] = React.useState(false);

  React.useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const name =
        session?.user?.user_metadata?.full_name ||
        session?.user?.user_metadata?.name ||
        session?.user?.email?.split('@')[0];
      if (name) setAuthorName(name.charAt(0).toUpperCase() + name.slice(1));
    });

    fetchPortalState()
      .then((s) => {
        const list = s.sharedNotes || [];
        setNotes(list);
        if (list.length > 0) selectNote(list[0]);
      })
      .catch(console.error);
  }, []);

  const selectNote = (note: SharedNote) => {
    setSelectedId(note.id);
    setDraftTitle(note.title);
    setDraftFolder(note.folder || 'Algemeen');
    setDraftContent(note.content || '');
    setDraftTags((note.tags || []).join(', '));
  };

  const handleCreateNote = async () => {
    const folder = selectedFolder === 'Alle' ? 'Algemeen' : selectedFolder;
    const res = await fetch('/api/portal/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Nieuwe gedeelde notitie',
        folder,
        content: '',
        author: authorName,
        pinned: false,
        tags: [],
      }),
    });
    const data = await res.json();
    if (data.success && data.note) {
      setNotes(data.notes || []);
      selectNote(data.note);
    }
  };

  const handleSave = async () => {
    if (!selectedId) return;
    const tags = draftTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const res = await fetch(`/api/portal/notes/${selectedId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: draftTitle.trim() || 'Naamloze notitie',
        folder: draftFolder,
        content: draftContent,
        tags,
        author: authorName,
      }),
    });
    const data = await res.json();
    if (data.success) {
      setNotes(data.notes || []);
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 2000);
    }
  };

  const handleTogglePin = async (note: SharedNote) => {
    const res = await fetch(`/api/portal/notes/${note.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinned: !note.pinned }),
    });
    const data = await res.json();
    if (data.success) setNotes(data.notes || []);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deze gedeelde notitie definitief verwijderen?')) return;
    const res = await fetch(`/api/portal/notes/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      const next = data.notes || [];
      setNotes(next);
      if (selectedId === id) {
        if (next.length > 0) selectNote(next[0]);
        else setSelectedId(null);
      }
    }
  };

  const filteredNotes = notes
    .filter((n) => selectedFolder === 'Alle' || n.folder === selectedFolder)
    .filter((n) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (n.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

  const activeNote = notes.find((n) => n.id === selectedId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-ink">Gedeelde Teamnotities</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Alle interne nota's, vergaderverslagen en handleidingen gedeeld tussen Gérard & Warre.
          </p>
        </div>
        <Button onClick={handleCreateNote} className="gap-2">
          <Plus size={16} />
          Nieuwe Notitie
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[200px_280px_1fr] gap-5 min-h-[600px]">
        {/* Folders */}
        <Card className="p-3 space-y-1">
          <div className="px-3 py-2 text-xs font-semibold text-ink-subtle">
            Mappen
          </div>
          {FOLDERS.map((folder) => {
            const count = folder === 'Alle' ? notes.length : notes.filter((n) => n.folder === folder).length;
            return (
              <button
                key={folder}
                onClick={() => setSelectedFolder(folder)}
                className={`w-full flex items-center justify-between px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
                  selectedFolder === folder
                    ? 'bg-selected text-ink'
                    : 'text-ink-muted hover:bg-hover'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Folder size={14} />
                  {folder}
                </span>
                <span className="text-xs opacity-60">{count}</span>
              </button>
            );
          })}
        </Card>

        {/* Note List */}
        <Card className="p-3 flex flex-col gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Zoek in notities..."
              className="w-full rounded-control pl-9 pr-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[540px]">
            {filteredNotes.length === 0 ? (
              <p className="text-xs text-ink-subtle text-center py-8">Geen notities in deze map.</p>
            ) : (
              filteredNotes.map((note) => (
                <div
                  key={note.id}
                  onClick={() => selectNote(note)}
                  className={`p-3 rounded-control border transition-colors cursor-pointer ${
                    selectedId === note.id
                      ? 'border-ink bg-hover'
                      : 'border-line bg-white hover:border-line'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-ink line-clamp-1">{note.title}</span>
                    {note.pinned && <Pin size={12} className="text-ink shrink-0 fill-current" />}
                  </div>
                  <p className="text-xs text-ink-muted line-clamp-2 mt-1">
                    {note.content || 'Lege notitie...'}
                  </p>
                  <div className="flex items-center justify-between text-xs text-ink-subtle mt-2">
                    <span className="font-semibold">{note.folder}</span>
                    <span>{new Date(note.updatedAt).toLocaleDateString('nl-BE')}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Note Editor */}
        <Card className="p-6 flex flex-col gap-4">
          {!activeNote ? (
            <div className="flex-1 flex flex-col items-center justify-center text-ink-subtle gap-2">
              <FileText size={32} className="opacity-30" />
              <p className="text-xs font-semibold">Selecteer of maak een nieuwe gedeelde notitie</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                <div className="flex-1 min-w-[200px]">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Titel van de notitie..."
                    className="w-full text-base font-semibold text-ink bg-transparent border-none focus:outline-none"
                  />
                  <div className="text-xs text-ink-subtle mt-0.5">
                    Laatst bewerkt door <span className="font-semibold text-ink-muted">{activeNote.author}</span> op{' '}
                    {new Date(activeNote.updatedAt).toLocaleString('nl-BE')}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={draftFolder}
                    onChange={(e) => setDraftFolder(e.target.value)}
                    className="rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm text-ink-muted border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  >
                    {FOLDERS.filter((f) => f !== 'Alle').map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>

                  <button
                    onClick={() => handleTogglePin(activeNote)}
                    className={`p-2 rounded-control border transition-colors cursor-pointer ${
                      activeNote.pinned
                        ? 'bg-selected border-line-strong text-ink'
                        : 'bg-white border-line text-ink-subtle hover:text-ink-muted'
                    }`}
                    title="Vastpinnen bovenaan"
                  >
                    <Pin size={15} />
                  </button>

                  <button
                    onClick={() => handleDelete(activeNote.id)}
                    className="p-2 rounded-control border border-line text-ink-subtle hover:text-danger hover:bg-danger-soft cursor-pointer"
                    title="Verwijder notitie"
                  >
                    <Trash2 size={15} />
                  </button>

                  <Button onClick={handleSave} size="sm" className="gap-1.5">
                    {savedMsg ? <CheckCircle2 size={14} /> : <Save size={14} />}
                    {savedMsg ? 'Opgeslagen!' : 'Opslaan'}
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Tag size={13} className="text-ink-subtle" />
                <input
                  type="text"
                  value={draftTags}
                  onChange={(e) => setDraftTags(e.target.value)}
                  placeholder="Tags gescheiden door komma (bv. intern, sales, checklist)..."
                  className="flex-1 rounded-control px-3 py-1.5 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>

              <textarea
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                placeholder="Typ hier je gedeelde notities, meeting verslag, checklist of afspraken..."
                className="flex-1 min-h-[380px] w-full rounded-control p-5 text-sm text-ink leading-relaxed resize-y border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </>
          )}
        </Card>
      </div>
    </div>
  );
};
