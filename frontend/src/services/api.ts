import axios from 'axios';

export const API = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
const FRONTEND_MEDIA_PREFIXES = ['/images/', '/wedding_3/', '/weeding2/', '/wedding4/'];
export const media = (url?: string) => {
  if (!url || /^(?:https?:|data:|blob:|\/\/)/i.test(url)) return url;
  if (!url.startsWith('/')) return url;
  return FRONTEND_MEDIA_PREFIXES.some(prefix => url.startsWith(prefix)) ? url : `${API}${url}`;
};
export const api = axios.create({ baseURL: API });

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(response => response, error => {
  if (error.response?.status === 401 && !String(error.config?.url).includes('auth/login')) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/';
  }
  return Promise.reject(error);
});
