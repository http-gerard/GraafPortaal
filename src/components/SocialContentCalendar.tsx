import * as React from 'react';
import {
  Calendar as CalendarIcon,
  List,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  MessageSquare,
  AlertCircle,
  Settings2,
  X,
  Send,
  Clock,
  Image as ImageIcon,
  Check,
  Edit3,
} from 'lucide-react';
import { Card, Button } from './UI';
import { cn } from '../lib/utils';

export interface BufferChannel {
  id: string;
  name: string;
  displayName?: string;
  service: string;
  avatar?: string;
}

export interface BufferPostComment {
  id: string;
  author: string;
  authorRole: 'client' | 'agency';
  text: string;
  createdAt: string;
}

export interface BufferPostItem {
  id: string;
  text: string;
  bufferStatus: string; // 'scheduled' | 'sent' | 'draft'
  dueAt: string | null;
  createdAt: string | null;
  channelId: string;
  channelName: string;
  channelService: string;
  channelAvatar?: string;
  assets: {
    id?: string;
    mimeType?: string;
    source?: string;
    thumbnail?: string;
    type?: string;
  }[];
  reviewStatus: 'pending' | 'approved' | 'changes_requested';
  reviewUpdatedBy?: string | null;
  reviewUpdatedAt?: string | null;
  comments: BufferPostComment[];
  reviewKey?: string;
}

interface SocialContentCalendarProps {
  clientId: string;
  clientName: string;
  mode: 'agency' | 'client';
  currentUserName?: string;
}

const DUTCH_MONTHS = [
  'Januari',
  'Februari',
  'Maart',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Augustus',
  'September',
  'Oktober',
  'November',
  'December',
];

const DUTCH_DAYS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];

const SERVICE_META: Record<string, { short: string; label: string; badgeClass: string }> = {
  instagram: { short: 'IG', label: 'Instagram', badgeClass: 'bg-danger-soft text-danger border-danger/25' },
  facebook: { short: 'FB', label: 'Facebook', badgeClass: 'bg-info-soft text-info border-info/25' },
  linkedin: { short: 'IN', label: 'LinkedIn', badgeClass: 'bg-info-soft text-info border-info/25' },
  tiktok: { short: 'TT', label: 'TikTok', badgeClass: 'bg-ink text-white border-white/15' },
  twitter: { short: 'X', label: 'X / Twitter', badgeClass: 'bg-selected text-ink border-line-strong' },
  pinterest: { short: 'PI', label: 'Pinterest', badgeClass: 'bg-danger-soft text-danger border-danger/25' },
  youtube: { short: 'YT', label: 'YouTube', badgeClass: 'bg-danger-soft text-danger border-danger/25' },
  threads: { short: 'TH', label: 'Threads', badgeClass: 'bg-hover text-ink border-line' },
};

function getServiceMeta(service?: string) {
  const key = (service || '').toLowerCase();
  return SERVICE_META[key] || { short: (service || 'SM').slice(0, 2).toUpperCase(), label: service || 'Social', badgeClass: 'bg-hover text-ink-muted border-line' };
}

function getReviewBadge(post: BufferPostItem) {
  if (post.bufferStatus === 'sent') {
    return {
      label: 'Gepubliceerd',
      pillClass: 'bg-hover text-ink-muted border-line',
      dotClass: 'bg-ink-subtle',
      cardBorder: 'border-line bg-canvas',
    };
  }
  if (post.reviewStatus === 'approved') {
    return {
      label: 'Goedgekeurd',
      pillClass: 'bg-success-soft text-success border-success/25',
      dotClass: 'bg-success',
      cardBorder: 'border-success/25 bg-success-soft',
    };
  }
  if (post.reviewStatus === 'changes_requested') {
    return {
      label: 'Aanpassing gevraagd',
      pillClass: 'bg-warning-soft text-warning border-warning/25',
      dotClass: 'bg-warning',
      cardBorder: 'border-warning/25 bg-warning-soft',
    };
  }
  return {
    label: 'Te bekijken',
    pillClass: 'bg-selected text-ink border-line-strong',
    dotClass: 'bg-ink',
    cardBorder: 'border-line-strong bg-white',
  };
}

function formatDateTime(iso: string | null) {
  if (!iso) return 'Nog in te plannen';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('nl-BE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTimeOnly(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
}

function toDateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const SocialContentCalendar: React.FC<SocialContentCalendarProps> = ({
  clientId,
  clientName,
  mode,
  currentUserName,
}) => {
  const [configured, setConfigured] = React.useState<boolean>(true);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);
  const [posts, setPosts] = React.useState<BufferPostItem[]>([]);
  const [linkedChannelIds, setLinkedChannelIds] = React.useState<string[]>([]);
  const [linkedChannels, setLinkedChannels] = React.useState<BufferChannel[]>([]);

  // Agency channel-picker state
  const [channelPickerOpen, setChannelPickerOpen] = React.useState(false);
  const [allChannels, setAllChannels] = React.useState<BufferChannel[]>([]);
  const [draftChannelIds, setDraftChannelIds] = React.useState<string[]>([]);
  const [savingChannels, setSavingChannels] = React.useState(false);

  // View & Month state
  const [viewMode, setViewMode] = React.useState<'calendar' | 'list'>('calendar');
  const [currentMonth, setCurrentMonth] = React.useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Post Detail Modal
  const [selectedPost, setSelectedPost] = React.useState<BufferPostItem | null>(null);
  const [commentInput, setCommentInput] = React.useState('');
  const [submittingReview, setSubmittingReview] = React.useState(false);
  const commentInputRef = React.useRef<HTMLTextAreaElement | null>(null);

  const loadPosts = React.useCallback(async () => {
    if (!clientId) return;
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/buffer/client/${encodeURIComponent(clientId)}/posts`);
      const d = await r.json();
      setConfigured(Boolean(d.configured));
      setLinkedChannelIds(Array.isArray(d.channelIds) ? d.channelIds : []);
      setLinkedChannels(Array.isArray(d.channels) ? d.channels : []);
      if (d.error) setError(d.error);
      const nextPosts: BufferPostItem[] = Array.isArray(d.posts) ? d.posts : [];
      setPosts(nextPosts);
      setSelectedPost((prev) => (prev ? nextPosts.find((p) => p.id === prev.id) || prev : null));
    } catch (err: any) {
      setError(err?.message || 'Kon contentkalender niet laden.');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  React.useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const openChannelPicker = async () => {
    setChannelPickerOpen(true);
    setDraftChannelIds(linkedChannelIds);
    try {
      const r = await fetch('/api/buffer/channels');
      const d = await r.json();
      if (Array.isArray(d.channels)) setAllChannels(d.channels);
    } catch {
      // ignore
    }
  };

  const handleSaveChannels = async () => {
    setSavingChannels(true);
    try {
      await fetch(`/api/buffer/client/${encodeURIComponent(clientId)}/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelIds: draftChannelIds }),
      });
      setChannelPickerOpen(false);
      await loadPosts();
    } finally {
      setSavingChannels(false);
    }
  };

  const handleSubmitReview = async (
    postId: string,
    status?: 'pending' | 'approved' | 'changes_requested',
    commentText?: string
  ) => {
    setSubmittingReview(true);
    try {
      const author = currentUserName || (mode === 'agency' ? 'Studio Graaf' : clientName);
      const r = await fetch(`/api/buffer/post/${encodeURIComponent(postId)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          commentText: commentText?.trim() || undefined,
          author,
          authorRole: mode,
          reviewKey: posts.find((p) => p.id === postId)?.reviewKey,
        }),
      });
      const d = await r.json();
      if (d?.success && d.review) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  reviewStatus: d.review.status,
                  reviewUpdatedBy: d.review.updatedBy,
                  reviewUpdatedAt: d.review.updatedAt,
                  comments: d.review.comments,
                }
              : p
          )
        );
        setSelectedPost((prev) =>
          prev && prev.id === postId
            ? {
                ...prev,
                reviewStatus: d.review.status,
                reviewUpdatedBy: d.review.updatedBy,
                reviewUpdatedAt: d.review.updatedAt,
                comments: d.review.comments,
              }
            : prev
        );
        if (commentText?.trim()) setCommentInput('');
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  // Group posts by YYYY-MM-DD
  const postsByDate = React.useMemo(() => {
    const map = new Map<string, BufferPostItem[]>();
    posts.forEach((p) => {
      if (!p.dueAt) return;
      const d = new Date(p.dueAt);
      if (Number.isNaN(d.getTime())) return;
      const key = toDateKey(d);
      const arr = map.get(key) || [];
      arr.push(p);
      map.set(key, arr);
    });
    return map;
  }, [posts]);

  // Build calendar cells (Mon -> Sun)
  const calendarDays = React.useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const startDate = new Date(year, month, 1 - startOffset);
    const cells: Date[] = [];
    for (let i = 0; i < 42; i++) {
      cells.push(new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i));
    }
    return cells;
  }, [currentMonth]);

  const counts = React.useMemo(() => {
    let pending = 0;
    let approved = 0;
    let changes = 0;
    let sent = 0;
    posts.forEach((p) => {
      if (p.bufferStatus === 'sent') sent++;
      else if (p.reviewStatus === 'approved') approved++;
      else if (p.reviewStatus === 'changes_requested') changes++;
      else pending++;
    });
    return { pending, approved, changes, sent };
  }, [posts]);

  const todayKey = toDateKey(new Date());

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <Card className="p-5 border-none space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-ink flex items-center gap-2">
              <CalendarIcon size={18} className="text-ink" />
              <span>Social Media Contentkalender</span>
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              {mode === 'client'
                ? 'Klik op een ingeplande post om het beeld en de tekst te bekijken, goed te keuren of een opmerking te plaatsen.'
                : 'Ingeplande posts worden live uit Buffer opgehaald. Klanten kunnen hier goedkeuren of aanpassingen vragen.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'agency' && configured && (
              <Button variant="secondary" onClick={openChannelPicker} className="gap-1.5 text-xs py-2 px-3.5">
                <Settings2 size={14} className="text-ink" />
                <span>Buffer-kanalen ({linkedChannelIds.length})</span>
              </Button>
            )}

            <div className="flex bg-hover p-1 rounded-control">
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={cn(
                  'px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium flex items-center gap-1.5 transition-colors cursor-pointer',
                  viewMode === 'calendar' ? 'bg-selected text-ink' : 'text-ink-muted hover:text-ink'
                )}
              >
                <CalendarIcon size={13} />
                <span>Kalender</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={cn(
                  'px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium flex items-center gap-1.5 transition-colors cursor-pointer',
                  viewMode === 'list' ? 'bg-selected text-ink' : 'text-ink-muted hover:text-ink'
                )}
              >
                <List size={13} />
                <span>Lijst</span>
              </button>
            </div>

            <button
              type="button"
              onClick={loadPosts}
              disabled={loading}
              className="p-2 rounded-control bg-hover hover:bg-line-strong text-ink-muted transition-colors cursor-pointer"
              title="Vernieuw vanuit Buffer"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* Linked Channels & Status Summary */}
        {linkedChannels.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line">
            <div className="flex flex-wrap items-center gap-2">
              {linkedChannels.map((ch) => {
                const sm = getServiceMeta(ch.service);
                return (
                  <span
                    key={ch.id}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border',
                      sm.badgeClass
                    )}
                  >
                    <span>{sm.short}</span>
                    <span>{ch.displayName || ch.name}</span>
                  </span>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="px-2.5 py-1 rounded-md bg-selected text-ink">
                {counts.pending} te bekijken
              </span>
              <span className="px-2.5 py-1 rounded-md bg-warning-soft text-warning border border-warning/25">
                {counts.changes} aanpassing
              </span>
              <span className="px-2.5 py-1 rounded-md bg-success-soft text-success border border-success/25">
                {counts.approved} goedgekeurd
              </span>
              <span className="px-2.5 py-1 rounded-md bg-hover text-ink-muted">
                {counts.sent} gepubliceerd
              </span>
            </div>
          </div>
        )}
      </Card>

      {/* Channel Picker Drawer (Agency only) */}
      {channelPickerOpen && mode === 'agency' && (
        <Card className="p-5 border border-line-strong bg-hover space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-ink">Koppel Buffer-kanalen voor {clientName}</h4>
              <p className="text-xs text-ink-muted">Vink de social media kanalen aan die bij deze klant horen.</p>
            </div>
            <button
              type="button"
              onClick={() => setChannelPickerOpen(false)}
              className="p-1.5 rounded-control hover:bg-white text-ink-muted cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {allChannels.length === 0 ? (
            <p className="text-xs text-ink-muted">Geen kanalen gevonden in je Buffer-account.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {allChannels.map((ch) => {
                const checked = draftChannelIds.includes(ch.id);
                const sm = getServiceMeta(ch.service);
                return (
                  <label
                    key={ch.id}
                    className={cn(
                      'flex items-center gap-3 p-3 rounded-control border cursor-pointer transition-colors bg-white',
                      checked ? 'border-ink ring-2 ring-ink/15' : 'border-line hover:border-line-strong'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setDraftChannelIds((prev) =>
                          prev.includes(ch.id) ? prev.filter((id) => id !== ch.id) : [...prev, ch.id]
                        )
                      }
                      className="rounded-control border-line-strong text-ink"
                    />
                    <span className={cn('px-2 py-0.5 rounded-md text-xs font-semibold border', sm.badgeClass)}>
                      {sm.short}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-ink truncate">{ch.displayName || ch.name}</div>
                      <div className="text-xs text-ink-subtle">{sm.label}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setChannelPickerOpen(false)} className="text-xs py-2 px-4">
              Annuleren
            </Button>
            <Button onClick={handleSaveChannels} disabled={savingChannels} className="text-xs py-2 px-4">
              {savingChannels ? 'Opslaan...' : 'Kanalen opslaan'}
            </Button>
          </div>
        </Card>
      )}

      {/* Not configured / No channels states */}
      {!loading && !configured && (
        <Card className="p-6 text-center border-none space-y-2">
          <AlertCircle size={28} className="mx-auto text-warning" />
          <h4 className="text-sm font-semibold text-ink">Buffer is nog niet gekoppeld</h4>
          <p className="text-xs text-ink-muted max-w-md mx-auto">
            {mode === 'agency'
              ? 'Ga naar Instellingen en plak je Buffer API Key om automatisch ingeplande posts per klant te tonen.'
              : 'De contentkalender is momenteel nog niet geactiveerd door Studio Graaf.'}
          </p>
        </Card>
      )}

      {!loading && configured && linkedChannelIds.length === 0 && (
        <Card className="p-6 text-center border-none space-y-3">
          <CalendarIcon size={28} className="mx-auto text-ink" />
          <h4 className="text-sm font-semibold text-ink">
            {mode === 'agency' ? `Nog geen Buffer-kanalen gekoppeld aan ${clientName}` : 'Nog geen ingeplande content'}
          </h4>
          <p className="text-xs text-ink-muted max-w-md mx-auto">
            {mode === 'agency'
              ? 'Klik op "Buffer-kanalen" hierboven om Instagram, Facebook of LinkedIn voor deze klant aan te vinken.'
              : 'Zodra Studio Graaf nieuwe social media posts inplant, verschijnen ze hier ter goedkeuring.'}
          </p>
          {mode === 'agency' && (
            <Button onClick={openChannelPicker} className="gap-1.5 text-xs py-2 px-4 mx-auto">
              <Settings2 size={14} />
              <span>Buffer-kanalen koppelen</span>
            </Button>
          )}
        </Card>
      )}

      {error && (
        <div className="p-4 rounded-card bg-danger-soft border border-danger/25 text-xs font-semibold text-danger flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* CALENDAR VIEW */}
      {configured && linkedChannelIds.length > 0 && viewMode === 'calendar' && (
        <Card className="p-5 border-none space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))}
                className="p-2 rounded-control bg-hover hover:bg-line-strong text-ink-muted cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <h4 className="text-base font-semibold text-ink min-w-[160px] text-center">
                {DUTCH_MONTHS[currentMonth.getMonth()]} {currentMonth.getFullYear()}
              </h4>
              <button
                type="button"
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
                className="p-2 rounded-control bg-hover hover:bg-line-strong text-ink-muted cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
              }}
              className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium text-ink-muted bg-hover hover:bg-line-strong cursor-pointer"
            >
              Vandaag
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {DUTCH_DAYS.map((day) => (
              <div key={day} className="text-xs font-semibold text-ink-subtle py-1.5">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((dateObj) => {
              const key = toDateKey(dateObj);
              const isCurrentMonth = dateObj.getMonth() === currentMonth.getMonth();
              const isToday = key === todayKey;
              const dayPosts = postsByDate.get(key) || [];

              return (
                <div
                  key={key}
                  className={cn(
                    'min-h-[115px] rounded-card border p-2 flex flex-col gap-1.5 transition-colors',
                    isCurrentMonth ? 'bg-white border-line' : 'bg-canvas border-line opacity-60',
                    isToday && 'ring-2 ring-ink/15 border-line-strong'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'text-xs font-semibold w-6 h-6 rounded-full flex items-center justify-center',
                        isToday ? 'bg-selected text-ink' : 'text-ink-muted'
                      )}
                    >
                      {dateObj.getDate()}
                    </span>
                    {dayPosts.length > 0 && (
                      <span className="text-xs font-semibold text-ink-subtle">{dayPosts.length}</span>
                    )}
                  </div>

                  <div className="space-y-1 overflow-y-auto max-h-[120px]">
                    {dayPosts.map((post) => {
                      const sm = getServiceMeta(post.channelService);
                      const rb = getReviewBadge(post);
                      const thumb = post.assets?.[0]?.thumbnail || post.assets?.[0]?.source;
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => {
                            setSelectedPost(post);
                            setCommentInput('');
                          }}
                          className={cn(
                            'w-full text-left p-1.5 rounded-control border transition-colors cursor-pointer space-y-1',
                            rb.cardBorder
                          )}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className={cn('px-1.5 py-0.2 rounded-md text-xs font-semibold border', sm.badgeClass)}>
                              {sm.short}
                            </span>
                            <span className="text-xs font-semibold text-ink-subtle">{formatTimeOnly(post.dueAt)}</span>
                            <span className={cn('w-2 h-2 rounded-full shrink-0', rb.dotClass)} title={rb.label} />
                          </div>
                          {thumb && (
                            <img
                              src={thumb}
                              alt=""
                              className="w-full h-11 object-cover rounded-control border border-line"
                            />
                          )}
                          <p className="text-xs font-semibold text-ink-muted line-clamp-2 leading-snug">
                            {post.text || '(Geen tekst)'}
                          </p>
                          {post.comments.length > 0 && (
                            <div className="flex items-center gap-1 text-xs font-semibold text-ink-subtle">
                              <MessageSquare size={9} />
                              <span>{post.comments.length}</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* LIST VIEW */}
      {configured && linkedChannelIds.length > 0 && viewMode === 'list' && (
        <div className="space-y-3">
          {posts.length === 0 ? (
            <Card className="p-6 text-center border-none text-xs text-ink-muted">
              Geen ingeplande of recente posts gevonden in Buffer voor deze kanalen.
            </Card>
          ) : (
            posts.map((post) => {
              const sm = getServiceMeta(post.channelService);
              const rb = getReviewBadge(post);
              const thumb = post.assets?.[0]?.thumbnail || post.assets?.[0]?.source;
              return (
                <Card
                  key={post.id}
                  onClick={() => {
                    setSelectedPost(post);
                    setCommentInput('');
                  }}
                  className="p-4 border-none transition-colors cursor-pointer flex flex-col sm:flex-row items-start gap-4"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt=""
                      className="w-full sm:w-28 h-28 object-cover rounded-card border border-line shrink-0"
                    />
                  ) : (
                    <div className="w-full sm:w-28 h-28 rounded-card bg-hover flex items-center justify-center text-ink-subtle shrink-0">
                      <ImageIcon size={24} />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('px-2 py-0.5 rounded-md text-xs font-semibold border', sm.badgeClass)}>
                        {sm.label} · {post.channelName}
                      </span>
                      <span className={cn('px-2.5 py-0.5 rounded-md text-xs font-semibold border', rb.pillClass)}>
                        {rb.label}
                      </span>
                      <span className="text-xs font-semibold text-ink-subtle flex items-center gap-1 ml-auto">
                        <Clock size={12} />
                        {formatDateTime(post.dueAt)}
                      </span>
                    </div>
                    <p className="text-sm text-ink-muted whitespace-pre-line line-clamp-3">{post.text || '(Geen tekst)'}</p>
                    <div className="flex items-center gap-4 text-xs font-semibold text-ink-subtle pt-1">
                      <span className="flex items-center gap-1">
                        <MessageSquare size={12} />
                        {post.comments.length} opmerking{post.comments.length === 1 ? '' : 'en'}
                      </span>
                      <span className="text-ink">Klik om te bekijken / goed te keuren →</span>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* POST PREVIEW & FEEDBACK MODAL */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-[120] bg-ink/50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedPost(null)}
        >
          <div
            className="w-full max-w-4xl bg-white rounded-card shadow-overlay border border-line overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 bg-canvas border-b border-line flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                {(() => {
                  const sm = getServiceMeta(selectedPost.channelService);
                  const rb = getReviewBadge(selectedPost);
                  return (
                    <>
                      <span className={cn('px-2.5 py-1 rounded-md text-xs font-semibold border', sm.badgeClass)}>
                        {sm.label} · {selectedPost.channelName}
                      </span>
                      <span className={cn('px-2.5 py-1 rounded-md text-xs font-semibold border', rb.pillClass)}>
                        {rb.label}
                      </span>
                      <span className="text-xs font-semibold text-ink-muted flex items-center gap-1">
                        <Clock size={13} />
                        {formatDateTime(selectedPost.dueAt)}
                      </span>
                    </>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="p-2 rounded-control text-ink-subtle hover:text-ink-muted hover:bg-line-strong cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-line max-h-[80vh] overflow-y-auto">
              {/* Left: Post Preview */}
              <div className="md:col-span-7 p-6 space-y-4">
                {selectedPost.assets && selectedPost.assets.length > 0 && (
                  <div className="space-y-2">
                    {selectedPost.assets.map((asset, idx) => {
                      const url = asset.source || asset.thumbnail;
                      if (!url) return null;
                      const isVideo = (asset.mimeType || '').startsWith('video/') || asset.type === 'video';
                      return isVideo ? (
                        <video
                          key={asset.id || idx}
                          src={url}
                          poster={asset.thumbnail}
                          controls
                          className="w-full max-h-[360px] rounded-card bg-black object-contain"
                        />
                      ) : (
                        <img
                          key={asset.id || idx}
                          src={url}
                          alt="Post media"
                          className="w-full max-h-[360px] rounded-card object-cover border border-line"
                        />
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-ink-subtle">
                    Bijschrift / Tekst
                  </span>
                  <div className="p-4 rounded-card bg-canvas border border-line text-sm text-ink whitespace-pre-wrap leading-relaxed">
                    {selectedPost.text || '(Geen tekst bij deze post)'}
                  </div>
                </div>
              </div>

              {/* Right: Approval & Comments */}
              <div className="md:col-span-5 p-6 flex flex-col justify-between gap-5 bg-canvas">
                <div className="space-y-4">
                  {/* Approval Action Buttons */}
                  {selectedPost.bufferStatus !== 'sent' && (
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-ink-subtle block">
                        Goedkeuring
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={submittingReview}
                          onClick={() => handleSubmitReview(selectedPost.id, 'approved')}
                          className={cn(
                            'min-h-11 py-1.5 sm:min-h-9 px-3.5 rounded-control text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer border',
                            selectedPost.reviewStatus === 'approved'
                              ? 'bg-success text-white border-success'
                              : 'bg-white text-success border-success/25 hover:bg-success-soft'
                          )}
                        >
                          <Check size={15} />
                          <span>Goedkeuren</span>
                        </button>
                        <button
                          type="button"
                          disabled={submittingReview}
                          onClick={() => {
                            if (commentInput.trim()) {
                              handleSubmitReview(selectedPost.id, 'changes_requested', commentInput);
                            } else {
                              handleSubmitReview(selectedPost.id, 'changes_requested');
                              commentInputRef.current?.focus();
                            }
                          }}
                          className={cn(
                            'min-h-11 py-1.5 sm:min-h-9 px-3.5 rounded-control text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer border',
                            selectedPost.reviewStatus === 'changes_requested'
                              ? 'bg-warning text-white border-warning'
                              : 'bg-white text-warning border-warning/25 hover:bg-warning-soft'
                          )}
                        >
                          <Edit3 size={14} />
                          <span>Aanpassing vragen</span>
                        </button>
                      </div>
                      {selectedPost.reviewUpdatedBy && (
                        <p className="text-xs text-ink-subtle">
                          Laatst bijgewerkt door <span className="font-semibold text-ink-muted">{selectedPost.reviewUpdatedBy}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Comments Thread */}
                  <div className="space-y-2.5">
                    <span className="text-xs font-semibold text-ink-subtle flex items-center gap-1.5">
                      <MessageSquare size={11} />
                      Opmerkingen ({selectedPost.comments.length})
                    </span>

                    <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                      {selectedPost.comments.length === 0 ? (
                        <p className="text-xs text-ink-subtle py-2">
                          Nog geen opmerkingen. Geef gerust feedback of tekstsuggesties hieronder.
                        </p>
                      ) : (
                        selectedPost.comments.map((c) => (
                          <div
                            key={c.id}
                            className={cn(
                              'p-3 rounded-card text-xs space-y-1 border',
                              c.authorRole === 'agency'
                                ? 'bg-selected border-line-strong text-ink'
                                : 'bg-white border-line text-ink'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink">{c.author}</span>
                              <span className="text-xs text-ink-subtle">{formatDateTime(c.createdAt)}</span>
                            </div>
                            <p className="whitespace-pre-wrap leading-relaxed">{c.text}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Add Comment Box */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!commentInput.trim()) return;
                    handleSubmitReview(selectedPost.id, undefined, commentInput);
                  }}
                  className="space-y-2 pt-3 border-t border-line"
                >
                  <textarea
                    ref={commentInputRef}
                    rows={3}
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Typ een opmerking of gewenste aanpassing..."
                    className="w-full rounded-control p-3 text-sm text-ink resize-none border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={submittingReview || !commentInput.trim()}
                      className="gap-1.5 text-xs py-2 px-4"
                    >
                      <Send size={13} />
                      <span>Plaats opmerking</span>
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
