import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

type Props = { title: string; children: ReactNode; close: () => void; className?: string };

export function Modal({ title, children, close, className = '' }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; }, [close]);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
      if (event.key === 'Tab' && dialogRef.current) {
        const controls = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'));
        if (!controls.length) return;
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    dialogRef.current?.querySelector<HTMLElement>('button, input, select, textarea')?.focus();
    return () => { document.removeEventListener('keydown', onKey); previousFocus?.focus(); };
  }, []);
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172a23]/40 p-4 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="dialog-title" className={`max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#fafbf8] p-6 shadow-2xl sm:p-8 ${className}`}>
      <div className="mb-6 flex items-center justify-between gap-4"><h2 id="dialog-title" className="font-serif text-3xl">{title}</h2><button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62836c]" aria-label="Close dialog" onClick={close}><X aria-hidden="true" /></button></div>{children}
    </div>
  </div>;
}
