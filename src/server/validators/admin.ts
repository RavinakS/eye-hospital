import { z } from "zod";

export const serviceSchema = z.object({
  code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/, "Code must contain only letters, numbers, underscores or hyphens"),
  name: z.string().trim().min(2).max(160),
  department: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(100),
  type: z.enum(["OPD", "IPD", "ALL"]),
  eyeRelated: z.boolean(),
  rateEditable: z.boolean(),
  maxDiscountPct: z.number().int().min(0).max(100),
  active: z.boolean().optional(),
});

export const serviceRateSchema = z.object({
  serviceId: z.string().cuid(),
  branch: z.string().trim().min(1).max(40),
  bedCategory: z.enum(["GENERAL", "SEMI_PRIVATE", "PRIVATE", "SEMI_DELUXE", "DELUXE"]),
  amountPaise: z.number().int().nonnegative(),
});

export const complaintSchema = z.object({
  code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(2).max(160),
  active: z.boolean().optional(),
});

export const medicineSchema = z.object({
  code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(2).max(160),
  salt: z.string().trim().max(160).optional(),
  form: z.string().trim().min(1).max(60),
  strength: z.string().trim().max(60).optional(),
  active: z.boolean().optional(),
});

export const surgeryPackageSchema = z.object({
  code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(2).max(160),
  operationType: z.string().trim().min(1).max(80),
  eyeRelated: z.boolean(),
  maxDiscountPct: z.number().int().min(0).max(100),
  active: z.boolean().optional(),
});

export const lookupSchema = z.object({
  type: z.string().trim().min(1).max(60),
  code: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(160),
  active: z.boolean().optional(),
});
