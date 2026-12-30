import { z } from "zod";

export const diagnosisSchema = z.object({
  name: z.string().trim().min(1).max(160),
  eye: z.enum(["RE", "LE", "BE", "NA"]),
  clinicalNotes: z.string().trim().max(1000).optional(),
  primary: z.boolean().optional(),
});

export const prescriptionsSchema = z.object({
  medicines: z.array(z.object({
    medicineId: z.string().cuid(),
    dosage: z.string().trim().min(1).max(80),
    frequency: z.string().trim().min(1).max(80),
    duration: z.string().trim().min(1).max(80),
    instructions: z.string().trim().max(500).optional(),
    allergyOverrideReason: z.string().trim().min(5).max(500).optional(),
  })).min(1).max(30),
});

export const allergyCheckSchema = z.object({
  medicineIds: z.array(z.string().cuid()).max(30),
});

export const investigationSchema = z.object({
  serviceId: z.string().cuid(),
  eye: z.enum(["RE", "LE", "BE"]),
  clinicalNotes: z.string().trim().max(1000).optional(),
  justification: z.string().trim().max(500).optional(),
});

export const surgeryAdviceSchema = z.object({
  surgeryPackageId: z.string().cuid(),
  eye: z.enum(["RE", "LE", "BE"]),
  priority: z.enum(["ROUTINE", "URGENT"]),
  clinicalNotes: z.string().trim().max(1000).optional(),
  anaesthesiaType: z.enum(["TOPICAL", "LOCAL", "GENERAL"]).optional(),
  payor: z.enum(["SELF", "INSURANCE", "CORPORATE"]).optional(),
  bedCategory: z.enum(["GENERAL", "SEMI_PRIVATE", "PRIVATE", "SEMI_DELUXE", "DELUXE"]).optional(),
});

export const followUpSchema = z.object({
  reviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
