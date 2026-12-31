import * as mock from './mockData.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
const TOKEN_KEY = 'aashray_token';

const delay = (ms = 300) => new Promise((r) => setTimeout(r, ms));
async function mockCall(fn) { await delay(); return fn(); }   // mock fns throw Error(contract text) on errors

export function getToken() { return sessionStorage.getItem(TOKEN_KEY); }
export function fileUrl(path) {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  if (USE_MOCK) return path;               // mock uses full URLs or /public paths
  return API_URL + path;
}

async function request(method, path, body, isForm = false) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    if (isForm) payload = body;
    else { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  }
  let res;
  try { res = await fetch(API_URL + path, { method, headers, body: payload }); }
  catch { throw new Error('Cannot reach the server. Is the backend running?'); }
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}

function photoForm(file, field = 'photo') {
  const form = new FormData();
  if (file) form.append(field, file);
  return form;
}

// ---------- Phase 1 ----------
export const getHealth = () => USE_MOCK ? mockCall(() => ({ status: 'ok' })) : request('GET', '/api/health');
export const getProject = (projectId) => USE_MOCK ? mockCall(() => mock.getProject(projectId)) : request('GET', `/api/projects/${projectId}`);
export const getUnits = async (projectId = 1) => USE_MOCK ? mockCall(() => mock.getUnits(projectId)) : (await request('GET', `/api/units?project_id=${projectId}`)).units;
export const getUnit = (unitId) => USE_MOCK ? mockCall(() => mock.getUnit(unitId)) : request('GET', `/api/units/${unitId}`);

// ---------- Phase 2 ----------
export async function login(email, password, role) {
  const data = USE_MOCK ? await mockCall(() => mock.login(email, password, role))
                        : await request('POST', '/api/auth/login', { email, password, role });
  sessionStorage.setItem(TOKEN_KEY, data.token);
  return data;
}
export function logout() { sessionStorage.removeItem(TOKEN_KEY); }
export const getMe = async () => USE_MOCK ? mockCall(() => mock.getMe(getToken())) : (await request('GET', '/api/auth/me')).user;
export const searchUnits = (filters) => USE_MOCK ? mockCall(() => mock.searchUnits(filters)) : request('POST', '/api/units/search', filters);
export const getProjects = async () => USE_MOCK ? mockCall(() => mock.getProjects()) : (await request('GET', '/api/projects')).projects;
export const createProject = (data) => USE_MOCK ? mockCall(() => mock.createProject(getToken(), data)) : request('POST', '/api/projects', data);

// ---------- Phase 3 ----------
export const holdUnit = (unitId) => USE_MOCK ? mockCall(() => mock.holdUnit(getToken(), unitId)) : request('POST', `/api/units/${unitId}/hold`);
export const releaseHold = (unitId) => USE_MOCK ? mockCall(() => mock.releaseHold(getToken(), unitId)) : request('DELETE', `/api/units/${unitId}/hold`);
export const createBooking = (data) => USE_MOCK ? mockCall(() => mock.createBooking(getToken(), data)) : request('POST', '/api/bookings', data);
export const cancelBooking = (bookingId) => USE_MOCK ? mockCall(() => mock.cancelBooking(getToken(), bookingId)) : request('POST', `/api/bookings/${bookingId}/cancel`);
export const issueAllotment = (bookingId) => USE_MOCK ? mockCall(() => mock.issueAllotment(getToken(), bookingId)) : request('POST', `/api/bookings/${bookingId}/allotment`);
export const payAgreement = async (bookingId, reference_no) => (USE_MOCK ? await mockCall(() => mock.payAgreement(getToken(), bookingId, reference_no)) : await request('POST', `/api/bookings/${bookingId}/agreement-payment`, { reference_no })).payments;
export const registerAgreement = (bookingId, registration_no) => USE_MOCK ? mockCall(() => mock.registerAgreement(getToken(), bookingId, registration_no)) : request('POST', `/api/bookings/${bookingId}/agreement`, { registration_no });
export const givePossession = (bookingId) => USE_MOCK ? mockCall(() => mock.givePossession(getToken(), bookingId)) : request('POST', `/api/bookings/${bookingId}/possession`);
export const choosePaymentPlan = (bookingId, data) => USE_MOCK ? mockCall(() => mock.choosePaymentPlan(getToken(), bookingId, data)) : request('POST', `/api/bookings/${bookingId}/payment-plan`, data);
export const getMyBooking = () => USE_MOCK ? mockCall(() => mock.getMyBooking(getToken())) : request('GET', '/api/bookings/mine');
export const getBookingEligibility = (unitId) => USE_MOCK ? mockCall(() => mock.getBookingEligibility(getToken(), unitId)) : request('GET', `/api/bookings/eligibility?unit_id=${unitId}`);
export const getAllBookings = async () => USE_MOCK ? mockCall(() => mock.getAllBookings()) : (await request('GET', '/api/bookings')).bookings;
export const getMilestones = async (projectId = 1) => USE_MOCK ? mockCall(() => mock.getMilestones(projectId)) : (await request('GET', `/api/milestones?project_id=${projectId}`)).milestones;
export const getPaymentDemands = async (bookingId) => USE_MOCK ? mockCall(() => mock.getPaymentDemands(getToken(), bookingId)) : (await request('GET', `/api/payment-demands?booking_id=${bookingId}`)).payment_demands;
export function uploadMilestoneProof(milestoneId, file) {
  if (USE_MOCK) return mockCall(() => mock.uploadMilestoneProof(milestoneId, file));
  return request('POST', `/api/milestones/${milestoneId}/proof`, photoForm(file), true);
}
export const createPaymentDemand = (data) => USE_MOCK ? mockCall(() => mock.createPaymentDemand(data)) : request('POST', '/api/payment-demands', data);
export const payMyShare = (demandId, reference_no) => USE_MOCK ? mockCall(() => mock.payMyShare(getToken(), demandId, reference_no)) : request('POST', `/api/payment-demands/${demandId}/buyer-payment`, { reference_no });
export const recordBankDisbursement = (demandId, reference_no) => USE_MOCK ? mockCall(() => mock.recordBankDisbursement(getToken(), demandId, reference_no)) : request('POST', `/api/payment-demands/${demandId}/bank-disbursement`, { reference_no });

// ---------- Phase 4 ----------
export const askAI = (question, projectId = 1, language = null) => USE_MOCK ? mockCall(() => mock.askAI(question, projectId, language)) : request('POST', '/api/ai/ask', { question, project_id: projectId, language });
export const transcribeAudio = (blob) => USE_MOCK ? mockCall(() => mock.transcribeAudio()) : request('POST', '/api/ai/transcribe', photoForm(blob, 'audio'), true);
export const speakText = (text, language) => USE_MOCK ? mockCall(() => mock.speakText()) : request('POST', '/api/ai/speak', { text, language });
export const createSiteVisit = (data) => USE_MOCK ? mockCall(() => mock.createSiteVisit(getToken(), data)) : request('POST', '/api/site-visits', data);
export const getSiteVisits = async () => USE_MOCK ? mockCall(() => mock.getSiteVisits(getToken())) : (await request('GET', '/api/site-visits')).site_visits;
export const checkInVisit = (visitId, otp) => USE_MOCK ? mockCall(() => mock.checkInVisit(visitId, otp)) : request('POST', `/api/site-visits/${visitId}/check-in`, { otp });
export const skipVisitOtp = (visitId) => USE_MOCK ? mockCall(() => mock.skipVisitOtp(getToken(), visitId)) : request('POST', `/api/site-visits/${visitId}/skip-otp`);
export const decideVisit = (visitId, decision) => USE_MOCK ? mockCall(() => mock.decideVisit(getToken(), visitId, decision)) : request('POST', `/api/site-visits/${visitId}/decision`, { decision });
export const getAdminSummary = (projectId = 1) => USE_MOCK ? mockCall(() => mock.getAdminSummary(projectId)) : request('GET', `/api/admin/summary?project_id=${projectId}`);

// ---------- Phase 5-A ----------
export const getCompany = () => USE_MOCK ? mockCall(() => mock.getCompany()) : request('GET', '/api/company');
export const updateCompany = (data) => USE_MOCK ? mockCall(() => mock.updateCompany(getToken(), data)) : request('PUT', '/api/company', data);
export const uploadCompanyLogo = (file) => USE_MOCK ? mockCall(() => mock.uploadCompanyLogo(getToken(), file)) : request('POST', '/api/company/logo', photoForm(file), true);
export const updateProject = (id, data) => USE_MOCK ? mockCall(() => mock.updateProject(getToken(), id, data)) : request('PATCH', `/api/projects/${id}`, data);
export const uploadProjectPhoto = (id, file) => USE_MOCK ? mockCall(() => mock.uploadProjectPhoto(getToken(), id, file)) : request('POST', `/api/projects/${id}/photo`, photoForm(file), true);
export const getFloorPlans = async (projectId) => USE_MOCK ? mockCall(() => mock.getFloorPlans(projectId)) : (await request('GET', `/api/projects/${projectId}/floor-plans`)).floor_plans;
export function saveFloorPlan(projectId, bhk, rooms, file) {
  if (USE_MOCK) return mockCall(() => mock.saveFloorPlan(getToken(), projectId, bhk, rooms, file));
  const form = photoForm(file, 'image');
  form.append('bhk', bhk);
  form.append('rooms', JSON.stringify(rooms));
  return request('POST', `/api/projects/${projectId}/floor-plans`, form, true);
}
