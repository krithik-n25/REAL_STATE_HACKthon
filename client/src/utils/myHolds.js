// Which flats THIS tab's buyer is holding. The Unit shape has no held_by (CONTRACT 4),
// so the frontend remembers the holds it made itself. sessionStorage = per tab, like the token.
// The backend still decides everything – this only picks the right button text.

const key = (userId) => `aashray_holds_${userId}`;

function read(userId) {
  try { return JSON.parse(sessionStorage.getItem(key(userId))) || {}; } catch { return {}; }
}
function write(userId, holds) {
  try { sessionStorage.setItem(key(userId), JSON.stringify(holds)); } catch { /* ignore */ }
}

export function rememberHold(userId, unitId, holdUntil) {
  if (!userId) return;
  write(userId, { ...read(userId), [unitId]: holdUntil });
}

export function forgetHold(userId, unitId) {
  if (!userId) return;
  const holds = read(userId);
  delete holds[unitId];
  write(userId, holds);
}

export function isMyHold(userId, unitId) {
  if (!userId) return false;
  const until = read(userId)[unitId];
  return !!until && new Date(until).getTime() > Date.now();
}
