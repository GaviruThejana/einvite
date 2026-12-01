import axios from 'axios'; import { createContext, useContext, useState, ReactNode } from 'react'; import { Navigate } from 'react-router-dom';
export const API = import.meta.env.VITE_API_URL || 'http://localhost:3000';
export const media = (u?: string) => (u && u.startsWith('/') ? API + u : u);
export const api = axios.create({ baseURL: API });
api.interceptors.request.use(c => { const t = localStorage.getItem('token'); if (t) c.headers.Authorization = 'Bearer ' + t; return c; });
api.interceptors.response.use(r => r, e => { if (e.response?.status === 401 && !String(e.config?.url).includes('auth/login')) { localStorage.clear(); location.href = '/'; } return Promise.reject(e); });
type U = { id: string; name: string; role: 'ADMIN' | 'CUSTOMER' } | null;
const Ctx = createContext<any>(null); export const useAuth = () => useContext(Ctx);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<U>(() => { try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { localStorage.removeItem('user'); localStorage.removeItem('token'); return null; } });
  const login = async (email: string, password: string) => { const { data } = await api.post('/auth/login', { email, password }); localStorage.setItem('token', data.token); localStorage.setItem('user', JSON.stringify(data.user)); setUser(data.user); return data.user as U; };
  const logout = () => { localStorage.clear(); setUser(null); };
  return <Ctx.Provider value={{ user, login, logout }}>{children}</Ctx.Provider>;
}
export function Protected({ role, children }: { role: string; children: ReactNode }) { const { user } = useAuth(); return !user ? <Navigate to="/" /> : user.role !== role ? <Navigate to="/" /> : <>{children}</>; }
