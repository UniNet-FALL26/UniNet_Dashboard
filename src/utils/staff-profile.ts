import type { Account, StaffProfileRequest, User, UserProfile } from '../types/auth';

export type StaffProfileForm = Record<keyof StaffProfileRequest, string>;
export type StaffProfileErrors = Partial<Record<keyof StaffProfileForm, string>>;

export const staffProfileLimits = {
  fullName: 255, nickname: 100, avatarUrl: 2048, bio: 4000,
  contactEmail: 255, phone: 30, address: 2000,
} as const;

export function staffProfileForm(profile?: UserProfile | null): StaffProfileForm {
  return {
    fullName: profile?.fullName ?? '', nickname: profile?.nickname ?? '',
    avatarUrl: profile?.avatarUrl ?? '', bio: profile?.bio ?? '',
    contactEmail: profile?.contactEmail ?? '', phone: profile?.phone ?? '', address: profile?.address ?? '',
  };
}

export function staffAvatarUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

export function validateStaffProfile(form: StaffProfileForm, existingAvatar = ''): StaffProfileErrors {
  const errors: StaffProfileErrors = {};
  if (!form.fullName.trim()) errors.fullName = 'Vui lòng nhập họ và tên.';
  for (const field of Object.keys(staffProfileLimits) as (keyof StaffProfileForm)[]) {
    if (form[field].trim().length > staffProfileLimits[field]) errors[field] = `Tối đa ${staffProfileLimits[field]} ký tự.`;
  }
  const avatar = form.avatarUrl.trim();
  // Preserve an unchanged legacy image reference (which may be a relative URL).
  if (avatar && avatar !== existingAvatar.trim() && !staffAvatarUrl(avatar)) errors.avatarUrl = 'Ảnh đại diện không hợp lệ. Vui lòng chọn và tải lại ảnh.';
  const email = form.contactEmail.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.contactEmail = 'Email liên hệ không đúng định dạng.';
  const phone = form.phone.trim();
  if (phone && (!/^\+?[0-9().\-\s]+$/.test(phone) || phone.replace(/\D/g, '').length < 7 || phone.replace(/\D/g, '').length > 15)) errors.phone = 'Số điện thoại phải có từ 7 đến 15 chữ số, có thể gồm + ( ) . - và khoảng trắng.';
  return errors;
}

export function staffProfilePayload(form: StaffProfileForm): StaffProfileRequest {
  const optional = (value: string) => value.trim() || null;
  return {
    fullName: form.fullName.trim(), nickname: optional(form.nickname), avatarUrl: optional(form.avatarUrl),
    bio: optional(form.bio), contactEmail: optional(form.contactEmail), phone: optional(form.phone), address: optional(form.address),
  };
}

export function mergeStaffAccount(user: User, account: Account): User {
  if (user.id !== account.id || !account.profile?.id) throw new Error('Không thể xác thực hồ sơ tài khoản hiện tại.');
  const profile = account.profile;
  return {
    ...user, account, profile, email: account.email,
    name: profile.displayName || profile.fullName || profile.nickname || account.email,
    avatar: profile.avatarUrl || undefined, description: profile.bio || undefined,
  };
}
