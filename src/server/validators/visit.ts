import { z } from "zod";

export const visitCreateSchema = z.object({
  patientId: z.string().cuid(),
  doctorId: z.string().cuid(),
  chiefComplaint: z.string().trim().max(500).optional(),
  complaintIds: z.array(z.string().cuid()).optional(),
});
