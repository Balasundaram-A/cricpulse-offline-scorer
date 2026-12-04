import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { getInitials } from '../../utils/formatters';

export function Card({
  children,
  className = '',
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const interactive = onClick ? 'cursor-pointer active:scale-[0.99] transition-transform' : '';
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl bg-white dark:bg-surface-darkCard border border-slate-200/80 dark:border-slate-800 shadow-card ${interactive} ${className}`}
    >
      {children}
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'danger' | 'ghost' | 'outline';
type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  type = 'button',
  onClick,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-gradient-to-r from-emeraldDeep-700 via-emeraldDeep-800 to-navyDark-900 hover:from-emeraldDeep-600 hover:to-navyDark-800 text-white shadow-sm',
    secondary: 'bg-navyDark-900 hover:bg-navyDark-800 text-white dark:bg-slate-700 dark:hover:bg-slate-600',
    accent: 'bg-limeAccent-400 hover:bg-limeAccent-500 text-navyDark-950 font-bold shadow-sm',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
    ghost: 'bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200',
    outline:
      'border border-slate-300 dark:border-slate-700 bg-white dark:bg-surface-darkCard text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800',
  };

  const sizes: Record<ButtonSize, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-xl',
    md: 'px-4 py-2.5 text-sm rounded-xl',
    lg: 'px-5 py-3 text-base rounded-2xl',
    xl: 'px-6 py-3.5 text-base rounded-2xl',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none select-none ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'emerald' | 'lime' | 'navy' | 'amber' | 'rose' | 'sky' | 'neutral';
  className?: string;
}) {
  const tones = {
    emerald: 'bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-sky-300',
    lime: 'bg-lime-200 text-navyDark-950 dark:bg-limeAccent-400/20 dark:text-limeAccent-400',
    navy: 'bg-navyDark-900 text-white dark:bg-slate-800 dark:text-slate-100',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    rose: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    sky: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
    neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Avatar({
  name,
  image,
  color = '#0f2557',
  size = 'md',
}: {
  name: string;
  image?: string | null;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}) {
  const sizes = {
    xs: 'w-7 h-7 text-[10px]',
    sm: 'w-9 h-9 text-xs',
    md: 'w-11 h-11 text-sm',
    lg: 'w-14 h-14 text-base',
    xl: 'w-20 h-20 text-xl',
  };

  if (image) {
    return (
      <img
        src={image}
        alt={name}
        className={`${sizes[size]} rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }

  return (
    <div
      style={{ backgroundColor: color }}
      className={`${sizes[size]} rounded-2xl flex items-center justify-center font-extrabold text-white shrink-0 shadow-sm tracking-tight`}
    >
      {getInitials(name)}
    </div>
  );
}

export function Input({
  label,
  error,
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>}
      <input
        className={`w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-navyDark-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emeraldDeep-600 focus:outline-none focus:ring-2 focus:ring-emeraldDeep-600/20 ${className}`}
        {...props}
      />
      {error && <span className="block text-xs text-rose-600">{error}</span>}
    </label>
  );
}

export function Select({
  label,
  children,
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>}
      <select
        className={`w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-navyDark-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-emeraldDeep-600 focus:outline-none focus:ring-2 focus:ring-emeraldDeep-600/20 ${className}`}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-navyDark-950/65 backdrop-blur-xs"
          />
          <motion.div
            initial={{ y: '100%', opacity: 0.5 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.5 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-surface-darkCard p-5 shadow-2xl border border-slate-200 dark:border-slate-800 safe-bottom"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{title}</h3>
                {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onCancel} title={title}>
      <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">{message}</p>
      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} className="flex-1" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </BottomSheet>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="p-8 text-center flex flex-col items-center gap-3">
      <div className="w-14 h-14 rounded-2xl bg-emeraldDeep-50 dark:bg-emeraldDeep-900/40 text-emeraldDeep-700 dark:text-limeAccent-400 flex items-center justify-center">
        {icon}
      </div>
      <h4 className="text-base font-bold text-slate-900 dark:text-white">{title}</h4>
      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}

