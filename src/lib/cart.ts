import { useEffect, useMemo, useState } from "react";
import type { Product } from "@/lib/products";
import { formatMoney, parseMoney } from "@/lib/money";

export type CartItem = {
  id: string;
  productId?: string;
  name: string;
  brand: string;
  category: string;
  price: string;
  image: string;
  qty: number;
  size?: string;
  color?: string;
};

export const CART_KEY = "vera-cart";
export const CART_EVENT = "vera:cart-change";

function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CART_KEY);
    return raw ? (JSON.parse(raw) as CartItem[]) : [];
  } catch {
    return [];
  }
}

function writeCart(items: CartItem[]) {
  window.localStorage.setItem(CART_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(CART_EVENT));
}

export function addCartItem(item: CartItem) {
  if (typeof window === "undefined") return;
  const items = readCart();
  const existing = items.find((current) => current.id === item.id);
  if (existing) existing.qty += item.qty;
  else items.push(item);
  writeCart(items);
}

/** Única construcción de una línea de carrito (alta directa y alta pendiente tras el registro). */
export function productToCartItem(
  product: Product,
  options: { size?: string; color?: string } = {},
): CartItem {
  const variantId = [
    options.size && `talle-${options.size}`,
    options.color && `color-${options.color}`,
  ]
    .filter(Boolean)
    .join("-");
  return {
    id: variantId ? `${product.id}:${variantId}` : product.id,
    productId: product.id,
    name: product.name,
    brand: product.brand,
    category: product.category,
    price: product.price,
    image: product.image,
    qty: 1,
    size: options.size,
    color: options.color,
  };
}

export function addToCart(product: Product, options: { size?: string; color?: string } = {}) {
  if (typeof window === "undefined") return;
  addCartItem(productToCartItem(product, options));
}

export function updateCartQty(id: string, qty: number) {
  if (typeof window === "undefined") return;
  const next = readCart()
    .map((item) => (item.id === id ? { ...item, qty } : item))
    .filter((item) => item.qty > 0);
  writeCart(next);
}

export function removeFromCart(id: string) {
  if (typeof window === "undefined") return;
  writeCart(readCart().filter((item) => item.id !== id));
}

export function clearCart() {
  if (typeof window === "undefined") return;
  writeCart([]);
}

export function parsePrice(price: string) {
  return parseMoney(price);
}

export const formatPrice = formatMoney;

export function useCart() {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    const sync = () => setItems(readCart());
    sync();
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const count = useMemo(() => items.reduce((sum, item) => sum + item.qty, 0), [items]);
  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + parsePrice(item.price) * item.qty, 0),
    [items],
  );

  return { items, count, subtotal };
}
