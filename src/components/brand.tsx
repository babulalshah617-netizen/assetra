import { Sparkles } from 'lucide-react';

type BrandProps = {
  compact?: boolean;
  light?: boolean;
};

export function AvronBrand({ compact = false, light = false }: BrandProps) {
  return (
    <div className={`brand-lockup ${compact ? 'brand-lockup-compact' : ''} ${light ? 'brand-lockup-light' : ''}`}>
      <img className="brand-logo" src="/image.png" alt="AVRON 360 — Hospital Asset Management" width={compact ? 48 : 128} height={compact ? 48 : 128} />
    </div>
  );
}

export function PartnerCredit({ compact = false }: { compact?: boolean }) {
  return (
    <div className="partner-credit">
      <Sparkles size={14} />
      <div>
        <span>{compact ? 'Pixel Pioneer' : 'Technology partner'}</span>
        {!compact && <strong>Pixel Pioneer TechX</strong>}
      </div>
    </div>
  );
}

export function BrandFooter() {
  return <p className="brand-footer">AVRON 360 <span>·</span> Developed by Pixel Pioneer TechX</p>;
}
