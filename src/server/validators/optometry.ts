import { z } from "zod";

export const visitIdSchema = z.object({ visitId: z.string().cuid() });

export const complaintsSchema = z.object({
  complaints: z.array(z.object({
    complaintId: z.string().cuid(),
    durationValue: z.number().int().positive().max(1000),
    durationUnit: z.enum(["D", "W", "M", "Y"]),
    eye: z.enum(["RE", "LE", "BE", "RE>LE", "LE>RE", "NA"]),
  })).max(20),
});

export const historySchema = z.object({
  ocularHistory: z.string().trim().max(2000).optional(),
  systemicHistory: z.string().trim().max(2000).optional(),
  familyHistory: z.string().trim().max(2000).optional(),
  familyRelationship: z.string().trim().max(100).optional(),
});

export const allergySchema = z.object({
  nkda: z.boolean(),
  allergies: z.array(z.object({
    medicineId: z.string().cuid().optional(),
    medicineName: z.string().trim().min(1).max(120),
    medicineSalt: z.string().trim().max(120).optional(),
    severity: z.string().trim().max(80).optional(),
  })),
}).superRefine((value, ctx) => {
  if (value.nkda && value.allergies.length > 0) {
    ctx.addIssue({ code: "custom", message: "NKDA cannot coexist with specific allergies", path: ["allergies"] });
  }
});

const visionValue = z.string().trim().max(30).optional();

export const visionSchema = z.object({
  RE: z.object({
    unaidedDistance: visionValue,
    pinholeDistance: visionValue,
    glassesDistance: visionValue,
    bcvaDistance: visionValue,
    unaidedNear: visionValue,
    pinholeNear: visionValue,
    glassesNear: visionValue,
    bcvaNear: visionValue,
  }).optional(),
  LE: z.object({
    unaidedDistance: visionValue,
    pinholeDistance: visionValue,
    glassesDistance: visionValue,
    bcvaDistance: visionValue,
    unaidedNear: visionValue,
    pinholeNear: visionValue,
    glassesNear: visionValue,
    bcvaNear: visionValue,
  }).optional(),
});

export const glassRxSchema = z.object({
  RE: z.object({
    sph: z.string().trim().max(20).optional(),
    cyl: z.string().trim().max(20).optional(),
    axis: z.number().int().min(0).max(180).optional(),
    add: z.string().trim().max(20).optional(),
    nearSph: z.string().trim().max(20).optional(),
  }).optional(),
  LE: z.object({
    sph: z.string().trim().max(20).optional(),
    cyl: z.string().trim().max(20).optional(),
    axis: z.number().int().min(0).max(180).optional(),
    add: z.string().trim().max(20).optional(),
    nearSph: z.string().trim().max(20).optional(),
  }).optional(),
});

export const iopSchema = z.object({
  iopMethod: z.enum(["GAT", "NCT", "I-Care", "Tonopen"]),
  reIop: z.number().finite().min(0).max(80),
  leIop: z.number().finite().min(0).max(80),
  reCct: z.number().finite().min(300).max(800),
  leCct: z.number().finite().min(300).max(800),
});
