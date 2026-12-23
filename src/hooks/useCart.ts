import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CartItem, CartPriceUpdate, CatalogProduct, VariantRow } from '../types/catalog';

const CART_STORAGE_KEY = 'emlee_order_cart_v1';
const NOTE_STORAGE_KEY = 'emlee_order_note_v1';

function loadStoredCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CartItem =>
          Boolean(item) &&
          typeof item.productId === 'string' &&
          typeof item.variantId === 'string' &&
          typeof item.productName === 'string' &&
          typeof item.variantName === 'string' &&
          typeof item.priceVnd === 'number' &&
          Number.isFinite(item.priceVnd) &&
          item.priceVnd >= 0 &&
          typeof item.quantity === 'number' &&
          Number.isFinite(item.quantity) &&
          item.quantity > 0
      )
      .map((item) => ({
        ...item,
        brand: typeof item.brand === 'string' ? item.brand : '',
        imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : '',
        quantity: Math.min(99, Math.max(1, Math.round(item.quantity))),
      }));
  } catch {
    return [];
  }
}

function loadStoredNote(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(NOTE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function useCart() {
  const [items, setItems] = useState<CartItem[]>(loadStoredCart);
  const [customerNote, setCustomerNote] = useState<string>(loadStoredNote);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [items]);

  useEffect(() => {
    try {
      window.localStorage.setItem(NOTE_STORAGE_KEY, customerNote);
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [customerNote]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const addItem = useCallback((product: CatalogProduct, variant: VariantRow, quantity = 1) => {
    if (!variant.in_stock || quantity <= 0) return;

    const safeQty = Math.min(99, Math.max(1, Math.round(quantity)));
    const linkedImage =
      product.images.find((img) => img.image_id === variant.image_id)?.url ||
      product.images[0]?.url ||
      '';

    setItems((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.productId === product.product_id && item.variantId === variant.variant_id
      );
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: Math.min(99, updated[existingIndex].quantity + safeQty),
          priceVnd: variant.price_vnd,
        };
        return updated;
      }
      return [
        ...prev,
        {
          productId: product.product_id,
          variantId: variant.variant_id,
          productName: product.name,
          brand: product.brand,
          variantName: variant.variant_name,
          priceVnd: variant.price_vnd,
          imageUrl: linkedImage,
          quantity: safeQty,
        },
      ];
    });

    setToastMessage(`Đã thêm “${product.name}” vào giỏ hàng`);
  }, []);

  const updateQuantity = useCallback((productId: string, variantId: string, nextQty: number) => {
    setItems((prev) => {
      if (nextQty <= 0) {
        return prev.filter(
          (item) => !(item.productId === productId && item.variantId === variantId)
        );
      }
      return prev.map((item) =>
        item.productId === productId && item.variantId === variantId
          ? { ...item, quantity: Math.min(99, Math.round(nextQty)) }
          : item
      );
    });
  }, []);

  const removeItem = useCallback((productId: string, variantId: string) => {
    setItems((prev) =>
      prev.filter((item) => !(item.productId === productId && item.variantId === variantId))
    );
    setToastMessage('Đã xóa món khỏi giỏ hàng');
  }, []);

  const clearCart = useCallback((options?: { silent?: boolean }) => {
    setItems([]);
    setCustomerNote('');
    if (!options?.silent) {
      setToastMessage('Đã xóa toàn bộ sản phẩm trong giỏ');
    }
  }, []);

  const updatePrices = useCallback((prices: CartPriceUpdate[]) => {
    const byProductVariant = new Map(prices.map((price) => [
      JSON.stringify([price.productId, price.variantId]), price.priceVnd,
    ]));
    setItems((current) => {
      let changed = false;
      const next = current.map((item) => {
        const price = byProductVariant.get(JSON.stringify([item.productId, item.variantId]));
        if (price === undefined || price === item.priceVnd) return item;
        changed = true;
        return { ...item, priceVnd: price };
      });
      return changed ? next : current;
    });
  }, []);

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const totalPriceVnd = useMemo(
    () => items.reduce((sum, item) => sum + item.priceVnd * item.quantity, 0),
    [items]
  );

  return {
    items,
    customerNote,
    setCustomerNote,
    addItem,
    updateQuantity,
    updatePrices,
    removeItem,
    clearCart,
    totalItems,
    totalPriceVnd,
    toastMessage,
    dismissToast: () => setToastMessage(null),
  };
}
