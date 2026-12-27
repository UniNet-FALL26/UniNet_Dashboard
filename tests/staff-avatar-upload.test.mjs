import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AVATAR_MAX_BYTES, avatarCropRect, defaultAvatarCrop, validAvatarUpload, validateAvatarFile } from '../src/utils/staff-avatar-upload.ts';

test('avatar accepts same image formats and maximum size as UniNet_FE', () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp']) assert.equal(validateAvatarFile({ size: AVATAR_MAX_BYTES, type }), null);
  assert.ok(validateAvatarFile({ size: 0, type: 'image/png' }));
  assert.ok(validateAvatarFile({ size: AVATAR_MAX_BYTES + 1, type: 'image/png' }));
  assert.ok(validateAvatarFile({ size: 1, type: 'image/gif' }));
  assert.ok(validateAvatarFile({ size: 1, type: 'application/pdf' }));
  assert.equal(validateAvatarFile({ size: 1, type: '', name: 'photo.jpeg' }), null);
});

test('square crop centers, zooms and stays inside the original image', () => {
  assert.deepEqual(avatarCropRect(1000, 500, defaultAvatarCrop), { size: 500, x: 250, y: 0 });
  assert.deepEqual(avatarCropRect(500, 1000, { zoom: 1, x: 0, y: 1 }), { size: 500, x: 0, y: 500 });
  assert.deepEqual(avatarCropRect(600, 600, { zoom: 3, x: -2, y: 2 }), { size: 200, x: 0, y: 400 });
});

test('only valid exact Cloudinary upload responses are used as avatar URLs', () => {
  const publicId = 'uninet/images/account/file';
  const result = { imageUrl: `https://res.cloudinary.com/demo/image/upload/v1/${publicId}.png`, publicId, format: 'png' };
  assert.equal(validAvatarUpload(result), true);
  assert.equal(validAvatarUpload({ ...result, imageUrl: result.imageUrl + '#uninet-crop=0,0,2' }), false);
  assert.equal(validAvatarUpload({ ...result, imageUrl: result.imageUrl.replace('res.cloudinary.com', 'example.com') }), false);
  assert.equal(validAvatarUpload({ ...result, format: 'pdf' }), false);
  assert.equal(validAvatarUpload(null), false);
});

test('profile uses the file picker and multipart images endpoint and blocks save while cropping', () => {
  const page = readFileSync('src/pages/StaffProfilePage.tsx', 'utf8');
  const editor = readFileSync('src/components/profile/StaffAvatarEditor.tsx', 'utf8');
  const service = readFileSync('src/services/staff-profile.service.ts', 'utf8');
  assert.match(editor, /type="file" accept=\{AVATAR_ACCEPT\}/);
  assert.match(editor, /cropAvatarFile\(image\.current, draft\.file, crop\)/);
  assert.match(service, /body\.append\('file', file, file\.name\)/);
  assert.match(service, /post<unknown>\('\/images', body/);
  assert.match(page, /disabled=\{saving \|\| avatarPending \|\| !changed\}/);
  assert.doesNotMatch(page, /inputMode="url"|Đường dẫn ảnh đại diện/);
});
