import { api } from './api';
import type { Customer } from '../types/models';

export async function listCustomers() {
  const { data } = await api.get<Customer[]>('/users');
  return data;
}

export async function createCustomer(payload: { name: string; email: string; password: string }) {
  return api.post('/users', payload);
}

export async function toggleCustomer(id: string) {
  return api.patch(`/users/${id}/toggle`);
}

export async function resetCustomerPassword(id: string, password: string) {
  return api.patch(`/users/${id}/password`, { password });
}
