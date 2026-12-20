export const G = [
  ['Student Clubs', 0.5, 'sem', ['AeroKLE Club', 'Motorsports Club', 'Coding Club', 'AI/ML Club', 'Robotics Club', 'Drama Club']],
  ['Physical Training & Wellness', 1, 'yr', ['NCC', 'Sports', 'Gym & Fitness Programmes', 'Yoga & Meditation Sessions', 'Mental Health & Stress Management']],
  ['Community Service / Social Outreach', 1, 'yr', ['NSS', 'Village Immersion', 'NGO Work', 'Social Campaigns']],
  ['Scholarly Engagement & Professional Growth', 0.5, 'sem', ['Hackathons', 'MOOC Courses', 'Online Courses (non-MOOC)', 'Paper Presentations', 'Technical Competitions', 'Product Building / Prototyping', 'Professional Societies', 'Organising Teams (Event Management)']],
  ['IKS — Indian Knowledge Systems', 0.5, 'sem', ['IKS Concepts & Applications in Engineering', 'IKS Concepts & Applications in Science', 'IKS & HR Management']],
  ['UVH — Universal Human Values', 0.5, 'sem', ['Human Values and Professional Ethics', 'Universal Human Values', 'Exploring Human Values']],
  ['Cultural & Literary Activities', 0.5, 'sem', ['Cultural Events', 'Drama', 'Dance', 'Music', 'Theatre', 'Literary Activities', 'Fine Arts']],
  ['Special Achievements', 1.5, 'sem', ['International Awards', 'International Participation', 'National Awards', 'State Awards']]
];

export const CATS = G.map((g) => g[0]);

export const ST = {
  advisor: 'With Faculty Advisor',
  hod: 'With HOD',
  approved: 'Approved (SA)',
  rejected: 'Not approved (NS)'
};

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 500e3;
export const MAX_CREDITS = 3;

// ---------- API helpers ----------
// Identity lives in an HttpOnly session cookie set by the server; the browser never stores a user id.
export async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  let data = {};
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/login')) window.dispatchEvent(new Event('kle-unauthorized'));
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

const q = (route, path) => `/api/${route}?path=${encodeURIComponent(path)}`;

// Read-only: all changes go through dedicated, server-validated endpoints.
export const getCol = async (colPath) =>
  (await api('GET', q('col', colPath))).docs.map((d) => ({ id: d.id, ...d.data }));

// ---------- formatting ----------
export const fmt = (t) =>
  t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export const fmtShortDate = (t) =>
  t ? new Date(t).toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

// strips a leading emoji / pictograph from notification text
export const cleanText = (s) =>
  String(s || '').replace(
    /^[\p{Emoji_Presentation}\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D]+\s*/u,
    ''
  );

// ---------- small collection helpers ----------
export function groupBy(list, keyFn) {
  const m = new Map();
  for (const x of list) {
    const k = keyFn(x);
    const bucket = m.get(k);
    if (bucket) bucket.push(x);
    else m.set(k, [x]);
  }
  return m;
}

// ---------- credit rules ----------
// The official slabs, caps and credit award are enforced by the server (policy.js).
// Frontend checks in validation.js are only for early feedback.

// Index of which students have applied, so the zero-credit check is O(1) per student.
// An appeal without a semester counts for every semester (same as the original check).
export function indexApplied(appeals) {
  const idx = new Map();
  for (const a of appeals) {
    let e = idx.get(a.sid);
    if (!e) idx.set(a.sid, (e = { any: false, sems: new Set() }));
    if (a.sem) e.sems.add(Number(a.sem));
    else e.any = true;
  }
  return idx;
}

export function hasNoCreditsOrApplications(student, applied) {
  if (!student || student.role !== 'st') return false;
  const sem = Number(student.sem || 0);
  if (sem < 3) return false;
  const e = applied.get(student.id);
  return Number(student.credits || 0) <= 0 && !(e && (e.any || e.sems.has(sem)));
}

export function dataToBlobUrl(dataUrl) {
  const p = String(dataUrl || '').split(',');
  const hdr = p[0] || '';
  const b64 = p[1] || '';
  const mime = (hdr.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { url: URL.createObjectURL(new Blob([bytes], { type: mime })), mime };
}
