import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, KeyboardEvent as RKeyboardEvent, ReactElement, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion';
import type { MotionValue, PanInfo, Variants } from 'framer-motion';
import { getPublicInvitation } from '../services/invitations';
import { submitRsvp } from '../services/rsvps';
import { useCountdown } from '../hooks/useCountdown';
import { media } from '../services/api';
import type { EventData } from '../types/models';
import { emailIsValid, getApiMessage } from '../utils/format';

/* ───────────────────────── Types ───────────────────────── */

type Invitation = {
  id: string;
  slug: string;
  title: string;
  date: string;
  venue: string;
  data: EventData;
  template: { category: string };
};
type Status = 'ATTENDING' | 'DECLINED' | 'MAYBE';
type RsvpDraft = {
  guestName: string;
  email: string;
  phone: string;
  status: Status;
  guestCount: string;
  dietary: string;
  message: string;
};

/* ───────────────────────── Helpers ───────────────────────── */

const FACE: CSSProperties = { backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const press = (fn: () => void) => (ev: RKeyboardEvent<HTMLElement>) => {
  if (ev.key === 'Enter' || ev.key === ' ') {
    ev.preventDefault();
    fn();
  }
};
const errMsg = (err: unknown, fallback: string) => {
  return getApiMessage(err, fallback);
};
const spring = { type: 'spring' as const, stiffness: 120, damping: 16 };

const THEME: Record<string, { bg: string; ink: string; accent: string }> = {
  WEDDING: { bg: 'bg-gradient-to-b from-[#fbf6ea] via-[#f6ecd6] to-[#ecdcb4]', ink: 'text-amber-900/70', accent: '#b8902b' },
  BIRTHDAY: { bg: 'bg-gradient-to-br from-violet-200 via-fuchsia-100 to-orange-100', ink: 'text-fuchsia-900/70', accent: '#d946ef' },
  ENGAGEMENT: { bg: 'bg-gradient-to-br from-slate-950 via-indigo-950 to-rose-950', ink: 'text-white/60', accent: '#c4b5fd' },
  ANNIVERSARY: { bg: 'bg-gradient-to-br from-zinc-950 via-slate-900 to-stone-900', ink: 'text-white/60', accent: '#e7c766' },
  CORPORATE: { bg: 'bg-gradient-to-b from-slate-100 via-slate-200 to-slate-300', ink: 'text-slate-600', accent: '#2563eb' },
};
const themeOf = (e: Invitation) => THEME[e.template?.category] ?? THEME.CORPORATE;
const accentOf = (e: Invitation) => str(e.data?.color) || themeOf(e).accent;

/* ───────────────────────── 3D tilt + parallax ───────────────────────── */

const TiltCtx = createContext<{ x: MotionValue<number>; y: MotionValue<number> } | null>(null);

function Tilt({
  children,
  max = 12,
  gyro = false,
  round = 'rounded-3xl',
  className = '',
}: {
  children: ReactNode;
  max?: number;
  gyro?: boolean;
  round?: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 140, damping: 18 });
  const sy = useSpring(py, { stiffness: 140, damping: 18 });
  const rotateY = useTransform(sx, [0, 1], [-max, max]);
  const rotateX = useTransform(sy, [0, 1], [max, -max]);
  const gx = useTransform(sx, (v) => `${v * 100}%`);
  const gy = useTransform(sy, (v) => `${v * 100}%`);
  const glare = useMotionTemplate`radial-gradient(circle at ${gx} ${gy}, rgba(255,255,255,0.38), rgba(255,255,255,0.08) 35%, transparent 60%)`;

  useEffect(() => {
    if (!gyro || reduce) return;
    const h = (ev: DeviceOrientationEvent) => {
      if (ev.gamma == null || ev.beta == null) return;
      px.set(0.5 + clamp(ev.gamma / 45, -1, 1) / 2);
      py.set(0.5 + clamp((ev.beta - 40) / 45, -1, 1) / 2);
    };
    window.addEventListener('deviceorientation', h);
    return () => window.removeEventListener('deviceorientation', h);
  }, [gyro, reduce, px, py]);

  const move = (ev: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || reduce) return;
    px.set(clamp((ev.clientX - r.left) / r.width, 0, 1));
    py.set(clamp((ev.clientY - r.top) / r.height, 0, 1));
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
  };
  const ask = () => {
    if (!gyro || asked.current || typeof DeviceOrientationEvent === 'undefined') return;
    asked.current = true;
    const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    D.requestPermission?.().catch(() => undefined);
  };

  return (
    <TiltCtx.Provider value={{ x: sx, y: sy }}>
      <div className={className} style={{ perspective: 1200 }}>
        <motion.div
          ref={ref}
          onPointerMove={move}
          onPointerLeave={reset}
          onPointerCancel={reset}
          onPointerDown={ask}
          className="relative"
          style={{
            rotateX: reduce ? 0 : rotateX,
            rotateY: reduce ? 0 : rotateY,
            transformStyle: 'preserve-3d',
            touchAction: 'pan-y',
          }}
        >
          {children}
          {!reduce && (
            <motion.div
              aria-hidden
              className={`pointer-events-none absolute inset-0 mix-blend-overlay ${round}`}
              style={{ background: glare, transform: 'translateZ(2px)' }}
            />
          )}
        </motion.div>
      </div>
    </TiltCtx.Provider>
  );
}

/** Flat parallax layer: shifts against the pointer for a sense of depth. */
function Layer({ depth = 10, className = '', children }: { depth?: number; className?: string; children: ReactNode }) {
  const c = useContext(TiltCtx);
  const idle = useMotionValue(0.5);
  const reduce = useReducedMotion();
  const x = useTransform(c ? c.x : idle, [0, 1], [-depth, depth]);
  const y = useTransform(c ? c.y : idle, [0, 1], [-depth, depth]);
  return (
    <motion.div className={className} style={{ x: reduce ? 0 : x, y: reduce ? 0 : y }}>
      {children}
    </motion.div>
  );
}

function Flip({
  flipped,
  toggle,
  front,
  back,
  labelFront,
  labelBack,
  className = 'h-[27rem]',
  round = 'rounded-3xl',
}: {
  flipped: boolean;
  toggle: () => void;
  front: ReactNode;
  back: ReactNode;
  labelFront: string;
  labelBack: string;
  className?: string;
  round?: string;
}) {
  const face = `absolute inset-0 cursor-pointer overflow-hidden outline-none focus-visible:ring-4 focus-visible:ring-white/80 ${round}`;
  return (
    <motion.div
      className={`relative w-full ${className}`}
      style={{ transformStyle: 'preserve-3d' }}
      animate={{ rotateY: flipped ? 180 : 0 }}
      transition={{ type: 'spring', stiffness: 70, damping: 13 }}
    >
      <div
        role="button"
        tabIndex={flipped ? -1 : 0}
        aria-hidden={flipped}
        aria-label={labelFront}
        onClick={toggle}
        onKeyDown={press(toggle)}
        className={face}
        style={FACE}
      >
        {front}
      </div>
      <div
        role="button"
        tabIndex={flipped ? 0 : -1}
        aria-hidden={!flipped}
        aria-label={labelBack}
        onClick={toggle}
        onKeyDown={press(toggle)}
        className={face}
        style={{ ...FACE, transform: 'rotateY(180deg)' }}
      >
        {back}
      </div>
    </motion.div>
  );
}

/* ───────────────────────── Countdown ───────────────────────── */

function toParts(raw: unknown) {
  let ms = NaN;
  if (typeof raw === 'number') ms = raw;
  else if (typeof raw === 'string') {
    const match = raw.match(/^(\d+)d\s+(\d+)h\s+(\d+)m\s+(\d+)s$/);
    if (match) ms = ((Number(match[1]) * 24 + Number(match[2])) * 60 * 60 + Number(match[3]) * 60 + Number(match[4])) * 1000;
  }
  else if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const n = (k: string) => (typeof o[k] === 'number' ? (o[k] as number) : undefined);
    const direct = n('ms') ?? n('remaining') ?? n('total') ?? n('diff');
    if (direct !== undefined) ms = direct;
    else {
      const d = n('days') ?? n('d');
      const h = n('hours') ?? n('h');
      const m = n('minutes') ?? n('m');
      const s = n('seconds') ?? n('s');
      if ([d, h, m, s].some((x) => x !== undefined)) ms = ((d ?? 0) * 86400 + (h ?? 0) * 3600 + (m ?? 0) * 60 + (s ?? 0)) * 1000;
    }
  }
  if (!Number.isFinite(ms)) return null;
  const t = Math.max(0, Math.floor(ms / 1000));
  return { done: t === 0, d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}

function Cell({ v, label, dark }: { v: number; label: string; dark: boolean }) {
  const s = String(v).padStart(2, '0');
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={`relative h-14 w-12 overflow-hidden rounded-xl border shadow-md sm:h-16 sm:w-14 ${
          dark ? 'border-white/20 bg-white/10 text-white' : 'border-black/10 bg-white text-stone-800'
        }`}
        style={{ perspective: 300 }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={s}
            initial={{ rotateX: -90, opacity: 0 }}
            animate={{ rotateX: 0, opacity: 1 }}
            exit={{ rotateX: 90, opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="absolute inset-0 grid place-items-center font-serif text-xl tabular-nums sm:text-2xl"
          >
            {s}
          </motion.span>
        </AnimatePresence>
        <span className={`pointer-events-none absolute inset-x-0 top-1/2 h-px ${dark ? 'bg-white/20' : 'bg-black/10'}`} />
      </div>
      <span className={`text-[11px] tracking-wide ${dark ? 'text-white/70' : 'text-stone-500'}`}>{label}</span>
    </div>
  );
}

function Countdown({ date, dark = false }: { date: string; dark?: boolean }) {
  const p = toParts(useCountdown(date));
  if (!p) return null;
  if (p.done)
    return <p className={`font-serif text-lg italic ${dark ? 'text-white/90' : 'text-stone-700'}`}>The moment is here.</p>;
  return (
    <div className="flex items-start justify-center gap-2 sm:gap-3" role="timer" aria-label="Time until the event">
      <Cell v={p.d} label="Days" dark={dark} />
      <Cell v={p.h} label="Hours" dark={dark} />
      <Cell v={p.m} label="Minutes" dark={dark} />
      <Cell v={p.s} label="Seconds" dark={dark} />
    </div>
  );
}

/* ───────────────────────── Lightbox + Gallery ───────────────────────── */

function Lightbox({ images, index, onClose, onIndex }: { images: string[]; index: number; onClose: () => void; onIndex: (i: number) => void }) {
  const [dir, setDir] = useState(1);
  const closeRef = useRef<HTMLButtonElement>(null);
  const go = useCallback(
    (d: number) => {
      setDir(d);
      onIndex((index + d + images.length) % images.length);
    },
    [index, images.length, onIndex],
  );

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      opener?.focus?.();
    };
  }, []);

  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
      else if (ev.key === 'ArrowRight') go(1);
      else if (ev.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [go, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -80) go(1);
    else if (info.offset.x > 80) go(-1);
  };
  const btn =
    'grid h-11 w-11 place-items-center rounded-full bg-white/15 text-xl text-white backdrop-blur transition hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Photo gallery"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <button ref={closeRef} type="button" onClick={onClose} aria-label="Close gallery" className={`${btn} absolute right-4 top-4`}>
        ✕
      </button>
      <span className="absolute left-4 top-6 text-sm text-white/80">
        {index + 1} / {images.length}
      </span>
      {images.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={(ev) => {
              ev.stopPropagation();
              go(-1);
            }}
            className={`${btn} absolute left-3 top-1/2 -translate-y-1/2`}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next photo"
            onClick={(ev) => {
              ev.stopPropagation();
              go(1);
            }}
            className={`${btn} absolute right-3 top-1/2 -translate-y-1/2`}
          >
            ›
          </button>
        </>
      )}
      <AnimatePresence mode="wait" custom={dir}>
        <motion.img
          key={index}
          src={media(images[index])}
          alt={`Event photo ${index + 1}`}
          custom={dir}
          variants={{
            enter: (d: number) => ({ opacity: 0, x: d * 70, scale: 0.94 }),
            center: { opacity: 1, x: 0, scale: 1 },
            exit: (d: number) => ({ opacity: 0, x: d * -70, scale: 0.94 }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.25 }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.3}
          onDragEnd={onDragEnd}
          onClick={(ev) => ev.stopPropagation()}
          className="max-h-[82vh] max-w-full select-none rounded-xl object-contain shadow-2xl"
          draggable={false}
        />
      </AnimatePresence>
    </motion.div>,
    document.body,
  );
}

function Gallery({ images }: { images: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4" style={{ perspective: 900 }}>
        {images.map((u, i) => (
          <motion.button
            key={u}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`Open photo ${i + 1} of ${images.length}`}
            whileHover={{ y: -6, rotateX: 6, rotateY: -5, scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
            transition={spring}
            className="aspect-square overflow-hidden rounded-2xl shadow-md outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-stone-700 hover:shadow-xl"
          >
            <img src={media(u)} alt="" loading="lazy" className="h-full w-full object-cover" />
          </motion.button>
        ))}
      </div>
      <AnimatePresence>{open !== null && <Lightbox images={images} index={open} onClose={close} onIndex={setOpen} />}</AnimatePresence>
    </>
  );
}

/* ───────────────────────── Event details ───────────────────────── */

const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } };
const item: Variants = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: spring } };

function Details({ e }: { e: Invitation }) {
  const d = e.data ?? {};
  const accent = accentOf(e);
  const when = useMemo(() => {
    const t = new Date(e.date);
    return Number.isNaN(t.getTime()) ? 'Date to be announced.' : t.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' });
  }, [e.date]);
  const map = str(d.mapUrl);
  const message = str(d.message);
  const dress = str(d.dress);
  const agenda = useMemo(() => {
    const a = d.agenda;
    const arr = Array.isArray(a) ? a : typeof a === 'string' ? a.split(',') : [];
    return arr.map((x) => str(x)).filter(Boolean);
  }, [d.agenda]);
  const images = useMemo(() => {
    const all = [str(d.imageUrl), ...(Array.isArray(d.gallery) ? d.gallery.map(str) : [])].filter(Boolean);
    return Array.from(new Set(all)).slice(0, 8);
  }, [d.imageUrl, d.gallery]);

  return (
    <motion.section
      variants={list}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.1 }}
      className="mt-6 space-y-6 rounded-3xl bg-white/90 p-6 text-stone-800 shadow-xl backdrop-blur sm:p-8"
      aria-label="Event details"
    >
      <motion.div variants={item}>
        <p className="text-sm text-stone-500">When</p>
        <p className="font-serif text-xl leading-snug">{when}</p>
      </motion.div>
      <motion.div variants={item} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-stone-500">Where</p>
          <p className="font-serif text-xl leading-snug">{e.venue}</p>
        </div>
        {(map.startsWith('http://') || map.startsWith('https://')) && (
          <a
            href={map}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[2.75rem] items-center rounded-full px-5 text-sm font-medium text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-stone-300"
            style={{ background: '#365841' }}
          >
            Directions
          </a>
        )}
      </motion.div>
      {message && (
        <motion.blockquote variants={item} className="border-l-2 pl-4 font-serif text-lg italic leading-relaxed text-stone-700" style={{ borderColor: accent }}>
          {message}
        </motion.blockquote>
      )}
      {dress && (
        <motion.div variants={item} className="flex items-center gap-3">
          <span className="text-sm text-stone-500">Dress code</span>
          <span className="rounded-full border px-4 py-1.5 text-sm font-medium" style={{ borderColor: accent, color: '#44403c' }}>
            {dress}
          </span>
        </motion.div>
      )}
      {agenda.length > 0 && (
        <motion.div variants={item}>
          <p className="mb-3 text-sm text-stone-500">Agenda</p>
          <ol className="relative space-y-4 pl-1">
            <span aria-hidden className="absolute bottom-3 left-[1.05rem] top-3 w-px bg-stone-200" />
            {agenda.map((a, i) => (
              <li key={`${a}-${i}`} className="relative flex items-start gap-4">
                <span className="z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold text-white shadow" style={{ background: accent }}>
                  {i + 1}
                </span>
                <span className="pt-1 leading-snug">{a}</span>
              </li>
            ))}
          </ol>
        </motion.div>
      )}
      {images.length > 0 && (
        <motion.div variants={item}>
          <p className="mb-3 text-sm text-stone-500">Gallery</p>
          <Gallery images={images} />
        </motion.div>
      )}
    </motion.section>
  );
}

/* ───────────────────────── Category templates ───────────────────────── */

const hint = (dark: boolean) => `text-sm ${dark ? 'text-white/70' : 'text-stone-500'}`;

function Wedding({ e }: { e: Invitation }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const flap = 'linear-gradient(180deg,#ecd9a2,#d9b66b)';
  const gold: CSSProperties = {
    backgroundImage: 'linear-gradient(135deg,#7a5a14,#d4af37 40%,#f5e6a8 55%,#a8801f)',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    textShadow: 'none',
  };
  return (
    <div>
      <motion.div
        initial={false}
        animate={open ? { height: 0, opacity: 0 } : { height: 'auto', opacity: 1 }}
        transition={{ delay: open ? 1.3 : 0, duration: 0.5 }}
        style={{ pointerEvents: open ? 'none' : 'auto' }}
      >
        <Tilt max={7} round="rounded-lg">
          <div className="relative mx-auto aspect-[3/2] w-full max-w-md" style={{ transformStyle: 'preserve-3d' }}>
            <div className="absolute inset-0 rounded-lg shadow-[0_30px_50px_-20px_rgba(120,85,20,.55)]" style={{ background: 'linear-gradient(160deg,#f1dfae,#d1ab5c)' }} />
            <motion.div
              aria-hidden
              className="absolute inset-x-[7%] bottom-[8%] top-[12%] rounded-sm shadow"
              style={{ background: 'linear-gradient(#fffdf6,#f4e9cf)', zIndex: 2 }}
              animate={{ y: open ? '-42%' : '0%' }}
              transition={{ delay: open ? 0.55 : 0, ...spring }}
            />
            <div aria-hidden className="absolute inset-0 rounded-lg" style={{ zIndex: 3 }}>
              <div className="absolute inset-0" style={{ clipPath: 'polygon(0 0,50% 55%,0 100%)', background: 'linear-gradient(90deg,#d9b66b,#e6c982)' }} />
              <div className="absolute inset-0" style={{ clipPath: 'polygon(100% 0,50% 55%,100% 100%)', background: 'linear-gradient(270deg,#d3ad5e,#e6c982)' }} />
              <div className="absolute inset-0" style={{ clipPath: 'polygon(0 100%,50% 42%,100% 100%)', background: 'linear-gradient(0deg,#e8cf8e,#d6b266)' }} />
            </div>
            <motion.div
              aria-hidden
              className="absolute inset-x-0 top-0 h-[56%]"
              style={{ transformOrigin: 'top', clipPath: 'polygon(0 0,100% 0,50% 100%)', background: flap, backfaceVisibility: 'visible' }}
              animate={{ rotateX: open ? 180 : 0, zIndex: open ? 1 : 4 }}
              transition={{ duration: reduce ? 0 : 0.8, ease: 'easeInOut' }}
            />
            <motion.button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Break the seal and open the invitation"
              className="absolute left-1/2 top-[56%] z-[5] grid h-[4.5rem] w-[4.5rem] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-amber-200"
              style={{
                background: 'radial-gradient(circle at 35% 30%,#d8454f,#8d1423 70%)',
                boxShadow: '0 6px 14px rgba(90,10,20,.5), inset 0 2px 4px rgba(255,255,255,.35), inset 0 -4px 8px rgba(0,0,0,.35)',
              }}
              animate={open ? { scale: 0.2, opacity: 0, rotate: 40 } : reduce ? {} : { scale: [1, 1.07, 1] }}
              transition={open ? { duration: 0.35 } : { repeat: Infinity, duration: 2.4 }}
              whileHover={{ scale: 1.1 }}
            >
              <span className="grid h-12 w-12 place-items-center rounded-full border border-white/25 font-serif text-xl text-red-100" style={{ textShadow: '0 -1px 0 rgba(0,0,0,.5)' }}>
                {e.title.trim().charAt(0).toUpperCase() || '✦'}
              </span>
            </motion.button>
          </div>
        </Tilt>
        <p className={`mt-6 text-center ${hint(false)}`}>Tap the seal to open</p>
      </motion.div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ rotateX: -90, opacity: 0 }}
            animate={{ rotateX: 0, opacity: 1 }}
            transition={{ delay: reduce ? 0 : 1.3, type: 'spring', stiffness: 60, damping: 14 }}
            style={{ transformOrigin: 'top', perspective: 1200 }}
          >
            <Tilt max={5} round="rounded-[1.75rem]">
              <div className="relative rounded-[1.75rem] p-1.5 shadow-[0_30px_60px_-20px_rgba(120,85,20,.5)]" style={{ background: 'linear-gradient(135deg,#8a6a1f,#e8cf84,#b8902b)' }}>
                <div
                  className="relative rounded-[1.4rem] px-6 py-12 text-center sm:px-10"
                  style={{
                    background: 'linear-gradient(160deg,#fffdf6,#f7eedb)',
                    boxShadow: 'inset 0 0 0 1px rgba(184,144,43,.45), inset 0 2px 12px rgba(255,255,255,.9), inset 0 -8px 24px rgba(184,144,43,.14)',
                  }}
                >
                  {['left-4 top-4', 'right-4 top-4', 'bottom-4 left-4', 'bottom-4 right-4'].map((p) => (
                    <span key={p} aria-hidden className={`absolute text-amber-600/70 ${p}`}>
                      ✦
                    </span>
                  ))}
                  <Layer depth={5}>
                    <p className="font-serif text-base italic text-amber-800/80">You are cordially invited</p>
                    <h1 className="mt-4 font-serif text-4xl font-medium leading-tight sm:text-5xl" style={gold}>
                      {e.title}
                    </h1>
                    <div aria-hidden className="mx-auto my-6 flex items-center justify-center gap-3 text-amber-600/80">
                      <span className="h-px w-16 bg-amber-400/70" />✦<span className="h-px w-16 bg-amber-400/70" />
                    </div>
                  </Layer>
                  <Countdown date={e.date} />
                </div>
              </div>
            </Tilt>
            <Details e={e} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const CONFETTI = ['#f472b6', '#facc15', '#38bdf8', '#a78bfa', '#fb923c', '#34d399'];
function Confetti({ fire }: { fire: boolean }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => {
        const a = Math.random() * Math.PI * 2;
        const dist = 110 + Math.random() * 190;
        return {
          id: i,
          x: Math.cos(a) * dist,
          y: Math.sin(a) * dist - 60,
          r: Math.random() * 720 - 360,
          c: CONFETTI[i % CONFETTI.length],
          w: 6 + Math.random() * 6,
          h: 8 + Math.random() * 10,
          delay: Math.random() * 0.12,
        };
      }),
    [],
  );
  if (!fire) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-30 h-0 w-0">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute rounded-[2px]"
          style={{ width: p.w, height: p.h, background: p.c }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.3, rotate: 0 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 170], opacity: [1, 1, 0], scale: 1, rotate: p.r }}
          transition={{ duration: 1.8, delay: p.delay, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

function Birthday({ e }: { e: Invitation }) {
  const [f, setF] = useState(false);
  const reduce = useReducedMotion();
  const age = str(e.data?.age);
  const accent = accentOf(e);
  return (
    <div>
      <div className="relative">
        <Tilt max={9}>
          <Flip
            flipped={f}
            toggle={() => setF((v) => !v)}
            labelFront="Birthday invitation. Press to open."
            labelBack="Birthday details. Press to flip back."
            front={
              <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-white" style={{ background: `linear-gradient(145deg,${accent},#f43f5e 55%,#fb923c)` }}>
                <motion.span aria-hidden className="text-7xl drop-shadow-lg" animate={reduce ? {} : { y: [0, -10, 0], rotate: [-4, 4, -4] }} transition={{ repeat: Infinity, duration: 3 }}>
                  🎂
                </motion.span>
                <Layer depth={7}>
                  <h1 className="font-serif text-4xl font-semibold leading-tight drop-shadow sm:text-5xl">{e.title}</h1>
                </Layer>
                {age && <p className="rounded-full bg-white/25 px-5 py-1.5 font-serif text-2xl backdrop-blur">Turning {age}</p>}
                <p className="mt-4 text-sm text-white/90">Tap to open your invitation</p>
              </div>
            }
            back={
              <div className="flex h-full flex-col items-center justify-center gap-6 bg-gradient-to-br from-white via-pink-50 to-amber-50 p-6 text-center text-stone-800">
                <h2 className="font-serif text-3xl leading-tight">{e.title}</h2>
                <Countdown date={e.date} />
                <p className="text-sm text-stone-500">Tap to flip back</p>
              </div>
            }
          />
        </Tilt>
        <Confetti fire={f && !reduce} />
      </div>
      {f && <Details e={e} />}
    </div>
  );
}

function Engagement({ e }: { e: Invitation }) {
  const [on, setOn] = useState(false);
  const toggle = () => setOn((v) => !v);
  const glass = 'absolute inset-0 rounded-3xl border border-white/25 backdrop-blur-md';
  return (
    <div>
      <Tilt max={10}>
        <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
          <motion.div aria-hidden className={`${glass} bg-indigo-300/10`} animate={on ? { x: -18, y: -22, rotateZ: -7, z: -90 } : { x: -4, y: -4, rotateZ: -2, z: -30 }} transition={spring} />
          <motion.div aria-hidden className={`${glass} bg-rose-300/10`} animate={on ? { x: 18, y: 22, rotateZ: 6, z: -45 } : { x: 4, y: 4, rotateZ: 2, z: -15 }} transition={spring} />
          <motion.div
            role="button"
            tabIndex={0}
            aria-expanded={on}
            aria-label={on ? 'Engagement invitation, open. Press to close.' : 'Engagement invitation. Press to reveal details.'}
            onClick={toggle}
            onKeyDown={press(toggle)}
            className="relative flex min-h-[24rem] cursor-pointer flex-col items-center justify-center gap-5 overflow-hidden rounded-3xl border border-white/40 bg-white/15 p-8 text-center text-white shadow-2xl outline-none backdrop-blur-xl focus-visible:ring-4 focus-visible:ring-white/70"
            animate={{ z: on ? 20 : 0 }}
            transition={spring}
          >
            <div aria-hidden className="relative h-14 w-24">
              <span className="absolute left-2 top-0 h-14 w-14 rounded-full border-[3px] border-amber-200/90 shadow-[0_0_18px_rgba(253,230,138,.5)]" />
              <span className="absolute right-2 top-0 h-14 w-14 rounded-full border-[3px] border-rose-200/90 shadow-[0_0_18px_rgba(253,164,175,.5)]" />
            </div>
            <AnimatePresence mode="wait" initial={false}>
              {on ? (
                <motion.div key="open" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-5">
                  <p className="font-serif text-xl italic text-rose-100">We’re engaged!</p>
                  <h1 className="font-serif text-4xl leading-tight sm:text-5xl">{e.title}</h1>
                  <Countdown date={e.date} dark />
                </motion.div>
              ) : (
                <motion.div key="closed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                  <h1 className="font-serif text-4xl leading-tight sm:text-5xl">{e.title}</h1>
                  <p className={hint(true)}>Tap to reveal</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </Tilt>
      {on && <Details e={e} />}
    </div>
  );
}

function Anniversary({ e }: { e: Invitation }) {
  const reduce = useReducedMotion();
  const years = str(e.data?.years);
  const metal: CSSProperties = {
    backgroundImage: 'linear-gradient(120deg,#fafaf9,#a8a29e 28%,#fde68a 50%,#d6d3d1 72%,#fafaf9)',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
  };
  return (
    <div>
      <Tilt max={14} gyro>
        <div className="rounded-3xl p-[2px] shadow-[0_40px_80px_-30px_rgba(231,199,102,.4)]" style={{ transformStyle: 'preserve-3d', background: 'linear-gradient(135deg,#f5e6a8,#78716c 30%,#fde68a 55%,#a8a29e 80%,#f5e6a8)' }}>
          <div className="relative rounded-[1.4rem] px-6 py-14 text-center text-white" style={{ transformStyle: 'preserve-3d' }}>
            <div aria-hidden className="absolute inset-0 rounded-[inherit] bg-white/10 backdrop-blur-xl" />
            <div aria-hidden className="absolute inset-0 overflow-hidden rounded-[inherit]">
              {!reduce && (
                <motion.div
                  className="absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                  animate={{ left: ['-40%', '130%'] }}
                  transition={{ repeat: Infinity, duration: 4.5, ease: 'easeInOut', repeatDelay: 1.5 }}
                />
              )}
            </div>
            {[
              ['left-[12%] top-[14%]', 0],
              ['right-[14%] top-[22%]', 0.8],
              ['left-[20%] bottom-[16%]', 1.4],
              ['right-[18%] bottom-[12%]', 0.4],
            ].map(([p, delay]) => (
              <motion.span
                key={p as string}
                aria-hidden
                className={`absolute text-amber-200/80 ${p}`}
                animate={reduce ? {} : { y: [0, -12, 0], opacity: [0.4, 1, 0.4] }}
                transition={{ repeat: Infinity, duration: 3.2, delay: delay as number }}
                style={{ transform: 'translateZ(50px)' }}
              >
                ✦
              </motion.span>
            ))}
            <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
              <div style={{ transform: 'translateZ(80px)' }}>
                <p className="font-serif text-[6.5rem] font-medium leading-none sm:text-[8rem]" style={metal}>
                  {years || '✦'}
                </p>
              </div>
              <p className="mt-2 font-serif text-xl italic text-amber-100" style={{ transform: 'translateZ(50px)' }}>
                Years of love
              </p>
              <h1 className="mx-auto mt-6 max-w-sm font-serif text-3xl leading-tight sm:text-4xl" style={{ transform: 'translateZ(35px)' }}>
                {e.title}
              </h1>
              <div className="mt-8" style={{ transform: 'translateZ(20px)' }}>
                <Countdown date={e.date} dark />
              </div>
            </div>
          </div>
        </div>
      </Tilt>
      <Details e={e} />
    </div>
  );
}

const BARS = [3, 1, 2, 1, 4, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2, 4, 1, 2, 1, 3, 2];
const BRUSHED = 'repeating-linear-gradient(90deg,rgba(255,255,255,.04) 0 1px,transparent 1px 3px)';

function Corporate({ e }: { e: Invitation }) {
  const [f, setF] = useState(false);
  const reduce = useReducedMotion();
  const accent = accentOf(e);
  return (
    <div>
      <Tilt max={10} round="rounded-[1.75rem]">
        <Flip
          flipped={f}
          toggle={() => setF((v) => !v)}
          round="rounded-[1.75rem]"
          className="mx-auto h-[28rem] max-w-sm"
          labelFront="Executive pass. Press to reveal event details."
          labelBack="Event pass details. Press to flip back."
          front={
            <div className="relative flex h-full flex-col items-center justify-between p-7 text-slate-100" style={{ background: `${BRUSHED}, linear-gradient(160deg,#1e293b,#0f172a 60%,#020617)` }}>
              <span aria-hidden className="h-2.5 w-16 rounded-full bg-black/70 shadow-[inset_0_1px_3px_rgba(255,255,255,.2)]" />
              <div className="text-center">
                <p className="text-sm font-semibold tracking-[0.35em]" style={{ color: accent }}>
                  EXECUTIVE PASS
                </p>
                <Layer depth={6}>
                  <h1 className="mt-5 font-serif text-3xl leading-tight sm:text-4xl">{e.title}</h1>
                </Layer>
              </div>
              <motion.div
                aria-hidden
                className="h-20 w-full rounded-xl opacity-80"
                style={{ backgroundImage: 'linear-gradient(115deg,#22d3ee,#a78bfa,#f472b6,#facc15,#22d3ee)', backgroundSize: '250% 100%', mixBlendMode: 'screen' }}
                animate={reduce ? {} : { backgroundPosition: ['0% 0%', '100% 0%'] }}
                transition={{ repeat: Infinity, duration: 6, ease: 'linear', repeatType: 'reverse' }}
              />
              <div className="flex w-full items-end justify-between">
                <div aria-hidden className="flex h-9 items-end gap-[2px]">
                  {BARS.map((w, i) => (
                    <span key={i} className="h-full bg-slate-300/80" style={{ width: w }} />
                  ))}
                </div>
                <p className="text-xs text-slate-300">Tap to reveal</p>
              </div>
            </div>
          }
          back={
            <div className="flex h-full flex-col items-center justify-center gap-6 p-7 text-center text-slate-800" style={{ background: 'linear-gradient(160deg,#f8fafc,#cbd5e1)' }}>
              <span aria-hidden className="h-2.5 w-16 rounded-full bg-slate-400/80" />
              <h2 className="font-serif text-2xl leading-tight">{e.title}</h2>
              <Countdown date={e.date} />
              <p className="text-sm text-slate-500">Tap to flip back</p>
            </div>
          }
        />
      </Tilt>
      {f && <Details e={e} />}
    </div>
  );
}

const RENDERERS: Record<string, (p: { e: Invitation }) => ReactElement> = {
  WEDDING: Wedding,
  BIRTHDAY: Birthday,
  ENGAGEMENT: Engagement,
  ANNIVERSARY: Anniversary,
  CORPORATE: Corporate,
};

/* ───────────────────────── RSVP ───────────────────────── */

const STATUSES: { v: Status; label: string }[] = [
  { v: 'ATTENDING', label: 'Attending' },
  { v: 'DECLINED', label: 'Declined' },
  { v: 'MAYBE', label: 'Maybe' },
];
const THANKS: Record<Status, string> = {
  ATTENDING: 'We can’t wait to celebrate with you.',
  DECLINED: 'We’ll miss you. Thank you for letting us know.',
  MAYBE: 'Thanks for the heads-up. Let us know when you’re sure.',
};

function validate(f: RsvpDraft) {
  const er: Partial<Record<keyof RsvpDraft, string>> = {};
  if (!f.guestName.trim()) er.guestName = 'Enter your name.';
  else if (f.guestName.trim().length > 120) er.guestName = 'Name must be 120 characters or fewer.';
  if (f.email.trim() && !emailIsValid(f.email.trim())) er.email = 'Enter a valid email address.';
  if (!/^\d+$/.test(f.guestCount) || Number(f.guestCount) < 1 || Number(f.guestCount) > 20) er.guestCount = 'Guests must be a whole number from 1 to 20.';
  if (f.dietary.length > 500) er.dietary = 'Keep this under 500 characters.';
  if (f.message.length > 1000) er.message = 'Keep your message under 1000 characters.';
  return er;
}

function Field({ label, error, optional, count, children }: { label: string; error?: string; optional?: boolean; count?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-stone-700">
        <span>
          {label}
          {optional && <span className="ml-1.5 font-normal text-stone-400">optional</span>}
        </span>
        {count && <span className="text-xs font-normal text-stone-400">{count}</span>}
      </span>
      {children}
      <AnimatePresence>
        {error && (
          <motion.span initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} role="alert" className="mt-1.5 block text-sm text-rose-600">
            {error}
          </motion.span>
        )}
      </AnimatePresence>
    </label>
  );
}

const inputCls = (bad: boolean) =>
  `w-full min-h-[2.75rem] rounded-xl border bg-white px-3.5 py-2.5 text-[15px] text-stone-800 outline-none transition placeholder:text-stone-400 focus:ring-4 ${
    bad ? 'border-rose-400 focus:ring-rose-100' : 'border-stone-300 focus:border-stone-500 focus:ring-stone-200'
  }`;

function Rsvp({ slug, accent }: { slug: string; accent: string }) {
  const reduce = useReducedMotion();
  const [form, setForm] = useState<RsvpDraft>({ guestName: '', email: '', phone: '', status: 'ATTENDING', guestCount: '1', dietary: '', message: '' });
  const [touched, setTouched] = useState<Partial<Record<keyof RsvpDraft, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const errors = useMemo(() => validate(form), [form]);
  const set = <K extends keyof RsvpDraft>(k: K, v: RsvpDraft[K]) => setForm((p) => ({ ...p, [k]: v }));
  const show = (k: keyof RsvpDraft) => ((touched[k] || tried) && errors[k]) || undefined;
  const blur = (k: keyof RsvpDraft) => () => setTouched((t) => ({ ...t, [k]: true }));
  const step = (d: number) => set('guestCount', String(clamp((parseInt(form.guestCount, 10) || 1) + d, 1, 20)));

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (pending) return;
    setTried(true);
    if (Object.keys(errors).length) return;
    setPending(true);
    setError('');
    const payload = {
      guestName: form.guestName.trim(),
      status: form.status,
      guestCount: parseInt(form.guestCount, 10),
      ...(form.email.trim() && { email: form.email.trim() }),
      ...(form.phone.trim() && { phone: form.phone.trim() }),
      ...(form.dietary.trim() && { dietary: form.dietary.trim() }),
      ...(form.message.trim() && { message: form.message.trim() }),
    };
    try {
      await submitRsvp(slug, payload);
      setSubmitted(true);
    } catch (err) {
      setError(errMsg(err, 'We couldn’t send your RSVP. Please try again.'));
    } finally {
      setPending(false);
    }
  };

  if (submitted)
    return (
      <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={spring} className="relative mt-8 overflow-hidden rounded-3xl bg-white/95 p-10 text-center shadow-xl" role="status">
        {!reduce && Array.from({ length: 14 }, (_, i) => (
          <motion.span
            key={i}
            aria-hidden
            className="absolute left-1/2 top-24 text-lg"
            style={{ color: accent }}
            initial={{ opacity: 1, x: 0, y: 0, scale: 0.4 }}
            animate={{ opacity: 0, x: Math.cos((i / 14) * Math.PI * 2) * 140, y: Math.sin((i / 14) * Math.PI * 2) * 110, scale: 1.2, rotate: 180 }}
            transition={{ duration: 1.3, delay: 0.25, ease: 'easeOut' }}
          >
            ✦
          </motion.span>
        ))}
        <svg viewBox="0 0 52 52" className="mx-auto h-20 w-20" aria-hidden>
          <motion.circle cx="26" cy="26" r="24" fill="none" stroke="#365841" strokeWidth="2.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.6 }} />
          <motion.path d="M15 27l8 8 14-16" fill="none" stroke="#365841" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.5, delay: reduce ? 0 : 0.5 }} />
        </svg>
        <h2 className="mt-5 font-serif text-3xl text-stone-800">Thank you, {form.guestName.trim()}</h2>
        <p className="mt-2 text-stone-600">{THANKS[form.status]}</p>
      </motion.div>
    );

  return (
    <motion.form
      onSubmit={onSubmit}
      noValidate
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      className="mt-8 space-y-5 rounded-3xl bg-white/95 p-6 shadow-xl sm:p-8"
      aria-label="RSVP"
    >
      <div>
        <h2 className="font-serif text-2xl text-stone-800">Will you be there?</h2>
        <p className="mt-1 text-sm text-stone-500">Let the hosts know by filling in the form below.</p>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-stone-700">Your response</legend>
        <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-2xl bg-stone-100 p-1">
          {STATUSES.map((s) => {
            const active = form.status === s.v;
            return (
              <motion.button
                key={s.v}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => set('status', s.v)}
                whileTap={{ scale: 0.95 }}
                className={`relative min-h-[2.75rem] rounded-xl text-sm font-medium outline-none transition-colors focus-visible:ring-4 focus-visible:ring-stone-300 ${active ? 'text-white' : 'text-stone-600 hover:text-stone-900'}`}
              >
                {active && <motion.span layoutId="rsvp-pill" className="absolute inset-0 rounded-xl shadow" style={{ background: '#365841' }} transition={spring} />}
                <span className="relative">{s.label}</span>
              </motion.button>
            );
          })}
        </div>
      </fieldset>

      <Field label="Full name" error={show('guestName')} count={`${form.guestName.length}/120`}>
        <input className={inputCls(!!show('guestName'))} value={form.guestName} maxLength={120} autoComplete="name" aria-invalid={!!show('guestName')} onChange={(ev) => set('guestName', ev.target.value)} onBlur={blur('guestName')} />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Email" optional error={show('email')}>
          <input type="email" className={inputCls(!!show('email'))} value={form.email} autoComplete="email" aria-invalid={!!show('email')} onChange={(ev) => set('email', ev.target.value)} onBlur={blur('email')} />
        </Field>
        <Field label="Phone" optional>
          <input type="tel" className={inputCls(false)} value={form.phone} autoComplete="tel" onChange={(ev) => set('phone', ev.target.value)} />
        </Field>
      </div>

      <Field label="Number of guests" error={show('guestCount')}>
        <div className="flex items-center gap-2">
          <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={() => step(-1)} aria-label="Fewer guests" className="grid h-11 w-11 place-items-center rounded-xl border border-stone-300 bg-white text-xl text-stone-700 outline-none hover:bg-stone-50 focus-visible:ring-4 focus-visible:ring-stone-200">
            −
          </motion.button>
          <input type="number" inputMode="numeric" min={1} max={20} className={`${inputCls(!!show('guestCount'))} text-center`} value={form.guestCount} aria-invalid={!!show('guestCount')} onChange={(ev) => set('guestCount', ev.target.value)} onBlur={blur('guestCount')} />
          <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={() => step(1)} aria-label="More guests" className="grid h-11 w-11 place-items-center rounded-xl border border-stone-300 bg-white text-xl text-stone-700 outline-none hover:bg-stone-50 focus-visible:ring-4 focus-visible:ring-stone-200">
            +
          </motion.button>
        </div>
      </Field>

      <Field label="Dietary needs" optional error={show('dietary')} count={`${form.dietary.length}/500`}>
        <textarea rows={2} className={inputCls(!!show('dietary'))} value={form.dietary} maxLength={500} onChange={(ev) => set('dietary', ev.target.value)} onBlur={blur('dietary')} />
      </Field>
      <Field label="Message to the hosts" optional error={show('message')} count={`${form.message.length}/1000`}>
        <textarea rows={3} className={inputCls(!!show('message'))} value={form.message} maxLength={1000} onChange={(ev) => set('message', ev.target.value)} onBlur={blur('message')} />
      </Field>

      <AnimatePresence>
        {error && (
          <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      <motion.button
        type="submit"
        disabled={pending}
        whileHover={pending ? {} : { y: -2 }}
        whileTap={pending ? {} : { scale: 0.97 }}
        className="min-h-[3rem] w-full rounded-xl px-6 font-medium text-white shadow-lg outline-none transition focus-visible:ring-4 focus-visible:ring-stone-300 disabled:cursor-not-allowed disabled:opacity-60"
        style={{ background: '#365841' }}
      >
        {pending ? 'Sending…' : 'Send RSVP'}
      </motion.button>
    </motion.form>
  );
}

/* ───────────────────────── Page ───────────────────────── */

function Shell({ children, bg = THEME.CORPORATE.bg }: { children: ReactNode; bg?: string }) {
  return <div className={`relative min-h-screen overflow-x-hidden px-4 py-8 sm:py-12 ${bg}`}>{children}</div>;
}

export default function PublicInvitation() {
  const { slug = '' } = useParams<{ slug: string }>();
  const reduce = useReducedMotion();
  const [e, setE] = useState<Invitation | null>(null);
  const [nf, setNf] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!slug) {
      setNf(true);
      setLoading(false);
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    setLoadError(false);
    setNf(false);
    getPublicInvitation(slug, ac.signal)
      .then((r) => {
        if (ac.signal.aborted) return;
        setE(r as unknown as Invitation);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return;
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) setNf(true);
        else setLoadError(true);
        setLoading(false);
      });
    return () => ac.abort();
  }, [slug, attempt]);

  if (loading)
    return (
      <Shell>
        <div className="mx-auto max-w-xl space-y-6" aria-busy="true" aria-label="Loading invitation">
          <div className="h-[26rem] animate-pulse rounded-3xl bg-white/60 shadow-lg" />
          <div className="h-48 animate-pulse rounded-3xl bg-white/50" />
        </div>
      </Shell>
    );

  if (nf || (!e && !loadError))
    return (
      <Shell>
        <div className="mx-auto mt-24 max-w-md rounded-3xl bg-white/90 p-10 text-center shadow-xl">
          <h1 className="font-serif text-3xl text-stone-800">Invitation not found</h1>
          <p className="mt-3 text-stone-600">This invitation doesn’t exist or hasn’t been published yet. Check the link you were sent.</p>
        </div>
      </Shell>
    );

  if (loadError || !e)
    return (
      <Shell>
        <div className="mx-auto mt-24 max-w-md rounded-3xl bg-white/90 p-10 text-center shadow-xl" role="alert">
          <h1 className="font-serif text-3xl text-stone-800">Couldn’t load the invitation</h1>
          <p className="mt-3 text-stone-600">Check your connection and try again.</p>
          <button type="button" onClick={() => setAttempt((a) => a + 1)} className="mt-6 min-h-[2.75rem] rounded-xl px-6 font-medium text-white outline-none focus-visible:ring-4 focus-visible:ring-stone-300" style={{ background: '#365841' }}>
            Try again
          </button>
        </div>
      </Shell>
    );

  const theme = themeOf(e);
  const Render = RENDERERS[e.template?.category] ?? Corporate;

  return (
    <Shell bg={theme.bg}>
      {!reduce && (
        <>
          <motion.div aria-hidden className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full opacity-30 blur-3xl" style={{ background: accentOf(e) }} animate={{ x: [0, 40, 0], y: [0, 30, 0] }} transition={{ repeat: Infinity, duration: 14, ease: 'easeInOut' }} />
          <motion.div aria-hidden className="pointer-events-none absolute -right-24 bottom-24 h-80 w-80 rounded-full bg-white/30 blur-3xl" animate={{ x: [0, -40, 0], y: [0, -30, 0] }} transition={{ repeat: Infinity, duration: 18, ease: 'easeInOut' }} />
        </>
      )}
      <main className="relative mx-auto max-w-xl">
        <p className={`mb-6 text-center text-sm tracking-widest ${theme.ink}`}>A gathering made for you</p>
        <Render e={e} />
        <Rsvp slug={e.slug} accent={accentOf(e)} />
        <footer className={`mt-10 text-center text-sm ${theme.ink}`}>Made for meaningful moments. Made with gather.</footer>
      </main>
    </Shell>
  );
}
