# Eye Hospital EMR - Foundation Plan

## Delivery priorities

1. Next.js startup and PostgreSQL/Prisma connection
2. Cookie authentication and server-side role authorization
3. Patient registration and one-visit-per-patient-per-day creation
4. Optometrist readings and queue updates
5. Doctor consultation, diagnosis, prescriptions, sign/lock
6. Surgery advice and OT booking
7. Draft/final bills with paise snapshots and payments
8. Admin master data and audit review

## Architecture

- Next.js App Router for pages and API Route Handlers
- Zod schemas at `src/server/validators`
- Business services at `src/server/services`
- JWT-backed HTTP-only cookie sessions at `src/server/auth`
- Prisma ORM and PostgreSQL at `prisma/schema.prisma`
- Keep route handlers thin and authorize protected operations server-side
- Preserve the supplied seed JSON as read-only input

## Proposed database relationships

- `User` has a role and audit-log activity
- `Patient` has many visits and allergy records
- `Visit` belongs to one patient and is unique by `(patientId, visitDate)`
- `OptometryReading` belongs to a visit and is unique by `(visitId, EyeValue)`
- `Prescription` belongs to a visit; lines reference medicines
- `Diagnosis` belongs to a visit and supports explicit eye sites
- `InvestigationOrder` references a visit and service
- `SurgeryAdvice` references a visit and surgery package
- `SurgeryBooking` references advice, visit, package, and theatre; `(theatreId, date, slot)` is unique
- `Service` and `SurgeryPackage` own configuration and rate records
- `Bill` belongs to a visit and may remain draft with a null bill number
- `BillLine` snapshots unit price and discount values
- `Payment` belongs to a bill
- `AdvanceReceipt` can be linked to a visit
- `AuditLog` records actor, action, entity, before/after state, and timestamp
- `LookupValue` stores seed configuration categories and master-code lists

## Data rules

- Money is integer paise
- Eye readings use `RE`, `LE`, and `BE`
- Visits use a PostgreSQL date and enforce one visit per patient per day
- Soft deletion uses `deletedAt`
- Bill status is draft, final, or cancelled
- Theatre booking is unique by theatre, date, and slot
- Seed records use stable supplied codes and `upsert`
- Demo passwords are bcrypt-hashed

## Assumptions

- One local hospital branch named `MAIN`
- Visit dates use the hospital/server timezone
- Bill numbers are allocated on finalization
- Clinical sign/lock, surgery, and billing screens follow in later phases
