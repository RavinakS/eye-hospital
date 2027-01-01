import { z } from "zod";

export const advanceReceiptSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(100).optional(),
  visitId: z.string().cuid().optional(),
  patientName: z.string().trim().min(1).max(160),
  amountPaise: z.number().int().positive(),
  payor: z.enum(["SELF", "INSURANCE", "CORPORATE"]),
  mode: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER"]),
  reference: z.string().trim().max(120).optional(),
});

export const billDraftSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(100).optional(),
  billId: z.string().cuid().optional(),
  discountPct: z.number().int().min(0).max(100).optional(),
  includedServiceIds: z.array(z.string().cuid()).max(30).optional(),
  advanceReceiptId: z.string().cuid().optional(),
  advanceAmountPaise: z.number().int().min(0).optional(),
});

export const billSaveSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(100).optional(),
  billId: z.string().cuid(),
  advanceReceiptId: z.string().cuid().optional(),
  advanceAmountPaise: z.number().int().min(0).optional(),
  payments: z.array(z.object({
    amountPaise: z.number().int().positive(),
    mode: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER"]),
    reference: z.string().trim().max(120).optional(),
  })).min(1).max(20),
}).superRefine((value, ctx) => {
  const cardRows = value.payments.filter((payment) => payment.mode === "CARD");
  if (cardRows.length > 1) {
    ctx.addIssue({ code: "custom", message: "Only one card payment row is allowed", path: ["payments"] });
  }
});
