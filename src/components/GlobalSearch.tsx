import * as React from 'react';
import { FileText, LayoutGrid, Search, Ticket, Users, X } from 'lucide-react';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { cn } from '../lib/utils';
import { EmptyState, focusRing } from './kit';

export type SearchKind = 'client' | 'project' | 'ticket' | 'quote';

interface SearchItem {
  kind: SearchKind;
  id: string;
  title: string;
  detail: string;
  haystack: string;
}

interface QuoteRow {
  id: string;
  quote_number: string | null;
  title: string | null;
  status: string | null;
  company: string | null;
}

const groups: { kind: SearchKind; label: string; icon: React.ElementType }[] = [
  { kind: 'client', label: 'Klanten', icon: Users },
  { kind: 'project', label: 'Projecten', icon: LayoutGrid },
  { kind: 'ticket', label: 'Tickets', icon: Ticket },
  { kind: 'quote', label: 'Offertes', icon: FileText },
];

const MAX_PER_GROUP = 6;

/** Kleine letters zonder accenten, zodat "geraard" ook "Géraard" vindt. */
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const toItem = (kind: SearchKind, id: string, title: string, details: (string | null | undefined)[]): SearchItem => {
  const detail = details.filter(Boolean).join(' · ');
  return { kind, id, title, detail, haystack: normalize(`${title} ${detail}`) };
};

interface GlobalSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (kind: SearchKind, id: string) => void;
}

export const GlobalSearch = ({ open, onOpenChange, onSelect }: GlobalSearchProps) => {
  const { clients, projects, tickets } = useDatabase();
  const [quotes, setQuotes] = React.useState<QuoteRow[]>([]);
  const [quotesFailed, setQuotesFailed] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      onOpenChange(true);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onOpenChange]);

  React.useEffect(() => {
    if (!open) {
      dialogRef.current?.close();
      return;
    }
    setQuery('');
    setActiveIndex(0);
    dialogRef.current?.showModal();
    supabase
      .from('quotes')
      .select('id, quote_number, title, status, company:full_data->client->>companyName')
      .then(({ data, error }) => {
        setQuotesFailed(Boolean(error));
        if (data) setQuotes(data as QuoteRow[]);
      });
  }, [open]);

  const items = React.useMemo(
    () => [
      ...clients.map((c) => toItem('client', c.id, c.name, [c.industry])),
      ...projects.map((p) => toItem('project', p.id, p.name, [p.client, p.status])),
      ...tickets.map((t) => toItem('ticket', t.id, t.title, [t.client, t.status])),
      ...quotes.map((q) => toItem('quote', q.id, q.title || 'Offerte zonder titel', [q.quote_number, q.company, q.status])),
    ],
    [clients, projects, tickets, quotes]
  );

  const words = normalize(query).split(/\s+/).filter(Boolean);
  const matches = words.length ? items.filter((item) => words.every((word) => item.haystack.includes(word))) : [];
  // De volledige zoekterm weegt zwaarder dan losse woorden; per soort een korte lijst
  const phrase = words.join(' ');
  const score = ({ haystack }: SearchItem) => (haystack.startsWith(phrase) ? 2 : haystack.includes(phrase) ? 1 : 0);
  const results = groups.flatMap(({ kind }) =>
    matches
      .filter((item) => item.kind === kind)
      .sort((a, b) => score(b) - score(a))
      .slice(0, MAX_PER_GROUP)
  );

  React.useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, query]);

  const choose = (item: SearchItem) => {
    onOpenChange(false);
    onSelect(item.kind, item.id);
  };

  const onInputKeyDown = (event: React.KeyboardEvent) => {
    if (!results.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((index) => (index + step + results.length) % results.length);
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      choose(results[activeIndex] || results[0]);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Zoeken"
      onClose={() => onOpenChange(false)}
      onClick={(event) => event.target === dialogRef.current && onOpenChange(false)}
      className="mx-auto mt-4 w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-card border border-line bg-panel p-0 text-ink shadow-overlay backdrop:bg-ink/50 sm:mt-[12vh]"
    >
      <div className="flex items-center gap-2.5 border-b border-line pl-4 pr-2">
        <Search size={18} aria-hidden className="shrink-0 text-ink-subtle" />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-label="Zoek klanten, projecten, tickets en offertes"
          aria-expanded={results.length > 0}
          aria-controls="search-results"
          aria-activedescendant={results[activeIndex] ? `search-result-${activeIndex}` : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onInputKeyDown}
          placeholder="Zoek een klant, project, ticket of offerte"
          autoComplete="off"
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-subtle"
        />
        <button
          type="button"
          aria-label="Zoeken sluiten"
          onClick={() => onOpenChange(false)}
          className={cn('flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-ink-muted hover:bg-hover hover:text-ink', focusRing)}
        >
          <X size={18} aria-hidden />
        </button>
      </div>

      <div ref={listRef} id="search-results" role="listbox" aria-label="Resultaten" className="max-h-[60vh] overflow-y-auto">
        {groups.map(({ kind, label, icon: Icon }) => {
          const group = results.filter((item) => item.kind === kind);
          if (!group.length) return null;
          return (
            <div key={kind} role="group" aria-label={label} className="p-2">
              <p aria-hidden className="px-2 py-1 text-xs font-medium text-ink-subtle">{label}</p>
              {group.map((item) => {
                const index = results.indexOf(item);
                return (
                  <div
                    key={item.id}
                    id={`search-result-${index}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseMove={() => setActiveIndex(index)}
                    onClick={() => choose(item)}
                    className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 py-1.5', index === activeIndex && 'bg-selected')}
                  >
                    <Icon size={16} aria-hidden className="shrink-0 text-ink-muted" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      {item.detail && <span className="block truncate text-xs text-ink-muted">{item.detail}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {words.length > 0 && !results.length && <EmptyState>Niets gevonden voor “{query.trim()}”.</EmptyState>}
      {quotesFailed && <p role="alert" className="border-t border-line px-4 py-3 text-xs text-danger">Offertes konden niet geladen worden.</p>}
    </dialog>
  );
};
