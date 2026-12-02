import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';

function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (busy) return; setError(''); setBusy(true);
    try {
      const user = await login(email, password);
      navigate(user?.role === 'ADMIN' ? '/admin' : '/dashboard');
    } catch {
      setError('We couldn’t sign you in with those details. Please try again.');
    } finally { setBusy(false); }
  };

  return <main className="min-h-screen bg-[#f8f9f5] font-sans text-[#273b30]">
    <div className="mx-auto grid min-h-screen max-w-[1440px] lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-[#edf0e3] p-12 lg:flex lg:flex-col lg:justify-between xl:p-16">
        <button type="button" className="flex min-h-11 w-fit items-center gap-3 text-3xl font-semibold tracking-[-1.8px] text-[#365841]" onClick={() => navigate('/')}><span className="text-4xl text-[#81906e]">✳</span>gather<span className="text-[#81906e]">.</span></button>
        <div className="relative z-10 max-w-xl pb-10"><p className="mb-4 text-xs font-semibold uppercase tracking-[.18em] text-[#718067]">A LITTLE PLANNING. A LOT OF MAGIC.</p><h1 className="font-serif text-5xl leading-[1.12] tracking-[-1px] xl:text-6xl">Make room for moments that matter.</h1><p className="mt-6 max-w-md text-base leading-7 text-[#65715e]">Create a beautiful invitation, bring everyone together, and enjoy the moments in between.</p><div className="mt-9 flex items-center gap-3"><div className="flex -space-x-2">{['#d8c7a8', '#c5d0bc', '#d6b9ad'].map(color => <span key={color} className="h-10 w-10 rounded-full border-2 border-[#edf0e3]" style={{ backgroundColor: color }} />)}</div><span className="text-sm text-[#65715e]">For every gathering worth remembering</span></div></div>
        <div className="absolute -bottom-24 -right-8 h-[430px] w-[430px] rounded-full border border-[#d8dfca]" aria-hidden="true"><div className="absolute inset-8 rounded-full border border-[#d8dfca]" /><div className="absolute left-16 top-14 flex h-56 w-40 -rotate-[13deg] flex-col items-center justify-center border border-[#d8d3ba] bg-[#faf8ee] text-center shadow-xl"><span className="text-[#81906e]">✳</span><span className="mt-3 font-serif text-3xl">You’re<br />invited.</span><span className="mt-3 text-xs tracking-widest text-[#7c836e]">WITH LOVE</span></div><div className="absolute right-8 top-20 flex h-52 w-36 rotate-[12deg] items-center justify-center rounded-t-full bg-[#879678] p-4 font-serif text-2xl italic text-white shadow-xl"><span className="flex h-full w-full items-center justify-center rounded-t-full border border-[#c6d0b9]">let’s<br />gather</span></div></div>
      </section>
      <section className="flex min-h-screen items-center justify-center px-5 py-12 sm:px-10 lg:px-14"><div className="w-full max-w-md">
        <div className="mb-10 lg:hidden"><div className="flex items-center gap-2 text-3xl font-semibold tracking-[-1.8px] text-[#365841]"><span className="text-4xl text-[#81906e]">✳</span>gather<span className="text-[#81906e]">.</span></div></div>
        <div className="mb-8"><p className="mb-3 text-xs font-semibold uppercase tracking-[.16em] text-[#718067]">YOUR MOMENTS, BEAUTIFULLY MANAGED</p><h2 className="font-serif text-4xl tracking-[-.6px]">Welcome back.</h2><p className="mt-3 text-sm leading-6 text-[#70796b]">Sign in to tend to your celebrations and the people coming together for them.</p></div>
        <form onSubmit={submit} className="space-y-5 rounded-2xl border border-[#e2e7dc] bg-white p-6 shadow-sm sm:p-8">
          <label className="block text-sm font-medium">Email address<input className="mt-2 min-h-12 w-full rounded-lg border border-[#dfe3dc] bg-white px-3 text-sm outline-none transition focus:border-[#71856a] focus:ring-2 focus:ring-[#dce6d8]" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
          <label className="block text-sm font-medium">Password<input className="mt-2 min-h-12 w-full rounded-lg border border-[#dfe3dc] bg-white px-3 text-sm outline-none transition focus:border-[#71856a] focus:ring-2 focus:ring-[#dce6d8]" type="password" autoComplete="current-password" minLength={8} value={password} onChange={event => setPassword(event.target.value)} required /></label>
          {error && <p role="alert" className="rounded-lg bg-[#faeeec] px-3 py-2 text-sm text-[#a04b45]">{error}</p>}
          <button disabled={busy} className="min-h-12 w-full rounded-lg bg-[#365841] px-5 text-sm font-medium text-white transition hover:bg-[#2f4d38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62836c] focus-visible:ring-offset-2 disabled:opacity-60">{busy ? 'Signing you in…' : 'Sign in to your workspace'}</button>
        </form>
        <p className="mt-6 text-center text-xs leading-5 text-[#76806d]">Your invitation links remain public. Sign in here to manage events and guest responses.</p>
      </div></section>
    </div>
  </main>;
}

export default Login;
