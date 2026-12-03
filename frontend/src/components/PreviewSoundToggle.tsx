import { Volume2, VolumeX } from 'lucide-react';

export function PreviewSoundToggle({ soundOn, onToggle }: { soundOn: boolean; onToggle: () => void }) {
  return <button type="button" onClick={onToggle} aria-pressed={soundOn} aria-label={soundOn ? 'Turn preview sound off' : 'Turn preview sound on'} title={soundOn ? 'Sound On' : 'Sound Off'} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#dfe5d5] bg-white px-3 text-xs font-medium text-[#40543e] transition hover:bg-[#f5f7f2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#64866d] focus-visible:ring-offset-2">
    {soundOn ? <Volume2 aria-hidden="true" className="h-4 w-4" /> : <VolumeX aria-hidden="true" className="h-4 w-4" />}
    <span>{soundOn ? 'Sound On' : 'Sound Off'}</span>
  </button>;
}
