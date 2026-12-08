import type { OrderStatus, PaymentStatus } from '../../types/order';
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from '../../types/order';

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  pending: 'bg-[#FFF1B5] text-[#43302E] border-[#43302E]/30',
  confirmed: 'bg-[#C1DBE8] text-[#43302E] border-[#43302E]/30',
  processing: 'bg-[#E5EEF3] text-[#43302E] border-[#43302E]/25',
  shipping: 'bg-[#DBEAFE] text-[#1E3A8A] border-[#1E3A8A]/25',
  completed: 'bg-[#DCFCE7] text-[#166534] border-[#166534]/25',
  cancelled: 'bg-[#FEE2E2] text-[#991B1B] border-[#991B1B]/25',
};

const PAYMENT_STATUS_STYLES: Record<PaymentStatus, string> = {
  unpaid: 'bg-white text-[#755E5B] border-[#43302E]/20',
  deposited: 'bg-[#FFF1B5]/70 text-[#43302E] border-[#43302E]/25',
  paid: 'bg-[#DCFCE7] text-[#166534] border-[#166534]/25',
  refunded: 'bg-[#F3F4F6] text-[#4B5563] border-[#4B5563]/25',
};

export function OrderStatusLabel({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded-[3px] whitespace-nowrap ${ORDER_STATUS_STYLES[status]}`}
    >
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}

export function PaymentStatusLabel({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded-[3px] whitespace-nowrap ${PAYMENT_STATUS_STYLES[status]}`}
    >
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  );
}
