"use client";

import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FieldError, fieldErrorProps } from "@/components/field-error";
import { MoneyInput } from "@/components/money-input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { useAuth } from "@/features/auth/auth-provider";
import {
  createCreditCardAction,
  updateCreditCardAction,
} from "@/features/credit-cards/actions";
import { attempt } from "@/lib/attempt";
import type { CreditCardSummary } from "@/lib/types";
import { parseAmountInput } from "@/lib/utils";

type Brand = "visa" | "mastercard" | "amex" | "elo";

interface FormErrors {
  name?: string;
  limit?: string;
  closingDay?: string;
  dueDay?: string;
}

const BRANDS: Brand[] = ["visa", "mastercard", "amex", "elo"];

/**
 * @prop variant - "primary" (default) is the full-width CTA shown below the
 *   "no cards yet" empty state; "icon" is the compact square trigger next to
 *   `CardSelector` in `CardShowcase`, for adding another card once one already
 *   exists. Ignored when `card` is passed — edit mode always renders as the
 *   compact icon trigger (pencil).
 * @prop card - when passed, the dialog edits this card (`PATCH`) instead of
 *   creating a new one: fields prefill from it, title/submit label/trigger
 *   icon switch to their edit variants, and submit calls
 *   `updateCreditCardAction` with `card.id`.
 */
interface AddCreditCardDialogProps {
  variant?: "primary" | "icon";
  card?: CreditCardSummary;
}

/** combined "add" / "edit" credit card dialog — same fields either way, only the submit target and prefill differ */
export function AddCreditCardDialog({
  variant = "primary",
  card,
}: AddCreditCardDialogProps) {
  const isEdit = card != null;
  const t = useTranslations("creditCards");
  const td = useTranslations("dialogs.creditCard");
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {isEdit ? (
        <DialogTrigger
          title={t("editCard")}
          className="flex items-center justify-center size-10 rounded-lg bg-muted text-foreground border border-border hover:brightness-125 transition-[filter] cursor-pointer"
        >
          <Pencil size={18} strokeWidth={1.5} />
        </DialogTrigger>
      ) : variant === "primary" ? (
        <DialogTrigger className="py-3 px-6 rounded-lg bg-primary text-primary-foreground font-karantina text-2xl tracking-wide uppercase hover:brightness-110 transition-[filter] outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer">
          {t("addCard")}
        </DialogTrigger>
      ) : (
        <DialogTrigger
          title={t("addCard")}
          className="flex items-center justify-center size-10 rounded-lg bg-muted text-foreground border border-border hover:brightness-125 transition-[filter] cursor-pointer"
        >
          <Plus size={20} strokeWidth={1.5} />
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogTitle>{isEdit ? td("editTitle") : td("title")}</DialogTitle>
        <CreditCardForm card={card} onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted only while the dialog is open, so the fields always start from the card as last saved. */
function CreditCardForm({
  card,
  onClose,
}: {
  card?: CreditCardSummary;
  onClose: () => void;
}) {
  const td = useTranslations("dialogs.creditCard");
  const tc = useTranslations("dialogs.common");
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const router = useRouter();

  const [name, setName] = useState(card?.name ?? "");
  const [brand, setBrand] = useState<Brand>(card?.brand ?? "visa");
  const [limit, setLimit] = useState(card ? String(card.limit) : "");
  const [closingDay, setClosingDay] = useState(String(card?.closingDay ?? 1));
  const [dueDay, setDueDay] = useState(String(card?.dueDay ?? 10));
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, startSubmitting] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);

  function validate(): boolean {
    const parsedLimit = parseAmountInput(limit);
    const parsedClosingDay = Number(closingDay);
    const parsedDueDay = Number(dueDay);

    const next: FormErrors = {};
    if (!name.trim()) next.name = tc("errorRequired");
    if (!limit || Number.isNaN(parsedLimit) || parsedLimit <= 0)
      next.limit = tc("errorPositive");
    if (
      !Number.isInteger(parsedClosingDay) ||
      parsedClosingDay < 1 ||
      parsedClosingDay > 28
    )
      next.closingDay = td("errorDayRange");
    if (
      !Number.isInteger(parsedDueDay) ||
      parsedDueDay < 1 ||
      parsedDueDay > 28
    )
      next.dueDay = td("errorDayRange");

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!validate()) return;
    const input = {
      name,
      brand,
      limit: parseAmountInput(limit),
      closingDay: Number(closingDay),
      dueDay: Number(dueDay),
    };

    startSubmitting(async () => {
      setSubmitError(null);
      const result = await attempt(
        card
          ? updateCreditCardAction(card.id, input)
          : createCreditCardAction(input),
        { ok: false, message: "" },
      );
      if (!result.ok) {
        setSubmitError(tc("errorGeneric"));
        return;
      }
      // In one transition, so the dialog closes once the page shows the
      // saved card, and reopening it can't start from the old one.
      startSubmitting(() => {
        router.refresh();
        onClose();
      });
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="card-name"
            className="font-sans text-sm text-muted-foreground uppercase"
          >
            {td("name")}
          </label>
          <Input
            id="card-name"
            {...fieldErrorProps("card-name", errors.name)}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={td("namePlaceholder")}
          />
          <FieldError fieldId="card-name" error={errors.name} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="card-brand"
              className="font-sans text-sm text-muted-foreground uppercase"
            >
              {td("brand")}
            </label>
            <Select value={brand} onValueChange={(v) => setBrand(v as Brand)}>
              <SelectTrigger id="card-brand">
                <span className="font-karantina text-2xl tracking-wide uppercase">
                  {brand}
                </span>
              </SelectTrigger>
              <SelectContent>
                {BRANDS.map((b) => (
                  <SelectItem key={b} value={b}>
                    <span className="font-karantina text-2xl tracking-wide uppercase">
                      {b}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="card-limit"
              className="font-sans text-sm text-muted-foreground uppercase"
            >
              {td("limit")}
            </label>
            <MoneyInput
              id="card-limit"
              {...fieldErrorProps("card-limit", errors.limit)}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              currency={currency}
            />
            <FieldError fieldId="card-limit" error={errors.limit} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="card-closing-day"
              className="font-sans text-sm text-muted-foreground uppercase"
            >
              {td("closingDay")}
            </label>
            <Input
              id="card-closing-day"
              {...fieldErrorProps("card-closing-day", errors.closingDay)}
              type="number"
              min={1}
              max={28}
              value={closingDay}
              onChange={(e) => setClosingDay(e.target.value)}
            />
            <FieldError fieldId="card-closing-day" error={errors.closingDay} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="card-due-day"
              className="font-sans text-sm text-muted-foreground uppercase"
            >
              {td("dueDay")}
            </label>
            <Input
              id="card-due-day"
              {...fieldErrorProps("card-due-day", errors.dueDay)}
              type="number"
              min={1}
              max={28}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
            />
            <FieldError fieldId="card-due-day" error={errors.dueDay} />
          </div>
        </div>
      </div>

      {submitError && <p className="text-xs text-destructive">{submitError}</p>}

      <DialogFooter>
        <DialogSecondaryButton onClick={onClose}>
          {tc("cancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton type="submit" disabled={submitting}>
          {card ? tc("save") : tc("add")}
        </DialogPrimaryButton>
      </DialogFooter>
    </form>
  );
}
