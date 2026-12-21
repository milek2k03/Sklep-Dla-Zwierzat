import type { DeliveryMethod, DeliveryOption } from "@/types/cart";
import { normalizeShippingCarrier } from "@/lib/tracking";

export const FREE_DELIVERY_THRESHOLD = 199;
export const DEFAULT_DELIVERY_METHOD = "pdf" as const;
export const deliveryMethodValues = ["pdf"] as const;
export const deliveryOptions: DeliveryOption[] = [
  { id: "pdf", name: "PDF", price: 0, description: "Link do pobrania" },
];
export function getDeliveryOption(method: DeliveryMethod) {
  return (
    deliveryOptions.find((option) => option.id === method) ?? deliveryOptions[0]
  );
}

export function isDeliveryMethod(value: unknown): value is DeliveryMethod {
  return deliveryMethodValues.some((method) => method === value);
}

export function getShippingCarrierForDeliveryMethod(
  method: string | null | undefined,
) {
  if (!method) {
    return null;
  }

  const normalizedMethod = method.toLowerCase();

  if (normalizedMethod.includes("inpost")) {
    return normalizeShippingCarrier("InPost");
  }

  if (normalizedMethod.includes("dpd")) {
    return normalizeShippingCarrier("DPD");
  }

  return null;
}

export function getDeliveryCost(method: DeliveryMethod, subtotal: number) {
  const option = getDeliveryOption(method);

  if (option.price === 0 || subtotal >= FREE_DELIVERY_THRESHOLD) {
    return 0;
  }

  return option.price;
}

export function getCheapestRegularDeliveryCost() {
  return money(
    Math.min(
      ...deliveryOptions.map((option) =>
        Number.isFinite(option.price) ? option.price : 0,
      ),
    ),
  );
}

export function getConsumerWithdrawalDeliveryRefundLimit(
  paidDeliveryCost: number,
) {
  return money(
    Math.min(Math.max(0, paidDeliveryCost), getCheapestRegularDeliveryCost()),
  );
}

function money(value: number) {
  return Math.round(Number(value) * 100) / 100;
}
