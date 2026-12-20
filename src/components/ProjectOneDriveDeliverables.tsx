import * as React from 'react';
import {
  CloudUpload,
  Cloud,
  RefreshCw,
  ExternalLink,
  Download,
  Trash2,
  FileText,
  Film,
  Image as ImageIcon,
  File as FileIcon,
  FolderOpen,
  Play,
  X,
  Settings2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Button } from './UI';
import { cn } from '../lib/utils';

interface OneDriveFileItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  kind: 'folder' | 'image' | 'video' | 'pdf' | 'file';
  lastModified: string;
  webUrl: string;
  downloadUrl: string;
  streamUrl: string;
  thumbnailUrl: string;
  largeThumbnailUrl: string;
}

interface UploadProgressItem {
  id: string;
  name: string;
  size: number;
  pct: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

interface ProjectOneDriveDeliverablesProps {
  projectId: string;
  clientName: string;
  projectName: string;
  viewMode: 'agency' | 'client';
  onFilesUploaded?: (fileNames: string[]) => void;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

// Microsoft Graph requires chunk size to be a multiple of 320 KiB (327,680 bytes).
// 16 * 320 KiB = 5,242,880 bytes (~5 MB) — fast, reliable for both photos & multi-GB videos.
const CHUNK_SIZE = 16 * 320 * 1024;

export const ProjectOneDriveDeliverables: React.FC<ProjectOneDriveDeliverablesProps> = ({
  projectId,
  clientName,
  projectName,
  viewMode,
  onFilesUploaded,
}) => {
  const [configured, setConfigured] = React.useState<boolean | null>(null);
  const [files, setFiles] = React.useState<OneDriveFileItem[]>([]);
  const [folderPath, setFolderPath] = React.useState('');
  const [folderWebUrl, setFolderWebUrl] = React.useState('');
  const [customPath, setCustomPath] = React.useState('');
  const [editingFolder, setEditingFolder] = React.useState(false);
  const [folderDraft, setFolderDraft] = React.useState('');

  const [loading, setLoading] = React.useState(false);
  const [openingShareLink, setOpeningShareLink] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = React.useState(false);
  const [uploads, setUploads] = React.useState<UploadProgressItem[]>([]);
  const [filterKind, setFilterKind] = React.useState<'all' | 'image' | 'video' | 'pdf'>('all');
  const [previewItem, setPreviewItem] = React.useState<OneDriveFileItem | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const loadFiles = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = new URLSearchParams({
        clientName: clientName || 'Klant',
        projectName: projectName || 'Project',
      });
      const res = await fetch(`/api/onedrive/project/${encodeURIComponent(projectId)}/files?${q.toString()}`);
      const d = await res.json();
      setConfigured(Boolean(d.configured));
      if (!d.success) {
        setErrorMsg(d.error || 'Kon OneDrive bestanden niet ophalen');
        return;
      }
      setFiles((d.files || []).filter((f: OneDriveFileItem) => f.kind !== 'folder'));
      setFolderPath(d.folderPath || '');
      setFolderWebUrl(d.folderWebUrl || '');
      setCustomPath(d.customPath || '');
      setFolderDraft(d.customPath || '');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Verbindingsfout met OneDrive');
    } finally {
      setLoading(false);
    }
  }, [projectId, clientName, projectName]);

  React.useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const uploadSingleFile = async (file: File, trackId: string) => {
    try {
      const sessRes = await fetch(`/api/onedrive/project/${encodeURIComponent(projectId)}/upload-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName,
          projectName,
          fileName: file.name,
          fileSize: file.size,
        }),
      });
      const sess = await sessRes.json();
      if (!sess.success || !sess.uploadUrl) {
        throw new Error(sess.error || 'Kon upload-sessie niet starten');
      }

      const total = file.size;
      if (total === 0) {
        throw new Error('Leeg bestand (0 bytes) kan niet worden geüpload');
      }

      let offset = 0;
      while (offset < total) {
        const end = Math.min(offset + CHUNK_SIZE, total);
        const chunk = file.slice(offset, end);
        const contentRange = `bytes ${offset}-${end - 1}/${total}`;

        const putRes = await fetch(sess.uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Range': contentRange,
          },
          body: chunk,
        });

        if (!putRes.ok && putRes.status !== 202 && putRes.status !== 201 && putRes.status !== 200) {
          const txt = await putRes.text().catch(() => '');
          throw new Error(`Upload fout bij ${Math.round((offset / total) * 100)}% (HTTP ${putRes.status}) ${txt.slice(0, 120)}`);
        }

        offset = end;
        const pct = Math.min(100, Math.round((offset / total) * 100));
        setUploads((prev) => prev.map((u) => (u.id === trackId ? { ...u, pct } : u)));
      }

      setUploads((prev) => prev.map((u) => (u.id === trackId ? { ...u, pct: 100, status: 'done' } : u)));
      return true;
    } catch (err: any) {
      setUploads((prev) =>
        prev.map((u) =>
          u.id === trackId ? { ...u, status: 'error', error: err?.message || 'Upload mislukt' } : u
        )
      );
      return false;
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const arr = Array.from(fileList);
    const items: UploadProgressItem[] = arr.map((f, i) => ({
      id: `up-${Date.now()}-${i}`,
      name: f.name,
      size: f.size,
      pct: 0,
      status: 'uploading',
    }));
    setUploads((prev) => [...items, ...prev]);

    const uploadedNames: string[] = [];
    for (let i = 0; i < arr.length; i++) {
      const ok = await uploadSingleFile(arr[i], items[i].id);
      if (ok) uploadedNames.push(arr[i].name);
    }

    if (uploadedNames.length > 0) {
      onFilesUploaded?.(uploadedNames);
    }

    await loadFiles();
    setTimeout(() => {
      setUploads((prev) => prev.filter((u) => u.status !== 'done'));
    }, 3500);
  };

  const handleDeleteFile = async (item: OneDriveFileItem) => {
    if (!window.confirm(`"${item.name}" definitief verwijderen uit de OneDrive projectmap?`)) return;
    const res = await fetch(`/api/onedrive/file/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
    const d = await res.json();
    if (d.success) {
      setFiles((prev) => prev.filter((f) => f.id !== item.id));
      if (previewItem?.id === item.id) setPreviewItem(null);
    } else {
      alert(d.error || 'Kon bestand niet verwijderen');
    }
  };

  const handleOpenClientShareFolder = async () => {
    setOpeningShareLink(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/onedrive/project/${encodeURIComponent(projectId)}/share-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientName, projectName }),
      });
      const d = await res.json();
      if (d.success && d.shareUrl) {
        window.open(d.shareUrl, '_blank', 'noopener,noreferrer');
      } else {
        setErrorMsg(d.error || 'Kon OneDrive deellink niet openen');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Kon OneDrive deellink niet openen');
    } finally {
      setOpeningShareLink(false);
    }
  };

  const handleSaveCustomFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/onedrive/project/${encodeURIComponent(projectId)}/folder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customPath: folderDraft.trim() }),
    });
    const d = await res.json();
    if (d.success) {
      setEditingFolder(false);
      await loadFiles();
    }
  };

  const filteredFiles = files.filter((f) => {
    if (filterKind === 'all') return true;
    if (filterKind === 'pdf') return f.kind === 'pdf' || f.kind === 'file';
    return f.kind === filterKind;
  });

  const counts = {
    all: files.length,
    image: files.filter((f) => f.kind === 'image').length,
    video: files.filter((f) => f.kind === 'video').length,
    pdf: files.filter((f) => f.kind === 'pdf' || f.kind === 'file').length,
  };

  return (
    <section className="bg-white p-6 md:p-8 rounded-card border border-line space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-card bg-info-soft text-info flex items-center justify-center shrink-0">
            <Cloud size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink">Opleveringen & Bestanden (OneDrive)</h2>
              {configured && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-success-soft text-success">
                  Live gekoppeld
                </span>
              )}
            </div>
            {folderPath ? (
              <p className="text-xs font-medium text-ink-muted mt-0.5 flex items-center gap-1.5">
                <FolderOpen size={12} className="text-info" />
                <span>{viewMode === 'client' ? folderPath.split('/').pop() : folderPath}</span>
              </p>
            ) : (
              <p className="text-xs text-ink-muted mt-0.5">
                {viewMode === 'client' ? 'Hier vindt u de bestanden die Studio Graaf met u deelt.' : "Foto's, video's en PDF's rechtstreeks uit jullie Microsoft OneDrive — 0 MB op de database."}
              </p>
            )}
          </div>
        </div>

        {configured && (
          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'agency' && (
              <Button
                type="button"
                size="sm"
                onClick={() => setIsUploadModalOpen(true)}
                className="gap-1.5"
              >
                <CloudUpload size={14} /> Bestanden uploaden
              </Button>
            )}
            {files.length > 0 && (
              <button
                type="button"
                onClick={handleOpenClientShareFolder}
                disabled={openingShareLink}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-success-soft hover:bg-success-soft text-success border border-success/25 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                title="Opent enkel deze projectmap (alleen-lezen) rechtstreeks op Microsoft OneDrive voor bulk-download"
              >
                <Download size={13} />
                {openingShareLink ? 'Link openen...' : 'Download alles (OneDrive)'}
              </button>
            )}
            {viewMode === 'agency' && folderWebUrl && (
              <a
                href={folderWebUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-info-soft hover:bg-info-soft text-info text-sm font-medium transition-colors"
              >
                <ExternalLink size={13} /> Open in OneDrive
              </a>
            )}
            {viewMode === 'agency' && (
              <button
                type="button"
                onClick={() => setEditingFolder((v) => !v)}
                className="p-2 rounded-control bg-hover hover:bg-line-strong text-ink-muted cursor-pointer"
                title="Aangepast OneDrive mappad kiezen"
              >
                <Settings2 size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={loadFiles}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-hover hover:bg-line-strong text-ink-muted text-sm font-medium cursor-pointer"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Ververs
            </button>
          </div>
        )}
      </div>

      {/* Optional custom folder override for agency */}
      {editingFolder && viewMode === 'agency' && (
        <form onSubmit={handleSaveCustomFolder} className="p-4 rounded-card bg-canvas border border-line space-y-2.5">
          <div className="text-xs font-semibold text-ink">
            Aangepaste OneDrive-map koppelen (optioneel)
          </div>
          <p className="text-xs text-ink-muted">
            Laat leeg voor de automatische map (<code>Studio Graaf Portaal/{clientName}/{projectName}</code>), of vul een bestaand pad op OneDrive in (bv. <code>Klanten/Waterschoot/Oplevering</code>).
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              placeholder="bv. Klanten/Bedrijfsnaam/Media"
              className="flex-1 rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
            />
            <Button type="submit" size="sm">Map koppelen</Button>
            {customPath && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFolderDraft('');
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </form>
      )}

      {/* Not configured state */}
      {configured === false && (
        <div className="p-6 rounded-card bg-canvas border-2 border-dashed border-line text-center space-y-2">
          <Cloud className="w-9 h-9 text-info mx-auto opacity-70" />
          {viewMode === 'agency' ? (
            <>
              <h3 className="text-sm font-semibold text-ink">Koppel één keer jullie Microsoft OneDrive</h3>
              <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
                Ga naar <strong>Instellingen → Profiel → Microsoft OneDrive</strong> en vul jullie Microsoft Entra ID gegevens in. Daarna heeft elk project automatisch zijn eigen OneDrive-map waarin je foto&apos;s, video&apos;s en PDF&apos;s sleept — zowel hier als in Finder/Verkenner.
              </p>
            </>
          ) : (
            <p className="text-xs text-ink-muted">Er zijn momenteel nog geen opleveringen gedeeld voor dit project.</p>
          )}
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div className="p-3.5 rounded-card bg-danger-soft border border-danger/25 text-danger text-xs font-semibold flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter Pills + Content Gallery (right at the top!) */}
      {configured && (
        <div className="space-y-4">
          {files.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: `Alles (${counts.all})` },
                  { id: 'image', label: `Foto's (${counts.image})` },
                  { id: 'video', label: `Video's (${counts.video})` },
                  { id: 'pdf', label: `PDF & Docs (${counts.pdf})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterKind(tab.id as any)}
                    className={`px-3 py-1 rounded-control text-xs font-medium cursor-pointer transition-colors ${
                      filterKind === tab.id
                        ? 'bg-selected text-ink'
                        : 'bg-hover text-ink-muted hover:bg-line-strong'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && files.length === 0 ? (
            <p className="text-xs text-ink-subtle text-center py-6">Bestanden uit OneDrive worden geladen...</p>
          ) : filteredFiles.length === 0 ? (
            <p className="text-xs text-ink-subtle text-center py-6">
              {files.length === 0
                ? 'Nog geen bestanden in deze OneDrive projectmap.'
                : 'Geen bestanden in deze categorie.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {filteredFiles.map((item) => (
                <div
                  key={item.id}
                  className="group rounded-card border border-line bg-white overflow-hidden transition-colors flex flex-col justify-between"
                >
                  {/* Visual Thumbnail / Preview Area */}
                  <div
                    onClick={() => setPreviewItem(item)}
                    className="relative h-40 bg-hover flex items-center justify-center overflow-hidden cursor-pointer"
                  >
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.name}
                        className="w-full h-full object-cover transition-transform duration-300"
                      />
                    ) : item.kind === 'video' ? (
                      <Film size={34} className="text-ink-subtle" />
                    ) : item.kind === 'pdf' ? (
                      <FileText size={34} className="text-danger" />
                    ) : item.kind === 'image' ? (
                      <ImageIcon size={34} className="text-ink-subtle" />
                    ) : (
                      <FileIcon size={34} className="text-ink-subtle" />
                    )}

                    {item.kind === 'video' && (
                      <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                        <div className="w-11 h-11 rounded-full bg-white/90 text-ink flex items-center justify-center">
                          <Play size={18} className="ml-0.5" />
                        </div>
                      </div>
                    )}

                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/60 text-white text-xs font-semibold">
                      {item.kind === 'image' ? 'Foto' : item.kind === 'video' ? 'Video' : item.kind === 'pdf' ? 'PDF' : 'Bestand'}
                    </span>
                  </div>

                  {/* Metadata & Actions */}
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div
                        onClick={() => setPreviewItem(item)}
                        className="text-xs font-semibold text-ink truncate cursor-pointer hover:text-ink"
                        title={item.name}
                      >
                        {item.name}
                      </div>
                      <div className="text-xs text-ink-subtle font-medium mt-0.5">
                        {formatFileSize(item.size)}
                        {item.lastModified
                          ? ` · ${new Date(item.lastModified).toLocaleDateString('nl-BE')}`
                          : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <a
                        href={`${item.streamUrl}&download=1`}
                        target="_blank"
                        rel="noreferrer"
                        download={item.name}
                        className="p-1.5 rounded-control text-ink-subtle hover:text-ink hover:bg-selected transition-colors"
                        title="Downloaden"
                      >
                        <Download size={15} />
                      </a>
                      {viewMode === 'agency' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFile(item)}
                          className="p-1.5 rounded-control text-ink-subtle hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                          title="Verwijderen uit OneDrive"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Upload Pop-up Modal */}
      {isUploadModalOpen && configured && viewMode === 'agency' && (
        <div
          className="fixed inset-0 z-[150] bg-ink/50 flex items-center justify-center p-4"
          onClick={() => setIsUploadModalOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-card shadow-overlay border border-line overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-line flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-ink">Bestanden uploaden naar OneDrive</h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Map: <code>{folderPath}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="p-2 rounded-control bg-hover hover:bg-line-strong text-ink-muted cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <input
                type="file"
                ref={fileInputRef}
                onChange={(e) => {
                  handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
                multiple
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFilesSelected(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'border-2 border-dashed rounded-card p-6 flex flex-col items-center justify-center text-center transition-colors cursor-pointer group',
                  isDragging
                    ? 'border-info bg-info-soft'
                    : 'border-line bg-canvas hover:bg-selected hover:border-info/40'
                )}
              >
                <div className="w-14 h-14 rounded-card bg-white flex items-center justify-center mb-3 transition-transform">
                  <CloudUpload className="text-info" size={26} />
                </div>
                <h4 className="text-ink text-sm font-semibold">
                  Sleep foto&apos;s, video&apos;s of PDF&apos;s hierheen
                </h4>
                <p className="text-ink-muted text-xs mt-1 max-w-sm">
                  Of klik om bestanden te kiezen. Grote 4K-video&apos;s gaan rechtstreeks naar OneDrive zonder databaselimiet.
                </p>
              </div>

              {uploads.length > 0 && (
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {uploads.map((u) => (
                    <div key={u.id} className="p-3 rounded-control bg-canvas border border-line space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink truncate pr-2">{u.name}</span>
                        <span className="font-semibold shrink-0">
                          {u.status === 'done' ? (
                            <span className="text-success inline-flex items-center gap-1">
                              <CheckCircle2 size={13} /> Klaar
                            </span>
                          ) : u.status === 'error' ? (
                            <span className="text-danger">{u.error || 'Fout'}</span>
                          ) : (
                            <span className="text-info">{u.pct}% ({formatFileSize(u.size)})</span>
                          )}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-selected overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            u.status === 'error' ? 'bg-danger' : u.status === 'done' ? 'bg-success' : 'bg-info'
                          }`}
                          style={{ width: `${u.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsUploadModalOpen(false)}>
                  Sluiten
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal for Photos, Videos & PDFs */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[150] bg-ink/50 flex items-center justify-center p-4 md:p-8"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="relative w-full max-w-5xl bg-ink rounded-card overflow-hidden shadow-overlay border border-white/10 flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 text-white">
              <div className="min-w-0">
                <h4 className="text-sm font-semibold truncate">{previewItem.name}</h4>
                <p className="text-xs text-white/60">{formatFileSize(previewItem.size)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`${previewItem.streamUrl}&download=1`}
                  target="_blank"
                  rel="noreferrer"
                  download={previewItem.name}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-accent text-ink text-sm font-medium hover:brightness-95"
                >
                  <Download size={14} /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-2 rounded-control bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto flex items-center justify-center bg-line0 p-4 min-h-[360px]">
              {previewItem.kind === 'image' ? (
                <img
                  src={
                    /\.(heic|heif)$/i.test(previewItem.name) && previewItem.largeThumbnailUrl
                      ? previewItem.largeThumbnailUrl
                      : previewItem.streamUrl
                  }
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (previewItem.largeThumbnailUrl && img.src !== previewItem.largeThumbnailUrl) {
                      img.src = previewItem.largeThumbnailUrl;
                    }
                  }}
                  alt={previewItem.name}
                  className="max-w-full max-h-[72vh] object-contain rounded-card"
                />
              ) : previewItem.kind === 'video' ? (
                <video
                  src={previewItem.streamUrl}
                  controls
                  autoPlay
                  className="max-w-full max-h-[72vh] rounded-card bg-black"
                />
              ) : previewItem.kind === 'pdf' ? (
                <iframe
                  src={previewItem.streamUrl}
                  title={previewItem.name}
                  className="w-full h-[72vh] rounded-card bg-white"
                />
              ) : (
                <div className="text-center text-white space-y-3 py-12">
                  <FileIcon size={48} className="mx-auto text-white/40" />
                  <p className="text-sm font-semibold">{previewItem.name}</p>
                  <a
                    href={`${previewItem.streamUrl}&download=1`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-accent text-ink text-sm font-medium"
                  >
                    <Download size={14} /> Bestand downloaden
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
