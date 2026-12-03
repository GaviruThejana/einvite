type Props = { value: number; onChange: (value: number) => void };

const MIN_ZOOM = 50;
const MAX_ZOOM = 150;
const STEP = 10;

export function PreviewZoomControls({ value, onChange }: Props) {
  const setZoom = (next: number) => onChange(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)));
  const button = 'grid h-9 w-9 place-items-center rounded-md border border-[#dfe5d5] bg-white text-base font-medium text-[#40543e] transition hover:bg-[#f1f4ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#64866d] disabled:cursor-not-allowed disabled:opacity-40';

  return <div className="inline-flex items-center gap-1 rounded-lg bg-[#eef1e8] p-1" role="group" aria-label="Preview zoom controls">
    <button type="button" className={button} aria-label="Zoom out" title="Zoom out" disabled={value <= MIN_ZOOM} onClick={() => setZoom(value - STEP)}>−</button>
    <button type="button" className="min-w-14 rounded-md px-2 py-2 text-xs font-medium tabular-nums text-[#40543e] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#64866d]" aria-label={`Current zoom ${value} percent. Click to reset zoom`} title="Reset zoom to 100%" onClick={() => setZoom(100)}>{value}%</button>
    <button type="button" className={button} aria-label="Zoom in" title="Zoom in" disabled={value >= MAX_ZOOM} onClick={() => setZoom(value + STEP)}>+</button>
  </div>;
}
