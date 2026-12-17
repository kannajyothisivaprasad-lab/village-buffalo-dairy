# Smart Village Buffalo Milk Dairy Management System

A full-stack, production-style management application for an Indian village-level buffalo milk collection centre, operated solely by the authorized **Milk Manager / Dairy Head**.

## Technology Stack

- **Frontend:** React.js (Vite), Tailwind CSS, Framer Motion, React Router, Axios, Recharts, Lucide React, jsPDF, SheetJS (`xlsx`)
- **Backend:** Node.js, Express.js, JWT (`httpOnly` cookies + Bearer fallback), CSRF protection, `bcryptjs`, `express-validator`, `helmet`, `express-rate-limit`, `multer`
- **Database:** MySQL (`mysql2/promise`, ACID transactions, `DECIMAL` precision, foreign keys, indexes, audit logs)

---

## Key Features & Modules

1. **Milk Manager Only Authentication** (`/register`, `/login`)
   - First registration initializes the Dairy and Milk Manager account in a MySQL transaction.
   - Public registration automatically locks after the first manager registers (`403 Forbidden` on subsequent attempts).
   - No farmer, agent, or operator login portals exist; farmers are managed strictly inside the dashboard.
2. **Dairy Dashboard**
   - Real-time MySQL KPIs: Total Buffalo Farmers, Today's Milk Collection, Total Milk Litres, Morning/Evening Collection, Today's Milk Amount, Total Payments, Pending Farmer Payments.
   - 14-day Morning vs Evening collection charts and daily payout trends.
3. **Buffalo Farmer Management**
   - Unique farmer code enforcement, search, village/shift/status filters, full farmer profile with collection history, payment history, cattle feed purchases, and pending balance.
4. **Buffalo Milk Collection & Exact Formula**
   - Authoritative backend calculation using `DECIMAL(12,2)`:
     `Amount = Rate × FAT × Quantity ÷ 10` (e.g. `90 × 7.5 × 13 ÷ 10 = ₹877.50`).
   - Duplicate `(dairy, farmer, date, shift)` entries are prevented unless updated through the **Authorized Correction** workflow (with audit trail).
   - Optional SNF & CNF fields and instant Daily Receipt generation.
5. **Buffalo Milk Rate Chart**
   - Configurable base rate, FAT/SNF step rules, high-FAT bonus, low-FAT penalty, effective dates, historical charts, and live preview calculator.
6. **Daily Reports & 10-Day Farmer Summary**
   - Farmer-wise daily report with Morning & Evening breakdown, Print, PDF export, and Excel export.
   - 10-Day Farmer Summary showing every calendar day from actual MySQL records (`0.00` for days without collections — never fabricates records) and Weighted Average FAT.
7. **Daily Receipts (80mm Thermal & A5) & 10-Day Combined Receipt**
   - Separate Morning/Evening receipts and consolidated 10-day settlement receipts with Print, PDF download, Share, and Reprint tracking.
8. **Payments, Farmer Balances & Bills**
   - Cash, UPI, and Bank Transfer payouts using MySQL row-locked transactions (`SELECT ... FOR UPDATE`).
   - Balance formula: `Remaining Balance = Previous Balance + Milk Amounts + Other Charges - Credit Feed - Payments`.
   - Daily, 10-Day, and Monthly bill generation with Print and PDF export.
9. **Product & Cattle Feed Inventory**
   - Inventory tracking, low-stock alerts, transactional sales with stock deduction, and farmer credit tracking.
10. **Dairy Settings & Audit Logs**
    - Manage dairy details, custom logo upload, receipt prefix/footer/format, financial year, and inspect manager audit logs.

---

## Project Folder Structure

```text
village-buffalo-dairy/
├── frontend/          # React + Vite + Tailwind + Framer Motion UI
├── backend/           # Express REST API, auth, transactions, migrations, seeders
├── database/
│   ├── schema.sql     # Complete MySQL 5.7+ / 8.0+ relational schema (12 tables)
│   └── seed.sql       # Optional standalone SQL demo seed
├── .gitignore
└── README.md
```

---

## Installation & Setup Instructions

### 1. Prerequisites
- Node.js `v18+` (tested on `v26.15.0`)
- npm `v9+`
- MySQL Server `5.7+` or `8.0+` (and MySQL Workbench if desired)

### 2. Configure Environment Variables

Copy the example environment file and enter your MySQL credentials and JWT secrets:

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env`:
```env
NODE_ENV=development
PORT=5000
CLIENT_ORIGIN=http://localhost:5173

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=village_buffalo_dairy

JWT_SECRET=replace_with_a_long_random_secret
COOKIE_SECRET=replace_with_another_random_secret
CSRF_ENABLED=true
```

### 3. Install Dependencies

```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 4. Setup MySQL Database & Tables

Option A — Using Node migration script (recommended):
```bash
cd backend
npm run migrate
```

Option B — Using MySQL CLI / MySQL Workbench:
Run `database/schema.sql` inside MySQL Workbench or via terminal:
```bash
mysql -h 127.0.0.1 -P 3306 -u root -p < database/schema.sql
```

*(Optional Demo Seed)* — To populate realistic sample farmers, 10 days of buffalo milk collections, rate chart, payments, bills, and cattle feed inventory:
```bash
cd backend
npm run seed
```
Demo Milk Manager login created by `npm run seed`:
- **Username:** `ramesh.patel`
- **Password:** `DairyManager@2026` (or `SEED_MANAGER_PASSWORD` in `.env`)

> Note: Leave the seed step skipped if you want to start fresh and test **first-time Milk Manager Registration** via `/register`!

### 5. Run the Application (Development)

Open two terminals:

**Terminal 1 — Backend API (`http://localhost:5000`):**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend UI (`http://localhost:5173`):**
```bash
cd frontend
npm run dev
```

Visit `http://localhost:5173` in your browser.

---

## API Endpoint Reference

| Domain | Method | Endpoint | Description |
| :--- | :--- | :--- | :--- |
| Health | `GET` | `/api/health` | API & MySQL connectivity check |
| Auth | `GET` | `/api/auth/registration-status` | Check if initial registration is open |
| Auth | `POST` | `/api/auth/register` | First-time Milk Manager + Dairy registration |
| Auth | `POST` | `/api/auth/login` | Milk Manager login (JWT + CSRF cookies) |
| Auth | `POST` | `/api/auth/logout` | Clear session cookies & log audit |
| Auth | `GET` | `/api/auth/me` | Current manager & dairy profile |
| Auth | `PUT` | `/api/auth/profile` | Update manager profile / change password |
| Dashboard | `GET` | `/api/dashboard/summary` | Live MySQL KPIs, 14-day chart, top farmers, alerts |
| Farmers | `GET` | `/api/farmers` | List/search/filter farmers with balances |
| Farmers | `GET` | `/api/farmers/lookup/:code` | Lookup farmer by Farmer Code |
| Farmers | `POST` | `/api/farmers` | Add farmer (enforces unique farmer code) |
| Farmers | `GET` | `/api/farmers/:id` | Full farmer profile, collection & payment history |
| Farmers | `PUT` | `/api/farmers/:id` | Update farmer |
| Farmers | `DELETE` | `/api/farmers/:id` | Archive/delete farmer safely |
| Collections | `GET` | `/api/collections` | List collections & summary stats |
| Collections | `POST` | `/api/collections` | Record milk entry (backend DECIMAL calc) |
| Collections | `PUT` | `/api/collections/:id` | Authorized correction with reason & audit log |
| Collections | `DELETE` | `/api/collections/:id` | Delete milk entry |
| Rates | `GET` | `/api/rates` | Active & historical rate charts |
| Rates | `GET` | `/api/rates/preview` | Live FAT/SNF rate calculation preview |
| Rates | `POST` | `/api/rates` | Create rate chart & FAT/SNF steps |
| Rates | `PUT` | `/api/rates/:id` | Update / activate rate chart |
| Reports | `GET` | `/api/reports/daily` | Daily farmer-wise report |
| Reports | `GET` | `/api/reports/10-day/:farmerId` | 10-day farmer summary (zero-safe calendar grid) |
| Receipts | `GET` | `/api/receipts` | List issued receipts |
| Receipts | `POST` | `/api/receipts` | Issue Daily or 10-Day Combined receipt |
| Receipts | `GET` | `/api/receipts/:id` | Receipt details & snapshot |
| Receipts | `POST` | `/api/receipts/:id/reprint` | Increment reprint counter & log |
| Payments | `GET` | `/api/payments` | Payment history |
| Payments | `GET` | `/api/payments/balances` | Farmer pending balance report |
| Payments | `POST` | `/api/payments` | Transactional farmer payout |
| Bills | `GET` | `/api/bills` | List generated bills |
| Bills | `POST` | `/api/bills` | Generate Daily / 10-Day / Monthly bills |
| Bills | `GET` | `/api/bills/:id` | Bill details with collections & feed sales |
| Products | `GET` | `/api/products` | Product inventory & low-stock alerts |
| Products | `POST` | `/api/products` | Add product / cattle feed |
| Products | `PUT` | `/api/products/:id` | Update product / stock |
| Products | `GET` | `/api/products/sales` | Product sales report |
| Products | `POST` | `/api/products/sales` | Transactional sale with stock deduction |
| Settings | `GET` | `/api/settings` | Dairy settings |
| Settings | `PUT` | `/api/settings` | Update dairy & receipt settings |
| Settings | `POST` | `/api/settings/logo` | Upload dairy logo image |
| Settings | `GET` | `/api/settings/audit-logs` | Manager audit log entries |

---

## Testing Checklist

1. **Database Migration:** Run `npm run migrate` and verify all 12 tables exist in `village_buffalo_dairy`.
2. **Auth Lockout:** Register the first Milk Manager at `/register`, then verify `/register` disables registration and `POST /api/auth/register` returns HTTP `403`.
3. **Exact Formula:** Enter Rate `90`, FAT `7.5`, Quantity `13` -> verify backend stores `877.50`.
4. **Duplicate Prevention:** Attempt a second collection for the same farmer, date, and shift -> verify HTTP `409` is returned and Authorized Correction works.
5. **10-Day Zero-Day Accuracy:** View a 10-day summary for a farmer with skipped days -> verify missing days show `0.00` without adding synthetic records.
6. **Transactional Payment:** Record a partial and full payment -> verify farmer's remaining balance decreases accurately.
7. **Frontend Production Build:** Run `npm run build` in `frontend/` and verify zero build errors.

---

## Database Backup & Production Deployment

### MySQL Backup
```bash
mysqldump -h 127.0.0.1 -P 3306 -u root -p village_buffalo_dairy > backup_village_buffalo_dairy.sql
```

### Production Build & Deployment
1. Set `NODE_ENV=production`, strong `JWT_SECRET` & `COOKIE_SECRET`, and `CLIENT_ORIGIN=https://your-domain.com` in `backend/.env`.
2. Build the React frontend:
   ```bash
   cd frontend
   npm run build
   ```
3. Serve `frontend/dist` via Nginx (proxying `/api` and `/uploads` to Node.js on port `5000`) or host Express behind PM2:
   ```bash
   cd backend
   pm2 start server.js --name village-buffalo-dairy-api
   ```
