import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const directory = process.env.RAMBLE_DATA || join(homedir(), '.local/share/ramble');
mkdirSync(directory, { recursive: true, mode: 0o700 });
export const db = new DatabaseSync(join(directory, 'members.sqlite'));
db.exec(`
  PRAGMA busy_timeout=5000;
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS members (
    name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL
  );
  CREATE TABLE IF NOT EXISTS authors (
    name TEXT PRIMARY KEY REFERENCES members(name) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS admins (
    name TEXT PRIMARY KEY REFERENCES members(name) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, email TEXT NOT NULL,
    note TEXT NOT NULL, created INTEGER NOT NULL, salt TEXT NOT NULL, hash BLOB NOT NULL
  );
  CREATE VIEW IF NOT EXISTS member_roles AS
    SELECT m.name, CASE WHEN d.name IS NOT NULL THEN 'admin'
                        WHEN a.name IS NOT NULL THEN 'author'
                        ELSE 'rambler' END AS role
    FROM members m LEFT JOIN admins d ON d.name=m.name LEFT JOIN authors a ON a.name=m.name;
  CREATE TABLE IF NOT EXISTS articles (
    id TEXT PRIMARY KEY, revision INTEGER NOT NULL, data TEXT NOT NULL, body TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS heroes (
    article TEXT PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE,
    path TEXT UNIQUE NOT NULL, bytes BLOB NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    digest TEXT PRIMARY KEY, name TEXT REFERENCES members(name) ON DELETE CASCADE,
    expires INTEGER NOT NULL
  );
`);

export function roleOf(name) {
  return name && db.prepare('SELECT role FROM member_roles WHERE name=?').get(name)?.role;
}

function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function assign(name, role) {
  db.prepare('DELETE FROM admins WHERE name=?').run(name);
  db.prepare('DELETE FROM authors WHERE name=?').run(name);
  if (role === 'admin') db.prepare('INSERT INTO admins VALUES (?)').run(name);
  if (role === 'author') db.prepare('INSERT INTO authors VALUES (?)').run(name);
}

export function dashboard() {
  return {
    applications: db.prepare('SELECT id,name,email,note,created FROM applications ORDER BY created').all(),
    members: db.prepare('SELECT name,role FROM member_roles ORDER BY name').all(),
  };
}

export function administer(actor, { action, id, name, role, previous }) {
  return transaction(() => {
    if (roleOf(actor) !== 'admin') return false;
    if (action === 'approve' || action === 'decline') {
      if (action === 'approve') {
        const result = db.prepare(`INSERT OR IGNORE INTO members(name,salt,hash)
          SELECT name,salt,hash FROM applications WHERE id=?`).run(id);
        if (!result.changes) return false;
      }
      return Boolean(db.prepare('DELETE FROM applications WHERE id=?').run(id).changes);
    }
    if (action !== 'role' || actor === name || !['rambler','author','admin'].includes(role)
      || !previous || roleOf(name) !== previous) return false;
    assign(name,role);
    return true;
  });
}

export const lifetime = 7 * 86400;
const random = () => randomBytes(32).toString('base64url');
const digest = value => createHash('sha256').update(value).digest('hex');
const derive = (password, salt) => promisify(scrypt)(password, salt, 64,
  { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 });

export async function manage(action, name) {
  if (!/^[a-z0-9_-]{1,40}$/.test(name)) throw Error('Use 1–40 lowercase letters, numbers, underscores or hyphens.');
  if (['promote','demote','admin'].includes(action)) {
    return transaction(() => {
      if (!roleOf(name)) throw Error('Unknown Rambler.');
      assign(name,action === 'admin' ? 'admin' : action === 'promote' ? 'author' : 'rambler');
    });
  }
  if (action === 'remove') {
    if (!db.prepare('DELETE FROM members WHERE name=?').run(name).changes) throw Error('Unknown Rambler.');
    return;
  }
  const password = random().slice(0,24);
  const salt = random();
  const hash = await derive(password, salt);
  if (action === 'add') {
    if (!db.prepare('INSERT OR IGNORE INTO members SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM applications WHERE name=?)').run(name,salt,hash,name).changes)
      throw Error('Username already registered or awaiting review.');
  } else if (action === 'reset') {
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!db.prepare('UPDATE members SET salt=?, hash=? WHERE name=?').run(salt,hash,name).changes)
        throw Error('Unknown Rambler.');
      db.prepare('DELETE FROM sessions WHERE name=?').run(name);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } else throw Error('Unknown action.');
  return password;
}

export function member(token) {
  return token && db.prepare('SELECT name FROM sessions WHERE digest=? AND expires>?')
    .get(digest(token), Date.now())?.name;
}

export function logout(token) {
  if (token) db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(token));
}

let active = 0;
let attempts = [];
let signups = [];
export async function applyForMembership(name, password, email, note) {
  const now = Date.now();
  signups = signups.filter(time => time > now - 60000);
  if (active >= 2 || signups.length >= 10) return 'busy';
  signups.push(now);
  active++;
  try {
    const salt = random();
    const hash = await derive(password,salt);
    const result = db.prepare(`INSERT OR IGNORE INTO applications
      SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM members WHERE name=?)`)
      .run(random(),name,email,note,now,salt,hash,name);
    return result.changes ? 'submitted' : 'taken';
  } finally {
    active--;
  }
}

export async function login(name, password) {
  const now = Date.now();
  attempts = attempts.filter(time => time > now - 60000);
  if (active >= 2 || attempts.length >= 30) return { busy:true };
  attempts.push(now);
  active++;
  try {
    const row = db.prepare(`SELECT salt,hash,0 AS pending FROM members WHERE name=?
      UNION ALL SELECT salt,hash,1 FROM applications WHERE name=?`).get(name,name);
    const hash = await derive(password, row?.salt ?? random());
    if (!row || !timingSafeEqual(row.hash, hash)) return {};
    if (row.pending) return { pending:true };
    const token = random();
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
    // A reset or removal during password verification must invalidate this attempt.
    const result = db.prepare(`INSERT INTO sessions SELECT ?,name,? FROM members
      WHERE name=? AND salt=?`).run(digest(token),now+lifetime*1000,name,row.salt);
    return result.changes ? { token } : {};
  } finally {
    active--;
  }
}
