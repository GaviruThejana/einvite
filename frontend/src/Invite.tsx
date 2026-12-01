import { ReactNode, useEffect, useState } from 'react'; import { useParams } from 'react-router-dom'; import { motion } from 'framer-motion'; import { api, media } from './auth';
const useCount = (d: string) => { const [t, setT] = useState(0); useEffect(() => { const i = setInterval(() => setT(Math.max(0, new Date(d).getTime() - Date.now())), 1000); return () => clearInterval(i); }, [d]); const D = 864e5; return `${Math.floor(t / D)}d ${Math.floor(t % D / 36e5)}h ${Math.floor(t % 36e5 / 6e4)}m ${Math.floor(t % 6e4 / 1e3)}s`; };
function Tilt({ children, cls = '' }: { children: ReactNode; cls?: string }) {
  const [r, setR] = useState({ x: 0, y: 0 });
  return <div style={{ perspective: 900 }}><motion.div className={cls} animate={{ rotateX: r.x, rotateY: r.y }} onMouseMove={e => { const b = e.currentTarget.getBoundingClientRect(); setR({ x: -((e.clientY - b.top) / b.height - .5) * 20, y: ((e.clientX - b.left) / b.width - .5) * 20 }); }} onMouseLeave={() => setR({ x: 0, y: 0 })} style={{ transformStyle: 'preserve-3d' }}>{children}</motion.div></div>;
}
function Details({ e }: { e: any }) {
  const d = e.data || {}; const dt = new Date(e.date); const ag = Array.isArray(d.agenda) ? d.agenda : String(d.agenda || '').split(',').filter(Boolean);
  const gallery = [...new Set([d.imageUrl, ...(Array.isArray(d.gallery) ? d.gallery : [])].filter((url): url is string => typeof url === 'string' && !!url))];
  const mapUrl = typeof d.mapUrl === 'string' && /^https?:\/\//i.test(d.mapUrl) ? d.mapUrl : undefined;
  return <div className="space-y-1 text-center"><div>{Number.isNaN(dt.getTime()) ? 'Date to be announced' : dt.toLocaleString([], { dateStyle: 'full', timeStyle: 'short' })}</div><div>{e.venue}</div>{mapUrl && <a className="underline" href={mapUrl} target="_blank" rel="noreferrer">Directions</a>}
    {d.message && <p className="italic">{d.message}</p>}{d.dress && <div>Dress code: {d.dress}</div>}{ag.length > 0 && <ol className="mx-auto mt-4 max-w-sm space-y-2 text-left">{ag.map((item: string, index: number) => <li key={`${index}-${item}`} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs text-white" style={{ background: d.color || '#6366f1' }}>{index + 1}</span><span>{item.trim()}</span></li>)}</ol>}
    {gallery.length > 0 && <div className="mt-4 grid grid-cols-2 gap-2">{gallery.slice(0, 8).map((url, index) => <img key={`${url}-${index}`} src={media(url)} alt={`Event gallery ${index + 1}`} loading="lazy" className="h-36 w-full rounded-xl object-cover" />)}</div>}</div>;
}
const Count = ({ e }: { e: any }) => <div className="text-2xl font-mono text-center my-2">{useCount(e.date)}</div>;
function Wedding({ e }: { e: any }) {
  const [open, setOpen] = useState(false); const c = e.data?.color || '#b8860b';
  return !open ? <div style={{ perspective: 800 }} className="grid place-items-center h-72"><div className="relative w-72 h-48 rounded-lg bg-amber-100 text-slate-800 shadow-2xl cursor-pointer" onClick={() => setOpen(true)}>
    <motion.div className="absolute inset-x-0 top-0 h-24 bg-amber-200 origin-top" style={{ clipPath: 'polygon(0 0,100% 0,50% 100%)' }} whileHover={{ rotateX: 25 }} /><motion.div className="absolute left-1/2 top-16 -ml-8 w-16 h-16 rounded-full grid place-items-center text-white font-bold shadow-lg" style={{ background: c }} animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 2 }}>♥</motion.div><div className="absolute bottom-4 w-full text-center text-sm">Tap the seal to open</div></div></div>
    : <motion.div initial={{ rotateX: -90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ duration: 1 }}><Tilt cls="rounded-2xl bg-amber-50 text-slate-800 p-6 shadow-2xl"><h1 className="text-3xl text-center font-serif" style={{ color: c }}>{e.title}</h1><p className="text-center text-sm">are getting married</p><Count e={e} /><Details e={e} /></Tilt></motion.div>;
}
function Birthday({ e }: { e: any }) {
  const [f, setF] = useState(false); const c = e.data?.color || '#ec4899';
  return <div style={{ perspective: 900 }} className="text-slate-800"><motion.div className="relative cursor-pointer" style={{ transformStyle: 'preserve-3d' }} animate={{ rotateY: f ? 180 : 0 }} transition={{ duration: .8 }} onClick={() => setF(!f)}>
    <div className="rounded-2xl p-8 text-center text-white" style={{ background: c, backfaceVisibility: 'hidden' }}><div className="text-6xl">🎂</div><h1 className="text-3xl font-bold">{e.title}</h1>{e.data?.age && <div className="text-7xl font-black">{e.data.age}</div>}<p>Tap to open</p></div>
    <div className="absolute inset-0 rounded-2xl bg-white p-4 overflow-auto" style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }}><Count e={e} /><Details e={e} /></div></motion.div>
    {f && Array.from({ length: 40 }).map((_, i) => <motion.div key={i} className="fixed w-2 h-3 top-1/2 left-1/2 pointer-events-none" style={{ background: `hsl(${i * 37},90%,60%)` }} initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: (Math.random() - .5) * 700, y: (Math.random() - .8) * 600, rotate: 720, opacity: 0 }} transition={{ duration: 2 }} />)}</div>;
}
function Engagement({ e }: { e: any }) {
  const [on, setOn] = useState(false); const c = e.data?.color || '#14b8a6';
  return <div onClick={() => setOn(true)} style={{ perspective: 900 }}><motion.div className="relative h-[28rem]" style={{ transformStyle: 'preserve-3d' }} animate={{ rotateX: on ? 10 : 0, rotateY: on ? -12 : 0 }}>
    {[0, 1, 2].map(i => <motion.div key={i} className="absolute inset-0 rounded-2xl border" style={{ background: i === 2 ? '#fff' : c + (i ? '88' : '44'), borderColor: c }} animate={{ z: on ? i * 40 : 0, y: on ? -i * 8 : 0 }} transition={{ type: 'spring' }} />)}
    <motion.div className="absolute inset-0 p-6 text-slate-800 overflow-auto" animate={{ opacity: on ? 1 : .9, z: on ? 120 : 0 }}><h1 className="text-3xl text-center font-serif" style={{ color: c }}>{e.title}</h1><p className="text-center">{on ? 'We’re engaged!' : 'Tap to reveal'}</p>{on && <><Count e={e} /><Details e={e} /></>}</motion.div></motion.div></div>;
}
function Anniversary({ e }: { e: any }) {
  const c = e.data?.color || '#f59e0b';
  return <Tilt cls="rounded-3xl p-8 backdrop-blur-xl border"><div style={{ borderColor: c }} className="absolute inset-0 rounded-3xl bg-white/10 border-2" /><div className="relative text-center space-y-2" style={{ transform: 'translateZ(50px)' }}><div className="text-6xl font-black" style={{ color: c }}>{e.data?.years || ''}</div><div>Years of love</div><h1 className="text-2xl font-serif">{e.title}</h1><Count e={e} /><Details e={e} /></div></Tilt>;
}
function Corporate({ e }: { e: any }) {
  const [f, setF] = useState(false); const c = e.data?.color || '#2563eb';
  return <div style={{ perspective: 1000 }} onClick={() => setF(!f)} className="cursor-pointer"><motion.div className="relative min-h-[26rem]" style={{ transformStyle: 'preserve-3d' }} animate={{ rotateY: f ? 180 : 0 }} transition={{ duration: .7 }}>
    <div className="absolute inset-0 rounded-xl bg-slate-100 text-slate-800 p-6 flex flex-col items-center justify-center" style={{ backfaceVisibility: 'hidden', borderTop: `12px solid ${c}` }}><div className="w-16 h-3 rounded bg-slate-400 mb-6" /><div className="text-xs tracking-widest">EXECUTIVE PASS</div><h1 className="text-2xl font-bold text-center">{e.title}</h1><p className="text-sm mt-4">Tap to flip</p></div>
    <div className="absolute inset-0 rounded-xl bg-white text-slate-800 p-4 overflow-auto" style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }}><Details e={e} /></div></motion.div></div>;
}
function Rsvp({ slug }: { slug: string }) {
  const [f, setF] = useState<any>({ guestName: '', email: '', phone: '', status: 'ATTENDING', guestCount: 1, dietary: '', message: '' }); const [ok, setOk] = useState(false); const [err, setErr] = useState('');
  const send = async () => { try { const b = { ...f, guestCount: +f.guestCount }; ['email', 'phone', 'dietary', 'message'].forEach(k => !b[k] && delete b[k]); await api.post('/rsvp/' + slug, b); setOk(true); } catch { setErr('Please check your details'); } };
  const I = (k: string, p: string, t = 'text') => <input className="in" type={t} placeholder={p} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />;
  return ok ? <div className="cd text-center">Thank you! Your RSVP was received.</div> : <div className="cd space-y-2 mt-6"><h2 className="font-semibold">RSVP</h2>{I('guestName', 'Your name')}{I('email', 'Email', 'email')}{I('phone', 'Phone')}
    <select className="in" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="ATTENDING">Attending</option><option value="DECLINED">Declined</option><option value="MAYBE">Maybe</option></select>{I('guestCount', 'Guests', 'number')}{I('dietary', 'Dietary notes')}{I('message', 'Message')}{err && <p className="text-red-400 text-sm">{err}</p>}<button className="bt w-full" disabled={!f.guestName} onClick={send}>Send RSVP</button></div>;
}
const T: any = { WEDDING: Wedding, BIRTHDAY: Birthday, ENGAGEMENT: Engagement, ANNIVERSARY: Anniversary, CORPORATE: Corporate };
export default function Invite() {
  const { slug } = useParams(); const [e, setE] = useState<any>(null); const [nf, setNf] = useState(false);
  useEffect(() => { api.get('/events/public/' + slug).then(r => setE(r.data)).catch(() => setNf(true)); }, [slug]);
  if (nf) return <div className="p-10 text-center">Invitation not found.</div>; if (!e) return <div className="p-10 text-center">Loading…</div>;
  const V = T[e.template?.category] || Corporate;
  return <div className="min-h-screen p-4 bg-gradient-to-b from-slate-900 to-slate-800"><div className="max-w-md mx-auto pt-6"><V e={e} /><Rsvp slug={e.slug} /></div></div>;
}
