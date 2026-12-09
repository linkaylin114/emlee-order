import { useEffect, useState, type MouseEvent } from 'react';
import { Calculator, ClipboardList, Layers, LayoutDashboard, Package, Store } from 'lucide-react';
import type { User } from 'firebase/auth';
import { useOrders } from '../../hooks/useOrders';
import { AdminCatalog } from './AdminCatalog';
import { AdminDashboard } from './AdminDashboard';

const menu = {
  overview: { href: '/admin', label: 'Tổng quan', icon: LayoutDashboard },
  orders: { href: '/admin/orders', label: 'Đơn hàng', icon: ClipboardList },
  products: { href: '/admin/products', label: 'Sản phẩm', icon: Package },
  categories: { href: '/admin/categories', label: 'Danh mục', icon: Layers },
  pricing: { href: '/admin/pricing', label: 'Cấu hình giá', icon: Calculator },
} as const;

type AdminSection = keyof typeof menu;

function sectionFromPath(pathname: string): AdminSection {
  const segment = pathname.split('/')[2];
  if (segment === 'catalog') return 'products';
  if (segment === 'orders' || segment === 'products' || segment === 'categories' || segment === 'pricing') return segment;
  return 'overview';
}

function orderFromPath(pathname: string): string | null {
  const match = /^\/admin\/orders\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  try { return decodeURIComponent(match[1]); } catch { return null; }
}

interface AdminWorkspaceProps {
  admin: User;
  pathname: string;
  navigate: (path: string) => void;
}

export function AdminWorkspace({ admin, pathname, navigate }: AdminWorkspaceProps) {
  const { orders, error, loading, reload, updateOrder } = useOrders(admin);
  const section = sectionFromPath(pathname);
  const catalogTab = section === 'overview' || section === 'orders' ? null : section;
  const [visitedCatalog, setVisitedCatalog] = useState(Boolean(catalogTab));

  useEffect(() => {
    if (catalogTab) setVisitedCatalog(true);
  }, [catalogTab]);

  function go(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
  }

  return (
    <div className="min-h-screen bg-[#f7f1ea] text-[#412e24] lg:grid lg:grid-cols-[208px_minmax(0,1fr)]">
      <aside className="border-b border-[#e5d7c9] bg-[#3b281e] p-4 text-[#fff7ed] lg:min-h-screen lg:border-b-0 lg:p-5">
        <a href="/admin" onClick={(event) => go(event, '/admin')} className="block text-xl font-extrabold">
          emlee <span className="font-editorial italic text-[#f6be9b]">order.</span>
        </a>
        <nav aria-label="Menu quản trị" className="mt-4 flex flex-wrap gap-1.5 text-sm font-semibold lg:mt-9 lg:flex-col">
          {(Object.keys(menu) as AdminSection[]).map((key) => {
            const { href, label, icon: Icon } = menu[key];
            const active = section === key;
            return (
              <a key={key} href={href} onClick={(event) => go(event, href)} aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-2 rounded-lg px-3 py-2.5 ${active ? 'bg-[#f7dec9] text-[#432719]' : 'hover:bg-white/10'}`}>
                <Icon size={17} className="shrink-0" /> {label}
                {key === 'orders' && <span className={`rounded px-1.5 text-xs lg:ml-auto ${active ? 'bg-white/65' : 'bg-white/15'}`}>{orders.length}</span>}
              </a>
            );
          })}
          <a href="/" onClick={(event) => go(event, '/')} className="flex items-center gap-2 rounded-lg px-3 py-2.5 hover:bg-white/10">
            <Store size={17} className="shrink-0" /> Trang bán hàng
          </a>
        </nav>
      </aside>

      <main className="min-w-0">
        <div hidden={Boolean(catalogTab)}>
          <div className="px-4 pt-3 flex justify-between items-center gap-3 text-sm">
            {loading && <p role="status">Đang tải đơn hàng…</p>}
            {error && <p role="alert" className="text-red-800">{error}</p>}
            <button type="button" onClick={() => void reload()} className="ml-auto underline">Tải lại đơn hàng</button>
          </div>
          <AdminDashboard orders={orders} activeTab={section === 'overview' ? 'overview' : 'orders'}
            selectedOrderId={section === 'orders' ? orderFromPath(pathname) : null}
            onShowOrders={() => navigate(menu.orders.href)}
            onOpenOrder={(orderId) => navigate(`${menu.orders.href}/${encodeURIComponent(orderId)}`)}
            onUpdateOrder={updateOrder} />
        </div>
        {(catalogTab || visitedCatalog) && (
          <div hidden={!catalogTab}>
            <AdminCatalog admin={admin} tab={catalogTab ?? 'products'} onShowProducts={() => navigate(menu.products.href)} />
          </div>
        )}
      </main>
    </div>
  );
}
