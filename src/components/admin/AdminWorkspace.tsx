import { useEffect, useState, type MouseEvent } from 'react';
import { Calculator, ClipboardList, Layers, LayoutDashboard, Package, PackageCheck, Store, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { useOrders } from '../../hooks/useOrders';
import { formatDateTimeVi } from '../../utils/format';
import { AdminCatalog } from './AdminCatalog';
import { AdminDashboard } from './AdminDashboard';
import { AdminProcurement } from './AdminProcurement';

const menu = {
  overview: { href: '/admin', label: 'Tổng quan', icon: LayoutDashboard },
  orders: { href: '/admin/orders', label: 'Đơn hàng', icon: ClipboardList },
  procurement: { href: '/admin/procurement', label: 'Gom hàng', icon: PackageCheck },
  trash: { href: '/admin/trash', label: 'Thùng rác', icon: Trash2 },
  products: { href: '/admin/products', label: 'Sản phẩm', icon: Package },
  categories: { href: '/admin/categories', label: 'Danh mục', icon: Layers },
  pricing: { href: '/admin/pricing', label: 'Cấu hình giá', icon: Calculator },
} as const;

type AdminSection = keyof typeof menu;

function sectionFromPath(pathname: string): AdminSection {
  const segment = pathname.split('/')[2];
  if (segment === 'catalog') return 'products';
  if (segment === 'orders' || segment === 'trash' || segment === 'procurement' || segment === 'products' || segment === 'categories' || segment === 'pricing') return segment;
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
  const { orders, trash, error, loading, reload, updateOrder, moveOrder } = useOrders(admin);
  const [moving, setMoving] = useState(false);
  const section = sectionFromPath(pathname);
  const catalogTab = section === 'products' || section === 'categories' || section === 'pricing' ? section : null;
  const selectedOrder = section === 'orders' ? orders.find((order) => order.order_id === orderFromPath(pathname)) : undefined;
  const [visitedCatalog, setVisitedCatalog] = useState(Boolean(catalogTab));

  useEffect(() => {
    if (catalogTab) setVisitedCatalog(true);
  }, [catalogTab]);

  function go(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
  }

  async function changeTrash(orderId: string, action: 'trash' | 'restore') {
    if (moving) return;
    if (action === 'trash') {
      if (!window.confirm(`Chuyển đơn ${orderId} vào thùng rác?`)) return;
      if (!window.confirm('Xác nhận lần cuối. Bạn có 30 ngày để khôi phục đơn trước khi đơn bị xóa vĩnh viễn.')) return;
    }
    setMoving(true);
    try {
      if (await moveOrder(orderId, action) && action === 'trash') navigate(menu.orders.href);
    } finally {
      setMoving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f1ea] text-[#412e24] lg:grid lg:grid-cols-[208px_minmax(0,1fr)]">
      <aside className="border-b border-[#e5d7c9] bg-[#3b281e] p-4 text-[#fff7ed] lg:min-h-screen lg:border-b-0 lg:p-5">
        <a href="/admin" onClick={(event) => go(event, '/admin')} className="block text-xl font-extrabold">
          emlee <span className="font-editorial italic text-[#f6be9b]">order</span>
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
          {section === 'procurement' ? (
            <AdminProcurement admin={admin} orders={orders} unavailable={loading || Boolean(error)} />
          ) : section === 'trash' ? (
            <section className="m-4 rounded-xl border border-[#e5d7c9] bg-white p-4">
              <h1 className="text-xl font-bold">Thùng rác đơn hàng</h1>
              <p className="mt-1 text-sm">Đơn có thể khôi phục trong 30 ngày.</p>
              {!loading && !trash.length && <p className="mt-4 text-sm">Thùng rác đang trống.</p>}
              <ul className="mt-4 divide-y divide-[#e5d7c9]">
                {trash.map(({ order, expiresAt }) => (
                  <li key={order.order_id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-semibold">{order.order_id} · {order.customer_name}</p>
                      <p>Hạn khôi phục {formatDateTimeVi(expiresAt)}</p>
                    </div>
                    <button type="button" disabled={moving} className="rounded border px-3 py-2 disabled:opacity-50"
                      onClick={() => void changeTrash(order.order_id, 'restore')}>Khôi phục</button>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <>
              {selectedOrder && (
                <div className="px-4 pt-3 text-right">
                  <button type="button" disabled={moving} className="rounded border border-red-200 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50"
                    onClick={() => void changeTrash(selectedOrder.order_id, 'trash')}>Chuyển vào thùng rác</button>
                </div>
              )}
              <AdminDashboard orders={orders} activeTab={section === 'overview' ? 'overview' : 'orders'}
                selectedOrderId={section === 'orders' ? orderFromPath(pathname) : null}
                onShowOrders={() => navigate(menu.orders.href)}
                onOpenOrder={(orderId) => navigate(`${menu.orders.href}/${encodeURIComponent(orderId)}`)}
                onUpdateOrder={updateOrder} />
            </>
          )}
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
