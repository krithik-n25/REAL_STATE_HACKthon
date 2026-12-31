# CONTRACT.md – Aashray
### "A Little help, A better Life"

Aashray is an honest home-buying app built around a live 3D tower.
Buyers see real area and true price, book a flat with no double booking,
and pay only when the builder shows photo proof. Works in Gujarati, Hindi,
English, with a Senior Citizen Mode.

This file is the single source of truth. Never rename a field. Never change
this file silently – tell the team first.

---

## 0. Global rules
1. Field names: snake_case, exactly as written here.
2. Errors: always {"error": "message"} with the right status.
   Never {"detail": ...}.
   Status codes: 400 bad input · 401 not logged in · 403 wrong role/not yours ·
   404 not found · 409 conflict · 500 server error.
3. URLs start with /api/, plural nouns, no trailing slash.
4. Dates: ISO UTC strings ending in Z, e.g. "2026-12-30T11:20:00Z".
5. Money: integers in rupees (no paise, no decimals).
6. Booleans in JSON are true/false (SQLite stores 0/1; backend converts).
7. Enums: only the lowercase values listed in section 2.
8. Frontend calls the backend ONLY through src/api/api.js.
   The backend URL comes ONLY from VITE_API_URL.
9. Auth: header "Authorization: Bearer <token>". Token kept in
   sessionStorage key "aashray_token" (per tab, so 2 tabs = 2 users).

## 1. Ports + env
- Backend: http://localhost:5000   Frontend: http://localhost:5173
- CORS allows: http://localhost:5173 and http://127.0.0.1:5173

client/.env
  VITE_API_URL=http://localhost:5000
  VITE_USE_MOCK=true

server/.env   (never commit; commit server/.env.example)
  AASHRAY_DB, AASHRAY_UPLOADS   (optional, tests only: another database file and photo folder)
  JWT_SECRET=change-me-aashray
  AI_API_KEY=
  AI_MODEL=<Groq model name, e.g. openai/gpt-oss-120b>
  AI_API_KEY_FALLBACK=      (optional, used when the first key is refused, e.g. limit reached)
  AI_MODEL_FALLBACK=<a different Groq model, e.g. openai/gpt-oss-20b – limits are per model>
  SARVAM_API_KEY=           (voice in Ask Aashray; without it the mic says it is not available)

---

## 2. Enums
| Field | Allowed values |
|---|---|
| users.role | buyer · site_engineer · admin |
| units.status | available · on_hold · booked |
| units.facing | north · south · east · west |
| units.bhk | 1 · 2 · 3 |
| bookings.status | confirmed · cancelled |
| visit_needs items | wheelchair · pickup · gujarati_speaker · senior_assistance |
| milestones.status | pending · done |
| payment_demands.status (stored) | due · partially_paid · paid (10.6) |
| payment_demands.status (in JSON) | due · partially_paid · paid · overdue  (overdue = due AND due_date < now, computed on read) |
| site_visits.status | scheduled · checked_in |
| site_visits.slot | 10:00 · 12:00 · 15:00 · 17:00 (stored inside visit_at) |
| ai language | en · hi · gu |
| ai source | ai · fallback |

---

## 3. Database (SQLite, server/app/schema.sql) – all tables created in Phase 1

```sql
PRAGMA foreign_keys = ON;

-- Phase 2 (login) – created in Phase 1
CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('buyer','site_engineer','admin')),
  created_at    TEXT NOT NULL
);

-- Phase 1
CREATE TABLE projects (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  name             TEXT NOT NULL,
  location         TEXT NOT NULL,
  possession_date  TEXT NOT NULL,
  towers           TEXT NOT NULL,          -- "A,B"
  floors_per_tower INTEGER NOT NULL CHECK (floors_per_tower > 0),
  units_per_floor  INTEGER NOT NULL CHECK (units_per_floor > 0),
  built_floors     INTEGER NOT NULL DEFAULT 0   -- used by ghosted floors (Phase 4 NICE)
);

-- Phase 1 (status/hold used in Phase 3)
CREATE TABLE units (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id          INTEGER NOT NULL REFERENCES projects(id),
  tower               TEXT NOT NULL,
  floor               INTEGER NOT NULL CHECK (floor >= 0),   -- 0 = ground
  position            INTEGER NOT NULL CHECK (position BETWEEN 1 AND 4),
  unit_no             TEXT NOT NULL,                         -- "A-G01", "A-201"
  bhk                 INTEGER NOT NULL CHECK (bhk IN (1,2,3)),
  carpet_area         INTEGER NOT NULL CHECK (carpet_area > 0),   -- sq ft
  super_area          INTEGER NOT NULL CHECK (super_area >= carpet_area),
  base_price          INTEGER NOT NULL CHECK (base_price > 0),
  floor_rise_charge   INTEGER NOT NULL DEFAULT 0,
  parking_charge      INTEGER NOT NULL DEFAULT 0,
  maintenance_deposit INTEGER NOT NULL DEFAULT 0,
  facing              TEXT NOT NULL CHECK (facing IN ('north','south','east','west')),
  near_lift           INTEGER NOT NULL DEFAULT 0 CHECK (near_lift IN (0,1)),
  has_ramp            INTEGER NOT NULL DEFAULT 0 CHECK (has_ramp IN (0,1)),
  senior_friendly     INTEGER NOT NULL DEFAULT 0 CHECK (senior_friendly IN (0,1)),
  status              TEXT NOT NULL DEFAULT 'available'
                      CHECK (status IN ('available','on_hold','booked')),
  hold_until          TEXT,
  held_by             INTEGER REFERENCES users(id),
  UNIQUE (project_id, unit_no)
);

-- Phase 3
CREATE TABLE bookings (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  unit_id       INTEGER NOT NULL UNIQUE REFERENCES units(id),  -- THE no-double-booking rule
  buyer_id      INTEGER NOT NULL REFERENCES users(id),
  buyer_name    TEXT NOT NULL,
  phone         TEXT NOT NULL,
  co_owner_name TEXT,
  token_amount  INTEGER NOT NULL CHECK (token_amount > 0),
  visit_needs   TEXT NOT NULL DEFAULT '[]',     -- JSON array string
  status        TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
  booked_at     TEXT NOT NULL
);

-- Phase 3
CREATE TABLE milestones (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id   INTEGER NOT NULL REFERENCES projects(id),
  seq          INTEGER NOT NULL,
  name         TEXT NOT NULL,
  percent_due  INTEGER NOT NULL CHECK (percent_due BETWEEN 0 AND 100),
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done')),
  proof_url    TEXT,
  completed_by INTEGER REFERENCES users(id),
  completed_at TEXT
);

-- Phase 3
CREATE TABLE payment_demands (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id   INTEGER NOT NULL REFERENCES bookings(id),
  milestone_id INTEGER NOT NULL REFERENCES milestones(id),
  amount       INTEGER NOT NULL CHECK (amount > 0),
  due_date     TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due','paid')),
  created_at   TEXT NOT NULL,
  paid_at      TEXT,
  UNIQUE (booking_id, milestone_id)
);

-- Phase 4 (NICE)
CREATE TABLE site_visits (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  buyer_id      INTEGER NOT NULL REFERENCES users(id),
  unit_id       INTEGER REFERENCES units(id),
  visit_at      TEXT NOT NULL,
  visit_needs   TEXT NOT NULL DEFAULT '[]',
  otp           TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','checked_in')),
  checked_in_at TEXT,
  created_at    TEXT NOT NULL
);
```

### Seed rules (server/app/seed.py – resets everything)
- Project 1: "Aashray Residency", "Gota, Ahmedabad", possession "2028-06-30T00:00:00Z",
  towers "A,B", 8 floors, 4 units per floor, built_floors 5.
- unit_no: floor 0 → "A-G01".."A-G04"; floor n → "A-n01".."A-n04".
- Position → type: 1 = 2BHK north near_lift · 2 = 2BHK south near_lift ·
  3 = 1BHK west · 4 = 3BHK east.
- 1BHK: carpet 520, super 730, base 2800000, parking 150000
  2BHK: carpet 780, super 1090, base 4500000, parking 250000
  3BHK: carpet 1150, super 1600, base 6800000, parking 350000
- floor_rise_charge = floor × 20000 · maintenance_deposit = 60000
- has_ramp = 1 on floor 0 · senior_friendly = 1 if floor ≤ 2 AND near_lift = 1
- ~10 flats booked (bookings for Arjun + an offline buyer), all others available.
- Users (password for all: demo123 – test values only):
  | name | email | role |
  |---|---|---|
  | Riya Patel | riya@aashray.in | buyer (no booking – used in live demo) |
  | Arjun Shah | arjun@aashray.in | buyer (has 1 booking) |
  | Ramesh Mehta | engineer@aashray.in | site_engineer |
  | Kavita Desai | admin@aashray.in | admin |
  (+ "Offline Buyer", offline@aashray.in, buyer, owns the other seeded bookings)
- Milestones (project 1):
  | seq | name | percent_due | status |
  |---|---|---|---|
  | 1 | Booking & agreement | 10 | done (proof photo) |
  | 2 | Foundation complete | 15 | done (proof photo) |
  | 3 | 5th slab complete | 15 | pending ← live demo |
  | 4 | Top slab complete | 20 | pending |
  | 5 | Finishing & plaster | 25 | pending |
  | 6 | Possession | 15 | pending |
- Arjun's booking has a paid demand for milestone 2 (10.6).
- Seed copies server/seed_photos/*.jpg into server/uploads/seed/
  and sets proof_url to "/uploads/seed/<file>.jpg".

### Price rule (ONE function: server/app/pricing.py)
```
agreement_value  = base_price + floor_rise_charge + parking_charge
gst              = round(5%   × (base_price + floor_rise_charge))
stamp_duty       = round(4.9% × agreement_value)
registration_fee = round(1%   × agreement_value)
total_price      = agreement_value + gst + stamp_duty + registration_fee + maintenance_deposit
price_per_carpet_sqft = round(total_price / carpet_area)
price_per_super_sqft  = round(total_price / super_area)
```
Rates live in server/app/config.py (demo values).

---

## 4. Data shapes (exact JSON)

### Unit (list item)
```json
{
  "id": 9, "project_id": 1, "tower": "A", "floor": 2, "position": 1,
  "unit_no": "A-201", "bhk": 2, "carpet_area": 780, "super_area": 1090,
  "facing": "north", "near_lift": true, "has_ramp": false, "senior_friendly": true,
  "status": "available", "hold_until": null, "total_price": 5359610
}
```

### PriceBreakdown
```json
{
  "base_price": 4500000, "floor_rise_charge": 40000, "parking_charge": 250000,
  "gst": 227000, "stamp_duty": 234710, "registration_fee": 47900,
  "maintenance_deposit": 60000, "total_price": 5359610,
  "price_per_carpet_sqft": 6871, "price_per_super_sqft": 4917,
  "rates": { "gst_percent": 5, "stamp_duty_percent": 4.9, "registration_percent": 1 }
}
```

### Project
```json
{
  "id": 1, "name": "Aashray Residency", "location": "Gota, Ahmedabad",
  "possession_date": "2028-06-30T00:00:00Z", "towers": ["A", "B"],
  "floors_per_tower": 8, "units_per_floor": 4, "built_floors": 5
}
```

### User
```json
{ "id": 1, "name": "Riya Patel", "email": "riya@aashray.in", "role": "buyer" }
```

### SearchFilters (every field optional / can be null)
```json
{
  "bhk": 2, "min_price": null, "max_price": 5500000,
  "floor_min": null, "floor_max": 2, "facing": null,
  "senior_friendly": true, "available_only": true
}
```
(min_price / max_price compare against total_price – the honest price.)

### Booking
```json
{
  "id": 12, "unit_id": 9, "unit_no": "A-201", "buyer_id": 1,
  "buyer_name": "Riya Patel", "phone": "9876543210", "co_owner_name": "Meena Patel",
  "token_amount": 200000, "visit_needs": ["wheelchair"],
  "status": "confirmed", "booked_at": "2026-12-30T11:20:00Z"
}
```

### Milestone
```json
{
  "id": 3, "project_id": 1, "seq": 3, "name": "5th slab complete",
  "percent_due": 15, "status": "pending", "proof_url": null, "completed_at": null
}
```

### PaymentDemand
```json
{
  "id": 4, "booking_id": 12, "milestone_id": 3, "milestone_name": "5th slab complete",
  "amount": 803942, "due_date": "2027-01-20T00:00:00Z", "status": "due",
  "proof_url": "/uploads/m3_1767093600.jpg",
  "created_at": "2026-12-30T12:10:00Z", "paid_at": null
}
```
amount = round(property_cost × percent_due / 100) since Phase 5-B; more fields in 10.6.
proof_url is a path; frontend shows it as VITE_API_URL + proof_url.

### MyBooking
```json
{
  "booking": { "...Booking" : "..." },
  "unit": { "...Unit": "..." },
  "demands": [ { "...PaymentDemand": "..." } ],
  "summary": { "total_price": 5359610, "paid_amount": 200000, "pending_amount": 803942 }
}
```
paid_amount = token_amount + sum of paid demands.
pending_amount = sum of due + overdue demands.
If the buyer has no booking: {"booking": null, "unit": null, "demands": [], "summary": null}

### AIAnswer
```json
{
  "question": "2BHK ground floor 45 lakh ni andar?",
  "language": "gu",
  "filters": { "...SearchFilters": "..." },
  "unit_ids": [1, 2],
  "count": 2,
  "reply": "તમારા બજેટમાં 2 ફ્લેટ મળ્યા: A-G01 અને A-G02.",
  "source": "ai"
}
```

### SiteVisit (Phase 4 NICE)
```json
{
  "id": 1, "buyer_id": 1, "buyer_name": "Riya Patel", "unit_id": 9, "unit_no": "A-201",
  "visit_at": "2027-01-05T10:00:00Z", "visit_needs": ["senior_assistance"],
  "otp": "4821", "status": "scheduled", "checked_in_at": null
}
```
(otp is only returned to the buyer who booked it and to admin.)

### AdminSummary (Phase 4 NICE)
```json
{
  "total_units": 64, "available_units": 32, "under_construction_units": 20,
  "on_hold_units": 1, "booked_units": 11,
  "total_collected": 4120000, "total_pending": 1650000, "pending_proofs": 4
}
```

---

## 5. API endpoints

Role: P = public · B = buyer · E = site_engineer · A = admin
Every protected route: no/invalid token → 401 {"error": "Please log in"}
Wrong role → 403 {"error": "You are not allowed to do this"}

### Phase 1
| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | /api/health | P | – | 200 {"status": "ok"} | – |
| GET | /api/projects/{project_id} | P | – | 200 Project | 404 "Project not found" |
| GET | /api/units | P | – | 200 {"units": [Unit, ...]} (all 64, sorted by tower, floor, position) | – |
| GET | /api/units/{unit_id} | P | – | 200 {"unit": Unit, "price_breakdown": PriceBreakdown} | 404 "Flat not found" |

Before returning units, the backend frees expired holds
(status on_hold AND hold_until < now → available, hold cleared).

### Phase 2
| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/auth/login | P | {"email": "riya@aashray.in", "password": "demo123"} | 200 {"token": "<jwt>", "user": User} | 400 "Email and password are required" · 401 "Wrong email or password" |
| GET | /api/auth/me | B/E/A | – | 200 {"user": User} | 401 "Please log in" |
| POST | /api/units/search | P | SearchFilters | 200 {"unit_ids": [9, 10], "count": 2} | 400 "bhk must be 1, 2 or 3" · 400 "facing must be north, south, east or west" · 400 "max_price must be more than min_price" |

JWT payload: {"user_id": 1, "role": "buyer", "exp": now + 8 hours}, HS256, JWT_SECRET.

### Phase 3
| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/units/{unit_id}/hold | B | – | 200 {"unit_id": 9, "status": "on_hold", "hold_until": "2026-12-30T11:35:00Z"} (same buyer again → same hold returned) | 404 "Flat not found" · 409 "This flat is already booked" · 409 "This flat is on hold by another buyer. Try again in a few minutes" |
| DELETE | /api/units/{unit_id}/hold | B | – | 200 {"unit_id": 9, "status": "available", "hold_until": null} | 404 "Flat not found" · 403 "You do not hold this flat" |
| POST | /api/bookings | B | {"unit_id": 9, "buyer_name": "Riya Patel", "phone": "9876543210", "co_owner_name": "Meena Patel", "token_amount": 200000, "visit_needs": ["wheelchair"]} | 201 Booking | 400 "buyer_name is required" · 400 "phone must be 10 digits" · 400 "token_amount must be more than 0" · 400 "Token amount cannot be more than 10% of the flat price (RERA rule)" · 400 "Your hold has expired. Please hold the flat again" · 403 "Hold this flat first" · 404 "Flat not found" · 409 "This flat is already booked" |
| GET | /api/bookings/mine | B | – | 200 MyBooking (latest booking of this buyer) | – |
| GET | /api/bookings | A | – | 200 {"bookings": [Booking, ...]} newest first | – |
| GET | /api/milestones | P | – | 200 {"milestones": [Milestone, ...]} sorted by seq | – |
| POST | /api/milestones/{milestone_id}/proof | E | multipart form, field "photo" (jpg/png) | 200 Milestone (status "done", proof_url set) | 400 "Photo proof is required" · 400 "Only JPG or PNG photos are allowed" · 404 "Milestone not found" · 409 "This milestone is already done" |
| POST | /api/payment-demands | A | {"booking_id": 12, "milestone_id": 3, "due_date": "2027-01-20T00:00:00Z"} | 201 PaymentDemand | 400 "due_date is required" · 400 "Cannot raise a demand: this milestone has no photo proof yet" · 404 "Booking not found" · 404 "Milestone not found" · 409 "A demand for this milestone already exists for this booking" |
| ~~PATCH~~ removed in 10.6 | /api/payment-demands/{demand_id}/pay | B | – | 200 PaymentDemand (status "paid", paid_at set) | 403 "This is not your payment" · 404 "Payment demand not found" · 409 "This demand is already paid" |

Booking logic (must explain to judges):
BEGIN IMMEDIATE transaction → check hold belongs to this buyer and is not expired →
INSERT booking (UNIQUE unit_id) → UPDATE unit status = 'booked', clear hold → COMMIT.
If the INSERT fails because of UNIQUE → rollback → 409 "This flat is already booked".

### Phase 4
| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/ai/ask | P | {"question": "2BHK ground floor 45 lakh ni andar?"} | 200 AIAnswer | 400 "question is required" · 400 "question is too long (max 300 characters)" |
| POST | /api/site-visits (NICE) | B | {"unit_id": 9, "visit_at": "2027-01-05T10:00:00Z", "visit_needs": ["senior_assistance"]} | 201 SiteVisit (4-digit otp) | 400 "visit_at must be in the future" · 400 "slot must be 10:00, 12:00, 15:00 or 17:00" · 404 "Flat not found" |
| GET | /api/site-visits (NICE) | B/A | – | 200 {"site_visits": [SiteVisit, ...]} (buyer: own only, admin: all) | – |
| POST | /api/site-visits/{visit_id}/check-in (NICE) | A | {"otp": "4821"} | 200 SiteVisit (status "checked_in") | 400 "Wrong OTP" · 404 "Visit not found" · 409 "This visit is already checked in" |
| GET | /api/admin/summary (NICE) | A | – | 200 AdminSummary | – |

AI logic: (1) LLM → strict SearchFilters JSON + language (timeout 8 s)
(2) validate JSON → run the SAME search function as /api/units/search
(3) LLM writes a 1–2 line reply in that language using ONLY the returned unit_no + total_price.
If no key / timeout / bad JSON → rule-based parser (bhk, "lakh", "ground", "senior", facing words),
source = "fallback". AI never returns 500 and never invents flats.

---

## 6. api.js functions (client/src/api/api.js – full file built in F1)
Mock mode: VITE_USE_MOCK=true → return mockData after a 300 ms delay.
Real mode: fetch VITE_API_URL + path, add Bearer token if present,
on non-2xx throw new Error(body.error).

| Function | Input | Output | Endpoint | Phase |
|---|---|---|---|---|
| getHealth() | – | {status} | GET /api/health | 1 |
| getProject(projectId) | number | Project | GET /api/projects/{id} | 1 |
| getUnits() | – | Unit[] (returns data.units) | GET /api/units | 1 |
| getUnit(unitId) | number | {unit, price_breakdown} | GET /api/units/{id} | 1 |
| login(email, password) | strings | {token, user} (also saves token to sessionStorage) | POST /api/auth/login | 2 |
| logout() | – | void (removes token, no API call) | – | 2 |
| getMe() | – | User (returns data.user) | GET /api/auth/me | 2 |
| searchUnits(filters) | SearchFilters | {unit_ids, count} | POST /api/units/search | 2 |
| holdUnit(unitId) | number | {unit_id, status, hold_until} | POST /api/units/{id}/hold | 3 |
| releaseHold(unitId) | number | {unit_id, status, hold_until} | DELETE /api/units/{id}/hold | 3 |
| createBooking(data) | booking body | Booking | POST /api/bookings | 3 |
| getMyBooking() | – | MyBooking | GET /api/bookings/mine | 3 |
| getAllBookings() | – | Booking[] (returns data.bookings) | GET /api/bookings | 3 |
| getMilestones() | – | Milestone[] (returns data.milestones) | GET /api/milestones | 3 |
| uploadMilestoneProof(milestoneId, file) | number, File | Milestone (FormData, field "photo") | POST /api/milestones/{id}/proof | 3 |
| createPaymentDemand(data) | {booking_id, milestone_id, due_date} | PaymentDemand | POST /api/payment-demands | 3 |
| ~~payDemand(demandId)~~ removed in 10.6 | number | PaymentDemand | PATCH /api/payment-demands/{id}/pay | 3 |
| askAI(question) | string | AIAnswer | POST /api/ai/ask | 4 |
| createSiteVisit(data) | visit body | SiteVisit | POST /api/site-visits | 4 NICE |
| getSiteVisits() | – | SiteVisit[] (returns data.site_visits) | GET /api/site-visits | 4 NICE |
| checkInVisit(visitId, otp) | number, string | SiteVisit | POST /api/site-visits/{id}/check-in | 4 NICE |
| getAdminSummary() | – | AdminSummary | GET /api/admin/summary | 4 NICE |
| fileUrl(path) | string | full URL (VITE_API_URL + path) | helper | 1 |

Live 3D: TowerPage calls getUnits() every 4 seconds (polling) so colours update in all tabs.

---

## 7. Shared file owners
| File | Owner |
|---|---|
| CONTRACT.md, README.md, .gitignore | Backend person |
| client/src/api/api.js, client/src/api/mockData.js | Frontend person |
| client/src/styles/theme.css | Frontend person |
| server/app/schema.sql, server/app/main.py, server/app/pricing.py | Backend person |
---
## 8. Contract additions – Phase 2 (agreed 30 Dec, 10:40)

### 8.1 Role access (strict)
| Role | Pages | Lands on after login |
|---|---|---|
| guest | / (Explore), /login | – |
| buyer | /, /book/:unitId, /my-payments | / |
| site_engineer | /, /engineer | /engineer |
| admin | /, /admin, /admin/add-building | /admin |
- Navbar shows ONLY the links of the logged-in role. To change role → Logout first.
- Wrong page → redirect to own landing page + toast "You don't have access to this page".
- Backend checks the role on every protected API (frontend hiding is not enough).
- Login page = email + password only (no demo buttons). Demo accounts live in README.
- New error: expired token → 401 {"error": "Your session has expired. Please log in again"}

### 8.2 Projects – any builder can add a building
Limits (no schema change): towers 1–4 · floors_per_tower 1–20 · units_per_floor 1–4.

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | /api/projects | P | – | 200 {"projects": [Project, ...]} sorted by id | – |
| POST | /api/projects | A | ProjectCreate | 201 {"project": Project, "units_created": 90} | 400 "name is required" · 400 "location is required" · 400 "towers must have 1 to 4 names" · 400 "floors_per_tower must be 1 to 20" · 400 "units_per_floor must be 1 to 4" · 400 "unit_types must have one entry for each position from 1 to units_per_floor" · 400 "carpet_area cannot be more than super_area" · 400 "bhk must be 1, 2 or 3" · 400 "facing must be north, south, east or west" · 409 "A project with this name already exists" |

ProjectCreate:
```json
{
  "name": "Shanti Heights", "location": "Bopal, Ahmedabad",
  "possession_date": "2028-12-31T00:00:00Z",
  "towers": ["A", "B", "C"], "floors_per_tower": 10, "units_per_floor": 3,
  "built_floors": 0, "floor_rise_per_floor": 20000, "maintenance_deposit": 60000,
  "unit_types": [
    {"position": 1, "bhk": 2, "carpet_area": 800, "super_area": 1120, "base_price": 4800000, "parking_charge": 250000, "facing": "north", "near_lift": true},
    {"position": 2, "bhk": 3, "carpet_area": 1150, "super_area": 1600, "base_price": 6900000, "parking_charge": 350000, "facing": "east", "near_lift": false},
    {"position": 3, "bhk": 1, "carpet_area": 520, "super_area": 730, "base_price": 2900000, "parking_charge": 150000, "facing": "west", "near_lift": true}
  ]
}
```
Unit generation (same rules as the seed): every tower × floor (0..floors-1) × position →
unit_no "A-G01" / "A-301", floor_rise_charge = floor × floor_rise_per_floor,
has_ramp = floor 0, senior_friendly = floor ≤ 2 AND near_lift, status "available".
All inserts in ONE transaction.

### 8.3 Changed (backward compatible)
- GET /api/units?project_id=2 – optional; default project_id = 1.
- POST /api/units/search – SearchFilters gets optional "project_id" (default 1).

### 8.4 api.js additions
| Function | Input | Output | Endpoint |
|---|---|---|---|
| getProjects() | – | Project[] (data.projects) | GET /api/projects |
| createProject(data) | ProjectCreate | {project, units_created} | POST /api/projects |
| getUnits(projectId = 1) | number | Unit[] | GET /api/units?project_id= |

### 8.5 Rounding (both sides)
round = round-half-UP everywhere (int(x + 0.5)). Example: 803941.5 → 803942.    

### 8.6 Role-locked login (replaces 8.1 login rules)
- Login page "/login" = 3 role cards: Buyer · Site Engineer · Admin + "Continue as guest".
- Each card opens its own form: /login/buyer · /login/engineer · /login/admin
  (URL "engineer" = role "site_engineer").
- An account can ONLY log in through its own role's form. Admin credentials on the Buyer
  form (or any other mix) are rejected by the BACKEND.
- POST /api/auth/login body now REQUIRES role:
  {"email": "riya@aashray.in", "password": "demo123", "role": "buyer"}
  Success 200 {"token": "<jwt>", "user": User}
  Errors:
  - 400 "Email and password are required"
  - 400 "Choose your role to log in"            (role missing)
  - 400 "role must be buyer, site_engineer or admin"
  - 401 "Wrong email, password or role"         (wrong password OR account belongs to another role –
                                                  same message, so nobody can find other roles' accounts)
- api.js: login(email, password, role)   ← changed signature (3rd argument required)
- One account per role in the seed (each with its own password):
  | Role | Email | Password |
  |---|---|---|
  | buyer | riya@aashray.in | buyer@123 |
  | buyer | arjun@aashray.in | buyer@123 |
  | site_engineer | engineer@aashray.in | engineer@123 |
  | admin | admin@aashray.in | admin@123 |
  | buyer | offline@aashray.in | buyer@123 |
  (Passwords are demo values only – never real ones.)
- What each role can do (backend-enforced):
  | Role | Can | Cannot |
  |---|---|---|
  | buyer | browse 3D, filters, AI, hold/book flats, own payments | add/edit flats or buildings, upload proof, raise demands, see others' bookings |
  | site_engineer | browse 3D (view only), upload milestone proof | book, add flats/buildings, raise demands, see payments |
  | admin | browse 3D (view only), add buildings/flats, see all bookings, raise demands | book a flat, upload proof (engineer's job) |
### 8.7 Contract additions – Phase 3 (agreed 30 Dec, 11:20)
Milestones work per project (needed because admins can add buildings):
- GET /api/milestones?project_id=2 – optional, default 1.
- POST /api/projects now also creates the 6 standard milestones for the new project
  (same names + percent as the seed table, all "pending", no proof).
- POST /api/payment-demands extra error:
  400 "This milestone belongs to another project"
- POST /api/bookings extra error:
  400 "visit_needs has an unknown value"
- POST /api/milestones/{id}/proof extra error:
  400 "Photo must be smaller than 5 MB"
- POST /api/payment-demands extra error:
  400 "due_date must be a date like 2027-01-20T00:00:00Z"

New endpoint (admin sees demands of one booking):
| Method | URL | Role | Success | Errors |
|---|---|---|---|---|
| GET | /api/payment-demands?booking_id=12 | A | 200 {"payment_demands": [PaymentDemand, ...]} sorted by milestone seq | 400 "booking_id is required" · 404 "Booking not found" |

api.js additions:
| Function | Input | Output | Endpoint |
|---|---|---|---|
| getMilestones(projectId = 1) | number | Milestone[] | GET /api/milestones?project_id= (changed: optional arg) |
| getPaymentDemands(bookingId) | number | PaymentDemand[] (data.payment_demands) | GET /api/payment-demands?booking_id= |

Admin booking list item = Booking + "project_id" (so the admin can load that project's milestones):
{"id": 12, "unit_id": 9, "unit_no": "A-201", "project_id": 1, "buyer_id": 1, ...rest of Booking}
### 8.8 Contract additions – Phase 4 (agreed 30 Dec, 11:45)
AI assistant:
- POST /api/ai/ask body: {"question": "2BHK ground floor 45 lakh ni andar?", "project_id": 1}
  (project_id optional, default 1). Response = AIAnswer (section 4), unchanged shape.
- The LLM ONLY turns the question into SearchFilters + language. The "reply" text is built by the
  BACKEND from database rows (template per language) – so the AI can never invent a flat or a price.
- reply lists up to 5 unit_nos with their total price in lakh, then "and N more".
- No match → reply "No flats match. Try a bigger budget or another BHK." (in the same language).
- source: "ai" when the LLM parsed it, "fallback" when the keyword parser did.
- api.js: askAI(question, projectId = 1)   ← optional 2nd argument added

Admin summary:
- GET /api/admin/summary?project_id= (admin, optional, default 1) → AdminSummary for that project.

Site visits:
- visit_at time part must be one of the slots (10:00, 12:00, 15:00, 17:00), e.g. "2027-01-05T10:00:00Z".
  (We treat the time as the site's local slot label for the demo.)
- Only the buyer who booked the visit and admins see its otp.

Ghost floors:
- Floors with floor >= project.built_floors are drawn as "under construction" (transparent) in 3D.
- Counting (live status, flat types, admin summary): an "available" flat with floor >= built_floors is
  counted as "under construction", not "available". Held and booked flats keep their own status.
- AdminSummary has a new field "under_construction_units".
  available + under_construction + on_hold + booked = total_units.
- units.status and the booking rules do not change.
---
## 9. Phase 5-A additions (30 Dec) – India map, company, unique buildings, floor plans

Aashray is one company with buildings across India. This section adds to sections 3–6 and wins where they differ.

### 9.1 Database
New table `companies` (one row, id 1):
id · name (required) · tagline · about · headquarters · logo_url · founded_year · created_at

New columns in `projects`:
| Column | Type | Default |
|---|---|---|
| company_id | INTEGER → companies(id) | 1 |
| city, state, locality | TEXT | '' |
| lat, lng | REAL | null |
| style | courtyard · modern_glass · brick_classic · slim_tower | courtyard |
| primary_color (walls) | TEXT hex | #F3E6D3 |
| secondary_color (trims / balconies) | TEXT hex | #8B5E3C |
| roof_color | TEXT hex | #B5543A |
| photo_url | TEXT | null |

New table `floor_plans` (one row per BHK in each building, UNIQUE (project_id, bhk)):
id · project_id · bhk (1 · 2 · 3) · image_url · rooms (JSON array string) · created_at

Changed limit: units.position 1–8, so units_per_floor is 1–8 (was 1–4 in 8.2).

### 9.2 JSON shapes
Company:
```json
{
  "id": 1, "name": "Aashray", "tagline": "A Little help, A better Life",
  "about": "Aashray builds honest homes across India – real area, true price, proof before payment.",
  "headquarters": "Ahmedabad, Gujarat", "logo_url": null, "founded_year": null,
  "created_at": "2026-12-30T12:00:00Z"
}
```
Project = section 4 Project plus:
```json
{
  "company_id": 1, "city": "Ahmedabad", "state": "Gujarat", "locality": "Gota",
  "lat": 23.1036, "lng": 72.541, "style": "courtyard",
  "primary_color": "#F3E6D3", "secondary_color": "#8B5E3C", "roof_color": "#B5543A",
  "photo_url": null,
  "stats": { "total_units": 64, "available_units": 33, "starting_price": 3324050 }
}
```
- stats.available_units follows 8.8: a free flat on an unbuilt floor is not counted as available.
- stats.starting_price = lowest total_price of all flats that can still be booked (status "available",
  any floor). null when nothing is left.

FloorPlan:
```json
{
  "id": 2, "project_id": 1, "bhk": 2, "image_url": null,
  "rooms": [ { "name": "Living", "length_ft": 16, "width_ft": 12 }, { "name": "Kitchen", "length_ft": 10, "width_ft": 8 } ],
  "created_at": "2026-12-30T12:00:00Z"
}
```

### 9.3 Endpoints
"Photo errors" = the three from Phase 3: 400 "Photo proof is required" · 400 "Only JPG or PNG photos are allowed" ·
400 "Photo must be smaller than 5 MB".
"Look errors" = 400 "style must be courtyard, modern_glass, brick_classic or slim_tower" ·
400 "Colours must be hex like #A1B2C3" · 400 "built_floors must be 0 to floors_per_tower".

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| GET | /api/company | P | – | 200 Company | 404 "Company not found" |
| PUT | /api/company | A | {name, tagline, about, headquarters, founded_year} | 200 Company | 400 "name is required" |
| POST | /api/company/logo | A | multipart "photo" | 200 Company | photo errors |
| GET | /api/projects | P | – | 200 {"projects": [Project, ...]} sorted by id | – |
| POST | /api/projects | A | ProjectCreate (8.2) + city, state, locality, lat, lng, style, primary_color, secondary_color, roof_color | 201 {"project": Project, "units_created": 90} | 8.2 errors · 400 "city is required" · 400 "Pick the building location on the map" (lat/lng missing or outside lat 6–37, lng 68–98) · look errors · 400 "units_per_floor must be 1 to 8" |
| PATCH | /api/projects/{id} | A | any of style, primary_color, secondary_color, roof_color, built_floors | 200 Project | look errors · 404 "Project not found" |
| POST | /api/projects/{id}/photo | A | multipart "photo" | 200 Project (photo_url set) | photo errors · 404 "Project not found" |
| GET | /api/projects/{id}/floor-plans | P | – | 200 {"floor_plans": [FloorPlan, ...]} sorted by bhk | 404 "Project not found" |
| POST | /api/projects/{id}/floor-plans | A | multipart: bhk, rooms (JSON string), image (optional) | 201 FloorPlan | 400 "bhk must be 1, 2 or 3" · 400 "Add at least 2 rooms" · 400 "Each room needs a name, length_ft and width_ft (1–60)" · photo errors (when an image is sent) · 404 "Project not found" |

- Style and colours left out of POST /api/projects get the defaults of 9.1. Colours are stored in capitals.
- PUT /api/company replaces every text field: one that is left out becomes null (logo_url is not touched).
- Saving a floor plan replaces the plan of that BHK. Without a new image, the old image stays.
- A building added by an admin has no floor plans until they are saved.

### 9.4 api.js additions
| Function | Input | Output | Endpoint |
|---|---|---|---|
| getCompany() | – | Company | GET /api/company |
| updateCompany(data) | company body | Company | PUT /api/company |
| uploadCompanyLogo(file) | File | Company | POST /api/company/logo |
| updateProject(id, data) | number, look body | Project | PATCH /api/projects/{id} |
| uploadProjectPhoto(id, file) | number, File | Project | POST /api/projects/{id}/photo |
| getFloorPlans(projectId) | number | FloorPlan[] (data.floor_plans) | GET /api/projects/{id}/floor-plans |
| saveFloorPlan(projectId, bhk, rooms, file) | number, number, Room[], File or null | FloorPlan | POST /api/projects/{id}/floor-plans |

### 9.5 Seed
6 buildings, 40 bookings. Building 1 is unchanged (same ids, unit_nos and prices; A-201 = id 9, total 5359610).
| id | Name | Location | lat, lng | Style | Towers × floors × flats |
|---|---|---|---|---|---|
| 1 | Aashray Residency | Gota, Ahmedabad, Gujarat | 23.1036, 72.5410 | courtyard | 2 × 8 × 4 |
| 2 | Aashray Apartments | Powai, Mumbai, Maharashtra | 19.1176, 72.9060 | modern_glass | 2 × 14 × 4 |
| 3 | Aashray Heights | Hinjewadi, Pune, Maharashtra | 18.5913, 73.7389 | slim_tower | 1 × 18 × 4 |
| 4 | Aashray Greens | Whitefield, Bengaluru, Karnataka | 12.9698, 77.7500 | brick_classic | 3 × 6 × 4 |
| 5 | Aashray Towers | Gachibowli, Hyderabad, Telangana | 17.4401, 78.3489 | modern_glass | 2 × 12 × 6 |
| 6 | Aashray Enclave | Sector 65, Gurugram, Haryana | 28.4089, 77.0727 | courtyard | 2 × 10 × 4 |
Every building has the 6 standard milestones (the number already done matches its built floors) and default
floor plans for 1, 2 and 3 BHK.

### 9.6 Honesty rule
We never say that AI turns a photo into a 3D model. The UI text is:
"3D generated from your building's photo colours and the style you choose".

How the 3D uses this data (frontend only, no extra API):
- style picks the building design; a building without style or colours is drawn as "courtyard" in the Aashray colours.
- primary_color = walls, secondary_color = trims / glass tint, roof_color = roof. Status colours stay on the glass and balcony of each flat.
- Flat interiors are drawn from FloorPlan.rooms for the flat's bhk. Room areas are exact; the shape is adjusted a little so the rooms fit together.
- Even unit.position = mirrored layout. Window view: "Garden view" on floors 0–2, "City view" from floor 3.
- Note under the drawing: "Indicative layout from builder's room list · RERA carpet area: X sq ft". No saved floor plan yet: "Typical layout – the builder has not added a room list yet".
- FloorPlan.image_url is shown as the "Builder's plan" tab.

### 9.7 Pages (adds to 8.1)
| Page | Who | What |
|---|---|---|
| / | everyone | India map. With ?project=<id>: that building in live 3D ("Back to India map" removes it) |
| /company | everyone | public company page, linked in every role's navbar |
| /admin | admin | new tabs "Our buildings" and "Company profile" |
| /engineer | site_engineer | choose a building on the map before seeing its stages |
| /admin/add-building | admin | wizard: Location → Building size → Look → Flat types → Floor plans → Review |
| /?pin=<id> | everyone | India map that flies to this building (opened after an admin adds one) |
Map: Leaflet with OpenStreetMap tiles (needs internet), attribution "© OpenStreetMap contributors".

### 9.8 Add Building wizard and exact filters (frontend only, no API change)
Add Building saves in this order: POST /api/projects → POST /api/projects/{id}/photo (if a photo was chosen) →
POST /api/projects/{id}/floor-plans once per BHK used. If a later step fails, "Try again" continues from that step,
so the building is never created twice. The 3 photo colours are read in the browser (canvas, 64×64); no AI is used.

Search results (FilterBar and Ask Aashray share one result, the last one wins):
- Default "Show only matches": flats that do not match are not drawn and cannot be clicked.
- "Show all (dimmed)": they are drawn at opacity 0.08.
- Text: "12 flats match · 3 BHK · under ₹90 L". Flat Types shows only the types that match.
- Choosing another building resets the filters.

---
## 10. Phase 5-B – Real buying flow (30 Dec)

The real Indian process: free visit → booking with a small token → allotment letter → Agreement for Sale →
payment plan → stage payments → possession. This section adds to sections 3–9 and wins where they differ.
It is built in parts; each part adds its own sub-section here when it is finished.

### 10.1 Agreed rules (differences from the first plan)
- **Booking again after a cancel:** `bookings.unit_id` becomes unique among confirmed bookings only
  (unique index WHERE status = 'confirmed'). The database still refuses a double booking, and cancelled
  bookings stay on record. (Part 2)
- **RBI loan limit:** the slab is chosen by the LOAN amount, as RBI does: up to ₹30 L → 90%,
  up to ₹75 L → 80%, above ₹75 L → 75% of the property cost. (Part 4)
- **Buyer's own share:** open demand letters count too, so two open letters never ask for the same share twice. (Part 5)
- **PATCH /api/payment-demands/{id}/pay and payDemand()** are removed: every payment needs a reference number. (Part 5)

### 10.2 Visit first, then decide
A site visit is free: no price or token appears in the visit form or in the API.
Booking in a building opens only when the buyer has a visit THERE that is checked in (OTP) and answered "interested".

New columns in `site_visits`:
| Column | Type | Default |
|---|---|---|
| decision | pending · interested · not_interested | pending |
| decided_at | TEXT | null |

SiteVisit (section 4) gets: "project_id": 1, "project_name": "Aashray Residency",
"decision": "pending", "decided_at": null

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/site-visits/{visit_id}/decision | B (own) | {"decision": "interested"} or "not_interested" | 200 SiteVisit | 404 "Visit not found" · 403 "This is not your visit" · 400 "decision must be interested or not_interested" · 409 "Finish your site visit first" |
| GET | /api/bookings/eligibility?unit_id=9 | B | – | 200 {"can_book": true, "reason": null, "visit_id": 4} | 404 "Flat not found" |

- The answer can be changed later (the last one counts).
- Not eligible → {"can_book": false, "reason": "...", "visit_id": null}. Reasons, first match wins:
  "Tell us if you liked the visit to continue" (visited, no "yes") ·
  "Your visit is scheduled – booking opens after the visit" · "Book a free site visit first"

| api.js function | Input | Output | Endpoint |
|---|---|---|---|
| decideVisit(visitId, decision) | number, string | SiteVisit | POST /api/site-visits/{id}/decision |
| getBookingEligibility(unitId) | number | {can_book, reason, visit_id} | GET /api/bookings/eligibility?unit_id= |

Seed: Arjun has one checked-in visit to A-302 with the answer "interested". Riya has no visit and no booking.
Pages: "My Payments" is now called "My Home" (the route stays /my-payments).

### 10.3 Token booking and cancel rule
The token is always ₹51,000 (BOOKING_TOKEN). The buyer never sends an amount, only the UTR / reference number
(12–22 letters or digits, saved in capitals). No real money moves: we record payments with real-style references.

property_cost = base_price + floor_rise_charge + parking_charge + gst (what Aashray is paid).
Government charges = stamp_duty + registration_fee. Agreement amount = round(10% × property_cost) − 51000.

New columns in `bookings`: booking_no · stage (token_paid · allotted · agreement_signed · plan_selected · possession,
default token_paid) · allotment_no · allotted_at · agreement_registration_no · agreement_signed_at ·
payment_plan (home_loan · self) · bank_name · loan_amount · interest_rate (REAL) · tenure_years · sanction_reference ·
possession_letter_no · possession_at · cancelled_at. All are null until used, except stage.
`unit_id` is no longer UNIQUE; index one_confirmed_booking_per_unit is UNIQUE (unit_id) WHERE status = 'confirmed'.

New table `payments`: id · booking_id · demand_id (null) · kind (token · agreement · govt_charges · stage · refund) ·
payer (buyer · bank) · amount (a refund is negative) · reference_no · receipt_no (UNIQUE) · paid_at · UNIQUE (demand_id, payer)

Document numbers: AAS/<kind>/<year>/<id, 4 digits> with kind BK (booking), RC (receipt), AL (allotment).

Payment:
```json
{
  "id": 121, "booking_id": 41, "demand_id": null, "kind": "token", "payer": "buyer", "amount": 51000,
  "reference_no": "HDFC26123000012345", "receipt_no": "AAS/RC/2026/0121", "paid_at": "2026-12-30T11:20:00Z"
}
```
Booking (everywhere) gets all the new columns plus "cancel_until": the last moment for a full refund, or null when
cancelling is not possible.

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/units/{id}/hold | B | – | as before | new: 403 with the reason of 10.2 |
| POST | /api/bookings | B | {"unit_id": 9, "buyer_name": "Riya Patel", "phone": "9876543210", "co_owner_name": null, "visit_needs": [], "token_reference": "HDFC26123000012345"} | 201 Booking + "payment": Payment | as before, without the two token_amount errors · new: 400 "Enter a valid UTR / reference number (12–22 letters or digits)" · 403 with the reason of 10.2 |
| POST | /api/bookings/{id}/cancel | B (own) | – | 200 Booking (status "cancelled") + "payment": the refund | 404 "Booking not found" · 403 "This is not your booking" · 409 "This booking is already cancelled" · 409 "Cancellation with full refund is only possible within 15 days and before the agreement" |

- Paying the agreement amount also ends the free cancel, even before the agreement is registered.
- The refund's reference_no is made by the backend: "REFUND" + date + booking id.
- POST /api/payment-demands: new 409 "This booking is cancelled".
- GET /api/bookings/mine: adds "payments": [Payment, ...]; an active booking is shown before a newer cancelled one.
  summary.paid_amount = all payments (refunds count as minus).
- AdminSummary.total_collected = payments without govt_charges.
- api.js: cancelBooking(bookingId) → POST /api/bookings/{id}/cancel. createBooking(data) sends the new body.

Seed: every seeded booking has stage "plan_selected" with token, agreement and government payments.
Arjun: home loan, HDFC Bank, 80% of the property cost, 8.5%, 20 years. Offline buyer: plan "self".

### 10.4 Allotment letter and Agreement for Sale
Steps: admin issues the allotment letter → buyer pays the agreement amount and the government charges in one step →
admin enters the registration number. Token + agreement amount = exactly 10% of property_cost, the RERA limit
before a registered agreement. Government charges are recorded separately and never count towards the 10%.

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/bookings/{id}/allotment | A | – | 200 Booking (stage "allotted", allotment_no, allotted_at) | 404 "Booking not found" · 409 "The allotment letter is already issued" |
| POST | /api/bookings/{id}/agreement-payment | B (own) | {"reference_no": "HDFC26123000012345"} | 201 {"payments": [Payment kind "agreement", Payment kind "govt_charges"]} | 404 "Booking not found" · 403 "This is not your booking" · 409 "Wait for your allotment letter" · 409 "Agreement amount already paid" · 400 "Enter a valid UTR / reference number (12–22 letters or digits)" |
| POST | /api/bookings/{id}/agreement | A | {"registration_no": "AHM/2026/4471"} | 200 Booking (stage "agreement_signed", agreement_registration_no, agreement_signed_at) | 404 "Booking not found" · 409 "The agreement is already registered" · 409 "Buyer has not paid the agreement amount yet" · 400 "registration_no is required" |

All three: 409 "This booking is cancelled".
The planned error "Allotment can be issued only after the token is paid" is not needed: a booking cannot exist
without its paid token (both are saved in one transaction).

- Booking gets "agreement_paid": true / false.
- GET /api/bookings/mine gets "agreement_dues" (null without a booking):
```json
{
  "property_cost": 5017000, "rera_percent": 10, "ten_percent": 501700, "token_paid": 51000,
  "agreement_amount": 450700, "stamp_duty": 234710, "registration_fee": 47900,
  "govt_charges": 282610, "total_to_pay": 733310
}
```

| api.js function | Input | Output | Endpoint |
|---|---|---|---|
| issueAllotment(bookingId) | number | Booking | POST /api/bookings/{id}/allotment |
| payAgreement(bookingId, referenceNo) | number, string | Payment[] (data.payments) | POST /api/bookings/{id}/agreement-payment |
| registerAgreement(bookingId, registrationNo) | number, string | Booking | POST /api/bookings/{id}/agreement |

My Home and the admin booking list refresh every 5 seconds, so each side sees the other's step without a reload.

### 10.5 Payment plan: home loan or self
RBI loan-to-value slabs (LTV_SLABS), chosen by the LOAN amount: up to ₹30 L → max 90% of property_cost,
up to ₹75 L → 80%, above → 75%. Stamp duty, registration and the maintenance deposit are never part of the loan.
The plan can be chosen once.

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/bookings/{id}/payment-plan | B (own) | {"plan": "home_loan", "bank_name": "HDFC Bank", "loan_amount": 4013600, "interest_rate": 8.5, "tenure_years": 20, "sanction_reference": "HDFC/HL/2026/77812"} or {"plan": "self"} | 200 Booking (stage "plan_selected") | 404 "Booking not found" · 403 "This is not your booking" · 409 "This booking is cancelled" · 409 "Your payment plan is already set" · 409 "Complete the agreement first" · 400 "plan must be home_loan or self" · 400 "bank_name is required" · 400 "loan_amount must be more than 0" · 400 "Loan cannot be more than 80% of the property cost (RBI limit)" (the % of that loan's slab) · 400 "interest_rate must be between 5 and 15" · 400 "tenure_years must be between 5 and 30" · 400 "sanction_reference is required for a home loan" |

With plan "self" the loan fields are ignored and stay null.

GET /api/bookings/mine gets "loan_summary" (null without a booking):
```json
{
  "property_cost": 5017000, "max_ltv_percent": 80, "max_loan": 4013600, "loan_amount": 4013600,
  "own_contribution": 1003400, "buyer_paid": 501700, "bank_disbursed": 0, "pre_emi": 0
}
```
- loan_amount and own_contribution are null until a plan is chosen; plan "self" → 0 and the full property_cost.
- max_loan = the biggest loan any slab allows; max_ltv_percent = the slab of that loan.
- buyer_paid and bank_disbursed leave out government charges. pre_emi = round(bank_disbursed × rate / 100 / 12).

api.js: choosePaymentPlan(bookingId, data) → POST /api/bookings/{id}/payment-plan, returns Booking.
Banks in the form: SBI · HDFC Bank · ICICI Bank · Axis Bank · Kotak Mahindra Bank · Bank of Baroda · LIC Housing Finance
(the backend accepts any bank name).

### 10.6 Demand letters and stage payments
payment_demands gets: `letter_no TEXT` ("AAS/DL/2026/0031"), `buyer_share INTEGER NOT NULL DEFAULT 0`,
`bank_share INTEGER NOT NULL DEFAULT 0`, and status CHECK ('due','partially_paid','paid').
"overdue" is still computed on read, and only for "due".

amount = round(property_cost × percent_due / 100). Who pays:
- plan "self": buyer_share = amount, bank_share = 0.
- plan "home_loan": buyer_share = min(amount, own_contribution − already committed, never below 0),
  bank_share = amount − buyer_share. Already committed = token + agreement amount + buyer_share of every
  demand letter of this booking, paid or still open.

Status: every share above 0 paid → "paid" (paid_at = the last payment); one of two → "partially_paid"; else "due".

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/payment-demands | A | {"booking_id": 41, "milestone_id": 3, "due_date": "2027-01-20T00:00:00Z"} | 201 PaymentDemand | as before, plus 409 "Buyer must choose a payment plan first" · 400 "Booking stage is paid through the token and agreement" (milestone seq 1) |
| POST | /api/payment-demands/{id}/buyer-payment | B (own) | {"reference_no": "HDFC26123000012345"} | 201 Payment (kind "stage", payer "buyer", amount = buyer_share) | 404 "Payment demand not found" · 403 "This is not your payment" · 400 "Nothing to pay from your side for this stage" · 409 "Your share is already paid" · 400 "Enter a valid UTR / reference number (12–22 letters or digits)" |
| POST | /api/payment-demands/{id}/bank-disbursement | A | {"reference_no": "HDFCDISB20261230"} | 201 Payment (kind "stage", payer "bank", amount = bank_share) | 404 "Payment demand not found" · 400 "This stage has no bank share" · 409 "Bank share already recorded" · 400 UTR text as above |

**Removed:** PATCH /api/payment-demands/{id}/pay and payDemand(). Every payment needs a reference number.

PaymentDemand:
```json
{
  "id": 2, "booking_id": 41, "milestone_id": 3, "milestone_name": "5th slab complete",
  "letter_no": "AAS/DL/2026/0002", "amount": 752550, "buyer_share": 501700, "bank_share": 250850,
  "due_date": "2027-01-20T00:00:00Z", "status": "partially_paid", "proof_url": "/uploads/m3_1767093600.png",
  "verified_by": "Ramesh Mehta", "verified_at": "2026-12-30T08:35:00Z", "created_at": "2026-12-30T09:00:00Z",
  "buyer_paid_at": "2026-12-30T09:10:00Z", "bank_paid_at": null, "paid_at": null
}
```
Milestone gets "verified_by" (name of the site engineer, null while pending); completed_at is the time.

GET /api/bookings/mine also returns:
- "project" (Project, null without a booking).
- "current_step" (1–10) and "next_step" (one short sentence). They are always there, also without a booking.
- summary.pending_amount = all demand amounts − recorded stage payments. AdminSummary.total_pending the same.

| current_step | Step | When |
|---|---|---|
| 1 | Explore | no visit yet, or only visits answered "not interested" |
| 2 | Book a FREE site visit | never current: booking the visit goes from 1 to 3 |
| 3 | Visit verified by OTP | a visit is scheduled |
| 4 | "Satisfied?" Yes | visited, no answer yet |
| 5 | Book flat with ₹51,000 refundable token | the answer is yes (also after a cancelled booking) |
| 6 | Allotment letter | stage token_paid |
| 7 | Agreement for Sale | stage allotted |
| 8 | Choose payment plan | stage agreement_signed |
| 9 | Stage payments | stage plan_selected |
| 10 | Possession letter | stage possession |

api.js: payMyShare(demandId, reference_no) → POST …/buyer-payment, returns Payment ·
recordBankDisbursement(demandId, reference_no) → POST …/bank-disbursement, returns Payment.

Seed: Arjun's milestone 2 letter AAS/DL/2026/0001 of 755700 is fully paid: 503800 by him, 251900 by the bank.
Verified stages of every seeded building have fixed dates before 21 Dec 2026.

Pages: the site engineer sees "Verify stage" and "Verified ✅ by <name> · <date, time>", and no payment information.
"Download for bank" opens a printable demand letter (browser print, "System-generated by Aashray").

### 10.7 Documents and possession
No schema change: bookings.possession_letter_no and possession_at exist since Part 2.

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/bookings/{id}/possession | A | – | 200 Booking (stage "possession", possession_letter_no "AAS/PL/2026/0041", possession_at) | 404 "Booking not found" · 409 "This booking is cancelled" · 409 "The possession letter is already issued" · 409 "All stages must be verified and paid before possession" |

"All stages" = every milestone of the building is verified with a photo, and every milestone except the first
(paid through the token and agreement) has a demand letter with status "paid".

api.js: givePossession(bookingId) → POST /api/bookings/{id}/possession, returns Booking.

My Documents is a tab in My Home, built from GET /api/bookings/mine (no new endpoint): Booking receipt ·
Allotment letter · Agreement summary · Demand letters · Payment receipts (and the refund receipt) · Possession letter.
Each opens as one printable page: Aashray letterhead, document number, date, buyer, flat, amounts,
"System-generated by Aashray". A cancelled booking keeps its documents.

### 10.8 Skip OTP (prototype)
The OTP stays on screen ("Our team will verify this OTP at the site") and the admin check-in still works.
In the prototype nobody at the site can check it, so the buyer may also press "Skip OTP". This is for the demo only:
remove the route and the button when the site team really checks OTPs.

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/site-visits/{visit_id}/skip-otp | B (own) | – | 200 SiteVisit (status "checked_in", checked_in_at null, otp_skipped true) | 404 "Visit not found" · 403 "This is not your visit" · 409 "This visit is already checked in" |

SiteVisit gets "otp_skipped" (computed: status "checked_in" without checked_in_at; no new column).
A skipped visit is shown as "OTP skipped", never as "Verified".

After skipping, the buyer is asked: "Do you want to book the flat with a token, or do you want to skip it?"
"Book with token" = decision "interested", then /book/{unit_id}. "Skip for now" = "not_interested"; it can be changed later.
Skipping the OTP alone does not open booking.

api.js: skipVisitOtp(visitId) → POST /api/site-visits/{id}/skip-otp, returns SiteVisit.
next_step for step 3 is now "Share the OTP with our team at your visit, or skip it for now".

### 10.9 Voice in Ask Aashray (Sarvam AI)
The browser never sees the Sarvam key: it only calls these two routes.

| Method | URL | Role | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | /api/ai/transcribe | P | FormData, field "audio" (WebM, OGG or MP4, max 5 MB, max 30 seconds) | 200 {"text": "...", "language": "hi"} | 400 "audio is required" · 400 "Only WebM, OGG or MP4 audio is allowed" · 400 "Audio must be smaller than 5 MB" · 400 "No speech was heard. Please try again" · 503 "Voice input is not available right now. Please type your question" |
| POST | /api/ai/speak | P | {"text": "...", "language": "hi"} | 200 {"audio": "<base64 MP3>", "mime": "audio/mpeg"} | 400 "text is required" · 400 "text is too long (max 500 characters)" · 503 "The Aashray voice is not available right now" |

"language" is "en", "hi" or "gu". Transcribe returns null when the buyer spoke another language.
POST /api/ai/ask takes an optional "language": the language the buyer spoke. The reply then uses it.
Typed questions leave it out and the language is detected, as before.
The transcript only fills the input; the buyer checks it and presses Send.
When /speak fails, the reply is read with the device's own voice.

api.js: askAI(question, projectId, language) · transcribeAudio(blob) → {text, language} · speakText(text, language) → {audio, mime}
