import { z } from "zod";

export const estimateSchema = z.object({
  surgeryPackageId: z.string().cuid(),
  bedCategory: z.enum(["GENERAL", "SEMI_PRIVATE", "PRIVATE", "SEMI_DELUXE", "DELUXE"]),
  serviceIds: z.array(z.string().cuid()).max(30).optional(),
  discountPct: z.number().int().min(0).max(100).optional(),
});

export const bookingSchema = z.object({
  surgeryPackageId: z.string().cuid(),
  surgeonId: z.string().cuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  theatreId: z.string().cuid(),
  slot: z.string().trim().min(1).max(40),
  operationType: z.enum(["CATARACT", "GLAUCOMA", "RETINA", "CORNEA", "OCULOPLASTICS", "OTHER"]),
  anaesthesiaType: z.enum(["TOPICAL", "LOCAL", "GENERAL"]),
  eye: z.enum(["RE", "LE", "BE"]),
  bedCategory: z.enum(["GENERAL", "SEMI_PRIVATE", "PRIVATE", "SEMI_DELUXE", "DELUXE"]),
  payor: z.enum(["SELF", "INSURANCE", "CORPORATE"]),
  clinicalNotes: z.string().trim().max(1000).optional(),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  discountPct: z.number().int().min(0).max(100).optional(),
  serviceIds: z.array(z.string().cuid()).max(30).optional(),
});

export const statusSchema = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "POSTPONED", "CANCELLED"]),
  reason: z.string().trim().max(500).optional(),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  details: bookingSchema.optional(),
});

export const discountApprovalSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});
