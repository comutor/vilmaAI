export const logoSrc = `${import.meta.env.BASE_URL}logo.svg`;
export function Brand({ className = '' }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2.5 ${className}`}>
      <img src={logoSrc} alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
      <span className="text-xl font-extrabold tracking-tight leading-none">Vilma</span>
    </span>
  );
}
