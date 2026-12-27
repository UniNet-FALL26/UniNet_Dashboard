import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Edit3, Loader2, Mail, Save, ShieldCheck, UserRound, X } from 'lucide-react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { staffProfileService } from '../services/staff-profile.service';
import { dashboardSession } from '../services/dashboard-session';
import { getApiErrorMessage } from '../services/api';
import { staffAvatarUrl, staffProfileForm, staffProfileLimits, staffProfilePayload, validateStaffProfile, type StaffProfileForm, type StaffProfileErrors } from '../utils/staff-profile';
import { StaffAvatar } from '../components/layout/StaffAvatar';
import type { Account } from '../types/auth';

const fields: { key: keyof StaffProfileForm; label: string; type?: string; wide?: boolean; required?: boolean; placeholder?: string }[] = [
  { key: 'fullName', label: 'Họ và tên', required: true, placeholder: 'Nhập họ và tên' },
  { key: 'nickname', label: 'Biệt danh', placeholder: 'Tên hiển thị trên hệ thống' },
  { key: 'contactEmail', label: 'Email liên hệ', type: 'email', placeholder: 'name@example.com' },
  { key: 'phone', label: 'Số điện thoại', type: 'tel', placeholder: 'Nhập số điện thoại' },
  { key: 'address', label: 'Địa chỉ', wide: true, placeholder: 'Nhập địa chỉ liên hệ' },
  { key: 'bio', label: 'Giới thiệu bản thân', wide: true, placeholder: 'Giới thiệu ngắn về bản thân' },
];

function errorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (status === 403) return 'Bạn không có quyền cập nhật hồ sơ này hoặc tài khoản không còn hoạt động.';
    if (status === 404) return 'Không tìm thấy hồ sơ. Vui lòng liên hệ quản trị viên nếu lỗi vẫn tiếp diễn.';
  }
  return getApiErrorMessage(error, fallback);
}

export function StaffProfilePage() {
  const { currentUser } = useAuth();
  return currentUser ? <StaffProfileEditor key={`${currentUser.id}:${currentUser.role}`} accountId={currentUser.id} roleName={currentUser.roleName} /> : null;
}

function StaffProfileEditor({ accountId, roleName }: { accountId: string; roleName: string }) {
  const { syncStaffAccount } = useAuth();
  const [account, setAccount] = useState<Account | null>(null);
  const [form, setForm] = useState<StaffProfileForm>(() => staffProfileForm());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<StaffProfileErrors>({});
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const saveRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const session = dashboardSession();
    const load = async () => {
      try {
        if (!session || session.accountId !== accountId) throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
        const next = await staffProfileService.getMe(controller.signal);
        if (controller.signal.aborted) return;
        if (!syncStaffAccount(next, session.generation)) throw new Error('Không thể xác thực hồ sơ tài khoản hiện tại.');
        setAccount(next);
        setForm(staffProfileForm(next.profile));
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(errorMessage(error, 'Không thể tải hồ sơ cá nhân. Vui lòng thử lại.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => { controller.abort(); saveRequest.current?.abort(); };
  }, [accountId, reload, syncStaffAccount]);

  const change = (key: keyof StaffProfileForm, value: string) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setErrors(prev => ({ ...prev, [key]: undefined }));
    setSaveError('');
    setNotice('');
  };

  const cancel = () => {
    setForm(staffProfileForm(account?.profile));
    setErrors({}); setSaveError(''); setNotice(''); setEditing(false);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!account || !editing || saveRequest.current) return;
    setNotice(''); setSaveError('');
    const issues = validateStaffProfile(form, account.profile.avatarUrl ?? '');
    setErrors(issues);
    if (Object.keys(issues).length) return;
    const session = dashboardSession();
    if (!session || session.accountId !== accountId) { setSaveError('Phiên đăng nhập đã thay đổi. Vui lòng đăng nhập lại.'); return; }
    const controller = new AbortController();
    saveRequest.current = controller;
    setSaving(true);
    try {
      const updated = await staffProfileService.update(staffProfilePayload(form), controller.signal);
      if (controller.signal.aborted) return;
      if (!syncStaffAccount(updated, session.generation)) throw new Error('Không thể xác thực hồ sơ sau khi cập nhật. Vui lòng tải lại.');
      setAccount(updated);
      setForm(staffProfileForm(updated.profile));
      setEditing(false);
      setNotice('Cập nhật hồ sơ cá nhân thành công.');
    } catch (error) {
      if (!controller.signal.aborted) setSaveError(errorMessage(error, 'Không thể cập nhật hồ sơ. Vui lòng thử lại.'));
    } finally {
      if (saveRequest.current === controller) saveRequest.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  };

  const changed = JSON.stringify(staffProfilePayload(form)) !== JSON.stringify(staffProfilePayload(staffProfileForm(account?.profile)));
  const avatarPreview = staffAvatarUrl(form.avatarUrl.trim()) || form.avatarUrl === account?.profile?.avatarUrl ? form.avatarUrl : undefined;
  const inputStyle = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500';

  return <div className="mx-auto max-w-5xl space-y-5">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Hồ sơ cá nhân</h1>
      <p className="mt-1 text-sm text-slate-500">Xem và cập nhật thông tin cá nhân của bạn.</p>
    </div>
    {loading ? <div className="rounded-2xl border border-slate-200 bg-white py-16 flex flex-col items-center gap-3 text-sm text-slate-500"><Loader2 className="size-7 animate-spin text-blue-600" /> Đang tải hồ sơ...</div> : loadError || !account ? <div role="alert" className="rounded-2xl border border-red-200 bg-white p-6 text-sm text-red-700 space-y-3"><p>{loadError || 'Không tìm thấy hồ sơ.'}</p><button type="button" className="rounded-lg border border-slate-200 px-4 py-2 text-slate-700 font-semibold" onClick={() => { setLoading(true); setLoadError(''); setReload(k => k + 1); }}>Thử lại</button></div> : <form onSubmit={save} noValidate className="space-y-5">
      {notice && <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={18} />{notice}</div>}
      {saveError && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={18} className="shrink-0 mt-0.5" />{saveError}</div>}
      <div className="grid lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] gap-5 items-start">
        <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-5">
          <div className="flex flex-col items-center text-center gap-2">
            <StaffAvatar name={form.nickname || form.fullName || account.email} url={avatarPreview} className="size-24 text-3xl" />
            <h2 className="text-lg font-bold text-slate-900 break-all">{account.profile.fullName || account.email}</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100 px-3 py-1 text-xs font-medium"><ShieldCheck size={14} />{roleName}</span>
          </div>
          <div className="border-t border-slate-100 pt-4 space-y-1">
            <p className="flex gap-2 items-center text-xs text-slate-500"><Mail size={15} />Email đăng nhập</p>
            <p className="text-sm font-medium text-slate-800 break-all">{account.email}</p>
            <p className="text-xs text-slate-400">Email đăng nhập và vai trò không thể chỉnh sửa tại đây.</p>
          </div>
          {editing && <div className="border-t border-slate-100 pt-4 space-y-2">
            <label htmlFor="staff-avatarUrl" className="block text-sm font-semibold text-slate-700">Đường dẫn ảnh đại diện</label>
            <input id="staff-avatarUrl" type="text" inputMode="url" value={form.avatarUrl} onChange={e => change('avatarUrl', e.target.value)} disabled={saving} aria-invalid={!!errors.avatarUrl} aria-describedby={errors.avatarUrl ? 'staff-avatarUrl-error' : undefined} placeholder="https://..." className={inputStyle} />
            {errors.avatarUrl && <p id="staff-avatarUrl-error" className="text-xs text-red-600">{errors.avatarUrl}</p>}
            <p className="text-xs text-slate-500">Nhập URL ảnh HTTP/HTTPS hợp lệ. Để trống nếu không sử dụng ảnh đại diện.</p>
            {form.avatarUrl && <button type="button" disabled={saving} className="text-xs font-semibold text-red-600 hover:text-red-800" onClick={() => change('avatarUrl', '')}>Xóa ảnh đại diện</button>}
          </div>}
        </section>
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><UserRound size={20} /></span><h2 className="font-semibold text-slate-900">Thông tin cá nhân</h2></div>
            {!editing && <button type="button" onClick={() => { setEditing(true); setNotice(''); }} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"><Edit3 size={16} />Chỉnh sửa hồ sơ</button>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-5">
            {fields.map(field => <div key={field.key} className={`min-w-0 space-y-1.5 ${field.wide ? 'sm:col-span-2' : ''}`}>
              <label htmlFor={`staff-${field.key}`} className="block text-sm font-semibold text-slate-700">{field.label}{editing && field.required && <span className="text-red-500"> *</span>}</label>
              {editing ? field.key === 'bio' || field.key === 'address' ? <textarea id={`staff-${field.key}`} value={form[field.key]} onChange={e => change(field.key, e.target.value)} disabled={saving} rows={field.key === 'bio' ? 4 : 2} maxLength={staffProfileLimits[field.key]} placeholder={field.placeholder} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? `staff-${field.key}-error` : undefined} className={inputStyle + ' resize-y'} /> : <input id={`staff-${field.key}`} type={field.type || 'text'} value={form[field.key]} onChange={e => change(field.key, e.target.value)} disabled={saving} required={field.required} maxLength={staffProfileLimits[field.key]} placeholder={field.placeholder} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? `staff-${field.key}-error` : undefined} className={inputStyle} /> : <p id={`staff-${field.key}`} className="min-h-6 text-sm text-slate-700 whitespace-pre-wrap break-words">{form[field.key] || 'Chưa cập nhật'}</p>}
              {editing && field.key === 'nickname' && <p className="text-xs text-slate-500">Để trống nếu muốn giữ nguyên biệt danh hiện tại.</p>}
              {errors[field.key] && <p id={`staff-${field.key}-error`} className="text-xs text-red-600">{errors[field.key]}</p>}
            </div>)}
          </div>
          {editing && <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
            {changed && <p className="mr-auto text-xs text-amber-700 self-center">Có thay đổi chưa lưu</p>}
            <button type="button" onClick={cancel} disabled={saving} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><X size={16} />Hủy</button>
            <button type="submit" disabled={saving || !changed} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</button>
          </div>}
        </section>
      </div>
    </form>}
  </div>;
}
