export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_ACCEPT = 'image/jpeg,image/png,image/webp';
export type ImageUploadResult = { imageUrl: string; publicId: string; format: 'png' | 'jpg' | 'webp' };
export type AvatarCrop = { x: number; y: number; zoom: number };
export const defaultAvatarCrop: AvatarCrop = { x: 0, y: 0, zoom: 1 };

export function validateAvatarFile(file: { size: number; type: string; name?: string }): string | null {
  if (file.size <= 0 || file.size > AVATAR_MAX_BYTES) return 'Vui lòng chọn ảnh có dung lượng tối đa 5 MB và không rỗng.';
  if (file.type ? !AVATAR_ACCEPT.split(',').includes(file.type) : !/\.(jpe?g|png|webp)$/i.test(file.name ?? '')) return 'Vui lòng chọn ảnh JPG, PNG hoặc WebP.';
  return null;
}

export function validAvatarUpload(result: unknown): result is ImageUploadResult {
  if (!result || typeof result !== 'object') return false;
  const value = result as Partial<ImageUploadResult>;
  return typeof value.imageUrl === 'string' && /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(value.imageUrl)
    && typeof value.publicId === 'string' && !!value.publicId
    && ['png', 'jpg', 'webp'].includes(value.format ?? '')
    && value.imageUrl.endsWith(`/${value.publicId}.${value.format}`);
}

export const clampCrop = (value: number) => Math.max(-1, Math.min(1, value));

export function avatarCropRect(width: number, height: number, crop: AvatarCrop) {
  const size = Math.min(width, height) / Math.max(1, Math.min(3, crop.zoom));
  return { size, x: (width - size) * (clampCrop(crop.x) + 1) / 2, y: (height - size) * (clampCrop(crop.y) + 1) / 2 };
}

// Render the actual square crop before upload. Keep the returned Cloudinary URL
// unchanged, since the backend checks ownership using the exact URL string.
export async function cropAvatarFile(image: HTMLImageElement, file: File, crop: AvatarCrop): Promise<File> {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height) throw new Error('Không đọc được ảnh. Vui lòng chọn một ảnh khác.');
  const rect = avatarCropRect(width, height, crop);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.max(1, Math.min(768, Math.round(rect.size)));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  context.drawImage(image, rect.x, rect.y, rect.size, rect.size, 0, 0, canvas.width, canvas.height);
  const type = file.type === 'image/jpeg' || file.type === 'image/webp' ? file.type : 'image/png';
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Không thể tạo ảnh đại diện.')), type, 0.9));
  const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png';
  const output = new File([blob], `avatar.${ext}`, { type: blob.type });
  const issue = validateAvatarFile(output);
  if (issue) throw new Error(issue);
  return output;
}
