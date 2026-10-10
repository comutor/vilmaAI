import { type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';

const URL_RE = /https?:\/\/[^\s<>"']+/gi;

function clean(raw: string): { url: string; trail: string } | null {
  const m = raw.match(/^(.*?)([.,;:!?)\]]*)$/);
  const url = m?.[1] ?? raw;
  const trail = m?.[2] ?? '';
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return { url: u.href, trail };
  } catch { return null; }
}

export function hasLink(text: string) {
  return (text.match(URL_RE) ?? []).some((r) => clean(r));
}

/** Renders plain text; only http/https URLs become links. Never injects HTML. */
export function SafeText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(URL_RE)) {
    const idx = m.index ?? 0;
    const c = clean(m[0]);
    if (!c) continue;
    if (idx > last) out.push(text.slice(last, idx));
    out.push(
      <a key={i++} href={c.url} target="_blank" rel="noopener noreferrer nofollow" data-testid={`link-resource-${i}`}
        className="inline-flex items-center gap-1 break-all text-[hsl(152_55%_68%)] underline underline-offset-2 hover:text-white">
        {c.url}<ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
      </a>,
    );
    if (c.trail) out.push(c.trail);
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <span className="whitespace-pre-wrap break-words">{out}</span>;
}
