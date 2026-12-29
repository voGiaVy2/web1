export default function BrandLogo({ className = "brand-mark" }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect
        x="14"
        y="8"
        width="38"
        height="44"
        rx="8"
        fill="var(--logo-card-back)"
        transform="rotate(8 33 30)"
      />
      <rect
        x="12"
        y="10"
        width="38"
        height="44"
        rx="8"
        fill="var(--logo-card-mid)"
        transform="rotate(3 31 32)"
      />
      <rect x="10" y="12" width="38" height="44" rx="8" fill="var(--accent)" />
      <rect x="17" y="20" width="12" height="12" rx="2.5" stroke="#fff" strokeWidth="2.5" />
      <rect x="20.5" y="23.5" width="5" height="5" rx="1" fill="#fff" />
      <rect x="33" y="21" width="9" height="3" rx="1.5" fill="rgba(255,255,255,0.85)" />
      <rect x="33" y="28" width="6" height="3" rx="1.5" fill="rgba(255,255,255,0.75)" />
      <rect x="17" y="38" width="24" height="3" rx="1.5" fill="rgba(255,255,255,0.9)" />
      <rect x="17" y="45" width="15" height="3" rx="1.5" fill="rgba(255,255,255,0.65)" />
    </svg>
  );
}
