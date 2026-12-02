'use client';
import useSWR from 'swr';
import { fetcher } from './api';
import type { Device, Group, Me } from './types';

export const useMe = () => useSWR<Me>('/api/me', fetcher, { revalidateOnFocus: false });

export function useDevices(params: Record<string, string | undefined> = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return useSWR<{ devices: Device[]; limit: number }>(`/api/devices${q ? '?' + q : ''}`, fetcher, { refreshInterval: 5000 });
}

export const useDevice = (id: string) =>
  useSWR<{ device: Device }>(`/api/devices/${id}`, fetcher, { refreshInterval: 5000 });

export const useGroups = () => useSWR<{ groups: Group[] }>('/api/groups', fetcher);
