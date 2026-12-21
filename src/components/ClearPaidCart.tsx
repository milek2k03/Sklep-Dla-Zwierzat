"use client";
import { useEffect } from "react";
import { useCartStore } from "@/lib/cart-store";
export function ClearPaidCart() {
  useEffect(() => {
    useCartStore.getState().clearCart();
  }, []);
  return null;
}
