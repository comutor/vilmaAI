import { allCountries } from 'country-region-data';
import type { ProfileInput } from '@workspace/api-client-react';

export type RegionOption = { name: string; value: string };
export type CountryOption = { name: string; code: string; regions: RegionOption[] };

// Full dataset, nothing truncated. Region value falls back to the name when a code is empty.
export const countries: CountryOption[] = allCountries
  .map(([name, code, regions]) => ({
    name,
    code,
    regions: regions
      .map(([n, c]) => ({ name: n, value: c || n }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const byCode = new Map(countries.map((c) => [c.code, c]));
export const getCountry = (code: string) => byCode.get(code);
export const getRegions = (code: string) => byCode.get(code)?.regions ?? [];

export const emptyProfile: ProfileInput = { firstName: '', lastName: '', country: '', region: '', city: '', address: '', postalCode: '' };

export function cleanProfile(p: ProfileInput): ProfileInput {
  return {
    firstName: p.firstName.trim(), lastName: p.lastName.trim(), country: p.country, region: p.region,
    city: p.city.trim(), address: p.address.trim(), postalCode: p.postalCode.trim(),
  };
}

export type ProfileErrors = Partial<Record<keyof ProfileInput, string>>;

export function validateProfile(raw: ProfileInput): ProfileErrors {
  const p = cleanProfile(raw);
  const e: ProfileErrors = {};
  if (!p.firstName) e.firstName = 'Enter your first name.';
  else if (p.firstName.length > 100) e.firstName = 'Keep this under 100 characters.';
  if (!p.lastName) e.lastName = 'Enter your last name.';
  else if (p.lastName.length > 100) e.lastName = 'Keep this under 100 characters.';
  const c = getCountry(p.country);
  if (!c) e.country = 'Choose your country.';
  else if (!c.regions.some((r) => r.value === p.region)) e.region = 'Choose your region.';
  if (p.city.length > 150) e.city = 'Keep this under 150 characters.';
  if (p.address.length > 300) e.address = 'Keep this under 300 characters.';
  if (p.postalCode.length > 30) e.postalCode = 'Keep this under 30 characters.';
  return e;
}

export const passwordRules = [
  { id: 'len', label: 'At least 8 characters', test: (s: string) => s.length >= 8 },
  { id: 'upper', label: 'An uppercase letter', test: (s: string) => /[A-Z]/.test(s) },
  { id: 'lower', label: 'A lowercase letter', test: (s: string) => /[a-z]/.test(s) },
  { id: 'digit', label: 'A digit', test: (s: string) => /[0-9]/.test(s) },
  { id: 'symbol', label: 'A symbol', test: (s: string) => /[^A-Za-z0-9\s]/.test(s) },
];
export const passwordOk = (s: string) => passwordRules.every((r) => r.test(s));

// Draft holds names and location ONLY. Never email or password.
const KEY = 'vilma.profileDraft';
export function saveDraft(p: ProfileInput) {
  try { sessionStorage.setItem(KEY, JSON.stringify(cleanProfile(p))); } catch { /* draft is best-effort */ }
}
export function loadDraft(): ProfileInput | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<ProfileInput>;
    return { ...emptyProfile, ...Object.fromEntries(Object.entries(d).filter(([k, v]) => k in emptyProfile && typeof v === 'string')) };
  } catch { return null; }
}
export function clearDraft() {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}
