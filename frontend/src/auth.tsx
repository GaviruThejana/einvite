import { createContext, useContext, useState, type ReactNode } from 'react'; import { Navigate } from 'react-router-dom';
import { api } from './services/api';
export { API, api, media } from './services/api';
export type User = { id: string; name: string; email?: string; role: 'ADMIN' | 'CUSTOMER' };
type AuthContextValue = { user: User | null; login: (email: string, password: string) => Promise<User>; register: (name: string, email: string, password: string) => Promise<User>; logout: () => void };
export const clearAuthStorage = () => { localStorage.removeItem('token'); localStorage.removeItem('user'); };
const Ctx = createContext<AuthContextValue | null>(null);
export const useAuth = () => { const value = useContext(Ctx); if (!value) throw new Error('useAuth must be used inside AuthProvider'); return value; };
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => { try { const value = JSON.parse(localStorage.getItem('user') || 'null'); if (value && typeof value.id === 'string' && (value.role === 'ADMIN' || value.role === 'CUSTOMER')) return value as User; clearAuthStorage(); return null; } catch { clearAuthStorage(); return null; } });
  const login = async (email: string, password: string) => { const { data } = await api.post('/auth/login', { email, password }); localStorage.setItem('token', data.token); localStorage.setItem('user', JSON.stringify(data.user)); setUser(data.user); return data.user as User; };
  const register = async (name: string, email: string, password: string) => { const { data } = await api.post('/auth/register', { name, email, password }); localStorage.setItem('token', data.token); localStorage.setItem('user', JSON.stringify(data.user)); setUser(data.user); return data.user as User; };
  const logout = () => { clearAuthStorage(); setUser(null); };
  return <Ctx.Provider value={{ user, login, register, logout }}>{children}</Ctx.Provider>;
}
export function Protected({ role, children }: { role: string; children: ReactNode }) { const { user } = useAuth(); return !user ? <Navigate to="/" /> : user.role !== role ? <Navigate to="/" /> : <>{children}</>; }
