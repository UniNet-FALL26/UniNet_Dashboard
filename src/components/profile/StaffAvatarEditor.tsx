import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, PointerEvent } from 'react';
import { Check, ImagePlus, Loader2, RotateCcw, Trash2, X } from 'lucide-react';
import { staffProfileService } from '../../services/staff-profile.service';
import { dashboardSession } from '../../services/dashboard-session';
import { getApiErrorMessage } from '../../services/api';
import { AVATAR_ACCEPT, avatarCropRect, clampCrop, cropAvatarFile, defaultAvatarCrop, validateAvatarFile, type AvatarCrop } from '../../utils/staff-avatar-upload';

type Props = { value: string; accountId: string; disabled: boolean; onChange: (url: string) => void; onPendingChange: (pending: boolean) => void };

export function StaffAvatarEditor({ value, accountId, disabled, onChange, onPendingChange }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const request = useRef<AbortController | null>(null);
  const drag = useRef<{ x: number; y: number; crop: AvatarCrop } | null>(null);
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [crop, setCrop] = useState(defaultAvatarCrop);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const draftUrl = draft?.url;

  useEffect(() => () => { if (draftUrl) URL.revokeObjectURL(draftUrl); }, [draftUrl]);
  useEffect(() => () => request.current?.abort(), []);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || disabled || request.current) return;
    setError(''); setNotice('');
    const issue = validateAvatarFile(file);
    if (issue) { setError(issue); return; }
    setDraft({ file, url: URL.createObjectURL(file) });
    setDimensions(null); setCrop(defaultAvatarCrop); drag.current = null;
    onPendingChange(true);
  }

  function resetDraft() {
    setDraft(null); setDimensions(null); setCrop(defaultAvatarCrop); setError(''); drag.current = null;
    onPendingChange(false);
  }

  async function confirm() {
    if (!draft || !image.current || !dimensions || request.current || disabled) return;
    const session = dashboardSession();
    if (!session || session.accountId !== accountId) { setError('Phiên đăng nhập đã thay đổi. Vui lòng đăng nhập lại.'); return; }
    const controller = new AbortController();
    request.current = controller;
    setUploading(true); setError('');
    try {
      const file = await cropAvatarFile(image.current, draft.file, crop);
      if (controller.signal.aborted) return;
      if (dashboardSession()?.generation !== session.generation) throw new Error('Phiên đăng nhập đã thay đổi.');
      const url = await staffProfileService.uploadAvatar(file, controller.signal);
      if (controller.signal.aborted) return;
      if (dashboardSession()?.generation !== session.generation) throw new Error('Phiên đăng nhập đã thay đổi.');
      onChange(url);
      resetDraft();
      setNotice('Ảnh đã tải lên. Bấm Lưu thay đổi để cập nhật hồ sơ.');
    } catch (cause) {
      if (!controller.signal.aborted) setError(getApiErrorMessage(cause, 'Không thể tải ảnh lên. Vui lòng thử lại.'));
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setUploading(false);
    }
  }

  const rect = dimensions ? avatarCropRect(dimensions.width, dimensions.height, crop) : null;
  const blocked = disabled || uploading;

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || !rect || !dimensions || blocked) return;
    const frame = event.currentTarget.getBoundingClientRect().width;
    if (!frame) return;
    const start = drag.current;
    setCrop(prev => ({ ...prev,
      x: dimensions.width > rect.size ? clampCrop(start.crop.x - 2 * (event.clientX - start.x) * rect.size / (frame * (dimensions.width - rect.size))) : 0,
      y: dimensions.height > rect.size ? clampCrop(start.crop.y - 2 * (event.clientY - start.y) * rect.size / (frame * (dimensions.height - rect.size))) : 0,
    }));
  }

  const smallButton = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
  return <div className="border-t border-slate-100 pt-4 space-y-3">
    <p className="text-sm font-semibold text-slate-700">Ảnh đại diện</p>
    <input ref={picker} type="file" accept={AVATAR_ACCEPT} onChange={choose} disabled={blocked} className="sr-only" tabIndex={-1} aria-label="Chọn ảnh đại diện từ máy" />
    <button type="button" onClick={() => picker.current?.click()} disabled={blocked} className={`${smallButton} w-full text-blue-700 border-blue-200`}><ImagePlus size={16} />{draft || value ? 'Chọn ảnh khác' : 'Tải ảnh lên'}</button>
    <p className="text-xs text-slate-500">JPG, PNG hoặc WebP · Tối đa 5 MB</p>
    {draft && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
      <p className="text-xs font-semibold text-slate-800">Căn khung ảnh đại diện</p>
      <div className="relative mx-auto aspect-square max-w-[240px] overflow-hidden rounded-lg bg-slate-200 touch-none select-none cursor-grab active:cursor-grabbing"
        onPointerDown={event => { if (!blocked && dimensions) { event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY, crop }; } }}
        onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
        <img key={draft.url} ref={image} src={draft.url} draggable={false} alt="Xem trước vùng ảnh được chọn" onLoad={e => setDimensions({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })} onError={() => { setDimensions(null); setError('Không đọc được ảnh. Vui lòng chọn ảnh khác.'); }} className="absolute max-w-none pointer-events-none" style={rect && dimensions ? { width: `${dimensions.width / rect.size * 100}%`, height: `${dimensions.height / rect.size * 100}%`, left: `${-rect.x / rect.size * 100}%`, top: `${-rect.y / rect.size * 100}%` } : { width: '100%', height: '100%', objectFit: 'contain' }} />
        <div className="absolute inset-0 pointer-events-none rounded-full ring-[80px] ring-black/25 border border-white/80" />
      </div>
      <p className="text-xs text-slate-500">Kéo ảnh để điều chỉnh vị trí trong khung.</p>
      <div className="space-y-1"><label htmlFor="avatar-zoom" className="flex justify-between text-xs text-slate-600">Phóng to <span>{Math.round(crop.zoom * 100)}%</span></label><input id="avatar-zoom" type="range" min={1} max={3} step={0.05} value={crop.zoom} disabled={blocked} onChange={e => setCrop(prev => ({ ...prev, zoom: Number(e.target.value) }))} className="w-full accent-blue-600" /></div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-600">Vị trí ngang<input type="range" aria-label="Vị trí ngang" min={-1} max={1} step={0.05} value={crop.x} disabled={blocked || !rect || dimensions?.width === rect.size} onChange={e => setCrop(prev => ({ ...prev, x: Number(e.target.value) }))} className="w-full accent-blue-600" /></label>
        <label className="text-xs text-slate-600">Vị trí dọc<input type="range" aria-label="Vị trí dọc" min={-1} max={1} step={0.05} value={crop.y} disabled={blocked || !rect || dimensions?.height === rect.size} onChange={e => setCrop(prev => ({ ...prev, y: Number(e.target.value) }))} className="w-full accent-blue-600" /></label>
      </div>
      <button type="button" disabled={blocked} onClick={() => setCrop(defaultAvatarCrop)} className="inline-flex gap-1 items-center text-xs font-medium text-blue-700"><RotateCcw size={13} /> Khôi phục khung ảnh</button>
      <div className="flex gap-2 flex-wrap">
        <button type="button" disabled={uploading} onClick={resetDraft} className={smallButton}><X size={14} /> Hủy ảnh</button>
        <button type="button" disabled={blocked || !dimensions} onClick={() => void confirm()} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{uploading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{uploading ? 'Đang tải ảnh...' : 'Dùng ảnh này'}</button>
      </div>
    </div>}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    {notice && <p role="status" className="text-xs text-emerald-700">{notice}</p>}
    {value && !draft && <button type="button" disabled={blocked} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-800" onClick={() => { setNotice(''); setError(''); onChange(''); }}><Trash2 size={14} />Xóa ảnh đại diện</button>}
  </div>;
}
