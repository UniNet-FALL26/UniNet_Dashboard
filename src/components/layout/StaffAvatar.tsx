import { safeManagementImage } from '../../utils/management';

export function StaffAvatar({ name, url, className = 'size-9' }: { name: string; url?: string | null; className?: string }) {
  const source = safeManagementImage(url);
  return <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-50 font-semibold text-blue-700 border border-blue-100 ${className}`}>
    {name.trim().slice(0, 1).toUpperCase() || 'U'}
    {source && <img key={source} src={source} alt="" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" onError={e => { e.currentTarget.hidden = true; }} />}
  </span>;
}
