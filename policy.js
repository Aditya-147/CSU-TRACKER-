'use strict';
// Official CSU credit policy, enforced on the server.
// NOTE: slabs / caps below mirror the values that were previously hard-coded in the frontend.
// Verify them against the latest official CSU policy document before real use.

const MAX_CREDITS = 3;            // degree total
const MAX_PER_SEM = 2;            // credits per semester
const MIN_SEM = 3;                // CSU opens from semester 3
const MAX_FILES = 5;
const MAX_FILE_BYTES = 500e3;     // 500 KB per file

// index = group id (gid). cap = credits per period ('sem' | 'yr'); acts = number of sub-activities.
const GROUPS = [
  { name: 'Student Clubs', cap: 0.5, period: 'sem', acts: 6 },
  { name: 'Physical Training & Wellness', cap: 1, period: 'yr', acts: 5 },
  { name: 'Community Service / Social Outreach', cap: 1, period: 'yr', acts: 4 },
  { name: 'Scholarly Engagement & Professional Growth', cap: 0.5, period: 'sem', acts: 8 },
  { name: 'IKS — Indian Knowledge Systems', cap: 0.5, period: 'sem', acts: 3 },
  { name: 'UVH — Universal Human Values', cap: 0.5, period: 'sem', acts: 3 },
  { name: 'Cultural & Literary Activities', cap: 0.5, period: 'sem', acts: 7 },
  { name: 'Special Achievements', cap: 1.5, period: 'sem', acts: 4 }
];
const SPECIAL_GID = 7;

const BANNED_WORDS = new Set([
  'test', 'testing', 'tested', 'trial', 'demo', 'dummy', 'sample', 'asdf', 'qwer', 'qwerty', 'zxcv',
  'abcd', 'abc', 'xyz', 'temp', 'random', 'nothing', 'none', 'nil', 'na', 'hello', 'hi', 'hey',
  'check', 'checking', 'foo', 'bar', 'baz', 'lorem', 'ipsum', 'lol', 'idk', 'ok', 'okay', 'aaa',
  'bbb', 'xxx', 'yyy', 'zzz', 'spam'
]);

function hasGibberish(text) {
  if (/(.)\1{3,}/i.test(text)) return true;
  const words = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  if (!words.length) return true;
  if (words.some((w) => BANNED_WORDS.has(w))) return true;
  return /^[a-z]{1,2}(\s+[a-z]{1,2})+$/i.test(text.trim());
}

function hoursToCredit(gid, hours) {
  const h = Number(hours);
  if (!Number.isFinite(h) || h < 23) return 0;
  if (gid === SPECIAL_GID) return h <= 45 ? 0.5 : 0;
  return Math.floor((h / 45) * 2) / 2;
}

function validHourBand(gid, hours) {
  const h = Number(hours);
  if (!Number.isInteger(h)) return false;
  if (gid === SPECIAL_GID) return h >= 23 && h <= 45;
  return (h >= 23 && h <= 30) || (h >= 45 && h <= 55) || (h >= 68 && h <= 75) || h === 90;
}

const sameYear = (a, b) => Math.ceil(a / 2) === Math.ceil(b / 2);
const creditOf = (a) => Number(a.status === 'approved' ? a.aw ?? a.cr ?? 0 : a.cr || 0);

// What this student may still claim, given earned + pending appeals (rejected ones don't count).
function eligibility(user, myAppeals, gid) {
  const active = myAppeals.filter((a) => a.status !== 'rejected');
  const pendingCr = active
    .filter((a) => a.status === 'advisor' || a.status === 'hod')
    .reduce((t, a) => t + Number(a.cr || 0), 0);
  const approvedCr = Number(user.credits || 0);
  const semUsed = active.filter((a) => a.sem === user.sem).reduce((t, a) => t + creditOf(a), 0);
  const grp = GROUPS[gid];
  const groupUsed = active
    .filter((a) => a.gid === gid && (grp.period === 'yr' ? sameYear(a.sem || 3, user.sem) : a.sem === user.sem))
    .reduce((t, a) => t + creditOf(a), 0);
  const remainingDegreeCr = Math.max(0, MAX_CREDITS - (approvedCr + pendingCr));
  const remainingSemCr = Math.max(0, MAX_PER_SEM - semUsed);
  const remainingGroupCr = Math.max(0, grp.cap - groupUsed);
  const maxAllowedCr = Math.min(remainingDegreeCr, remainingSemCr, remainingGroupCr);
  return { approvedCr, pendingCr, semUsed, groupUsed, remainingDegreeCr, remainingSemCr, remainingGroupCr, maxAllowedCr };
}

// Validates an appeal request. Returns { error } or { value } (value holds the server-computed credit).
function validateAppeal({ user, myAppeals, body }) {
  const gid = Number(body.g);
  const cid = Number(body.c);
  if (!Number.isInteger(gid) || !GROUPS[gid]) return { error: 'Invalid activity group.' };
  if (!Number.isInteger(cid) || cid < 0 || cid >= GROUPS[gid].acts) return { error: 'Invalid activity.' };
  if ((user.sem || 0) < MIN_SEM) return { error: 'CSU registration opens from Semester 3 for UG students.' };

  const elig = eligibility(user, myAppeals, gid);
  if (elig.maxAllowedCr < 0.5) {
    if (elig.remainingDegreeCr < 0.5) return { error: `Degree CSU limit (${MAX_CREDITS} cr) is already covered by earned and pending credits.` };
    if (elig.remainingSemCr < 0.5) return { error: `Semester ${user.sem} CSU limit (${MAX_PER_SEM} cr) is already reached.` };
    return { error: `Group cap (${GROUPS[gid].cap} cr / ${GROUPS[gid].period === 'yr' ? 'year' : 'sem'}) is already reached.` };
  }

  const hours = Number(body.hours);
  if (!Number.isInteger(hours) || hours < 23) return { error: 'Enter valid whole engagement hours (minimum 23h for 0.5 credit).' };
  if (!validHourBand(gid, hours)) {
    return { error: gid === SPECIAL_GID
      ? 'For this group, enter whole hours between 23 and 45 (0.5 credit).'
      : 'Hours must fall in an official CSU slab: 23–30h (0.5 cr), 45–55h (1.0 cr), 68–75h (1.5 cr) or 90h (2.0 cr).' };
  }
  const cr = hoursToCredit(gid, hours);
  if (cr < 0.5 || cr > elig.maxAllowedCr) return { error: `Requested ${cr} credit(s) exceeds your remaining eligible cap (${elig.maxAllowedCr} cr).` };

  const title = String(body.title || '').trim().replace(/\s+/g, ' ');
  const words = title.match(/[a-zA-Z]{2,}/g) || [];
  const letters = (title.match(/[a-zA-Z]/g) || []).length;
  if (title.length < 8 || title.length > 150 || words.length < 2 || letters < title.length * 0.55) {
    return { error: 'Enter a specific, real activity title (8–150 characters, at least 2 meaningful words).' };
  }
  if (hasGibberish(title)) return { error: 'Please enter a genuine activity title.' };
  if (myAppeals.some((a) => a.status !== 'rejected' && String(a.title || '').trim().toLowerCase() === title.toLowerCase())) {
    return { error: 'You already have an active or approved appeal with this exact activity title.' };
  }

  const desc = String(body.desc || '').trim().replace(/\s+/g, ' ');
  const dWords = desc.match(/[a-zA-Z]{2,}/g) || [];
  if (desc.length < 40 || desc.length > 2000 || dWords.length < 8 || new Set(dWords.map((w) => w.toLowerCase())).size < 6) {
    return { error: 'Description must be 40–2000 characters (8+ words) explaining your participation, dates and role.' };
  }
  if (hasGibberish(desc)) return { error: 'Description appears invalid or contains placeholder text.' };
  if (desc.toLowerCase() === title.toLowerCase()) return { error: 'Description cannot just repeat the activity title.' };

  return { value: { gid, cid, hours, cr, title, desc } };
}

// Final credit the HOD approval actually awards (respects group / semester / degree caps).
function computeAward(appeal, student, studentAppeals) {
  const grp = GROUPS[appeal.gid] || GROUPS[3];
  const per = grp.period === 'sem' ? (x) => x.sem === appeal.sem : (x) => sameYear(x.sem, appeal.sem);
  const others = studentAppeals.filter((x) => x.status === 'approved' && x.id !== appeal.id);
  const sum = (l) => l.reduce((t, x) => t + (x.aw || 0), 0);
  return Math.max(0, Math.min(
    appeal.cr || 1,
    grp.cap - sum(others.filter((x) => x.gid === appeal.gid && per(x))),
    MAX_PER_SEM - sum(others.filter((x) => x.sem === appeal.sem)),
    MAX_CREDITS - (student.credits || 0)
  ));
}

// ---------- uploaded files ----------
function detectType(buf) {
  const s = (a, b) => buf.slice(a, b).toString('latin1');
  if (s(0, 4) === '%PDF') return { mime: 'application/pdf', ext: '.pdf' };
  if (buf[0] === 0x89 && s(1, 4) === 'PNG') return { mime: 'image/png', ext: '.png' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: '.jpg' };
  if (s(0, 4) === 'GIF8') return { mime: 'image/gif', ext: '.gif' };
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return { mime: 'image/webp', ext: '.webp' };
  if (s(0, 4) === 'PK\u0003\u0004') return { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: '.docx' };
  return null;
}

// Verifies size / count / real file type and returns safe copies: [{ name, data }].
function sanitizeFiles(files, { min = 0 } = {}) {
  if (files === undefined || files === null) files = [];
  if (!Array.isArray(files)) return { error: 'Invalid files.' };
  if (files.length < min) return { error: `Attach at least ${min} supporting document${min > 1 ? 's' : ''}.` };
  if (files.length > MAX_FILES) return { error: `Maximum ${MAX_FILES} documents allowed.` };
  const out = [];
  for (const f of files) {
    const m = /^data:[^;,]*;base64,([A-Za-z0-9+/=\s]+)$/.exec(String(f?.data || ''));
    if (!m) return { error: 'Invalid file upload.' };
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length < 100) return { error: 'An uploaded file is empty or invalid.' };
    if (buf.length > MAX_FILE_BYTES) return { error: `${String(f.name || 'File').slice(0, 60)} exceeds 500 KB.` };
    const type = detectType(buf);
    if (!type) return { error: 'Only PDF, image (PNG/JPG/GIF/WEBP) or Word (.docx) files are allowed.' };
    let name = String(f.name || 'document').split(/[\\/]/).pop().replace(/[^\w.\- ()]/g, '_').slice(0, 100) || 'document';
    if (!name.toLowerCase().endsWith(type.ext) && !(type.ext === '.jpg' && /\.jpe?g$/i.test(name))) name += type.ext;
    out.push({ name, data: `data:${type.mime};base64,${buf.toString('base64')}` });
  }
  return { files: out };
}

module.exports = {
  MAX_CREDITS, MAX_PER_SEM, MIN_SEM, MAX_FILES, MAX_FILE_BYTES, GROUPS,
  hoursToCredit, validHourBand, eligibility, validateAppeal, computeAward, sanitizeFiles
};
