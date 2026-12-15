import * as React from 'react';
import { formatDate } from '../lib/utils';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Palmtree,
  Calendar as CalendarIcon,
  Edit3,
  Save,
  AlertCircle,
} from 'lucide-react';
import { Card, Button } from './UI';
import { LeaveEntry, fetchPortalState } from '../lib/portalApi';
import { useDatabase } from '../contexts/DatabaseContext';

const DAYS_NL = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];
const DEFAULT_YEARLY_LEAVE = 26;

function countWeekdaysInYear(
  startStr: string,
  endStr: string,
  dayPart: LeaveEntry['dayPart'],
  filterYear?: number
): number {
  const s = new Date(startStr + 'T00:00:00');
  const e = new Date((endStr || startStr) + 'T00:00:00');
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 0;
  let count = 0;
  const cur = new Date(s);
  while (cur <= e) {
    const dow = cur.getDay();
    const matchesYear = filterYear === undefined || cur.getFullYear() === filterYear;
    if (dow !== 0 && dow !== 6 && matchesYear) count += 1;
    cur.setDate(cur.getDate() + 1);
  }
  if (dayPart !== 'Volledige dag' && count > 0) return count * 0.5;
  return count;
}

function getDateRange(startStr: string, endStr: string): string[] {
  const out: string[] = [];
  const s = new Date(startStr + 'T00:00:00Z');
  const e = new Date((endStr || startStr) + 'T00:00:00Z');
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return out;
  const cur = new Date(s.getTime());
  let guard = 0;
  while (cur <= e && guard < 366) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }
  return out;
}

const fmtDays = (n: number) => `${Number(n.toFixed(1)).toString().replace('.', ',')}d`;

export const LeaveCalendar: React.FC = () => {
  const { teamMembers } = useDatabase();
  const people = React.useMemo(() => {
    const names = teamMembers.map((t) => t.name).filter(Boolean);
    return names.length > 0 ? names : ['Gérard', 'Warre'];
  }, [teamMembers]);

  const [entries, setEntries] = React.useState<LeaveEntry[]>([]);
  const [allowances, setAllowances] = React.useState<Record<string, number>>({});
  const [editingAllowances, setEditingAllowances] = React.useState(false);
  const [allowanceDrafts, setAllowanceDrafts] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);

  const [viewDate, setViewDate] = React.useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const [person, setPerson] = React.useState('Gérard');
  const [startDate, setStartDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [dayPart, setDayPart] = React.useState<LeaveEntry['dayPart']>('Volledige dag');
  const [note, setNote] = React.useState('');

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  React.useEffect(() => {
    if (people.length > 0 && !people.includes(person)) setPerson(people[0]);
  }, [people]);

  React.useEffect(() => {
    fetchPortalState()
      .then((s) => {
        setEntries((s.leaveEntries || []).filter((e) => e.type === 'Verlof' || !e.type));
        setAllowances(s.leaveAllowances || {});
      })
      .catch(console.error);
  }, []);

  // Per-year allowance lookup: elk nieuw jaar start standaard weer op 26 dagen!
  const getAllowanceFor = (personName: string, targetYear: number): number => {
    const yearKey = `${targetYear}:${personName}`;
    if (allowances[yearKey] !== undefined) return Number(allowances[yearKey]);
    return DEFAULT_YEARLY_LEAVE;
  };

  const handleSaveAllowances = async () => {
    const parsed: Record<string, number> = { ...allowances };
    for (const p of people) {
      parsed[`${year}:${p}`] = Math.max(
        0,
        Number(String(allowanceDrafts[p] ?? DEFAULT_YEARLY_LEAVE).replace(',', '.')) || 0
      );
    }
    const res = await fetch('/api/portal/leave/allowances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowances: parsed }),
    });
    const data = await res.json();
    if (data.success) {
      setAllowances(data.leaveAllowances || parsed);
      setEditingAllowances(false);
    }
  };

  // Client-side overlap check (max 1 dag per persoon per datum!)
  const validateOverlap = (p: string, sDate: string, eDate: string, part: LeaveEntry['dayPart']): string | null => {
    const days = getDateRange(sDate, eDate && eDate >= sDate ? eDate : sDate);
    const personEntries = entries.filter((e) => e.person === p);

    for (const iso of days) {
      const ov = personEntries.filter((l) => iso >= l.startDate && iso <= (l.endDate || l.startDate));
      const hasFull = ov.some((l) => l.dayPart === 'Volledige dag');
      const hasVm = ov.some((l) => l.dayPart === 'Voormiddag');
      const hasNm = ov.some((l) => l.dayPart === 'Namiddag');

      if (hasFull || (hasVm && hasNm)) {
        return `${p} heeft op ${iso} al een volledige dag (1,0d) verlof staan. Je kan maximaal 1 dag verlof op 1 dag nemen.`;
      }
      if (part === 'Volledige dag' && (hasVm || hasNm)) {
        return `${p} heeft op ${iso} al ${hasVm ? 'Voormiddag (VM)' : 'Namiddag (NM)'} verlof staan. Kies enkel ${hasVm ? 'Namiddag (NM)' : 'Voormiddag (VM)'} om op 1 dag uit te komen.`;
      }
      if (part === 'Voormiddag' && hasVm) {
        return `${p} heeft op ${iso} al Voormiddag (VM) verlof gepland.`;
      }
      if (part === 'Namiddag' && hasNm) {
        return `${p} heeft op ${iso} al Namiddag (NM) verlof gepland.`;
      }
    }
    return null;
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!startDate) return;

    const finalEnd = endDate && endDate >= startDate ? endDate : startDate;
    const localErr = validateOverlap(person, startDate, finalEnd, dayPart);
    if (localErr) {
      setFormError(localErr);
      return;
    }

    const res = await fetch('/api/portal/leave', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        person,
        type: 'Verlof',
        startDate,
        endDate: finalEnd,
        dayPart,
        note: note.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      setFormError(data.error || 'Kon verlof niet opslaan.');
      return;
    }
    setEntries((data.entries || []).filter((it: LeaveEntry) => it.type === 'Verlof' || !it.type));
    setNote('');
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/portal/leave/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) setEntries((data.entries || []).filter((it: LeaveEntry) => it.type === 'Verlof' || !it.type));
  };

  const monthName = viewDate.toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' });
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7;

  const cells: (number | null)[] = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const getEntriesForDay = (day: number) => {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return entries.filter((e) => iso >= e.startDate && iso <= (e.endDate || e.startDate));
  };

  const yearSummary = people.map((p) => {
    const startSaldo = getAllowanceFor(p, year);
    const opgenomen = entries
      .filter((e) => e.person === p)
      .reduce((sum, e) => sum + countWeekdaysInYear(e.startDate, e.endDate, e.dayPart, year), 0);
    const resterend = Math.round((startSaldo - opgenomen) * 10) / 10;
    const pct = startSaldo > 0 ? Math.min(100, Math.max(0, (opgenomen / startSaldo) * 100)) : 0;
    return { person: p, startSaldo, opgenomen, resterend, pct };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-ink">Verlofkalender {year}</h2>
          <p className="text-sm text-ink-muted mt-1">Teamplanning en verlofsaldo, elk jaar opnieuw 26 dagen.</p>
        </div>

        {!editingAllowances ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const drafts: Record<string, string> = {};
              for (const p of people) drafts[p] = String(getAllowanceFor(p, year));
              setAllowanceDrafts(drafts);
              setEditingAllowances(true);
            }}
            className="gap-1.5"
          >
            <Edit3 size={14} /> Startsaldo {year} aanpassen
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 bg-white p-2.5 rounded-card border border-line">
            {people.map((p) => (
              <div key={p} className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-ink-muted">{p} ({year}):</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={allowanceDrafts[p] ?? String(DEFAULT_YEARLY_LEAVE)}
                  onChange={(e) => setAllowanceDrafts((prev) => ({ ...prev, [p]: e.target.value }))}
                  className="w-20 rounded-control px-2 py-1 border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
                <span className="text-xs text-ink-subtle">dagen</span>
              </div>
            ))}
            <Button size="sm" onClick={handleSaveAllowances} className="gap-1">
              <Save size={13} /> Opslaan
            </Button>
          </div>
        )}
      </div>

      {/* Countdown verlofsaldo per persoon (reset automatisch elk nieuw jaar op 26!) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {yearSummary.map((s) => (
          <Card key={s.person} className="p-6 space-y-4 border border-line">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Palmtree size={16} className="text-success" />
                  <span className="text-base font-semibold text-ink">{s.person}</span>
                </div>
                <div className="text-xs text-ink-subtle font-semibold mt-0.5">
                  Verlofsaldo {year} · Start: {fmtDays(s.startSaldo)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-semibold text-ink-subtle">Nog over</div>
                <div className={`text-2xl font-semibold ${s.resterend < 0 ? 'text-danger' : 'text-success'}`}>
                  {fmtDays(s.resterend)}
                </div>
              </div>
            </div>

            <div className="w-full h-2.5 bg-hover rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  s.resterend < 0 ? 'bg-danger' : 'bg-accent'
                }`}
                style={{ width: `${s.pct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
              <span>Startsaldo {year}: <strong className="text-ink">{fmtDays(s.startSaldo)}</strong></span>
              <span>Opgenomen: <strong className="text-ink">{fmtDays(s.opgenomen)}</strong></span>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
        {/* Monthly Calendar Grid */}
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-ink capitalize flex items-center gap-2">
              <CalendarIcon size={18} className="text-ink" />
              {monthName}
            </h3>

            {/* Legend so VM / NM / Dag are immediately clear */}
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="px-2 py-0.5 rounded-md bg-success-soft text-success border border-success/25">Dag</span>
              <span className="px-2 py-0.5 rounded-md bg-info-soft text-info border border-info/25">VM (Voormiddag)</span>
              <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning border border-warning/25">NM (Namiddag)</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setViewDate(new Date(year, month - 1, 1))}
                className="p-2 rounded-control bg-hover hover:bg-line-strong cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => {
                  const now = new Date();
                  setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
                className="px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control bg-hover hover:bg-line-strong text-sm font-medium cursor-pointer"
              >
                Vandaag
              </button>
              <button
                onClick={() => setViewDate(new Date(year, month + 1, 1))}
                className="p-2 rounded-control bg-hover hover:bg-line-strong cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-ink-subtle">
            {DAYS_NL.map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} className="min-h-[86px] rounded-card bg-canvas" />;
              const dayItems = getEntriesForDay(day);
              const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isToday = iso === new Date().toISOString().slice(0, 10);
              const isWeekend = idx % 7 === 5 || idx % 7 === 6;

              return (
                <div
                  key={day}
                  onClick={() => {
                    setStartDate(iso);
                    setEndDate(iso);
                    setFormError(null);
                  }}
                  className={`min-h-[86px] p-1.5 rounded-card border transition-colors cursor-pointer ${
                    isToday
                      ? 'border-ink bg-hover'
                      : isWeekend
                      ? 'border-line bg-canvas'
                      : 'border-line bg-white hover:border-line-strong'
                  }`}
                >
                  <div className={`text-xs font-semibold mb-1 ${isToday ? 'text-ink' : 'text-ink-muted'}`}>
                    {day}
                  </div>
                  <div className="space-y-1">
                    {dayItems.map((it) => {
                      const isVm = it.dayPart === 'Voormiddag';
                      const isNm = it.dayPart === 'Namiddag';
                      const badgeStyle = isVm
                        ? 'bg-info-soft text-info border-info/25'
                        : isNm
                        ? 'bg-warning-soft text-warning border-warning/25'
                        : 'bg-success-soft text-success border-success/25';
                      const shortTag = isVm ? 'VM' : isNm ? 'NM' : 'Dag';

                      return (
                        <div
                          key={it.id}
                          className={`px-1.5 py-0.5 rounded-md text-xs font-semibold flex items-center justify-between gap-1 border ${badgeStyle}`}
                          title={`${it.person} — ${it.dayPart}${it.note ? `: ${it.note}` : ''}`}
                        >
                          <span className="truncate">{it.person.split(' ')[0]}</span>
                          <span className="font-semibold shrink-0">{shortTag}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Right: Add Leave Entry + List */}
        <div className="space-y-5">
          <Card className="p-5 space-y-4">
            <h3 className="text-sm font-semibold text-ink">Verlof opnemen</h3>

            {formError && (
              <div className="p-3 rounded-control bg-danger-soft border border-danger/25 text-danger text-xs font-semibold flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleAdd} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Persoon</label>
                <select
                  value={person}
                  onChange={(e) => { setPerson(e.target.value); setFormError(null); }}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  {people.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-semibold text-ink-subtle">Van</label>
                  <input
                    required
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (!endDate || e.target.value > endDate) setEndDate(e.target.value);
                      setFormError(null);
                    }}
                    className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-ink-subtle">Tot en met</label>
                  <input
                    required
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => { setEndDate(e.target.value); setFormError(null); }}
                    className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-ink-subtle">Dagdeel</label>
                <select
                  value={dayPart}
                  onChange={(e) => { setDayPart(e.target.value as LeaveEntry['dayPart']); setFormError(null); }}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value="Volledige dag">Volledige dag (1 dag)</option>
                  <option value="Voormiddag">Voormiddag — VM (0,5 dag)</option>
                  <option value="Namiddag">Namiddag — NM (0,5 dag)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-ink-subtle">Notitie (optioneel)</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="bv. Vakantie, lang weekend..."
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>

              <div className="text-xs font-semibold text-ink-muted">
                Wordt afgetrokken: <span className="text-success">{fmtDays(countWeekdaysInYear(startDate, endDate, dayPart))}</span> (weekdagen, max 1 dag/dag)
              </div>

              <Button type="submit" className="w-full gap-1.5 justify-center">
                <Plus size={15} /> Verlof inplannen
              </Button>
            </form>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-xs font-semibold text-ink-subtle">
              Ingeplande verlofdagen ({entries.length})
            </h3>
            <div className="space-y-2 max-h-[260px] overflow-y-auto">
              {entries.length === 0 ? (
                <p className="text-xs text-ink-subtle">Nog geen verlof ingepland.</p>
              ) : (
                entries.map((e) => {
                  const isVm = e.dayPart === 'Voormiddag';
                  const isNm = e.dayPart === 'Namiddag';
                  return (
                    <div key={e.id} className="p-2.5 rounded-card bg-canvas border border-line flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-ink">{e.person}</span>
                          <span
                            className={`text-xs font-semibold px-1.5 py-0.5 rounded-md ${
                              isVm
                                ? 'bg-info-soft text-info'
                                : isNm
                                ? 'bg-warning-soft text-warning'
                                : 'bg-success-soft text-success'
                            }`}
                          >
                            {isVm ? 'VM · -0,5d' : isNm ? 'NM · -0,5d' : `-${fmtDays(countWeekdaysInYear(e.startDate, e.endDate, e.dayPart))}`}
                          </span>
                        </div>
                        <div className="text-xs text-ink-muted">
                          {formatDate(e.startDate)}{e.endDate && e.endDate !== e.startDate ? ` → ${formatDate(e.endDate)}` : ''} · {e.dayPart}
                        </div>
                        {e.note && <div className="text-xs text-ink-subtle truncate">{e.note}</div>}
                      </div>
                      <button
                        onClick={() => handleDelete(e.id)}
                        className="p-1.5 text-ink-subtle hover:text-danger rounded-control cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
