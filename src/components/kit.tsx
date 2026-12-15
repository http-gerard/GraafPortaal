import * as React from 'react';
import { cn } from '../lib/utils';

/**
 * Bouwstenen van het Studio Graaf designsysteem.
 *
 * Regels:
 * - Kleuren, hoeken en schaduw komen uit de tokens in index.css, nooit als losse hex.
 * - Hoeken: rounded-control (knoppen, velden, rijen) en rounded-card (panelen).
 * - Tekst: text-xs (12), text-sm (14), text-base (16) en text-2xl (24).
 * - Dikte: font-medium voor labels en knoppen, font-semibold voor titels.
 * - Schaduw enkel op wat boven de pagina zweeft.
 */

export const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-panel';

type KitButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
};

export const KitButton = ({ className, variant = 'primary', type = 'button', ...props }: KitButtonProps) => (
  <button
    type={type}
    className={cn(
      'inline-flex h-11 sm:h-9 shrink-0 items-center justify-center gap-2 rounded-control px-3.5 text-sm font-medium whitespace-nowrap',
      'cursor-pointer transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45',
      focusRing,
      variant === 'primary' && 'bg-ink text-white hover:bg-ink/85',
      variant === 'secondary' && 'border border-line-strong bg-panel text-ink hover:bg-hover',
      variant === 'ghost' && 'text-ink-muted hover:bg-hover hover:text-ink',
      className
    )}
    {...props}
  />
);

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

const tones: Record<Tone, string> = {
  neutral: 'bg-hover text-ink-muted',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

export const Tag = ({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) => (
  <span className={cn('inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-medium', tones[tone])}>
    {children}
  </span>
);

interface PanelProps {
  title: string;
  count?: number;
  action?: { label: string; onClick: () => void };
  children: React.ReactNode;
}

export const Panel = ({ title, count, action, children }: PanelProps) => (
  <section className="overflow-hidden rounded-card border border-line bg-panel">
    <header className="flex min-h-12 items-center gap-2 border-b border-line px-4">
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      {count !== undefined && <span className="text-sm tabular-nums text-ink-subtle">{count}</span>}
      {action && (
        <KitButton variant="ghost" onClick={action.onClick} className="-mr-2 ml-auto h-11 px-2 sm:h-8">
          {action.label}
        </KitButton>
      )}
    </header>
    {children}
  </section>
);

/** Klikbare rij in een Panel. */
export const PanelRow = ({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    className={cn(
      'block w-full cursor-pointer px-4 py-3 text-left outline-none transition-colors duration-150 hover:bg-hover',
      'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink',
      className
    )}
    {...props}
  />
);

export const EmptyState = ({ children }: { children: React.ReactNode }) => (
  <p className="px-4 py-6 text-sm text-ink-subtle">{children}</p>
);

export const SkeletonRows = ({ rows = 3 }: { rows?: number }) => (
  <div className="divide-y divide-line" role="status" aria-label="Laden">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex items-center gap-4 px-4 py-4">
        <div className="h-3 w-1/2 rounded bg-selected motion-safe:animate-pulse" />
        <div className="ml-auto h-3 w-16 rounded bg-hover motion-safe:animate-pulse" />
      </div>
    ))}
  </div>
);

export const ProgressBar = ({ value, label }: { value: number; label: string }) => {
  const safe = Math.min(100, Math.max(0, value || 0));
  return (
    <div className="flex items-center gap-2.5">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={safe}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 w-20 overflow-hidden rounded-full bg-selected"
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${safe}%` }} />
      </div>
      <span className="w-9 text-right text-xs tabular-nums text-ink-muted">{safe}%</span>
    </div>
  );
};
