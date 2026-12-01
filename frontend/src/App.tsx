import { lazy, Suspense, useState } from 'react'; import { Route, Routes, useNavigate } from 'react-router-dom'; import { Protected, useAuth } from './auth';
const Admin = lazy(() => import('./Admin')); const Dashboard = lazy(() => import('./Dashboard')); const Invite = lazy(() => import('./Invite'));
function Login() {
  const { login } = useAuth(); const nav = useNavigate(); const [email, setE] = useState(''); const [pw, setP] = useState(''); const [err, setErr] = useState('');
  const go = async (e?: string, p?: string) => { try { const u = await login(e ?? email, p ?? pw); nav(u!.role === 'ADMIN' ? '/admin' : '/dashboard'); } catch { setErr('Invalid credentials'); } };
  return <div className="min-h-screen grid place-items-center p-4"><div className="cd w-full max-w-sm space-y-3">
    <h1 className="text-2xl font-bold">E-Invitation System</h1><p className="text-sm text-slate-400">Sign in to manage invitations</p>
    <input className="in" placeholder="Email" value={email} onChange={e => setE(e.target.value)} /><input className="in" type="password" placeholder="Password" value={pw} onChange={e => setP(e.target.value)} />
    {err && <p className="text-red-400 text-sm">{err}</p>}<button className="bt w-full" onClick={() => go()}>Sign in</button>
    </div></div>;
}
export default function App() {
  return <Suspense fallback={<div className="p-10 text-center">Loading…</div>}><Routes><Route path="/" element={<Login />} /><Route path="/admin" element={<Protected role="ADMIN"><Admin /></Protected>} />
    <Route path="/dashboard" element={<Protected role="CUSTOMER"><Dashboard /></Protected>} /><Route path="/invite/:slug" element={<Invite />} /><Route path="*" element={<Login />} /></Routes></Suspense>;
}
