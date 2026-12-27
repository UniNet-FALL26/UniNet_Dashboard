import { apiClient } from './api';
import type { Account, StaffProfileRequest } from '../types/auth';

export const staffProfileService = {
  async getMe(signal?: AbortSignal): Promise<Account> {
    const { data } = await apiClient.get<Account>('/profile/me', { signal });
    return data;
  },
  async update(profile: StaffProfileRequest, signal?: AbortSignal): Promise<Account> {
    const { data } = await apiClient.put<Account>('/profile/staff', profile, { signal });
    return data;
  },
};
