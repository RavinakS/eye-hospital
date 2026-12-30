import { z } from "zod";

export const patientCreateSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().max(80).optional(),
  dob: z.string().optional(),
  age: z.coerce.number().int().min(0).max(130).optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
  sex: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
  mobile: z.string().regex(/^[6-9]\d{9}$/, "Mobile number must be exactly 10 digits"),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Mobile number must be exactly 10 digits").optional(),
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(100).optional(),
  bloodGroup: z.string().trim().max(10).optional(),
});
