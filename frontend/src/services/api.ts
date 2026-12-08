import axios from 'axios';

export const API = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
export const media = (url?: string) => (url && url.startsWith('/') && !url.startsWith('/images/') && !url.startsWith('/wedding_3/') && !url.startsWith('/weeding2/') ? API + url : url);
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
