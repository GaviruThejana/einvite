import { Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';

type Props = { src?: string; fallbackSrc?: string; alt?: string; className?: string };

export function EventPhoto({ src, fallbackSrc, alt = 'Event setting', className = '' }: Props) {
  const [failed, setFailed] = useState<'primary' | 'fallback' | ''>('');
  useEffect(() => setFailed(''), [src, fallbackSrc]);
  const image = failed === 'primary' ? fallbackSrc : failed === 'fallback' ? '' : src || fallbackSrc;
  if (!image) return <div className={`flex items-center justify-center bg-[#e6e9df] text-[#63735a] ${className}`} aria-hidden="true"><Sparkles className="h-9 w-9" /></div>;
  return <img src={image} alt={alt} loading="lazy" className={`object-cover ${className}`} onError={() => setFailed(image === fallbackSrc ? 'fallback' : 'primary')} />;
}
