'use strict';

/**
 * Unit tests for db/seed.js against the real backend schema (db/schema.sql),
 * using an in-memory node:sqlite database.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const { seed } = require('../db/seed.js');

function freshDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  return db;
}
const count = (db, sql) => db.prepare(sql).get().c;

describe('catalogue seed', () => {
  it('seeds ~102 courses, each with 4 modules, 12 lessons, a 5-question quiz and a project', () => {
    const db = freshDb();
    const result = seed(db);
    assert.equal(result.seeded, true);
    assert.ok(result.courses >= 100 && result.courses <= 104, `courses=${result.courses}`);
    assert.equal(result.modules, result.courses * 4);
    assert.equal(result.lessons, result.courses * 12);
    assert.equal(result.quizzes, result.courses);
    assert.equal(result.questions, result.courses * 5);
    assert.equal(result.projects, result.courses);
    assert.ok(result.announcements >= 1);

    // Every course individually satisfies the structure (no partial courses).
    const bad = count(db, `
      SELECT COUNT(*) AS c FROM courses c
      WHERE (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) != 4
         OR (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id = l.module_id
             WHERE m.course_id = c.id) != 12
         OR (SELECT COUNT(*) FROM quizzes q WHERE q.course_id = c.id) != 1
         OR (SELECT COUNT(*) FROM projects p WHERE p.course_id = c.id) != 1`);
    assert.equal(bad, 0);
    db.close();
  });

  it('is idempotent: a second seed inserts nothing', () => {
    const db = freshDb();
    seed(db);
    const before = count(db, 'SELECT COUNT(*) AS c FROM courses');
    const second = seed(db);
    assert.equal(second.seeded, false);
    assert.equal(count(db, 'SELECT COUNT(*) AS c FROM courses'), before);
    assert.equal(count(db, 'SELECT COUNT(*) AS c FROM lessons'), before * 12);
    db.close();
  });

  it('covers all 13 categories and all four levels, with honest sample flags', () => {
    const db = freshDb();
    seed(db);
    const categories = db.prepare('SELECT DISTINCT category FROM courses').all().map((r) => r.category);
    assert.equal(categories.length, 13, categories.join(', '));
    for (const expected of [
      'Programming & Software Engineering', 'Web Development', 'Mobile Development',
      'Artificial Intelligence', 'Cybersecurity', 'Robotics & IoT', 'Cloud & DevOps',
      'Data Science', 'Databases', 'UI/UX Design', 'Game Development', 'Blockchain',
      'Computer Networking',
    ]) assert.ok(categories.includes(expected), `missing category ${expected}`);

    const levels = db.prepare('SELECT DISTINCT level FROM courses').all().map((r) => r.level);
    assert.deepEqual(new Set(levels), new Set(['Beginner', 'Intermediate', 'Advanced', 'Expert']));

    // Sample + published, no invented instructors, no fabricated videos.
    assert.equal(count(db, 'SELECT COUNT(*) AS c FROM courses WHERE sample != 1 OR published != 1'), 0);
    assert.equal(count(db, 'SELECT COUNT(*) AS c FROM courses WHERE instructor_id IS NOT NULL'), 0);
    assert.equal(count(db, 'SELECT COUNT(*) AS c FROM lessons WHERE video_url IS NOT NULL'), 0);
    assert.equal(count(db, "SELECT COUNT(*) AS c FROM lessons WHERE length(content) < 200"), 0);

    // Prices: a few free starters, the rest KES 1,500–12,000.
    assert.equal(count(db, 'SELECT COUNT(*) AS c FROM courses WHERE price_kes != 0 AND (price_kes < 1500 OR price_kes > 12000)'), 0);
    const free = count(db, 'SELECT COUNT(*) AS c FROM courses WHERE price_kes = 0');
    assert.ok(free >= 1 && free <= 6, `free courses=${free}`);

    // Unique slugs.
    assert.equal(count(db, 'SELECT COUNT(*) AS c FROM (SELECT slug FROM courses GROUP BY slug HAVING COUNT(*) > 1)'), 0);
    db.close();
  });

  it('marks exactly the first 25% of lessons free and gives valid quiz answers', () => {
    const db = freshDb();
    seed(db);
    const badFree = count(db, `
      SELECT COUNT(*) AS c FROM courses c
      WHERE (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id = l.module_id
             WHERE m.course_id = c.id AND l.is_free = 1) != 3`);
    assert.equal(badFree, 0);

    const questions = db.prepare('SELECT options, correct_index FROM quiz_questions').all();
    assert.equal(questions.length, count(db, 'SELECT COUNT(*) AS c FROM courses') * 5);
    for (const q of questions) {
      const options = JSON.parse(q.options);
      assert.equal(options.length, 4);
      assert.ok(q.correct_index >= 0 && q.correct_index < options.length);
      assert.ok(options.every((o) => typeof o === 'string' && o.length > 0));
    }
    db.close();
  });
});
