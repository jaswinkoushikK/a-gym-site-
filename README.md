# Gym Management System

A complete gym management website with separate **customer** and **owner** interfaces sharing a single backend API.

## Technology Stack

- **Backend**: Node.js + Express + built-in `node:sqlite` (no native bindings required)
- **Frontend**: Vite + React 19 + `@vitejs/plugin-react` (ES modules)
- **Authentication**: JSON Web Tokens (`jsonwebtoken`) with bcrypt password hashing
- **Configuration**: Environment variables via `dotenv`

## Project Structure

```
gym-management/
├─ package.json              root scripts + shared deps
├─ server/
│  ├─ src/
│  │  ├─ db.js               SQLite schema + seeded demo data
│  │  ├─ auth.js             JWT sign/verify + role middleware
│  │  ├─ routes/public.js     public catalogue + login/signup
│  │  └─ routes/owner.js      owner CRUD + dashboard + member mgmt
│  └─ src/index.js            Express entry (port 4000)
└─ client/
   ├─ src/
   │  ├─ customer/           React app — view plans/trainers/own membership + alerts
   │  └─ owner/              React app — CRUD + dashboard + trainer workload
   └─ public/                Vite entry point (index.html)
```

## Running the System

1. **Install**: `npm install` (at the project root)
2. **Start API**: `npm run start`  (server starts on `http://localhost:4000`)
3. **Start Web**: `npm run dev` (starts Vite on `http://localhost:5173`)
4. **Both together**: `npm run dev` (concurrently starts API + web)

## Default Demo Accounts

| Role | Email | Password |
|------|-------|----------|
| Customer | sofia@example.com | password123 |
| Customer | james@example.com | password123 |
| Customer | lena@example.com | password123 |
| Owner    | owner@example.com | ownerpass |

## API Highlights

### Public (no auth)

- `GET /api/plans` – list all membership plans with price, duration, and included features
- `GET /api/trainers` – list all trainers with their specialties
- `GET /api/equipment` – list gym equipment, type, quantity, and condition

### Customer (auth required)

- `POST /api/login` – obtain a JWT token
- `GET /api/me` – decode current user role
- `GET /api/me/membership` – current plan, expiry date, days remaining, and a 7‑day renewal warning (configurable via `EXPIRY_WARNING_DAYS`)
- `POST /api/signup` – create a new customer account

### Owner (auth + `role: owner` required)

- `GET /api/owner/dashboard` – total trainers, how many are available (zero clients), expiring memberships, overdue payments
- `GET /api/owner/customers` – list every customer with their plan status, days remaining, and payment status
- `POST /api/owner/memberships/:id/renew` – renew a membership, specify amount/method and extend the end date
- Trainer CRUD: `POST /api/owner/trainers`, `PATCH /api/owner/trainers/:id`, `DELETE /api/owner/trainers/:id`
- Equipment CRUD: `POST /api/owner/equipment`, `PATCH /api/owner/equipment/:id`, `DELETE /api/owner/equipment/:id`
- Trainer workload: `GET /api/owner/trainers/:id/clients`, `POST /api/owner/trainers/:id/clients`, `DELETE /api/owner/trainers/:id/clients/:customerId`

### How Expiry Alerts & Overdue Lists Work

All statuses are **derived from stored dates**, so they update automatically without a cron job:

1. The API computes `daysRemaining = endDate - today`
2. If `daysRemaining <= EXPIRY_WARNING_DAYS` (default 7) and the membership is still active, the `renewsWithinWarning` flag is `true`
3. If `endDate < today` and `payment_status !== 'paid'`, the member appears in the overdue list with `daysOverdue`
4. The owner dashboard recomputes these lists on every request, so no background jobs are needed

## Seed Data Behaviour

The first run creates an in-memory SQLite file (`gym.db`) with:

- **4 plans** (Day Pass, Standard, Premium, Family)
- **4 trainers** (Marcus, Priya, Diego, Aisha) with specialties, rates, and one marked inactive
- **7 pieces of equipment** with type, quantity, and condition
- **3 customers** with memberships:
  - Sofia – Standard, active, about 20 days left, `renewsWithinWarning: true`
  - James – Premium, active, about 3 days left, `renewsWithinWarning: true`
  - Lena – Day Pass, expired 10 days ago
- Trainer workload links so the owner dashboard correctly shows some trainers as busy and others as available

## Customising the Expiry Warning

Set the `EXPIRY_WARNING_DAYS` environment variable to change the alert threshold (e.g. `EXPIRY_WARNING_DAYS=14 npm run dev`).

## Owner Dashboard Summary

```
{
  trainerSummary: { total: 4, available: 1, busy: 3 },
  expiringSoon: [ Sofia, James ],          // daysRemaining <= 7
  overdueMembers: [ Lena ],                // endDate < today + unpaid
  counts: { members: 3, expiringSoon: 2, unpaid: 1, trainers: 4, trainersAvailable: 1 }
}
```