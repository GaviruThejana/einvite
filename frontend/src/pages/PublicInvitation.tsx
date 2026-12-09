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
import { listPublicBlessings, submitRsvp } from '../services/rsvps';
import type { PublicBlessing } from '../services/rsvps';
import { useCountdown } from '../hooks/useCountdown';
import { media } from '../services/api';
import type { EventData } from '../types/models';
import { emailIsValid, getApiMessage, parseCoupleNames } from '../utils/format';
import { CorporateInvitationPreview } from '../components/CorporateInvitationPreview';
import { formatAgenda, normalizeAgenda } from '../utils/agenda';
import type { CorporateInvitationVisualState } from '../components/CorporateInvitationPreview';
import { EngagementInvitation } from '../components/EngagementInvitation';
import { EventMusic } from '../components/EventMusic';
import { HtmlTemplatePreview, parseTemplateConfig, resolveTemplateHtmlSource, TemplateConfigPreview } from '../components/TemplateConfigPreview';
import type { TemplateConfig, TemplateEventPreview } from '../components/TemplateConfigPreview';

/* ───────────────────────── Types ───────────────────────── */

type Invitation = {
  id: string;
  slug: string;
  title: string;
  date: string;
  venue: string;
  data: EventData;
  template: { id?: string; category: string; name?: string; renderer?: string; previewImage?: string | null; config?: Record<string, unknown> | string | null; templateConfig?: unknown; schema?: unknown; configJson?: unknown };
};
type InvitationPreviewState = { preview: boolean; soundOn: boolean };
const InvitationPreviewContext = createContext<InvitationPreviewState>({ preview: false, soundOn: false });
type Status = 'ATTENDING' | 'DECLINED' | 'MAYBE';
type RsvpDraft = {
  guestName: string;
  email: string;
  phone: string;
  status: Status;
  guestCount: string;
  dietary: string;
  message: string;
  organization: string;
  accessTier: 'STANDARD' | 'VIP' | 'EXECUTIVE';
};

/* ───────────────────────── Helpers ───────────────────────── */

const FACE: CSSProperties = { backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const optionalEventField = (data: EventData, key: string) => data[key] === undefined ? undefined : str(data[key]);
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
  WEDDING: { bg: 'bg-[#0a0103]', ink: 'text-amber-100/70', accent: '#b8902b' },
  BIRTHDAY: { bg: 'bg-[#fbf8ef]', ink: 'text-[#203f36]/75', accent: '#a18244' },
  ENGAGEMENT: { bg: 'bg-gradient-to-br from-slate-950 via-indigo-950 to-rose-950', ink: 'text-white/60', accent: '#c4b5fd' },
  ANNIVERSARY: { bg: 'bg-gradient-to-br from-zinc-950 via-slate-900 to-stone-900', ink: 'text-white/60', accent: '#e7c766' },
  CORPORATE: { bg: 'bg-gradient-to-b from-slate-100 via-slate-200 to-slate-300', ink: 'text-slate-600', accent: '#2563eb' },
};
const DEFAULT_WEDDING_VIDEO = '/vedio/1202.mp4';
const themeOf = (e: Invitation) => THEME[e.template?.category] ?? THEME.CORPORATE;
const accentOf = (e: Invitation) => str(e.data?.color) || themeOf(e).accent;

function isCorporateMeeting(e: Invitation) {
  const category = str(e.template?.category).toUpperCase();
  if (['WEDDING', 'BIRTHDAY', 'ENGAGEMENT', 'ANNIVERSARY'].includes(category)) return false;
  const templateIdentity = `${e.template?.name ?? ''} ${e.template?.renderer ?? ''}`.toUpperCase();
  return category === 'CORPORATE' || /CORPORATE|MEETING/.test(`${category} ${templateIdentity}`) || (category === '' && /^meeting-/i.test(e.slug));
}

/* ───────────────────────── 3D tilt + parallax ───────────────────────── */

const TiltCtx = createContext<{ x: MotionValue<number>; y: MotionValue<number> } | null>(null);

function Tilt({
  children,
  max = 12,
  gyro = false,
  round = 'rounded-3xl',
  className = '',
  glareTint,
}: {
  children: ReactNode;
  max?: number;
  gyro?: boolean;
  round?: string;
  className?: string;
  glareTint?: string;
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
  const glare = useMotionTemplate`radial-gradient(circle at ${gx} ${gy}, ${glareTint || 'rgba(255,255,255,0.38)'}, ${glareTint ? 'transparent 55%' : 'rgba(255,255,255,0.08) 35%, transparent 60%'})`;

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

function Countdown({ date, dark = false, doneText = 'The moment is here.', timerLabel = 'Time until the event' }: { date: string; dark?: boolean; doneText?: string; timerLabel?: string }) {
  const p = toParts(useCountdown(date));
  if (!p) return null;
  if (p.done)
    return <p className={`font-serif text-lg italic ${dark ? 'text-white/90' : 'text-stone-700'}`}>{doneText}</p>;
  return (
    <div className="flex items-start justify-center gap-2 sm:gap-3" role="timer" aria-live={timerLabel ? 'off' : undefined} aria-label={timerLabel || 'Time until the event'}>
      <Cell v={p.d} label="Days" dark={dark} />
      <Cell v={p.h} label="Hours" dark={dark} />
      <Cell v={p.m} label="Minutes" dark={dark} />
      <Cell v={p.s} label="Seconds" dark={dark} />
    </div>
  );
}

/* ───────────────────────── Lightbox + Gallery ───────────────────────── */

function birthdayDemoArt(i: number) {
  const palettes = [['#153f35', '#a18244'], ['#c98f7a', '#fbf8ef'], ['#a18244', '#153f35'], ['#e4d6b1', '#c98f7a'], ['#0f2e27', '#e4d6b1'], ['#c98f7a', '#153f35']];
  const pair = palettes[Math.abs(i) % palettes.length];
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${pair[0]}'/><stop offset='1' stop-color='${pair[1]}'/></linearGradient></defs><rect width='600' height='600' fill='url(#g)'/><circle cx='${150 + i * 50}' cy='220' r='120' fill='#fff' fill-opacity='.14'/><circle cx='430' cy='${420 - i * 20}' r='170' fill='#fff' fill-opacity='.1'/><circle cx='300' cy='300' r='46' fill='none' stroke='#fff' stroke-opacity='.5' stroke-width='3'/></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function Lightbox({ images, index, onClose, onIndex, birthdayTheme = false, title = 'Event' }: { images: string[]; index: number; onClose: () => void; onIndex: (i: number) => void; birthdayTheme?: boolean; title?: string }) {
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
      else if (birthdayTheme && ev.key === 'Tab') {
        const controls = Array.from(document.querySelectorAll<HTMLButtonElement>('.birthday-lightbox button:not([hidden])'));
        if (!controls.length) return;
        const current = controls.indexOf(document.activeElement as HTMLButtonElement);
        ev.preventDefault();
        controls[(current + (ev.shiftKey ? -1 : 1) + controls.length) % controls.length].focus();
      }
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
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 ${birthdayTheme ? 'birthday-lightbox' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <button ref={closeRef} type="button" onClick={onClose} aria-label="Close gallery" className={`${btn} birthday-lightbox-close absolute right-4 top-4`}>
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
            className={`${btn} birthday-lightbox-prev absolute left-3 top-1/2 -translate-y-1/2`}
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
            className={`${btn} birthday-lightbox-next absolute right-3 top-1/2 -translate-y-1/2`}
          >
            ›
          </button>
        </>
      )}
      <AnimatePresence mode="wait" custom={dir}>
        <motion.img
          key={index}
          src={media(images[index])}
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
          alt={birthdayTheme ? `${title} celebration moment ${index + 1}` : ''}
          onError={birthdayTheme ? (event) => { const image = event.currentTarget; if (image.dataset.fallback) return; image.dataset.fallback = 'true'; image.src = birthdayDemoArt(index); } : undefined}
          className={`max-h-[82vh] max-w-full select-none rounded-xl object-contain shadow-2xl ${birthdayTheme ? 'birthday-lightbox-image' : ''}`}
          draggable={false}
        />
      </AnimatePresence>
    </motion.div>,
    document.body,
  );
}

function Gallery({ images, birthdayTheme = false, title = 'Event' }: { images: string[]; birthdayTheme?: boolean; title?: string }) {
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
            whileHover={birthdayTheme ? { y: -6, rotateX: 5, rotateY: -4, scale: 1.03 } : { y: -6, rotateX: 6, rotateY: -5, scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
            transition={birthdayTheme ? { duration: 0.4, ease: [0.2, 0.8, 0.2, 1] } : spring}
            className="aspect-square overflow-hidden rounded-2xl shadow-md outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-stone-700 hover:shadow-xl"
          >
            <img src={media(u)} alt={birthdayTheme ? `${title} celebration moment ${i + 1}` : ''} loading="lazy" className="h-full w-full object-cover" onError={birthdayTheme ? (event) => { const image = event.currentTarget; if (image.dataset.fallback) return; image.dataset.fallback = 'true'; image.src = birthdayDemoArt(i); } : undefined} />
          </motion.button>
        ))}
      </div>
      <AnimatePresence>{open !== null && <Lightbox images={images} index={open} onClose={close} onIndex={setOpen} birthdayTheme={birthdayTheme} title={title} />}</AnimatePresence>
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
    return Number.isNaN(t.getTime()) ? 'The celebration date will be shared soon.' : t.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' });
  }, [e.date]);
  const map = str(d.mapUrl);
  const message = str(d.message);
  const hostName = str(d.hostName);
  const videoUrl = str(d.videoUrl);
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
      {hostName && <motion.div variants={item}><p className="text-sm text-stone-500">Hosted by</p><p className="font-serif text-lg leading-snug">{hostName}</p></motion.div>}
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
      {videoUrl && <motion.div variants={item} className="overflow-hidden rounded-2xl bg-black"><video controls playsInline preload="metadata" poster={images[0] ? media(images[0]) : undefined} src={media(videoUrl)} className="max-h-[min(60vh,520px)] w-full object-contain" aria-label="Invitation video" /></motion.div>}
    </motion.section>
  );
}

/* ───────────────────────── Category templates ───────────────────────── */

const hint = (dark: boolean) => `text-sm ${dark ? 'text-white/70' : 'text-stone-500'}`;

function Wedding({ e, slug }: { e: Invitation; slug: string }) {
  const previewState = useContext(InvitationPreviewContext);
  const previewMode = previewState.preview;
  const [open, setOpen] = useState(false);
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [localSoundOn, setLocalSoundOn] = useState(false);
  const soundOn = previewMode ? previewState.soundOn : localSoundOn;
  const [videoFailed, setVideoFailed] = useState(false);
  const reduce = useReducedMotion();
  const bookRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const playingNodesRef = useRef<OscillatorNode[]>([]);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const rotateX = useSpring(pointerX, { stiffness: 110, damping: 18 });
  const rotateY = useSpring(pointerY, { stiffness: 110, damping: 18 });

  const imageUrl = str(e.data?.imageUrl);
  const isVideoUrl = (url: string) => /\.(mp4|webm|ogg|mov)(?:[?#].*)?$/i.test(url);
  const eventVideoUrl = str(e.data?.videoUrl) || (isVideoUrl(imageUrl) ? imageUrl : '');
  const videoUrl = eventVideoUrl ? media(eventVideoUrl) || eventVideoUrl : DEFAULT_WEDDING_VIDEO;
  const gallery = useMemo(() => {
    const candidates = [imageUrl, ...(Array.isArray(e.data?.gallery) ? e.data.gallery.map(str) : [])];
    return Array.from(new Set(candidates.filter(url => Boolean(url) && !isVideoUrl(url)))).slice(0, 8);
  }, [e.data?.gallery, imageUrl]);
  const posterUrl = media((imageUrl && !isVideoUrl(imageUrl) ? imageUrl : gallery[0]) || '') || undefined;
  const accent = accentOf(e);
  const closeRsvp = useCallback(() => setRsvpOpen(false), []);
  const parsedTitleNames = parseCoupleNames(str(e.title));
  const groomName = str(e.data?.groomName) || parsedTitleNames.groomName;
  const brideName = str(e.data?.brideName) || parsedTitleNames.brideName;
  const coupleTitle = [groomName, brideName].filter(Boolean).join(' & ') || str(e.title) || 'A celebration with loved ones';
  const eventName = str(e.data?.eventName) || str(e.title).split(/\s+[—–-]\s+/).slice(1).join(' — ') || 'Wedding Celebration';
  const message = str(e.data?.message);
  const dress = str(e.data?.dress);
  const mapUrl = str(e.data?.mapUrl);
  const agenda = normalizeAgenda(e.data?.agenda);
  const templateIdentity = `${e.template?.id || ''} ${e.template?.name || ''} ${e.template?.renderer || ''}`;
  const isPremiumWedding = /premium|primium/i.test(templateIdentity);
  const blessing = message || 'Your gracious presence adds warmth and blessing to our celebration.';
  const directionsUrl = (() => {
    try {
      const url = new URL(mapUrl);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
    } catch {
      return '';
    }
  })();
  const dateLabel = useMemo(() => {
    const date = new Date(e.date);
    return Number.isNaN(date.getTime()) ? 'The celebration date will be shared soon' : date.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' });
  }, [e.date]);
  const hasValidEventDate = Number.isFinite(new Date(e.date).getTime());

  const playTamilWeddingSound = useCallback((opening: boolean) => {
    try {
      const audioWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
      const Context = window.AudioContext || audioWindow.webkitAudioContext;
      if (!Context) return;
      const context = audioContextRef.current || (audioContextRef.current = new Context());
      playingNodesRef.current.forEach(node => { try { node.stop(); } catch { /* already ended */ } });
      playingNodesRef.current = [];
      if (context.state === 'suspended') void context.resume().catch(() => undefined);

      const now = context.currentTime;
      const track = (node: OscillatorNode) => playingNodesRef.current.push(node);
      const drone = (frequency: number, duration: number) => {
        const oscillator = context.createOscillator();
        const filter = context.createBiquadFilter();
        const gain = context.createGain();
        oscillator.type = 'sawtooth'; oscillator.frequency.setValueAtTime(frequency, now);
        filter.type = 'lowpass'; filter.frequency.setValueAtTime(310, now);
        gain.gain.setValueAtTime(0.0001, now); gain.gain.linearRampToValueAtTime(0.028, now + 0.22); gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        oscillator.connect(filter); filter.connect(gain); gain.connect(context.destination); oscillator.start(now); oscillator.stop(now + duration + 0.05); track(oscillator);
      };
      drone(130.81, opening ? 2.1 : 0.9); drone(196, opening ? 2.1 : 0.9);

      const phrase = opening
        ? [{ freq: 261.63, start: 0, duration: 0.28 }, { freq: 293.66, start: 0.2, duration: 0.26 }, { freq: 329.63, start: 0.38, duration: 0.34 }, { freq: 392, start: 0.62, duration: 0.32 }, { freq: 440, start: 0.84, duration: 0.36 }, { freq: 523.25, start: 1.08, duration: 0.85 }]
        : [{ freq: 440, start: 0, duration: 0.24 }, { freq: 392, start: 0.18, duration: 0.24 }, { freq: 329.63, start: 0.36, duration: 0.26 }, { freq: 261.63, start: 0.54, duration: 0.45 }];
      phrase.forEach(note => {
        const start = now + note.start;
        const end = start + note.duration;
        const oscillator = context.createOscillator();
        const filter = context.createBiquadFilter();
        const gain = context.createGain();
        const vibrato = context.createOscillator();
        const vibratoGain = context.createGain();
        vibrato.frequency.setValueAtTime(5.6, start); vibratoGain.gain.setValueAtTime(5, start);
        vibrato.connect(vibratoGain); vibratoGain.connect(oscillator.frequency);
        oscillator.type = 'sawtooth'; oscillator.frequency.setValueAtTime(note.freq * 0.98, start); oscillator.frequency.exponentialRampToValueAtTime(note.freq, start + 0.065);
        filter.type = 'lowpass'; filter.frequency.setValueAtTime(1600, start); filter.Q.value = 2;
        gain.gain.setValueAtTime(0.0001, start); gain.gain.linearRampToValueAtTime(opening ? 0.075 : 0.05, start + 0.05); gain.gain.exponentialRampToValueAtTime(0.0001, end);
        oscillator.connect(filter); filter.connect(gain); gain.connect(context.destination); vibrato.start(start); oscillator.start(start); vibrato.stop(end + 0.03); oscillator.stop(end + 0.03); track(oscillator); track(vibrato);
      });
      if (opening) {
        const start = now + 1.08;
        const bell = context.createOscillator();
        const gain = context.createGain();
        bell.type = 'sine'; bell.frequency.setValueAtTime(1046.5, start);
        gain.gain.setValueAtTime(0.0001, start); gain.gain.linearRampToValueAtTime(0.03, start + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.05);
        bell.connect(gain); gain.connect(context.destination); bell.start(start); bell.stop(start + 1.08); track(bell);
      }
    } catch {
      // Browser audio support and autoplay policies vary; the invitation remains usable without sound.
    }
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !soundOn;
  }, [soundOn]);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!open || videoFailed) {
      video.pause();
      return;
    }
    video.load();
    void video.play().catch(() => undefined);
  }, [open, videoUrl, videoFailed]);
  useEffect(() => setVideoFailed(false), [videoUrl]);

  useEffect(() => () => {
    playingNodesRef.current.forEach(node => { try { node.stop(); } catch { /* already ended */ } });
    const context = audioContextRef.current;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }, []);

  const setCardOpen = (next: boolean) => {
    if (open === next) return;
    setOpen(next);
    if (!previewMode || soundOn) playTamilWeddingSound(next);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduce) return;
    const bounds = bookRef.current?.getBoundingClientRect();
    if (!bounds) return;
    pointerX.set(-((event.clientY - bounds.top) / bounds.height - 0.5) * 4);
    pointerY.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 4);
  };
  const resetTilt = () => { pointerX.set(0); pointerY.set(0); };
  const style = {
    '--wedding-accent': accent,
    '--wedding-highlight': '#fae09b',
  } as CSSProperties;

  return (
    <section className={`tamil-wedding${previewMode ? ' is-preview' : ''}${isPremiumWedding ? ' is-premium' : ''}`} style={style}>
      <style>{`
        .tamil-wedding,.tamil-wedding *{box-sizing:border-box}.tamil-wedding{position:relative;z-index:10;width:100%;min-width:0;color:#fff8eb;font-family:Georgia,"Times New Roman",serif}
        .tamil-wedding:before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:.04;background-image:repeating-linear-gradient(0deg,rgba(255,248,235,.5) 0 1px,transparent 1px 3px),repeating-linear-gradient(90deg,rgba(255,248,235,.5) 0 1px,transparent 1px 3px)}
        .tamil-topbar{position:fixed;top:16px;left:16px;right:16px;z-index:50;display:flex;justify-content:space-between;align-items:center;gap:10px;pointer-events:none}
        .tamil-pill{pointer-events:auto;display:inline-flex;min-height:40px;align-items:center;gap:7px;padding:9px 14px;border:1px solid color-mix(in srgb,var(--wedding-accent),transparent 20%);border-radius:999px;background:rgba(20,4,7,.9);color:var(--wedding-highlight);font:700 12px/1.2 system-ui,sans-serif;cursor:pointer;backdrop-filter:blur(8px);box-shadow:0 10px 24px rgba(0,0,0,.55)}
        .tamil-pill:hover{background:rgba(56,10,18,.97)}.tamil-pill:focus-visible,.tamil-action:focus-visible,.tamil-rsvp:focus-visible,.tamil-close:focus-visible{outline:3px solid var(--wedding-highlight);outline-offset:3px}
        .tamil-stage{position:relative;z-index:10;min-height:calc(100dvh - 96px);width:100%;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 16px 8px;gap:10px;perspective:2200px}
        .tamil-wedding.is-premium .tamil-stage{height:auto;min-height:0;justify-content:flex-start;padding:clamp(8px,1.5dvh,16px) 16px 20px}
        .tamil-wedding.is-preview.is-premium .tamil-stage{height:auto;min-height:0;padding:4px 8px 12px}
        .tamil-wedding.is-premium .tamil-book:not(.is-open){height:clamp(300px,48dvh,390px)}
        .tamil-wedding.is-preview.is-premium .tamil-book:not(.is-open){height:clamp(250px,42dvh,340px)}
        .tamil-stage.is-open{justify-content:flex-start;padding-top:72px;padding-bottom:28px}
        .tamil-wedding.is-premium .tamil-stage.is-open{padding-top:12px}
        .tamil-book{position:relative;width:min(380px,92vw);height:clamp(340px,52dvh,430px);display:flex;align-items:stretch;justify-content:center;transform-style:preserve-3d;transition:width .8s cubic-bezier(.22,1,.36,1),transform .25s ease-out}
        .tamil-book.is-open{height:auto;min-height:460px;align-items:stretch}
        .tamil-shadow{position:absolute;left:6%;right:6%;bottom:-24px;height:34px;border-radius:50%;background:radial-gradient(ellipse,rgba(0,0,0,.92),transparent 72%);filter:blur(11px);pointer-events:none;z-index:0}
        .tamil-left{position:relative;width:100%;height:100%;flex-shrink:0;overflow:hidden;border:1.5px solid color-mix(in srgb,var(--wedding-accent),transparent 12%);border-radius:16px;background:linear-gradient(150deg,#4b0d18,#24050a 72%,#150306);box-shadow:0 24px 60px rgba(0,0,0,.82),inset 0 0 0 3px #120205;transition:width .8s cubic-bezier(.22,1,.36,1),border-radius .8s cubic-bezier(.22,1,.36,1)}
        .tamil-cover{position:absolute;inset:0;z-index:4;width:100%;height:100%;padding:15px;border:0;color:inherit;text-align:initial;cursor:pointer;background:radial-gradient(circle at 80% 18%,rgba(250,224,155,.15),transparent 45%),linear-gradient(145deg,#4b0d18,#26050b 70%,#150306)}
        .tamil-cover-mat{width:100%;height:100%;padding:18px 14px;border:1px solid color-mix(in srgb,var(--wedding-accent),transparent 50%);border-radius:11px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;background:linear-gradient(145deg,rgba(75,13,24,.85),rgba(21,3,6,.94))}
        .tamil-kicker{font:700 10px/1.4 system-ui,sans-serif;letter-spacing:2.5px;text-transform:uppercase;color:var(--wedding-accent)}
        .tamil-seal{width:74px;height:74px;border:2px solid var(--wedding-highlight);border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 30% 28%,#fff0c2,var(--wedding-accent) 50%,#9c6712 92%);color:#1c0408;font:900 11px system-ui,sans-serif;letter-spacing:1.3px;text-transform:uppercase;box-shadow:0 10px 24px rgba(0,0,0,.55)}
        .tamil-cover-title{color:var(--wedding-highlight);font-size:28px;line-height:1.2;overflow-wrap:anywhere}
        .tamil-hint{margin-top:10px;color:rgba(255,248,235,.84);font:11px system-ui,sans-serif}
        .tamil-video-layer{display:none;position:absolute;inset:0;width:100%;height:100%;animation:tamilPageReveal .5s ease both;background:#180408}
        .tamil-video-layer.is-visible{display:block}
        .tamil-video,.tamil-poster{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(.86) contrast(1.06) saturate(1.14)}
        .tamil-video-scrim{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;justify-content:flex-end;padding:18px;text-align:center;pointer-events:none;background:linear-gradient(180deg,rgba(14,3,6,.08),rgba(14,3,6,.2) 55%,rgba(14,3,6,.84))}
        .tamil-quote{color:var(--wedding-highlight);font-size:13.5px;font-style:italic;line-height:1.52;text-shadow:0 2px 10px rgba(0,0,0,.9)}
        .tamil-right{position:relative;width:50%;height:auto;min-height:0;min-width:0;flex:0 0 50%;align-self:stretch;overflow:visible;border:1.5px solid color-mix(in srgb,var(--wedding-accent),transparent 12%);border-left:0;border-radius:2px 16px 16px 2px;background:radial-gradient(circle at 50% 15%,rgba(230,180,76,.1),transparent 55%),linear-gradient(165deg,#350811,#1e0409 75%);padding:11px;box-shadow:0 24px 60px rgba(0,0,0,.82),inset 0 0 0 3px #120205;z-index:2;animation:tamilPageReveal .55s ease both}
        .tamil-right-mat{position:relative;z-index:2;width:100%;height:auto;min-height:0;min-width:0;overflow:visible;overscroll-behavior:contain;border:1px solid color-mix(in srgb,var(--wedding-accent),transparent 52%);border-radius:11px;padding:18px 14px;display:flex;flex-direction:column;justify-content:flex-start;gap:0;text-align:center}
        .tamil-right-mat>*{max-width:100%;min-width:0;overflow-wrap:anywhere}
        .tamil-vip{font:700 10px/1.4 system-ui,sans-serif;letter-spacing:2.5px;text-transform:uppercase;color:var(--wedding-accent)}
        .tamil-inner-title{margin-top:6px;color:var(--wedding-highlight);font-size:25px;line-height:1.16;overflow-wrap:anywhere}
        .tamil-event-name{margin-top:4px;color:var(--wedding-accent);font:700 10px/1.4 system-ui,sans-serif;letter-spacing:1.8px;text-transform:uppercase}
        .tamil-rule{width:82px;height:2px;margin:9px auto;background:linear-gradient(90deg,transparent,var(--wedding-highlight),var(--wedding-accent),transparent)}
        .tamil-blessing{color:rgba(255,248,235,.93);font-size:13.5px;font-style:italic;line-height:1.6}
        .tamil-details{margin-top:10px;padding-top:9px;border-top:1px solid color-mix(in srgb,var(--wedding-accent),transparent 74%);display:flex;flex-direction:column;gap:5px;min-width:0;color:#f7e2b4;font:12px/1.4 system-ui,sans-serif;overflow-wrap:anywhere}
        .tamil-detail-tag{margin-right:4px;color:var(--wedding-accent);font-size:10px;font-weight:700;letter-spacing:.8px;text-transform:uppercase}
        .tamil-details a{color:var(--wedding-highlight);text-decoration:underline;text-underline-offset:3px}
        .tamil-premium-countdown{margin:12px auto 0;padding:10px 8px;max-width:340px;border-block:1px solid color-mix(in srgb,var(--wedding-accent),transparent 74%);color:var(--wedding-highlight)}.tamil-premium-countdown>p{margin-bottom:5px;color:var(--wedding-accent);font:700 9px/1.4 system-ui,sans-serif;letter-spacing:2px;text-transform:uppercase}.tamil-premium-countdown [role=timer]{gap:4px}.tamil-premium-countdown [role=timer]>div{min-width:38px}.tamil-premium-countdown [role=timer] .relative.h-14{height:38px;width:40px;border-color:color-mix(in srgb,var(--wedding-accent),transparent 55%);background:rgba(255,248,235,.06)}.tamil-premium-countdown [role=timer] .relative.h-14 span{font-size:15px}.tamil-premium-countdown [role=timer]>div>span:last-child{font-size:8px;color:var(--wedding-accent)}
        .tamil-agenda{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;width:100%;min-width:0;margin:9px 0 0;padding:0;list-style:none;color:#f7e2b4;font:11px/1.45 system-ui,sans-serif;text-align:left}
        .tamil-agenda>li{display:block;width:100%;min-width:0;max-width:100%;padding:5px 8px;border-bottom:1px solid color-mix(in srgb,var(--wedding-accent),transparent 82%);overflow-wrap:anywhere;white-space:normal}
        .tamil-gallery{margin-top:12px}.tamil-gallery .grid{grid-template-columns:repeat(2,minmax(0,1fr))}.tamil-gallery button{aspect-ratio:3/2!important;border-radius:8px!important}.tamil-gallery img{height:100%;width:100%;object-fit:cover}
        .tamil-rsvp{display:block;width:100%;max-width:100%;min-width:0;min-height:40px;margin-top:10px;padding:9px 14px;border:1px solid rgba(255,235,194,.45);border-radius:10px;background:linear-gradient(135deg,#f5d284,var(--wedding-accent) 60%,#b88122);color:#190307;font:800 11px/1.35 system-ui,sans-serif;letter-spacing:1.4px;text-transform:uppercase;white-space:normal;overflow-wrap:anywhere;cursor:pointer}
        .tamil-close{min-height:36px;margin-top:6px;border:0;background:none;color:rgba(255,233,186,.82);font:11px system-ui,sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
        .wedding-rsvp-overlay{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:18px;background:rgba(12,2,5,.86);backdrop-filter:blur(12px)}
        .wedding-rsvp-dialog{position:relative;width:min(560px,100%);max-height:min(92vh,900px);overflow:auto;border:1px solid rgba(230,180,76,.72);border-radius:22px;padding:18px;background:radial-gradient(circle at 50% 0,rgba(230,180,76,.12),transparent 42%),linear-gradient(155deg,#3b0b14,#1b0408 80%);color:#fff8eb;box-shadow:0 28px 90px rgba(0,0,0,.72),inset 0 0 0 4px rgba(15,2,5,.75)}
        .wedding-rsvp-close{position:sticky;top:0;z-index:2;float:right;display:grid;place-items:center;width:40px;height:40px;margin:-7px -7px 0 8px;border:1px solid rgba(230,180,76,.55);border-radius:50%;background:#26060c;color:#fae09b;font:24px/1 system-ui,sans-serif;cursor:pointer}
        .wedding-rsvp-form{clear:both;margin-top:0!important;border:1px solid rgba(230,180,76,.48);background:rgba(28,5,10,.78)!important;color:#fff8eb;box-shadow:none!important}
        .wedding-rsvp-form label>span:first-child,.wedding-rsvp-form legend{color:#fae09b!important}.wedding-rsvp-form label>span:first-child span:last-child{color:rgba(255,248,235,.55)!important}
        .wedding-rsvp-form input,.wedding-rsvp-form textarea{border-color:rgba(230,180,76,.42)!important;background:#1d070c!important;color:#fff8eb!important}
        .wedding-rsvp-form input::placeholder,.wedding-rsvp-form textarea::placeholder{color:rgba(255,248,235,.45)}
        .wedding-rsvp-form input:focus,.wedding-rsvp-form textarea:focus{border-color:#fae09b!important;--tw-ring-color:rgba(230,180,76,.22)!important}
        .wedding-rsvp-form fieldset>div{background:rgba(12,2,5,.72)!important}.wedding-rsvp-form [role=radio]{color:#fff8eb!important}
        .wedding-rsvp-form [role=alert]{border:1px solid rgba(248,113,113,.38);background:rgba(127,29,29,.3)!important;color:#fecaca!important}
        .wedding-rsvp-form h2,.wedding-rsvp-success h2{color:#fae09b!important}.wedding-rsvp-form p,.wedding-rsvp-success p{color:rgba(255,248,235,.78)!important}
        .wedding-rsvp-success{margin:0!important;border:1px solid rgba(230,180,76,.55);background:linear-gradient(155deg,#3b0b14,#1b0408)!important;color:#fff8eb;box-shadow:none!important}
        .tamil-action{min-height:42px;padding:10px 22px;border:1px solid color-mix(in srgb,var(--wedding-accent),transparent 20%);border-radius:999px;background:color-mix(in srgb,var(--wedding-accent),transparent 84%);color:var(--wedding-highlight);font:700 12px system-ui,sans-serif;letter-spacing:.9px;cursor:pointer}
        .tamil-action:hover{background:color-mix(in srgb,var(--wedding-accent),transparent 72%)}
        .tamil-spine{position:absolute;top:0;bottom:0;left:50%;width:30px;transform:translateX(-50%);pointer-events:none;z-index:5;background:linear-gradient(90deg,rgba(0,0,0,.5),rgba(0,0,0,.1) 50%,transparent)}
        @keyframes tamilPageReveal{from{opacity:.25}to{opacity:1}}
        @media(min-width:780px){.tamil-book.is-open{width:min(760px,94vw);height:auto;min-height:clamp(400px,58dvh,480px);max-width:94vw}.tamil-book.is-open .tamil-left{width:50%;height:auto;min-height:clamp(400px,58dvh,480px);border-radius:16px 2px 2px 16px;border-right:1px solid color-mix(in srgb,var(--wedding-accent),transparent 55%)}.tamil-book.is-open .tamil-right{height:auto;min-height:0}}
        @media(max-width:779px){.tamil-stage{min-height:calc(100dvh - 64px);padding:42px 12px 8px}.tamil-stage.is-open{justify-content:flex-start;padding-top:68px;padding-bottom:24px}.tamil-book{height:clamp(320px,50dvh,400px)}.tamil-book.is-open{height:auto;min-height:0;flex-direction:column;gap:10px}.tamil-book.is-open .tamil-left{width:100%;height:clamp(320px,58dvh,400px);min-height:0;border-radius:16px}.tamil-right{width:100%;height:auto;min-height:0;flex:0 0 auto;border-left:1.5px solid color-mix(in srgb,var(--wedding-accent),transparent 12%);border-radius:16px}.tamil-right-mat{min-height:0;height:auto;padding:18px 14px}.tamil-spine{display:none}}
        @media(prefers-reduced-motion:reduce){.tamil-book,.tamil-left,.tamil-right{scroll-behavior:auto!important;transition-duration:.01ms!important;animation-duration:.01ms!important}}
      `}</style>
      {!previewMode && <div className="tamil-topbar"><button type="button" className="tamil-pill" aria-pressed={soundOn} onClick={() => setLocalSoundOn(value => !value)}><span aria-hidden="true">{soundOn ? '🔊' : '🔇'}</span><span>Sound {soundOn ? 'On' : 'Off'}</span></button></div>}

      <main className={`tamil-stage ${open ? 'is-open' : ''}`}>
        <motion.div
          ref={bookRef}
          className={`tamil-book ${open ? 'is-open' : ''}`}
          style={{ rotateX: reduce ? 0 : rotateX, rotateY: reduce ? 0 : rotateY, transformStyle: 'preserve-3d', touchAction: 'pan-y' }}
          onPointerMove={onPointerMove}
          onPointerLeave={resetTilt}
          onPointerCancel={resetTilt}
        >
          <div aria-hidden="true" className="tamil-shadow" />
          <div className="tamil-left">
            <button type="button" className="tamil-cover" style={{ display: open ? 'none' : undefined }} onClick={() => setCardOpen(true)} aria-label={`Open wedding invitation for ${coupleTitle}`}>
              <span className="tamil-cover-mat">
                <span className="tamil-kicker">{e.template?.category || 'WEDDING'} INVITATION</span>
                <span className="tamil-seal">Open</span>
                <span><span className="tamil-cover-title">{coupleTitle}</span><span className="tamil-hint block">{eventName} · Tap card to open</span></span>
              </span>
            </button>
            <div className={`tamil-video-layer ${open ? 'is-visible' : ''}`} aria-hidden={!open}>
              {!videoFailed ? <video ref={videoRef} className="tamil-video" src={videoUrl} poster={posterUrl} loop playsInline muted={!soundOn} preload="none" onError={() => setVideoFailed(true)} /> : posterUrl ? <img className="tamil-video" src={posterUrl} alt="Celebration" /> : <p className="tamil-quote">Video preview unavailable</p>}
              <div className="tamil-video-scrim"><p className="tamil-quote">“{blessing}”</p></div>
            </div>
          </div>

          <AnimatePresence initial={false}>{open && <motion.section
            key="wedding-details-page"
            initial={reduce ? false : { opacity: 0.25, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? undefined : { opacity: 0, x: 12 }}
            transition={{ duration: reduce ? 0 : 0.5, ease: 'easeOut' }}
            className="tamil-right"
            aria-label="Wedding invitation details"
          >
            <div aria-hidden="true" className="tamil-spine" />
            <div className="tamil-right-mat">
              <p className="tamil-vip">Warmest Welcome</p>
              <h1 className="tamil-inner-title">{coupleTitle}</h1>
              <p className="tamil-event-name">{eventName}</p>
              <div aria-hidden="true" className="tamil-rule" />
              <p className="tamil-blessing">“{blessing}”</p>
              <div className="tamil-details">
                <div><span className="tamil-detail-tag">Date:</span><span>{dateLabel}</span></div>
                {str(e.venue) && <div><span className="tamil-detail-tag">Venue:</span><span>{e.venue}</span></div>}
                {str(e.data?.hostName) && <div><span className="tamil-detail-tag">Hosted by:</span><span>{str(e.data.hostName)}</span></div>}
                {directionsUrl && <a href={directionsUrl} target="_blank" rel="noreferrer">Directions</a>}
                {dress && <div><span className="tamil-detail-tag">Dress code:</span><span>{dress}</span></div>}
              </div>
              {isPremiumWedding && hasValidEventDate && <div className="tamil-premium-countdown"><p>Until Forever</p><Countdown date={e.date} dark doneText="The celebration has begun." timerLabel="Time until the wedding" /></div>}
              {agenda.length > 0 && <ol className="tamil-agenda" aria-label="Event timeline">{agenda.map((entry, index) => <li key={`${entry.time || ''}-${entry.title}-${index}`}><span>{String(index + 1).padStart(2, '0')} · </span>{entry.time && <strong>{entry.time} </strong>}{entry.title}{entry.description && <small className="ml-1 block opacity-75">{entry.description}</small>}</li>)}</ol>}
              {gallery.length > 0 && <div className="tamil-gallery"><Gallery images={gallery} /></div>}
              <button type="button" className="tamil-rsvp" onClick={previewMode ? undefined : () => setRsvpOpen(true)} aria-disabled={previewMode}>Confirm Attendance (RSVP)</button>
              <button type="button" className="tamil-close" onClick={() => setCardOpen(false)}>Close Card</button>
            </div>
          </motion.section>}</AnimatePresence>
        </motion.div>
        <button type="button" className="tamil-action" aria-expanded={open} onClick={() => setCardOpen(!open)}>{open ? 'Close Invitation' : 'Open Invitation'}</button>
      </main>
      {rsvpOpen && !previewMode && <Rsvp slug={slug} accent={accent} presentation="wedding" onClose={closeRsvp} />}
    </section>
  );
}

const CONFETTI = ['#f472b6', '#facc15', '#38bdf8', '#a78bfa', '#fb923c', '#34d399'];
const BIRTHDAY_CONFETTI = ['#a18244', '#e4d6b1', '#c98f7a', '#153f35', '#d6c184', '#f6edcf'];
function Confetti({ fire, count = 40, colors = CONFETTI, origin }: { fire: boolean; count?: number; colors?: string[]; origin?: { x: number; y: number } }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = Math.random() * Math.PI * 2;
        const dist = 90 + Math.random() * 260;
        const rotate = Math.random() * 720;
        return {
          id: i,
          x: Math.cos(a) * dist,
          y: Math.sin(a) * dist - 80,
          rotate,
          rotateEnd: rotate + Math.random() * 360,
          c: colors[i % colors.length],
          w: 6 + Math.random() * 6,
          h: 8 + Math.random() * 10,
          delay: Math.random() * 0.12,
          duration: 1.8 + Math.random() * 0.6,
        };
      }),
    [count, colors],
  );
  if (!fire) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute z-30 h-0 w-0" style={origin ? { left: origin.x, top: origin.y } : { left: '50%', top: '50%' }}>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute rounded-[2px]"
          style={{ width: p.w, height: p.h, background: p.c }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.3, rotate: 0 }}
          animate={{ x: [0, p.x, p.x * 1.1], y: [0, p.y, p.y + 260], opacity: [1, 1, 0], scale: [0.3, 1, 1], rotate: [0, p.rotate, p.rotateEnd] }}
          transition={{ duration: p.duration, delay: p.delay, ease: [0.2, 0.7, 0.3, 1] }}
        />
      ))}
    </div>
  );
}

function BirthdayReveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: reduce ? 0 : 0.8, delay: reduce ? 0 : delay, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

function Birthday({ e, slug }: { e: Invitation; slug: string }) {
  const previewMode = useContext(InvitationPreviewContext).preview;
  const reduce = useReducedMotion();
  const age = str(e.data?.age);
  const accent = accentOf(e);
  const badgeRef = useRef<HTMLButtonElement>(null);
  const message = str(e.data?.message);
  const date = useMemo(() => {
    const value = new Date(e.date);
    if (Number.isNaN(value.getTime())) return null;
    return {
      date: value.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      time: value.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    };
  }, [e.date]);
  const agenda = useMemo(() => {
    const raw: unknown = e.data?.agenda;
    const entries: unknown[] = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
    return entries.flatMap((entry) => {
      if (typeof entry === 'string') return entry.split(',').map(str).filter(Boolean).map(title => ({ title, time: '', description: '' }));
      if (!entry || typeof entry !== 'object') return [];
      const item = entry as Record<string, unknown>;
      const title = str(item.title ?? item.label ?? item.name);
      const time = str(item.time);
      const description = str(item.description ?? item.desc);
      return title || description ? [{ title, time, description }] : [];
    });
  }, [e.data?.agenda]);
  const images = useMemo(() => {
    const all = [str(e.data?.imageUrl), ...(Array.isArray(e.data?.gallery) ? e.data.gallery.map(str) : [])].filter(Boolean);
    return Array.from(new Set(all)).slice(0, 8);
  }, [e.data?.gallery, e.data?.imageUrl]);
  const venue = str(e.venue) || 'Venue TBA';
  const dress = str(e.data?.dress);
  const mapUrl = str(e.data?.mapUrl);
  const directionsUrl = (() => {
    try {
      const url = new URL(mapUrl);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
    } catch {
      return '';
    }
  })();
  const [confettiRun, setConfettiRun] = useState(0);
  const [confettiOrigin, setConfettiOrigin] = useState<{ x: number; y: number }>();
  useEffect(() => {
    if (reduce || previewMode) return;
    const timer = window.setTimeout(() => {
      setConfettiOrigin({ x: window.innerWidth / 2, y: Math.min(window.innerHeight * 0.35, 300) });
      setConfettiRun(run => run + 1);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [reduce, previewMode]);
  const celebrate = () => {
    if (reduce || previewMode) return;
    const bounds = badgeRef.current?.getBoundingClientRect();
    setConfettiOrigin(bounds ? { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight * 0.35 });
    setConfettiRun(run => run + 1);
  };
  const celebrateRsvp = () => {
    if (reduce || previewMode) return;
    const bounds = document.getElementById('rsvp-form')?.getBoundingClientRect();
    setConfettiOrigin(bounds ? { x: bounds.left + bounds.width / 2, y: bounds.top + 80 } : { x: window.innerWidth / 2, y: window.innerHeight * 0.35 });
    setConfettiRun(run => run + 1);
  };
  const guestName = (new URLSearchParams(window.location.search).get('guest') || '').trim().slice(0, 120);
  const addToCalendar = () => {
    if (!date) return;
    const start = new Date(e.date);
    const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
    const icsDate = (value: Date) => value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const escapeIcs = (value: string) => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const content = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gather//Birthday Invitation//EN', 'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT', `UID:${escapeIcs(e.slug)}@gather`, `DTSTAMP:${icsDate(new Date())}`,
      `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`, `SUMMARY:${escapeIcs(e.title || 'Birthday Celebration')}`,
      `LOCATION:${escapeIcs(venue)}`, ...(message ? [`DESCRIPTION:${escapeIcs(message)}`] : []), 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    const objectUrl = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `${e.slug || 'birthday-celebration'}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  };
  const birthdayTokens = { '--birthday-accent': accent } as CSSProperties;

  return (
    <div className="birthday-experience" style={birthdayTokens}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,400;1,500&family=DM+Sans:wght@400;500;600&family=Inter:wght@400;500;600&family=Playfair+Display:ital,wght@0,500;0,600;1,400&display=swap');
        .birthday-experience{--forest:#153f35;--deep:#0f2e27;--brass:#a18244;--brass-light:#c4a35a;--ivory:#fbf8ef;--paper:#fffdf7;--champ:#e4d6b1;--rose:#c98f7a;--ink:#203f36;--mut:#5d6f66;--line:rgba(161,130,68,.3);--ease:cubic-bezier(.2,.8,.2,1);font:400 16px/1.65 'DM Sans','Inter',system-ui,sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased}
        .birthday-skip{position:absolute;left:-9999px;top:0;z-index:200;border-radius:0 0 10px 0;background:var(--forest);padding:.65rem 1.1rem;color:var(--ivory);font-weight:600;text-decoration:none}.birthday-skip:focus{left:0}
        .birthday-hero{position:relative;isolation:isolate;overflow:hidden;margin:-2rem -1rem 0;padding:clamp(2rem,5.5vw,4rem) 1rem clamp(3.5rem,7vw,5rem);color:var(--ivory);background:radial-gradient(ellipse 80% 60% at 50% -10%,rgba(228,214,177,.28),transparent 60%),radial-gradient(ellipse 65% 50% at 90% 100%,rgba(201,143,122,.22),transparent 60%),linear-gradient(165deg,#1e5144 0%,var(--forest) 45%,var(--deep) 100%)}
        .birthday-hero:after{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:.55;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64'%3E%3Cg fill='none' stroke='%23e4d6b1' stroke-opacity='.12'%3E%3Cpath d='M32 0l32 32-32 32L0 32z'/%3E%3Ccircle cx='32' cy='32' r='9'/%3E%3C/g%3E%3C/svg%3E");-webkit-mask-image:linear-gradient(#000,transparent 78%);mask-image:linear-gradient(#000,transparent 78%)}
        .birthday-hero-in{position:relative;z-index:1;width:min(100%,46rem);margin-inline:auto;text-align:center}
        .birthday-eyebrow{display:inline-flex;align-items:center;gap:.65rem;margin-bottom:1.25rem;color:var(--champ);font-size:.72rem;letter-spacing:.26em;text-transform:uppercase}
        .birthday-eyebrow:before,.birthday-eyebrow:after{content:'';width:2.2rem;height:1px;background:linear-gradient(90deg,transparent,var(--champ))}.birthday-eyebrow:after{transform:scaleX(-1)}
        .birthday-stage{}
        .birthday-card{position:relative;padding:clamp(2rem,6vw,3.5rem) clamp(1.25rem,5vw,3rem);border-radius:28px;border:1px solid rgba(228,214,177,.5);background:linear-gradient(160deg,rgba(255,255,255,.11),rgba(255,255,255,.03));box-shadow:0 40px 90px -40px rgba(0,0,0,.65),inset 0 0 0 6px rgba(15,46,39,.55),inset 0 0 0 7px rgba(228,214,177,.25);transform-style:preserve-3d;touch-action:pan-y}
        .birthday-lead{max-width:30rem;margin:0 auto 1.5rem;color:var(--champ);font:italic clamp(1.05rem,2.6vw,1.3rem)/1.65 'Playfair Display','Cormorant Garamond',Georgia,serif}
        .birthday-badge{display:grid;place-items:center;width:6.75rem;height:6.75rem;margin:0 auto 1rem;border:0;border-radius:50%;color:var(--deep);font:600 2.9rem/1 'Playfair Display','Cormorant Garamond',Georgia,serif;background:radial-gradient(circle at 35% 30%,#f6e8b5,#c6ae70 55%,#8e7137);box-shadow:0 14px 30px -10px rgba(0,0,0,.55),inset 0 2px 4px rgba(255,255,255,.55),inset 0 -4px 8px rgba(0,0,0,.22);transform:translateZ(40px);transition:transform .4s var(--ease);animation:birthday-float 4s ease-in-out infinite}
        .birthday-badge:hover{transform:translateZ(40px) scale(1.06) rotate(-3deg)}@keyframes birthday-float{50%{translate:0 -8px}}
        .birthday-mile{margin-bottom:1rem;color:var(--champ);font:italic 1.1rem 'Playfair Display','Cormorant Garamond',Georgia,serif}
        .birthday-name{margin:0;color:transparent;background:linear-gradient(120deg,#f6edcf,#d6c184 40%,#fff3c4 55%,#c9a550);background-clip:text;-webkit-background-clip:text;font:500 clamp(2.8rem,10vw,5.1rem)/1.03 'Playfair Display','Cormorant Garamond',Georgia,serif;letter-spacing:-.015em;overflow-wrap:anywhere}
        .birthday-when{margin-top:1.35rem;color:#f1e9d2;font-size:1rem;line-height:1.65}.birthday-when strong{color:#fff;font-weight:600}
        .birthday-rule{display:flex;align-items:center;justify-content:center;gap:.75rem;margin:1.6rem 0;color:var(--champ)}.birthday-rule i{width:4rem;height:1px;background:linear-gradient(90deg,transparent,var(--champ))}.birthday-rule i:last-child{transform:scaleX(-1)}.birthday-rule svg{width:1.7rem;height:1.7rem}
        .birthday-countdown .flex{gap:.55rem;flex-wrap:wrap}.birthday-countdown .flex>div{text-align:center}.birthday-countdown .relative.h-14{width:auto;min-width:3.5rem;height:4rem;padding:0 .45rem;border-radius:14px;border-color:rgba(228,214,177,.4);background:rgba(255,255,255,.1);color:var(--ivory);box-shadow:0 10px 20px -12px rgba(0,0,0,.85)}.birthday-countdown [role=timer]>div>span:last-child{margin-top:.35rem;color:var(--champ);font-size:.62rem;letter-spacing:.16em;text-transform:uppercase}.birthday-countdown>p{color:var(--champ);font-size:1.3rem}
        .birthday-cta{display:flex;flex-wrap:wrap;justify-content:center;gap:.75rem;margin-top:1.8rem}.birthday-btn{display:inline-flex;min-height:3rem;align-items:center;justify-content:center;gap:.5rem;padding:0 1.6rem;border:1px solid transparent;border-radius:99px;font:600 .95rem 'DM Sans','Inter',system-ui,sans-serif;text-decoration:none;cursor:pointer;transition:transform .25s var(--ease),box-shadow .25s,background .25s,color .25s}.birthday-btn:hover{transform:translateY(-2px)}.birthday-btn:active{transform:scale(.97)}.birthday-btn:focus-visible,.birthday-badge:focus-visible{outline:3px solid var(--champ);outline-offset:3px}.birthday-btn-gold{background:linear-gradient(135deg,#e4d6b1,#c6ae70);color:var(--deep);box-shadow:0 14px 28px -12px rgba(0,0,0,.65)}.birthday-btn-ghost{border-color:rgba(228,214,177,.6);background:transparent;color:var(--ivory)}.birthday-btn-ghost:hover{background:rgba(255,255,255,.1)}
        .birthday-wrap{width:min(100%,46rem);margin-inline:auto}.birthday-section{padding:clamp(2.75rem,7vw,4.25rem) 0 0}.birthday-head{text-align:center;margin-bottom:1.75rem}.birthday-lab{color:#7c755f;font-size:.7rem;font-weight:600;letter-spacing:.2em;text-transform:uppercase}.birthday-head h2{margin-top:.45rem;color:var(--forest);font:500 clamp(1.85rem,5vw,2.5rem)/1.15 'Playfair Display','Cormorant Garamond',Georgia,serif}
        .birthday-grid2{display:grid;gap:1rem}@media(min-width:600px){.birthday-grid2{grid-template-columns:repeat(2,minmax(0,1fr))}}
        .birthday-tile{position:relative;padding:1.5rem;border:1px solid var(--line);border-radius:20px;background:var(--paper);box-shadow:0 24px 60px -36px rgba(21,63,53,.55);transition:transform .4s var(--ease),box-shadow .4s}.birthday-tile:hover{transform:translateY(-4px);box-shadow:0 28px 56px -30px rgba(21,63,53,.55)}.birthday-big{margin-top:.5rem;color:var(--forest);font:500 1.35rem/1.3 'Playfair Display','Cormorant Garamond',Georgia,serif}.birthday-meta{margin-top:.35rem;color:var(--mut);font-size:.92rem}
        .birthday-btn-line{min-height:2.75rem;margin-top:1rem;padding:0 1.2rem;border-color:var(--forest);background:transparent;color:var(--forest);font-size:.88rem}.birthday-btn-line:hover{background:var(--forest);color:var(--ivory)}
        .birthday-message{margin:2rem 0 0;padding:1.75rem 1.25rem;border-block:1px solid var(--line);color:#31584d;text-align:center;font:italic clamp(1.15rem,3vw,1.45rem)/1.65 'Playfair Display','Cormorant Garamond',Georgia,serif}.birthday-message:before{content:'“';display:block;margin-bottom:.25rem;color:var(--rose);font-size:3rem;line-height:.6}
        .birthday-dress{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.75rem;margin-top:1.5rem}.birthday-chip{padding:.45rem 1.15rem;border:1px solid var(--birthday-accent);border-radius:99px;background:var(--paper);color:var(--forest);font-weight:500}
        .birthday-agenda{position:relative;max-width:32rem;margin:0 auto;padding:0;list-style:none}.birthday-agenda:before{content:'';position:absolute;top:1.1rem;bottom:1.1rem;left:1.1rem;width:1px;background:linear-gradient(var(--birthday-accent),rgba(161,130,68,.12))}.birthday-agenda li{position:relative;display:flex;align-items:flex-start;gap:1rem;padding-bottom:1.35rem}.birthday-agenda li:last-child{padding-bottom:0}.birthday-agenda-num{z-index:1;display:grid;width:2.2rem;height:2.2rem;flex:none;place-items:center;border:1px solid rgba(161,130,68,.65);border-radius:50%;background:var(--forest);color:var(--champ);font-size:.9rem;box-shadow:0 0 0 4px var(--ivory)}.birthday-agenda-copy{padding-top:.25rem;color:var(--forest);font-weight:600}
        .birthday-gallery .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem;perspective:900px}@media(min-width:600px){.birthday-gallery .grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:.9rem}}.birthday-gallery .grid button{aspect-ratio:1;border:1px solid var(--line);border-radius:16px;background:#efe8d6}.birthday-gallery .grid button:hover{transform:translateY(-6px) rotateX(5deg) rotateY(-4deg) scale(1.03)}
        .birthday-rsvp-section{scroll-margin-top:1.25rem}.birthday-rsvp-form,.birthday-rsvp-success{position:relative;padding:clamp(1.5rem,5vw,2.5rem)!important;border:1px solid var(--line)!important;border-radius:28px!important;background:var(--paper)!important;color:var(--ink)!important;box-shadow:0 30px 70px -40px rgba(21,63,53,.6)!important}.birthday-rsvp-form{margin-top:0!important}.birthday-rsvp-success{margin-top:0!important}.birthday-rsvp-form:before{content:'';position:absolute;inset:8px;border:1px solid rgba(161,130,68,.18);border-radius:21px;pointer-events:none}.birthday-rsvp-form.space-y-5>:not(:first-child){margin-top:1.1rem!important}.birthday-rsvp-form fieldset{min-width:0;margin:0;padding:0;border:0}.birthday-rsvp-form legend{margin-bottom:.35rem;color:var(--forest)!important;font-size:.88rem;font-weight:500}.birthday-rsvp-form label>span:first-child{display:flex;align-items:baseline;justify-content:space-between;gap:.5rem;margin-bottom:.35rem;color:var(--forest)!important;font-size:.88rem;font-weight:500}.birthday-rsvp-form label>span:first-child span,.birthday-rsvp-form label>span:first-child span span{color:#8a8372!important;font-size:.78rem;font-weight:400}.birthday-rsvp-form input,.birthday-rsvp-form textarea{min-height:2.9rem;padding:.65rem .9rem;border:1px solid rgba(161,130,68,.4)!important;border-radius:12px!important;background:#fff!important;color:var(--ink)!important;font:400 1rem/1.5 'DM Sans','Inter',system-ui,sans-serif!important;transition:box-shadow .2s,border-color .2s}.birthday-rsvp-form input:focus,.birthday-rsvp-form textarea:focus{border-color:var(--forest)!important;box-shadow:0 0 0 4px rgba(161,130,68,.25)!important;outline:none}.birthday-rsvp-form input[aria-invalid=true],.birthday-rsvp-form textarea[aria-invalid=true]{border-color:#be123c!important}.birthday-rsvp-form [role=radiogroup]{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;border-radius:18px;background:#efe8d6}.birthday-rsvp-form [role=radio]{min-height:3rem;border-radius:14px;color:var(--mut)!important;font:500 .92rem 'DM Sans','Inter',system-ui,sans-serif}.birthday-rsvp-form [role=radio][aria-checked=true]{color:var(--ivory)!important}.birthday-rsvp-form [role=radio][aria-checked=true]>span:first-child{box-shadow:0 8px 16px -8px rgba(21,63,53,.8),inset 0 0 0 1px rgba(161,130,68,.6)}.birthday-rsvp-form>.grid{gap:0 1rem}.birthday-rsvp-form>.grid>label{margin-top:1.1rem}.birthday-rsvp-form .birthday-stepper{display:flex;gap:.5rem}.birthday-rsvp-form .birthday-stepper button{width:3rem;flex:none;border:1px solid rgba(161,130,68,.4);border-radius:12px;background:#fff;color:var(--forest);font-size:1.3rem}.birthday-rsvp-form .birthday-stepper input{text-align:center}.birthday-rsvp-form [role=alert]{color:#be123c}.birthday-rsvp-form>button[type=submit]{width:100%;min-height:3rem;margin-top:1.5rem;border:1px solid rgba(161,130,68,.6);border-radius:99px;background:linear-gradient(135deg,#1e5144,var(--forest))!important;color:var(--ivory)!important;box-shadow:0 14px 28px -14px rgba(21,63,53,.8)}.birthday-rsvp-success{padding:clamp(1.5rem,5vw,2.5rem)!important}.birthday-rsvp-success h2{margin:.8rem 0 .4rem;color:var(--forest)!important;font:500 2rem 'Playfair Display','Cormorant Garamond',Georgia,serif}.birthday-rsvp-success p{color:var(--mut)!important}
        .birthday-rsvp-intro{margin-top:.4rem;color:var(--mut)}.birthday-footer{padding:3rem 1rem 4rem;color:var(--mut);font-size:.88rem;text-align:center}.birthday-footer .birthday-rule{margin:0 auto 1rem}.birthday-footer .birthday-rule i{background:linear-gradient(90deg,transparent,var(--brass))}.birthday-footer .birthday-rule svg{color:var(--brass)}
        .birthday-lightbox{background:rgba(7,28,23,.96)!important;touch-action:pan-y}.birthday-lightbox-image{max-height:80vh!important;width:auto;max-width:min(92vw,60rem)!important;border:1px solid rgba(228,214,177,.4);border-radius:14px!important;box-shadow:0 30px 80px #000!important}.birthday-lightbox button{width:2.9rem;height:2.9rem;border:1px solid rgba(228,214,177,.4);background:rgba(21,63,53,.8);color:#fff;font-size:1.4rem}.birthday-lightbox button:hover{background:var(--forest)}.birthday-lightbox>span{color:#fff;opacity:.85}
        .birthday-agenda-body{padding-top:.25rem}.birthday-agenda-time{display:inline-block;margin-left:.45rem;color:var(--brass);font-size:.78rem;font-weight:600}.birthday-agenda-description{margin-top:.2rem;color:var(--mut);font-size:.9rem}
        .birthday-btns{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem}
        .birthday-rsvp-form>div.grid{gap:0 1rem}
        .birthday-rsvp-form>button[type=submit]{margin-top:1.5rem!important}.birthday-check-circle,.birthday-check-path{stroke-dasharray:160;stroke-dashoffset:160;animation:birthday-check-draw .7s forwards}.birthday-check-path{animation-delay:.5s}@keyframes birthday-check-draw{to{stroke-dashoffset:0}}.birthday-lightbox .birthday-lightbox-prev{left:.75rem}.birthday-lightbox .birthday-lightbox-next{right:.75rem}
        .birthday-photo-fx{position:fixed;inset:0;z-index:150;overflow:hidden;pointer-events:none}
        @media(prefers-reduced-motion:reduce){.birthday-badge,.birthday-tile,.birthday-btn{animation:none!important;transition-duration:.01ms!important}}
        @media(min-width:640px){.birthday-hero{margin-top:-3rem}}
      `}</style>
      <a className="birthday-skip" href="#rsvp">Skip to RSVP</a>
      <div className="birthday-photo-fx" aria-hidden="true"><Confetti key={confettiRun} fire={confettiRun > 0 && !reduce} count={70} colors={BIRTHDAY_CONFETTI} origin={confettiOrigin} /></div>
      <header className="birthday-hero">
        <div className="birthday-hero-in">
          <p className="birthday-eyebrow">{guestName ? `Saved for you, ${guestName}` : 'You’re on the guest list'}</p>
          <div className="birthday-stage">
            <Tilt max={8} round="rounded-[28px]" glareTint="rgba(255,236,190,0.42)">
              <section className="birthday-card" aria-label="Birthday invitation">
                <p className="birthday-lead">An evening of laughter, warmth, and shared memories — saved for you.</p>
                {age && <button ref={badgeRef} type="button" className="birthday-badge" aria-label="Celebrate the milestone" onClick={celebrate}>{age}</button>}
                {age && <p className="birthday-mile">Turning {age} — A Milestone Chapter</p>}
                <h1 className="birthday-name">{str(e.title) || 'Birthday Celebration'}</h1>
                <p className="birthday-when">
                  {date ? <><strong>{date.date}</strong><br />{date.time} · {venue}</> : <><strong>The celebration date will be shared soon.</strong><br />{venue}</>}
                </p>
                <div className="birthday-rule" aria-hidden="true">
                  <i />
                  <svg viewBox="0 0 48 48" fill="none"><path d="M24 37c-2.8-5.9-2.5-11.3 0-16 2.5 4.7 2.8 10.1 0 16Z" fill="currentColor" fillOpacity=".82"/><path d="M23.7 36.8C16.8 34.1 13.1 29.6 12 23c6.8 1 11.2 4.7 11.7 13.8ZM24.3 36.8C31.2 34.1 34.9 29.6 36 23c-6.8 1-11.2 4.7-11.7 13.8Z" fill="currentColor" fillOpacity=".56"/><path d="M12 40h24" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
                  <i />
                </div>
                <div className="birthday-countdown"><Countdown date={e.date} dark doneText="The celebration has begun." timerLabel="Time until the celebration" /></div>
                <div className="birthday-cta">
                  <a className="birthday-btn birthday-btn-gold" href="#rsvp">Reserve my seat</a>
                  <button className="birthday-btn birthday-btn-ghost" type="button" onClick={addToCalendar} disabled={!date}>Add to calendar</button>
                </div>
              </section>
            </Tilt>
          </div>
        </div>
      </header>

      <section className="birthday-section birthday-wrap" aria-label="Event details">
        <BirthdayReveal><div className="birthday-head"><p className="birthday-lab">The celebration</p><h2>Everything you need to know</h2></div></BirthdayReveal>
        <div className="birthday-grid2">
          <BirthdayReveal delay={0.05}><article className="birthday-tile"><p className="birthday-lab">When</p><p className="birthday-big">{date?.date || 'The celebration date will be shared soon.'}</p><p className="birthday-meta">{date ? `Doors open at ${date.time}` : ''}</p></article></BirthdayReveal>
          <BirthdayReveal delay={0.15}><article className="birthday-tile"><p className="birthday-lab">Where</p><p className="birthday-big">{venue}</p>{directionsUrl && <div className="birthday-btns"><a className="birthday-btn birthday-btn-line" href={directionsUrl} target="_blank" rel="noopener noreferrer">Get directions</a></div>}</article></BirthdayReveal>
        </div>
        {message && <BirthdayReveal delay={0.1}><blockquote className="birthday-message">{message}</blockquote></BirthdayReveal>}
        {dress && <BirthdayReveal delay={0.1}><div className="birthday-dress"><span className="birthday-lab">Dress code</span><span className="birthday-chip">{dress}</span></div></BirthdayReveal>}
      </section>

      {agenda.length > 0 && <section className="birthday-section birthday-wrap" aria-label="The evening">
        <BirthdayReveal><div className="birthday-head"><p className="birthday-lab">The evening</p><h2>How it unfolds</h2></div></BirthdayReveal>
        <BirthdayReveal><ol className="birthday-agenda">{agenda.map((item, index) => <li key={`${item.title}-${item.time}-${index}`}><b className="birthday-agenda-num">{index + 1}</b><div className="birthday-agenda-body">{item.title && <div className="birthday-agenda-copy">{item.title}{item.time && <span className="birthday-agenda-time">{item.time}</span>}</div>}{item.description && <p className="birthday-agenda-description">{item.description}</p>}</div></li>)}</ol></BirthdayReveal>
      </section>}

      {images.length > 0 && <section className="birthday-section birthday-wrap birthday-gallery" aria-label="Gallery">
        <BirthdayReveal><div className="birthday-head"><p className="birthday-lab">A glimpse</p><h2>Moments to look forward to</h2></div></BirthdayReveal>
        <BirthdayReveal><Gallery images={images} birthdayTheme title={str(e.title) || 'Birthday celebration'} /></BirthdayReveal>
      </section>}

      {!previewMode && <section id="rsvp" className="birthday-section birthday-wrap birthday-rsvp-section" aria-label="RSVP">
        <BirthdayReveal>
          <div className="birthday-head"><p className="birthday-lab">RSVP</p><h2>Will you join us?</h2><p className="birthday-rsvp-intro">It takes less than a minute. Your place is saved.</p></div>
        </BirthdayReveal>
        <Rsvp slug={slug} accent={accent} presentation="birthday" onSuccess={celebrateRsvp} />
      </section>}

      <footer className="birthday-footer">
        <div className="birthday-rule" aria-hidden="true"><i /><svg viewBox="0 0 48 48" width="28" height="28" fill="none"><path d="M24 37c-2.8-5.9-2.5-11.3 0-16 2.5 4.7 2.8 10.1 0 16Z" fill="currentColor"/><path d="M12 40h24" stroke="currentColor" strokeWidth="1.4"/></svg><i /></div>
        Made for meaningful moments.
      </footer>
    </div>
  );
}

function Engagement({ e }: { e: Invitation }) {
  const previewState = useContext(InvitationPreviewContext);
  const preview = previewState.preview;
  const imageList = [str(e.data?.imageUrl), ...(Array.isArray(e.data?.gallery) ? e.data.gallery.map(str) : [])].filter(Boolean);
  const images = Array.from(new Set(imageList)).slice(0, 8);
  return <EngagementInvitation
    event={e}
    countdown={<Countdown date={e.date} dark/>}
    gallery={images.length ? <Gallery images={images} title={e.title}/> : undefined}
    preview={preview}
    soundEnabled={!preview || previewState.soundOn}
    rsvp={preview ? <PreviewRsvp accent="#555D2B"/> : <Rsvp slug={e.slug} accent={accentOf(e)} presentation="engagement"/>}
  />;
}

function Anniversary({ e }: { e: Invitation }) {
  const previewState = useContext(InvitationPreviewContext);
  const preview = previewState.preview;
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const pendingRef = useRef(false);
  const [hostHeight, setHostHeight] = useState(() => window.innerHeight);
  const [frameHeight, setFrameHeight] = useState(() => window.innerHeight);
  const [wallState, setWallState] = useState<{ rows: PublicBlessing[]; loading: boolean; error: string }>({ rows: [], loading: !preview, error: '' });
  const invitationState = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const override = (key: string, fallback: string) => params.has(key) ? str(params.get(key)) : fallback;
    const yearValue = override('year', str(e.data?.years) || '25');
    const numericYear = Number(yearValue);
    const suffix = numericYear % 100 >= 11 && numericYear % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[numericYear % 10] || 'th';
    const milestone = /^\d+$/.test(yearValue) ? `${yearValue}${suffix}` : yearValue;
    const eventDate = new Date(e.date);
    let dateISO = Number.isFinite(eventDate.getTime()) ? `${eventDate.getFullYear()}-${String(eventDate.getMonth() + 1).padStart(2, '0')}-${String(eventDate.getDate()).padStart(2, '0')}` : '';
    const dateOverride = params.get('date');
    if (dateOverride && /^\d{4}-\d{2}-\d{2}$/.test(dateOverride)) dateISO = dateOverride;
    let eventTime = Number.isFinite(eventDate.getTime()) ? `${String(eventDate.getHours()).padStart(2, '0')}:${String(eventDate.getMinutes()).padStart(2, '0')}` : '18:30';
    const timeOverride = params.get('dt');
    if (timeOverride && /^([01]\d|2[0-3]):[0-5]\d$/.test(timeOverride)) eventTime = timeOverride;
    const agendaValue = e.data?.agenda;
    const agenda = Array.isArray(agendaValue) ? agendaValue.map(str).filter(Boolean).slice(0, 12) : str(agendaValue).split(/[,;\n]/).map((item) => item.trim()).filter(Boolean).slice(0, 12);
    return {
      coupleNames: override('names', str(e.data?.coupleNames) || e.title || 'Aarav & Meera'),
      milestone,
      dateISO,
      eventTime,
      venue: override('venue', e.venue || 'Venue details will be shared soon'),
      dressCode: override('dress', str(e.data?.dress) || 'Royal Evening Attire • Champagne, Ivory & Gold'),
      invitationNote: override('note', str(e.data?.message) || 'Join us beneath the chandeliers for an evening of music, laughter, and dancing.'),
      agenda: params.has('agenda') ? (params.get('agenda') || '').split(',').map((item) => item.trim()).filter(Boolean).slice(0, 12) : agenda,
      accentColor: override('color', str(e.data?.color) || '#e6c26e'),
      viewportHeight: hostHeight,
      blessings: wallState.rows,
      blessingsLoading: wallState.loading,
      blessingsError: wallState.error
    };
  }, [e, hostHeight, wallState]);
  const frameUrl = useMemo(() => {
    const params = new URLSearchParams({ embedded: '1' });
    if (preview) params.set('preview', '1');
    return `/anniversary-ballroom.html?${params.toString()}`;
  }, [preview]);
  const sendInvitationState = useCallback(() => {
    const frame = iframeRef.current?.contentWindow;
    frame?.postMessage({ type: 'einvite:anniversary-update', payload: invitationState }, window.location.origin);
    if (preview && frame) {
      const soundFrame = frame as Window & { __einviteSetSoundState?: (enabled: boolean) => void };
      if (soundFrame.__einviteSetSoundState) soundFrame.__einviteSetSoundState(previewState.soundOn);
      else frame.postMessage({ type: 'einvite:anniversary-sound', enabled: previewState.soundOn }, window.location.origin);
    }
  }, [invitationState, preview, previewState.soundOn]);

  useEffect(() => {
    sendInvitationState();
  }, [sendInvitationState]);

  useEffect(() => {
    const handleResize = () => setHostHeight(window.innerHeight);
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (preview) {
      setWallState({ rows: [], loading: false, error: '' });
      return;
    }
    const controller = new AbortController();
    setWallState({ rows: [], loading: true, error: '' });
    listPublicBlessings(e.slug, controller.signal)
      .then((rows) => { if (!controller.signal.aborted) setWallState({ rows, loading: false, error: '' }); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setWallState((current) => ({ ...current, loading: false, error: errMsg(error, 'Guest blessings could not be loaded.') })); });
    return () => controller.abort();
  }, [e.slug, preview]);

  useEffect(() => {
    const onMessage = async (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow || !event.data || typeof event.data !== 'object') return;
      const message = event.data as { type?: string; height?: number; payload?: { guestName?: unknown; status?: unknown; guestCount?: unknown; email?: unknown; phone?: unknown; dietary?: unknown; message?: unknown } };
      if (message.type === 'einvite:anniversary-height' && typeof message.height === 'number' && Number.isFinite(message.height)) {
        setFrameHeight(clamp(message.height, 1600, 20000));
        return;
      }
      if (preview || message.type !== 'einvite:anniversary-rsvp' || pendingRef.current || !message.payload) return;
      const { guestName, status, guestCount, email, phone, dietary, message: wish } = message.payload;
      const validStatus = status === 'ATTENDING' || status === 'MAYBE' || status === 'DECLINED';
      const count = Number(guestCount);
      const cleanEmail = typeof email === 'string' ? email.trim() : '';
      const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
      const cleanDietary = typeof dietary === 'string' ? dietary.trim() : '';
      const cleanWish = typeof wish === 'string' ? wish.trim() : '';
      if (
        typeof guestName !== 'string' || !guestName.trim() || guestName.trim().length > 120 || !validStatus ||
        !Number.isInteger(count) || count < 1 || count > 20 || cleanEmail.length > 254 ||
        (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) || cleanPhone.length > 40 ||
        cleanDietary.length > 500 || cleanWish.length > 1000
      ) return;
      pendingRef.current = true;
      let result: { ok: boolean; error?: string };
      try {
        const payload = {
          guestName: guestName.trim(),
          status,
          guestCount: count,
          ...(cleanEmail ? { email: cleanEmail } : {}),
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          ...(cleanDietary ? { dietary: cleanDietary } : {}),
          ...(cleanWish ? { message: cleanWish } : {}),
        };
        const saved = await submitRsvp(e.slug, payload);
        const savedRow = saved.data as PublicBlessing;
        if (savedRow?.message?.trim()) setWallState((current) => ({ rows: [savedRow, ...current.rows.filter((row) => row.createdAt !== savedRow.createdAt || row.guestName !== savedRow.guestName)].slice(0, 50), loading: false, error: '' }));
        result = { ok: true };
      } catch (error) {
        result = { ok: false, error: errMsg(error, 'We couldn’t send your RSVP. Please try again.') };
      } finally {
        pendingRef.current = false;
      }
      iframeRef.current?.contentWindow?.postMessage({ type: 'einvite:anniversary-rsvp-result', ...result, payload: { guestName: guestName.trim(), status, guestCount: count, message: cleanWish } }, window.location.origin);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [e.slug, preview]);

  return <iframe ref={iframeRef} data-anniversary-preview={preview ? 'true' : undefined} title={`${e.title || 'Anniversary'} ballroom invitation`} src={frameUrl} onLoad={sendInvitationState} className="block w-full border-0 bg-[#080407]" style={{ height: frameHeight, minHeight: '100svh' }} loading="eager" />;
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

const RENDERERS: Record<string, (p: { e: Invitation; slug: string }) => ReactElement> = {
  WEDDING: Wedding,
  BIRTHDAY: Birthday,
  ENGAGEMENT: Engagement,
  ANNIVERSARY: Anniversary,
  CORPORATE: Corporate,
};

function CorporateMeetingPage({ invitation }: { invitation: Invitation }) {
  const [visualState, setVisualState] = useState<CorporateInvitationVisualState>({ status: 'ATTENDING', count: 1, tier: 'EXECUTIVE', submitted: false });
  const onVisualChange = useCallback((state: CorporateInvitationVisualState) => setVisualState(state), []);
  return (
    <CorporateInvitationPreview invitation={invitation} viewport="desktop" mode="public" visualState={visualState}>
      <Rsvp slug={invitation.slug} accent={accentOf(invitation)} presentation="corporate" onVisualChange={onVisualChange} />
    </CorporateInvitationPreview>
  );
}

/** Display-only renderer used by the workspace editor; it shares the public category templates. */
export function InvitationDesignPreview({ invitation, viewport = 'desktop', soundOn = false }: { invitation: Invitation; viewport?: 'desktop' | 'mobile'; soundOn?: boolean }) {
  const category = invitation.template?.category || 'CORPORATE';
  if (category === 'CORPORATE') return <CorporateInvitationPreview invitation={invitation} viewport={viewport} />;
  const previewState = { preview: true, soundOn };
  if (category === 'ANNIVERSARY') return <InvitationPreviewContext.Provider value={previewState}><Anniversary e={invitation} /></InvitationPreviewContext.Provider>;
  const theme = themeOf(invitation);
  const isWedding = category === 'WEDDING';
  const isPremiumWedding = isWedding && /premium|primium/i.test(`${invitation.template?.id || ''} ${invitation.template?.name || ''} ${invitation.template?.renderer || ''}`);
  const Render: (p: { e: Invitation; slug: string }) => ReactElement = RENDERERS[category] ?? (({ e }) => <Corporate e={e} />);
  const accent = accentOf(invitation);
  return (
    <InvitationPreviewContext.Provider value={previewState}>
      <div className={`relative isolate min-h-full ${isPremiumWedding ? 'overflow-visible px-3 pt-2 pb-8 sm:px-6' : 'overflow-hidden px-3 py-8 sm:px-6'} ${theme.bg}`} style={isWedding ? { background: 'radial-gradient(circle at 50% 20%, rgba(92,16,29,.42), transparent 55%), radial-gradient(circle at 50% 85%, rgba(0,0,0,.92), #0a0103 100%)' } : undefined}>
        <main className={`relative mx-auto w-full ${isWedding ? 'max-w-[1000px]' : category === 'BIRTHDAY' ? 'max-w-none' : 'max-w-xl'}`}>
          {!isWedding && category !== 'BIRTHDAY' && category !== 'ENGAGEMENT' && <p className={`mb-6 text-center text-sm tracking-widest ${theme.ink}`}>A gathering made for you</p>}
          <Render e={invitation} slug={invitation.slug} />
          {category !== 'BIRTHDAY' && category !== 'ENGAGEMENT' && <div className={isWedding ? 'mx-auto w-full max-w-xl' : ''}>
            {!isWedding && <PreviewRsvp accent={accent} />}
            <footer className={`mt-8 text-center text-sm ${theme.ink}`}>Made for meaningful moments. Made with gather.</footer>
          </div>}
        </main>
      </div>
    </InvitationPreviewContext.Provider>
  );
}

function PreviewRsvp({ accent }: { accent: string }) {
  return (
    <section aria-label="RSVP preview" className="mx-auto mt-8 max-w-xl rounded-3xl border border-white/50 bg-white/90 p-6 shadow-xl sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[.2em]" style={{ color: accent }}>RSVP</p>
      <h2 className="mt-2 font-serif text-2xl text-stone-800">Will you join us?</h2>
      <div className="mt-5 grid gap-3 sm:grid-cols-2" aria-hidden="true">
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-400">Your name</div>
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-400">Email address</div>
      </div>
      <div className="mt-4 inline-flex rounded-xl px-5 py-3 text-sm font-semibold text-white" style={{ background: accent }}>Send response</div>
      <p className="mt-3 text-xs text-stone-500">Preview only · responses are disabled here</p>
    </section>
  );
}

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

function Rsvp({ slug, accent, presentation = 'inline', onClose, onSuccess, onVisualChange }: { slug: string; accent: string; presentation?: 'inline' | 'wedding' | 'birthday' | 'corporate' | 'engagement'; onClose?: () => void; onSuccess?: () => void; onVisualChange?: (state: CorporateInvitationVisualState) => void }) {
  const isWedding = presentation === 'wedding';
  const isBirthday = presentation === 'birthday';
  const isCorporate = presentation === 'corporate';
  const isEngagement = presentation === 'engagement';
  const reduce = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<RsvpDraft>({ guestName: '', email: '', phone: '', status: 'ATTENDING', guestCount: '1', dietary: '', message: '', organization: '', accessTier: 'EXECUTIVE' });
  const [touched, setTouched] = useState<Partial<Record<keyof RsvpDraft, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const errors = useMemo(() => validate(form), [form]);
  useEffect(() => { onVisualChange?.({ status: form.status, count: Number(form.guestCount) || 1, tier: form.accessTier, submitted }); }, [form.status, form.guestCount, form.accessTier, submitted, onVisualChange]);
  useEffect(() => {
    if (!isWedding) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('keydown', onKeyDown); previousFocus?.focus(); };
  }, [isWedding, onClose]);
  const present = (content: ReactNode) => isWedding
    ? createPortal(
        <div className="wedding-rsvp-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
          <div ref={dialogRef} className="wedding-rsvp-dialog" role="dialog" aria-modal="true" aria-label="Wedding RSVP" tabIndex={-1}>
            <button type="button" className="wedding-rsvp-close" onClick={onClose} aria-label="Close RSVP form">×</button>
            {content}
          </div>
        </div>, document.body)
    : content;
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
      if (form.status === 'ATTENDING') onSuccess?.();
    } catch (err) {
      setError(errMsg(err, 'We couldn’t send your RSVP. Please try again.'));
    } finally {
      setPending(false);
    }
  };

  if (submitted)
    return present(
      <motion.div id="rsvp-form" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={spring} className={`relative mt-8 overflow-hidden rounded-3xl bg-white/95 p-10 text-center shadow-xl ${isWedding ? 'wedding-rsvp-success' : isBirthday ? 'birthday-rsvp-success' : isCorporate ? 'corporate-rsvp-success' : ''}`} role="status" aria-live="polite">
        {!isBirthday && !reduce && Array.from({ length: 14 }, (_, i) => (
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
          <motion.circle className={isBirthday ? 'birthday-check-circle' : undefined} cx="26" cy="26" r="24" fill="none" stroke={isWedding ? '#e6b44c' : isBirthday ? '#153f35' : '#365841'} strokeWidth="2.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.7 }} />
          <motion.path className={isBirthday ? 'birthday-check-path' : undefined} d="M15 27l8 8 14-16" fill="none" stroke={isWedding ? '#fae09b' : isBirthday ? '#a18244' : '#365841'} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.7, delay: reduce ? 0 : 0.5 }} />
        </svg>
        <h2 className="mt-5 font-serif text-3xl text-stone-800">Thank you, {form.guestName.trim()}</h2>
        <p className="mt-2 text-stone-600">{isBirthday ? ({ ATTENDING: 'Your seat is saved. We can’t wait to celebrate with you.', MAYBE: 'Thanks for the heads-up. Let us know when you’re sure.', DECLINED: 'We’ll miss you. Thank you for letting us know.' } as Record<Status, string>)[form.status] : THANKS[form.status]}{isBirthday ? ` ${form.status === 'ATTENDING' ? `Confirmed for ${form.guestName.trim()} (${Number(form.guestCount)} ${Number(form.guestCount) === 1 ? 'guest' : 'guests'}).` : `Recorded for ${form.guestName.trim()}.`}` : ''}</p>
        {isCorporate && <p className="mt-3 text-sm">{form.organization && `${form.organization} · `}{form.accessTier} access · {form.guestCount} {Number(form.guestCount) === 1 ? 'seat' : 'seats'}</p>}
        {isCorporate && <button type="button" className="mt-5 min-h-11 rounded-lg border border-amber-300/40 px-5 text-sm font-semibold text-amber-100" onClick={() => { setSubmitted(false); setError(''); }}>Edit RSVP</button>}
        {isBirthday && <button type="button" className="birthday-btn birthday-btn-line" onClick={() => { setForm({ guestName: '', email: '', phone: '', status: 'ATTENDING', guestCount: '1', dietary: '', message: '', organization: '', accessTier: 'EXECUTIVE' }); setTouched({}); setTried(false); setSubmitted(false); setError(''); }}>Send another response</button>}
      </motion.div>
    );

  return present(
    <motion.form
      id="rsvp-form"
      onSubmit={onSubmit}
      noValidate
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      className={`mt-8 space-y-5 rounded-3xl bg-white/95 p-6 shadow-xl sm:p-8 ${isWedding ? 'wedding-rsvp-form' : isBirthday ? 'birthday-rsvp-form' : isCorporate ? 'corporate-rsvp-form' : isEngagement ? 'engagement-rsvp-form' : ''}`}
      aria-label="RSVP"
    >
      {!isBirthday && <div>
        <h2 className="font-serif text-2xl text-stone-800">{isEngagement ? 'Send a Wish & RSVP' : 'Will you be there?'}</h2>
        <p className="mt-1 text-sm text-stone-500">{isEngagement ? 'Leave a blessing for their new chapter.' : 'Let the hosts know by filling in the form below.'}</p>
      </div>}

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
                className={`relative min-h-[2.75rem] rounded-xl text-sm font-medium outline-none transition-colors focus-visible:ring-4 focus-visible:ring-stone-300 ${active ? (isWedding ? 'text-stone-900' : 'text-white') : 'text-stone-600 hover:text-stone-900'}`}
              >
                {active && <motion.span layoutId="rsvp-pill" className="absolute inset-0 rounded-xl shadow" style={{ background: isWedding ? '#e6b44c' : '#365841' }} transition={spring} />}
                <span className="relative">{isBirthday ? ({ ATTENDING: 'Joyfully yes', MAYBE: 'Maybe', DECLINED: 'Can’t make it' } as Record<Status, string>)[s.v] : s.label}</span>
              </motion.button>
            );
          })}
        </div>
      </fieldset>

      <Field label={isEngagement ? 'Your full name' : 'Full name'} error={show('guestName')} count={`${form.guestName.length}/120`}>
        <input className={inputCls(!!show('guestName'))} value={form.guestName} maxLength={120} autoComplete="name" placeholder={isBirthday ? 'How should we greet you?' : undefined} aria-invalid={!!show('guestName')} onChange={(ev) => set('guestName', ev.target.value)} onBlur={blur('guestName')} />
      </Field>

      {isCorporate && <div className="corporate-rsvp-extra">
        <label>Organization<input autoComplete="organization" value={form.organization} onChange={(event) => set('organization', event.target.value)} placeholder="Company or institution" /></label>
        <label>Access / priority tier<select value={form.accessTier} onChange={(event) => set('accessTier', event.target.value as RsvpDraft['accessTier'])}><option value="STANDARD">Standard</option><option value="VIP">VIP</option><option value="EXECUTIVE">Executive keynote</option></select></label>
      </div>}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Email" optional error={show('email')}>
          <input type="email" className={inputCls(!!show('email'))} value={form.email} autoComplete="email" placeholder={isBirthday ? 'you@example.com' : undefined} aria-invalid={!!show('email')} onChange={(ev) => set('email', ev.target.value)} onBlur={blur('email')} />
        </Field>
        <Field label="Phone" optional>
          <input type="tel" className={inputCls(false)} value={form.phone} autoComplete="tel" placeholder={isBirthday ? '+94 7X XXX XXXX' : undefined} onChange={(ev) => set('phone', ev.target.value)} />
        </Field>
      </div>

      <Field label={isBirthday ? 'Number of guests (including you)' : 'Number of guests'} error={show('guestCount')}>
        <div className={`${isBirthday ? 'birthday-stepper' : ''} flex items-center gap-2`}>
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
          <textarea rows={2} className={inputCls(!!show('dietary'))} value={form.dietary} maxLength={500} placeholder={isBirthday ? 'Vegetarian, allergies…' : undefined} onChange={(ev) => set('dietary', ev.target.value)} onBlur={blur('dietary')} />
      </Field>
      <Field label={isEngagement ? 'Your wish for the couple' : isBirthday ? 'A note for the host' : 'Message to the hosts'} optional error={show('message')} count={`${form.message.length}/1000`}>
        <textarea rows={3} className={inputCls(!!show('message'))} value={form.message} maxLength={1000} placeholder={isEngagement ? 'Write a heartfelt wish…' : isBirthday ? 'Anything you’d like us to know…' : undefined} onChange={(ev) => set('message', ev.target.value)} onBlur={blur('message')} />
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
        style={{ background: isWedding ? 'linear-gradient(135deg,#f5d284,#e6b44c 60%,#b88122)' : isEngagement ? '#555D2B' : '#365841', color: isWedding ? '#190307' : '#fff' }}
      >
        {pending ? 'Sending…' : isEngagement ? 'Seal & send wish' : isBirthday ? 'Send my RSVP' : 'Send RSVP'}
      </motion.button>
    </motion.form>
  );
}

/* ───────────────────────── Page ───────────────────────── */

function Shell({ children, bg = THEME.CORPORATE.bg, style }: { children: ReactNode; bg?: string; style?: CSSProperties }) {
  return <div className={`relative min-h-screen overflow-x-hidden px-4 py-8 sm:py-12 ${bg}`} style={style}>{children}</div>;
}

function getInvitationTemplateRecord(invitation: Invitation): Record<string, unknown> | null {
  const template = invitation.template as Invitation['template'] & { templateConfig?: unknown; template_config?: unknown; schema?: unknown; configJson?: unknown; config_json?: unknown };
  const saved = template.config ?? template.templateConfig ?? template.template_config ?? template.schema ?? template.configJson ?? template.config_json;
  if (saved === undefined || saved === null || saved === '') return null;
  if (typeof saved === 'string' && /^\s*(?:<!doctype\s+html|<html\b|<style\b|<main\b|<div\b)/i.test(saved)) return { templateMode: 'html', htmlCode: saved };
  const raw = typeof saved === 'string' ? saved : JSON.stringify(saved);
  const parsed = parseTemplateConfig(raw);
  return parsed.config && Object.keys(parsed.config).length ? parsed.config : null;
}

function getInvitationTemplateHtml(invitation: Invitation): string {
  return resolveTemplateHtmlSource(invitation.template);
}

function getInvitationTemplateConfig(invitation: Invitation): TemplateConfig | null {
  const config = getInvitationTemplateRecord(invitation);
  if (!config || Object.keys(config).length === 0) return null;
  return config as TemplateConfig;
}

function ConfiguredInvitationPage({ invitation, config }: { invitation: Invitation; config: TemplateConfig }) {
  const data = invitation.data || {};
  const eventPreview: TemplateEventPreview = {
    templateId: invitation.template.id,
    templateName: invitation.template.name,
    templateRenderer: invitation.template.renderer,
    category: invitation.template.category,
    title: invitation.title,
    coupleNames: [str(data.groomName), str(data.brideName)].filter(Boolean).join(' & ') || invitation.title,
    groomName: str(data.groomName),
    brideName: str(data.brideName),
    eventName: str(data.eventName),
    date: invitation.date,
    venue: invitation.venue,
    hostName: str(data.hostName),
    message: str(data.message) || 'We look forward to celebrating with you.',
    dress: str(data.dress),
    mapUrl: str(data.mapUrl),
    agenda: formatAgenda(data.agenda),
    age: str(data.age),
    years: str(data.years),
    imageUrl: str(data.imageUrl) ? media(str(data.imageUrl)) : ['seed-wedding-luxury-kandyan', 'seed-wedding-western'].includes(invitation.template.id) ? '' : invitation.template.previewImage ? media(invitation.template.previewImage) : undefined,
    videoUrl: str(data.videoUrl) ? media(str(data.videoUrl)) : undefined,
    arrivalTime: str(data.arrivalTime || data.arrival_time),
    ceremonyTime: str(data.ceremonyTime || data.ceremony_time),
    ceremonyVenue: str(data.ceremonyVenue || data.ceremony_venue),
    venueNotes: str(data.venueNotes || data.venue_notes),
    accommodation: str(data.accommodation || data.stay || data.hotel),
    stayDetails: str(data.stayDetails || data.stay_details || data.accommodationDetails),
    rsvpDate: str(data.rsvpDate || data.rsvp_date),
    gallery: Array.isArray(data.gallery) ? data.gallery.filter((url): url is string => typeof url === 'string' && Boolean(url)).slice(0, 8).map(media) : [],
    familyLine: optionalEventField(data, 'familyLine'),
    heroTagline: optionalEventField(data, 'heroTagline'),
    heroHeading: optionalEventField(data, 'heroHeading'),
    heroDescription: optionalEventField(data, 'heroDescription'),
    groomProfession: optionalEventField(data, 'groomProfession'),
    groomBadge: optionalEventField(data, 'groomBadge'),
    groomFullName: optionalEventField(data, 'groomFullName'),
    groomParents: optionalEventField(data, 'groomParents'),
    groomBio: optionalEventField(data, 'groomBio'),
    brideProfession: optionalEventField(data, 'brideProfession'),
    brideBadge: optionalEventField(data, 'brideBadge'),
    brideFullName: optionalEventField(data, 'brideFullName'),
    brideParents: optionalEventField(data, 'brideParents'),
    brideBio: optionalEventField(data, 'brideBio'),
    storyScene1Badge: optionalEventField(data, 'storyScene1Badge'),
    storyScene1Title: optionalEventField(data, 'storyScene1Title'),
    storyScene1Description: optionalEventField(data, 'storyScene1Description'),
    storyScene2Badge: optionalEventField(data, 'storyScene2Badge'),
    storyScene2Title: optionalEventField(data, 'storyScene2Title'),
    storyScene2Description: optionalEventField(data, 'storyScene2Description'),
    storyScene3Badge: optionalEventField(data, 'storyScene3Badge'),
    storyScene3Title: optionalEventField(data, 'storyScene3Title'),
    storyScene3Description: optionalEventField(data, 'storyScene3Description'),
    saveTheDateLabel: optionalEventField(data, 'saveTheDateLabel'),
    ceremonyTitle: optionalEventField(data, 'ceremonyTitle'),
    ceremonyDate: optionalEventField(data, 'ceremonyDate'),
    ceremonyVenueName: optionalEventField(data, 'ceremonyVenueName'),
    ceremonyMapUrl: optionalEventField(data, 'ceremonyMapUrl'),
    receptionTitle: optionalEventField(data, 'receptionTitle'),
    receptionDate: optionalEventField(data, 'receptionDate'),
    receptionTime: optionalEventField(data, 'receptionTime'),
    receptionVenue: optionalEventField(data, 'receptionVenue'),
    receptionMapUrl: optionalEventField(data, 'receptionMapUrl'),
    rsvpClosingNote: optionalEventField(data, 'rsvpClosingNote'),
  };

  return <Shell bg="bg-[#f7f4ee]">
    <TemplateConfigPreview config={config} eventPreview={eventPreview} fallbackImage={media(invitation.template.previewImage || '')} publicView />
    <div className="mx-auto mt-8 max-w-2xl">
      <Rsvp slug={invitation.slug} accent={accentOf(invitation)} />
      <footer className="mt-10 text-center text-sm text-stone-500">Made for meaningful moments. Made with gather.</footer>
    </div>
    <EventMusic src={media(str(data.musicUrl))} title={invitation.title} />
  </Shell>;
}

function ConfiguredHtmlInvitationPage({ invitation, htmlCode }: { invitation: Invitation; htmlCode: string }) {
  const data = invitation.data || {};
  const parsedNames = parseCoupleNames(invitation.title);
  const eventPreview: TemplateEventPreview = {
    slug: invitation.slug,
    templateId: invitation.template.id,
    templateName: invitation.template.name,
    templateRenderer: invitation.template.renderer,
    title: invitation.title,
    category: invitation.template.category,
    groomName: str(data.groomName) || parsedNames.groomName,
    brideName: str(data.brideName) || parsedNames.brideName,
    eventName: str(data.eventName),
    date: invitation.date,
    venue: invitation.venue,
    hostName: str(data.hostName),
    message: str(data.message) || 'We look forward to celebrating with you.',
    dress: str(data.dress),
    mapUrl: str(data.mapUrl),
    agenda: formatAgenda(data.agenda),
    age: str(data.age),
    years: str(data.years),
    imageUrl: str(data.imageUrl) ? media(str(data.imageUrl)) : ['seed-wedding-luxury-kandyan', 'seed-wedding-western'].includes(invitation.template.id) ? '' : invitation.template.previewImage ? media(invitation.template.previewImage) : undefined,
    videoUrl: str(data.videoUrl) ? media(str(data.videoUrl)) : undefined,
    arrivalTime: str(data.arrivalTime || data.arrival_time),
    ceremonyTime: str(data.ceremonyTime || data.ceremony_time),
    ceremonyVenue: str(data.ceremonyVenue || data.ceremony_venue),
    venueNotes: str(data.venueNotes || data.venue_notes),
    accommodation: str(data.accommodation || data.stay || data.hotel),
    stayDetails: str(data.stayDetails || data.stay_details || data.accommodationDetails),
    rsvpDate: str(data.rsvpDate || data.rsvp_date),
    gallery: Array.isArray(data.gallery) ? data.gallery.filter((url): url is string => typeof url === 'string' && Boolean(url)).slice(0, 8).map(media) : [],
    familyLine: optionalEventField(data, 'familyLine'),
    heroTagline: optionalEventField(data, 'heroTagline'),
    heroHeading: optionalEventField(data, 'heroHeading'),
    heroDescription: optionalEventField(data, 'heroDescription'),
    groomProfession: optionalEventField(data, 'groomProfession'),
    groomBadge: optionalEventField(data, 'groomBadge'),
    groomFullName: optionalEventField(data, 'groomFullName'),
    groomParents: optionalEventField(data, 'groomParents'),
    groomBio: optionalEventField(data, 'groomBio'),
    brideProfession: optionalEventField(data, 'brideProfession'),
    brideBadge: optionalEventField(data, 'brideBadge'),
    brideFullName: optionalEventField(data, 'brideFullName'),
    brideParents: optionalEventField(data, 'brideParents'),
    brideBio: optionalEventField(data, 'brideBio'),
    storyScene1Badge: optionalEventField(data, 'storyScene1Badge'),
    storyScene1Title: optionalEventField(data, 'storyScene1Title'),
    storyScene1Description: optionalEventField(data, 'storyScene1Description'),
    storyScene2Badge: optionalEventField(data, 'storyScene2Badge'),
    storyScene2Title: optionalEventField(data, 'storyScene2Title'),
    storyScene2Description: optionalEventField(data, 'storyScene2Description'),
    storyScene3Badge: optionalEventField(data, 'storyScene3Badge'),
    storyScene3Title: optionalEventField(data, 'storyScene3Title'),
    storyScene3Description: optionalEventField(data, 'storyScene3Description'),
    saveTheDateLabel: optionalEventField(data, 'saveTheDateLabel'),
    ceremonyTitle: optionalEventField(data, 'ceremonyTitle'),
    ceremonyDate: optionalEventField(data, 'ceremonyDate'),
    ceremonyVenueName: optionalEventField(data, 'ceremonyVenueName'),
    ceremonyMapUrl: optionalEventField(data, 'ceremonyMapUrl'),
    receptionTitle: optionalEventField(data, 'receptionTitle'),
    receptionDate: optionalEventField(data, 'receptionDate'),
    receptionTime: optionalEventField(data, 'receptionTime'),
    receptionVenue: optionalEventField(data, 'receptionVenue'),
    receptionMapUrl: optionalEventField(data, 'receptionMapUrl'),
    rsvpClosingNote: optionalEventField(data, 'rsvpClosingNote'),
  };
  const scrollToRsvp = () => document.getElementById('einvite-rsvp')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const usesEmbeddedTemplateRsvp = ['seed-wedding-luxury-kandyan', 'seed-wedding-western', 'seed-wedding-sakura-verse'].includes(invitation.template.id);
  return <Shell bg="bg-[#080407]">
    <HtmlTemplatePreview key={`${invitation.template.id}:${invitation.slug}`} htmlCode={htmlCode} eventPreview={eventPreview} rsvpHref="#einvite-rsvp" publicView title={`${invitation.title} invitation`} onRsvpRequest={scrollToRsvp} onRsvpSubmit={usesEmbeddedTemplateRsvp ? async payload => { await submitRsvp(invitation.slug, payload); } : undefined} />
    {!usesEmbeddedTemplateRsvp && <div id="einvite-rsvp" className="mx-auto mt-8 max-w-2xl scroll-mt-6 rounded-2xl border border-[#e6b44c]/50 bg-[#130d10] p-4 sm:p-7">
      <Rsvp slug={invitation.slug} accent={accentOf(invitation)} />
    </div>}
    <EventMusic src={media(str(data.musicUrl))} title={invitation.title} />
  </Shell>;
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

  const music = media(str(e.data?.musicUrl));
  const templateHtml = getInvitationTemplateHtml(e);
  if (templateHtml) return <ConfiguredHtmlInvitationPage invitation={e} htmlCode={templateHtml} />;
  const templateConfig = getInvitationTemplateConfig(e);
  const isPremiumWeddingRenderer = e.template?.category === 'WEDDING' && /premium|primium/i.test(`${e.template.id} ${e.template.name} ${e.template.renderer}`);
  if (templateConfig && !isPremiumWeddingRenderer) return <ConfiguredInvitationPage invitation={e} config={templateConfig} />;
  if (isCorporateMeeting(e)) return <><CorporateMeetingPage invitation={e} /><EventMusic src={music} title={e.title} /></>;
  if (e.template?.category === 'ANNIVERSARY') return <><Anniversary e={e} /><EventMusic src={music} title={e.title} /></>;
  if (e.template?.category === 'ENGAGEMENT') return <><Engagement e={e} /><EventMusic src={music} title={e.title} /></>;
  const theme = themeOf(e);
  const isWedding = e.template?.category === 'WEDDING';
  const isBirthday = e.template?.category === 'BIRTHDAY';
  const Render: (p: { e: Invitation; slug: string }) => ReactElement = RENDERERS[e.template?.category] ?? (({ e: invitation }) => <Corporate e={invitation} />);

  return (
    <Shell bg={theme.bg} style={isWedding ? { background: 'radial-gradient(circle at 50% 20%, rgba(92,16,29,.42), transparent 55%), radial-gradient(circle at 50% 85%, rgba(0,0,0,.92), #0a0103 100%)' } : undefined}>
      {!reduce && !isBirthday && (
        <>
          <motion.div aria-hidden className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full opacity-30 blur-3xl" style={{ background: accentOf(e) }} animate={{ x: [0, 40, 0], y: [0, 30, 0] }} transition={{ repeat: Infinity, duration: 14, ease: 'easeInOut' }} />
          <motion.div aria-hidden className="pointer-events-none absolute -right-24 bottom-24 h-80 w-80 rounded-full bg-white/30 blur-3xl" animate={{ x: [0, -40, 0], y: [0, -30, 0] }} transition={{ repeat: Infinity, duration: 18, ease: 'easeInOut' }} />
        </>
      )}
      <main className={`relative mx-auto w-full ${isWedding ? 'max-w-[1000px]' : isBirthday ? 'max-w-none' : 'max-w-xl'}`}>
        {!isWedding && !isBirthday && <p className={`mb-6 text-center text-sm tracking-widest ${theme.ink}`}>A gathering made for you</p>}
        <Render e={e} slug={e.slug} />
        {!isBirthday && <div className={isWedding ? 'mx-auto w-full max-w-xl' : ''}>
          {!isWedding && <Rsvp slug={e.slug} accent={accentOf(e)} />}
          <footer className={`mt-10 text-center text-sm ${theme.ink}`}>Made for meaningful moments. Made with gather.</footer>
        </div>}
      </main>
      <EventMusic src={music} title={e.title} />
    </Shell>
  );
}
