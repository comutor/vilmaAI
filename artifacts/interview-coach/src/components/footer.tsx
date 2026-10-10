import { Link } from 'wouter';
import { FaInstagram, FaLinkedinIn, FaXTwitter, FaYoutube } from 'react-icons/fa6';
import { Brand } from '@/components/brand';

const services = [
  { href: '/prepare', label: 'Interview preparation' },
  { href: '/interview', label: 'Practice interview' },
  { href: '/progress', label: 'Progress tracking' },
  { href: '/history', label: 'Session history' },
];
const socials = [
  { name: 'Instagram', Icon: FaInstagram },
  { name: 'LinkedIn', Icon: FaLinkedinIn },
  { name: 'X', Icon: FaXTwitter },
  { name: 'YouTube', Icon: FaYoutube },
];

export function Footer() {
  return (
    <footer className="bg-[hsl(0_0%_7%)] text-white/80 mt-8" data-testid="footer">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-4 md:px-8">
        <div className="md:col-span-1">
          <Brand className="text-white" />
          <p className="mt-4 text-sm leading-relaxed text-white/60">A practice coach for students preparing for a first professional interview. Vilma coaches. It does not judge or screen you.</p>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-widest text-white/50">Services</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            {services.map((s) => <li key={s.href}><Link href={s.href} className="hover:text-white hover:underline" data-testid={`link-footer-${s.href.slice(1)}`}>{s.label}</Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-widest text-white/50">Legal</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/terms" className="hover:text-white hover:underline" data-testid="link-terms">Terms and conditions</Link></li>
            <li><Link href="/privacy" className="hover:text-white hover:underline" data-testid="link-privacy">Privacy</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-widest text-white/50">Social</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            {socials.map(({ name, Icon }) => (
              <li key={name} className="flex items-center gap-3" data-testid={`social-${name.toLowerCase()}`}>
                <span role="img" aria-label={`${name}, coming soon`} aria-disabled="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/60"><Icon className="h-4 w-4" /></span>
                <span className="text-white/70">{name}</span>
                <span className="rounded-full border border-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/50">Coming soon</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 py-5 text-center text-xs text-white/50">&copy; {new Date().getFullYear()} Vilma. All rights reserved.</div>
    </footer>
  );
}
