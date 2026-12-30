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

-- Phase 5-A: Aashray is one company with many buildings
CREATE TABLE companies (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  tagline      TEXT,
  about        TEXT,
  headquarters TEXT,
  logo_url     TEXT,
  founded_year INTEGER,
  created_at   TEXT NOT NULL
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
  built_floors     INTEGER NOT NULL DEFAULT 0,  -- used by ghosted floors (Phase 4 NICE)
  -- Phase 5-A: where the building is and how its 3D looks
  company_id       INTEGER NOT NULL DEFAULT 1 REFERENCES companies(id),
  city             TEXT NOT NULL DEFAULT '',
  state            TEXT NOT NULL DEFAULT '',
  locality         TEXT NOT NULL DEFAULT '',
  lat              REAL,
  lng              REAL,
  style            TEXT NOT NULL DEFAULT 'courtyard'
                   CHECK (style IN ('courtyard','modern_glass','brick_classic','slim_tower')),
  primary_color    TEXT NOT NULL DEFAULT '#F3E6D3',   -- walls
  secondary_color  TEXT NOT NULL DEFAULT '#8B5E3C',   -- trims / balconies
  roof_color       TEXT NOT NULL DEFAULT '#B5543A',
  photo_url        TEXT
);

-- Phase 5-A: the builder's room list, one per BHK in each building
CREATE TABLE floor_plans (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  bhk        INTEGER NOT NULL CHECK (bhk IN (1,2,3)),
  image_url  TEXT,
  rooms      TEXT NOT NULL DEFAULT '[]',   -- JSON: [{"name":"Living","length_ft":16,"width_ft":12}, ...]
  created_at TEXT NOT NULL,
  UNIQUE (project_id, bhk)
);

-- Phase 1 (status/hold used in Phase 3)
CREATE TABLE units (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id          INTEGER NOT NULL REFERENCES projects(id),
  tower               TEXT NOT NULL,
  floor               INTEGER NOT NULL CHECK (floor >= 0),   -- 0 = ground
  position            INTEGER NOT NULL CHECK (position BETWEEN 1 AND 8),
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
  unit_id       INTEGER NOT NULL REFERENCES units(id),
  buyer_id      INTEGER NOT NULL REFERENCES users(id),
  buyer_name    TEXT NOT NULL,
  phone         TEXT NOT NULL,
  co_owner_name TEXT,
  token_amount  INTEGER NOT NULL CHECK (token_amount > 0),
  visit_needs   TEXT NOT NULL DEFAULT '[]',     -- JSON array string
  status        TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
  booked_at     TEXT NOT NULL,
  -- Phase 5-B: the real buying flow
  booking_no    TEXT,                           -- "AAS/BK/2026/0012"
  stage         TEXT NOT NULL DEFAULT 'token_paid'
                CHECK (stage IN ('token_paid','allotted','agreement_signed','plan_selected','possession')),
  allotment_no  TEXT,
  allotted_at   TEXT,
  agreement_registration_no TEXT,
  agreement_signed_at TEXT,
  payment_plan  TEXT CHECK (payment_plan IN ('home_loan','self')),
  bank_name     TEXT,
  loan_amount   INTEGER,
  interest_rate REAL,
  tenure_years  INTEGER,
  sanction_reference TEXT,
  possession_letter_no TEXT,
  possession_at TEXT,
  cancelled_at  TEXT
);

-- THE no-double-booking rule: one confirmed booking per flat. A cancelled one frees the flat.
CREATE UNIQUE INDEX one_confirmed_booking_per_unit ON bookings(unit_id) WHERE status = 'confirmed';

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
  letter_no    TEXT,                             -- "AAS/DL/2026/0031"
  amount       INTEGER NOT NULL CHECK (amount > 0),
  buyer_share  INTEGER NOT NULL DEFAULT 0,       -- buyer_share + bank_share = amount
  bank_share   INTEGER NOT NULL DEFAULT 0,
  due_date     TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due','partially_paid','paid')),
  created_at   TEXT NOT NULL,
  paid_at      TEXT,
  UNIQUE (booking_id, milestone_id)
);

-- Phase 5-B: every payment has a bank reference and a receipt
CREATE TABLE payments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id   INTEGER NOT NULL REFERENCES bookings(id),
  demand_id    INTEGER REFERENCES payment_demands(id),
  kind         TEXT NOT NULL CHECK (kind IN ('token','agreement','govt_charges','stage','refund')),
  payer        TEXT NOT NULL CHECK (payer IN ('buyer','bank')),
  amount       INTEGER NOT NULL,                 -- a refund is negative
  reference_no TEXT NOT NULL,
  receipt_no   TEXT NOT NULL UNIQUE,             -- "AAS/RC/2026/0101"
  paid_at      TEXT NOT NULL,
  UNIQUE (demand_id, payer)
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
  created_at    TEXT NOT NULL,
  -- Phase 5-B: booking opens only after the buyer says "interested"
  decision      TEXT NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending','interested','not_interested')),
  decided_at    TEXT
);
