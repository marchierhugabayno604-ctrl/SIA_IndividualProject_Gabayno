import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { useSession } from '@/features/auth/api';

interface NavItem {
  to: string;
  label: string;
  emoji: string;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/pizza',                   label: 'Dashboard',         emoji: '📊' },
  { to: '/pizza/daily-sales',       label: 'Daily Sales',       emoji: '💵' },
  { to: '/pizza/ingredients',       label: 'Ingredients',       emoji: '📦' },
  { to: '/pizza/stock-in',          label: 'Stock In',          emoji: '📥' },
  { to: '/pizza/stock-out',         label: 'Stock Out',         emoji: '📤' },
  { to: '/pizza/purchase-requests', label: 'Purchase Requests', emoji: '🛒' },
  { to: '/pizza/suppliers',         label: 'Suppliers',         emoji: '🏪', adminOnly: true },
  { to: '/pizza/reports',           label: 'Reports',           emoji: '📋', adminOnly: true },
  { to: '/admin/users',             label: 'Users',             emoji: '👥', adminOnly: true },
];

export function Sidebar() {
  const { data: user } = useSession();
  const isAdmin = user?.role === 'admin';

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white print:hidden">
      {/* Logo */}
      <div className="flex h-14 items-center gap-2 border-b border-slate-200 px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500 text-lg">
          🍕
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-900">Lot&apos;s Pizza</p>
          <p className="truncate text-xs text-slate-400">Inventory System</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-0.5 p-3">
        {NAV_ITEMS.filter((i) => !i.adminOnly || isAdmin).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/pizza'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-orange-50 text-orange-700'
                  : 'text-slate-600 hover:bg-slate-100',
              )
            }
          >
            <span className="text-base">{item.emoji}</span>
            {item.label}
          </NavLink>
        ))}
      </nav>

      {/* User info */}
      <div className="border-t border-slate-200 px-4 py-3">
        <p className="text-xs font-medium text-slate-700">{user?.name}</p>
        <p className="text-xs text-slate-400 capitalize">{user?.role}</p>
      </div>
    </aside>
  );
}
