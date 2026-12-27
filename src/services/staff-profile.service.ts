import { apiClient } from './api';
import type { Account, StaffProfileRequest } from '../types/auth';
import { validateAvatarFile, validAvatarUpload } from '../utils/staff-avatar-upload';

export const staffProfileService = {
  async getMe(signal?: AbortSignal): Promise<Account> {
    const { data } = await apiClient.get<Account>('/profile/me', { signal });
    return data;
  },
  async update(profile: StaffProfileRequest, signal?: AbortSignal): Promise<Account> {
    const { data } = await apiClient.put<Account>('/profile/staff', profile, { signal });
    return data;
  },
  async uploadAvatar(file: File, signal?: AbortSignal): Promise<string> {
    const issue = validateAvatarFile(file);
    if (issue) throw new Error(issue);
    const body = new FormData();
    body.append('file', file, file.name);
    const { data } = await apiClient.post<unknown>('/images', body, { signal, headers: { 'Content-Type': 'multipart/form-data' } });
    if (!validAvatarUpload(data)) throw new Error('Chưa nhận được ảnh tải lên hợp lệ. Vui lòng thử lại.');
    return data.imageUrl;
  },
};
