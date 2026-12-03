import { useCallback, useEffect, useRef, useState } from 'react';

export function setEmbeddedAnniversaryPreviewSound(enabled: boolean) {
  const frames = document.querySelectorAll<HTMLIFrameElement>('iframe[data-anniversary-preview="true"]');
  frames.forEach(frame => {
    const child = frame.contentWindow as (Window & { __einviteSetSoundState?: (value: boolean) => void }) | null;
    child?.__einviteSetSoundState?.(enabled);
  });
}

export function usePreviewSound(src?: string) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [soundOn, setSoundOn] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    if (soundOn && src) void audio.play().catch(() => setSoundOn(false));
  }, [src]);

  const toggleSound = useCallback(async () => {
    const next = !soundOn;
    const audio = audioRef.current;
    if (next && src && audio) {
      try { await audio.play(); }
      catch { setSoundOn(false); return; }
    } else if (!next) audio?.pause();
    setSoundOn(next);
  }, [soundOn, src]);

  return { audioRef, soundOn, toggleSound };
}
