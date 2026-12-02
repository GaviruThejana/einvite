import { Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';

type Props = { src?: string; alt?: string; className?: string };

export function EventPhoto({ src, alt = 'Event setting', className = '' }: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <div className={`flex items-center justify-center bg-[#e6e9df] text-[#63735a] ${className}`} aria-hidden="true"><Sparkles className="h-9 w-9" /></div>;
  return <img src={src} alt={alt} loading="lazy" className={`object-cover ${className}`} onError={() => setFailed(true)} />;
}
