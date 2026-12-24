"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  Check,
  ChevronDown,
  HandCoins,
  PackageCheck,
  ShoppingBag,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { CheckoutSteps } from "@/components/CheckoutSteps";
import { CheckoutTrust } from "@/components/CheckoutTrust";
import { FreeDeliveryMeter } from "@/components/FreeDeliveryMeter";
import { storeBrandName } from "@/lib/brand";
import {
  getConversionIdentity,
  trackConversionEvent,
} from "@/lib/conversion-client";
import { isPolishPostalCode } from "@/lib/address";
import {
  DEFAULT_DELIVERY_METHOD,
  deliveryMethodValues,
  deliveryOptions,
  getDeliveryCost,
  getDeliveryOption,
  isDeliveryMethod,
} from "@/lib/delivery";
import { formatPrice } from "@/lib/format";
import { getCartLimit, getAvailabilityLabel } from "@/lib/inventory";
import { cn } from "@/lib/utils";
import { useCartHydrated, useCartStore } from "@/lib/cart-store";
import type { DeliveryMethod } from "@/types/cart";
import type { LocalOrder } from "@/types/order";

const orderSchema = z
  .object({
    fullName: z.string().min(3, "Podaj imię i nazwisko."),
    email: z.string().email("Podaj poprawny adres e-mail."),
    phone: z
      .string()
      .min(7, "Podaj numer telefonu.")
      .regex(/^[0-9+\-\s()]+$/, "Numer telefonu zawiera niedozwolone znaki."),
    deliveryMethod: z.enum(deliveryMethodValues),
    city: z.string().optional(),
    street: z.string().optional(),
    buildingNumber: z.string().optional(),
    postalCode: z.string().optional(),
    notes: z.string().optional(),
    discountCode: z.string().max(40).optional(),
    termsAccepted: z
      .boolean()
      .refine((value) => value, "Zaakceptuj regulamin sklepu."),
    marketingConsent: z.boolean(),
  })
  .superRefine((data, context) => {
    const requiredAddressFields = [
      ["city", data.city, "Podaj miejscowość."],
      ["street", data.street, "Podaj ulicę."],
      ["buildingNumber", data.buildingNumber, "Podaj numer domu / mieszkania."],
      ["postalCode", data.postalCode, "Podaj kod pocztowy."],
    ] as const;

    requiredAddressFields.forEach(([field, value, message]) => {
      if (!value?.trim()) {
        context.addIssue({
          code: "custom",
          path: [field],
          message,
        });
      }
    });

    if (data.postalCode?.trim() && !isPolishPostalCode(data.postalCode)) {
      context.addIssue({
        code: "custom",
        path: ["postalCode"],
        message: "Podaj kod pocztowy w formacie 00-000.",
      });
    }
  });

type OrderFormValues = z.infer<typeof orderSchema>;

const defaultValues: OrderFormValues = {
  fullName: "",
  email: "",
  phone: "",
  deliveryMethod: DEFAULT_DELIVERY_METHOD,
  city: "",
  street: "",
  buildingNumber: "",
  postalCode: "",
  notes: "",
  discountCode: "",
  termsAccepted: false,
  marketingConsent: false,
};

function readLocalOrders() {
  try {
    return JSON.parse(
      window.localStorage.getItem("pawly-orders") ?? "[]",
    ) as LocalOrder[];
  } catch {
    return [];
  }
}

function saveOrder(order: LocalOrder) {
  const existingOrders = readLocalOrders();

  window.localStorage.setItem(
    "pawly-orders",
    JSON.stringify([order, ...existingOrders].slice(0, 10)),
  );
  window.localStorage.setItem("pawly-last-order", JSON.stringify(order));
}

export function OrderForm() {
  const items = useCartStore((state) => state.items);
  const selectedDeliveryMethod = useCartStore((state) => state.deliveryMethod);
  const setDeliveryMethod = useCartStore((state) => state.setDeliveryMethod);
  const clearCart = useCartStore((state) => state.clearCart);
  const isHydrated = useCartHydrated();
  const [submittedOrder, setSubmittedOrder] = useState<LocalOrder | null>(null);
  const [consentsExpanded, setConsentsExpanded] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<OrderFormValues>({
    resolver: zodResolver(orderSchema),
    defaultValues,
  });

  const deliveryMethod = (useWatch({
    control,
    name: "deliveryMethod",
  }) ?? DEFAULT_DELIVERY_METHOD) as DeliveryMethod;
  const termsAccepted = useWatch({ control, name: "termsAccepted" }) ?? false;
  const marketingConsent =
    useWatch({ control, name: "marketingConsent" }) ?? false;

  const subtotal = useMemo(
    () =>
      items.reduce(
        (total, item) => total + item.product.price * item.quantity,
        0,
      ),
    [items],
  );
  const deliveryCost = getDeliveryCost(deliveryMethod, subtotal);
  const total = subtotal + deliveryCost;
  const hasUnavailableItems = items.some(
    (item) => item.quantity > getCartLimit(item.product),
  );

  useEffect(() => {
    if (isHydrated) {
      const nextDeliveryMethod = isDeliveryMethod(selectedDeliveryMethod)
        ? selectedDeliveryMethod
        : DEFAULT_DELIVERY_METHOD;

      setDeliveryMethod(nextDeliveryMethod);
      setValue("deliveryMethod", nextDeliveryMethod);
    }
  }, [isHydrated, selectedDeliveryMethod, setDeliveryMethod, setValue]);

  const onSubmit = async (values: OrderFormValues) => {
    if (items.length === 0) {
      toast.error("Koszyk jest pusty", {
        description: "Dodaj produkty przed złożeniem zamówienia.",
      });
      return;
    }

    if (hasUnavailableItems) {
      toast.error("Popraw ilości w koszyku", {
        description: "Sprawdź dostępność e-booków.",
      });
      return;
    }

    const payload = {
      ...values,
      conversion: getConversionIdentity(),
      items: items.map((item) => ({
        slug: item.product.slug,
        quantity: item.quantity,
      })),
    };

    trackConversionEvent({
      eventType: "checkout_started",
      amount: total,
      quantity: items.reduce((sum, item) => sum + item.quantity, 0),
      metadata: {
        deliveryMethod: values.deliveryMethod,
        itemCount: items.length,
      },
    });

    const response = await fetch("/api/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const result = (await response.json().catch(() => null)) as {
      order?: LocalOrder;
      checkoutUrl?: string;
      error?: string;
      message?: string;
    } | null;

    if (response.ok && result?.order) {
      saveOrder(result.order);
      clearCart();
      reset(defaultValues);
      toast.success("Przekierowanie do płatności");

      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }

      setSubmittedOrder(result.order);
      return;
    }

    if (
      response.status === 503 &&
      result?.error === "SUPABASE_NOT_CONFIGURED"
    ) {
      toast.error("Zamówienie jest chwilowo niedostępne", {
        description:
          "Konfiguracja sklepu nie jest kompletna. Skontaktuj się ze sklepem albo spróbuj ponownie później.",
      });
      return;
    }

    toast.error("Nie udało się złożyć zamówienia", {
      description:
        result?.message ?? "Spróbuj ponownie lub skontaktuj się ze sklepem.",
    });
  };

  if (!isHydrated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="h-72 animate-pulse rounded-lg bg-[#f3ede3]" />
      </div>
    );
  }

  if (submittedOrder) {
    const delivery = getDeliveryOption(submittedOrder.deliveryMethod);

    return (
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <CheckoutSteps activeStep="podsumowanie" />

        <div className="mt-8 overflow-hidden rounded-lg border border-[#dbe9dc] bg-white shadow-sm">
          <div className="bg-[#e8f4ea] px-5 py-6 sm:px-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#2f6b3f] shadow-sm">
                  <Check className="h-7 w-7" aria-hidden="true" />
                </div>
                <p className="mt-5 text-sm font-semibold uppercase tracking-wide text-[#2f6b3f]">
                  Zamówienie {submittedOrder.id}
                </p>
                <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#1f1f1f]">
                  Zamówienie zostało przyjęte
                </h1>
              </div>
              <div className="rounded-lg bg-white/76 p-4 text-sm text-[#35594d] shadow-sm">
                <p className="font-semibold">Następny krok</p>
                <p className="mt-1 leading-6">
                  Przekierujemy Cię do bezpiecznej płatności online.
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[1fr_320px]">
            <div>
              <div className="flex items-start gap-3 rounded-lg bg-[#f7f1e8] p-4">
                <HandCoins
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#b65320]"
                  aria-hidden="true"
                />
                <p className="text-sm leading-6 text-[#5f5a52]">
                  Zamówienie zostało przyjęte. Płatność odbywa się online przez
                  Stripe, a status zamówienia zmieni się automatycznie po
                  potwierdzeniu płatności.
                </p>
              </div>

              <div className="mt-7 space-y-4">
                {submittedOrder.items.map((item) => (
                  <div
                    key={item.product.slug}
                    className="flex items-center justify-between gap-4 border-b border-[#eee7db] pb-4 text-sm last:border-b-0"
                  >
                    <div>
                      <p className="font-semibold text-[#1f1f1f]">
                        {item.product.name}
                      </p>
                      <p className="mt-1 text-[#7a746d]">
                        Ilość: {item.quantity}
                      </p>
                    </div>
                    <span className="font-semibold text-[#1f1f1f]">
                      {formatPrice(item.product.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <aside className="h-fit rounded-lg border border-[#eee7db] bg-[#fffdf8] p-5">
              <h2 className="text-lg font-semibold text-[#1f1f1f]">
                Podsumowanie
              </h2>
              <div className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between text-[#6d675f]">
                  <span>Produkty</span>
                  <span>{formatPrice(submittedOrder.subtotal)}</span>
                </div>
                {submittedOrder.discountTotal ? (
                  <div className="flex justify-between text-[#2f6b3f]">
                    <span>
                      Rabat {submittedOrder.discountCode}
                      {submittedOrder.discountPercent
                        ? ` (${submittedOrder.discountPercent}%)`
                        : ""}
                    </span>
                    <span>-{formatPrice(submittedOrder.discountTotal)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-[#6d675f]">
                  <span>Dostawa: {delivery.name}</span>
                  <span>{formatPrice(submittedOrder.deliveryCost)}</span>
                </div>
                <div className="flex justify-between rounded-lg bg-[#1f1f1f] px-4 py-3 text-base font-semibold text-white">
                  <span>Razem</span>
                  <span>{formatPrice(submittedOrder.total)}</span>
                </div>
              </div>

              <Link
                href="/#ebooki"
                className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#1f1f1f] px-6 text-sm font-semibold text-white transition hover:bg-[#34302d]"
              >
                Wróć do produktów
              </Link>
            </aside>
          </div>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-14 text-center sm:px-6 lg:px-8">
        <CheckoutSteps activeStep="dane" />
        <div className="mt-8 rounded-lg border border-[#eee7db] bg-white px-5 py-12 shadow-sm sm:px-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f5efe5] text-[#b65320]">
            <ShoppingBag className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight text-[#1f1f1f]">
            Nie masz jeszcze produktów w koszyku
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-base leading-7 text-[#6d675f]">
            Formularz zamówienia pojawi się po dodaniu produktów do koszyka.
          </p>
          <Link
            href="/#ebooki"
            className="mt-8 inline-flex min-h-12 items-center justify-center rounded-full bg-[#1f1f1f] px-6 text-sm font-semibold text-white transition hover:bg-[#34302d]"
          >
            Zobacz produkty
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <CheckoutSteps activeStep="dane" />

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="min-w-0">
          <div className="rounded-lg border border-[#eee7db] bg-white p-6 shadow-sm sm:p-7">
            <p className="text-sm font-semibold uppercase tracking-wide text-[#b65320]">
              Zamówienie
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#1f1f1f] sm:text-4xl">
              Dane do zamówienia
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[#6d675f]">
              Wypełnij dane, a następnie przejdź do bezpiecznej płatności
              online.
            </p>
          </div>

          <form
            className="mt-5 rounded-lg border border-[#eee7db] bg-white p-5 shadow-sm sm:p-6"
            onSubmit={handleSubmit(onSubmit, (validationErrors) => {
              if (validationErrors.termsAccepted) setConsentsExpanded(true);
            })}
          >
            <FormSection
              title="Kontakt"
              description="Na te dane wyślemy potwierdzenie i szczegóły płatności."
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Imię i nazwisko"
                  required
                  error={errors.fullName?.message}
                >
                  <input
                    {...register("fullName")}
                    className="field-input"
                    autoComplete="name"
                  />
                </Field>
                <Field label="E-mail" required error={errors.email?.message}>
                  <input
                    {...register("email")}
                    className="field-input"
                    type="email"
                    autoComplete="email"
                  />
                </Field>
              </div>

              <Field label="Telefon" required error={errors.phone?.message}>
                <input
                  {...register("phone")}
                  className="field-input"
                  autoComplete="tel"
                />
              </Field>
            </FormSection>

            <FormSection
              title="Dostawa"
              description="Wybierz metodę dostawy i uzupełnij dane adresowe."
            >
              <div className="rounded-lg bg-[#f7f1e8] px-4 py-3 text-sm leading-6 text-[#6d675f]">
                Wysyłka jest realizowana wyłącznie na terenie Polski.
              </div>

              <input type="hidden" {...register("deliveryMethod")} />

              <div className="grid gap-3 sm:grid-cols-2">
                {deliveryOptions.map((option) => {
                  const isSelected = deliveryMethod === option.id;
                  const optionCost = getDeliveryCost(option.id, subtotal);

                  return (
                    <label
                      key={option.id}
                      className={cn(
                        "flex min-h-24 cursor-pointer items-start gap-3 rounded-lg border p-4 transition",
                        isSelected
                          ? "border-[#1f1f1f] bg-[#fffdf8] shadow-sm"
                          : "border-[#eee7db] bg-white hover:border-[#d8ccbd]",
                      )}
                    >
                      <input
                        type="radio"
                        name="delivery-method-choice"
                        value={option.id}
                        checked={isSelected}
                        onChange={() => {
                          setValue("deliveryMethod", option.id, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          setDeliveryMethod(option.id);
                        }}
                        className="mt-1 accent-[#1f1f1f]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-3">
                          <span className="font-semibold text-[#1f1f1f]">
                            {option.name}
                          </span>
                          <span className="shrink-0 font-semibold text-[#1f1f1f]">
                            {formatPrice(optionCost)}
                          </span>
                        </span>
                        <span className="mt-1 block text-sm leading-6 text-[#7a746d]">
                          {option.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Miejscowość"
                  required
                  error={errors.city?.message}
                >
                  <input
                    {...register("city")}
                    className="field-input"
                    autoComplete="address-level2"
                  />
                </Field>
                <Field
                  label="Kod pocztowy"
                  required
                  error={errors.postalCode?.message}
                >
                  <input
                    {...register("postalCode")}
                    className="field-input"
                    inputMode="numeric"
                    placeholder="00-000"
                    autoComplete="postal-code"
                  />
                </Field>
                <Field label="Ulica" required error={errors.street?.message}>
                  <input
                    {...register("street")}
                    className="field-input"
                    autoComplete="address-line1"
                  />
                </Field>
                <Field
                  label="Numer domu / mieszkania"
                  required
                  error={errors.buildingNumber?.message}
                >
                  <input
                    {...register("buildingNumber")}
                    className="field-input"
                    autoComplete="address-line2"
                  />
                </Field>
              </div>
            </FormSection>

            <FormSection
              title="Dodatkowe informacje"
              description="Dodaj uwagi do zamówienia, jeśli są potrzebne."
            >
              <Field label="Uwagi" error={errors.notes?.message}>
                <textarea
                  {...register("notes")}
                  className="field-input min-h-24 resize-y"
                />
              </Field>

              <Field label="Kod rabatowy" error={errors.discountCode?.message}>
                <input
                  {...register("discountCode")}
                  className="field-input uppercase"
                  placeholder="np. WEEKSAVE"
                  autoComplete="off"
                />
              </Field>

              <section
                aria-labelledby="formal-consents-title"
                className="rounded-lg border border-[#ddd7cd] bg-white p-5 sm:p-6"
              >
                <div className="flex items-center justify-between gap-4">
                  <h3
                    id="formal-consents-title"
                    className="text-lg font-semibold text-[#1f1f1f]"
                  >
                    Zgody formalne
                  </h3>
                  <button
                    type="button"
                    title={
                      consentsExpanded ? "Zwiń treść zgód" : "Rozwiń treść zgód"
                    }
                    aria-label={
                      consentsExpanded ? "Zwiń treść zgód" : "Rozwiń treść zgód"
                    }
                    aria-expanded={consentsExpanded}
                    onClick={() => setConsentsExpanded((expanded) => !expanded)}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#ddd7cd] text-[#6d675f] transition hover:border-[#b65320] hover:text-[#b65320]"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${consentsExpanded ? "rotate-180" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                <label className="mt-5 flex cursor-pointer items-center gap-3 text-sm font-semibold text-[#1f1f1f]">
                  <input
                    type="checkbox"
                    checked={termsAccepted && marketingConsent}
                    onChange={(event) => {
                      setValue("termsAccepted", event.target.checked, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                      setValue("marketingConsent", event.target.checked, {
                        shouldDirty: true,
                      });
                    }}
                    className="h-5 w-5 shrink-0 accent-[#b65320]"
                  />
                  <span>Zaznacz wszystkie</span>
                </label>

                {consentsExpanded ? (
                  <div className="mt-5 border-t border-[#eee7db] pt-5">
                    <div className="space-y-5 sm:pl-6">
                      <div className="flex items-start gap-3">
                        <input
                          id="marketing-consent"
                          {...register("marketingConsent")}
                          type="checkbox"
                          className="mt-0.5 h-5 w-5 shrink-0 accent-[#b65320]"
                        />
                        <div className="text-sm leading-6 text-[#35312d]">
                          <label
                            htmlFor="marketing-consent"
                            className="cursor-pointer"
                          >
                            Chcę otrzymywać od Szczypty Ciepła na podany adres e-mail
                            informacje o limitowanych okazjach, najlepszych
                            promocjach, kodach rabatowych i produktach.
                          </label>
                          <p className="mt-1 text-xs leading-5 text-[#6d675f]">
                            Zgoda jest opcjonalna i nie wpływa na możliwość
                            złożenia zamówienia.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <input
                          id="terms-accepted"
                          {...register("termsAccepted")}
                          type="checkbox"
                          className="mt-0.5 h-5 w-5 shrink-0 accent-[#b65320]"
                        />
                        <div className="text-sm leading-6 text-[#35312d]">
                          <label
                            htmlFor="terms-accepted"
                            className="cursor-pointer"
                          >
                            <span className="font-semibold text-[#a64022]">
                              *{" "}
                            </span>
                            Oświadczam, że zapoznałem(-am) się i akceptuję
                            treść{" "}
                          </label>
                          <Link
                            href="/regulamin"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[#a24e20] underline underline-offset-2"
                          >
                            regulaminu
                          </Link>
                          .
                        </div>
                      </div>
                    </div>
                    <p className="mt-5 text-xs leading-5 text-[#5f5a52] sm:text-sm sm:leading-6">
                      Administratorem danych jest Miłosz Czech, prowadzący sklep{" "}
                      {storeBrandName}. Dane przetwarzamy w celu realizacji
                      zamówienia, a po wyrażeniu dobrowolnej zgody także w celu
                      wysyłania komunikacji marketingowej. Zgodę możesz w każdej
                      chwili wycofać przez link w wiadomości lub kontakt ze
                      sklepem. Masz prawo dostępu do danych, ich sprostowania,
                      usunięcia, ograniczenia przetwarzania i przenoszenia oraz
                      wniesienia sprzeciwu. Szczegóły znajdziesz w{" "}
                      <Link
                        href="/polityka-prywatnosci"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#a24e20] underline underline-offset-2"
                      >
                        polityce prywatności
                      </Link>
                      .
                    </p>
                    <p className="mt-3 text-xs font-medium text-[#5f5a52]">
                      Pola oznaczone gwiazdką (*) są wymagane.
                    </p>
                  </div>
                ) : null}
                {errors.termsAccepted?.message ? (
                  <p className="mt-2 text-sm font-medium text-[#a64022]">
                    {errors.termsAccepted.message}
                  </p>
                ) : null}
              </section>

              <button
                type="submit"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#e86f2c] px-6 text-sm font-semibold text-white shadow-[0_14px_28px_rgba(232,111,44,0.22)] transition hover:-translate-y-0.5 hover:bg-[#cf5f25] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isSubmitting || hasUnavailableItems}
              >
                {isSubmitting ? "Składanie zamówienia..." : "Złóż zamówienie"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </FormSection>
          </form>

          <div className="mt-5">
            <CheckoutTrust />
          </div>
        </div>

        <aside className="h-fit rounded-lg border border-[#eee7db] bg-white p-5 shadow-sm lg:sticky lg:top-24">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f5efe5] text-[#b65320]">
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-[#1f1f1f]">
                Twoje zamówienie
              </h2>
              <p className="mt-1 text-xs text-[#7a746d]">
                Koszyk zostanie wyczyszczony po złożeniu zamówienia.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <FreeDeliveryMeter subtotal={subtotal} />
          </div>

          <div className="mt-6 space-y-4">
            {items.map((item) => (
              <div
                key={item.product.slug}
                className="flex justify-between gap-4 text-sm"
              >
                <div>
                  <p className="font-semibold text-[#1f1f1f]">
                    {item.product.name}
                  </p>
                  <p className="mt-1 text-[#7a746d]">Ilość: {item.quantity}</p>
                  {getAvailabilityLabel(item.product) ? (
                    <p className="mt-1 font-semibold text-[#b65320]">
                      {getAvailabilityLabel(item.product)}
                    </p>
                  ) : null}
                </div>
                <span className="font-semibold text-[#1f1f1f]">
                  {formatPrice(item.product.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-6 space-y-3 border-t border-[#eee7db] pt-5 text-sm">
            <div className="flex justify-between text-[#6d675f]">
              <span>Produkty</span>
              <span>{formatPrice(subtotal)}</span>
            </div>
            <div className="rounded-lg bg-[#f7f1e8] px-4 py-3 text-xs leading-5 text-[#6d675f]">
              Jeśli wpiszesz kod rabatowy, rabat zostanie zweryfikowany i
              naliczony przy składaniu zamówienia.
            </div>
            <div className="flex justify-between text-[#6d675f]">
              <span>Dostawa</span>
              <span>{formatPrice(deliveryCost)}</span>
            </div>
            <div className="flex justify-between rounded-lg bg-[#1f1f1f] px-4 py-3 text-base font-semibold text-white">
              <span>Razem</span>
              <span>{formatPrice(total)}</span>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-[#eee7db] py-6 first:pt-0 last:border-b-0 last:pb-0">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-[#1f1f1f]">{title}</h2>
        <p className="mt-1 text-sm leading-6 text-[#7a746d]">{description}</p>
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

function Field({
  label,
  required = false,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-[#1f1f1f]">
        {label}
        {required ? <span className="ml-1 text-[#a64022]">*</span> : null}
      </span>
      <span className="mt-2 block">{children}</span>
      {error ? (
        <span className="mt-2 block text-sm font-medium text-[#a64022]">
          {error}
        </span>
      ) : null}
    </label>
  );
}
