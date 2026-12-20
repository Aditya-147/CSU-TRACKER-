'use strict';
// Gives every account a fresh random one-time password (and forces a change at next login).
// Use this to rotate any previously shared/default credentials:   npm run reset-passwords
// Output: data/new-passwords.csv  (local only; hand out securely, then delete the file).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA = path.join(__dirname, '..', 'data');
const DB = path.join(DATA, 'db.json');
if (!fs.existsSync(DB)) { console.error('data/db.json not found.'); process.exit(1); }

fs.copyFileSync(DB, path.join(DATA, `db-before-reset-${Date.now()}.json`));
const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const rows = [['role', 'login_id', 'name', 'password']];

for (const [id, u] of Object.entries(db.users)) {
  let pw = '';
  for (const b of crypto.randomBytes(12)) pw += chars[b % chars.length];
  pw += '#7';
  u.salt = crypto.randomUUID();
  u.h = crypto.pbkdf2Sync(pw, u.salt, 100000, 32, 'sha256').toString('hex');
  u.sv = (u.sv || 0) + 1;
  u.mustChange = true;
  rows.push([u.role, u.role === 'st' ? id : u.email, u.name, pw]);
}
db.meta = { ...(db.meta || {}), v: 4 };
db.ledger ||= {};
db.audit ||= {};
fs.writeFileSync(DB + '.tmp', JSON.stringify(db, null, 2));
fs.renameSync(DB + '.tmp', DB);
fs.writeFileSync(path.join(DATA, 'new-passwords.csv'), rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'));
console.log(`Reset ${rows.length - 1} passwords. See data/new-passwords.csv (do not commit or share broadly).`);
