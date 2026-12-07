import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { EventData } from '../types/models';
import { media } from '../services/api';
import './EngagementInvitation.css';

type EngagementEvent = { slug: string; title: string; date: string; venue: string; data: EventData };
type Props = { event: EngagementEvent; countdown?: ReactNode; gallery?: ReactNode; rsvp: ReactNode; preview?: boolean; soundEnabled?: boolean };
type Swatch = { color: string; name: string; note: string };

const SWATCHES: Swatch[] = [
  { color: '#EAE2D6', name: 'Warm cream & beige', note: 'Soft ivory silk, warm alabaster and natural linen' },
  { color: '#B6B5A5', name: 'Soft neutral stone', note: 'Muted oatmeal, sand and dove-grey tones' },
  { color: '#D8A79E', name: 'Dusty pink & blush', note: 'Romantic rose quartz, petal blush and dusty pink' },
  { color: '#8D9273', name: 'Sage green', note: 'Botanical sage, eucalyptus and soft meadow hues' },
  { color: '#6E7356', name: 'Olive & moss', note: 'Deep garden olive and earthy botanical accents' },
];

const cleanText = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
const escapeIcs = (value: string) => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
const toIcsDate = (value: Date) => value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function DoubleHeart() {
  return <svg viewBox="0 0 64 64" className="engagement-heart" aria-hidden="true"><path d="M32 54S10 39.5 10 23.5C10 15.5 16.2 10 23.2 10c4.4 0 7.6 2.4 8.8 5.2 1.2-2.8 4.4-5.2 8.8-5.2C47.8 10 54 15.5 54 23.5 54 39.5 32 54 32 54Z"/><path d="M32 50.5S13.5 37.8 13.5 23.8c0-6.4 4.9-10.8 10.3-10.8 3.7 0 6.6 2.2 8.2 5 1.6-2.8 4.5-5 8.2-5 5.4 0 10.3 4.4 10.3 10.8 0 14-18.5 26.7-18.5 26.7Z"/></svg>;
}

function BotanicalRelief() {
  return <svg className="engagement-relief" viewBox="0 0 430 860" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="engagement-emboss" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#9AA56A" stopOpacity=".72"/><stop offset=".52" stopColor="#555D2B" stopOpacity=".5"/><stop offset="1" stopColor="#171B0B" stopOpacity=".85"/></linearGradient></defs>
    <g fill="#475021" fillOpacity=".42" stroke="url(#engagement-emboss)" strokeWidth="1.6">
      <path d="M18 190C45 140 95 115 142 128c-27 34-70 57-124 62Zm14-55c23-53 76-77 126-61-32 34-76 58-126 61Zm56-103c24 40 18 93-16 130C62 118 66 72 88 32Z"/><circle cx="96" cy="148" r="24" fill="none"/><path d="M96 132c10 0 17 7 17 16 0 10-9 17-19 17-12 0-20-10-19-21 1-13 12-21 25-20M24 235Q76 165 148 92m-96 106c12-2 22 6 24 18-12 2-22-6-24-18Zm60-76c12-2 22 6 24 18-12 2-22-6-24-18Z" fill="none"/>
      <path d="M412 175c-37-45-87-63-134-47 30 32 77 50 134 47Zm-16-57c-31-50-84-66-132-46 34 32 81 50 132 46Zm-64-90c-20 42-12 94 22 128 8-44 2-90-22-128Z"/><circle cx="326" cy="146" r="23" fill="none"/><path d="M326 130c-10 0-17 7-17 16 0 10 9 17 19 17 12 0 20-10 19-21-1-13-12-21-25-20m82 103q-52-70-124-139M20 675c32 50 82 70 130 55-30-34-76-54-130-55Zm18 60c34 47 87 61 136 41-34-32-82-48-136-41Zm58 97c20-42 12-94-22-128-8 44-2 90 22 128Z"/><circle cx="104" cy="712" r="25" fill="none"/><path d="M104 696c10 0 17 7 17 16 0 10-9 17-19 17-12 0-20-10-19-21 1-13 12-21 25-20m-80-13q56 71 142 126m201-146c-32 50-82 70-130 55 30-34 76-54 130-55Zm-18 60c-34 47-87 61-136 41 34-32 82-48 136-41Zm-58 97c-20-42-12-94 22-128 8 44 2 90-22 128Z"/><circle cx="326" cy="712" r="25" fill="none"/><path d="M326 696c-10 0-17 7-17 16 0 10 9 17 19 17 12 0 20-10 19-21-1-13-12-21-25-20m80-13q-56 71-142 126"/>
    </g>
    <g fill="none" stroke="#D8B35E" strokeOpacity=".28"><circle cx="215" cy="430" r="72"/><circle cx="215" cy="430" r="61"/><path d="M215 341v36m0 106v36m-89-89h36m106 0h36M152 367l26 26m74 74 26 26m0-126-26 26m-74 74-26 26"/></g>
  </svg>;
}

function CallaLilies() {
  return <svg className="engagement-calla" viewBox="0 0 220 120" fill="none" aria-hidden="true">
    <path d="M22 104C68 82 118 52 166 18M46 92c42-12 88-30 138-48" stroke="#5A6934" strokeWidth="3.2" strokeLinecap="round"/><path d="M68 80c20 12 40 14 56 4-20-6-38-8-56-4Z" fill="#68783C"/>
    <g transform="translate(152 6)"><path d="M8 24C10 6 30-2 46 6 36 16 26 26 16 32Z" fill="#E8B4B2" stroke="#C78A88"/><path d="M12 26C24 18 38 12 46 6 42 18 30 28 15 32Z" fill="#F3CECC"/><path d="m14 25 20-12" stroke="#E5B94C" strokeWidth="2" strokeLinecap="round"/></g>
    <g transform="translate(166 34)"><path d="M6 22C12 8 30 4 44 14 32 22 20 28 10 30Z" fill="#E3A9A7" stroke="#C28381"/><path d="M10 24c12-6 24-9 34-10-8 9-20 14-33 16Z" fill="#F0C6C4"/><path d="m12 23 19-7" stroke="#E5B94C" strokeWidth="2" strokeLinecap="round"/></g>
  </svg>;
}

function GardenIllustration({ image, title }: { image: string; title: string }) {
  return <svg viewBox="0 0 340 230" className="engagement-gazebo" role="img" aria-label={`Watercolor garden illustration for ${title}`}>
    <defs><linearGradient id="garden-sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#DCE6F2" stopOpacity=".65"/><stop offset="1" stopColor="#F7F4EE" stopOpacity=".1"/></linearGradient></defs>
    {image && <image href={image} x="0" y="0" width="340" height="230" preserveAspectRatio="xMidYMid slice" opacity=".22"/>}
    <ellipse cx="170" cy="112" rx="86" ry="74" fill="url(#garden-sky)"/><ellipse cx="170" cy="118" rx="64" ry="54" fill="#D5E2EE" fillOpacity=".3"/>
    <g fill="#8FA068" fillOpacity=".55"><ellipse cx="82" cy="116" rx="28" ry="18"/><ellipse cx="62" cy="124" rx="22" ry="14"/><ellipse cx="106" cy="125" rx="20" ry="13"/><ellipse cx="258" cy="116" rx="28" ry="18"/><ellipse cx="278" cy="124" rx="22" ry="14"/><ellipse cx="234" cy="125" rx="20" ry="13"/></g>
    <path d="M128 112c-6-26-3-50 4-64 7 14 9 38 3 64Zm78 0c-6-24-3-46 4-58 6 12 8 34 2 58Z" fill="#6F804B" fillOpacity=".72"/>
    <g fill="#EAE6DC" stroke="#8C887E" strokeWidth=".9"><path d="M138 76q32-22 64 0Z"/><path d="M142 108h56v6h-56z"/><path d="M147 76h4v32h-4zm13 2h3v30h-3zm16 0h3v30h-3zm13-2h4v32h-4z"/></g>
    <g fill="none" stroke="#A7A296" strokeWidth="1"><path d="M144 76q26-16 52 0m-32-14 6-14 6 14M170 45v9"/></g>
    <g stroke="#5B5C58" strokeWidth="1.1" fill="none"><circle cx="166" cy="102" r="2.2" fill="#5B5C58"/><path d="M166 104v10m0-7-4 4m4-4 3 4m-3 3-3 7m3-7 2 7"/><circle cx="174" cy="102.5" r="2" fill="#5B5C58"/><path d="m174 105-3 9h6z" fill="#7D7E79" fillOpacity=".45"/><path d="m173 114-1 7m3-7 1 7"/></g>
    <path d="m142 114 56 0 16 28h-88z" fill="#F2EFE9" fillOpacity=".55"/>
    <g stroke="#6E6F6A" strokeWidth="1" fill="none"><path d="M26 124c16 0 26-10 26-26 0-8-6-12-11-8-4 3-2 9 3 8m-18 26c-8 0-12 5-10 10 2 4 8 3 9-2m1-4v90m4-86v86m-4-63c8-3 14 3 8 9m280-40c-16 0-26-10-26-26 0-8 6-12 11-8 4 3 2 9-3 8m18 26c8 0 12 5 10 10-2 4-8 3-9-2m-1-4v90m-4-86v86m4-63c-8-3-14 3-8 9"/></g>
  </svg>;
}

function MilestoneArt({ index }: { index: number }) {
  if (index % 2 === 1) return <svg viewBox="0 0 90 84" aria-hidden="true"><path d="m24 44 34-10 10 20-34 12zM24 44l10 22v7l-10-21Zm10 22 34-12v7L34 73ZM24 44l12-22 30-7-8 19"/><ellipse cx="47" cy="46" rx="7" ry="9"/><path d="m47 31 4 4-4 4-4-4zM47 26v3m-5 2 2 2m8-2-2 2"/></svg>;
  return <svg viewBox="0 0 110 86" aria-hidden="true"><path d="M54 8v14m-5-9h10M36 72V34l18-13 18 13v38Z"/><path d="m32 36 22-17 22 17m-22 36V56a5 5 0 0 1 10 0v16m8-28h20v28H72"/><circle cx="54" cy="39" r="4.5"/><path d="M18 72h80M79 56v-6a3 3 0 0 1 6 0v6Z"/></svg>;
}

export function EngagementInvitation({ event, countdown, gallery, rsvp, preview = false, soundEnabled = true }: Props) {
  const reduce = useReducedMotion();
  const shellRef = useRef<HTMLElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const [coverVisible, setCoverVisible] = useState(true);
  const [opening, setOpening] = useState(false);
  const [wishOpen, setWishOpen] = useState(false);
  const [activeDay, setActiveDay] = useState<Date | null>(null);
  const [activeSwatch, setActiveSwatch] = useState(0);
  const [toast, setToast] = useState('');

  const eventDate = useMemo(() => {
    const parsed = new Date(event.date);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }, [event.date]);
  const title = cleanText(event.title) || 'A promise, together';
  const nameParts = title.split(/\s+(?:&|and)\s+/i).map(value => value.trim()).filter(Boolean);
  const firstName = nameParts[0] || title;
  const secondName = nameParts.length > 1 ? nameParts.slice(1).join(' & ') : '';
  const initials = `${firstName[0] || 'E'}${secondName[0] || 'O'}`.toUpperCase();
  const message = cleanText(event.data?.message) || 'Two lives, one promise, and a story that keeps becoming more beautiful. We would be delighted to celebrate this new beginning with you.';
  const dress = cleanText(event.data?.dress);
  const venue = cleanText(event.venue);
  const mapUrl = cleanText(event.data?.mapUrl);
  const validMapUrl = /^https?:\/\//i.test(mapUrl) ? mapUrl : '';
  const agenda = useMemo(() => {
    const source = event.data?.agenda;
    const values = Array.isArray(source) ? source : typeof source === 'string' ? source.split(',') : [];
    return values.map(cleanText).filter(Boolean).slice(0, 8);
  }, [event.data?.agenda]);
  const monthDate = activeDay || eventDate;
  const calendar = useMemo(() => {
    if (!monthDate) return [] as Array<Date | null>;
    const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
    const mondayOffset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
    return [...Array.from({ length: mondayOffset }, () => null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(monthDate.getFullYear(), monthDate.getMonth(), i + 1))];
  }, [monthDate]);
  const dateStrip = useMemo(() => eventDate ? Array.from({ length: 5 }, (_, index) => new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate() + index - 2)) : [], [eventDate]);
  const imageUrl = cleanText(event.data?.imageUrl);

  useEffect(() => () => {
    if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    if (audioRef.current && audioRef.current.state !== 'closed') void audioRef.current.close();
  }, []);

  useEffect(() => {
    if (!wishOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    returnFocusRef.current = previous;
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setWishOpen(false); return; }
      if (event.key !== 'Tab') return;
      const dialog = shellRef.current?.querySelector<HTMLElement>('[data-engagement-dialog]');
      const items = dialog ? Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')) : [];
      if (!items.length) return;
      const lastItem = items[items.length - 1];
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); lastItem?.focus(); }
      else if (!event.shiftKey && document.activeElement === lastItem) { event.preventDefault(); items[0].focus(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener('keydown', onKeyDown); returnFocusRef.current?.focus(); };
  }, [wishOpen]);

  useEffect(() => {
    if (reduce) return;
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.gamma === null || event.beta === null || !shellRef.current) return;
      setTilt(Math.max(-1, Math.min(1, event.gamma / 35)), Math.max(-1, Math.min(1, (event.beta - 45) / 35)));
    };
    window.addEventListener('deviceorientation', onOrientation, { passive: true });
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [reduce]);

  const setTilt = (x: number, y: number) => {
    const shell = shellRef.current;
    if (!shell) return;
    shell.style.setProperty('--engagement-tilt-x', `${-y * 7}deg`);
    shell.style.setProperty('--engagement-tilt-y', `${x * 7}deg`);
    shell.style.setProperty('--engagement-sheen-x', `${(x + 1) * 50}%`);
    shell.style.setProperty('--engagement-sheen-y', `${(y + 1) * 50}%`);
  };
  const pointerTilt = (event: PointerEvent<HTMLElement>) => {
    if (reduce || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    setTilt(((event.clientX - rect.left) / rect.width) * 2 - 1, ((event.clientY - rect.top) / rect.height) * 2 - 1);
  };
  const playTap = (kind: 'open' | 'pill' | 'swatch' | 'wish' = 'pill', index = 0) => {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext;
      if (!AudioContextClass) return;
      const context = audioRef.current ?? new AudioContextClass();
      audioRef.current = context;
      if (context.state === 'suspended') void context.resume();
      const now = context.currentTime;
      const frequencies = kind === 'open' ? [523.25, 659.25, 783.99] : kind === 'wish' ? [659.25, 880] : [523.25 + (index % 5) * 55];
      frequencies.forEach((frequency, i) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, now + i * 0.055);
        gain.gain.setValueAtTime(0.0001, now + i * 0.055);
        gain.gain.exponentialRampToValueAtTime(kind === 'open' ? 0.055 : 0.035, now + i * 0.055 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.22);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(now + i * 0.055); oscillator.stop(now + i * 0.055 + 0.23);
      });
    } catch { /* Sound is a decorative enhancement; interaction still works if unavailable. */ }
  };
  const openEnvelope = () => {
    if (opening || !coverVisible) return;
    setOpening(true); playTap('open');
    if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    openTimerRef.current = window.setTimeout(() => { setCoverVisible(false); setOpening(false); }, reduce ? 0 : 1120);
  };
  const resealEnvelope = () => {
    setWishOpen(false);
    shellRef.current?.querySelector('.engagement-scroll')?.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    setCoverVisible(true);
    setOpening(false);
  };
  const showToast = (messageText: string) => {
    setToast(messageText);
    window.setTimeout(() => setToast(''), 2600);
  };
  const downloadCalendar = () => {
    if (preview) { showToast('Calendar download is available on the published invitation.'); return; }
    if (!eventDate) { showToast('Add an event date to save it to your calendar.'); return; }
    const endDate = new Date(eventDate.getTime() + 2 * 60 * 60 * 1000);
    const calendarText = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gather//Engagement Invitation//EN', 'BEGIN:VEVENT',
      `DTSTART:${toIcsDate(eventDate)}`, `DTEND:${toIcsDate(endDate)}`,
      `SUMMARY:${escapeIcs(`${title} — Engagement Celebration`)}`,
      `DESCRIPTION:${escapeIcs(message)}`, `LOCATION:${escapeIcs(venue)}`,
      `URL:${escapeIcs(window.location.href)}`, 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    const objectUrl = URL.createObjectURL(new Blob([calendarText], { type: 'text/calendar;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = objectUrl; anchor.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-engagement.ics`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    showToast('Engagement celebration saved to your calendar.');
  };
  const dateLabel = eventDate ? eventDate.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : 'Celebration date to follow';
  const timeLabel = eventDate ? eventDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'Celebration time to follow';
  const selectedSwatch = SWATCHES[activeSwatch] || SWATCHES[0];

  return (
    <div className={`engagement-stage ${preview ? 'is-preview' : ''}`}>
      <div className="engagement-bokeh engagement-bokeh-one" aria-hidden="true"/><div className="engagement-bokeh engagement-bokeh-two" aria-hidden="true"/>
      <main ref={shellRef} className="engagement-shell" data-preview={preview ? 'true' : 'false'} onPointerMove={pointerTilt} onPointerLeave={() => setTilt(0, 0)}>
        <div className="engagement-dust" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ '--particle-left': `${(index * 37 + 5) % 100}%`, '--particle-top': `${(index * 53 + 12) % 100}%`, '--particle-size': `${2 + index % 3}px`, '--particle-duration': `${7 + index % 5}s`, '--particle-delay': `${index * -.53}s` } as CSSProperties}/>)}</div>
        <div className={`engagement-scroll paper-texture ${coverVisible ? '' : 'is-unsealed'}`}>
          <div className="engagement-inner">
            <div className="engagement-topbar"><span>{dateLabel}</span><button type="button" onClick={() => { playTap('pill'); resealEnvelope(); }} aria-label="Re-seal invitation envelope"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8m0-5v5h5"/></svg>Re-seal envelope</button></div>
            <header className="engagement-banner"><svg className="engagement-flap-lines" viewBox="0 0 430 146" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0 215 112 430 0"/><path d="M0 0 215 114 430 0"/></svg><div className="engagement-rose-seal" aria-label={`${initials} monogram`}>{initials}</div><CallaLilies/></header>
            <motion.section className="engagement-names" initial={reduce ? false : { opacity: 0, y: 20, rotateX: 15 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: reduce ? 0 : .8, delay: reduce ? 0 : .12 }}>
              <h1>{firstName}</h1>{secondName && <><div className="engagement-amp">&amp;</div><h2>{secondName}</h2></>}
            </motion.section>
            <motion.section className="engagement-garden-card" initial={reduce ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: reduce ? 0 : .7 }}>
              <div className="engagement-garden-glow"/><GardenIllustration image={media(imageUrl) || ''} title={title}/>
            </motion.section>
            <motion.section className="engagement-story" initial={reduce ? false : { opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: reduce ? 0 : .65 }}>
              {message.split(/\n+/).filter(Boolean).map((paragraph, index) => <p key={`${index}-${paragraph}`}>{paragraph}</p>)}
            </motion.section>
            <section className="engagement-save-date">
              <div className="engagement-month"><span>{monthDate?.toLocaleDateString(undefined, { month: 'long' }) || 'Save the date'}</span><span>{monthDate?.getFullYear() || ''}</span></div>
              <div className="engagement-weekdays">{['MON','TUE','WED','THU','FRI','SAT','SUN'].map(day => <span key={day}>{day}</span>)}</div>
              <div className="engagement-calendar" role="grid" aria-label={monthDate ? monthDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'Event date calendar'}>
                {calendar.map((day, index) => day ? <button type="button" role="gridcell" key={day.toISOString()} aria-label={day.toLocaleDateString(undefined, { dateStyle: 'full' })} aria-pressed={!!eventDate && day.toDateString() === eventDate.toDateString()} className={eventDate && day.toDateString() === eventDate.toDateString() ? 'is-event-day' : ''} onClick={() => { playTap('pill', index); setActiveDay(day); }}><span>{day.getDate()}</span>{eventDate && day.toDateString() === eventDate.toDateString() && <DoubleHeart/>}</button> : <span key={`empty-${index}`} aria-hidden="true"/>)}
              </div>
              <button type="button" className="engagement-ceremony-pill" onClick={() => { playTap('pill'); downloadCalendar(); }} title="Save this engagement date to your calendar (.ics)"><span>ENGAGEMENT CELEBRATION</span><strong>{timeLabel}</strong><span className="engagement-calendar-hint">Add to calendar · .ics</span></button>
              {countdown && <div className="engagement-countdown"><p>Counting down to our day</p>{countdown}</div>}
            </section>
            <section className="engagement-plan">
              <div className="engagement-section-heading"><h2>Our Celebration</h2><p>{activeDay ? activeDay.toLocaleDateString(undefined, { dateStyle: 'full' }) : (venue || 'A day held close to our hearts')}</p></div>
              {dateStrip.length > 0 && <div className="engagement-date-strip" aria-label="Choose a day"><div>{dateStrip.map((day, index) => <button key={day.toISOString()} type="button" aria-pressed={(activeDay || eventDate)?.toDateString() === day.toDateString()} onClick={() => { playTap('pill', index); setActiveDay(day); }}><small>{day.toLocaleDateString(undefined, { weekday: 'short' })}</small><span>{day.getDate()}</span></button>)}</div></div>}
              {agenda.length > 0 && <div className="engagement-timeline"><svg viewBox="0 0 356 340" preserveAspectRatio="none" aria-hidden="true"><path className="engagement-timeline-track" d="M178 4C255 58 285 118 178 166S105 278 215 334"/><motion.path d="M178 4C255 58 285 118 178 166S105 278 215 334" initial={{ pathLength: 0 } as any} whileInView={{ pathLength: 1 } as any} viewport={{ once: true }} transition={{ duration: reduce ? 0 : 1.8 }} className="engagement-timeline-draw"/></svg>
                {agenda.map((item, index) => <motion.article key={`${item}-${index}`} className={`engagement-milestone ${index % 2 ? 'is-reversed' : ''}`} initial={reduce ? false : { opacity: 0, y: 14, scale: .97 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: true }} transition={{ duration: reduce ? 0 : .55, delay: reduce ? 0 : index * .12 }}><div className="engagement-milestone-copy"><h3>{item}</h3>{index === 0 && <span>{timeLabel}</span>}</div><MilestoneArt index={index}/></motion.article>)}
              </div>}
            </section>
            {dress && <section className="engagement-dress"><h2>Dress Code</h2><div className="engagement-attire-art" aria-hidden="true"><svg viewBox="0 0 116 128"><g><path d="m21 10 7 9 7-9 10 8 4 44-8 2V67H18V64l-8-2 4-44 7-8Z"/><path d="m28 19-7 13 8 6-7 12m13-18-6-6-5 8m-6 13 1 22-2 52h10l1-36 2 36h11l-3-52V64"/></g><g><path d="M82 14q10 0 10 8l8 11-7 13 7 48H63l7-48-7-13 9-11q0-8 10-8Z"/><path d="M71 49q11 8 22 0M76 59l-6 35m18-35 6 35"/></g></svg></div><p className="engagement-dress-name">{dress}</p><p className="engagement-dress-copy">A romantic, soft and elegant palette inspired by the garden.</p><div className="engagement-swatches" aria-label="Attire colour inspiration">{SWATCHES.map((swatch, index) => <button key={swatch.color} type="button" aria-label={swatch.name} aria-pressed={index === activeSwatch} onMouseEnter={() => setActiveSwatch(index)} onFocus={() => setActiveSwatch(index)} onClick={() => { playTap('swatch', index); setActiveSwatch(index); }} style={{ '--swatch': swatch.color } as CSSProperties}/>)}</div><div className="engagement-swatch-caption" aria-live="polite"><strong>{selectedSwatch.name}</strong><span>{selectedSwatch.note}</span></div></section>}
            {venue && <section className="engagement-location"><span className="engagement-overline">THE GATHERING</span><h2>{venue}</h2>{validMapUrl && <a href={validMapUrl} target="_blank" rel="noreferrer">View directions <span aria-hidden="true">↗</span></a>}</section>}
            {gallery && <section className="engagement-gallery"><h2>A few lovely moments</h2>{gallery}</section>}
            <section className="engagement-wishes"><div><h2>Wishes for the Couple</h2><p>We would love to hear from you.</p></div><button type="button" onClick={() => { playTap('wish'); setWishOpen(true); }}>+ Add a wish</button></section>
            <footer className="engagement-footer"><span aria-hidden="true">✳</span> Made for meaningful moments <span aria-hidden="true">✳</span></footer>
          </div>
        </div>

        {coverVisible && <motion.button type="button" className={`engagement-envelope ${opening ? 'is-opening' : ''}`} aria-label={opening ? 'Opening invitation envelope' : `Open the engagement invitation for ${title}`} aria-expanded={!coverVisible} onClick={openEnvelope} initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : .55 }}>
          <div className="engagement-envelope-body"><div className="engagement-envelope-base"/><BotanicalRelief/><div className="engagement-flap engagement-flap-left"/><div className="engagement-flap engagement-flap-right"/><div className="engagement-flap engagement-flap-bottom"/><div className="engagement-flap engagement-flap-top"/><div className="engagement-gold-burst"/><div className="engagement-wax-seal"><span>{initials}</span></div><span className="engagement-tap-hint">Tap to open</span></div>
        </motion.button>}

        <div className="engagement-dock"><button type="button" onClick={() => { playTap('wish'); setWishOpen(true); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5"/></svg>A WISH</button></div>
        <AnimatePresence>{wishOpen && <motion.div className="engagement-modal-backdrop" data-engagement-dialog onMouseDown={event => { if (event.target === event.currentTarget) setWishOpen(false); }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : .2 }}>
          <motion.section className="engagement-modal-panel paper-texture" role="dialog" aria-modal="true" aria-labelledby="engagement-wish-title" initial={reduce ? false : { opacity: 0, y: 28, rotateX: 16, scale: .95 }} animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: 20, rotateX: -8, scale: .97 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }}>
            <button ref={closeButtonRef} type="button" className="engagement-modal-close" onClick={() => setWishOpen(false)} aria-label="Close wish and RSVP">×</button><div className="engagement-modal-heading"><span>{initials}</span><h2 id="engagement-wish-title">Send a Wish &amp; RSVP</h2><p>Leave a blessing for this new chapter.</p></div>{rsvp}
          </motion.section>
        </motion.div>}</AnimatePresence>
        <AnimatePresence>{toast && <motion.div className="engagement-toast" role="status" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>{toast}</motion.div>}</AnimatePresence>
      </main>
    </div>
  );
}
