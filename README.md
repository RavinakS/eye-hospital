# Techdome Eye Hospital EMR

A full-stack Eye Hospital Electronic Medical Records (EMR) demonstration built with Next.js App Router, TypeScript, Prisma, and Supabase PostgreSQL. The application provides a connected Front Office-to-Billing patient journey with role-specific consoles and server-side authorization.

The supplied `eye-emr-seed.json` contains illustrative complaints, medicines, services, rates, surgery packages, theatres, and demo users. It is not official clinical or hospital-pricing data.

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Implemented Features](#2-implemented-features)
3. [Technology Stack](#3-technology-stack)
4. [Architecture and Workflow](#4-architecture-and-workflow)
5. [Business Rules and Clinical Calculations](#5-business-rules-and-clinical-calculations)
6. [Database Design](#6-database-design)
7. [Authentication and Security](#7-authentication-and-security)
8. [Prerequisites and Local Installation](#8-prerequisites-and-local-installation)
9. [Environment Variables](#9-environment-variables)
10. [Prisma and Database Commands](#10-prisma-and-database-commands)
11. [Development and Build Commands](#11-development-and-build-commands)
12. [Vercel Deployment](#12-vercel-deployment)
13. [Demo Accounts](#13-demo-accounts)
14. [Evaluator Demo Sequence](#14-evaluator-demo-sequence)
15. [Verification and Test Results](#15-verification-and-test-results)
16. [Known Limitations](#16-known-limitations)

## 1. Project Overview

This assignment implementation demonstrates the main eye-hospital patient journey:

- Front Office patient registration and visit creation
- Optometrist examination and handoff
- Doctor diagnosis, prescription, investigations and sign-off
- Counselor surgery booking and estimate
- Billing receipts, bills and payment completion
- Admin master-data management

The project is implemented as one Next.js application. API Route Handlers and server services keep clinical, financial and authorization logic on the server.

## 2. Implemented Features

### Front Office

- UHID-based patient registration
- 10-digit mobile validation
- Name/mobile duplicate warning
- Patient search by name, mobile or UHID
- Doctor selection for OPD visits
- One visit per patient per day
- Repeated visit requests return the existing visit
- Live queue with OPTOM, DOCTOR, COUNSELOR, BILLING and DONE stages

### Optometrist

- Multiple complaints with duration, unit and eye/site
- Ocular, systemic and family history
- Drug-allergy and NKDA handling
- RE/LE distance and near vision fields
- Glass prescription with server-calculated near spherical power
- GAT/NCT/I-Care/Tonopen IOP fields
- Server-calculated corrected IOP
- 1000 ms clinical autosave
- Saving/saved/error feedback
- Completion handoff and post-handoff locking

### Doctor

- Read-only completed optometry review
- Diagnosis with RE, LE, BE or NA
- Medicine prescription from the medicine master
- Salt-based allergy conflict detection
- Conflict replacement and override with mandatory reason
- Investigation orders
- Surgery advice
- Follow-up date with a default of one week
- Signed consultation locking
- Routing to COUNSELOR or BILLING
- Printable prescription view

### Counselor

- Counselor queue for signed visits
- Surgery booking and theatre/slot selection
- Surgeon, anaesthesia, eye, bed category and payor fields
- Package and service estimates in integer paise
- Bed-category-dependent pricing
- Maximum discount and approval handling
- PENDING, CONFIRMED, POSTPONED and CANCELLED statuses
- Past-date and mandatory-status validation
- Confirmed OT slot conflict protection
- Confirmed surgery routing to BILLING

### Billing

- Advance receipts with `AR/26-27/0001` numbering
- AVAILABLE, PARTIALLY_USED and USED balances
- Partial advance adjustment
- Draft bills without bill numbers
- Gapless saved bill numbering in `OP/26-27/0001` format
- Investigation and confirmed surgery charges
- Immutable saved bill snapshots
- Cash, UPI, card and bank-transfer payments
- Exact payable/payment total validation
- Saved-bill and duplicate-order protection
- Visit routing to DONE

### Admin

- ADMIN-only service, rate and clinical master management
- OPD, IPD and ALL service types
- eyeRelated and rateEditable flags
- Branch and bed-category service rates
- Maximum discount percentages
- Complaint, medicine, surgery-package and lookup administration
- Case-insensitive normalized duplicate checks
- Soft deactivation
- Master-cache MISS/HIT headers and write invalidation

## 3. Technology Stack

| Area | Technology |
|---|---|
| Framework | Next.js App Router |
| Language | TypeScript |
| UI | React, Tailwind CSS |
| Database | PostgreSQL / Supabase |
| ORM | Prisma |
| Validation | Zod |
| Authentication | bcrypt password hashing, HTTP-only JWT session cookie |
| Forms | React Hook Form is included; selected forms use controlled React components |

## 4. Architecture and Workflow

```mermaid
flowchart LR
    User[Role-specific console] --> Auth[Login / Session Cookie]
    Auth --> UI[Next.js App Router]
    UI --> API[Protected Route Handlers]
    API --> Service[Server Service Modules]
    Service --> Prisma[Prisma ORM]
    Prisma --> Supabase[(Supabase PostgreSQL)]

    Front[Front Office] --> OPTOM[OPTOM Queue]
    OPTOM --> Optom[Optometrist Examination]
    Optom --> Doctor[Doctor Stage]
    Doctor --> Counselor[COUNSELOR Stage]
    Doctor --> Billing[Billing Stage]
    Counselor --> Billing
    Billing --> Done[DONE]

    Admin[Admin Masters] --> Service
    Counselor --> Service
    Billing --> Service
```

Business services are kept separate from Route Handlers in `src/server/services`, with Zod schemas in `src/server/validators` and authentication in `src/server/auth`.

## 5. Business Rules and Clinical Calculations

- Money is stored and calculated in integer paise.
- Eye values are `RE`, `LE`, `BE`; eye sites also include `RE>LE`, `LE>RE`, and `NA`.
- A unique visit is enforced per patient per calendar date.
- Near Glass Rx spherical power is calculated as:
  `Near Sph = Distance Sph + Add`
- Corrected IOP is calculated as:
  `IOP + (545 - CCT) * 0.05`, rounded to one decimal place.
- Signed optometrist and doctor records are server-locked.
- Prescribed medicine salts are compared case-insensitively for allergy conflicts.
- Surgery confirmation requires complete booking details and any required discount approval.
- OT conflicts are prevented with a confirmed-only unique slot index.
- Draft bills have no number; allocated saved bill numbers are never reused.
- Saved bills and bill lines retain historical price snapshots.

## 6. Database Design

Key entities include:

- `User`, `Role`
- `Patient`
- `Visit`
- `VisitComplaint`
- `OptometryExamination`, `OptometryReading`
- `Allergy`, `OptometryDrugAllergy`
- `Diagnosis`, `Medicine`, `Prescription`, `PrescriptionLine`
- `InvestigationOrder`, `Service`, `ServiceRate`
- `SurgeryAdvice`, `SurgeryPackage`, `SurgeryPackageRate`, `SurgeryBooking`, `Theatre`
- `AdvanceReceipt`, `AdvanceAdjustment`, `BillingSequence`, `AdvanceSequence`
- `Bill`, `BillLine`, `Payment`
- `AuditLog`
- `LookupValue`

The schema currently contains six migrations:

- `20261230000000_initial_schema`
- `20261230152700_add_visit_doctor`
- `20261230153500_add_optometry_examination`
- `20261230154400_add_doctor_consultation`
- `20261230163500_add_counselor_booking`
- `20261230164500_add_billing_sequences`

Soft deletion is represented by `deletedAt` on master and clinical entities where historical references must be preserved.

## 7. Authentication and Security

- Demo passwords are bcrypt-hashed with cost 12.
- Authentication uses an HTTP-only session cookie.
- Protected pages and APIs validate the server-side role.
- ADMIN APIs are restricted to `ADMIN`.
- Cross-role API requests return HTTP 403.
- Unauthenticated protected API requests return HTTP 401.
- Audit logs contain actor, action, entity, before/after values and timestamp.
- Clinical sign-off and optometry handoff lock normal subsequent edits.
- Saved and finalized financial records are not editable.
- Sensitive API responses use `Cache-Control: no-store`.
- Patient, visit, clinical examination and bill responses are not cached.

## 8. Prerequisites and Local Installation

- Node.js 20 or newer
- npm
- PostgreSQL 15 or newer, or a Supabase PostgreSQL project

```powershell
Copy-Item .env.example .env
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Open `http://localhost:3000`.

Use an existing database only if it is safe for the assignment data. Do not seed a production database unless intentionally preparing a fresh demo environment.

## 9. Environment Variables

Create `.env` from `.env.example`:

```text
DATABASE_URL="postgresql://<user>:<password>@<host>:<port>/<database>?schema=public"
DIRECT_URL="postgresql://<user>:<password>@<direct-host>:<port>/<database>?schema=public"
AUTH_SECRET="<long-random-secret>"
DEMO_PASSWORD="<secure-local-demo-password>"
```

- `DATABASE_URL`: runtime pooled database connection.
- `DIRECT_URL`: migration/direct database connection.
- `AUTH_SECRET`: random server-side session signing secret.
- `DEMO_PASSWORD`: password used only while seeding demo users. Do not place real deployment credentials in source control.

Never commit `.env` or real database credentials.

## 10. Prisma and Database Commands

Prisma generate:

```powershell
npm run db:generate
```

Create/apply a development migration:

```powershell
npm run db:migrate
```

Deploy migrations without resetting or seeding:

```powershell
npm run db:deploy
npx prisma migrate status
```

Run the seed locally:

```powershell
npm run db:seed
```

Open Prisma Studio:

```powershell
npm run db:studio
```

Do not use `prisma db push`, `prisma migrate reset`, or seed a production database as part of normal deployment.

## 11. Development and Build Commands

```powershell
npm run dev
npm run lint
npm run db:generate
npm run build
npm start
```

`npm install` runs `prisma generate` through `postinstall`. `npm run build` runs Prisma generation before `next build`.

## 12. Vercel Deployment

Configure these Vercel environment variables:

- `DATABASE_URL`
- `DIRECT_URL`
- `AUTH_SECRET`

Do not set or expose `DEMO_PASSWORD` in a production deployment.

Deploy the application normally with the Vercel build command. Run migrations once from a trusted environment using:

```powershell
npx prisma migrate deploy
npx prisma migrate status
```

The build does not reset, migrate destructively, or seed the database.

## 13. Demo Accounts

The seed creates these exact demo emails:

| Role | Email |
|---|---|
| Front Office | `frontdesk@demo.local` |
| Optometrist | `optometrist@demo.local` |
| Doctor | `doctor@demo.local` |
| Counselor | `counselor@demo.local` |
| Billing | `billing@demo.local` |
| Admin | `admin@demo.local` |

All six accounts use the value configured in `DEMO_PASSWORD` for that seed environment. Set `DEMO_PASSWORD` before running `npm run db:seed`. The seed prints a generated password only when `DEMO_PASSWORD` is not set.

Existing users keep their existing password hash on repeated seed runs. After deploying or seeding, open `/login` or the deployed login URL.

## 14. Evaluator Demo Sequence

1. Open `/login` and sign in as `frontdesk@demo.local`.
2. Register or search a patient and create an OPD visit.
3. Select a doctor and repeat the visit request once to verify reuse.
4. Sign in as `optometrist@demo.local`.
5. Open `/optometrist`, complete complaints, history, allergy, vision, Glass Rx and IOP, then hand off.
6. Sign in as `doctor@demo.local`.
7. Open `/doctor`, review the read-only examination, add diagnosis and medicine, and test allergy conflict/override.
8. Sign the consultation and verify routing.
9. Sign in as `counselor@demo.local`.
10. Open `/counselor`, create surgery booking details and confirm.
11. Sign in as `billing@demo.local`.
12. Open `/billing`, create a draft, optionally use an advance receipt, save the bill, and verify DONE routing.
13. Sign in as `admin@demo.local`.
14. Open `/admin`, test master search, cache MISS/HIT behavior, rates and clinical-master updates.
15. Use Logout in the header to end the demo session.

## 15. Verification and Test Results

The following checks have been executed:

- Prisma schema validation passed.
- Prisma Client generation passed.
- Standalone TypeScript check passed.
- Production build passed.
- Migration status reported the database was up to date.
- Live Supabase login and role access were tested.
- Front Office repeated visit creation returned the same visit.
- Glass Rx calculation was verified with `-2.00 +2.00 = +0.00`.
- IOP calculation was verified as `18 + (545-585)*0.05 = 16.0`.
- Optometrist handoff moved visits to DOCTOR and rejected post-handoff edits.
- Moxifloxacin allergy conflict, replacement and override behavior were tested.
- Doctor signed consultation moved an applicable visit to COUNSELOR or BILLING and rejected direct edits.
- Counselor past-date, discount, reason and OT-conflict behavior was tested.
- Concurrent OT confirmation returned one success and one conflict.
- Concurrent bill saves returned unique gapless numbers.
- Advance partial adjustment left a remainder balance.
- Payment mismatch and multiple-card-row validation rejected invalid totals.
- Duplicate billing and duplicate saved-bill edits were rejected.
- Saved Ajay bill snapshots remained unchanged after a service-rate test.
- Cache endpoint tests returned MISS followed by HIT and write invalidation.
- Unauthenticated APIs returned HTTP 401.
- Cross-role APIs returned HTTP 403.

No automated Jest/Vitest/Playwright test suite is included in the repository.

## 16. Known Limitations

- The clinical and final-billing consoles are demonstrations and do not replace certified hospital EMR or medical-validation workflows.
- The in-process master-data cache is instance-local; Redis or a distributed cache is not implemented.
- Admin clinical-master editing is exposed more strongly through APIs than through the compact UI.
- Diagnosis masters are represented through existing lookup/visit diagnosis structures rather than a separate clinical-master entity.
- Bill cancellation is not implemented as a main workflow.
- Concurrent investigation-order requests were not load-tested at scale.
- The Next.js build reports that `src/middleware.ts` uses the deprecated middleware convention; it remains build-compatible in the current project.
- Local and production Supabase environments require valid `DATABASE_URL`, `DIRECT_URL`, and `AUTH_SECRET` values.

---

This README describes implemented functionality without claiming an official clinical system, production regulatory compliance, or results from an automated test suite that is not present.
