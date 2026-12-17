import * as React from 'react';
import { Plus } from 'lucide-react';
import { Card, Button } from './UI';
import { BtwLineItem, formatEuro } from '../lib/portalApi';

const INPUT =
  'mt-1 w-full rounded-control px-3 min-h-11 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15';
const LABEL = 'text-xs font-semibold text-ink-subtle';

const round2 = (n: number) => Math.round(n * 100) / 100;
/** Leest "1.250,50" en "1250.50" allebei als 1250,5. */
export const parseAmount = (text: string) => {
  const clean = text.replace(/[€\s]/g, '');
  return Number(clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean);
};

/** Zelf een inkomst of kost toevoegen die niet in Billit staat, bijvoorbeeld om te simuleren. */
export const ManualLineForm: React.FC<{ kind: 'income' | 'cost'; onAdd: (line: BtwLineItem) => void }> = ({ kind, onAdd }) => {
  const [open, setOpen] = React.useState(false);
  const [description, setDescription] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [vatRate, setVatRate] = React.useState(21);
  const [deductible, setDeductible] = React.useState(100);
  const [error, setError] = React.useState('');
  const noun = kind === 'income' ? 'Inkomst' : 'Kost';

  if (!open) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} className="gap-1.5">
        <Plus size={14} /> {noun} toevoegen
      </Button>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const exclVat = round2(parseAmount(amount));
    if (!(exclVat > 0)) return setError('Vul een bedrag in, bijvoorbeeld 1250 of 1.250,50.');
    const vatAmount = round2((exclVat * vatRate) / 100);
    onAdd({
      id: `manual-${crypto.randomUUID()}`,
      description: description.trim(),
      mode: 'standard',
      exclVat,
      vatAmount,
      inclVat: round2(exclVat + vatAmount),
      vatRate,
      deductiblePct: kind === 'cost' ? deductible : 100,
      source: 'manual',
      billitPaid: false,
    });
    setDescription('');
    setAmount('');
    setError('');
    setOpen(false);
  };

  return (
    <form onSubmit={handleSubmit} className="w-full p-4 rounded-card bg-canvas border border-line space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <label className={`${LABEL} col-span-2 ${kind === 'income' ? '' : 'lg:col-span-1'}`}>
          Omschrijving
          <input required autoFocus value={description} onChange={(e) => setDescription(e.target.value)} className={INPUT} />
        </label>
        <label className={LABEL}>
          Bedrag excl. btw (€)
          <input required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT} />
        </label>
        <label className={LABEL}>
          Btw
          <select value={vatRate} onChange={(e) => setVatRate(Number(e.target.value))} className={INPUT}>
            {[21, 12, 6, 0].map((rate) => <option key={rate} value={rate}>{rate}%</option>)}
          </select>
        </label>
        {kind === 'cost' && (
          <label className={LABEL}>
            Btw aftrekbaar
            <select value={deductible} onChange={(e) => setDeductible(Number(e.target.value))} className={INPUT}>
              <option value={100}>100%</option>
              <option value={50}>50% (wagen)</option>
              <option value={0}>0%</option>
            </select>
          </label>
        )}
      </div>
      {error && <p role="alert" className="text-xs font-semibold text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>Annuleren</Button>
        <Button type="submit" size="sm">{noun} toevoegen</Button>
      </div>
    </form>
  );
};

/** Getalveld dat pas bewaart wanneer je het verlaat of op Enter drukt. */
const AmountField: React.FC<{ label: string; value: number | undefined; placeholder: string; onSave: (value: number | undefined) => void }> = ({
  label,
  value,
  placeholder,
  onSave,
}) => {
  const asText = value === undefined ? '' : String(value).replace('.', ',');
  const [text, setText] = React.useState(asText);
  React.useEffect(() => setText(asText), [asText]);

  const commit = () => {
    const next = text.trim() ? parseAmount(text) : undefined;
    if (next !== undefined && !(next >= 0)) return setText(asText);
    if (next !== value) onSave(next === undefined ? undefined : round2(next));
  };

  return (
    <label className={LABEL}>
      {label}
      <input
        inputMode="decimal"
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className={INPUT}
      />
    </label>
  );
};

interface SocialProps {
  quarterLabel: string;
  standard: number;
  override?: number;
  onStandard: (amount: number) => void;
  onOverride: (amount: number | undefined) => void;
}

export const SocialContributionCard: React.FC<SocialProps> = ({ quarterLabel, standard, override, onStandard, onOverride }) => (
  <Card className="p-6 border border-line space-y-4">
    <div>
      <h2 className="text-base font-semibold text-ink">Sociale bijdragen</h2>
      <p className="text-xs text-ink-muted mt-1">
        {standard > 0
          ? 'Telt elk kwartaal automatisch mee als kost, zonder btw.'
          : 'Vul het bedrag voor jullie samen in. Het telt daarna elk kwartaal automatisch mee als kost, zonder btw.'}
      </p>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
      <AmountField label="Elk kwartaal (€)" value={standard || undefined} placeholder="Nog in te vullen" onSave={(v) => onStandard(v || 0)} />
      <AmountField label={`Ander bedrag voor ${quarterLabel} (€)`} value={override} placeholder={`Standaard: ${formatEuro(standard)}`} onSave={onOverride} />
    </div>
  </Card>
);
