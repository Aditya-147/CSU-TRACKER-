
'use strict';
require('dotenv').config();

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const policy = require('./policy');
const { connectDB } = require('./db');
const { User, Appeal, Notification, Event, Ledger, Audit } = require('./models');

const MODELS = {
  users: User, appeals: Appeal, notifs: Notification,
  events: Event, ledger: Ledger, audit: Audit
};

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const FILES_DIR = path.join(DATA_DIR, 'files');
const MAX_BODY = 15 * 1024 * 1024;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const COOKIE = 'kle_sid';
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

fs.mkdirSync(FILES_DIR, { recursive: true });

// Atomic JSON writing is retained for uploaded-file metadata.
function writeJsonAtomic(file, obj) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };

// ---------------------------------------------------------------- MongoDB database
const defaultDb = () => ({ meta: { v: 4 }, users: {}, appeals: {}, notifs: {}, events: {}, ledger: {}, audit: {} });

async function loadDb(session) {
  const out = defaultDb();
  for (const [name, Model] of Object.entries(MODELS)) {
    let query = Model.find({});
    if (session) query = query.session(session);
    const docs = await query.lean();
    for (const doc of docs) {
      const { _id, ...data } = doc;
      out[name][String(_id)] = data;
    }
  }
  return out;
}

let dbData = defaultDb();

// Every write runs in a MongoDB transaction.
async function transact(mutate, cols) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      await mongoose.connection.collection('portal_meta').updateOne(
        { _id: 'portal' }, { $inc: { revision: 1 } },
        { upsert: true, session }
      );
      const fresh = await loadDb(session);
      const draft = structuredClone(fresh);
      result = mutate(draft);
      for (const name of (cols || [])) {
        const Model = MODELS[name];
        if (!Model) continue;
        await Model.deleteMany({}, { session });
        const entries = Object.entries(draft[name] || {});
        if (entries.length) {
          await Model.insertMany(
            entries.map(([id, data]) => ({ ...data, _id: id })),
            { session, ordered: true }
          );
        }
      }
    });
    dbData = await loadDb();
    (cols || []).forEach(broadcast);
    return result;
  } finally {
    await session.endSession();
  }
}

const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 20);

// ---------------------------------------------------------------- passwords & sessions
const hashPw = (pw, salt) => crypto.pbkdf2Sync(pw, salt, 100000, 32, 'sha256').toString('hex');

function pwMatches(pw, user) {
  const a = Buffer.from(hashPw(String(pw), user.salt), 'hex');
  const b = Buffer.from(String(user.h || ''), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function setPassword(user, pw) {
  user.salt = crypto.randomUUID();
  user.h = hashPw(pw, user.salt);
  user.sv = (user.sv || 0) + 1;
}

function randomPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let p = '';
  for (const b of crypto.randomBytes(12)) p += chars[b % chars.length];
  return p + '#7';
}

function loadSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const f = path.join(DATA_DIR, '.session_secret');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  const s = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}

const SECRET = loadSecret();

const b64 = (s) => Buffer.from(s).toString('base64url');

function signToken(payload) {
  const body = b64(JSON.stringify(payload));
  return `${body}.${crypto.createHmac('sha256', SECRET).update(body).digest('base64url')}`;
}

function verifyToken(tok) {
  const [body, sig] = String(tok || '').split('.');
  if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

const isSecure = (req) =>
  process.env.COOKIE_SECURE === '1' ||
  req.headers['x-forwarded-proto'] === 'https';

function sessionCookie(req, value, maxAgeSec) {
  return `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSec}${isSecure(req) ? '; Secure' : ''}`;
}

function issueSession(req, res, id, user) {
  const tok = signToken({
    id,
    sv: user.sv || 0,
    exp: Date.now() + SESSION_TTL_MS
  });
  res.setHeader('Set-Cookie', sessionCookie(req, tok, SESSION_TTL_MS / 1000));
}

function cookieOf(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      return part.slice(i + 1).trim();
    }
  }
  return '';
}

// Identity comes from the signed cookie and server-side user record.
function authenticate(req) {
  const p = verifyToken(cookieOf(req, COOKIE));
  const user = p && dbData.users[p.id];
  if (!user || user.disabled || (user.sv || 0) !== p.sv) return null;
  return { id: p.id, user, role: user.role };
}

function requireAuth(req) {
  return authenticate(req) || fail(401, 'Please sign in again.');
}

function requireRole(s, ...roles) {
  if (!roles.includes(s.role)) fail(403, 'You are not allowed to do this.');
}

const publicUser = (id, u) => {
  const { h, salt, sv, ...safe } = u;
  return { id, ...safe };
};

// Login throttling
const attempts = new Map();

function throttleKey(req, ident) {
  return `${req.socket.remoteAddress}|${ident.toLowerCase()}`;
}

function checkThrottle(key) {
  const e = attempts.get(key);
  if (e && e.until > Date.now()) {
    fail(429, `Too many attempts. Try again in ${Math.ceil((e.until - Date.now()) / 1000)}s.`);
  }
}

function recordFail(key) {
  const e = attempts.get(key) || { n: 0, until: 0 };
  e.n += 1;
  if (e.n >= 6) {
    e.until = Date.now() + 5 * 60 * 1000;
    e.n = 0;
  }
  attempts.set(key, e);
}

// ---------------------------------------------------------------- audit / ledger / notifications
function audit(d, actor, action, target, detail) {
  d.audit[newId()] = {
    ts: Date.now(), by: actor.id, role: actor.role,
    action, target, detail: detail || ''
  };
}

function notify(d, to, text, extra = {}) {
  d.notifs[newId()] = { to, text, ts: Date.now(), read: false, ...extra };
}

function ledgerEntry(d, actor, { sid, appealId, amount, action, reason, balanceAfter }) {
  d.ledger[newId()] = {
    ts: Date.now(), sid, appealId: appealId || '',
    amount, action, by: actor.id, reason: reason || '', balanceAfter
  };
}

const activeHods = (d) =>
  Object.entries(d.users)
    .filter(([, u]) => u.role === 'hod' && !u.disabled)
    .map(([id]) => id);

// ---------------------------------------------------------------- sub-collection file storage
const subFile = (col, parentId, sub) =>
  path.join(FILES_DIR, `${col}_${parentId}_${sub}`.replace(/[^a-zA-Z0-9_-]/g, '_') + '.json');

function readSubCol(col, parentId, sub) {
  const f = subFile(col, parentId, sub);
  if (!fs.existsSync(f)) return {};
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return {};
  }
}

function writeFiles(col, parentId, files) {
  if (!files.length) return;
  const obj = {};
  files.forEach((f, i) => { obj[`f${i}`] = f; });
  writeJsonAtomic(subFile(col, parentId, 'files'), obj);
}

function removeFiles(col, parentId) {
  const f = subFile(col, parentId, 'files');
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

// ---------------------------------------------------------------- SSE (collection names only, never data)
const sseClients = new Set();

function broadcast(col) {
  const payload = `data: ${JSON.stringify({ col })}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); }
    catch { sseClients.delete(res); }
  }
}

setInterval(() => {
  for (const res of sseClients) {
    try { res.write(': ping\n\n'); }
    catch { sseClients.delete(res); }
  }
}, 25000);

// ---------------------------------------------------------------- read access (role + ownership)
function visible(s, col) {
  const me = s.id;
  const entries = Object.entries(dbData[col] || {});
  switch (col) {
    case 'users':
      return Object.entries(dbData.users)
        .filter(([id, u]) => {
          if (s.role === 'hod' || id === me) return true;
          if (u.role === 'hod') return true;
          if (s.role === 'fa') return u.role === 'st' && u.advisor === me;
          return id === s.user.advisor;
        })
        .map(([id, u]) => [id, publicUser(id, u)]);
    case 'appeals':
      return entries.filter(([, a]) => s.role === 'hod' || (s.role === 'fa' ? a.advisor === me : a.sid === me));
    case 'notifs':
      return entries.filter(([, n]) => n.to === me);
    case 'events':
      return entries.filter(([, e]) => s.role !== 'st' || !e.archived);
    case 'ledger':
      return entries.filter(([, l]) => s.role === 'hod' || l.sid === me || (s.role === 'fa' && dbData.users[l.sid]?.advisor === me));
    case 'audit':
      requireRole(s, 'hod');
      return entries;
    default:
      return fail(404, 'Not found');
  }
}

function readCollection(s, parts) {
  if (parts.length === 1) return visible(s, parts[0]).map(([id, data]) => ({ id, data }));
  const [col, parentId, sub] = parts;
  if (sub !== 'files' || !['appeals', 'events'].includes(col)) fail(404, 'Not found');
  if (!visible(s, col).some(([id]) => id === parentId)) fail(403, 'You do not have access to these documents.');
  return Object.entries(readSubCol(col, parentId, 'files')).map(([id, data]) => ({ id, data }));
}

// ---------------------------------------------------------------- workflow handlers
const SRN_OR_ID = /^[A-Za-z0-9._-]{3,30}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (v, max = 200) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

async function createAppeal(s, body) {
  requireRole(s, 'st');
  const sanitized = policy.sanitizeFiles(body.files, { min: 1 });
  if (sanitized.error) fail(400, sanitized.error);
  const id = newId();
  writeFiles('appeals', id, sanitized.files);
  try {
    return await transact((d) => {
      const stu = d.users[s.id];
      const mine = Object.entries(d.appeals).filter(([, a]) => a.sid === s.id).map(([aid, a]) => ({ id: aid, ...a }));
      const v = policy.validateAppeal({ user: { ...stu, id: s.id }, myAppeals: mine, body });
      if (v.error) fail(400, v.error);
      const { gid, cid, hours, cr, title, desc } = v.value;
      const ins = Math.min(9, mine.filter((a) => a.gid === gid && a.cid === cid && a.status !== 'rejected').length + 1);
      d.appeals[id] = {
        sid: s.id, advisor: stu.advisor, title, desc, gid, cid, hours, cr, sem: stu.sem,
        code: `25SO0${gid + 1}0${cid + 1}${ins}`, status: 'advisor', ts: Date.now()
      };
      if (stu.advisor) notify(d, stu.advisor, `New appeal from ${stu.name} (${s.id}): ${title}`, { appealId: id });
      audit(d, s, 'appeal.submit', `appeals/${id}`, `${title} · ${hours}h · ${cr} cr`);
      return { id };
    }, ['appeals', 'notifs', 'audit']);
  } catch (e) { removeFiles('appeals', id); throw e; }
}

async function decideAppeal(s, id, body) {
  requireRole(s, 'fa', 'hod');
  const approve = body.decision === 'approve';
  if (!approve && body.decision !== 'reject') fail(400, 'Invalid decision.');
  const reason = clean(body.reason, 500);
  if (!approve && reason.length < 3) fail(400, 'A rejection reason is required.');

  return await transact((d) => {
    const a = d.appeals[id];
    if (!a) fail(404, 'Appeal not found.');
    const stu = d.users[a.sid];
    if (!stu) fail(404, 'Student not found.');

    if (s.role === 'fa') {
      if (a.advisor !== s.id) fail(403, 'This appeal is not assigned to you.');
      if (a.status !== 'advisor') fail(409, 'This appeal has already been reviewed.');
      if (approve) {
        Object.assign(a, { status: 'hod', fwd: true, reason: '', faBy: s.id, faAt: Date.now() });
        notify(d, a.sid, `Your appeal "${a.title}" was approved by your Faculty Advisor and forwarded to the HOD.`, { appealId: id });
        activeHods(d).forEach((h) => notify(d, h, `${d.users[s.id].name} forwarded an appeal from ${stu.name}: ${a.title}`, { appealId: id }));
      } else {
        Object.assign(a, { status: 'rejected', fwd: false, reason, faBy: s.id, faAt: Date.now() });
        notify(d, a.sid, `Your appeal "${a.title}" was rejected by Faculty Advisor (${d.users[s.id].name}). Reason: ${reason}`, { appealId: id });
      }
      audit(d, s, approve ? 'appeal.fa_forward' : 'appeal.fa_reject', `appeals/${id}`, reason);
      return { ok: true, status: a.status };
    }

    if (a.status === 'approved' && approve) return { ok: true, already: true, status: 'approved', aw: a.aw || 0 };
    if (a.status !== 'hod') fail(409, 'This appeal is not awaiting HOD approval.');
    if (approve) {
      const mine = Object.entries(d.appeals).filter(([, x]) => x.sid === a.sid).map(([aid, x]) => ({ id: aid, ...x }));
      const aw = policy.computeAward({ id, ...a }, stu, mine);
      Object.assign(a, { status: 'approved', aw, reason: '', hodBy: s.id, hodAt: Date.now() });
      stu.credits = Number(stu.credits || 0) + aw;
      if (aw > 0) ledgerEntry(d, s, { sid: a.sid, appealId: id, amount: aw, action: 'award', reason: `HOD approval: ${a.title}`, balanceAfter: stu.credits });
      notify(d, a.sid, aw
        ? `"${a.title}" approved (SA): ${aw} credit(s) added.`
        : `"${a.title}" is Satisfactory, but no credit was added: group / semester / degree cap already reached.`, { appealId: id });
      audit(d, s, 'appeal.hod_approve', `appeals/${id}`, `awarded ${aw} cr (balance ${stu.credits})`);
      return { ok: true, status: 'approved', aw };
    }
    Object.assign(a, { status: 'rejected', aw: 0, reason, hodBy: s.id, hodAt: Date.now() });
    notify(d, a.sid, `Your appeal "${a.title}" was not approved by the HOD (${d.users[s.id].name}). Reason: ${reason}`, { appealId: id });
    audit(d, s, 'appeal.hod_reject', `appeals/${id}`, reason);
    return { ok: true, status: 'rejected' };
  }, ['appeals', 'users', 'notifs', 'ledger', 'audit']);
}

async function createRegistration(s, body) {
  requireRole(s, 'fa');
  const code = clean(body.code, 30).toUpperCase();
  const subject = clean(body.subject, 150);
  const credits = Number(body.credits);
  if (!code || !subject || !credits || credits <= 0) fail(400, 'Enter Course Code, Subject Name, and Credits.');
  if (Math.round(credits * 2) !== credits * 2 || credits > 2) fail(400, 'Credits must be 0.5, 1, 1.5, or 2 per registration.');
  const sanitized = policy.sanitizeFiles(body.files, { min: 1 });
  if (sanitized.error) fail(400, sanitized.error);

  const id = newId();
  writeFiles('appeals', id, sanitized.files);
  try {
    return await transact((d) => {
      const stu = d.users[body.sid];
      if (!stu || stu.role !== 'st' || stu.advisor !== s.id) fail(403, 'This student is not assigned to you.');
      const remaining = Math.max(0, policy.MAX_CREDITS - Number(stu.credits || 0));
      if (credits > remaining) fail(400, `Student only has ${remaining} remaining credit(s) out of ${policy.MAX_CREDITS}.`);
      const dup = Object.values(d.appeals).some((a) => a.sid === body.sid && a.registeredBy && a.code === code && String(a.subject).toLowerCase() === subject.toLowerCase());
      if (dup) fail(409, 'This CSU registration already exists for the student.');
      stu.credits = Number(stu.credits || 0) + credits;
      d.appeals[id] = {
        sid: body.sid, advisor: stu.advisor, title: subject, subject, desc: `CSU Registration added by ${d.users[s.id].name}`,
        code, hours: Math.round(credits * 45), cr: credits, aw: credits, sem: stu.sem || 3,
        status: 'approved', registeredBy: s.id, ts: Date.now()
      };
      ledgerEntry(d, s, { sid: body.sid, appealId: id, amount: credits, action: 'registration', reason: `CSU registration ${code} — ${subject}`, balanceAfter: stu.credits });
      notify(d, body.sid, `CSU Registration added by ${d.users[s.id].name}: ${code} — ${subject} (${credits} credit(s)).`, { appealId: id });
      audit(d, s, 'registration.add', `appeals/${id}`, `${code} ${subject} · ${credits} cr for ${body.sid}`);
      return { id };
    }, ['appeals', 'users', 'notifs', 'ledger', 'audit']);
  } catch (e) { removeFiles('appeals', id); throw e; }
}

async function createEvent(s, body) {
  requireRole(s, 'fa', 'hod');
  const title = clean(body.title, 150);
  if (!title) fail(400, 'Enter an event title.');
  if (!policy.GROUPS.some((g) => g.name === body.cat)) fail(400, 'Invalid category.');
  const sanitized = policy.sanitizeFiles(body.files);
  if (sanitized.error) fail(400, sanitized.error);
  const id = newId();
  writeFiles('events', id, sanitized.files);
  try {
    return await transact((d) => {
      d.events[id] = { title, cat: body.cat, date: clean(body.date, 300), by: s.id, filesCount: sanitized.files.length, ts: Date.now() };
      audit(d, s, 'event.create', `events/${id}`, title);
      return { id };
    }, ['events', 'audit']);
  } catch (e) { removeFiles('events', id); throw e; }
}

function eventGuard(d, s, id) {
  requireRole(s, 'fa', 'hod');
  const ev = d.events[id];
  if (!ev) fail(404, 'Event not found.');
  if (s.role !== 'hod' && ev.by !== s.id) fail(403, 'Only the creator or the HOD can change this event.');
  return ev;
}

async function editEvent(s, id, body) {
  return await transact((d) => {
    const ev = eventGuard(d, s, id);
    const title = clean(body.title ?? ev.title, 150);
    if (!title) fail(400, 'Enter an event title.');
    if (body.cat !== undefined && !policy.GROUPS.some((g) => g.name === body.cat)) fail(400, 'Invalid category.');
    Object.assign(ev, { title, cat: body.cat ?? ev.cat, date: clean(body.date ?? ev.date, 300), editedAt: Date.now() });
    audit(d, s, 'event.edit', `events/${id}`, title);
    return { ok: true };
  }, ['events', 'audit']);
}

async function archiveEvent(s, id, body) {
  return await transact((d) => {
    const ev = eventGuard(d, s, id);
    ev.archived = !!body.archived;
    audit(d, s, ev.archived ? 'event.archive' : 'event.unarchive', `events/${id}`, ev.title);
    return { ok: true };
  }, ['events', 'audit']);
}

async function deleteEvent(s, id) {
  const r = await transact((d) => {
    const ev = eventGuard(d, s, id);
    delete d.events[id];
    audit(d, s, 'event.delete', `events/${id}`, ev.title);
    return { ok: true };
  }, ['events', 'audit']);
  removeFiles('events', id);
  return r;
}

async function markNotifsRead(s) {
  return await transact((d) => {
    for (const n of Object.values(d.notifs)) if (n.to === s.id && !n.read) n.read = true;
    return { ok: true };
  }, ['notifs']);
}

async function zeroAlert(s, body) {
  requireRole(s, 'fa', 'st');
  const sid = String(body.sid || '');
  const stu = dbData.users[sid];
  if (!stu || stu.role !== 'st' || (s.role === 'st' ? sid !== s.id : stu.advisor !== s.id)) fail(403, 'Not allowed.');
  const sem = Number(stu.sem || 0);
  const applied = Object.values(dbData.appeals).some((a) => a.sid === sid && (!a.sem || Number(a.sem) === sem));
  if (sem < 3 || Number(stu.credits || 0) > 0 || applied) return { ok: true, skipped: true };
  const dayAgo = Date.now() - 86400000;
  const recent = (to) => Object.values(dbData.notifs).some((n) => n.to === to && n.kind === 'zero' && n.sid === sid && n.ts > dayAgo);
  return await transact((d) => {
    const targets = s.role === 'fa'
      ? [[s.id, `${stu.name} (${sid}) has not achieved or applied for any CSU credits in Semester ${sem}. Please follow up.`],
         [sid, `Alert: You have not achieved or applied for any CSU credits in Semester ${sem} yet.`]]
      : [[sid, `Alert: You have not achieved or applied for any CSU credits in Semester ${sem} yet.`]];
    for (const [to, text] of targets) if (!recent(to)) notify(d, to, text, { kind: 'zero', sid });
    return { ok: true };
  }, ['notifs']);
}

// ---------------------------------------------------------------- user & advisor administration (HOD)
function validateProfile(d, body, { creating, existingId }) {
  const out = {};
  out.name = clean(body.name, 100);
  if (!out.name) fail(400, 'Name is required.');
  out.email = clean(body.email, 120).toLowerCase();
  if (out.email) {
    if (!EMAIL.test(out.email)) fail(400, 'Enter a valid email address.');
    const clash = Object.entries(d.users).some(([id, u]) => id !== existingId && (u.email || '').toLowerCase() === out.email);
    if (clash) fail(409, 'This email is already used by another account.');
  }
  return out;
}

async function createUser(s, body) {
  requireRole(s, 'hod');
  const id = clean(body.id, 30);
  if (!SRN_OR_ID.test(id)) fail(400, 'ID must be 3–30 letters, digits, dot, dash or underscore.');
  if (!['st', 'fa'].includes(body.role)) fail(400, 'Role must be Student or Faculty Advisor.');
  const tempPw = randomPassword();
  await transact((d) => {
    if (d.users[id]) fail(409, 'An account with this ID already exists.');
    const p = validateProfile(d, body, { creating: true });
    if (body.role === 'fa' && !p.email) fail(400, 'Faculty Advisors sign in with email: email is required.');
    const u = { name: p.name, role: body.role, email: p.email, dept: clean(body.dept, 100) || 'Computer Science & Engineering',
      advisor: '', sem: 0, div: '', credits: 0, interests: [], setup: false, mustChange: true };
    if (body.role === 'st') {
      u.dept = clean(body.dept, 100) || 'Computer Science & Engineering';
      u.sem = Math.max(1, Math.min(8, Number(body.sem) || 1));
      u.div = clean(body.div, 10).toUpperCase();
      if (body.advisor) {
        const fa = d.users[body.advisor];
        if (!fa || fa.role !== 'fa') fail(400, 'Selected advisor is invalid.');
        u.advisor = body.advisor;
      }
    }
    d.users[id] = { ...u, ...hashPassword(tempPw) };
    audit(d, s, 'user.create', `users/${id}`, `${u.role} ${u.name}`);
  }, ['users', 'audit']);
  return { id, tempPw };
}

async function editUser(s, id, body) {
  requireRole(s, 'hod');
  return await transact((d) => {
    const u = d.users[id];
    if (!u) fail(404, 'User not found.');
    const p = validateProfile(d, body, { existingId: id });
    if (u.role === 'fa' && !p.email) fail(400, 'Email is required for Faculty Advisors.');
    const before = `${u.name}|${u.email}|${u.advisor}|${u.sem}|${u.div}`;
    u.name = p.name;
    u.email = p.email;

    if (u.role === 'st') {
      const adv = d.users[body.advisor];
      if (!adv || adv.role !== 'fa' || adv.disabled) fail(400, 'Select an active Faculty Advisor.');
      const sem = Number(body.sem);
      if (!Number.isInteger(sem) || sem < 1 || sem > 8) fail(400, 'Semester must be 1–8.');

      if (u.advisor !== body.advisor) {
        for (const a of Object.values(d.appeals)) {
          if (a.sid === id && a.status === 'advisor') a.advisor = body.advisor;
        }
        notify(d, id, `Your Faculty Advisor has been changed to ${adv.name}.`);
      }

      u.advisor = body.advisor;
      u.sem = sem;
      u.div = clean(body.div, 5).toUpperCase();
    }

    audit(d, s, 'user.edit', `users/${id}`, `${before} → ${u.name}|${u.email}|${u.advisor}|${u.sem}|${u.div}`);
    return { ok: true };
  }, ['users', 'appeals', 'notifs', 'audit']);
}

async function setUserStatus(s, id, body) {
  requireRole(s, 'hod');
  return await transact((d) => {
    const u = d.users[id];
    if (!u) fail(404, 'User not found.');
    const active = !!body.active;

    if (!active) {
      if (id === s.id) fail(400, 'You cannot deactivate your own account.');
      if (u.role === 'fa' && Object.values(d.users).some(
        (x) => x.role === 'st' && x.advisor === id && !x.disabled
      )) {
        fail(409, 'Reassign this advisor’s active students first.');
      }
    }

    u.disabled = !active;
    u.sv = (u.sv || 0) + 1;
    audit(d, s, active ? 'user.activate' : 'user.deactivate', `users/${id}`, u.name);
    return { ok: true };
  }, ['users', 'audit']);
}

async function resetUserPassword(s, id) {
  requireRole(s, 'hod');
  const tempPw = randomPassword();

  await transact((d) => {
    const u = d.users[id];
    if (!u) fail(404, 'User not found.');
    setPassword(u, tempPw);
    u.mustChange = true;
    audit(d, s, 'user.reset_password', `users/${id}`, u.name);
  }, ['users', 'audit']);

  return { tempPassword: tempPw };
}

async function reassignStudents(s, body) {
  requireRole(s, 'hod');
  return await transact((d) => {
    const from = d.users[body.from];
    const to = d.users[body.to];

    if (!from || from.role !== 'fa' || !to || to.role !== 'fa' || to.disabled) {
      fail(400, 'Select two Faculty Advisors (target must be active).');
    }
    if (body.from === body.to) fail(400, 'Choose a different advisor.');

    let n = 0;
    for (const [sid, u] of Object.entries(d.users)) {
      if (u.role === 'st' && u.advisor === body.from) {
        u.advisor = body.to;
        n++;
        notify(d, sid, `Your Faculty Advisor has been changed to ${to.name}.`);
      }
    }

    for (const a of Object.values(d.appeals)) {
      if (a.advisor === body.from && a.status === 'advisor') a.advisor = body.to;
    }

    audit(d, s, 'user.reassign', `users/${body.from}`, `${n} student(s) → ${body.to}`);
    return { ok: true, moved: n };
  }, ['users', 'appeals', 'notifs', 'audit']);
}

// ---------------------------------------------------------------- http helpers
function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];

    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, 'Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });

    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'Invalid JSON body'));
      }
    });

    req.on('error', reject);
  });
}

function parsePath(raw) {
  const parts = String(raw || '')
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean);

  return !parts.length || parts.some((p) => p === '..' || p === '.')
    ? null
    : parts;
}

function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;

  try {
    const originUrl = new URL(o);
    if (originUrl.host === req.headers.host) return true;

    const isLocalHost = (h) => ['localhost', '127.0.0.1', '[::1]'].includes(h);
    const reqUrl = new URL(`http://${req.headers.host}`);

    return (
      isLocalHost(originUrl.hostname) &&
      isLocalHost(reqUrl.hostname) &&
      ['3000', '5173'].includes(originUrl.port)
    );
  } catch {
    return false;
  }
}

function findHtml() {
  return [
    path.join(__dirname, 'dist', 'index.html'),
    path.join(__dirname, 'public', 'index.html'),
    path.join(__dirname, 'index.html')
  ].find((p) => fs.existsSync(p)) || null;
}

const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin'
};

// ---------------------------------------------------------------- routes
async function handleApi(req, res, u) {
  const p = u.pathname, m = req.method;

  if (m === 'GET' && p === '/api/health') return sendJson(res, 200, { ok: true });

  if (m !== 'GET' && m !== 'HEAD' && !sameOrigin(req)) fail(403, 'Cross-site request blocked.');

  if (m === 'POST' && p === '/api/login') {
    const { identifier, pw } = await readBody(req);
    const raw = String(identifier || '').trim(), pass = String(pw || '');
    if (!raw || !pass) fail(400, 'Enter SRN / Gmail and password');
    const key = throttleKey(req, raw);
    checkThrottle(key);
    const lower = raw.toLowerCase();
    const entry = Object.entries(dbData.users).find(([id, usr]) => {
      const matchEmail = usr.email && usr.email.toLowerCase() === lower;
      return usr.role === 'st' ? id.toLowerCase() === lower || matchEmail : matchEmail;
    });
    if (!entry || !pwMatches(pass, entry[1])) {
      recordFail(key);
      fail(401, 'Invalid SRN / Gmail or password');
    }
    const [id, usr] = entry;
    if (usr.disabled) fail(403, 'This account is deactivated. Contact the HOD.');
    attempts.delete(key);
    issueSession(req, res, id, usr);
    return sendJson(res, 200, { user: publicUser(id, usr) });
  }

  if (m === 'POST' && p === '/api/logout') {
    res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
    return sendJson(res, 200, { ok: true });
  }

  if (m === 'GET' && p === '/api/stream') {
    requireAuth(req);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    res.write(': connected\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // ---- everything below needs a valid session
  const s = requireAuth(req);

  if (m === 'GET' && p === '/api/me') {
    issueSession(req, res, s.id, s.user);
    return sendJson(res, 200, { user: publicUser(s.id, s.user) });
  }

  if (m === 'GET' && p === '/api/csu-pdf/status') {
    return sendJson(res, 200, { available: !!csuPdf() });
  }

  if (m === 'GET' && p === '/api/csu-pdf') {
    const f = csuPdf();
    if (!f) fail(404, 'The official CSU document has not been uploaded yet.');
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="KLE_Tech_CSU_Official_Document.pdf"'
    });
    return fs.createReadStream(f).pipe(res);
  }

  if (m === 'POST' && p === '/api/change-password') {
    const { curPw, newPw } = await readBody(req);
    if (!newPw || String(newPw).length < 8) fail(400, 'New password must be at least 8 characters.');
    if (!/[A-Za-z]/.test(newPw) || !/\d/.test(newPw)) fail(400, 'New password must contain letters and digits.');
    if (!pwMatches(curPw || '', s.user)) fail(401, 'Current password is incorrect.');
    if (curPw === newPw) fail(400, 'New password must be different from the current one.');

    await transact((d) => {
      const user = d.users[s.id];
      setPassword(user, String(newPw));
      user.mustChange = false;
      audit(d, s, 'user.change_password', `users/${s.id}`);
    }, ['users', 'audit']);

    issueSession(req, res, s.id, dbData.users[s.id]);
    return sendJson(res, 200, { ok: true });
  }

  if (m === 'GET' && (p === '/api/col' || p === '/api/doc')) {
    const parts = parsePath(u.searchParams.get('path'));
    const isDoc = p === '/api/doc';
    if (!parts || !(isDoc ? [2, 4] : [1, 3]).includes(parts.length)) fail(400, 'Invalid path');
    const docs = readCollection(s, isDoc ? parts.slice(0, -1) : parts);
    if (!isDoc) return sendJson(res, 200, { docs });
    const hit = docs.find((x) => x.id === parts[parts.length - 1]);
    return sendJson(res, 200, hit ? { exists: true, data: hit.data } : { exists: false });
  }

  let r;
  if (m === 'POST' && p === '/api/appeals') r = await createAppeal(s, await readBody(req));
  else if (m === 'POST' && (r = /^\/api\/appeals\/([\w-]+)\/decision$/.exec(p))) r = await decideAppeal(s, r[1], await readBody(req));
  else if (m === 'POST' && p === '/api/registrations') r = await createRegistration(s, await readBody(req));
  else if (m === 'POST' && p === '/api/events') r = await createEvent(s, await readBody(req));
  else if (m === 'PATCH' && (r = /^\/api\/events\/([\w-]+)$/.exec(p))) r = await editEvent(s, r[1], await readBody(req));
  else if (m === 'POST' && (r = /^\/api\/events\/([\w-]+)\/archive$/.exec(p))) r = await archiveEvent(s, r[1], await readBody(req));
  else if (m === 'DELETE' && (r = /^\/api\/events\/([\w-]+)$/.exec(p))) r = await deleteEvent(s, r[1]);
  else if (m === 'POST' && p === '/api/notifs/read') r = await markNotifsRead(s);
  else if (m === 'POST' && p === '/api/zero-alert') r = await zeroAlert(s, await readBody(req));
  else if (m === 'POST' && p === '/api/users') r = await createUser(s, await readBody(req));
  else if (m === 'POST' && p === '/api/users/reassign') r = await reassignStudents(s, await readBody(req));
  else if (m === 'PATCH' && (r = /^\/api\/users\/([\w.-]+)$/.exec(p))) r = await editUser(s, r[1], await readBody(req));
  else if (m === 'POST' && (r = /^\/api\/users\/([\w.-]+)\/status$/.exec(p))) r = await setUserStatus(s, r[1], await readBody(req));
  else if (m === 'POST' && (r = /^\/api\/users\/([\w.-]+)\/reset-password$/.exec(p))) r = await resetUserPassword(s, r[1]);
  else fail(404, 'Not found');

  return sendJson(res, r?.id && p === '/api/appeals' ? 201 : 200, r);
}

function csuPdf() {
  return [
    path.join(__dirname, 'public', 'csu-official.pdf'),
    path.join(__dirname, 'csu-official.pdf')
  ].find((f) => fs.existsSync(f)) || null;
}

const server = http.createServer(async (req, res) => {
  try {
    Object.entries(SEC_HEADERS).forEach(([k, v]) => res.setHeader(k, v));
    const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (u.pathname.startsWith('/api/')) return await handleApi(req, res, u);

    if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
      const htmlPath = findHtml();
      if (!htmlPath) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        return res.end('index.html not found');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(htmlPath).pipe(res);
    }

    if (req.method === 'GET' && /^\/(assets|images)\//.test(u.pathname)) {
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      const roots = u.pathname.startsWith('/assets/') ? ['dist'] : ['dist', 'public'];
      const file = roots.map((root) => path.join(__dirname, root, rel))
        .find((f, i) => f.startsWith(path.join(__dirname, roots[i]) + path.sep) && fs.existsSync(f));

      if (!file) {
        res.writeHead(404);
        return res.end('Not found');
      }

      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'
      });
      return fs.createReadStream(file).pipe(res);
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
    console.error(err);
    sendJson(res, 500, { error: 'Internal server error' });
  }
});

// ---------------------------------------------------------------- first-run demo data
async function seedDemoIfEmpty() {
  if (Object.keys(dbData.users).length > 0) return;

  const demo = [
    ['HOD01', 'Dr. Demo HOD', 'hod', 'hod@demo.example', '', 0, ''],
    ['FA001', 'Prof. Demo Advisor One', 'fa', 'advisor1@demo.example', '', 0, ''],
    ['FA002', 'Prof. Demo Advisor Two', 'fa', 'advisor2@demo.example', '', 0, ''],
    ['DEMO-ST-001', 'Demo Student A', 'st', '', 'FA001', 3, 'A'],
    ['DEMO-ST-002', 'Demo Student B', 'st', '', 'FA001', 3, 'A'],
    ['DEMO-ST-003', 'Demo Student C', 'st', '', 'FA002', 5, 'B']
  ];

  const lines = [];
  const users = {};

  for (const [id, name, role, email, advisor, sem, div] of demo) {
    const pw = randomPassword();
    const user = {
      name, role, email,
      dept: 'Computer Science & Engineering',
      advisor, sem, div,
      credits: 0, interests: [],
      setup: false, mustChange: true
    };
    setPassword(user, pw);
    users[id] = user;
    lines.push(`  ${(email || id).padEnd(26)} ${pw}`);
  }

  await transact((d) => {
    d.users = users;
  }, ['users']);

  console.log(
    '\nFirst run: created DEMO accounts with random passwords (shown once, change on first login):\n' +
    lines.join('\n') + '\n'
  );
}

async function startServer() {
  await connectDB();

  await mongoose.connection.collection('portal_meta').updateOne(
    { _id: 'portal' },
    { $setOnInsert: { revision: 0 } },
    { upsert: true }
  );

  dbData = await loadDb();
  await seedDemoIfEmpty();
  dbData = await loadDb();

  server.listen(PORT, () => {
    console.log(`KLE Tech Credit Portal running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
