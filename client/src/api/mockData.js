// In-memory mock backend. Mirrors server seed + price rule + error texts from CONTRACT.md.
// Every function returns the EXACT contract shape, or throws new Error("<contract error text>").
// All mutable state lives in module-level variables, so the UI updates during a session.

import { shownStatus } from '../utils/format.js';

const HOLD_MINUTES = 15;
const VISIT_NEEDS = ['wheelchair', 'pickup', 'gujarati_speaker', 'senior_assistance'];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const RATES = { gst_percent: 5, stamp_duty_percent: 4.9, registration_percent: 1 };
const PROOF_PHOTO = 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=800';

// ---------- helpers ----------
function nowIso(date = new Date()) {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}
function isPast(iso) {
  return iso && new Date(iso).getTime() < Date.now();
}
// Round-half-UP on both sides (CONTRACT 8.5): int(x + 0.5) in Python = Math.floor(x + 0.5) here.
function roundHalfUp(x) {
  return Math.floor(x + 0.5);
}
function fail(message) {
  throw new Error(message);
}
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- projects ----------
const projects = [
  {
    id: 1,
    name: 'Aashray Residency',
    location: 'Gota, Ahmedabad',
    possession_date: '2028-06-30T00:00:00Z',
    towers: ['A', 'B'],
    floors_per_tower: 8,
    units_per_floor: 4,
    built_floors: 5,
    company_id: 1,
    city: 'Ahmedabad',
    state: 'Gujarat',
    locality: 'Gota',
    lat: 23.1036,
    lng: 72.541,
    style: 'courtyard',
    primary_color: '#F3E6D3',
    secondary_color: '#8B5E3C',
    roof_color: '#B5543A',
    photo_url: null,
  },
];
// Live numbers, same rules as CONTRACT 9.2.
function projectJson(p) {
  const pUnits = units.filter((u) => u.project_id === p.id);
  const free = pUnits.filter((u) => u.status === 'available');
  return clone({
    ...p,
    stats: {
      total_units: pUnits.length,
      available_units: free.filter((u) => shownStatus(u, p.built_floors) === 'available').length,
      starting_price: free.length ? Math.min(...free.map((u) => priceBreakdown(u).total_price)) : null,
    },
  });
}
function findProject(projectId) {
  return projects.find((p) => p.id === Number(projectId));
}

// ---------- units ----------
const RATES_FLOOR_RISE = 20000;
const MAINTENANCE_DEPOSIT = 60000;
// Project 1 seed types, written as ProjectCreate unit_types (position → type).
const SEED_UNIT_TYPES = [
  { position: 1, bhk: 2, carpet_area: 780, super_area: 1090, base_price: 4500000, parking_charge: 250000, facing: 'north', near_lift: true },
  { position: 2, bhk: 2, carpet_area: 780, super_area: 1090, base_price: 4500000, parking_charge: 250000, facing: 'south', near_lift: true },
  { position: 3, bhk: 1, carpet_area: 520, super_area: 730, base_price: 2800000, parking_charge: 150000, facing: 'west', near_lift: false },
  { position: 4, bhk: 3, carpet_area: 1150, super_area: 1600, base_price: 6800000, parking_charge: 350000, facing: 'east', near_lift: false },
];
const BOOKED_UNIT_NOS = ['A-G04', 'A-103', 'A-302', 'A-404', 'A-501', 'A-703', 'B-G02', 'B-204', 'B-401', 'B-603'];

export function priceBreakdown(u) {
  const agreement = u.base_price + u.floor_rise_charge + u.parking_charge;
  const gst = roundHalfUp((RATES.gst_percent / 100) * (u.base_price + u.floor_rise_charge));
  const stamp_duty = roundHalfUp((agreement * RATES.stamp_duty_percent) / 100);
  const registration_fee = roundHalfUp((agreement * RATES.registration_percent) / 100);
  const total_price = agreement + gst + stamp_duty + registration_fee + u.maintenance_deposit;
  return {
    base_price: u.base_price,
    floor_rise_charge: u.floor_rise_charge,
    parking_charge: u.parking_charge,
    gst,
    stamp_duty,
    registration_fee,
    maintenance_deposit: u.maintenance_deposit,
    total_price,
    price_per_carpet_sqft: roundHalfUp(total_price / u.carpet_area),
    price_per_super_sqft: roundHalfUp(total_price / u.super_area),
    rates: { ...RATES },
  };
}

// Internal rows (like DB rows: include price parts + held_by).
const units = [];

// Same rule as the seed and CONTRACT 8.2: every tower × floor (0..floors-1) × position.
function generateUnits(p, unitTypes, floorRise, deposit) {
  let id = Math.max(0, ...units.map((u) => u.id)) + 1;
  const rows = [];
  for (const tower of p.towers) {
    for (let floor = 0; floor < p.floors_per_tower; floor++) {
      for (let position = 1; position <= p.units_per_floor; position++) {
        const t = unitTypes.find((x) => x.position === position);
        const unit_no = `${tower}-${floor === 0 ? 'G' : floor}0${position}`;
        rows.push({
          id: id++,
          project_id: p.id,
          tower,
          floor,
          position,
          unit_no,
          bhk: t.bhk,
          carpet_area: t.carpet_area,
          super_area: t.super_area,
          base_price: t.base_price,
          floor_rise_charge: floor * floorRise,
          parking_charge: t.parking_charge,
          maintenance_deposit: deposit,
          facing: t.facing,
          near_lift: !!t.near_lift,
          has_ramp: floor === 0,
          senior_friendly: floor <= 2 && !!t.near_lift,
          status: 'available',
          hold_until: null,
          held_by: null,
        });
      }
    }
  }
  units.push(...rows);
  return rows;
}

(function seedUnits() {
  const rows = generateUnits(projects[0], SEED_UNIT_TYPES, RATES_FLOOR_RISE, MAINTENANCE_DEPOSIT);
  for (const u of rows) if (BOOKED_UNIT_NOS.includes(u.unit_no)) u.status = 'booked';
})();

function unitJson(u) {
  return {
    id: u.id,
    project_id: u.project_id,
    tower: u.tower,
    floor: u.floor,
    position: u.position,
    unit_no: u.unit_no,
    bhk: u.bhk,
    carpet_area: u.carpet_area,
    super_area: u.super_area,
    facing: u.facing,
    near_lift: u.near_lift,
    has_ramp: u.has_ramp,
    senior_friendly: u.senior_friendly,
    status: u.status,
    hold_until: u.hold_until,
    total_price: priceBreakdown(u).total_price,
  };
}

function freeExpiredHolds() {
  for (const u of units) {
    if (u.status === 'on_hold' && isPast(u.hold_until)) {
      u.status = 'available';
      u.hold_until = null;
      u.held_by = null;
    }
  }
}
function findUnit(unitId) {
  return units.find((u) => u.id === Number(unitId));
}

// ---------- users ----------
const users = [
  { id: 1, name: 'Riya Patel', email: 'riya@aashray.in', role: 'buyer' },
  { id: 2, name: 'Arjun Shah', email: 'arjun@aashray.in', role: 'buyer' },
  { id: 3, name: 'Ramesh Mehta', email: 'engineer@aashray.in', role: 'site_engineer' },
  { id: 4, name: 'Kavita Desai', email: 'admin@aashray.in', role: 'admin' },
  { id: 5, name: 'Offline Buyer', email: 'offline@aashray.in', role: 'buyer' },
];
// Demo values only (same as backend seed, CONTRACT 8.6) – one password per role.
const DEMO_PASSWORDS = { buyer: 'buyer@123', site_engineer: 'engineer@123', admin: 'admin@123' };

function userFromToken(token) {
  const m = /^mock-(\d+)$/.exec(token || '');
  return m ? users.find((u) => u.id === Number(m[1])) : undefined;
}
function requireRole(token, roles) {
  const user = userFromToken(token);
  if (!user) fail('Please log in');
  if (!roles.includes(user.role)) fail('You are not allowed to do this');
  return user;
}

// ---------- milestones ----------
// The 6 standard milestones (seed table). New projects get them too, all pending (CONTRACT 8.7).
const STANDARD_MILESTONES = [
  { seq: 1, name: 'Booking & agreement', percent_due: 10 },
  { seq: 2, name: 'Foundation complete', percent_due: 15 },
  { seq: 3, name: '5th slab complete', percent_due: 15 },
  { seq: 4, name: 'Top slab complete', percent_due: 20 },
  { seq: 5, name: 'Finishing & plaster', percent_due: 25 },
  { seq: 6, name: 'Possession', percent_due: 15 },
];
const milestones = [
  { id: 1, project_id: 1, seq: 1, name: 'Booking & agreement', percent_due: 10, status: 'done', proof_url: PROOF_PHOTO, completed_by: 3, completed_at: '2026-06-15T10:00:00Z' },
  { id: 2, project_id: 1, seq: 2, name: 'Foundation complete', percent_due: 15, status: 'done', proof_url: PROOF_PHOTO, completed_by: 3, completed_at: '2026-10-20T10:00:00Z' },
  { id: 3, project_id: 1, seq: 3, name: '5th slab complete', percent_due: 15, status: 'pending', proof_url: null, completed_by: null, completed_at: null },
  { id: 4, project_id: 1, seq: 4, name: 'Top slab complete', percent_due: 20, status: 'pending', proof_url: null, completed_by: null, completed_at: null },
  { id: 5, project_id: 1, seq: 5, name: 'Finishing & plaster', percent_due: 25, status: 'pending', proof_url: null, completed_by: null, completed_at: null },
  { id: 6, project_id: 1, seq: 6, name: 'Possession', percent_due: 15, status: 'pending', proof_url: null, completed_by: null, completed_at: null },
];
function addStandardMilestones(projectId) {
  let id = Math.max(0, ...milestones.map((m) => m.id)) + 1;
  for (const t of STANDARD_MILESTONES) {
    milestones.push({ id: id++, project_id: projectId, ...t, status: 'pending', proof_url: null, completed_by: null, completed_at: null });
  }
}
const verifierName = (m) => users.find((u) => u.id === m.completed_by)?.name ?? null;
function milestoneJson(m) {
  return {
    id: m.id,
    project_id: m.project_id,
    seq: m.seq,
    name: m.name,
    percent_due: m.percent_due,
    status: m.status,
    proof_url: m.proof_url,
    completed_at: m.completed_at,
    verified_by: verifierName(m),
  };
}

// ---------- bookings + payment demands ----------
const bookings = [];
const demands = [];
const payments = [];

// Phase 5-B columns of a booking, before anything happened
const BOOKING_TOKEN = 51000;
const EMPTY_FLOW = {
  booking_no: null, stage: 'token_paid', allotment_no: null, allotted_at: null, agreement_registration_no: null,
  agreement_signed_at: null, payment_plan: null, bank_name: null, loan_amount: null, interest_rate: null,
  tenure_years: null, sanction_reference: null, possession_letter_no: null, possession_at: null, cancelled_at: null,
};
const documentNo = (kind, number, at) => `AAS/${kind}/${at.slice(0, 4)}/${String(number).padStart(4, '0')}`;

function propertyCost(u) {
  const p = priceBreakdown(u);
  return p.base_price + p.floor_rise_charge + p.parking_charge + p.gst;
}
function recordPayment(bookingId, kind, payer, amount, reference_no, paid_at = nowIso(), demand_id = null) {
  const id = payments.length + 1;
  const p = { id, booking_id: bookingId, demand_id, kind, payer, amount, reference_no, receipt_no: documentNo('RC', id, paid_at), paid_at };
  payments.push(p);
  return { ...p };
}
function cleanReference(value) {
  const text = String(value || '').trim();
  if (!/^[A-Za-z0-9]{12,22}$/.test(text)) fail('Enter a valid UTR / reference number (12–22 letters or digits)');
  return text.toUpperCase();
}
const agreementPaid = (b) => payments.some((p) => p.booking_id === b.id && p.kind === 'agreement');
function cancelUntil(b) {
  if (b.status !== 'confirmed' || agreementPaid(b) || !['token_paid', 'allotted'].includes(b.stage)) return null;
  const until = nowIso(new Date(new Date(b.booked_at).getTime() + 15 * 24 * 3600 * 1000));
  return isPast(until) ? null : until;
}
function seedPaperwork(id, u, homeLoan) {
  const at = '2026-06-20T10:00:00Z';
  const price = priceBreakdown(u);
  recordPayment(id, 'token', 'buyer', BOOKING_TOKEN, `UTR20260610${String(id).padStart(6, '0')}`, '2026-06-10T09:30:00Z');
  recordPayment(id, 'agreement', 'buyer', roundHalfUp(propertyCost(u) / 10) - BOOKING_TOKEN, `UTR20260618${String(id).padStart(6, '0')}`, at);
  recordPayment(id, 'govt_charges', 'buyer', price.stamp_duty + price.registration_fee, `UTR20260618${String(id).padStart(6, '0')}`, at);
  return {
    booking_no: documentNo('BK', id, at), stage: 'plan_selected', allotment_no: documentNo('AL', id, at), allotted_at: at,
    agreement_registration_no: `REG/2026/${String(id).padStart(5, '0')}`, agreement_signed_at: at, payment_plan: 'self',
    ...(homeLoan ? {
      payment_plan: 'home_loan', bank_name: 'HDFC Bank', loan_amount: roundHalfUp(propertyCost(u) * 0.8),
      interest_rate: 8.5, tenure_years: 20, sanction_reference: 'HDFC/HL/2026/77812',
    } : {}),
  };
}

(function seedBookings() {
  let id = 1;
  for (const unit_no of BOOKED_UNIT_NOS) {
    const u = units.find((x) => x.project_id === 1 && x.unit_no === unit_no);
    const isArjun = unit_no === 'A-302';
    bookings.push({
      id: id++,
      unit_id: u.id,
      buyer_id: isArjun ? 2 : 5,
      buyer_name: isArjun ? 'Arjun Shah' : 'Offline Buyer',
      phone: isArjun ? '9824012345' : '9900000000',
      co_owner_name: null,
      token_amount: BOOKING_TOKEN,
      visit_needs: [],
      status: 'confirmed',
      booked_at: '2026-06-10T09:30:00Z',
      ...EMPTY_FLOW,
      ...seedPaperwork(id - 1, u, isArjun),
    });
  }
  const arjun = bookings.find((b) => b.buyer_id === 2);
  demands.push({
    id: 1,
    booking_id: arjun.id,
    milestone_id: 2,
    letter_no: 'AAS/DL/2026/0001',
    amount: 755700,        // 15% of 5038000: the rest of his own share, then the bank
    buyer_share: 503800,
    bank_share: 251900,
    due_date: '2026-11-20T00:00:00Z',
    status: 'paid',
    created_at: '2026-10-21T10:00:00Z',
    paid_at: '2026-11-08T12:00:00Z',
  });
  recordPayment(arjun.id, 'stage', 'buyer', 503800, 'UTR20261105000003', '2026-11-05T12:00:00Z', 1);
  recordPayment(arjun.id, 'stage', 'bank', 251900, 'HDFCDISB20261108', '2026-11-08T12:00:00Z', 1);
})();

function bookingJson(b) {
  return {
    id: b.id,
    unit_id: b.unit_id,
    unit_no: findUnit(b.unit_id).unit_no,
    buyer_id: b.buyer_id,
    buyer_name: b.buyer_name,
    phone: b.phone,
    co_owner_name: b.co_owner_name,
    token_amount: b.token_amount,
    visit_needs: [...b.visit_needs],
    status: b.status,
    booked_at: b.booked_at,
    ...Object.fromEntries(Object.keys(EMPTY_FLOW).map((k) => [k, b[k]])),
    agreement_paid: agreementPaid(b),
    cancel_until: cancelUntil(b),
  };
}
// Admin list item = Booking + project_id (CONTRACT 8.7).
function adminBookingJson(b) {
  return { ...bookingJson(b), project_id: findUnit(b.unit_id).project_id };
}
function demandStatus(d) {
  if (d.status === 'due' && isPast(d.due_date)) return 'overdue';
  return d.status;
}
function demandJson(d) {
  const m = milestones.find((x) => x.id === d.milestone_id);
  return {
    id: d.id,
    booking_id: d.booking_id,
    milestone_id: d.milestone_id,
    milestone_name: m.name,
    letter_no: d.letter_no,
    amount: d.amount,
    buyer_share: d.buyer_share,
    bank_share: d.bank_share,
    due_date: d.due_date,
    status: demandStatus(d),
    proof_url: m.proof_url,
    verified_by: verifierName(m),
    verified_at: m.completed_at,
    created_at: d.created_at,
    buyer_paid_at: sharePayment(d, 'buyer')?.paid_at ?? null,
    bank_paid_at: sharePayment(d, 'bank')?.paid_at ?? null,
    paid_at: d.paid_at,
  };
}

// ---------- site visits ----------
const siteVisits = [{
  id: 1,
  buyer_id: 2,
  unit_id: units.find((u) => u.project_id === 1 && u.unit_no === 'A-302').id,
  visit_at: '2026-06-08T10:00:00Z',
  visit_needs: [],
  otp: '4821',
  status: 'checked_in',
  checked_in_at: '2026-06-08T10:05:00Z',
  created_at: '2026-06-05T09:00:00Z',
  decision: 'interested',
  decided_at: '2026-06-08T12:00:00Z',
}];
const SLOTS = ['10:00', '12:00', '15:00', '17:00'];

function visitJson(v) {
  const buyer = users.find((u) => u.id === v.buyer_id);
  const unit = v.unit_id ? findUnit(v.unit_id) : null;
  return {
    id: v.id,
    buyer_id: v.buyer_id,
    buyer_name: buyer ? buyer.name : '',
    unit_id: v.unit_id,
    unit_no: unit ? unit.unit_no : null,
    project_id: unit ? unit.project_id : null,
    project_name: unit ? findProject(unit.project_id).name : null,
    visit_at: v.visit_at,
    visit_needs: [...v.visit_needs],
    otp: v.otp,
    status: v.status,
    checked_in_at: v.checked_in_at,
    otp_skipped: v.status === 'checked_in' && !v.checked_in_at,
    decision: v.decision,
    decided_at: v.decided_at,
  };
}

// ======================= Phase 1 =======================
export function getProject(projectId) {
  const p = findProject(projectId);
  if (!p) fail('Project not found');
  return projectJson(p);
}

export function getUnits(projectId = 1) {
  freeExpiredHolds();
  return units.filter((u) => u.project_id === Number(projectId)).map(unitJson);
}

export function getUnit(unitId) {
  freeExpiredHolds();
  const u = findUnit(unitId);
  if (!u) fail('Flat not found');
  return { unit: unitJson(u), price_breakdown: priceBreakdown(u) };
}

// ======================= Phase 2 =======================
// Role-locked login (CONTRACT 8.6): an account can only log in through its own role's form.
export function login(email, password, role) {
  if (!email || !password) fail('Email and password are required');
  if (!role) fail('Choose your role to log in');
  if (!['buyer', 'site_engineer', 'admin'].includes(role)) fail('role must be buyer, site_engineer or admin');
  const user = users.find((u) => u.email === String(email).trim().toLowerCase());
  // Same message for wrong password and wrong role, so nobody can find other roles' accounts.
  if (!user || user.role !== role || password !== DEMO_PASSWORDS[user.role]) fail('Wrong email, password or role');
  return { token: `mock-${user.id}`, user: { ...user } };
}

export function getMe(token) {
  if (token === 'mock-expired') fail('Your session has expired. Please log in again');
  const user = userFromToken(token);
  if (!user) fail('Please log in');
  return { ...user };
}

function runSearch(filters = {}) {
  const f = filters || {};
  const has = (k) => f[k] !== null && f[k] !== undefined && f[k] !== '';
  if (has('bhk') && ![1, 2, 3].includes(Number(f.bhk))) fail('bhk must be 1, 2 or 3');
  if (has('facing') && !['north', 'south', 'east', 'west'].includes(f.facing)) {
    fail('facing must be north, south, east or west');
  }
  if (has('min_price') && has('max_price') && Number(f.max_price) <= Number(f.min_price)) {
    fail('max_price must be more than min_price');
  }
  freeExpiredHolds();
  const projectId = has('project_id') ? Number(f.project_id) : 1;
  const ids = units
    .filter((u) => {
      if (u.project_id !== projectId) return false;
      const total = priceBreakdown(u).total_price;
      if (has('bhk') && u.bhk !== Number(f.bhk)) return false;
      if (has('min_price') && total < Number(f.min_price)) return false;
      if (has('max_price') && total > Number(f.max_price)) return false;
      if (has('floor_min') && u.floor < Number(f.floor_min)) return false;
      if (has('floor_max') && u.floor > Number(f.floor_max)) return false;
      if (has('facing') && u.facing !== f.facing) return false;
      if (f.senior_friendly === true && !u.senior_friendly) return false;
      if (f.available_only === true && u.status !== 'available') return false;
      return true;
    })
    .map((u) => u.id);
  return { unit_ids: ids, count: ids.length };
}

export function searchUnits(filters) {
  return runSearch(filters);
}

export function getProjects() {
  return [...projects].sort((a, b) => a.id - b.id).map(projectJson);
}

// POST /api/projects (admin) – same checks + texts as CONTRACT 8.2. All-or-nothing like one transaction.
export function createProject(token, data = {}) {
  requireRole(token, ['admin']);
  const d = data || {};
  const name = String(d.name ?? '').trim();
  const location = String(d.location ?? '').trim();
  if (!name) fail('name is required');
  if (!location) fail('location is required');
  const city = String(d.city ?? '').trim();
  if (!city) fail('city is required');
  if (!(d.lat >= 6 && d.lat <= 37 && d.lng >= 68 && d.lng <= 98)) fail('Pick the building location on the map');
  const towers = Array.isArray(d.towers) ? d.towers.map((t) => String(t ?? '').trim()) : [];
  if (towers.length < 1 || towers.length > 4 || towers.some((t) => !t)) fail('towers must have 1 to 4 names');
  const floors = Number(d.floors_per_tower);
  if (!Number.isInteger(floors) || floors < 1 || floors > 20) fail('floors_per_tower must be 1 to 20');
  const upf = Number(d.units_per_floor);
  if (!Number.isInteger(upf) || upf < 1 || upf > 8) fail('units_per_floor must be 1 to 8');
  const types = Array.isArray(d.unit_types) ? d.unit_types : [];
  const positions = types.map((t) => Number(t && t.position)).sort((a, b) => a - b);
  if (types.length !== upf || positions.some((p, i) => p !== i + 1)) {
    fail('unit_types must have one entry for each position from 1 to units_per_floor');
  }
  for (const t of types) {
    if (Number(t.carpet_area) > Number(t.super_area)) fail('carpet_area cannot be more than super_area');
    if (![1, 2, 3].includes(Number(t.bhk))) fail('bhk must be 1, 2 or 3');
    if (!['north', 'south', 'east', 'west'].includes(t.facing)) fail('facing must be north, south, east or west');
  }
  if (projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail('A project with this name already exists');

  const p = {
    id: Math.max(0, ...projects.map((x) => x.id)) + 1,
    name,
    location,
    possession_date: d.possession_date,
    towers,
    floors_per_tower: floors,
    units_per_floor: upf,
    built_floors: Number(d.built_floors) || 0,
    company_id: 1,
    city,
    state: String(d.state ?? '').trim(),
    locality: String(d.locality ?? '').trim(),
    lat: d.lat,
    lng: d.lng,
    style: d.style || 'courtyard',
    primary_color: d.primary_color || '#F3E6D3',
    secondary_color: d.secondary_color || '#8B5E3C',
    roof_color: d.roof_color || '#B5543A',
    photo_url: null,
  };
  const unitTypes = types.map((t) => ({
    position: Number(t.position),
    bhk: Number(t.bhk),
    carpet_area: Number(t.carpet_area),
    super_area: Number(t.super_area),
    base_price: Number(t.base_price),
    parking_charge: Number(t.parking_charge) || 0,
    facing: t.facing,
    near_lift: !!t.near_lift,
  }));
  projects.push(p);
  const rows = generateUnits(p, unitTypes, Number(d.floor_rise_per_floor) || 0, Number(d.maintenance_deposit) || 0);
  addStandardMilestones(p.id);
  return { project: projectJson(p), units_created: rows.length };
}

// ======================= Phase 3 =======================
export function holdUnit(token, unitId) {
  const user = requireRole(token, ['buyer']);
  freeExpiredHolds();
  const u = findUnit(unitId);
  if (!u) fail('Flat not found');
  if (u.status === 'booked') fail('This flat is already booked');
  ensureCanBook(token, u.id);
  if (u.status === 'on_hold') {
    if (u.held_by !== user.id) fail('This flat is on hold by another buyer. Try again in a few minutes');
    return { unit_id: u.id, status: u.status, hold_until: u.hold_until };
  }
  u.status = 'on_hold';
  u.held_by = user.id;
  u.hold_until = nowIso(new Date(Date.now() + HOLD_MINUTES * 60 * 1000));
  return { unit_id: u.id, status: u.status, hold_until: u.hold_until };
}

export function releaseHold(token, unitId) {
  const user = requireRole(token, ['buyer']);
  freeExpiredHolds();
  const u = findUnit(unitId);
  if (!u) fail('Flat not found');
  if (u.status !== 'on_hold' || u.held_by !== user.id) fail('You do not hold this flat');
  u.status = 'available';
  u.held_by = null;
  u.hold_until = null;
  return { unit_id: u.id, status: u.status, hold_until: null };
}

export function createBooking(token, data = {}) {
  const user = requireRole(token, ['buyer']);
  const buyer_name = (data.buyer_name || '').trim();
  const phone = String(data.phone || '').trim();
  if (!buyer_name) fail('buyer_name is required');
  if (!/^\d{10}$/.test(phone)) fail('phone must be 10 digits');
  const needs = data.visit_needs ?? [];
  if (!Array.isArray(needs) || needs.some((n) => !VISIT_NEEDS.includes(n))) fail('visit_needs has an unknown value');

  const reference_no = cleanReference(data.token_reference);

  const u = findUnit(data.unit_id);
  if (!u) fail('Flat not found');
  if (u.status === 'booked') fail('This flat is already booked');
  ensureCanBook(token, u.id);
  // Check hold ownership BEFORE freeing expired holds, so an expired own hold gets the right message.
  if (u.status !== 'on_hold' || u.held_by !== user.id) fail('Hold this flat first');
  if (isPast(u.hold_until)) {
    freeExpiredHolds();
    fail('Your hold has expired. Please hold the flat again');
  }
  if (bookings.some((b) => b.unit_id === u.id && b.status === 'confirmed')) fail('This flat is already booked');

  const booking = {
    id: Math.max(0, ...bookings.map((b) => b.id)) + 1,
    unit_id: u.id,
    buyer_id: user.id,
    buyer_name,
    phone,
    co_owner_name: (data.co_owner_name || '').trim() || null,
    token_amount: BOOKING_TOKEN,
    visit_needs: [...needs],
    status: 'confirmed',
    booked_at: nowIso(),
    ...EMPTY_FLOW,
  };
  booking.booking_no = documentNo('BK', booking.id, booking.booked_at);
  bookings.push(booking);
  const payment = recordPayment(booking.id, 'token', 'buyer', BOOKING_TOKEN, reference_no, booking.booked_at);
  u.status = 'booked';
  u.held_by = null;
  u.hold_until = null;
  return { ...bookingJson(booking), payment };
}

export function cancelBooking(token, bookingId) {
  const user = requireRole(token, ['buyer']);
  const b = bookings.find((x) => x.id === Number(bookingId));
  if (!b) fail('Booking not found');
  if (b.buyer_id !== user.id) fail('This is not your booking');
  if (b.status === 'cancelled') fail('This booking is already cancelled');
  if (!cancelUntil(b)) fail('Cancellation with full refund is only possible within 15 days and before the agreement');
  b.status = 'cancelled';
  b.cancelled_at = nowIso();
  findUnit(b.unit_id).status = 'available';
  const day = b.cancelled_at.slice(0, 10).replaceAll('-', '');
  const payment = recordPayment(b.id, 'refund', 'buyer', -b.token_amount, `REFUND${day}${String(b.id).padStart(6, '0')}`, b.cancelled_at);
  return { ...bookingJson(b), payment };
}

function agreementDues(u) {
  const { stamp_duty, registration_fee } = priceBreakdown(u);
  const property_cost = propertyCost(u);
  const ten_percent = roundHalfUp(property_cost / 10);
  const agreement_amount = ten_percent - BOOKING_TOKEN;
  const govt_charges = stamp_duty + registration_fee;
  return {
    property_cost, rera_percent: 10, ten_percent, token_paid: BOOKING_TOKEN, agreement_amount,
    stamp_duty, registration_fee, govt_charges, total_to_pay: agreement_amount + govt_charges,
  };
}

// The active booking, or the contract's error. buyerId = it must be this buyer's own.
function activeBooking(bookingId, buyerId = null) {
  const b = bookings.find((x) => x.id === Number(bookingId));
  if (!b) fail('Booking not found');
  if (buyerId !== null && b.buyer_id !== buyerId) fail('This is not your booking');
  if (b.status === 'cancelled') fail('This booking is cancelled');
  return b;
}

export function issueAllotment(token, bookingId) {
  requireRole(token, ['admin']);
  const b = activeBooking(bookingId);
  if (b.stage !== 'token_paid') fail('The allotment letter is already issued');
  const allotted_at = nowIso();
  Object.assign(b, { stage: 'allotted', allotted_at, allotment_no: documentNo('AL', b.id, allotted_at) });
  return bookingJson(b);
}

export function payAgreement(token, bookingId, reference) {
  const user = requireRole(token, ['buyer']);
  const b = activeBooking(bookingId, user.id);
  if (b.stage === 'token_paid') fail('Wait for your allotment letter');
  if (agreementPaid(b)) fail('Agreement amount already paid');
  const reference_no = cleanReference(reference);
  const dues = agreementDues(findUnit(b.unit_id));
  return {
    payments: [
      recordPayment(b.id, 'agreement', 'buyer', dues.agreement_amount, reference_no),
      recordPayment(b.id, 'govt_charges', 'buyer', dues.govt_charges, reference_no),
    ],
  };
}

export function registerAgreement(token, bookingId, registrationNo) {
  requireRole(token, ['admin']);
  const b = activeBooking(bookingId);
  if (b.agreement_signed_at) fail('The agreement is already registered');
  if (!agreementPaid(b)) fail('Buyer has not paid the agreement amount yet');
  const agreement_registration_no = String(registrationNo || '').trim();
  if (!agreement_registration_no) fail('registration_no is required');
  Object.assign(b, { stage: 'agreement_signed', agreement_registration_no, agreement_signed_at: nowIso() });
  return bookingJson(b);
}

// RBI: the LOAN amount picks the slab.
const LTV_SLABS = [[3000000, 90], [7500000, 80], [Infinity, 75]];
const ltvPercent = (loan) => LTV_SLABS.find(([limit]) => loan <= limit)[1];
const maxLoan = (cost) => Math.max(...LTV_SLABS.map(([limit, percent]) => Math.min(Math.floor((cost * percent) / 100), limit)));

function loanSummary(b, u, ps) {
  const cost = propertyCost(u);
  const loan = b.payment_plan === 'self' ? 0 : b.loan_amount;
  const paidBy = (payer) => ps.filter((p) => p.payer === payer && p.kind !== 'govt_charges').reduce((s, p) => s + p.amount, 0);
  return {
    property_cost: cost,
    max_ltv_percent: ltvPercent(maxLoan(cost)),
    max_loan: maxLoan(cost),
    loan_amount: loan,
    own_contribution: loan === null ? null : cost - loan,
    buyer_paid: paidBy('buyer'),
    bank_disbursed: paidBy('bank'),
    pre_emi: roundHalfUp((paidBy('bank') * (b.interest_rate || 0)) / 100 / 12),
  };
}

export function choosePaymentPlan(token, bookingId, data = {}) {
  const user = requireRole(token, ['buyer']);
  const b = activeBooking(bookingId, user.id);
  if (b.payment_plan) fail('Your payment plan is already set');
  if (b.stage !== 'agreement_signed') fail('Complete the agreement first');
  if (!['home_loan', 'self'].includes(data.plan)) fail('plan must be home_loan or self');
  if (data.plan === 'home_loan') {
    const bank_name = String(data.bank_name || '').trim();
    const sanction_reference = String(data.sanction_reference || '').trim();
    const { loan_amount, interest_rate, tenure_years } = data;
    if (!bank_name) fail('bank_name is required');
    if (!(loan_amount > 0)) fail('loan_amount must be more than 0');
    const percent = ltvPercent(loan_amount);
    if (loan_amount * 100 > propertyCost(findUnit(b.unit_id)) * percent) fail(`Loan cannot be more than ${percent}% of the property cost (RBI limit)`);
    if (!(interest_rate >= 5 && interest_rate <= 15)) fail('interest_rate must be between 5 and 15');
    if (!(tenure_years >= 5 && tenure_years <= 30)) fail('tenure_years must be between 5 and 30');
    if (!sanction_reference) fail('sanction_reference is required for a home loan');
    Object.assign(b, { bank_name, loan_amount, interest_rate, tenure_years, sanction_reference });
  }
  Object.assign(b, { payment_plan: data.plan, stage: 'plan_selected' });
  return bookingJson(b);
}

export function givePossession(token, bookingId) {
  requireRole(token, ['admin']);
  const b = activeBooking(bookingId);
  if (b.stage === 'possession') fail('The possession letter is already issued');
  const ready = milestones.filter((m) => m.project_id === findUnit(b.unit_id).project_id).every((m) => m.status === 'done' && m.proof_url
    && (m.seq === 1 || demands.some((d) => d.booking_id === b.id && d.milestone_id === m.id && d.status === 'paid')));
  if (b.stage !== 'plan_selected' || !ready) fail('All stages must be verified and paid before possession');
  const possession_at = nowIso();
  Object.assign(b, { stage: 'possession', possession_at, possession_letter_no: documentNo('PL', b.id, possession_at) });
  return bookingJson(b);
}

// The 10 steps and the buyer's next one – same texts as server/app/journey.py.
function journey(buyerId, b, ds) {
  const at = (current_step, next_step) => ({ current_step, next_step });
  if (!b || b.status === 'cancelled') {
    const visits = siteVisits.filter((v) => v.buyer_id === buyerId);
    if (visits.some((v) => v.decision === 'interested')) return at(5, 'Book your flat with the refundable token');
    if (visits.some((v) => v.status === 'checked_in' && v.decision === 'pending')) return at(4, 'Tell us if you want to book a flat');
    if (visits.some((v) => v.status === 'scheduled')) return at(3, 'Share the OTP with our team at your visit, or skip it for now');
    return at(1, visits.length ? 'Explore another flat and book a free site visit' : 'Explore our buildings and book a free site visit');
  }
  if (b.stage === 'token_paid') return at(6, 'Wait for your allotment letter. Nothing to pay now');
  if (b.stage === 'allotted') return at(7, agreementPaid(b) ? 'Aashray will register your Agreement for Sale' : 'Pay the agreement amount and the government charges');
  if (b.stage === 'agreement_signed') return at(8, 'Choose how you will pay: home loan or your own money');
  if (b.stage === 'possession') return at(10, 'Your home is ready. Welcome home!');
  const mine = ds.find((d) => d.buyer_share && !d.buyer_paid_at);
  if (mine) return at(9, `Pay your share for ${mine.milestone_name}`);
  const bank = ds.find((d) => d.bank_share && !d.bank_paid_at);
  if (bank) return at(9, `Your bank pays its share for ${bank.milestone_name}. Give them the demand letter`);
  return at(9, 'Nothing to pay now. The next demand letter comes after a stage is verified with a photo');
}

export function getMyBooking(token) {
  const user = requireRole(token, ['buyer']);
  const mine = bookings.filter((b) => b.buyer_id === user.id);
  if (mine.length === 0) return { booking: null, unit: null, project: null, demands: [], payments: [], agreement_dues: null, loan_summary: null, summary: null, ...journey(user.id, null, []) };
  const active = mine.filter((x) => x.status === 'confirmed');   // an active booking comes before a cancelled one
  const b = (active.length ? active : mine).reduce((a, c) => (c.booked_at > a.booked_at || (c.booked_at === a.booked_at && c.id > a.id) ? c : a));
  const u = findUnit(b.unit_id);
  const ds = demandsOf(b.id);
  const ps = payments.filter((p) => p.booking_id === b.id);
  const stagesPaid = ps.filter((p) => p.kind === 'stage').reduce((s, p) => s + p.amount, 0);
  return {
    booking: bookingJson(b),
    unit: unitJson(u),
    project: getProject(u.project_id),
    demands: ds,
    payments: clone(ps),
    agreement_dues: agreementDues(u),
    loan_summary: loanSummary(b, u, ps),
    summary: {
      total_price: priceBreakdown(u).total_price,
      paid_amount: ps.reduce((s, p) => s + p.amount, 0),
      pending_amount: ds.reduce((s, d) => s + d.amount, 0) - stagesPaid,
    },
    ...journey(user.id, b, ds),
  };
}

function seqOf(milestoneId) {
  const m = milestones.find((x) => x.id === milestoneId);
  return m ? m.seq : 0;
}
// Demands of one booking, sorted by milestone seq.
function demandsOf(bookingId) {
  return demands
    .filter((d) => d.booking_id === bookingId)
    .sort((a, b) => seqOf(a.milestone_id) - seqOf(b.milestone_id))
    .map(demandJson);
}

export function getAllBookings() {
  return [...bookings]
    .sort((a, b) => (a.booked_at < b.booked_at ? 1 : a.booked_at > b.booked_at ? -1 : b.id - a.id))
    .map(adminBookingJson);
}

// GET /api/milestones?project_id= (optional, default 1) – CONTRACT 8.7.
export function getMilestones(projectId = 1) {
  return milestones
    .filter((m) => m.project_id === Number(projectId))
    .sort((a, b) => a.seq - b.seq)
    .map(milestoneJson);
}

// GET /api/payment-demands?booking_id= (admin) – CONTRACT 8.7.
export function getPaymentDemands(token, bookingId) {
  requireRole(token, ['admin']);
  if (bookingId === null || bookingId === undefined || bookingId === '') fail('booking_id is required');
  const b = bookings.find((x) => x.id === Number(bookingId));
  if (!b) fail('Booking not found');
  return demandsOf(b.id);
}

export function uploadMilestoneProof(milestoneId, file) {
  const m = milestones.find((x) => x.id === Number(milestoneId));
  if (!m) fail('Milestone not found');
  if (!file) fail('Photo proof is required');
  const okType = ['image/jpeg', 'image/png'].includes(file.type) || /\.(jpe?g|png)$/i.test(file.name || '');
  if (!okType) fail('Only JPG or PNG photos are allowed');
  if (file.size > MAX_PHOTO_BYTES) fail('Photo must be smaller than 5 MB');
  if (m.status === 'done') fail('This milestone is already done');
  m.status = 'done';
  m.proof_url = typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : PROOF_PHOTO;
  m.completed_by = 3;
  m.completed_at = nowIso();
  return milestoneJson(m);
}

// Own share first (CONTRACT 10.6): token + agreement + every buyer share already asked for.
function splitShares(b, amount) {
  if (b.payment_plan === 'self') return { buyer_share: amount, bank_share: 0 };
  const own = propertyCost(findUnit(b.unit_id)) - b.loan_amount;
  const paid = payments.filter((p) => p.booking_id === b.id && ['token', 'agreement'].includes(p.kind)).reduce((s, p) => s + p.amount, 0);
  const asked = demands.filter((d) => d.booking_id === b.id).reduce((s, d) => s + d.buyer_share, 0);
  const buyer_share = Math.min(amount, Math.max(0, own - paid - asked));
  return { buyer_share, bank_share: amount - buyer_share };
}

export function createPaymentDemand(data = {}) {
  if (!data.due_date) fail('due_date is required');
  if (!DATE_RE.test(String(data.due_date)) || Number.isNaN(new Date(data.due_date).getTime())) {
    fail('due_date must be a date like 2027-01-20T00:00:00Z');
  }
  const b = activeBooking(data.booking_id);
  const m = milestones.find((x) => x.id === Number(data.milestone_id));
  if (!m) fail('Milestone not found');
  if (m.project_id !== findUnit(b.unit_id).project_id) fail('This milestone belongs to another project');
  if (b.stage !== 'plan_selected') fail('Buyer must choose a payment plan first');
  if (m.seq === 1) fail('Booking stage is paid through the token and agreement');
  if (m.status !== 'done' || !m.proof_url) fail('Cannot raise a demand: this milestone has no photo proof yet');
  if (demands.some((d) => d.booking_id === b.id && d.milestone_id === m.id)) {
    fail('A demand for this milestone already exists for this booking');
  }
  const id = Math.max(0, ...demands.map((x) => x.id)) + 1;
  const created_at = nowIso();
  const amount = roundHalfUp((propertyCost(findUnit(b.unit_id)) * m.percent_due) / 100);
  const d = {
    id, booking_id: b.id, milestone_id: m.id, letter_no: documentNo('DL', id, created_at), amount,
    ...splitShares(b, amount), due_date: data.due_date, status: 'due', created_at, paid_at: null,
  };
  demands.push(d);
  return demandJson(d);
}

function findDemand(demandId) {
  const d = demands.find((x) => x.id === Number(demandId));
  if (!d) fail('Payment demand not found');
  return d;
}
const sharePayment = (d, payer) => payments.find((p) => p.demand_id === d.id && p.payer === payer);

function recordShare(d, payer, reference) {
  const p = recordPayment(d.booking_id, 'stage', payer, d[`${payer}_share`], cleanReference(reference), nowIso(), d.id);
  const complete = ['buyer', 'bank'].every((x) => d[`${x}_share`] === 0 || sharePayment(d, x));
  Object.assign(d, { status: complete ? 'paid' : 'partially_paid', paid_at: complete ? p.paid_at : null });
  return p;
}

export function payMyShare(token, demandId, reference) {
  const user = requireRole(token, ['buyer']);
  const d = findDemand(demandId);
  if (bookings.find((x) => x.id === d.booking_id).buyer_id !== user.id) fail('This is not your payment');
  if (d.buyer_share === 0) fail('Nothing to pay from your side for this stage');
  if (sharePayment(d, 'buyer')) fail('Your share is already paid');
  return recordShare(d, 'buyer', reference);
}

export function recordBankDisbursement(token, demandId, reference) {
  requireRole(token, ['admin']);
  const d = findDemand(demandId);
  if (d.bank_share === 0) fail('This stage has no bank share');
  if (sharePayment(d, 'bank')) fail('Bank share already recorded');
  return recordShare(d, 'bank', reference);
}

// ======================= Phase 4 =======================
const GU_WORDS = /\b(ni andar|nu|che|chhe|joie|joiye|maa|kem|ketla|ghar|saru)\b/i;
const HI_WORDS = /\b(ke andar|ka|chahiye|mein|kitne|kitna|wala|wali|hai|dikhao)\b/i;

function detectLanguage(q) {
  if (/[\u0A80-\u0AFF]/.test(q)) return 'gu';
  if (/[\u0900-\u097F]/.test(q)) return 'hi';
  if (GU_WORDS.test(q)) return 'gu';
  if (HI_WORDS.test(q)) return 'hi';
  return 'en';
}

function parseQuestion(q) {
  const filters = {
    bhk: null, min_price: null, max_price: null, floor_min: null, floor_max: null,
    facing: null, senior_friendly: null, available_only: true,
  };
  const bhk = /([123])\s*-?\s*bhk/i.exec(q);
  if (bhk) filters.bhk = Number(bhk[1]);

  const money = /(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|લાખ|लाख|crores?|cr\b|કરોડ|करोड़)/i.exec(q);
  if (money) {
    const n = Number(money[1]);
    const isCrore = /crore|cr|કરોડ|करोड़/i.test(money[2]);
    const amount = Math.round(n * (isCrore ? 10000000 : 100000));
    // "under / ni andar / से कम" (and no word at all) = a maximum budget; "above / more than" = a minimum.
    if (/\b(above|over|more than|upar|thi vadhu|se zyada)\b|से ज़्यादा|से ज्यादा|થી વધુ/i.test(q)) filters.min_price = amount;
    else filters.max_price = amount;
  }

  if (/ground|\bG\b|ગ્રાઉન્ડ|ग्राउंड|भूतल/i.test(q)) {
    filters.floor_min = 0;
    filters.floor_max = 0;
  } else if (/low floor|lower floor|નીચ|नीचे/i.test(q)) {
    filters.floor_max = 2;
  }
  if (/senior|elder|old age|વડીલ|બુઝુર્ગ|બુજુર્ગ|बुजुर्ग|बुज़ुर्ग/i.test(q)) filters.senior_friendly = true;
  const facing = /\b(north|south|east|west)\b/i.exec(q);
  if (facing) filters.facing = facing[1].toLowerCase();
  return filters;
}

// Template reply built from the found rows only (CONTRACT 8.8): up to 5 unit_nos with their
// total price in lakh, then "and N more". The AI never writes prices itself.
function lakhText(total) {
  return (Math.round(total / 10000) / 10).toString();
}
function aiReply(language, found) {
  if (found.length === 0) {
    return {
      en: 'No flats match. Try a bigger budget or another BHK.',
      hi: 'कोई फ्लैट नहीं मिला। बड़ा बजट या दूसरा BHK आज़माएँ।',
      gu: 'કોઈ ફ્લેટ મળ્યો નથી. મોટું બજેટ અથવા બીજું BHK અજમાવો.',
    }[language];
  }
  const word = { en: 'lakh', hi: 'लाख', gu: 'લાખ' }[language];
  const list = found.slice(0, 5).map((u) => `${u.unit_no} (₹${lakhText(u.total_price)} ${word})`).join(', ');
  const rest = found.length - 5;
  const more = rest > 0 ? { en: ` and ${rest} more`, hi: ` और ${rest} और`, gu: ` અને ${rest} વધુ` }[language] : '';
  return {
    en: `Found ${found.length} flat${found.length > 1 ? 's' : ''}: ${list}${more}.`,
    hi: `${found.length} फ्लैट मिले: ${list}${more}.`,
    gu: `${found.length} ફ્લેટ મળ્યા: ${list}${more}.`,
  }[language];
}

// POST /api/ai/ask {question, project_id} – keyword parser, same search as the filters.
export function askAI(question, projectId = 1, spoken = null) {
  const q = (question || '').trim();
  if (!q) fail('question is required');
  if (q.length > 300) fail('question is too long (max 300 characters)');
  const language = spoken || detectLanguage(q);
  const filters = parseQuestion(q);
  const { unit_ids, count } = runSearch({ ...filters, project_id: Number(projectId) || 1 });
  const found = unit_ids.map((id) => unitJson(findUnit(id)));
  return { question: q, language, filters, unit_ids, count, reply: aiReply(language, found), source: 'fallback' };
}

// Voice needs the real server: the Sarvam key lives there.
export function transcribeAudio() { fail('Voice input is not available right now. Please type your question'); }
export function speakText() { fail('The Aashray voice is not available right now'); }

export function createSiteVisit(token, data = {}) {
  const user = requireRole(token, ['buyer']);
  if (data.unit_id !== null && data.unit_id !== undefined && !findUnit(data.unit_id)) fail('Flat not found');
  const at = new Date(data.visit_at);
  if (!data.visit_at || Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) fail('visit_at must be in the future');
  const slot = `${String(at.getUTCHours()).padStart(2, '0')}:${String(at.getUTCMinutes()).padStart(2, '0')}`;
  if (!SLOTS.includes(slot)) fail('slot must be 10:00, 12:00, 15:00 or 17:00');
  const v = {
    id: Math.max(0, ...siteVisits.map((x) => x.id)) + 1,
    buyer_id: user.id,
    unit_id: data.unit_id ?? null,
    visit_at: nowIso(at),
    visit_needs: Array.isArray(data.visit_needs) ? [...data.visit_needs] : [],
    otp: String(Math.floor(1000 + Math.random() * 9000)),
    status: 'scheduled',
    checked_in_at: null,
    created_at: nowIso(),
    decision: 'pending',
    decided_at: null,
  };
  siteVisits.push(v);
  return visitJson(v);
}

export function getSiteVisits(token) {
  const user = requireRole(token, ['buyer', 'admin']);
  const list = user.role === 'admin' ? siteVisits : siteVisits.filter((v) => v.buyer_id === user.id);
  return list.map(visitJson);
}

export function checkInVisit(visitId, otp) {
  const v = siteVisits.find((x) => x.id === Number(visitId));
  if (!v) fail('Visit not found');
  if (v.status === 'checked_in') fail('This visit is already checked in');
  if (String(otp || '').trim() !== v.otp) fail('Wrong OTP');
  v.status = 'checked_in';
  v.checked_in_at = nowIso();
  return visitJson(v);
}

// ======================= Phase 5-B =======================
export function skipVisitOtp(token, visitId) {
  const user = requireRole(token, ['buyer']);
  const v = siteVisits.find((x) => x.id === Number(visitId));
  if (!v) fail('Visit not found');
  if (v.buyer_id !== user.id) fail('This is not your visit');
  if (v.status === 'checked_in') fail('This visit is already checked in');
  v.status = 'checked_in';
  return visitJson(v);
}

export function decideVisit(token, visitId, decision) {
  const user = requireRole(token, ['buyer']);
  const v = siteVisits.find((x) => x.id === Number(visitId));
  if (!v) fail('Visit not found');
  if (v.buyer_id !== user.id) fail('This is not your visit');
  if (!['interested', 'not_interested'].includes(decision)) fail('decision must be interested or not_interested');
  if (v.status !== 'checked_in') fail('Finish your site visit first');
  v.decision = decision;
  v.decided_at = nowIso();
  return visitJson(v);
}

export function getBookingEligibility(token, unitId) {
  const user = requireRole(token, ['buyer']);
  const u = findUnit(unitId);
  if (!u) fail('Flat not found');
  const visits = siteVisits.filter((v) => v.buyer_id === user.id && findUnit(v.unit_id)?.project_id === u.project_id);
  const done = visits.filter((v) => v.status === 'checked_in');
  const yes = done.find((v) => v.decision === 'interested');
  if (yes) return { can_book: true, reason: null, visit_id: yes.id };
  let reason = 'Book a free site visit first';
  if (done.length) reason = 'Tell us if you liked the visit to continue';
  else if (visits.length) reason = 'Your visit is scheduled – booking opens after the visit';
  return { can_book: false, reason, visit_id: null };
}

function ensureCanBook(token, unitId) {
  const answer = getBookingEligibility(token, unitId);
  if (!answer.can_book) fail(answer.reason);
}

// GET /api/admin/summary?project_id= (CONTRACT 8.8) – numbers for ONE project.
export function getAdminSummary(projectId = 1) {
  freeExpiredHolds();
  const pid = Number(projectId) || 1;
  const pUnits = units.filter((u) => u.project_id === pid);
  const builtFloors = findProject(pid)?.built_floors ?? null;
  const unitIds = new Set(pUnits.map((u) => u.id));
  const confirmed = bookings.filter((b) => b.status === 'confirmed' && unitIds.has(b.unit_id));
  const confirmedIds = new Set(confirmed.map((b) => b.id));
  const received = payments.filter((p) => confirmedIds.has(p.booking_id));
  const sum = (list) => list.reduce((s, x) => s + x.amount, 0);
  return {
    total_units: pUnits.length,
    available_units: pUnits.filter((u) => shownStatus(u, builtFloors) === 'available').length,
    under_construction_units: pUnits.filter((u) => shownStatus(u, builtFloors) === 'under_construction').length,
    on_hold_units: pUnits.filter((u) => u.status === 'on_hold').length,
    booked_units: pUnits.filter((u) => u.status === 'booked').length,
    total_collected: sum(received.filter((p) => p.kind !== 'govt_charges')),
    total_pending: sum(demands.filter((d) => confirmedIds.has(d.booking_id))) - sum(received.filter((p) => p.kind === 'stage')),
    pending_proofs: milestones.filter((m) => m.project_id === pid && m.status === 'pending').length,
  };
}

// ======================= Phase 5-A =======================
const company = {
  id: 1,
  name: 'Aashray',
  tagline: 'A Little help, A better Life',
  about: 'Aashray builds honest homes across India – real area, true price, proof before payment.',
  headquarters: 'Ahmedabad, Gujarat',
  logo_url: null,
  founded_year: null,
  created_at: '2026-12-30T10:00:00Z',
};
const room = (name, length_ft, width_ft) => ({ name, length_ft, width_ft });
const DEFAULT_ROOMS = {
  1: [room('Living', 14, 12), room('Kitchen', 9, 8), room('Bedroom 1', 12, 11), room('Bath 1', 7, 5), room('Balcony', 8, 4)],
  2: [room('Living', 16, 12), room('Kitchen', 10, 8), room('Bedroom 1', 12, 11), room('Bedroom 2', 11, 10), room('Bath 1', 7, 5), room('Bath 2', 7, 5), room('Balcony', 10, 4)],
  3: [room('Living', 18, 14), room('Kitchen', 11, 9), room('Bedroom 1', 14, 12), room('Bedroom 2', 12, 11), room('Bedroom 3', 12, 10), room('Bath 1', 8, 5), room('Bath 2', 7, 5), room('Balcony', 12, 5)],
};
const floorPlans = [1, 2, 3].map((bhk) => ({ id: bhk, project_id: 1, bhk, image_url: null, rooms: DEFAULT_ROOMS[bhk], created_at: '2026-12-30T10:00:00Z' }));

function photoUrl(file) {
  if (!file) fail('Photo proof is required');
  if (!['image/jpeg', 'image/png'].includes(file.type)) fail('Only JPG or PNG photos are allowed');
  if (file.size > MAX_PHOTO_BYTES) fail('Photo must be smaller than 5 MB');
  return URL.createObjectURL(file);
}
function requireProject(projectId) {
  const p = findProject(projectId);
  if (!p) fail('Project not found');
  return p;
}

export const getCompany = () => clone(company);

export function updateCompany(token, data = {}) {
  requireRole(token, ['admin']);
  const text = (v) => String(v ?? '').trim() || null;
  if (!text(data.name)) fail('name is required');
  for (const key of ['name', 'tagline', 'about', 'headquarters']) company[key] = text(data[key]);
  company.founded_year = data.founded_year ?? null;
  return clone(company);
}

export function uploadCompanyLogo(token, file) {
  requireRole(token, ['admin']);
  company.logo_url = photoUrl(file);
  return clone(company);
}

export function updateProject(token, projectId, data = {}) {
  requireRole(token, ['admin']);
  const p = requireProject(projectId);
  const styles = ['courtyard', 'modern_glass', 'brick_classic', 'slim_tower'];
  if (data.style && !styles.includes(data.style)) fail('style must be courtyard, modern_glass, brick_classic or slim_tower');
  const colours = ['primary_color', 'secondary_color', 'roof_color'];
  if (colours.some((k) => data[k] && !/^#[0-9a-f]{6}$/i.test(data[k]))) fail('Colours must be hex like #A1B2C3');
  if (data.built_floors < 0 || data.built_floors > p.floors_per_tower) fail('built_floors must be 0 to floors_per_tower');
  for (const key of ['style', ...colours, 'built_floors']) if (data[key] !== undefined && data[key] !== null) p[key] = data[key];
  return projectJson(p);
}

export function uploadProjectPhoto(token, projectId, file) {
  requireRole(token, ['admin']);
  const url = photoUrl(file);
  const p = requireProject(projectId);
  p.photo_url = url;
  return projectJson(p);
}

export function getFloorPlans(projectId) {
  const p = requireProject(projectId);
  return floorPlans.filter((x) => x.project_id === p.id).sort((a, b) => a.bhk - b.bhk).map(clone);
}

export function saveFloorPlan(token, projectId, bhk, rooms, file) {
  requireRole(token, ['admin']);
  const p = requireProject(projectId);
  if (![1, 2, 3].includes(Number(bhk))) fail('bhk must be 1, 2 or 3');
  if (!Array.isArray(rooms) || rooms.length < 2) fail('Add at least 2 rooms');
  const okLength = (v) => typeof v === 'number' && v >= 1 && v <= 60;
  if (rooms.some((r) => !String(r.name ?? '').trim() || !okLength(r.length_ft) || !okLength(r.width_ft))) {
    fail('Each room needs a name, length_ft and width_ft (1–60)');
  }
  const image = file ? photoUrl(file) : null;
  let plan = floorPlans.find((x) => x.project_id === p.id && x.bhk === Number(bhk));
  if (!plan) {
    plan = { id: floorPlans.length + 1, project_id: p.id, bhk: Number(bhk), image_url: null };
    floorPlans.push(plan);
  }
  Object.assign(plan, { rooms: clone(rooms), created_at: nowIso(), image_url: image || plan.image_url });
  return clone(plan);
}
