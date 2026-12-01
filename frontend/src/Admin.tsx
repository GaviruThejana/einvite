import { useEffect, useState } from 'react'; import { api, useAuth } from './auth';
const blank = { customerId: '', templateId: '', title: '', date: '', venue: '', color: '#6366f1', message: '', mapUrl: '', imageUrl: '', time: '', age: '', years: '', dress: '', agenda: '' };
const localDateTime = (value: string) => { const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export default function Admin() {
  const { logout } = useAuth(); const [cu, setCu] = useState<any[]>([]); const [tp, setTp] = useState<any[]>([]); const [ev, setEv] = useState<any[]>([]);
  const [nu, setNu] = useState({ name: '', email: '', password: '' }); const [f, setF] = useState<any>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const load = async () => { setCu((await api.get('/users')).data); setTp((await api.get('/events/templates')).data); setEv((await api.get('/events')).data); };
  useEffect(() => { load(); }, []);
  const upload = async (file?: File) => { if (!file) return; const fd = new FormData(); fd.append('file', file); const { data } = await api.post('/media/upload', fd); setF({ ...f, imageUrl: data.url }); };
  const uploadGallery = async (files: FileList | null) => { if (!files?.length) return; const urls: string[] = []; for (const file of Array.from(files)) { const fd = new FormData(); fd.append('file', file); const { data } = await api.post('/media/upload', fd); urls.push(data.url); } setF((current: any) => ({ ...current, gallery: [...(current.gallery || []), ...urls] })); };
  const save = async () => { const { customerId, templateId, title, date, venue, ...data } = f; const payload = { customerId, templateId, title, date: new Date(date).toISOString(), venue, data }; if (editing) await api.patch('/events/' + editing, payload); else await api.post('/events', payload); setEditing(null); setF(blank); load(); };
  const edit = (event: any) => { setEditing(event.id); setF({ ...blank, customerId: event.customerId, templateId: event.templateId, title: event.title, date: localDateTime(event.date), venue: event.venue, ...(event.data || {}) }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const S = (k: string, ph: string, t = 'text') => <input className="in" type={t} placeholder={ph} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />;
  return <div className="p-4 max-w-6xl mx-auto space-y-6"><div className="flex justify-between"><h1 className="text-2xl font-bold">Admin Portal</h1><button className="bt" onClick={() => { logout(); location.href = '/'; }}>Logout</button></div>
    <div className="grid grid-cols-3 gap-3 text-center">{[['Customers', cu.length], ['Templates', tp.length], ['Events', ev.length]].map(([a, b]: any) => <div key={a} className="cd"><div className="text-3xl font-bold">{b}</div>{a}</div>)}</div>
    <div className="cd space-y-2"><h2 className="font-semibold">Customers</h2>
      <div className="grid sm:grid-cols-4 gap-2"><input className="in" placeholder="Name" value={nu.name} onChange={e => setNu({ ...nu, name: e.target.value })} /><input className="in" placeholder="Email" value={nu.email} onChange={e => setNu({ ...nu, email: e.target.value })} /><input className="in" placeholder="Password (8+)" value={nu.password} onChange={e => setNu({ ...nu, password: e.target.value })} /><button className="bt" onClick={async () => { await api.post('/users', nu); setNu({ name: '', email: '', password: '' }); load(); }}>Add</button></div>
      {cu.map(c => <div key={c.id} className="flex flex-wrap gap-2 items-center text-sm border-t border-slate-700 pt-2"><span className="flex-1">{c.name} — {c.email}</span>
        <button className="bt" onClick={async () => { await api.patch(`/users/${c.id}/toggle`); load(); }}>{c.active ? 'Active' : 'Inactive'}</button>
        <button className="bt" onClick={async () => { const p = prompt('New password (8+ chars)'); if (p) await api.patch(`/users/${c.id}/password`, { password: p }); }}>Reset password</button></div>)}</div>
    <div className="cd space-y-2"><h2 className="font-semibold">{editing ? 'Edit event' : 'New event'}</h2><div className="grid sm:grid-cols-3 gap-2">
      <select className="in" value={f.customerId} onChange={e => setF({ ...f, customerId: e.target.value })}><option value="">Customer…</option>{cu.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select className="in" value={f.templateId} onChange={e => setF({ ...f, templateId: e.target.value })}><option value="">Template…</option>{tp.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      {S('title', 'Title / names')}{S('date', '', 'datetime-local')}{S('venue', 'Venue')}{S('mapUrl', 'Map URL')}{S('message', 'Message')}{S('age', 'Age (birthday)')}{S('years', 'Years (anniversary)')}{S('dress', 'Dress code')}{S('agenda', 'Agenda / schedule (comma separated)')}
      <label className="text-sm flex items-center gap-2">Color <input type="color" value={f.color} onChange={e => setF({ ...f, color: e.target.value })} /></label>
      <div className="text-sm"><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => upload(e.target.files?.[0])} />{f.imageUrl && <span className="text-green-400"> cover uploaded</span>}</div>
      <div className="text-sm"><label>Gallery images <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => uploadGallery(e.target.files)} /></label>{f.gallery?.length > 0 && <span className="text-green-400"> {f.gallery.length} uploaded</span>}</div></div>
      <button className="bt" disabled={!f.customerId || !f.templateId || !f.title || !f.date} onClick={save}>{editing ? 'Save changes' : 'Create event'}</button>{editing && <button className="bt" onClick={() => { setEditing(null); setF(blank); }}>Cancel</button>}</div>
    <div className="cd space-y-2"><h2 className="font-semibold">Events</h2>{ev.map(e => <div key={e.id} className="flex flex-wrap gap-2 items-center text-sm border-t border-slate-700 pt-2"><span className="flex-1">{e.title} · {e.template.category} · {e._count.rsvps} RSVPs</span>
      <button className="bt" onClick={() => edit(e)}>Edit</button><button className="bt" onClick={async () => { await api.patch('/events/' + e.id, { published: !e.published }); load(); }}>{e.published ? 'Unpublish' : 'Publish'}</button>
      <button className="bt" onClick={() => navigator.clipboard.writeText(`${location.origin}/invite/${e.slug}`)}>Copy link</button></div>)}</div></div>;
}
