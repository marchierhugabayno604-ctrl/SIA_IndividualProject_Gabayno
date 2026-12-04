# API Endpoints Documentation

**System:** Brew & Bake Café and Pizzeria — Sales & Inventory System  
**Owner:** Marchie Rhu Gabayno  
**Live Production Base URL:** `http://13.55.117.50`  
**Local Development Base URL:** `http://localhost:8000`  
**Framework:** Laravel 12 (PHP 8.4) + Sanctum SPA / Token Auth + MySQL 8 + Redis 7  
**Content Format:** `application/json`

---

## 1. System Integration Architecture

```mermaid
flowchart LR
    Anika["Anika — HR System (18.219.244.186)"]
    Jade["Jade — Ordering / Kasirku (52.62.97.124)"]
    Angel["Angel — Cashier / Laracarte POS (18.219.244.186:8080)"]
    Marchie["Marchie — Sales & Inventory (13.55.117.50)"]
```

---

## 2. Authentication & Required Headers

All JSON requests should include:

```http
Accept: application/json
Content-Type: application/json
```

| Auth Tier | Middleware | Used By | How to Authenticate |
| :--- | :--- | :--- | :--- |
| **Public Read-Only Integration** | `throttle:api` | External SIA systems (`/api/integration/*`) | No auth required; send `Accept: application/json` |
| **SPA Session Cookie (Sanctum)** | `auth:sanctum`, `throttle:api` | React SPA & internal `/api/v1/*` routes | Call `GET /sanctum/csrf-cookie`, then `POST /api/v1/login`; send session + `X-XSRF-TOKEN` header on mutations |
| **Admin Role Protected** | `auth:sanctum`, `role:admin` | Admin routes (`users`, `reports`, `kasirku/*`, `laracarte/*`, write ops) | Authenticated user with Spatie role `admin` |
| **Scoped Bearer Token** | `auth:sanctum`, `ability:store:read`, `throttle:store` | E-commerce feed (`/api/v1/store/*`) | Send `Authorization: Bearer <TOKEN>` |

---

## 3. External Integration Feeds (Exposed to Partner Systems)

Read-only JSON endpoints under `/api/integration/*` designed for real-time cross-system integration with **HR (Anika)**, **Ordering (Jade / Kasirku)**, and **Cashier / POS (Angel / Laracarte)**.

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/integration/sales-inventory` | Public (throttled) | All-in-one Sales & Inventory dashboard summary + HR staff activity |
| `GET` | `/api/integration/inventory` | Public (throttled) | Live stock availability (pizza + café ingredients + branch metadata) |
| `GET` | `/api/integration/daily-sales` | Public (throttled) | Daily sales logs (manual + synced Laracarte POS sales) |
| `GET` | `/api/integration/staff-activity` | Public (throttled) | Aggregated sales & stock activity grouped by HR `hr_employee_id` |

### 3.1 `GET /api/integration/sales-inventory`
Returns combined today/weekly sales totals, inventory health counts, staff activity breakdown, recent sales, recent stock-in/out logs, and low-stock alerts.

**Sample Response (`200 OK`):**
```json
{
  "status": "success",
  "system": "Lot's Pizza Sales & Inventory",
  "synced_at": "2026-12-03T13:20:14.096999Z",
  "summary": {
    "today_total_sales": 620,
    "today_cash_sales": 620,
    "today_ewallet_sales": 0,
    "today_transactions": 2,
    "today_pizzas_sold": 0,
    "week_total_sales": 81840,
    "total_daily_sales_logs": 7,
    "total_ingredients": 13,
    "low_stock_count": 2,
    "out_of_stock_count": 0,
    "pending_purchase_requests": 1,
    "total_stock_in_records": 2,
    "total_stock_out_records": 1
  },
  "staff_activity": [],
  "recent_daily_sales": [],
  "recent_stock_ins": [],
  "recent_stock_outs": [],
  "low_stock_ingredients": []
}
```

### 3.2 `GET /api/integration/inventory`
Returns all active central inventory items (both Pizzeria and Coffee/Café items) with branch metadata.

**Query Parameters:**
| Param | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `branch_id` | integer | No | Filter by branch ID (`1` = `BR-MAIN`); non-matching IDs return `data: []` |
| `category` | string | No | Filter by exact category (e.g. `Coffee / Café`, `Dairy`, `Baking`) |

**Sample Response (`200 OK`):**
```json
{
  "status": "success",
  "branch": {
    "id": 1,
    "code": "BR-MAIN",
    "name": "Main Store"
  },
  "count": 13,
  "synced_at": "2026-12-03T05:52:48.804787Z",
  "data": [
    {
      "id": 12,
      "name": "Signature Espresso Beans",
      "category": "Coffee / Café",
      "unit": "g",
      "current_stock": 5000,
      "minimum_stock": 1000,
      "stock_status": "in_stock",
      "stock_status_label": "In Stock",
      "is_low_stock": false,
      "supplier_name": "Local Food Supplier",
      "branch_id": 1,
      "branch_code": "BR-MAIN",
      "branch_name": "Main Store"
    },
    {
      "id": 13,
      "name": "Fresh Whole Milk",
      "category": "Coffee / Café",
      "unit": "ml",
      "current_stock": 10000,
      "minimum_stock": 2000,
      "stock_status": "in_stock",
      "stock_status_label": "In Stock",
      "is_low_stock": false,
      "supplier_name": "Dairy Farm Inc.",
      "branch_id": 1,
      "branch_code": "BR-MAIN",
      "branch_name": "Main Store"
    }
  ]
}
```
> `stock_status` values: `in_stock`, `low_stock`, `out_of_stock`.

### 3.3 `GET /api/integration/daily-sales`
Returns up to 100 latest daily sales records.

**Query Parameters:** `hr_employee_id` (int), `date_from` (`YYYY-MM-DD`), `date_to` (`YYYY-MM-DD`).

**Sample Response (`200 OK`):**
```json
{
  "status": "success",
  "count": 2,
  "synced_at": "2026-12-03T13:20:14Z",
  "data": [
    {
      "id": 7,
      "sale_date": "2026-12-03",
      "cash_sales": 316,
      "ewallet_sales": 0,
      "total_sales": 316,
      "transaction_count": 1,
      "pizzas_sold": 0,
      "hr_employee_id": null,
      "staff_on_duty": "Laracarte POS",
      "recorded_by": "Admin User",
      "notes": "Laracarte POS Tx #2 · cash · dine_in · Walk-in",
      "created_at": "2026-12-03T13:20:12.000000Z"
    }
  ]
}
```

### 3.4 `GET /api/integration/staff-activity`
Returns per-HR-employee activity metrics across Daily Sales, Stock-In, and Stock-Out.

**Query Parameters:** `hr_employee_id` (int, optional).

**Sample Response (`200 OK`):**
```json
{
  "status": "success",
  "count": 1,
  "synced_at": "2026-12-03T13:20:14Z",
  "data": [
    {
      "hr_employee_id": 24,
      "staff_on_duty": "Marchie Gabayno",
      "sales_shifts_logged": 1,
      "total_sales_handled": 3500,
      "total_transactions": 10,
      "total_pizzas_sold": 15,
      "stock_in_count": 0,
      "stock_out_count": 0,
      "last_activity_at": "2026-11-30T14:47:00.000000Z"
    }
  ]
}
```

---

## 4. Outbound Partner Integrations Consumed

| Partner | System | Endpoint Consumed | Auth | Purpose & Safety Controls |
| :--- | :--- | :--- | :--- | :--- |
| **Anika** | GleamHRM (HR) | `GET http://18.219.244.186/api/employees` | None | Populates live **Staff / Cashier on Duty** dropdowns via `/api/v1/pizza/hr-employees`; filters active/non-deleted staff and strips sensitive fields (`password`, `gross_salary`) |
| **Jade** | Kasirku (Ordering) | `GET https://52.62.97.124/api/v1/ordering/orders/completed` | Bearer Token (`integration:orders:completed`) | Recipe-based FEFO stock deduction from `BR-MAIN`; enforces historical cutoff (`id <= 6`), dry-run preview mode, and `UNIQUE(source_system, external_order_id)` idempotency |
| **Angel** | Laracarte (Cashier / POS) | `GET http://18.219.244.186:8080/api/v1/transactions` | Bearer Token (`tenant_id = 3`) | Syncs `paid` / `completed` POS transactions into `daily_sales_logs` (Cash vs. E-Wallet split) with zero inventory double-deduction and `UNIQUE('laracarte', transaction_id)` idempotency |

---

## 5. Authentication Endpoints (`/api/v1`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/sanctum/csrf-cookie` | Public | Issues `XSRF-TOKEN` cookie required before SPA mutations |
| `POST` | `/api/v1/login` | Public | Authenticates active user (`email`, `password`) and starts Sanctum session |
| `POST` | `/api/v1/register` | Public | Registers a new `employee` account (`name`, `email`, `password`, `password_confirmation`) |
| `GET` | `/api/v1/user` | Authenticated | Returns currently authenticated user profile, role, and branch |
| `POST` | `/api/v1/logout` | Authenticated | Destroys current session and rotates CSRF token |

**Sample `POST /api/v1/login` Request:**
```json
{
  "email": "admin@salescrm.test",
  "password": "password"
}
```

**Sample Response (`200 OK`):**
```json
{
  "data": {
    "id": 1,
    "name": "Admin User",
    "email": "admin@salescrm.test",
    "role": "admin",
    "branch_id": 1,
    "employee_id": 1
  }
}
```

---

## 6. Pizza & Café Sales & Inventory Endpoints (`/api/v1/pizza`)

All endpoints in this section require `auth:sanctum`. Endpoints marked **Admin** additionally require `role:admin`.

### 6.1 Dashboard & Live HR Staff Proxy

| Method | Endpoint | Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/dashboard` | All | Summary KPIs (today/week sales, low/out-of-stock, expiry counts, pending/approved PRs, recent stock-in/out) |
| `GET` | `/api/v1/pizza/hr-employees` | All | Live-synced active employee directory proxied and sanitized from Anika's HR API |

### 6.2 Ingredients & Batch Expiration

| Method | Endpoint | Role | Query / Request Body | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/ingredients` | All | `?search=`, `?category=` | List active ingredients with stock status |
| `GET` | `/api/v1/pizza/ingredients/low-stock` | All | — | List ingredients at or below `minimum_stock` |
| `GET` | `/api/v1/pizza/ingredients/expiration` | All | — | List active ingredient batches with `good` / `near_expiration` / `expired` status |
| `POST` | `/api/v1/pizza/ingredients` | **Admin** | `name*`, `category`, `unit*`, `current_stock*`, `minimum_stock*`, `supplier_id` | Create a new ingredient |
| `PUT` | `/api/v1/pizza/ingredients/{ingredient}` | **Admin** | Same optional fields + `is_active` | Update an ingredient |
| `DELETE` | `/api/v1/pizza/ingredients/{ingredient}` | **Admin** | — | Soft-deactivate ingredient (`is_active = false`) |

### 6.3 Suppliers

| Method | Endpoint | Role | Query / Request Body | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/suppliers` | All | `?search=` | List suppliers |
| `POST` | `/api/v1/pizza/suppliers` | **Admin** | `name*`, `contact_person`, `contact_number`, `email`, `address`, `is_active` | Create supplier |
| `PUT` | `/api/v1/pizza/suppliers/{supplier}` | **Admin** | Same optional fields | Update supplier |
| `DELETE` | `/api/v1/pizza/suppliers/{supplier}` | **Admin** | — | Soft-deactivate supplier |

### 6.4 Stock-In (Deliveries & Batch Creation)

| Method | Endpoint | Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/stock-in` | All | Paginated stock-in history (`?ingredient_id=`, `?date_from=`, `?date_to=`) |
| `POST` | `/api/v1/pizza/stock-in` | All | Records stock-in, creates an `IngredientBatch`, and increments `current_stock` atomically |

**Sample `POST /api/v1/pizza/stock-in` Request:**
```json
{
  "ingredient_id": 1,
  "supplier_id": 1,
  "quantity": 10,
  "expiration_date": "2026-12-20",
  "batch_number": "MCH-20261204",
  "hr_employee_id": 24,
  "staff_on_duty": "Marchie Gabayno",
  "notes": "Morning delivery"
}
```

### 6.5 Stock-Out (Kitchen Usage, Spoilage & FEFO Disposal)

| Method | Endpoint | Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/stock-out` | All | Paginated stock-out history (`?ingredient_id=`, `?reason=usage\|waste\|expired`, `?date_from=`, `?date_to=`) |
| `POST` | `/api/v1/pizza/stock-out` | All | Deducts stock atomically using **FEFO** (earliest expiration first) or a targeted `batch_id` |

**Sample `POST /api/v1/pizza/stock-out` Request:**
```json
{
  "ingredient_id": 1,
  "batch_id": null,
  "quantity": 2.5,
  "reason": "usage",
  "hr_employee_id": 24,
  "staff_on_duty": "Marchie Gabayno",
  "notes": "Lunch shift pizza prep"
}
```

### 6.6 Purchase Requests (Restock Workflow)

| Method | Endpoint | Role | Request Body | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/purchase-requests` | All | `?status=pending\|approved\|rejected\|fulfilled` | Paginated purchase requests |
| `POST` | `/api/v1/pizza/purchase-requests` | All | `supplier_id`, `notes`, `items*[{ ingredient_id*, quantity_requested*, notes }]` | Submit new purchase request (`pending`) |
| `POST` | `/api/v1/pizza/purchase-requests/{id}/approve` | **Admin** | — | Approve pending purchase request |
| `POST` | `/api/v1/pizza/purchase-requests/{id}/reject` | **Admin** | — | Reject pending purchase request |
| `POST` | `/api/v1/pizza/purchase-requests/{id}/fulfill` | All | `items[{ ingredient_id*, quantity_received*, batch_number, expiration_date, notes }]` | Receive delivery, auto-record Stock-In & batches, mark `fulfilled` |

### 6.7 Daily Sales Recording

| Method | Endpoint | Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/daily-sales` | All | Paginated daily sales logs + rolling today/7-day/30-day summary (`?date_from=`, `?date_to=`) |
| `POST` | `/api/v1/pizza/daily-sales` | All | Records closing Cash & E-Wallet tally with optional HR Cashier/Staff on Duty |
| `DELETE` | `/api/v1/pizza/daily-sales/{id}` | **Admin** | Deletes a daily sales record |

**Sample `POST /api/v1/pizza/daily-sales` Request:**
```json
{
  "sale_date": "2026-12-03",
  "cash_sales": 2500,
  "ewallet_sales": 1000,
  "transaction_count": 12,
  "pizzas_sold": 16,
  "hr_employee_id": 24,
  "staff_on_duty": "Marchie Gabayno",
  "notes": "Closing shift tally"
}
```

---

## 7. Admin Reports Endpoints (`/api/v1/pizza/reports`)

All report endpoints require `auth:sanctum` and `role:admin`.

| Method | Endpoint | Query Parameters | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/reports/inventory` | — | Full active ingredient inventory report |
| `GET` | `/api/v1/pizza/reports/low-stock` | — | Low-stock & out-of-stock ingredients report |
| `GET` | `/api/v1/pizza/reports/expiration` | — | Ingredient batch expiration monitoring report |
| `GET` | `/api/v1/pizza/reports/stock-in` | `?date_from=`, `?date_to=`, `?ingredient_id=` | Stock-in deliveries report |
| `GET` | `/api/v1/pizza/reports/stock-out` | `?date_from=`, `?date_to=`, `?ingredient_id=`, `?reason=` | Kitchen usage, waste & expired disposal report |
| `GET` | `/api/v1/pizza/reports/daily-sales` | `?date_from=`, `?date_to=` | Daily sales revenue breakdown (Cash, E-Wallet, Total, Staff on Duty) |

---

## 8. Admin External Sync Endpoints (Kasirku & Laracarte POS)

All external sync control endpoints require `auth:sanctum` and `role:admin`.

### 8.1 Kasirku Ordering Integration (Jade)

| Method | Endpoint | Request Body | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/kasirku/status` | — | Returns Kasirku config status, configured recipes, and recent `external_order_syncs` |
| `POST` | `/api/v1/pizza/kasirku/sync` | `{ "dry_run": true, "min_order_id": 6 }` | Runs dry-run preview (default) or live FEFO stock deduction (`dry_run: false`) |
| `POST` | `/api/v1/pizza/kasirku/recipes` | `{ "product_name": "...", "ingredient_id": 12, "quantity_per_unit": 18 }` | Create/update a Kasirku product → ingredient recipe mapping |
| `DELETE` | `/api/v1/pizza/kasirku/recipes/{id}` | — | Delete a recipe mapping |

**Equivalent CLI Command:**
```bash
php artisan kasirku:sync            # Safe dry-run preview (default)
php artisan kasirku:sync --live     # Apply live duplicate-safe FEFO deductions
```

### 8.2 Laracarte POS Integration (Angel)

| Method | Endpoint | Request Body | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/pizza/laracarte/status` | — | Returns Laracarte config status and recent synced POS transactions |
| `POST` | `/api/v1/pizza/laracarte/sync` | `{ "dry_run": true, "min_transaction_id": 0 }` | Runs dry-run preview (default) or live Daily Sales sync (`dry_run: false`) |

**Equivalent CLI Command:**
```bash
php artisan laracarte:sync          # Safe dry-run preview (default)
php artisan laracarte:sync --live   # Record synced POS transactions into daily_sales_logs
```

---

## 9. Admin User Management Endpoints (`/api/v1/users`)

All routes require `auth:sanctum` and `role:admin`.

| Method | Endpoint | Query / Request Body | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/users` | `?search=`, `?role=admin\|employee`, `?status=active\|inactive` | List users + role/status summary counts |
| `POST` | `/api/v1/users` | `name*`, `email*`, `password*` (min 8), `role*`, `branch_id`, `is_active` | Create a new user account |
| `PUT` | `/api/v1/users/{user}` | Optional `name`, `email`, `password`, `role`, `branch_id`, `is_active` | Update user (guards against demoting/deactivating self or last active admin) |
| `PATCH` | `/api/v1/users/{user}/toggle-active` | — | Activate or deactivate user (revokes tokens when deactivated) |
| `DELETE` | `/api/v1/users/{user}` | — | Permanently delete user (guards against self, last admin, or linked records) |

---

## 10. Core Catalog, POS, CRM, KPI & Store Feed Endpoints

Additional platform endpoints available under `/api/v1`:

| Module | Method | Endpoint | Auth / Ability |
| :--- | :--- | :--- | :--- |
| **Branches** | `GET` | `/api/v1/branches` | `auth:sanctum` |
| **Products** | `GET`, `POST` | `/api/v1/products` | `auth:sanctum` |
| **Products** | `GET`, `PUT`, `DELETE` | `/api/v1/products/{product}` | `auth:sanctum` |
| **POS Sales** | `GET`, `POST` | `/api/v1/sales` | `auth:sanctum` |
| **POS Sales** | `GET` | `/api/v1/sales/{sale}`, `/api/v1/sales/{sale}/invoice` | `auth:sanctum` |
| **Customers** | `GET`, `POST`, `GET` | `/api/v1/customers`, `/api/v1/customers/{customer}` | `auth:sanctum` |
| **CRM** | `GET` | `/api/v1/crm/lost-customers`, `/api/v1/crm/assignments` | `auth:sanctum` |
| **CRM** | `POST` | `/api/v1/crm/customers/{customer}/assign`, `/api/v1/crm/campaigns` | `auth:sanctum` |
| **KPI** | `GET` | `/api/v1/kpi/dashboard`, `/api/v1/kpi/employees/{employee}` | `auth:sanctum` |
| **E-Commerce Feed** | `GET` | `/api/v1/store/products`, `/api/v1/store/products/{sku}` | Bearer Token (`ability:store:read`) |

---

## 11. HTTP Status Codes & Error Responses

| Status Code | Meaning | Example Cause |
| :--- | :--- | :--- |
| `200 OK` | Request succeeded | Standard `GET`, `PUT`, `PATCH`, `DELETE`, or sync execution |
| `201 Created` | Resource created | Successful `POST` (`stock-in`, `stock-out`, `daily-sales`, `purchase-requests`, `users`, `recipes`) |
| `401 Unauthorized` | Unauthenticated | Missing/expired Sanctum session cookie or invalid Bearer token |
| `403 Forbidden` | Insufficient permissions | Non-admin user accessing a `role:admin` endpoint or missing token ability |
| `404 Not Found` | Resource missing | Invalid resource ID or route |
| `409 Conflict` | Business state conflict | Insufficient stock during POS checkout |
| `419 Page Expired` | CSRF mismatch | Expired `XSRF-TOKEN` cookie on SPA mutation |
| `422 Unprocessable Entity` | Validation error | Missing required field, invalid date, or insufficient ingredient stock on stock-out |
| `429 Too Many Requests` | Rate limit exceeded | Exceeded `throttle:api` or `throttle:store` limit |
| `502 Bad Gateway` | Upstream API error | External HR, Kasirku, or Laracarte API unreachable or returned non-2xx |

**Standard Error Body (`422` Example):**
```json
{
  "message": "Insufficient stock. Available: 2 kg.",
  "errors": {
    "quantity": [
      "Insufficient stock. Available: 2 kg."
    ]
  }
}
```

