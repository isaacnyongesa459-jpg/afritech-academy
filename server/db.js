'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  try {
    const [salt, hash] = String(stored).split(':');
    const candidate = crypto.scryptSync(String(password), salt, 64);
    return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
  } catch { return false; }
}

/** First ceil(25%) of a course's lessons (in order) are free. */
function recomputeFreeLessons(db, courseId) {
  const courseIds = courseId
    ? [courseId]
    : db.prepare('SELECT id FROM courses').all().map(r => r.id);
  const lessonsStmt = db.prepare(
    `SELECT l.id FROM lessons l JOIN modules m ON m.id = l.module_id
     WHERE m.course_id = ? ORDER BY m.sort_order, m.id, l.sort_order, l.id`);
  const upd = db.prepare('UPDATE lessons SET is_free = ? WHERE id = ?');
  for (const cid of courseIds) {
    const lessons = lessonsStmt.all(cid);
    const freeCount = Math.ceil(lessons.length * 0.25);
    lessons.forEach((l, i) => upd.run(i < freeCount ? 1 : 0, l.id));
  }
}

const DEMO_ACCOUNTS = [
  ['AfriTech Admin', 'admin@afritech.academy', 'Admin123!', 'admin'],
  ['Demo Instructor', 'instructor@afritech.academy', 'Instructor123!', 'instructor'],
  ['Demo Student', 'student@afritech.academy', 'Student123!', 'student'],
];

function openDb(dbPath) {
  const resolved = dbPath === ':memory:'
    ? ':memory:'
    : path.resolve(ROOT, dbPath || process.env.DATABASE_PATH || './data/afritech.db');
  if (resolved !== ':memory:') fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const db = new DatabaseSync(resolved);
  db.exec(fs.readFileSync(path.join(ROOT, 'db', 'schema.sql'), 'utf8'));

  // Seed content (owned by another module; optional at boot).
  try {
    const seed = require('../db/seed.js');
    if (seed && typeof seed.seed === 'function') seed.seed(db);
  } catch (err) {
    if (err.code !== 'MODULE_NOT_FOUND') console.error('[db] seed failed:', err.message);
  }

  // Documented demo accounts, only when there are no users at all.
  const { c } = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (c === 0) {
    const ins = db.prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)');
    for (const [name, email, pw, role] of DEMO_ACCOUNTS) ins.run(name, email, hashPassword(pw), role);
  }
  // Demo convenience: unassigned courses belong to the demo instructor.
  const instructor = db.prepare("SELECT id FROM users WHERE email='instructor@afritech.academy'").get();
  if (instructor) db.prepare('UPDATE courses SET instructor_id=? WHERE instructor_id IS NULL').run(instructor.id);

  recomputeFreeLessons(db);
  return db;
}

module.exports = { openDb, hashPassword, verifyPassword, recomputeFreeLessons, ROOT };
