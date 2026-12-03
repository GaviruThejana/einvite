import { api } from './api';

export async function uploadMedia(file: File) {
  const body = new FormData();
  body.append('file', file);
  const { data } = await api.post<{ url: string }>('/media/upload', body);
  return data.url;
}

export async function uploadAudio(file: File) {
  const body = new FormData();
  body.append('file', file);
  const { data } = await api.post<{ url: string }>('/media/audio', body);
  return data.url;
}
