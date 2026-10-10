import { useState, type ReactNode } from 'react';
import { Check, Circle, Eye, EyeOff } from 'lucide-react';
import type { ProfileInput } from '@workspace/api-client-react';
import { countries, getRegions, passwordRules, type ProfileErrors } from '@/lib/geo';

export function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label className="lbl" htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" data-testid={`error-${id}`} className="mt-1 text-xs font-semibold text-destructive">{error}</p>}
    </div>
  );
}

export function ProfileFields({ value, onChange, errors, prefix }: { value: ProfileInput; onChange: (v: ProfileInput) => void; errors: ProfileErrors; prefix: string }) {
  const regions = getRegions(value.country);
  const set = (k: keyof ProfileInput) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  const a = (k: keyof ProfileInput) => ({ 'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `${prefix}-${k}-err` : undefined });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${prefix}-firstName`} label="First name" error={errors.firstName}>
          <input id={`${prefix}-firstName`} data-testid="input-first-name" className="field" autoComplete="given-name" maxLength={100} value={value.firstName} onChange={set('firstName')} {...a('firstName')} />
        </Field>
        <Field id={`${prefix}-lastName`} label="Last name" error={errors.lastName}>
          <input id={`${prefix}-lastName`} data-testid="input-last-name" className="field" autoComplete="family-name" maxLength={100} value={value.lastName} onChange={set('lastName')} {...a('lastName')} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${prefix}-country`} label="Country" error={errors.country}>
          <select id={`${prefix}-country`} data-testid="select-country" className="field" autoComplete="country" value={value.country}
            onChange={(e) => onChange({ ...value, country: e.target.value, region: '' })} {...a('country')}>
            <option value="" disabled>Select a country</option>
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </Field>
        <Field id={`${prefix}-region`} label="Region" error={errors.region} hint={!value.country ? 'Choose a country first.' : undefined}>
          <select id={`${prefix}-region`} data-testid="select-region" className="field disabled:opacity-60" disabled={!value.country} value={value.region} onChange={set('region')} {...a('region')}>
            <option value="" disabled>{value.country ? 'Select a region' : 'Select a country first'}</option>
            {regions.map((r, i) => <option key={`${r.value}-${i}`} value={r.value}>{r.name}</option>)}
          </select>
        </Field>
      </div>
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground pt-1">Optional</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${prefix}-city`} label="City" error={errors.city}>
          <input id={`${prefix}-city`} data-testid="input-city" className="field" autoComplete="address-level2" maxLength={150} value={value.city} onChange={set('city')} {...a('city')} />
        </Field>
        <Field id={`${prefix}-postalCode`} label="Postal code" error={errors.postalCode}>
          <input id={`${prefix}-postalCode`} data-testid="input-postal-code" className="field" autoComplete="postal-code" maxLength={30} value={value.postalCode} onChange={set('postalCode')} {...a('postalCode')} />
        </Field>
      </div>
      <Field id={`${prefix}-address`} label="Street address" error={errors.address}>
        <input id={`${prefix}-address`} data-testid="input-address" className="field" autoComplete="street-address" maxLength={300} value={value.address} onChange={set('address')} {...a('address')} />
      </Field>
    </div>
  );
}

export function PasswordField({ id, label, value, onChange, error, autoComplete, testid }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; autoComplete: string; testid: string }) {
  const [show, setShow] = useState(false);
  return (
    <Field id={id} label={label} error={error}>
      <div className="relative">
        <input id={id} data-testid={testid} className="field pr-11" type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value}
          onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}
          data-testid={`button-toggle-${id}`} className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </Field>
  );
}

export function PasswordChecklist({ password, confirm }: { password: string; confirm: string }) {
  const rules = [...passwordRules.map((r) => ({ id: r.id, label: r.label, ok: r.test(password) })), { id: 'match', label: 'Both passwords match', ok: confirm.length > 0 && confirm === password }];
  return (
    <ul aria-label="Password requirements" data-testid="list-password-rules" className="grid gap-1.5 rounded-xl bg-muted/60 p-3 text-sm sm:grid-cols-2" aria-live="polite">
      {rules.map((r) => (
        <li key={r.id} data-testid={`rule-${r.id}`} data-ok={r.ok} className={`pw-rule flex items-center gap-2 ${r.ok ? 'text-[hsl(var(--accent-foreground))] font-semibold' : 'text-muted-foreground'}`}>
          {r.ok ? <Check className="h-4 w-4 text-[hsl(var(--go))]" /> : <Circle className="h-3.5 w-3.5" />}
          <span>{r.label}<span className="sr-only">{r.ok ? ' met' : ' not met yet'}</span></span>
        </li>
      ))}
    </ul>
  );
}
