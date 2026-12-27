import React from 'react';
import { Menu, LogOut, ChevronRight } from 'lucide-react';
import { NotificationBell } from '../notifications/NotificationBell';
import { useAuth } from '../../context/AuthContext';
import { Link, useLocation } from 'react-router-dom';
import { isDetailDashboardPath } from '../../data/navigation';
import { StaffAvatar } from './StaffAvatar';

interface HeaderProps {
  onToggleSidebar: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onToggleSidebar }) => {
  const { currentUser, logout } = useAuth();
  const location = useLocation();

  if (!currentUser) return null;

  // Lấy đường dẫn phân cấp đơn giản cho Breadcrumb (ẩn trên các trang chi tiết)
  const pathParts = location.pathname.split('/').filter(Boolean);
  const isDetailPage = isDetailDashboardPath(location.pathname);

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between">
      {/* Phía trái: Nút mở Menu Mobile + Breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-2 -ml-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
          aria-label="Mở thanh điều hướng"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Breadcrumbs */}
        {!isDetailPage && (
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center overflow-hidden text-xs text-slate-500 font-medium">
            <span className="capitalize text-slate-400 font-semibold">{currentUser.role}</span>
            {pathParts.slice(1).map((part, index) => (
              <React.Fragment key={index}>
                <ChevronRight className="w-3.5 h-3.5 mx-1.5 text-slate-300" />
                <span className="truncate text-slate-700 font-semibold capitalize">
                  {part === 'profile' ? 'Hồ sơ cá nhân' : part.replace('-', ' ')}
                </span>
              </React.Fragment>
            ))}
          </nav>
        )}
      </div>

      {/* Phía phải: Thông báo + Thông tin cá nhân & Đăng xuất */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        {/* Nút thông báo */}
        <NotificationBell />

        {/* Huy hiệu vai trò & Tài khoản */}
        <div className="flex items-center gap-3 pl-2 sm:pl-3 border-l border-slate-200">
          <Link to={`/${currentUser.role}/profile`} title="Hồ sơ cá nhân" aria-label="Hồ sơ cá nhân" className="flex items-center gap-2 rounded-xl p-1 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors">
            <div className="hidden sm:block max-w-40 text-right">
              <div className="truncate text-xs font-bold text-slate-800 leading-tight">
                {currentUser.name}
              </div>
              <div className="truncate text-[10px] text-slate-400 font-medium">
                {currentUser.roleName}
              </div>
            </div>
            <StaffAvatar name={currentUser.name} url={currentUser.avatar} className="size-9 text-sm" />
          </Link>

          <button
            type="button"
            onClick={logout}
            title="Đăng xuất"
            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
