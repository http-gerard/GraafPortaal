import * as React from 'react';
import {
  Calculator,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  Receipt,
  Sparkles,
  Clock,
  TrendingUp,
  CalendarClock,
  BarChart3,
  ChevronRight,
  Trash2,
} from 'lucide-react';
import { Card, Button } from './UI';
import { BtwLineItem, BtwPeriod, formatEuro } from '../lib/portalApi';
import { ManualLineForm, SocialContributionCard } from './BtwExtras';

interface YearQuarterRow {
  quarter: number;
  label: string;
  omzetExcl: number;
  omzetIncl: number;
  btwInkomsten: number;
  kostenExcl: number;
  kostenIncl: number;
  btwKosten: number;
  nettoBtw: number;
  resultaatExcl: number;
  margePct: number;
  aantalVerkoop: number;
  aantalAankoop: number;
}

interface YearSummaryData {
  year: number;
  quarters: YearQuarterRow[];
  totals: Omit<YearQuarterRow, 'quarter' | 'label'>;
}

const QUARTER_LABELS: Record<number, string> = {
  1: 'Q1 (Jan – Mrt)',
  2: 'Q2 (Apr – Jun)',
  3: 'Q3 (Jul – Sep)',
  4: 'Q4 (Okt – Dec)',
};

const isManual = (line: BtwLineItem) => line.source === 'manual';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

function makeEmptyPeriod(year: number, quarter: number): BtwPeriod {
  return {
    id: `${year}-Q${quarter}`,
    label: `Q${quarter} ${year} (${QUARTER_LABELS[quarter].replace(/^Q\d /, '').replace(/[()]/g, '')})`,
    year,
    quarter,
    incomes: [],
    costs: [],
    notes: '',
    updatedAt: new Date().toISOString(),
  };
}

export const BtwTool: React.FC = () => {
  const now = new Date();
  const [selectedYear, setSelectedYear] = React.useState(now.getFullYear());
  const [selectedQuarter, setSelectedQuarter] = React.useState(Math.floor(now.getMonth() / 3) + 1);
  const [viewMode, setViewMode] = React.useState<'quarter' | 'year'>('quarter');
  const periodId = `${selectedYear}-Q${selectedQuarter}`;

  const [period, setPeriod] = React.useState<BtwPeriod>(() =>
    makeEmptyPeriod(now.getFullYear(), Math.floor(now.getMonth() / 3) + 1)
  );
  const [billitLoading, setBillitLoading] = React.useState(false);
  const [yearLoading, setYearLoading] = React.useState(false);
  const [yearSummary, setYearSummary] = React.useState<YearSummaryData | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [billitSyncedLabel, setBillitSyncedLabel] = React.useState<string>('');
  const [storeReady, setStoreReady] = React.useState(false);

  // What-if investment simulator
  const [simExcl, setSimExcl] = React.useState<number>(0);
  const [simVatRate, setSimVatRate] = React.useState<number>(21);
  const [simDeductible, setSimDeductible] = React.useState<number>(100);

  const periodsMapRef = React.useRef<Record<string, BtwPeriod>>({});
  const activePeriodRef = React.useRef(periodId);
  const [socialStandard, setSocialStandard] = React.useState(0);
  const [bankBalance, setBankBalance] = React.useState<number | null>(null);

  const loadBankBalance = React.useCallback((refresh = false) => {
    fetch(`/api/billit/bank-balance${refresh ? '?refresh=1' : ''}`)
      .then((r) => r.json())
      .then((d) => setBankBalance(d.success ? d.balance : null))
      .catch(() => setBankBalance(null));
  }, []);
  React.useEffect(() => loadBankBalance(), [loadBankBalance]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  // Live Billit read-only sync for both Income and Cost invoices in the selected quarter
  const syncBillitForQuarter = React.useCallback(
    async (year: number, quarter: number, basePeriod: BtwPeriod, showToast = false) => {
      const targetId = `${year}-Q${quarter}`;
      setBillitLoading(true);
      try {
        const res = await fetch(`/api/billit/quarter?year=${year}&quarter=${quarter}`);
        const data = await res.json();
        if (!data.success) {
          if (showToast) flash(`Billit melding: ${data.error || 'Kon kwartaal niet ophalen'}`);
          return;
        }

        const fetchedIncomes: any[] = data.incomes || [];
        const fetchedCosts: any[] = (data.costs || []).filter(
          (bc: any) => !(bc.inclVat === 0 && bc.exclVat === 0)
        );

        // Tijdens het laden kan er een handmatige lijn bijgekomen zijn: neem de laatste stand
        const latest = periodsMapRef.current[targetId] || basePeriod;

        // Preserve any saved deductiblePct per Billit purchase invoice (e.g. 50% for car costs)
        const prevDeductibleByOrder = new Map<string, number>();
        (latest.costs || []).forEach((c) => {
          if (c.billitOrderId && c.deductiblePct !== undefined) {
            prevDeductibleByOrder.set(c.billitOrderId, c.deductiblePct);
          }
        });

        const incomes: BtwLineItem[] = fetchedIncomes.map((bi: any) => ({
          id: `inc-billit-${bi.billitOrderId}`,
          description: bi.description,
          mode: 'standard',
          exclVat: bi.exclVat,
          vatAmount: bi.vatAmount,
          inclVat: bi.inclVat,
          vatRate: bi.vatRate,
          deductiblePct: 100,
          source: 'billit',
          billitOrderId: bi.billitOrderId,
          billitNumber: bi.billitNumber,
          billitDate: bi.billitDate,
          billitPaid: bi.billitPaid,
        }));

        const costs: BtwLineItem[] = fetchedCosts.map((bc: any) => ({
          id: `cost-billit-${bc.billitOrderId}`,
          description: bc.description,
          mode: 'standard',
          exclVat: bc.exclVat,
          vatAmount: bc.vatAmount,
          inclVat: bc.inclVat,
          vatRate: bc.vatRate,
          deductiblePct: prevDeductibleByOrder.get(bc.billitOrderId) ?? 100,
          source: 'billit',
          billitOrderId: bc.billitOrderId,
          billitNumber: bc.billitNumber,
          billitDate: bc.billitDate,
          billitPaid: bc.billitPaid,
        }));

        const mergedPeriod: BtwPeriod = {
          ...latest,
          id: targetId,
          year,
          quarter,
          incomes: [...incomes, ...(latest.incomes || []).filter(isManual)],
          costs: [...costs, ...(latest.costs || []).filter(isManual)],
          updatedAt: new Date().toISOString(),
        };

        // Intussen een ander kwartaal gekozen? Dan dit niet meer tonen
        if (activePeriodRef.current === targetId) setPeriod(mergedPeriod);
        periodsMapRef.current = { ...periodsMapRef.current, [targetId]: mergedPeriod };
        setBillitSyncedLabel(`Billit live: ${incomes.length} inkomsten · ${costs.length} kosten`);

        fetch(`/api/portal/btw/${targetId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(mergedPeriod),
        }).catch(() => {});

        if (showToast) {
          flash(`Billit Q${quarter} ${year} ververst (${incomes.length} inkomsten, ${costs.length} kosten).`);
        }
      } catch (e: any) {
        if (showToast) flash(`Fout bij Billit sync: ${e.message}`);
      } finally {
        setBillitLoading(false);
      }
    },
    []
  );

  // Live Billit read-only full-year Q1-Q4 summary
  const syncBillitForYear = React.useCallback(async (year: number, showToast = false) => {
    setYearLoading(true);
    try {
      const res = await fetch(`/api/billit/year?year=${year}`);
      const data = await res.json();
      if (!data.success) {
        if (showToast) flash(`Billit melding: ${data.error || 'Kon jaaroverzicht niet ophalen'}`);
        return;
      }
      setYearSummary({
        year: data.year,
        quarters: data.quarters || [],
        totals: data.totals,
      });
      setBillitSyncedLabel(
        `Billit live ${year}: ${data.totals?.aantalVerkoop || 0} inkomsten · ${data.totals?.aantalAankoop || 0} kosten`
      );
      if (showToast) {
        flash(`Billit jaaroverzicht ${year} ververst.`);
      }
    } catch (e: any) {
      if (showToast) flash(`Fout bij Billit jaaroverzicht: ${e.message}`);
    } finally {
      setYearLoading(false);
    }
  }, []);

  // Load saved deductible settings once
  React.useEffect(() => {
    fetch('/api/portal/btw')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.btwPeriods) {
          periodsMapRef.current = d.btwPeriods;
          setSocialStandard(d.socialContribution || 0);
        }
      })
      .catch(console.error)
      .finally(() => setStoreReady(true));
  }, []);

  // Automatically fetch live Billit data on mount and whenever quarter/year/viewMode changes
  React.useEffect(() => {
    if (!storeReady) return;
    if (viewMode === 'year') {
      syncBillitForYear(selectedYear, false);
      return;
    }
    const base = periodsMapRef.current[periodId] || makeEmptyPeriod(selectedYear, selectedQuarter);
    periodsMapRef.current = { ...periodsMapRef.current, [periodId]: base };
    activePeriodRef.current = periodId;
    setPeriod(base);
    setSimExcl(0);
    syncBillitForQuarter(selectedYear, selectedQuarter, base, false);
  }, [storeReady, viewMode, periodId, selectedYear, selectedQuarter, syncBillitForQuarter, syncBillitForYear]);

  // Wijzigt het gekozen kwartaal en bewaart het; Billit-facturen zelf blijven zoals ze in Billit staan
  const updatePeriod = (change: (current: BtwPeriod) => Partial<BtwPeriod>) => {
    const current = periodsMapRef.current[periodId] || period;
    const next: BtwPeriod = { ...current, ...change(current), updatedAt: new Date().toISOString() };
    periodsMapRef.current = { ...periodsMapRef.current, [periodId]: next };
    setPeriod(next);
    fetch(`/api/portal/btw/${periodId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    })
      .then((r) => {
        if (!r.ok) throw new Error();
      })
      .catch(() => setSaveError('Je wijziging is niet bewaard. Controleer je verbinding en probeer het opnieuw.'));
    setSaveError('');
  };
  const [saveError, setSaveError] = React.useState('');

  const updateLine = (list: 'incomes' | 'costs', id: string, patch: Partial<BtwLineItem>) =>
    updatePeriod((p) => ({ [list]: p[list].map((line) => (line.id === id ? { ...line, ...patch } : line)) }));
  const addLine = (list: 'incomes' | 'costs', line: BtwLineItem) => updatePeriod((p) => ({ [list]: [...p[list], line] }));
  const removeLine = (list: 'incomes' | 'costs', id: string) =>
    updatePeriod((p) => ({ [list]: p[list].filter((line) => line.id !== id) }));

  const saveSocialStandard = async (amount: number) => {
    const previous = socialStandard;
    setSocialStandard(amount);
    setSaveError('');
    const res = await fetch('/api/portal/btw-social', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    }).catch(() => null);
    if (!res?.ok) {
      setSocialStandard(previous);
      setSaveError('De sociale bijdragen zijn niet bewaard. Probeer het opnieuw.');
    }
  };

  // Exact VAT & Cashflow calculations
  const totalIncomeIncl = round2(period.incomes.reduce((s, i) => s + (Number(i.inclVat) || 0), 0));
  const totalIncomeVat = round2(period.incomes.reduce((s, i) => s + (Number(i.vatAmount) || 0), 0));
  const totalIncomeExcl = round2(totalIncomeIncl - totalIncomeVat);
  const paidIncomeIncl = round2(
    period.incomes.filter((i) => i.billitPaid).reduce((s, i) => s + (Number(i.inclVat) || 0), 0)
  );
  const unpaidIncomeIncl = round2(totalIncomeIncl - paidIncomeIncl);

  const socialAmount = period.socialAmount ?? socialStandard;
  const totalCostIncl = round2(socialAmount + period.costs.reduce((s, c) => s + (Number(c.inclVat) || 0), 0));
  const totalCostExcl = round2(socialAmount + period.costs.reduce((s, c) => s + (Number(c.exclVat) || 0), 0));
  const totalCostDeductibleVat = round2(
    period.costs.reduce((s, c) => s + (Number(c.vatAmount) || 0) * ((c.deductiblePct ?? 100) / 100), 0)
  );

  const profitExcl = round2(totalIncomeExcl - totalCostExcl);
  const profitMarginPct = totalIncomeExcl > 0 ? Math.round((profitExcl / totalIncomeExcl) * 100) : 0;

  // Belgische BTW-aangifte & betaaldeadline: uiterlijk de 20ste van de maand na het kwartaal
  const deadlineYear = selectedQuarter === 4 ? selectedYear + 1 : selectedYear;
  const deadlineMonthIdx = selectedQuarter === 4 ? 0 : selectedQuarter * 3; // 3=Apr, 6=Jul, 9=Okt, 0=Jan
  const deadlineDate = new Date(deadlineYear, deadlineMonthIdx, 20);
  const deadlineLabel = deadlineDate.toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' });
  const daysToDeadline = Math.ceil((deadlineDate.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / (1000 * 60 * 60 * 24));

  const vatNetToPay = round2(totalIncomeVat - totalCostDeductibleVat);
  const spendToZeroExcl = vatNetToPay > 0 ? round2(vatNetToPay / 0.21) : 0;
  const spendToZeroIncl = vatNetToPay > 0 ? round2((vatNetToPay / 0.21) * 1.21) : 0;

  // Met het banksaldo: wat al betaald is, is er al af. Enkel openstaande kosten en btw gaan er nog af.
  // Na de btw-deadline is een kwartaal afgesloten en zegt het saldo van vandaag er niets meer over.
  const openCostIncl = round2(
    (period.socialPaid ? 0 : socialAmount) +
      period.costs.filter((c) => !c.billitPaid).reduce((s, c) => s + (Number(c.inclVat) || 0), 0)
  );
  const usesBank = bankBalance !== null && daysToDeadline >= 0;
  const cashBase = usesBank ? bankBalance - openCostIncl : totalIncomeIncl - totalCostIncl;
  const vatDue = Math.max(0, vatNetToPay);
  const cashLeftNow = round2(cashBase - vatDue);
  const cashLeftAfterZeroSpend = round2(cashBase - spendToZeroIncl);

  // Simulator
  const simVatAdded = round2(simExcl * (simVatRate / 100) * (simDeductible / 100));
  const simInclCost = round2(simExcl * (1 + simVatRate / 100));
  const simNewVatNet = round2(vatNetToPay - simVatAdded);
  const simNewCashLeft = round2(cashBase - simInclCost - Math.max(0, simNewVatNet));

  const vatCoveredPct =
    totalIncomeVat > 0 ? Math.min(100, Math.round((totalCostDeductibleVat / totalIncomeVat) * 100)) : 0;

  const renderVatBadge = (rate: number) => {
    const style =
      rate === 21
        ? 'bg-selected text-ink'
        : rate === 6 || rate === 12
        ? 'bg-info-soft text-info'
        : rate === 0
        ? 'bg-hover text-ink-muted'
        : 'bg-warning-soft text-warning';
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${style}`}>
        {rate}% BTW
      </span>
    );
  };

  // Bij eigen lijnen is de status een knop; bij Billit-facturen komt ze uit Billit
  const paidBadge = (paid: boolean, onToggle?: () => void) => {
    const style = `inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold ${
      paid ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'
    }`;
    const content = paid ? <><CheckCircle2 size={11} /> Betaald</> : <><Clock size={11} /> Openstaand</>;
    return onToggle ? (
      <button type="button" onClick={onToggle} title={`Zet op ${paid ? 'openstaand' : 'betaald'}`} className={`${style} min-h-11 sm:min-h-0 cursor-pointer hover:underline`}>
        {content}
      </button>
    ) : (
      <span className={style}>{content}</span>
    );
  };
  const renderPaid = (line: BtwLineItem, list: 'incomes' | 'costs') =>
    paidBadge(Boolean(line.billitPaid), isManual(line) ? () => updateLine(list, line.id, { billitPaid: !line.billitPaid }) : undefined);
  const renderRemove = (line: BtwLineItem, list: 'incomes' | 'costs') =>
    isManual(line) && (
      <button
        type="button"
        onClick={() => removeLine(list, line.id)}
        aria-label={`${line.description} verwijderen`}
        className="ml-2 p-1.5 align-middle rounded-control text-ink-subtle hover:text-danger cursor-pointer"
      >
        <Trash2 size={13} />
      </button>
    );

  const isLoading = viewMode === 'year' ? yearLoading : billitLoading;
  const maxBarValue = React.useMemo(() => {
    if (!yearSummary?.quarters?.length) return 1;
    const vals = yearSummary.quarters.flatMap((q) => [
      Math.max(0, q.omzetExcl),
      Math.max(0, q.kostenExcl),
      Math.abs(q.resultaatExcl),
    ]);
    return Math.max(1, ...vals);
  }, [yearSummary]);

  return (
    <div className="space-y-7 pb-12">
      {toast && (
        <div className="p-3.5 rounded-card bg-success-soft border border-success/25 text-success text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}

      {saveError && (
        <div role="alert" className="p-3.5 rounded-card bg-danger-soft border border-danger/25 text-danger text-xs font-semibold flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>{saveError}</span>
        </div>
      )}

      {/* Header + Quarter / Year Selector */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-ink font-semibold text-xs">
              Studio Graaf · {viewMode === 'year' ? `Jaaroverzicht ${selectedYear}` : 'BTW Kwartaalcheck'}
            </span>
            <span
              className={`text-xs font-semibold px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                isLoading ? 'bg-info-soft text-info' : 'bg-success-soft text-success'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isLoading ? 'bg-info animate-ping' : 'bg-success'
                }`}
              />
              {isLoading ? 'Billit facturen laden...' : billitSyncedLabel || 'Billit live gekoppeld'}
            </span>
          </div>
          <h1 className="text-2xl font-semibold text-ink mt-1">
            {viewMode === 'year' ? `Jaaroverzicht ${selectedYear}` : 'BTW Kwartaalcheck'}
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Facturen komen live uit Billit. Eigen inkomsten en kosten kan je per kwartaal toevoegen om te simuleren.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-white border border-line rounded-control p-1">
            {[1, 2, 3, 4].map((q) => (
              <button
                key={q}
                onClick={() => {
                  setSelectedQuarter(q);
                  setViewMode('quarter');
                }}
                className={`px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer ${
                  viewMode === 'quarter' && selectedQuarter === q
                    ? 'bg-selected text-ink'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Q{q}
              </button>
            ))}
            <button
              onClick={() => setViewMode('year')}
              className={`ml-0.5 px-3.5 min-h-11 py-1.5 sm:min-h-9 rounded-control text-sm font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'year'
                  ? 'bg-selected text-ink'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <BarChart3 size={13} />
              Jaar
            </button>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="ml-1 pl-2 pr-1 py-1 text-sm font-semibold text-ink bg-transparent border-l border-line focus:outline-none"
            >
              {[2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <Button
            onClick={() => {
              loadBankBalance(true);
              if (viewMode === 'year') syncBillitForYear(selectedYear, true);
              else syncBillitForQuarter(selectedYear, selectedQuarter, period, true);
            }}
            disabled={isLoading}
            className="gap-1.5"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            {isLoading ? 'Verversen...' : 'Ververs Billit'}
          </Button>
        </div>
      </header>

      {viewMode === 'year' ? (
        <div className="space-y-6">
          {/* 4 YEAR KPI CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-6 border border-line flex flex-col justify-between bg-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">
                  Jaaromzet {selectedYear} (excl. btw)
                </span>
                <TrendingUp size={16} className="text-ink" />
              </div>
              <div className="text-2xl font-semibold text-ink mt-2">
                {formatEuro(yearSummary?.totals?.omzetExcl || 0)}
              </div>
              <div className="text-xs font-semibold text-ink-muted mt-3 pt-3 border-t border-line">
                Incl. btw: <strong className="text-ink">{formatEuro(yearSummary?.totals?.omzetIncl || 0)}</strong> ·{' '}
                {yearSummary?.totals?.aantalVerkoop || 0} facturen
              </div>
            </Card>

            <Card className="p-6 border border-line flex flex-col justify-between bg-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-subtle">
                  Totale kosten {selectedYear} (excl. btw)
                </span>
                <Receipt size={16} className="text-ink-subtle" />
              </div>
              <div className="text-2xl font-semibold text-ink mt-2">
                {formatEuro(yearSummary?.totals?.kostenExcl || 0)}
              </div>
              <div className="text-xs font-semibold text-ink-muted mt-3 pt-3 border-t border-line">
                Incl. btw: <strong className="text-ink">{formatEuro(yearSummary?.totals?.kostenIncl || 0)}</strong> ·{' '}
                {yearSummary?.totals?.aantalAankoop || 0} facturen
              </div>
            </Card>

            <Card className="p-6 border border-line flex flex-col justify-between bg-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-subtle">
                  Winst {selectedYear}
                </span>
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                    (yearSummary?.totals?.resultaatExcl || 0) >= 0
                      ? 'bg-success-soft text-success'
                      : 'bg-danger-soft text-danger'
                  }`}
                >
                  Marge {yearSummary?.totals?.margePct || 0}%
                </span>
              </div>
              <div
                className={`text-2xl font-semibold mt-2 ${
                  (yearSummary?.totals?.resultaatExcl || 0) >= 0 ? 'text-success' : 'text-danger'
                }`}
              >
                {formatEuro(yearSummary?.totals?.resultaatExcl || 0)}
              </div>
              <div className="text-xs font-semibold text-ink-muted mt-3 pt-3 border-t border-line">
                Omzet minus kosten (excl. btw)
              </div>
            </Card>

            <Card
              className={`p-6 border-2 flex flex-col justify-between ${
                (yearSummary?.totals?.nettoBtw || 0) > 0
                  ? 'border-warning/25 bg-warning-soft'
                  : 'border-success/25 bg-success-soft'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted">
                  {(yearSummary?.totals?.nettoBtw || 0) >= 0 ? 'Totale BTW te betalen' : 'Totale BTW terug'}
                </span>
                <Calculator size={16} className="text-ink-muted" />
              </div>
              <div
                className={`text-2xl font-semibold mt-2 ${
                  (yearSummary?.totals?.nettoBtw || 0) > 0 ? 'text-warning' : 'text-success'
                }`}
              >
                {formatEuro(Math.abs(yearSummary?.totals?.nettoBtw || 0))}
              </div>
              <div className="text-xs font-semibold text-ink-muted mt-3 pt-3 border-t border-line">
                Inkomsten {formatEuro(yearSummary?.totals?.btwInkomsten || 0)} − kosten{' '}
                {formatEuro(yearSummary?.totals?.btwKosten || 0)}
              </div>
            </Card>
          </div>

          {/* VISUAL Q1-Q4 BAR CHART */}
          <Card className="p-6 border border-line space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                  <BarChart3 size={18} className="text-ink" />
                  Omzet, kosten en winst per kwartaal ({selectedYear})
                </h2>
                <p className="text-xs text-ink-muted">
                  Bedragen excl. btw — klik op een kwartaal om direct de facturen te bekijken.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-md bg-ink" /> Omzet excl.
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-md bg-line-strong" /> Kosten excl.
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-md bg-success" /> Winst
                </span>
              </div>
            </div>

            {yearLoading && !yearSummary ? (
              <div className="py-12 text-center text-xs text-ink-subtle">
                Billit jaarcijfers voor {selectedYear} worden geladen...
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
                {(yearSummary?.quarters || []).map((q) => {
                  const omzetH = Math.round((Math.max(0, q.omzetExcl) / maxBarValue) * 100);
                  const kostenH = Math.round((Math.max(0, q.kostenExcl) / maxBarValue) * 100);
                  const resH = Math.round((Math.abs(q.resultaatExcl) / maxBarValue) * 100);
                  return (
                    <button
                      key={q.quarter}
                      type="button"
                      onClick={() => {
                        setSelectedQuarter(q.quarter);
                        setViewMode('quarter');
                      }}
                      className="group text-left p-4 rounded-control bg-canvas hover:bg-selected border border-line transition-colors cursor-pointer flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-center justify-between w-full">
                        <div>
                          <div className="text-sm font-semibold text-ink">Q{q.quarter}</div>
                          <div className="text-xs font-semibold text-ink-subtle">
                            {QUARTER_LABELS[q.quarter].replace(/^Q\d /, '').replace(/[()]/g, '')}
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-ink-subtle group-hover:text-ink inline-flex items-center gap-0.5">
                          Details <ChevronRight size={12} />
                        </span>
                      </div>

                      <div className="h-36 flex items-end justify-center gap-3 px-2 pt-4 border-b border-line">
                        <div className="flex-1 flex flex-col items-center justify-end h-full">
                          <div
                            className="w-full max-w-[32px] rounded-t-lg bg-ink transition-colors duration-200"
                            style={{ height: `${q.omzetExcl > 0 ? Math.max(6, omzetH) : 2}%` }}
                            title={`Omzet excl.: ${formatEuro(q.omzetExcl)}`}
                          />
                        </div>
                        <div className="flex-1 flex flex-col items-center justify-end h-full">
                          <div
                            className="w-full max-w-[32px] rounded-t-lg bg-line-strong transition-colors duration-200"
                            style={{ height: `${q.kostenExcl > 0 ? Math.max(6, kostenH) : 2}%` }}
                            title={`Kosten excl.: ${formatEuro(q.kostenExcl)}`}
                          />
                        </div>
                        <div className="flex-1 flex flex-col items-center justify-end h-full">
                          <div
                            className={`w-full max-w-[32px] rounded-t-lg transition-colors duration-200 ${
                              q.resultaatExcl >= 0 ? 'bg-success' : 'bg-danger'
                            }`}
                            style={{ height: `${q.resultaatExcl !== 0 ? Math.max(6, resH) : 2}%` }}
                            title={`Winst: ${formatEuro(q.resultaatExcl)}`}
                          />
                        </div>
                      </div>

                      <div className="space-y-1 text-xs w-full">
                        <div className="flex justify-between">
                          <span className="text-ink-muted">Omzet</span>
                          <span className="font-semibold text-ink">{formatEuro(q.omzetExcl)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-muted">Kosten</span>
                          <span className="font-semibold text-ink-muted">{formatEuro(q.kostenExcl)}</span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-line">
                          <span className="text-ink-muted font-semibold">Winst</span>
                          <span className={`font-semibold ${q.resultaatExcl >= 0 ? 'text-success' : 'text-danger'}`}>
                            {formatEuro(q.resultaatExcl)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Q1-Q4 COMPARISON TABLE */}
          <Card className="p-6 space-y-4 border border-line">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  Kwartaalvergelijking Q1 – Q4 ({selectedYear})
                </h2>
                <p className="text-xs text-ink-muted">
                  Klik op een kwartaalrij om het volledige kwartaaloverzicht en de facturen te openen.
                </p>
              </div>
              <span className="text-xs font-semibold text-ink-subtle">Billit, eigen lijnen en sociale bijdragen</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line text-xs font-semibold text-ink-subtle">
                    <th className="py-2.5 pr-4">Kwartaal</th>
                    <th className="py-2.5 pr-4">Facturen</th>
                    <th className="py-2.5 pr-4 text-right">Omzet excl.</th>
                    <th className="py-2.5 pr-4 text-right">Kosten excl.</th>
                    <th className="py-2.5 pr-4 text-right">Winst</th>
                    <th className="py-2.5 pr-4 text-right">BTW Inkomsten</th>
                    <th className="py-2.5 pr-4 text-right">BTW Kosten</th>
                    <th className="py-2.5 text-right">Netto BTW</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(yearSummary?.quarters || []).map((q) => (
                    <tr
                      key={q.quarter}
                      onClick={() => {
                        setSelectedQuarter(q.quarter);
                        setViewMode('quarter');
                      }}
                      className="hover:bg-hover cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-4 font-semibold text-ink whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {QUARTER_LABELS[q.quarter]}
                          <ChevronRight size={13} className="text-ink-subtle" />
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-ink-muted font-medium whitespace-nowrap">
                        {q.aantalVerkoop} verkoop · {q.aantalAankoop} aankoop
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-ink whitespace-nowrap">
                        {formatEuro(q.omzetExcl)}
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-ink-muted whitespace-nowrap">
                        {formatEuro(q.kostenExcl)}
                      </td>
                      <td className="py-3 pr-4 text-right whitespace-nowrap">
                        <span className={`font-semibold ${q.resultaatExcl >= 0 ? 'text-success' : 'text-danger'}`}>
                          {formatEuro(q.resultaatExcl)}
                        </span>
                        <span className="ml-1.5 text-xs font-semibold text-ink-subtle">({q.margePct}%)</span>
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-ink-muted whitespace-nowrap">
                        {formatEuro(q.btwInkomsten)}
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-success whitespace-nowrap">
                        {formatEuro(q.btwKosten)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                            q.nettoBtw > 0
                              ? 'bg-warning-soft text-warning'
                              : q.nettoBtw < 0
                              ? 'bg-success-soft text-success'
                              : 'bg-hover text-ink-muted'
                          }`}
                        >
                          {q.nettoBtw > 0
                            ? `${formatEuro(q.nettoBtw)} betalen`
                            : q.nettoBtw < 0
                            ? `${formatEuro(Math.abs(q.nettoBtw))} terug`
                            : '€ 0,00'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {yearSummary?.totals && (
                  <tfoot>
                    <tr className="bg-canvas border-t-2 border-line font-semibold text-ink">
                      <td className="py-3.5 pr-4 whitespace-nowrap">Totaal {selectedYear}</td>
                      <td className="py-3.5 pr-4 text-ink-muted font-semibold whitespace-nowrap">
                        {yearSummary.totals.aantalVerkoop} verkoop · {yearSummary.totals.aantalAankoop} aankoop
                      </td>
                      <td className="py-3.5 pr-4 text-right whitespace-nowrap">
                        {formatEuro(yearSummary.totals.omzetExcl)}
                      </td>
                      <td className="py-3.5 pr-4 text-right text-ink-muted whitespace-nowrap">
                        {formatEuro(yearSummary.totals.kostenExcl)}
                      </td>
                      <td className="py-3.5 pr-4 text-right whitespace-nowrap">
                        <span
                          className={
                            yearSummary.totals.resultaatExcl >= 0 ? 'text-success' : 'text-danger'
                          }
                        >
                          {formatEuro(yearSummary.totals.resultaatExcl)}
                        </span>
                        <span className="ml-1.5 text-xs font-semibold text-ink-muted">
                          ({yearSummary.totals.margePct}%)
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 text-right whitespace-nowrap">
                        {formatEuro(yearSummary.totals.btwInkomsten)}
                      </td>
                      <td className="py-3.5 pr-4 text-right text-success whitespace-nowrap">
                        {formatEuro(yearSummary.totals.btwKosten)}
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                            yearSummary.totals.nettoBtw > 0
                              ? 'bg-warning-soft text-warning'
                              : 'bg-success-soft text-success'
                          }`}
                        >
                          {yearSummary.totals.nettoBtw > 0
                            ? `${formatEuro(yearSummary.totals.nettoBtw)} betalen`
                            : `${formatEuro(Math.abs(yearSummary.totals.nettoBtw))} terug`}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </Card>
        </div>
      ) : (
        <>

      {/* TOP ROW: OMZET + RESULTAAT + BTW DEADLINE */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-6 border border-line flex flex-col justify-between bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">
              Omzet Q{selectedQuarter} {selectedYear} (excl. btw)
            </span>
            <TrendingUp size={16} className="text-ink" />
          </div>
          <div className="text-2xl font-semibold text-ink mt-2">
            {formatEuro(totalIncomeExcl)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-ink-muted mt-3 pt-3 border-t border-line">
            <span>Incl. btw: <strong className="text-ink">{formatEuro(totalIncomeIncl)}</strong></span>
            {unpaidIncomeIncl > 0 ? (
              <span className="text-warning font-semibold">Nog open: {formatEuro(unpaidIncomeIncl)}</span>
            ) : (
              <span className="text-success font-semibold">Alles betaald</span>
            )}
          </div>
        </Card>

        <Card className="p-6 border border-line flex flex-col justify-between bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-subtle">
              Winst Q{selectedQuarter} (omzet − kosten excl.)
            </span>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${profitExcl >= 0 ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}>
              Marge {profitMarginPct}%
            </span>
          </div>
          <div className={`text-2xl font-semibold mt-2 ${profitExcl >= 0 ? 'text-success' : 'text-danger'}`}>
            {formatEuro(profitExcl)}
          </div>
          <div className="text-xs font-semibold text-ink-muted mt-3 pt-3 border-t border-line">
            Kosten excl. btw: <strong className="text-ink">{formatEuro(totalCostExcl)}</strong> · {period.incomes.length} inkomsten / {period.costs.length} kosten
          </div>
        </Card>

        <Card className="p-6 border border-line flex flex-col justify-between bg-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-subtle">
              BTW-aangifte deadline (België)
            </span>
            <CalendarClock size={16} className="text-ink-subtle" />
          </div>
          <div className="text-2xl font-semibold text-ink mt-2">{deadlineLabel}</div>
          <div className="text-xs font-semibold mt-3 pt-3 border-t border-line">
            {daysToDeadline > 0 ? (
              <span className={daysToDeadline <= 14 ? 'text-warning' : 'text-ink-muted'}>
                Nog {daysToDeadline} dagen voor indiening & betaling
              </span>
            ) : daysToDeadline === 0 ? (
              <span className="text-danger">Vandaag uiterste dag!</span>
            ) : (
              <span className="text-ink-subtle">Deadline was {Math.abs(daysToDeadline)} dagen geleden</span>
            )}
          </div>
        </Card>
      </div>

      {/* HERO CARD + SIMULATOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-card bg-ink text-white p-7 md:p-8 flex flex-col justify-between shadow-overlay border border-white/10 space-y-6">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
              <Calculator size={13} />
              {vatNetToPay > 0 ? 'Nog uit te geven om BTW op € 0 te krijgen' : 'BTW-balans is positief!'}
            </span>
            <div className="text-2xl font-semibold tracking-tight mt-2 text-accent">
              {vatNetToPay > 0 ? formatEuro(spendToZeroIncl) : formatEuro(Math.abs(vatNetToPay))}
            </div>
            <p className="text-xs text-white/75 mt-2 max-w-xl leading-relaxed">
              {vatNetToPay > 0 ? (
                <>
                  Geef dit bedrag <strong>incl. btw</strong> ({formatEuro(spendToZeroExcl)} excl. btw) nog uit aan 100% aftrekbare kosten met 21% btw, en je btw van <strong>{formatEuro(vatNetToPay)}</strong> voor Q{selectedQuarter} {selectedYear} staat exact op € 0.
                </>
              ) : (
                <>
                  Je hebt meer aftrekbare btw op kosten dan verschuldigde btw op inkomsten. Je trekt <strong>{formatEuro(Math.abs(vatNetToPay))}</strong> btw terug!
                </>
              )}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-white/70">BTW op inkomsten al gedekt door aftrekbare kosten</span>
              <span className="text-accent">{vatCoveredPct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all duration-200"
                style={{ width: `${vatCoveredPct}%` }}
              />
            </div>
          </div>

          {vatNetToPay > 0 && cashLeftAfterZeroSpend < 0 && (
            <div className="p-3.5 rounded-card bg-warning-soft border border-warning/25 flex items-start gap-2.5 text-xs text-warning">
              <AlertTriangle size={16} className="shrink-0 mt-0.5 text-warning" />
              <div>
                <strong className="text-white">Cashflow-let op:</strong> alles uitgeven om btw op € 0 te krijgen brengt je resterende cash op{' '}
                <strong className="text-warning">{formatEuro(cashLeftAfterZeroSpend)}</strong>.
              </div>
            </div>
          )}
        </div>

        {/* Investment Simulator */}
        <Card className="lg:col-span-5 p-6 border border-line flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-ink" />
                <h3 className="text-sm font-semibold text-ink">Investering Simulator ("Wat als...")</h3>
              </div>
              {simExcl > 0 && (
                <button
                  onClick={() => setSimExcl(0)}
                  className="text-xs font-medium text-ink-subtle hover:text-ink-muted cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <p className="text-xs text-ink-muted">
              Test snel het effect van een geplande aankoop op je btw én je overblijvende cash.
            </p>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Bedrag excl. (€)</label>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={simExcl || ''}
                  onChange={(e) => setSimExcl(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="bv. 2000"
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-ink-subtle">BTW tarief</label>
                <select
                  value={simVatRate}
                  onChange={(e) => setSimVatRate(Number(e.target.value))}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value={21}>21%</option>
                  <option value={12}>12%</option>
                  <option value={6}>6%</option>
                  <option value={0}>0%</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-ink-subtle">Aftrekbaar</label>
                <select
                  value={simDeductible}
                  onChange={(e) => setSimDeductible(Number(e.target.value))}
                  className="mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                >
                  <option value={100}>100%</option>
                  <option value={50}>50% (wagen)</option>
                  <option value={0}>0%</option>
                </select>
              </div>
            </div>

            {vatNetToPay > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {[500, 1000, 2500, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSimExcl(preset)}
                    className="px-2.5 py-1 rounded-control bg-hover hover:bg-selected hover:text-ink text-xs font-medium text-ink-muted cursor-pointer"
                  >
                    + €{preset.toLocaleString('nl-BE')} excl.
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 rounded-card bg-canvas border border-line space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-ink-muted font-semibold">Kost incl. btw:</span>
              <span className="font-semibold text-ink">{formatEuro(simInclCost)} (btw: -{formatEuro(simVatAdded)})</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted font-semibold">Nieuw BTW-saldo:</span>
              <span className={`font-semibold ${simNewVatNet <= 0 ? 'text-success' : 'text-warning'}`}>
                {simNewVatNet > 0 ? `${formatEuro(simNewVatNet)} te betalen` : `${formatEuro(Math.abs(simNewVatNet))} terug`}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-line">
              <span className="text-ink-muted font-semibold">Cash over na aankoop & btw:</span>
              <span className={`font-semibold ${simNewCashLeft < 0 ? 'text-danger' : 'text-ink'}`}>
                {formatEuro(simNewCashLeft)}
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* 5 KPI STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <Card className="p-4 border border-line">
          <div className="text-xs font-semibold text-ink-subtle">BTW op inkomsten</div>
          <div className="text-2xl font-semibold text-ink mt-1">{formatEuro(totalIncomeVat)}</div>
          <div className="text-xs text-ink-subtle mt-0.5">te betalen · excl. {formatEuro(totalIncomeExcl)}</div>
        </Card>

        <Card className="p-4 border border-line">
          <div className="text-xs font-semibold text-ink-subtle">BTW op kosten</div>
          <div className="text-2xl font-semibold text-success mt-1">{formatEuro(totalCostDeductibleVat)}</div>
          <div className="text-xs text-ink-subtle mt-0.5">af te trekken</div>
        </Card>

        <Card className={`p-4 border-2 ${vatNetToPay > 0 ? 'border-warning/25 bg-warning-soft' : 'border-success/25 bg-success-soft'}`}>
          <div className="text-xs font-semibold text-ink-muted">
            {vatNetToPay >= 0 ? 'BTW nog te betalen' : 'BTW terug te trekken'}
          </div>
          <div className={`text-2xl font-semibold mt-1 ${vatNetToPay > 0 ? 'text-warning' : 'text-success'}`}>
            {formatEuro(Math.abs(vatNetToPay))}
          </div>
          <div className="text-xs text-ink-muted mt-0.5">inkomsten min kosten</div>
        </Card>

        <Card className="p-4 border border-line">
          <div className="text-xs font-semibold text-ink-subtle">Kosten + btw te betalen</div>
          <div className="text-2xl font-semibold text-ink mt-1">{formatEuro(totalCostIncl + vatDue)}</div>
          <div className="text-xs text-ink-subtle mt-0.5">{formatEuro(totalCostIncl)} kosten + {formatEuro(vatDue)} btw</div>
        </Card>

        <Card className="p-4 border border-line col-span-2 lg:col-span-1">
          <div className="text-xs font-semibold text-ink-subtle">Over na btw & kosten</div>
          <div className={`text-2xl font-semibold mt-1 ${cashLeftNow < 0 ? 'text-danger' : 'text-ink'}`}>
            {formatEuro(cashLeftNow)}
          </div>
          <div className="text-xs text-ink-subtle mt-0.5">
            {usesBank ? (
              <>
                Banksaldo {formatEuro(bankBalance)} − {formatEuro(openCostIncl)} open kosten − {formatEuro(vatDue)} btw
                {unpaidIncomeIncl > 0 && <span className="block">Nog te ontvangen: {formatEuro(unpaidIncomeIncl)}</span>}
              </>
            ) : bankBalance === null ? (
              'Banksaldo niet beschikbaar: inkomsten min kosten en btw'
            ) : (
              'Afgesloten kwartaal: inkomsten min kosten en btw'
            )}
          </div>
        </Card>
      </div>

      <SocialContributionCard
        key={periodId}
        quarterLabel={`Q${selectedQuarter} ${selectedYear}`}
        standard={socialStandard}
        override={period.socialAmount}
        onStandard={saveSocialStandard}
        onOverride={(amount) => updatePeriod(() => ({ socialAmount: amount }))}
      />

      {/* INKOMSTEN (VERKOOPFACTUREN — READ-ONLY BILLIT) */}
      <Card className="p-6 space-y-4 border border-line">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="text-base font-semibold text-ink flex items-center gap-2">
              <Wallet size={18} className="text-ink" />
              Inkomsten
            </h2>
            <p className="text-xs text-ink-muted">
              {period.incomes.length} lijnen · Totaal incl. btw:{' '}
              <strong className="text-ink">{formatEuro(totalIncomeIncl)}</strong> · BTW:{' '}
              <strong className="text-ink">{formatEuro(totalIncomeVat)}</strong>
            </p>
          </div>
          <ManualLineForm kind="income" onAdd={(line) => addLine('incomes', line)} />
        </div>

        {period.incomes.length === 0 ? (
          <p className="text-xs text-ink-subtle text-center py-6">
            {billitLoading
              ? `Billit verkoopfacturen voor Q${selectedQuarter} ${selectedYear} worden geladen...`
              : `Geen verkoopfacturen gevonden in Billit voor Q${selectedQuarter} ${selectedYear}.`}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line text-xs font-semibold text-ink-subtle">
                  <th className="py-2.5 pr-4">Datum</th>
                  <th className="py-2.5 pr-4">Klant & Factuur</th>
                  <th className="py-2.5 pr-4">BTW %</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4 text-right">Excl. btw</th>
                  <th className="py-2.5 pr-4 text-right">BTW</th>
                  <th className="py-2.5 text-right">Totaal incl.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {period.incomes.map((inc) => (
                  <tr key={inc.id} className="hover:bg-hover">
                    <td className="py-2.5 pr-4 text-ink-muted font-medium whitespace-nowrap">{inc.billitDate || (isManual(inc) ? 'Handmatig' : '-')}</td>
                    <td className="py-2.5 pr-4 font-semibold text-ink">{inc.description}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">{renderVatBadge(inc.vatRate)}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      {renderPaid(inc, 'incomes')}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-semibold text-ink-muted whitespace-nowrap">{formatEuro(inc.exclVat)}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold text-ink whitespace-nowrap">{formatEuro(inc.vatAmount)}</td>
                    <td className="py-2.5 text-right font-semibold text-ink whitespace-nowrap">{formatEuro(inc.inclVat)}{renderRemove(inc, 'incomes')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* KOSTEN (AANKOOPFACTUREN — READ-ONLY BILLIT MET % BTW) */}
      <Card className="p-6 space-y-4 border border-line">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="text-base font-semibold text-ink flex items-center gap-2">
              <Receipt size={18} className="text-success" />
              Kosten en aftrekbare btw
            </h2>
            <p className="text-xs text-ink-muted">
              {period.costs.length + (socialAmount > 0 ? 1 : 0)} lijnen · Totaal incl. btw:{' '}
              <strong className="text-ink">{formatEuro(totalCostIncl)}</strong> · Aftrekbare btw:{' '}
              <strong className="text-success">{formatEuro(totalCostDeductibleVat)}</strong>
            </p>
          </div>
          <ManualLineForm kind="cost" onAdd={(line) => addLine('costs', line)} />
        </div>

        {period.costs.length === 0 && socialAmount === 0 ? (
          <p className="text-xs text-ink-subtle text-center py-6">
            {billitLoading
              ? `Billit aankoopfacturen voor Q${selectedQuarter} ${selectedYear} worden geladen...`
              : `Geen aankoopfacturen gevonden in Billit voor Q${selectedQuarter} ${selectedYear}.`}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line text-xs font-semibold text-ink-subtle">
                  <th className="py-2.5 pr-4">Datum</th>
                  <th className="py-2.5 pr-4">Leverancier & Factuur</th>
                  <th className="py-2.5 pr-4">BTW %</th>
                  <th className="py-2.5 pr-4">Aftrekbaar</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4 text-right">Excl. btw</th>
                  <th className="py-2.5 pr-4 text-right">BTW (aftrekbaar)</th>
                  <th className="py-2.5 text-right">Totaal incl.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {period.costs.map((cost) => {
                  const pct = cost.deductiblePct ?? 100;
                  const deductibleVat = round2((Number(cost.vatAmount) || 0) * (pct / 100));
                  return (
                    <tr key={cost.id} className="hover:bg-hover">
                      <td className="py-2.5 pr-4 text-ink-muted font-medium whitespace-nowrap">{cost.billitDate || (isManual(cost) ? 'Handmatig' : '-')}</td>
                      <td className="py-2.5 pr-4 font-semibold text-ink">{cost.description}</td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">{renderVatBadge(cost.vatRate)}</td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">
                        <select
                          value={pct}
                          onChange={(e) => updateLine('costs', cost.id, { deductiblePct: Number(e.target.value) })}
                          className="rounded-control px-2 py-1 text-xs text-ink-muted cursor-pointer border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                        >
                          <option value={100}>100%</option>
                          <option value={50}>50% (wagen)</option>
                          <option value={0}>0%</option>
                        </select>
                      </td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">{renderPaid(cost, 'costs')}</td>
                      <td className="py-2.5 pr-4 text-right font-semibold text-ink-muted whitespace-nowrap">{formatEuro(cost.exclVat)}</td>
                      <td className="py-2.5 pr-4 text-right font-semibold text-success whitespace-nowrap">
                        {formatEuro(deductibleVat)}
                        {pct < 100 && cost.vatAmount > 0 && (
                          <span className="block text-xs text-ink-subtle font-medium">
                            van {formatEuro(cost.vatAmount)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-ink whitespace-nowrap">{formatEuro(cost.inclVat)}{renderRemove(cost, 'costs')}</td>
                    </tr>
                  );
                })}
                {socialAmount > 0 && (
                  <tr className="hover:bg-hover">
                    <td className="py-2.5 pr-4 text-ink-muted font-medium whitespace-nowrap">Automatisch</td>
                    <td className="py-2.5 pr-4 font-semibold text-ink">Sociale bijdragen</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">{renderVatBadge(0)}</td>
                    <td className="py-2.5 pr-4 text-ink-subtle">-</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      {paidBadge(Boolean(period.socialPaid), () => updatePeriod((p) => ({ socialPaid: !p.socialPaid })))}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-semibold text-ink-muted whitespace-nowrap">{formatEuro(socialAmount)}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold text-ink-subtle whitespace-nowrap">{formatEuro(0)}</td>
                    <td className="py-2.5 text-right font-semibold text-ink whitespace-nowrap">{formatEuro(socialAmount)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
        </>
      )}
    </div>
  );
};
