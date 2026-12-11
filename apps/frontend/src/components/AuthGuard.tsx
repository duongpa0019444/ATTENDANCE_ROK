'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Menu, X, Sun, Moon, Settings, User, ChevronDown, KeyRound, LogOut } from 'lucide-react';
import SystemSettingsModal from '@/components/SystemSettingsModal';
import ChangePasswordModal from '@/components/ChangePasswordModal';
import { apiFetch } from '@/lib/api';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [userRole, setUserRole] = useState<string>('');
  const [canEditShifts, setCanEditShifts] = useState<boolean>(false);
  const [canEditPayroll, setCanEditPayroll] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setIsAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as 'light' | 'dark' | null;
    if (savedTheme) {
      setTheme(savedTheme);
      if (savedTheme === 'light') {
        document.documentElement.classList.remove('dark');
      } else {
        document.documentElement.classList.add('dark');
      }
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('theme', nextTheme);
    if (nextTheme === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    const userJson = localStorage.getItem('user');

    if (pathname === '/login') {
      if (token && userJson) {
        try {
          const user = JSON.parse(userJson);
          if (user.role === 'ADMIN' || user.role === 'MANAGER') {
            router.push('/');
            return;
          } else if (user.role === 'STAFF') {
            router.push('/staff');
            return;
          }
        } catch (e) {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
        }
      }
      setLoading(false);
      return;
    }

    if (!token || !userJson) {
      router.push('/login');
      return;
    }

    try {
      const user = JSON.parse(userJson);
      if (user.role !== 'ADMIN' && user.role !== 'MANAGER' && user.role !== 'STAFF') {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        router.push('/login');
        return;
      }
      
      const applyAuthRouting = (resolvedUser: any) => {
        setUserRole(resolvedUser.role);
        const hasShiftsPerm = Boolean(resolvedUser.can_edit_shifts);
        const hasPayrollPerm = Boolean(resolvedUser.can_edit_payroll);
        setCanEditShifts(hasShiftsPerm);
        setCanEditPayroll(hasPayrollPerm);

        const isStaffRoute = pathname.startsWith('/staff');
        if (pathname.startsWith('/audit-logs')) {
          router.push('/');
          return false;
        }

        if (resolvedUser.role === 'STAFF') {
          if (pathname === '/staff/payroll' && hasPayrollPerm) {
            router.push('/payroll');
            return false;
          }
          const isAllowedForStaff =
            isStaffRoute ||
            pathname === '/guide' ||
            (pathname === '/shifts' && hasShiftsPerm) ||
            (pathname === '/payroll' && hasPayrollPerm);
          if (!isAllowedForStaff) {
            router.push('/staff');
            return false;
          }
        }

        if ((resolvedUser.role === 'ADMIN' || resolvedUser.role === 'MANAGER') && isStaffRoute) {
          router.push('/');
          return false;
        }
        return true;
      };

      if (!applyAuthRouting(user)) {
        return;
      }

      setIsAuthenticated(true);

      // Sync fresh permissions from /auth/me in background so grant/revoke takes effect immediately
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      apiFetch(`${API_URL}/auth/me`)
        .then(async (res) => {
          if (res.ok) {
            const fresh = await res.json();
            const merged = {
              ...user,
              role: fresh.role || user.role,
              receive_shift_alert: Boolean(fresh.receive_shift_alert),
              can_edit_shifts: Boolean(fresh.can_edit_shifts),
              can_edit_payroll: Boolean(fresh.can_edit_payroll),
            };
            localStorage.setItem('user', JSON.stringify(merged));
            applyAuthRouting(merged);
          }
        })
        .catch(() => {});
    } catch (e) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      router.push('/login');
    } finally {
      setLoading(false);
    }
  }, [pathname, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-cyan-400 font-mono">
        <div className="flex flex-col items-center gap-2">
          <div className="w-8 h-8 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="tracking-widest text-xs">CYBER_AUTH_CHECKING...</span>
        </div>
      </div>
    );
  }

  if (pathname === '/login') {
    return <>{children}</>;
  }

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/login');
  };

  const getUserInfo = () => {
    try {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      return {
        fullName: user.full_name || 'User',
        username: user.username || '',
        role: user.role || userRole || 'STAFF',
      };
    } catch {
      return { fullName: 'User', username: '', role: userRole || 'STAFF' };
    }
  };

  const userInfo = getUserInfo();

  const getMenuClass = (path: string) => {
    return pathname === path
      ? "text-sm font-semibold text-cyan-400 transition-colors border-b-2 border-cyan-400 pb-0.5"
      : "text-sm font-medium text-slate-300 hover:text-white transition-colors";
  };

  const getMobileMenuClass = (path: string) => {
    return pathname === path
      ? "text-sm font-semibold text-cyan-400 bg-slate-800/40 px-3 py-2.5 rounded-lg transition-all border-l-2 border-cyan-400 pl-2"
      : "text-sm font-medium text-slate-300 hover:text-cyan-400 hover:bg-slate-800/40 px-3 py-2.5 rounded-lg transition-all";
  };

  return isAuthenticated ? (
    <>
      <nav className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md px-4 sm:px-6 py-4 flex justify-between items-center sticky top-0 z-50">
        <div className="flex items-center gap-6">
          <a href={userRole === 'STAFF' ? "/staff" : "/"} className="text-cyan-400 font-bold tracking-wider hover:text-cyan-300 mr-2 sm:mr-4">
            ROK_SCHEDULE
          </a>
          <div className="hidden md:flex gap-6 items-center">
            {userRole === 'STAFF' ? (
              <>
                <a href="/staff" className={getMenuClass('/staff')}>
                  {canEditShifts ? 'Lịch của tôi' : 'Lịch làm việc'}
                </a>
                {canEditShifts && (
                  <a href="/shifts" className={getMenuClass('/shifts')}>Phân Ca</a>
                )}
                <a
                  href={canEditPayroll ? '/payroll' : '/staff/payroll'}
                  className={getMenuClass(canEditPayroll ? '/payroll' : '/staff/payroll')}
                >
                  Bảng lương
                </a>
                {/* Global Change Password Modal for all authenticated users */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </>
            ) : (
              <>
                <a href="/" className={getMenuClass('/')}>Dashboard</a>
                <a href="/users" className={getMenuClass('/users')}>Nhân Sự</a>
                <a href="/shifts" className={getMenuClass('/shifts')}>Phân Ca</a>
                <a href="/payroll" className={getMenuClass('/payroll')}>Bảng Lương</a>
                {/* <a href="/audit-logs" className={getMenuClass('/audit-logs')}>Nhật Ký</a> */}
                <a href="/guide" className={getMenuClass('/guide')}>Hướng Dẫn</a>
              </>
            )}
          </div>
        </div>

        {/* Desktop actions */}
        <div className="hidden md:flex items-center gap-4">
          {(userRole === 'ADMIN' || userRole === 'MANAGER') && (
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 text-slate-400 hover:text-white border border-slate-800 bg-slate-950/40 hover:bg-slate-800/50 rounded-lg transition-colors cursor-pointer"
              title="Cài đặt hệ thống (Chu kỳ tuần & Telegram)"
            >
              <Settings className="w-4 h-4 text-cyan-400" />
            </button>
          )}
          <button
            onClick={toggleTheme}
            className="p-1.5 text-slate-400 hover:text-white border border-slate-800 bg-slate-950/40 hover:bg-slate-800/50 rounded-lg transition-colors cursor-pointer"
            title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-cyan-400" />}
          </button>
          <div className="relative" ref={accountMenuRef}>
            <button
              type="button"
              onClick={() => setIsAccountMenuOpen((prev) => !prev)}
              className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 transition-colors cursor-pointer"
              aria-expanded={isAccountMenuOpen}
              aria-haspopup="menu"
            >
              <div className="relative w-7 h-7 rounded-full bg-cyan-500/10 dark:bg-slate-800 border border-cyan-500/30 flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-cyan-400" />
                <span className="w-2 h-2 rounded-full bg-emerald-500 border border-white dark:border-slate-900 absolute -bottom-0.5 -right-0.5" />
              </div>
              <span className="text-xs text-slate-200 font-medium max-w-[140px] truncate">
                {userInfo.fullName}
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${isAccountMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {isAccountMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl p-2 z-50"
              >
                <div className="flex items-center gap-3 px-2.5 py-2.5 rounded-lg bg-slate-800/40">
                  <div className="relative w-10 h-10 rounded-full bg-cyan-500/10 dark:bg-slate-800 border border-cyan-500/30 flex items-center justify-center shrink-0">
                    <User className="w-5 h-5 text-cyan-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 absolute bottom-0 right-0" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-100 truncate">{userInfo.fullName}</p>
                    <p className="text-xs text-slate-400 font-mono truncate">
                      {userInfo.username ? `@${userInfo.username} · ` : ''}{userInfo.role}
                    </p>
                  </div>
                </div>

                <div className="my-2 border-t border-slate-800" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsAccountMenuOpen(false);
                    setIsChangePasswordOpen(true);
                  }}
                  className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer text-left"
                >
                  <span className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4 text-cyan-400" />
                  </span>
                  <span className="font-medium">Đổi mật khẩu</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsAccountMenuOpen(false);
                    handleLogout();
                  }}
                  className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer text-left mt-0.5"
                >
                  <span className="w-8 h-8 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0">
                    <LogOut className="w-4 h-4 text-red-400" />
                  </span>
                  <span className="font-medium">Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile menu button */}
        <div className="flex md:hidden items-center gap-2">
          {(userRole === 'ADMIN' || userRole === 'MANAGER') && (
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 text-slate-400 hover:text-white border border-slate-800 bg-slate-950/40 hover:bg-slate-800/50 rounded-lg transition-colors cursor-pointer"
              title="Cài đặt hệ thống"
            >
              <Settings className="w-4 h-4 text-cyan-400" />
            </button>
          )}
          <button
            onClick={toggleTheme}
            className="p-1.5 text-slate-400 hover:text-white border border-slate-800 bg-slate-950/40 hover:bg-slate-800/50 rounded-lg transition-colors cursor-pointer"
            title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-cyan-400" />}
          </button>
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="text-slate-400 hover:text-white focus:outline-none p-1.5 rounded-lg border border-slate-800 bg-slate-950/40"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </nav>

      {/* Mobile menu backdrop */}
      <div 
        className={`fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-40 md:hidden transition-opacity duration-300 ${
          isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setIsMobileMenuOpen(false)}
      />

      {/* Mobile menu sidebar drawer (Slides in from left) */}
      <div 
        className={`fixed top-0 left-0 bottom-0 w-[70%] max-w-[300px] bg-slate-900/95 backdrop-blur-md border-r border-slate-800 p-6 z-50 md:hidden flex flex-col justify-between shadow-2xl transition-transform duration-300 ease-in-out ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-6">
          {/* Drawer Header */}
          <div className="flex justify-between items-center pb-4 border-b border-slate-800">
            <span className="text-cyan-400 font-bold tracking-wider">
              ROK_SCHEDULE
            </span>
            <button
              onClick={() => setIsMobileMenuOpen(false)}
              className="text-slate-400 hover:text-white p-1 rounded-lg border border-slate-800 bg-slate-950/40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <div className="flex flex-col gap-2">
            {userRole === 'STAFF' ? (
              <>
                <a 
                  href="/staff" 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={getMobileMenuClass('/staff')}
                >
                  {canEditShifts ? 'Lịch của tôi' : 'Lịch làm việc'}
                </a>
                {canEditShifts && (
                  <a 
                    href="/shifts" 
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={getMobileMenuClass('/shifts')}
                  >
                    Phân Ca
                  </a>
                )}
                <a 
                  href={canEditPayroll ? '/payroll' : '/staff/payroll'} 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={getMobileMenuClass(canEditPayroll ? '/payroll' : '/staff/payroll')}
                >
                  Bảng lương
                </a>
                {/* Global Change Password Modal for all authenticated users */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </>
            ) : (
              <>
                <a 
                  href="/" 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={getMobileMenuClass('/')}
                >
                  Dashboard
                </a>
                <a 
                  href="/users" 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={getMobileMenuClass('/users')}
                >
                  Nhân Sự
                </a>
                <a 
                  href="/shifts" 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={getMobileMenuClass('/shifts')}
                >
                  Phân Ca
                </a>
                <a 
                  href="/payroll" 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={getMobileMenuClass('/payroll')}
                >
                  Bảng Lương
                </a>
                <a 
                  href="/audit-logs"
                  style={{ display: 'none' }} 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={getMobileMenuClass('/audit-logs')}
                >
                  Nhật Ký
                </a>
                <a 
                  href="/guide" 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={getMobileMenuClass('/guide')}
                >
                  Hướng Dẫn
                </a>
                {/* Global Change Password Modal for all authenticated users */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </>
            )}
          </div>
        </div>

        {/* User Actions at the Bottom */}
        <div className="space-y-3 pt-4 border-t border-slate-800">
          <div className="flex items-center gap-3 px-2.5 py-2 rounded-lg bg-slate-800/50 border border-slate-700/50">
            <div className="relative w-9 h-9 rounded-full bg-cyan-500/10 dark:bg-slate-800 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-cyan-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 absolute bottom-0 right-0" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-200 truncate">{userInfo.fullName}</p>
              <p className="text-[11px] text-slate-400 font-mono truncate">
                {userInfo.username ? `@${userInfo.username} · ` : ''}{userInfo.role}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setIsMobileMenuOpen(false);
              setIsChangePasswordOpen(true);
            }}
            className="w-full flex items-center justify-center gap-2 text-xs text-cyan-400 hover:text-cyan-300 font-medium font-mono border border-cyan-500/20 bg-cyan-500/10 hover:bg-cyan-500/20 py-2.5 rounded transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            ĐỔI MẬT KHẨU
          </button>
          <button
            onClick={() => {
              setIsMobileMenuOpen(false);
              handleLogout();
            }}
            className="w-full flex items-center justify-center gap-2 text-xs text-red-400 hover:text-red-300 font-medium font-mono border border-red-500/20 bg-red-500/10 hover:bg-red-500/20 py-2.5 rounded transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            ĐĂNG XUẤT
          </button>
        </div>
      </div>

      {children}

      {/* Global System Settings Modal for Admin & Manager */}
      {(userRole === 'ADMIN' || userRole === 'MANAGER') && (
        <SystemSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          onWeekCycleUpdated={() => {
            // Trigger any custom event if needed
            window.dispatchEvent(new CustomEvent('week-cycle-updated'));
          }}
        />
      )}
      {/* Global Change Password Modal for all authenticated users */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </>
  ) : null;
}
