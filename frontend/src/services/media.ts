import { api } from './api';

export async function uploadMedia(file: File) {
  const body = new FormData();
  body.append('file', file);
  const { data } = await api.post<{ url: string }>('/media/upload', body);
  return data.url;
}
