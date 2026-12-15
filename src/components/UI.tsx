import * as React from 'react';
import { cn } from '../lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'tertiary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants = {
      primary: 'bg-ink text-white hover:bg-ink/85',
      secondary: 'bg-panel text-ink border border-line-strong hover:bg-hover',
      tertiary: 'text-ink hover:bg-selected',
      ghost: 'text-ink-muted hover:text-ink hover:bg-selected',
    };

    const sizes = {
      sm: 'min-h-11 sm:min-h-8 px-2.5 py-1 text-sm',
      md: 'min-h-11 sm:min-h-9 px-3.5 py-1.5 text-sm',
      lg: 'min-h-11 px-4 py-2 text-sm',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-control whitespace-nowrap font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'healthy' | 'on-hold' | 'review' | 'default';
  children?: React.ReactNode;
  className?: string;
}

export const Badge = ({ className, variant = 'default', children, ...props }: BadgeProps) => {
  const variants = {
    healthy: 'bg-success-soft text-success',
    'on-hold': 'bg-hover text-ink-muted',
    review: 'bg-warning-soft text-warning',
    default: 'bg-info-soft text-info',
  };

  return (
    <div
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium',
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

export const Card = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'bg-white p-6 rounded-card border border-line transition-colors duration-200',
      className
    )}
    {...props}
  />
);
