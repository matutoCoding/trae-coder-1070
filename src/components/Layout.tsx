import { NavLink } from 'react-router-dom';
import { LayoutDashboard, DoorOpen, CalendarDays, ClipboardList, FileCheck, Stethoscope, Archive, LogOut, Sparkles } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: '仪表盘' },
  { to: '/rooms', icon: DoorOpen, label: '操作室管理' },
  { to: '/schedule', icon: CalendarDays, label: '排程看板' },
  { to: '/appointments', icon: ClipboardList, label: '预约列表' },
  { to: '/approvals', icon: FileCheck, label: '会签审批' },
  { to: '/execution', icon: Stethoscope, label: '项目执行' },
  { to: '/archive', icon: Archive, label: '执行归档' },
];

const roleLabels: Record<string, string> = {
  admin: '管理员',
  consultant: '咨询师',
  doctor: '医生',
  dean: '院长',
  receptionist: '前台',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-screen">
      <aside className="w-64 bg-primary-800 text-white flex flex-col shrink-0">
        <div className="px-6 py-5 border-b border-primary-700">
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-accent-400" />
            <h1 className="font-serif text-lg font-semibold tracking-wide">医美预约管理系统</h1>
          </div>
        </div>

        <nav className="flex-1 py-4 space-y-1">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-6 py-2.5 text-sm transition-colors ${
                  isActive
                    ? 'bg-primary-700 border-l-4 border-accent-500 text-white'
                    : 'border-l-4 border-transparent text-primary-200 hover:bg-primary-700 hover:text-white'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="px-6 py-4 border-t border-primary-700">
          <div className="mb-2">
            <p className="text-sm font-medium text-white">{user?.name ?? '未登录'}</p>
            <p className="text-xs text-primary-300">{user ? roleLabels[user.role] ?? user.role : ''}</p>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-2 text-sm text-primary-300 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>退出登录</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 overflow-auto">
        {children}
      </main>
    </div>
  );
}
