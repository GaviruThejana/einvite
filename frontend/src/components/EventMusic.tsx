import { Music2, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export function EventMusic({ src, title }: { src?: string; title: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const audio = audioRef.current;
    setPlaying(false);
    setError('');
    audio?.pause();
    if (audio) audio.currentTime = 0;
    return () => audio?.pause();
  }, [src]);

  if (!src) return null;
  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setError('');
    if (audio.paused) {
      try { await audio.play(); setPlaying(true); }
      catch { setPlaying(false); setError('Audio could not be played.'); }
    } else { audio.pause(); setPlaying(false); }
  };

  return <div className="mx-auto my-5 flex w-fit max-w-full items-center gap-3 rounded-full border border-amber-200/40 bg-[#100b0a]/90 px-4 py-2 text-sm text-amber-50 shadow-lg">
    <Music2 aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" />
    <span className="max-w-48 truncate">{title} soundtrack</span>
    <button type="button" onClick={() => void togglePlayback()} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-amber-200 px-3 text-xs font-semibold text-[#251609] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-100" aria-label={`${playing ? 'Pause' : 'Play'} invitation music`}>
      {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{playing ? 'Pause' : 'Play'}
    </button>
    <audio ref={audioRef} src={src} preload="none" onEnded={() => setPlaying(false)} onError={() => { setPlaying(false); setError('Audio could not be loaded.'); }} />
    {error && <span role="status" className="text-xs text-amber-200">{error}</span>}
  </div>;
}
