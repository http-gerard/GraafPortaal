import * as React from 'react';
import { formatDate } from '../lib/utils';
import {
  Scale,
  PiggyBank,
  Plus,
  Trash2,
  ArrowRightLeft,
  CheckCircle2,
  Edit3,
  Save,
} from 'lucide-react';
import { Card, Button } from './UI';
import { BalanceEntry, fetchPortalState, formatEuro } from '../lib/portalApi';

const PEOPLE = ['Gérard', 'Warre'];
const CATEGORIES = ['Algemeen', 'Hardware / Tech', 'Software / Licenties', 'Reis / Brandstof', 'Eten / Lunch', 'Kantoormateriaal', 'Persoonlijk', 'Terugbetaling'];

export const BalanceTool: React.FC = () => {
  const [targets, setTargets] = React.useState<Record<string, number>>({ 'Gérard': 0, 'Warre': 0 });
  const [entries, setEntries] = React.useState<BalanceEntry[]>([]);
  const [editingTargets, setEditingTargets] = React.useState(false);
  const [targetDrafts, setTargetDrafts] = React.useState<Record<string, string>>({ 'Gérard': '0', 'Warre': '0' });

  // Form 1: Pot van terugbetaling
  const [rPerson, setRPerson] = React.useState('Gérard');
  const [rDesc, setRDesc] = React.useState('');
  const [rAmount, setRAmount] = React.useState('');
  const [rCategory, setRCategory] = React.useState('Terugbetaling');
  const [rDate, setRDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [rType, setRType] = React.useState<'expense' | 'topup'>('expense');

  // Form 2: Balans tussen 2 personen
  const [pPerson, setPPerson] = React.useState('Gérard');
  const [pDesc, setPDesc] = React.useState('');
  const [pAmount, setPAmount] = React.useState('');
  const [pCategory, setPCategory] = React.useState('Persoonlijk');
  const [pDate, setPDate] = React.useState(new Date().toISOString().slice(0, 10));

  const loadData = React.useCallback(async () => {
    try {
      const s = await fetchPortalState();
      const t = { 'Gérard': 0, 'Warre': 0, ...(s.balance?.reimbursementTargets || {}) };
      setTargets(t);
      setTargetDrafts({ 'Gérard': String(t['Gérard'] || 0), 'Warre': String(t['Warre'] || 0) });
      setEntries(s.balance?.entries || []);
    } catch (e) {
      console.error('Balance load error:', e);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveTargets = async () => {
    const parsed: Record<string, number> = {};
    for (const p of PEOPLE) {
      parsed[p] = Math.max(0, Number(String(targetDrafts[p] || '0').replace(',', '.')) || 0);
    }
    const res = await fetch('/api/portal/balance/targets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targets: parsed }),
    });
    const data = await res.json();
    if (data.success) {
      setTargets(data.balance.reimbursementTargets);
      setEditingTargets(false);
    }
  };

  const handleAddReimbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(rAmount.replace(',', '.'));
    if (!rDesc.trim() || isNaN(num) || num <= 0) return;
    const res = await fetch('/api/portal/balance/entry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        board: 'reimbursement',
        person: rPerson,
        description: rDesc.trim(),
        amount: num,
        category: rCategory,
        date: rDate,
        entryType: rType,
      }),
    });
    const data = await res.json();
    if (data.success) {
      setEntries(data.balance.entries || []);
      setRDesc('');
      setRAmount('');
    }
  };

  const handleAddPersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(pAmount.replace(',', '.'));
    if (!pDesc.trim() || isNaN(num) || num <= 0) return;
    const res = await fetch('/api/portal/balance/entry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        board: 'personal',
        person: pPerson,
        description: pDesc.trim(),
        amount: num,
        category: pCategory,
        date: pDate,
        entryType: 'expense',
      }),
    });
    const data = await res.json();
    if (data.success) {
      setEntries(data.balance.entries || []);
      setPDesc('');
      setPAmount('');
    }
  };

  const handleDeleteEntry = async (id: string) => {
    const res = await fetch(`/api/portal/balance/entry/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) setEntries(data.balance.entries || []);
  };

  // Calculations for Board 1: Pot van terugbetaling
  const reimbursementEntries = entries.filter((e) => e.board === 'reimbursement');
  const reimbursementStats = PEOPLE.map((person) => {
    const startPot = Number(targets[person] || 0);
    const added = reimbursementEntries
      .filter((e) => e.person === person && e.entryType === 'topup')
      .reduce((s, e) => s + e.amount, 0);
    const spent = reimbursementEntries
      .filter((e) => e.person === person && e.entryType !== 'topup')
      .reduce((s, e) => s + e.amount, 0);
    const totalPot = startPot + added;
    const remaining = totalPot - spent;
    const pct = totalPot > 0 ? Math.min(100, Math.max(0, (spent / totalPot) * 100)) : 0;
    return { person, startPot, added, totalPot, spent, remaining, pct };
  });

  // Calculations for Board 2: Balans tussen 2 personen
  const personalEntries = entries.filter((e) => e.board === 'personal');
  const gerardSpent = personalEntries.filter((e) => e.person === 'Gérard').reduce((s, e) => s + e.amount, 0);
  const warreSpent = personalEntries.filter((e) => e.person === 'Warre').reduce((s, e) => s + e.amount, 0);
  const diff = Math.round((gerardSpent - warreSpent) * 100) / 100;
  const personBehind = diff > 0 ? 'Warre' : diff < 0 ? 'Gérard' : null;
  const personAhead = diff > 0 ? 'Gérard' : diff < 0 ? 'Warre' : null;
  const absDiff = Math.abs(diff);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink mt-1">Balanstool & Potten</h1>
        <p className="text-sm text-ink-muted mt-1">
          Twee aparte balansen op één overzicht: de pot van terugbetaling én de persoonlijke uitgavenbalans tussen Gérard en Warre.
        </p>
      </header>

      {/* ================================================================ */}
      {/* BALANS 1: POT VAN TERUGBETALING                                  */}
      {/* ================================================================ */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-card bg-ink text-accent flex items-center justify-center">
              <PiggyBank size={20} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">1. Pot van Terugbetaling</h2>
              <p className="text-xs text-ink-muted">Aftellen van het startbudget / terugbetalingstegoed per persoon</p>
            </div>
          </div>

          {!editingTargets ? (
            <Button variant="secondary" size="sm" onClick={() => setEditingTargets(true)} className="gap-1.5">
              <Edit3 size={14} /> Startpot per persoon instellen
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-control border border-line">
              {PEOPLE.map((p) => (
                <div key={p} className="flex items-center gap-1.5 text-xs">
                  <span className="font-semibold text-ink-muted">{p}: €</span>
                  <input
                    type="number"
                    step="0.01"
                    value={targetDrafts[p] ?? '0'}
                    onChange={(e) => setTargetDrafts((prev) => ({ ...prev, [p]: e.target.value }))}
                    className="w-24 rounded-control px-2 py-1 border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                  />
                </div>
              ))}
              <Button size="sm" onClick={handleSaveTargets} className="gap-1">
                <Save size={13} /> Opslaan
              </Button>
            </div>
          )}
        </div>

        {/* Pot Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {reimbursementStats.map((st) => (
            <Card key={st.person} className="p-6 space-y-4 border border-line">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-ink-subtle">
                    Pot van terugbetaling
                  </span>
                  <h3 className="text-base font-semibold text-ink">{st.person}</h3>
                </div>
                <div className="text-right">
                  <span className="text-xs font-semibold text-ink-subtle block">Nog over in pot</span>
                  <span className={`text-2xl font-semibold ${st.remaining < 0 ? 'text-danger' : 'text-success'}`}>
                    {formatEuro(st.remaining)}
                  </span>
                </div>
              </div>

              <div className="w-full h-2.5 bg-hover rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    st.remaining < 0 ? 'bg-danger' : 'bg-accent'
                  }`}
                  style={{ width: `${st.pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
                <span>Totale pot: <strong className="text-ink">{formatEuro(st.totalPot)}</strong></span>
                <span>Afgeboekt: <strong className="text-ink">{formatEuro(st.spent)}</strong></span>
              </div>
            </Card>
          ))}
        </div>

        {/* Add Reimbursement Entry + List */}
        <Card className="p-6 space-y-5 border border-line">
          <form onSubmit={handleAddReimbursement} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
            <div>
              <label className="text-xs font-semibold text-ink-subtle">Persoon</label>
              <select
                value={rPerson}
                onChange={(e) => setRPerson(e.target.value)}
                className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                {PEOPLE.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-ink-subtle">Type</label>
              <select
                value={rType}
                onChange={(e) => setRType(e.target.value as 'expense' | 'topup')}
                className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                <option value="expense">Uitgave / Afboeken (-)</option>
                <option value="topup">Pot aanvullen (+)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-ink-subtle">Omschrijving</label>
              <input
                required
                type="text"
                value={rDesc}
                onChange={(e) => setRDesc(e.target.value)}
                placeholder="bv. Aankoop laptop, terugbetaling voorschot..."
                className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-ink-subtle">Bedrag (€)</label>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={rAmount}
                onChange={(e) => setRAmount(e.target.value)}
                placeholder="0,00"
                className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>
            <Button type="submit" className="gap-1.5 justify-center h-[38px]">
              <Plus size={15} /> Registreren
            </Button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line text-xs font-semibold text-ink-subtle">
                  <th className="py-2.5 pr-4">Datum</th>
                  <th className="py-2.5 pr-4">Persoon</th>
                  <th className="py-2.5 pr-4">Omschrijving</th>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4 text-right">Bedrag</th>
                  <th className="py-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {reimbursementEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-ink-subtle">
                      Nog geen bewegingen in de pot van terugbetaling.
                    </td>
                  </tr>
                ) : (
                  reimbursementEntries.map((e) => (
                    <tr key={e.id} className="hover:bg-hover">
                      <td className="py-2.5 pr-4 text-ink-muted font-medium">{formatDate(e.date)}</td>
                      <td className="py-2.5 pr-4 font-semibold text-ink">{e.person}</td>
                      <td className="py-2.5 pr-4 font-semibold text-ink-muted">{e.description}</td>
                      <td className="py-2.5 pr-4">
                        <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                          e.entryType === 'topup' ? 'bg-success-soft text-success' : 'bg-hover text-ink-muted'
                        }`}>
                          {e.entryType === 'topup' ? 'Aanvulling pot' : 'Afgeboekt'}
                        </span>
                      </td>
                      <td className={`py-2.5 pr-4 text-right font-semibold ${
                        e.entryType === 'topup' ? 'text-success' : 'text-ink'
                      }`}>
                        {e.entryType === 'topup' ? '+' : '-'}{formatEuro(e.amount)}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => handleDeleteEntry(e.id)}
                          className="p-1 text-ink-subtle hover:text-danger cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      {/* ================================================================ */}
      {/* BALANS 2: BALANS TUSSEN DE 2 PERSONEN (GÉRARD VS WARRE)          */}
      {/* ================================================================ */}
      <section className="space-y-5 pt-4 border-t border-line">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-card bg-ink text-white flex items-center justify-center">
            <Scale size={20} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-ink">2. Balans tussen Gérard & Warre</h2>
            <p className="text-xs text-ink-muted">
              Houd bij wie wat persoonlijk heeft uitgegeven en hoeveel de andere persoon nog mag uitgeven om gelijk te staan.
            </p>
          </div>
        </div>

        {/* Live Difference Banner + 2 Person Totals */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Card className="p-6 border border-line">
            <div className="text-xs font-semibold text-ink-subtle">Uitgegeven door</div>
            <div className="text-base font-semibold text-ink mt-0.5">Gérard</div>
            <div className="text-2xl font-semibold text-ink mt-2">{formatEuro(gerardSpent)}</div>
            <div className="text-xs text-ink-subtle mt-1">
              {personalEntries.filter((e) => e.person === 'Gérard').length} geregistreerde uitgaven
            </div>
          </Card>

          <Card className="p-6 border border-line">
            <div className="text-xs font-semibold text-ink-subtle">Uitgegeven door</div>
            <div className="text-base font-semibold text-ink mt-0.5">Warre</div>
            <div className="text-2xl font-semibold text-ink mt-2">{formatEuro(warreSpent)}</div>
            <div className="text-xs text-ink-subtle mt-1">
              {personalEntries.filter((e) => e.person === 'Warre').length} geregistreerde uitgaven
            </div>
          </Card>

          <Card className={`p-6 border-2 flex flex-col justify-between ${
            personBehind ? 'bg-ink text-white border-accent' : 'bg-success-soft border-success/25 text-success'
          }`}>
            <div className="flex items-center gap-2 text-xs font-semibold opacity-80">
              {personBehind ? <ArrowRightLeft size={14} className="text-accent" /> : <CheckCircle2 size={14} />}
              <span>Live Balansstatus</span>
            </div>
            {personBehind ? (
              <div className="mt-2">
                <div className="text-2xl font-semibold text-accent">{formatEuro(absDiff)}</div>
                <p className="text-xs font-semibold text-white/90 mt-1.5 leading-snug">
                  <strong>{personBehind}</strong> mag nog <strong>{formatEuro(absDiff)}</strong> uitgeven om gelijk te staan met {personAhead}.
                </p>
              </div>
            ) : (
              <div className="mt-2">
                <div className="text-2xl font-semibold">Exact in balans!</div>
                <p className="text-xs font-semibold mt-1">Gérard en Warre hebben exact evenveel uitgegeven.</p>
              </div>
            )}
          </Card>
        </div>

        {/* Add Personal Balance Entry + Table */}
        <Card className="p-6 space-y-5 border border-line">
          <form onSubmit={handleAddPersonal} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div>
              <label className="text-xs font-semibold text-ink-subtle">Persoon</label>
              <select
                value={pPerson}
                onChange={(e) => setPPerson(e.target.value)}
                className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                {PEOPLE.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-ink-subtle">Naam</label>
              <input
                required
                type="text"
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="bv. Nieuwe koptelefoon, kledij, etentje..."
                className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-ink-subtle">Bedrag (€)</label>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={pAmount}
                onChange={(e) => setPAmount(e.target.value)}
                placeholder="0,00"
                className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              />
            </div>
            <Button type="submit" className="gap-1.5 justify-center h-[38px]">
              <Plus size={15} /> Toevoegen
            </Button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line text-xs font-semibold text-ink-subtle">
                  <th className="py-2.5 pr-4">Datum</th>
                  <th className="py-2.5 pr-4">Persoon</th>
                  <th className="py-2.5 pr-4">Naam</th>
                  <th className="py-2.5 pr-4 text-right">Bedrag</th>
                  <th className="py-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {personalEntries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-ink-subtle">
                      Nog geen persoonlijke uitgaven geregistreerd.
                    </td>
                  </tr>
                ) : (
                  personalEntries.map((e) => (
                    <tr key={e.id} className="hover:bg-hover">
                      <td className="py-2.5 pr-4 text-ink-muted font-medium">{formatDate(e.date)}</td>
                      <td className="py-2.5 pr-4 font-semibold text-ink">{e.person}</td>
                      <td className="py-2.5 pr-4 font-semibold text-ink-muted">{e.description}</td>
                      <td className="py-2.5 pr-4 text-right font-semibold text-ink">{formatEuro(e.amount)}</td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => handleDeleteEntry(e.id)}
                          className="p-1 text-ink-subtle hover:text-danger cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </section>
    </div>
  );
};
