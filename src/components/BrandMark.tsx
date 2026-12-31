export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0E3A38" />
      <path d="M7 22.5V9.5h3.2v13H7Zm5.2 0V13h3.2v9.5h-3.2Zm5.2 0V11h3.2v11.5h-3.2Z" fill="#6BE0CB" />
      <path d="M22.2 9.2h2.6v8.2l-2.6 2.4V9.2Z" fill="#F3F7F8" />
      <circle cx="23.5" cy="22.4" r="1.5" fill="#F3F7F8" />
    </svg>
  );
}

export function Wordmark({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <BrandMark size={compact ? 26 : 28} />
      {!compact ? (
        <span className={`text-[15px] font-semibold tracking-[-0.02em] ${light ? "text-white" : "text-foreground"}`}>
          İSG<span className={light ? "text-[#6BE0CB]" : "text-primary"}>Vizyon</span>
        </span>
      ) : null}
    </span>
  );
}
