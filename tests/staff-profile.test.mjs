import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { staffProfileForm, staffProfilePayload, validateStaffProfile, staffAvatarUrl, mergeStaffAccount } from '../src/utils/staff-profile.ts';

const profile = { id: 'profile-id', fullName: 'Nguyễn Văn A', nickname: 'A', avatarUrl: 'https://example.com/avatar.png', bio: 'Giới thiệu', contactEmail: 'staff@example.com', phone: '+84 912 345 678', address: 'TP. HCM', displayName: 'A' };

test('staff form loads all seven fields from profile and does not use login email as contact email', () => {
  const form = staffProfileForm(profile);
  assert.deepEqual(Object.keys(form), ['fullName', 'nickname', 'avatarUrl', 'bio', 'contactEmail', 'phone', 'address']);
  assert.deepEqual(validateStaffProfile(form), {});
  assert.deepEqual(validateStaffProfile({ ...form, nickname: '' }), {});
  assert.equal(staffProfilePayload({ ...form, nickname: '' }).nickname, null);
  assert.equal(staffProfileForm({ ...profile, contactEmail: null }).contactEmail, '');
});

test('PUT request contains only editable profile fields, trims and clears optional values', () => {
  const payload = staffProfilePayload({ ...staffProfileForm(profile), fullName: '  Nguyễn Văn B ', bio: ' ', phone: '', avatarUrl: '' });
  assert.deepEqual(payload, { fullName: 'Nguyễn Văn B', nickname: 'A', avatarUrl: null, bio: null, contactEmail: 'staff@example.com', phone: null, address: 'TP. HCM' });
});

test('validates required names, length, email, phone and unsafe avatar URLs', () => {
  const errors = validateStaffProfile({ ...staffProfileForm(profile), fullName: ' ', nickname: 'x'.repeat(101), bio: 'a'.repeat(4001), contactEmail: 'invalid', phone: 'abc', address: 'x'.repeat(2001), avatarUrl: 'javascript:alert(1)' });
  assert.equal(Object.keys(errors).length, 7);
  assert.equal(staffAvatarUrl('https://example.org/avatar.jpg'), true);
  assert.equal(staffAvatarUrl('https://user:pass@example.org/avatar.jpg'), false);
  assert.equal(staffAvatarUrl('data:image/png;base64,abc'), false);
  assert.deepEqual(validateStaffProfile({ ...staffProfileForm(profile), avatarUrl: '/api/profile/images/legacy.png' }, '/api/profile/images/legacy.png'), {});
});

test('server response updates cached presentation fields without changing the role or login identity', () => {
  const user = { id: 'account-id', email: 'login@example.com', role: 'accountant', roleName: 'Kế toán', name: 'Old', avatar: 'https://example.com/old.png' };
  const account = { id: user.id, email: user.email, role: 5, profile: { ...profile, fullName: 'Tên mới', nickname: 'Mới', displayName: 'Mới', avatarUrl: null } };
  const updated = mergeStaffAccount(user, account);
  assert.equal(updated.name, 'Mới');
  assert.equal(updated.avatar, undefined);
  assert.equal(updated.email, user.email);
  assert.equal(updated.role, user.role);
  assert.equal(updated.profile.address, profile.address);
  assert.equal(updated.account, account);
  assert.throws(() => mergeStaffAccount(user, { ...account, id: 'different-id' }));
});

test('all four protected Dashboard roles share one self-service page and correct API contracts', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.equal([...app.matchAll(/path="profile" element=\{<StaffProfilePage \/>\}/g)].length, 4);
  const service = readFileSync('src/services/staff-profile.service.ts', 'utf8');
  assert.match(service, /get<Account>\('\/profile\/me'/);
  assert.match(service, /put<Account>\('\/profile\/staff', profile/);
  const auth = readFileSync('src/services/auth.service.ts', 'utf8');
  assert.match(auth, /session\.generation !== expectedGeneration/);
  assert.match(auth, /session\.accountId !== account\.id/);
  const sync = auth.split('syncStaffAccount(account:')[1].split('getAccessToken:')[0];
  assert.doesNotMatch(sync, /setItem\(STORAGE_KEYS\.(ACCESS_TOKEN|REFRESH_TOKEN|EXPIRES_AT)/);
});
