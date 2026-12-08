import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  Package,
  RotateCcw,
  Search,
  Store,
  X,
} from 'lucide-react';
import type { OrderRecord, OrderStatus, PaymentStatus } from '../../types/order';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_LIST,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_LIST,
} from '../../types/order';
import type { OrderUpdatePatch } from '../../hooks/useOrders';
import { formatShortDateVi, formatVnd, normalizeVietnamese } from '../../utils/format';
import { OrderStatusLabel, PaymentStatusLabel } from './OrderStatusBadge';
import { AdminOrderDetail } from './AdminOrderDetail';
import { AdminCatalogManager } from './AdminCatalogManager';

export type AdminTab = 'overview' | 'catalog' | 'orders';
type TimeFilter = 'all' | 'today' | '7d' | '30d';

interface AdminDashboardProps {
  orders: OrderRecord[];
  initialTab?: AdminTab;
  initialSelectedOrderId?: string | null;
  onUpdateOrder: (orderId: string, patch: OrderUpdatePatch) => void;
  onResetDemoOrders: () => void;
  onBackToStorefront: () => void;
}

function isSameLocalDay(iso: string, now: Date): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function AdminDashboard({
  orders,
  initialTab = 'overview',
  initialSelectedOrderId = null,
  onUpdateOrder,
  onResetDemoOrders,
  onBackToStorefront,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>(
    initialSelectedOrderId ? 'orders' : initialTab
  );
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
    initialSelectedOrderId
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [adminToast, setAdminToast] = useState<string | null>(null);

  // Filters on Orders List
  const [searchQuery, setSearchQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');

  useEffect(() => {
    if (initialSelectedOrderId) {
      setSelectedOrderId(initialSelectedOrderId);
      setActiveTab('orders');
    } else if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialSelectedOrderId, initialTab]);

  useEffect(() => {
    if (!adminToast) return;
    const timer = window.setTimeout(() => setAdminToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [adminToast]);

  const selectedOrder = useMemo(
    () => (selectedOrderId ? orders.find((o) => o.order_id === selectedOrderId) || null : null),
    [orders, selectedOrderId]
  );

  // Overview KPI calculations
  const metrics = useMemo(() => {
    const now = new Date();
    let todayCount = 0;
    let pendingCount = 0;
    let processingCount = 0;
    let completedCount = 0;
    let totalValueVnd = 0;

    const statusCounts: Record<OrderStatus, number> = {
      pending: 0,
      confirmed: 0,
      processing: 0,
      shipping: 0,
      completed: 0,
      cancelled: 0,
    };

    const paymentCounts: Record<PaymentStatus, number> = {
      unpaid: 0,
      deposited: 0,
      paid: 0,
      refunded: 0,
    };

    for (const order of orders) {
      statusCounts[order.order_status] += 1;
      paymentCounts[order.payment_status] += 1;

      if (isSameLocalDay(order.created_at, now)) {
        todayCount += 1;
      }
      if (order.order_status === 'pending') pendingCount += 1;
      if (order.order_status === 'processing') processingCount += 1;
      if (order.order_status === 'completed') completedCount += 1;
      if (order.order_status !== 'cancelled') {
        totalValueVnd += order.total_vnd;
      }
    }

    return {
      totalOrders: orders.length,
      todayCount,
      pendingCount,
      processingCount,
      completedCount,
      totalValueVnd,
      statusCounts,
      paymentCounts,
    };
  }, [orders]);

  // Filtered Orders List
  const filteredOrders = useMemo(() => {
    const query = normalizeVietnamese(searchQuery);
    const now = new Date();
    const nowMs = now.getTime();

    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.order_status !== statusFilter) {
        return false;
      }
      if (paymentFilter !== 'all' && order.payment_status !== paymentFilter) {
        return false;
      }

      if (timeFilter !== 'all') {
        const orderDate = new Date(order.created_at);
        if (timeFilter === 'today' && !isSameLocalDay(order.created_at, now)) {
          return false;
        }
        if (timeFilter === '7d' && nowMs - orderDate.getTime() > 7 * 24 * 60 * 60 * 1000) {
          return false;
        }
        if (timeFilter === '30d' && nowMs - orderDate.getTime() > 30 * 24 * 60 * 60 * 1000) {
          return false;
        }
      }

      if (query) {
        const haystack = normalizeVietnamese(
          `${order.order_id} ${order.customer_name} ${order.customer_phone} ${order.customer_social}`
        );
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }, [orders, searchQuery, timeFilter, statusFilter, paymentFilter]);

  const hasOrderFilters =
    searchQuery.trim().length > 0 ||
    timeFilter !== 'all' ||
    statusFilter !== 'all' ||
    paymentFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setTimeFilter('all');
    setStatusFilter('all');
    setPaymentFilter('all');
  };

  const handleJumpToFilteredOrders = (opts: {
    status?: 'all' | OrderStatus;
    payment?: 'all' | PaymentStatus;
    time?: TimeFilter;
  }) => {
    setSelectedOrderId(null);
    setActiveTab('orders');
    setStatusFilter(opts.status ?? 'all');
    setPaymentFilter(opts.payment ?? 'all');
    setTimeFilter(opts.time ?? 'all');
    setSearchQuery('');
  };

  const handleConfirmResetDemo = () => {
    onResetDemoOrders();
    setConfirmReset(false);
    setSelectedOrderId(null);
    setAdminToast('Đã khôi phục danh sách đơn hàng mẫu ban đầu');
  };

  const handleSaveOrderWithToast = (orderId: string, patch: OrderUpdatePatch) => {
    onUpdateOrder(orderId, patch);
    setAdminToast(`Đã lưu cập nhật cho đơn ${orderId}`);
  };

  const handleOpenDetail = (orderId: string) => {
    setActiveTab('orders');
    setSelectedOrderId(orderId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-white text-[#43302E] flex flex-col">
      {/* Clear Demo Mode Notice Bar */}
      <div className="bg-[#FFF1B5] border-b border-[#43302E]/20 px-4 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[#43302E]">
          <p className="font-medium">
            <strong className="font-bold">Quản trị Emlee Order:</strong> Sản phẩm &amp; Danh mục
            đồng bộ trực tiếp qua Firebase Firestore; phần Đơn hàng hiện chạy dữ liệu thử nghiệm
            trên trình duyệt.
          </p>
          <button
            type="button"
            onClick={onBackToStorefront}
            className="inline-flex items-center gap-1 font-bold underline underline-offset-2 hover:text-[#2E201F] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Về trang bán hàng</span>
          </button>
        </div>
      </div>

      {/* Main Workspace: Sidebar (Desktop) + Content */}
      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 border-r border-[#43302E]/15 bg-[#FAF9F7]">
          <div className="h-16 px-6 flex items-center justify-between border-b border-[#43302E]/15 bg-white">
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null);
                setActiveTab('overview');
              }}
              className="text-left"
            >
              <span className="text-xl font-extrabold tracking-[-0.03em] text-[#43302E]">
                emlee{' '}
                <span className="font-editorial italic font-semibold">order.</span>
              </span>
              <span className="block text-[11px] font-semibold text-[#755E5B]">
                Sổ quản lý đơn hàng
              </span>
            </button>
          </div>

          <nav aria-label="Menu quản trị" className="p-4 space-y-1.5 flex-1">
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null);
                setActiveTab('overview');
              }}
              className={`w-full h-10 px-3.5 rounded-[4px] text-sm font-semibold flex items-center gap-2.5 transition-colors ${
                activeTab === 'overview' && !selectedOrder
                  ? 'bg-[#43302E] text-white'
                  : 'text-[#43302E] hover:bg-[#C1DBE8]/45'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Tổng quan</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null);
                setActiveTab('catalog');
              }}
              className={`w-full h-10 px-3.5 rounded-[4px] text-sm font-semibold flex items-center gap-2.5 transition-colors ${
                activeTab === 'catalog' && !selectedOrder
                  ? 'bg-[#43302E] text-white'
                  : 'text-[#43302E] hover:bg-[#C1DBE8]/45'
              }`}
            >
              <Package className="w-4 h-4 shrink-0" />
              <span>Sản phẩm &amp; Danh mục</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null);
                setActiveTab('orders');
              }}
              className={`w-full h-10 px-3.5 rounded-[4px] text-sm font-semibold flex items-center justify-between gap-2 transition-colors ${
                activeTab === 'orders' || Boolean(selectedOrder)
                  ? 'bg-[#43302E] text-white'
                  : 'text-[#43302E] hover:bg-[#C1DBE8]/45'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <ClipboardList className="w-4 h-4 shrink-0" />
                <span>Danh sách đơn</span>
              </span>
              <span
                className={`text-xs font-bold price-num px-1.5 py-0.5 rounded-[3px] ${
                  activeTab === 'orders' || Boolean(selectedOrder)
                    ? 'bg-[#FFF1B5] text-[#43302E]'
                    : 'bg-[#43302E]/10 text-[#43302E]'
                }`}
              >
                {orders.length}
              </span>
            </button>
          </nav>

          {/* Sidebar Footer Actions */}
          <div className="p-4 border-t border-[#43302E]/15 space-y-2 bg-white">
            <button
              type="button"
              onClick={onBackToStorefront}
              className="w-full h-9 px-3 bg-[#C1DBE8]/55 hover:bg-[#C1DBE8] text-[#43302E] border border-[#43302E]/20 rounded-[4px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Xem cửa hàng</span>
            </button>
            {confirmReset ? (
              <div className="p-2.5 bg-[#FFF1B5]/60 border border-[#43302E]/25 rounded-[4px] space-y-2">
                <p className="text-[11px] font-semibold text-[#43302E] leading-snug">
                  Khôi phục về đơn mẫu mặc định?
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleConfirmResetDemo}
                    className="flex-1 h-8 px-2 bg-[#43302E] text-white rounded-[3px] text-[11px] font-semibold"
                  >
                    Xác nhận
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="h-8 px-2.5 bg-white text-[#43302E] border border-[#43302E]/20 rounded-[3px] text-[11px] font-medium"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="w-full h-9 px-3 bg-white hover:bg-[#FFF1B5]/50 text-[#755E5B] hover:text-[#43302E] border border-[#43302E]/15 rounded-[4px] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Khôi phục đơn mẫu</span>
              </button>
            )}
          </div>
        </aside>

        {/* Mobile & Tablet Top Bar + Tab Navigation */}
        <div className="lg:hidden sticky top-0 z-30 bg-white border-b border-[#43302E]/15">
          <div className="px-4 h-14 flex items-center justify-between gap-3">
            <span className="text-lg font-extrabold tracking-[-0.03em] text-[#43302E] whitespace-nowrap">
              emlee{' '}
              <span className="font-editorial italic font-semibold">order.</span>
              <span className="ml-1.5 text-xs font-semibold text-[#755E5B]">Admin</span>
            </span>

            <div className="flex items-center gap-2 shrink-0">
              {confirmReset ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleConfirmResetDemo}
                    className="h-9 px-2.5 bg-[#FFF1B5] text-[#43302E] border border-[#43302E] rounded-[4px] text-xs font-bold whitespace-nowrap"
                  >
                    Xác nhận khôi phục
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    aria-label="Hủy khôi phục"
                    className="w-9 h-9 inline-flex items-center justify-center border border-[#43302E]/20 rounded-[4px] text-[#755E5B]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  title="Khôi phục dữ liệu mẫu"
                  aria-label="Khôi phục dữ liệu mẫu"
                  className="w-9 h-9 inline-flex items-center justify-center border border-[#43302E]/20 rounded-[4px] text-[#43302E]"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onBackToStorefront}
                className="h-9 px-3 bg-[#43302E] text-white rounded-[4px] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Store className="w-3.5 h-3.5" />
                <span>Cửa hàng</span>
              </button>
            </div>
          </div>

          <div className="px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null);
                setActiveTab('overview');
              }}
              className={`flex-1 h-9 px-2.5 text-xs font-semibold border rounded-[4px] transition-colors whitespace-nowrap ${
                activeTab === 'overview' && !selectedOrder
                  ? 'bg-[#43302E] text-white border-[#43302E]'
                  : 'bg-white text-[#43302E] border-[#43302E]/20'
              }`}
            >
              Tổng quan
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null);
                setActiveTab('catalog');
              }}
              className={`flex-1 h-9 px-2.5 text-xs font-semibold border rounded-[4px] transition-colors whitespace-nowrap ${
                activeTab === 'catalog' && !selectedOrder
                  ? 'bg-[#43302E] text-white border-[#43302E]'
                  : 'bg-white text-[#43302E] border-[#43302E]/20'
              }`}
            >
              Sản phẩm
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null);
                setActiveTab('orders');
              }}
              className={`flex-1 h-9 px-2.5 text-xs font-semibold border rounded-[4px] transition-colors whitespace-nowrap ${
                activeTab === 'orders' || Boolean(selectedOrder)
                  ? 'bg-[#43302E] text-white border-[#43302E]'
                  : 'bg-white text-[#43302E] border-[#43302E]/20'
              }`}
            >
              Đơn hàng ({orders.length})
            </button>
          </div>
        </div>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {selectedOrder ? (
              <AdminOrderDetail
                order={selectedOrder}
                onBack={() => setSelectedOrderId(null)}
                onSave={handleSaveOrderWithToast}
              />
            ) : activeTab === 'catalog' ? (
              <AdminCatalogManager onNotify={setAdminToast} />
            ) : activeTab === 'overview' ? (
              <div className="space-y-8">
                {/* Overview Header */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[#43302E]/15">
                  <div>
                    <p className="text-xs font-semibold text-[#755E5B]">
                      Emlee Order · Quản trị cửa hàng
                    </p>
                    <h1 className="mt-1 text-2xl sm:text-[28px] leading-tight text-[#43302E]">
                      <span className="font-extrabold tracking-[-0.02em]">Tổng quan </span>
                      <span className="font-editorial italic font-semibold highlight-butter">
                        cửa hàng
                      </span>
                    </h1>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOrderId(null);
                        setActiveTab('catalog');
                      }}
                      className="h-10 px-4 bg-[#FFF1B5] hover:bg-[#F6F0A3] border border-[#43302E]/30 text-[#43302E] rounded-[4px] text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Package className="w-4 h-4" />
                      <span>Cập nhật sản phẩm</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleJumpToFilteredOrders({})}
                      className="h-10 px-4 bg-[#43302E] text-white hover:bg-[#2E201F] rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Xem tất cả đơn hàng</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 6 Core KPI Cards */}
                <section aria-label="Chỉ số đơn hàng">
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                    <button
                      type="button"
                      onClick={() => handleJumpToFilteredOrders({})}
                      className="text-left p-4 sm:p-5 bg-white border border-[#43302E]/20 hover:border-[#43302E] rounded-[4px] transition-colors"
                    >
                      <span className="block text-xs font-medium text-[#755E5B]">
                        Tổng số đơn hàng
                      </span>
                      <span className="block mt-2 text-2xl sm:text-3xl font-extrabold text-[#43302E] price-num">
                        {metrics.totalOrders}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleJumpToFilteredOrders({ time: 'today' })}
                      className="text-left p-4 sm:p-5 bg-[#C1DBE8]/35 border border-[#43302E]/20 hover:border-[#43302E] rounded-[4px] transition-colors"
                    >
                      <span className="block text-xs font-medium text-[#43302E]/80">
                        Đơn mới hôm nay
                      </span>
                      <span className="block mt-2 text-2xl sm:text-3xl font-extrabold text-[#43302E] price-num">
                        {metrics.todayCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleJumpToFilteredOrders({ status: 'pending' })}
                      className="text-left p-4 sm:p-5 bg-[#FFF1B5]/55 border border-[#43302E]/20 hover:border-[#43302E] rounded-[4px] transition-colors"
                    >
                      <span className="block text-xs font-medium text-[#43302E]/85">
                        Đơn chờ xác nhận
                      </span>
                      <span className="block mt-2 text-2xl sm:text-3xl font-extrabold text-[#43302E] price-num">
                        {metrics.pendingCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleJumpToFilteredOrders({ status: 'processing' })}
                      className="text-left p-4 sm:p-5 bg-white border border-[#43302E]/20 hover:border-[#43302E] rounded-[4px] transition-colors"
                    >
                      <span className="block text-xs font-medium text-[#755E5B]">
                        Đơn đang xử lý
                      </span>
                      <span className="block mt-2 text-2xl sm:text-3xl font-extrabold text-[#43302E] price-num">
                        {metrics.processingCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleJumpToFilteredOrders({ status: 'completed' })}
                      className="text-left p-4 sm:p-5 bg-white border border-[#43302E]/20 hover:border-[#43302E] rounded-[4px] transition-colors"
                    >
                      <span className="block text-xs font-medium text-[#755E5B]">
                        Đơn hoàn thành
                      </span>
                      <span className="block mt-2 text-2xl sm:text-3xl font-extrabold text-[#43302E] price-num">
                        {metrics.completedCount}
                      </span>
                    </button>

                    <div className="p-4 sm:p-5 bg-[#43302E] text-white border border-[#43302E] rounded-[4px]">
                      <span className="block text-xs font-medium text-[#C1DBE8]">
                        Tổng giá trị đơn hàng
                      </span>
                      <span className="block mt-2 text-xl sm:text-2xl font-extrabold text-[#FFF1B5] price-num truncate">
                        {formatVnd(metrics.totalValueVnd)}
                      </span>
                      <span className="block mt-1 text-[11px] text-white/65">
                        Không tính đơn đã hủy
                      </span>
                    </div>
                  </div>
                </section>

                {/* Status Breakdown Grid */}
                <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border border-[#43302E]/18 rounded-[4px] p-4 sm:p-5 bg-white">
                    <h2 className="text-sm font-bold text-[#43302E] mb-3">
                      Phân bổ trạng thái đơn hàng
                    </h2>
                    <div className="divide-y divide-[#43302E]/10 text-sm">
                      {ORDER_STATUS_LIST.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleJumpToFilteredOrders({ status: st })}
                          className="w-full py-2 flex items-center justify-between gap-2 hover:bg-[#FAF9F7] transition-colors text-left"
                        >
                          <OrderStatusLabel status={st} />
                          <span className="font-bold text-[#43302E] price-num">
                            {metrics.statusCounts[st]} đơn
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border border-[#43302E]/18 rounded-[4px] p-4 sm:p-5 bg-white">
                    <h2 className="text-sm font-bold text-[#43302E] mb-3">
                      Tình trạng thanh toán
                    </h2>
                    <div className="divide-y divide-[#43302E]/10 text-sm">
                      {PAYMENT_STATUS_LIST.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleJumpToFilteredOrders({ payment: st })}
                          className="w-full py-2.5 flex items-center justify-between gap-2 hover:bg-[#FAF9F7] transition-colors text-left"
                        >
                          <PaymentStatusLabel status={st} />
                          <span className="font-bold text-[#43302E] price-num">
                            {metrics.paymentCounts[st]} đơn
                          </span>
                        </button>
                      ))}
                    </div>
                    <p className="mt-4 pt-3 border-t border-[#43302E]/10 text-xs text-[#755E5B]">
                      Cấu trúc dữ liệu chuẩn 2 bảng <strong className="text-[#43302E]">ORDERS</strong> và{' '}
                      <strong className="text-[#43302E]">ORDER_ITEMS</strong> sẵn sàng kết nối đồng bộ 2 chiều Google Sheets.
                    </p>
                  </div>
                </section>

                {/* Recent Orders Preview */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-[#43302E]">Đơn hàng gần đây</h2>
                    <button
                      type="button"
                      onClick={() => handleJumpToFilteredOrders({})}
                      className="text-xs font-semibold text-[#43302E] underline underline-offset-2"
                    >
                      Xem tất cả ({orders.length})
                    </button>
                  </div>

                  {orders.length === 0 ? (
                    <div className="border border-[#43302E]/18 rounded-[4px] bg-[#FAF9F7] px-6 py-10 text-center">
                      <p className="text-sm font-bold text-[#43302E]">Chưa có đơn hàng nào trong sổ</p>
                      <p className="mt-1 text-xs text-[#755E5B]">
                        Đặt thử một đơn ngoài trang bán hàng hoặc bấm “Khôi phục đơn mẫu” để xem thử.
                      </p>
                    </div>
                  ) : (
                    <div className="border border-[#43302E]/18 rounded-[4px] overflow-hidden divide-y divide-[#43302E]/12 bg-white">
                      {orders.slice(0, 5).map((order) => (
                        <button
                          key={order.order_id}
                          type="button"
                          onClick={() => handleOpenDetail(order.order_id)}
                          className="w-full p-3.5 sm:px-4 hover:bg-[#FAF9F7] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#43302E] price-num">
                                {order.order_id}
                              </span>
                              <OrderStatusLabel status={order.order_status} />
                              <PaymentStatusLabel status={order.payment_status} />
                            </div>
                            <p className="mt-1 text-xs text-[#755E5B] truncate">
                              {order.customer_name} · {order.customer_phone} ·{' '}
                              {formatShortDateVi(order.created_at)}
                            </p>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                            <div className="sm:text-right">
                              <span className="block text-sm font-bold text-[#43302E] price-num">
                                {formatVnd(order.total_vnd)}
                              </span>
                              <span className="block text-[11px] text-[#755E5B] price-num">
                                {order.total_quantity} món
                              </span>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#755E5B]" />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            ) : (
              /* Orders List View */
              <div className="space-y-5">
                {/* Page Heading */}
                <div className="pb-4 border-b border-[#43302E]/15">
                  <p className="text-xs font-semibold text-[#755E5B]">
                    Emlee Order · Danh sách đơn thử nghiệm
                  </p>
                  <h1 className="mt-1 text-2xl sm:text-[28px] leading-tight text-[#43302E]">
                    <span className="font-extrabold tracking-[-0.02em]">Quản lý </span>
                    <span className="font-editorial italic font-semibold highlight-blue">
                      đơn hàng
                    </span>
                  </h1>
                </div>

                {/* Search & Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-2 lg:col-span-5 relative">
                    <Search
                      className="w-4 h-4 text-[#755E5B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm mã đơn, tên khách, số điện thoại..."
                      aria-label="Tìm kiếm đơn hàng"
                      className="w-full h-10 pl-10 pr-8 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] placeholder:text-[#755E5B]/75 focus:outline-none focus:border-[#43302E]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Xóa tìm kiếm"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center text-[#755E5B] hover:text-[#43302E]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="lg:col-span-2">
                    <label htmlFor="admin-time-filter" className="sr-only">
                      Lọc theo thời gian
                    </label>
                    <select
                      id="admin-time-filter"
                      value={timeFilter}
                      onChange={(e) => setTimeFilter(e.target.value as TimeFilter)}
                      className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E] cursor-pointer"
                    >
                      <option value="all">Tất cả thời gian</option>
                      <option value="today">Hôm nay</option>
                      <option value="7d">7 ngày qua</option>
                      <option value="30d">30 ngày qua</option>
                    </select>
                  </div>

                  <div className="lg:col-span-3">
                    <label htmlFor="admin-status-filter" className="sr-only">
                      Lọc theo trạng thái đơn
                    </label>
                    <select
                      id="admin-status-filter"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
                      className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E] cursor-pointer"
                    >
                      <option value="all">Trạng thái: Tất cả</option>
                      {ORDER_STATUS_LIST.map((st) => (
                        <option key={st} value={st}>
                          {ORDER_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label htmlFor="admin-payment-filter" className="sr-only">
                      Lọc theo thanh toán
                    </label>
                    <select
                      id="admin-payment-filter"
                      value={paymentFilter}
                      onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentStatus)}
                      className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E] cursor-pointer"
                    >
                      <option value="all">Thanh toán: Tất cả</option>
                      {PAYMENT_STATUS_LIST.map((st) => (
                        <option key={st} value={st}>
                          {PAYMENT_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Result Counter + Reset */}
                <div className="flex items-center justify-between gap-2 text-xs text-[#755E5B]">
                  <span className="price-num">
                    Hiển thị <strong className="text-[#43302E]">{filteredOrders.length}</strong> /{' '}
                    {orders.length} đơn hàng
                  </span>
                  {hasOrderFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="font-semibold text-[#43302E] underline underline-offset-2"
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="border border-[#43302E]/20 rounded-[4px] bg-[#FAF9F7] px-6 py-12 text-center">
                    <p className="text-base font-bold text-[#43302E]">
                      Không tìm thấy đơn hàng nào khớp bộ lọc
                    </p>
                    <p className="mt-1 text-sm text-[#755E5B]">
                      Thử xóa từ khóa hoặc đổi điều kiện lọc thời gian/trạng thái.
                    </p>
                    {hasOrderFilters && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="mt-4 h-9 px-4 bg-[#43302E] text-white text-xs font-semibold rounded-[4px]"
                      >
                        Đặt lại bộ lọc
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Desktop High-Density Table */}
                    <div className="hidden lg:block border border-[#43302E]/20 rounded-[4px] overflow-x-auto bg-white">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#FAF9F7] border-b border-[#43302E]/15 text-[11px] font-bold text-[#755E5B]">
                            <th className="py-3 px-4">Mã đơn</th>
                            <th className="py-3 px-3">Ngày đặt</th>
                            <th className="py-3 px-3">Khách hàng</th>
                            <th className="py-3 px-3 text-right">SL</th>
                            <th className="py-3 px-3 text-right">Tổng tiền</th>
                            <th className="py-3 px-3">Trạng thái đơn</th>
                            <th className="py-3 px-3">Thanh toán</th>
                            <th className="py-3 px-4 text-right">Chi tiết</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#43302E]/12 text-sm">
                          {filteredOrders.map((order) => (
                            <tr
                              key={order.order_id}
                              onClick={() => handleOpenDetail(order.order_id)}
                              className="hover:bg-[#FFF1B5]/25 cursor-pointer transition-colors"
                            >
                              <td className="py-3 px-4 font-bold text-[#43302E] price-num whitespace-nowrap">
                                {order.order_id}
                              </td>
                              <td className="py-3 px-3 text-xs text-[#755E5B] price-num whitespace-nowrap">
                                {formatShortDateVi(order.created_at)}
                              </td>
                              <td className="py-3 px-3">
                                <span className="block font-semibold text-[#43302E] leading-snug">
                                  {order.customer_name}
                                </span>
                                <span className="block text-xs text-[#755E5B] price-num">
                                  {order.customer_phone}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-medium text-[#43302E] price-num whitespace-nowrap">
                                {order.total_quantity}
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-[#43302E] price-num whitespace-nowrap">
                                {formatVnd(order.total_vnd)}
                              </td>
                              <td className="py-3 px-3">
                                <OrderStatusLabel status={order.order_status} />
                              </td>
                              <td className="py-3 px-3">
                                <PaymentStatusLabel status={order.payment_status} />
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenDetail(order.order_id);
                                  }}
                                  className="text-xs font-semibold text-[#43302E] hover:underline whitespace-nowrap"
                                >
                                  Mở đơn →
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile & Tablet Responsive Order Cards */}
                    <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {filteredOrders.map((order) => (
                        <button
                          key={order.order_id}
                          type="button"
                          onClick={() => handleOpenDetail(order.order_id)}
                          className="w-full text-left p-4 bg-white border border-[#43302E]/20 hover:border-[#43302E] rounded-[4px] space-y-2.5 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="block text-sm font-extrabold text-[#43302E] price-num">
                                {order.order_id}
                              </span>
                              <span className="block text-[11px] text-[#755E5B] price-num mt-0.5">
                                {formatShortDateVi(order.created_at)}
                              </span>
                            </div>
                            <span className="text-sm font-extrabold text-[#43302E] price-num">
                              {formatVnd(order.total_vnd)}
                            </span>
                          </div>

                          <div className="text-xs text-[#43302E]">
                            <span className="font-semibold">{order.customer_name}</span>
                            <span className="mx-1.5 text-[#755E5B]">·</span>
                            <span className="price-num text-[#755E5B]">{order.customer_phone}</span>
                            <span className="mx-1.5 text-[#755E5B]">·</span>
                            <span className="price-num text-[#755E5B]">
                              {order.total_quantity} món
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#43302E]/10">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <OrderStatusLabel status={order.order_status} />
                              <PaymentStatusLabel status={order.payment_status} />
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#755E5B] shrink-0" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Admin Operation Feedback Toast */}
      {adminToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-4 z-50 max-w-xs sm:max-w-sm bg-white border border-[#43302E] rounded-[4px] px-4 py-3 flex items-center gap-3"
        >
          <span className="w-6 h-6 bg-[#FFF1B5] text-[#43302E] border border-[#43302E]/25 rounded-[3px] inline-flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs sm:text-sm font-medium text-[#43302E] flex-1">
            {adminToast}
          </span>
          <button
            type="button"
            onClick={() => setAdminToast(null)}
            aria-label="Đóng thông báo"
            className="text-[#755E5B] hover:text-[#43302E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
