// Fixed rules of the buying flow (CONTRACT 10.3). The backend enforces them; these are for the screens.
export const BOOKING_TOKEN = 51000;
export const REFUND_RULE = 'Full refund if you cancel within 15 days, before the agreement.';
export const RECORDED_NOTE = 'Recorded payment – real bank/UPI integration can plug in here';

export const UTR_ERROR = 'Enter a valid UTR / reference number (12–22 letters or digits)';
export const isReference = (text) => /^[A-Za-z0-9]{12,22}$/.test((text || '').trim());

export const STAGE_LABEL = {
  token_paid: 'Token paid',
  allotted: 'Allotment letter issued',
  agreement_signed: 'Agreement signed',
  plan_selected: 'Payment plan set',
  possession: 'Possession given',
};
export const stageLabel = (booking) => (booking.status === 'cancelled' ? 'Cancelled' : STAGE_LABEL[booking.stage]);

export const BANKS = [
  'SBI', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'Bank of Baroda', 'LIC Housing Finance',
];
