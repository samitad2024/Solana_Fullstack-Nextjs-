import type {
  MetricTrend,
  PaymentCategory,
  PaymentMethod,
  StudentStatus,
  UserRole,
  VerificationStatus,
} from '@/domain/entities';
import { formatETB } from '@/lib/format/money';
import type { Dictionary } from './dictionaries/en';

export function formatMessage(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`,
  );
}

export function translateStatus(
  dict: Dictionary,
  status: StudentStatus | VerificationStatus,
): string {
  return dict.enums.status[status] ?? status;
}

export function translatePaymentCategory(
  dict: Dictionary,
  category: PaymentCategory | string,
): string {
  const map = dict.enums.paymentCategory as Record<string, string>;
  return map[category] ?? category;
}

export function translatePaymentMethod(
  dict: Dictionary,
  method: PaymentMethod | string,
): string {
  const map = dict.enums.paymentMethod as Record<string, string>;
  return map[method] ?? method;
}

export function translateGender(dict: Dictionary, gender: string): string {
  const map = dict.enums.gender as Record<string, string>;
  return map[gender] ?? gender;
}

export function translateMachinery(dict: Dictionary, category: string): string {
  if (!category.trim()) return dict.common.notAvailable;
  const map = dict.enums.machinery as Record<string, string>;
  return map[category] ?? category;
}

export function translateRole(dict: Dictionary, role: UserRole): string {
  return role === 'SUPER_ADMIN' ? dict.common.superAdminLabel : dict.common.subAdminLabel;
}

export function translateErrorMessage(dict: Dictionary, message: string): string {
  if (!message) return dict.errors.unexpected;
  if (message === 'Invalid username or password.') return dict.errors.invalidCredentials;
  if (message === 'Authentication required.') return dict.errors.authRequired;
  if (message === 'Unable to sign in right now. Please try again.') {
    return dict.errors.unableToSignIn;
  }
  if (message === 'Unable to update password.') return dict.errors.unableToUpdatePassword;
  if (message === 'Username is required.') return dict.auth.usernameRequired;
  if (message === 'Password is required.') return dict.auth.passwordRequired;
  if (message === 'New password and confirmation do not match.') {
    return dict.auth.passwordMismatch;
  }
  if (
    message ===
    'An unexpected internal error occurred. Please quote the request ID to support.'
  ) {
    return dict.errors.unexpectedInternal;
  }

  const lockedMatch = /^Too many failed attempts\. Try again in (\d+) minutes\.$/.exec(message);
  if (lockedMatch?.[1]) {
    return formatMessage(dict.errors.tooManyAttempts, { minutes: lockedMatch[1] });
  }

  return message;
}

function formatCompactCurrencyDelta(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}ETB ${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${sign}ETB ${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return `${sign}ETB ${Math.round(abs).toLocaleString('en-US')}`;
}

export function translateTrendLabel(
  dict: Dictionary,
  trend: MetricTrend,
  kind: 'count' | 'currency' = 'count',
): string {
  if (trend.percentageChange !== null) {
    const sign = trend.percentageChange > 0 ? '+' : '';
    return `${sign}${trend.percentageChange}%`;
  }
  if (kind === 'currency') {
    return formatMessage(dict.dashboard.trends.newSuffix, {
      delta: formatCompactCurrencyDelta(trend.delta),
    });
  }
  const sign = trend.delta > 0 ? '+' : '';
  return formatMessage(dict.dashboard.trends.newSuffix, {
    delta: `${sign}${trend.delta.toLocaleString('en-US')}`,
  });
}

export function translateTrendTitle(
  dict: Dictionary,
  trend: MetricTrend,
  kind: 'count' | 'currency' = 'count',
): string {
  const fmt = (n: number) =>
    kind === 'currency' ? formatETB(n) : n.toLocaleString('en-US');

  if (trend.previous === 0 && trend.current === 0) {
    return formatMessage(dict.dashboard.trends.noChange, {
      zero: fmt(0),
      comparison: trend.comparisonLabel,
    });
  }
  if (trend.previous === 0) {
    return formatMessage(dict.dashboard.trends.noPriorBaseline, {
      from: fmt(0),
      to: fmt(trend.current),
      comparison: trend.comparisonLabel,
    });
  }
  return formatMessage(dict.dashboard.trends.change, {
    from: fmt(trend.previous),
    to: fmt(trend.current),
    comparison: trend.comparisonLabel,
  });
}
