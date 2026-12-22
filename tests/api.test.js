'use strict';

/**
 * End-to-end API tests for AfriTech Academy.
 *
 * Boots the real Express app (server/app.js -> createApp) against a throwaway
 * SQLite file in a temp directory, listens on an ephemeral port, and drives
 * it over HTTP with fetch, handling the session cookie exactly like a
 * browser would. Payments run in sandbox-demo mode (no Pesapal credentials,
 * NODE_ENV != production), so no real money and no network calls.
 *
 * Run: npm test   (node --test tests/)
 */

// Must be set before requiring the app: sandbox checkout only exists when
// Pesapal credentials are absent and NODE_ENV is not production.
process.env.NODE_ENV = 'test';
delete process.env.PESAPAL_CONSUMER_KEY;
delete process.env.PESAPAL_CONSUMER_SECRET;

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp } = require('../server/app.js');
const { COURSES } = require('../db/seed.js');

const COURSE_SLUG = 'python-programming-fundamentals'; // paid Beginner course

let server;
let baseUrl;
let tmpDir;

/** Minimal cookie-jar HTTP client (one instance per user). */
class Client {
  constructor() {
    this.cookies = new Map();
  }

  async request(method, urlPath, body) {
    const headers = {};
    if (this.cookies.size) {
      headers.cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    const init = { method, headers, redirect: 'manual' };
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(baseUrl + urlPath, init);
    for (const setCookie of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
      const [pair] = setCookie.split(';');
      const eq = pair.indexOf('=');
      if (eq > 0) {
        const name = pair.slice(0, eq).trim();
        const value = pair.slice(eq + 1).trim();
        if (value) this.cookies.set(name, value);
        else this.cookies.delete(name);
      }
    }
    const contentType = res.headers.get('content-type') || '';
    let data = null;
    let buffer = null;
    if (contentType.includes('application/json')) {
      data = await res.json().catch(() => null);
    } else {
      buffer = Buffer.from(await res.arrayBuffer());
    }
    return { status: res.status, headers: res.headers, data, buffer };
  }

  get(p) { return this.request('GET', p); }
  post(p, body) { return this.request('POST', p, body ?? {}); }
  put(p, body) { return this.request('PUT', p, body ?? {}); }
}

const anon = new Client();
const student = new Client();
const admin = new Client();
const instructor = new Client();

const studentCreds = {
  name: 'Test Learner',
  email: 'learner@example.test',
  password: 'Learner123!',
};

// Shared state threaded through the sequential journey below.
const state = { course: null, lessons: [], reference: null, certId: null };

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'afritech-test-'));
  const app = createApp({ dbPath: path.join(tmpDir, 'test.db') });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('AfriTech Academy API', { concurrency: false }, () => {
  it('health check responds', async () => {
    const res = await anon.get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.ok, true);
  });

  it('registers a student, sets a session cookie, and /me returns the user', async () => {
    const res = await student.post('/api/auth/register', studentCreds);
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.user.email, studentCreds.email);
    assert.equal(res.data.user.role, 'student');
    assert.ok(student.cookies.size > 0, 'session cookie was set');

    const me = await student.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, studentCreds.email);

    const anonMe = await anon.get('/api/auth/me');
    assert.equal(anonMe.data.user, null);
  });

  it('rejects duplicate registration and wrong-password login, accepts correct login', async () => {
    const dup = await new Client().post('/api/auth/register', studentCreds);
    assert.equal(dup.status, 409);

    const wrong = await new Client().post('/api/auth/login', {
      email: studentCreds.email,
      password: 'WrongPassword1!',
    });
    assert.equal(wrong.status, 401);

    const fresh = new Client();
    const ok = await fresh.post('/api/auth/login', {
      email: studentCreds.email,
      password: studentCreds.password,
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.user.role, 'student');
    const me = await fresh.get('/api/auth/me');
    assert.equal(me.data.user.email, studentCreds.email);
  });

  it('blocks students from admin endpoints (RBAC)', async () => {
    assert.equal((await student.get('/api/admin/stats')).status, 403);
    assert.equal((await student.get('/api/admin/users')).status, 403);
    assert.equal((await student.post('/api/admin/courses', { title: 'Nope Course' })).status, 403);
    assert.equal((await anon.get('/api/admin/stats')).status, 401);
  });

  it('lists ~100 seeded courses and supports search / category / level filters', async () => {
    const res = await anon.get('/api/courses');
    assert.equal(res.status, 200);
    assert.ok(
      res.data.courses.length >= 100 && res.data.courses.length <= 110,
      `expected ~100 courses, got ${res.data.courses.length}`,
    );
    const categories = new Set(res.data.courses.map((c) => c.category));
    assert.ok(categories.size >= 13, `expected 13 categories, got ${categories.size}: ${[...categories]}`);
    for (const c of res.data.courses) {
      assert.equal(c.sample, true, `${c.slug} should be flagged sample`);
      assert.ok(c.priceKes === 0 || (c.priceKes >= 1500 && c.priceKes <= 12000),
        `${c.slug} price ${c.priceKes} outside KES 1,500–12,000 (or free)`);
      assert.equal(c.lessonCount, 12, `${c.slug} should have 12 lessons`);
      assert.equal(c.moduleCount, 4, `${c.slug} should have 4 modules`);
    }

    const search = await anon.get('/api/courses?search=python');
    assert.ok(search.data.courses.length >= 2);
    assert.ok(search.data.courses.every((c) =>
      `${c.title} ${c.description} ${c.category}`.toLowerCase().includes('python')));

    const byCategory = await anon.get(
      `/api/courses?category=${encodeURIComponent('Cybersecurity')}`);
    assert.ok(byCategory.data.courses.length >= 5);
    assert.ok(byCategory.data.courses.every((c) => c.category === 'Cybersecurity'));

    const byLevel = await anon.get('/api/courses?level=Beginner');
    assert.ok(byLevel.data.courses.length >= 10);
    assert.ok(byLevel.data.courses.every((c) => c.level === 'Beginner'));

    const none = await anon.get('/api/courses?search=zzz-no-such-topic-zzz');
    assert.equal(none.data.courses.length, 0);
  });

  it('course detail exposes modules with free-preview and locked lesson flags', async () => {
    const res = await student.get(`/api/courses/${COURSE_SLUG}`);
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.enrolled, false);
    const course = res.data.course;
    assert.ok(course.priceKes > 0, 'journey course must be a paid course');
    assert.equal(course.modules.length, 4);
    const lessons = course.modules.flatMap((m) => m.lessons);
    assert.equal(lessons.length, 12);
    // First 25% (3 lessons) free and unlocked; the rest locked pre-purchase.
    assert.deepEqual(lessons.map((l) => l.free),
      [true, true, true, false, false, false, false, false, false, false, false, false]);
    assert.deepEqual(lessons.map((l) => l.locked),
      [false, false, false, true, true, true, true, true, true, true, true, true]);
    assert.ok(course.objectives.length >= 4);
    assert.ok(course.prerequisites.length >= 1);
    state.course = course;
    state.lessons = lessons;
  });

  it('serves a free lesson but returns 403 for a locked lesson', async () => {
    const free = await anon.get(`/api/lessons/${state.lessons[0].id}`);
    assert.equal(free.status, 200);
    assert.ok(free.data.lesson.content.length > 200, 'lesson has real written content');
    assert.equal(free.data.lesson.videoUrl, null, 'no fabricated video URLs');

    const lockedAnon = await anon.get(`/api/lessons/${state.lessons[3].id}`);
    assert.equal(lockedAnon.status, 403);
    assert.equal(lockedAnon.data.locked, true);

    const lockedStudent = await student.get(`/api/lessons/${state.lessons[3].id}`);
    assert.equal(lockedStudent.status, 403);
  });

  it('sandbox checkout + confirm unlocks the course; duplicate confirm is safe', async () => {
    const checkout = await student.post('/api/payments/checkout', { courseId: state.course.id });
    assert.equal(checkout.status, 200, JSON.stringify(checkout.data));
    assert.equal(checkout.data.mode, 'sandbox-demo');
    assert.ok(checkout.data.reference, 'checkout returns a reference');
    state.reference = checkout.data.reference;

    // Not unlocked until the (simulated verified) confirm arrives.
    assert.equal((await student.get(`/api/lessons/${state.lessons[3].id}`)).status, 403);

    const confirm = await student.post('/api/payments/sandbox/confirm', {
      reference: state.reference,
      outcome: 'success',
    });
    assert.equal(confirm.status, 200, JSON.stringify(confirm.data));
    assert.equal(confirm.data.status, 'completed');
    assert.equal(confirm.data.enrolled, true);

    const detail = await student.get(`/api/courses/${COURSE_SLUG}`);
    assert.equal(detail.data.enrolled, true);
    assert.ok(detail.data.course.modules.flatMap((m) => m.lessons).every((l) => !l.locked));

    const unlocked = await student.get(`/api/lessons/${state.lessons[3].id}`);
    assert.equal(unlocked.status, 200);
    assert.ok(unlocked.data.lesson.content.length > 200);

    // Duplicate confirm: still 200/completed, no double enrolment/charge record.
    const again = await student.post('/api/payments/sandbox/confirm', {
      reference: state.reference,
      outcome: 'success',
    });
    assert.equal(again.status, 200);
    assert.equal(again.data.status, 'completed');
    assert.equal(again.data.enrolled, true);

    const payments = await student.get('/api/payments/mine');
    const mine = payments.data.payments.filter((p) => p.reference === state.reference);
    assert.equal(mine.length, 1, 'exactly one transaction for the reference');
    assert.equal(mine[0].status, 'completed');
    assert.equal(mine[0].mode, 'sandbox-demo');

    // Re-checkout of an owned course is refused rather than double-charging.
    const rebuy = await student.post('/api/payments/checkout', { courseId: state.course.id });
    assert.equal(rebuy.status, 409);
  });

  it('records lesson progress', async () => {
    const res = await student.post('/api/progress', {
      lessonId: state.lessons[0].id,
      completed: true,
    });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.progress.completedLessons, 1);
    assert.equal(res.data.progress.totalLessons, 12);
    assert.equal(res.data.progress.percent, 8); // round(1/12*100)
  });

  it('scores quiz submissions (all-wrong fails, all-correct passes)', async () => {
    const quizRes = await student.get(`/api/courses/${COURSE_SLUG}/quiz`);
    assert.equal(quizRes.status, 200, JSON.stringify(quizRes.data));
    const questions = quizRes.data.quiz.questions;
    assert.equal(questions.length, 5);
    for (const q of questions) {
      assert.equal(q.options.length, 4);
      assert.equal(q.correct_index, undefined, 'answers must not leak to students');
      assert.equal(q.answer_index, undefined, 'answers must not leak to students');
    }

    // Correct answers come from the seed catalogue (same order as served).
    const seeded = COURSES.find((c) => c.slug === COURSE_SLUG);
    assert.ok(seeded, 'seed catalogue contains the journey course');
    const correct = {};
    const wrong = {};
    questions.forEach((q, i) => {
      const answer = seeded.quiz.questions[i].answer_index;
      correct[q.id] = answer;
      wrong[q.id] = (answer + 1) % q.options.length;
    });

    const fail = await student.post(`/api/courses/${COURSE_SLUG}/quiz/submit`, { answers: wrong });
    assert.equal(fail.status, 200);
    assert.equal(fail.data.score, 0);
    assert.equal(fail.data.total, 5);
    assert.equal(fail.data.passed, false);

    const pass = await student.post(`/api/courses/${COURSE_SLUG}/quiz/submit`, { answers: correct });
    assert.equal(pass.status, 200);
    assert.equal(pass.data.score, 5);
    assert.equal(pass.data.total, 5);
    assert.equal(pass.data.passed, true);
  });

  it('completing all lessons + passing the quiz issues a verifiable certificate with PDF', async () => {
    for (const lesson of state.lessons) {
      const res = await student.post('/api/progress', { lessonId: lesson.id, completed: true });
      assert.equal(res.status, 200, `progress for lesson ${lesson.id}`);
    }

    const complete = await student.post(`/api/courses/${COURSE_SLUG}/complete-check`);
    assert.equal(complete.status, 200, JSON.stringify(complete.data));
    assert.equal(complete.data.completed, true);
    assert.equal(complete.data.progress.percent, 100);
    assert.equal(complete.data.quizPassed, true);
    assert.ok(complete.data.certificate.certId, 'certificate id issued');
    state.certId = complete.data.certificate.certId;

    // Idempotent: checking again returns the same certificate.
    const again = await student.post(`/api/courses/${COURSE_SLUG}/complete-check`);
    assert.equal(again.data.certificate.certId, state.certId);

    const mine = await student.get('/api/certificates/mine');
    assert.ok(mine.data.certificates.some((c) => c.certId === state.certId));

    // Public verification (no login needed).
    const verify = await anon.get(`/api/certificates/verify/${state.certId}`);
    assert.equal(verify.status, 200);
    assert.equal(verify.data.valid, true);
    assert.equal(verify.data.certificate.studentName, studentCreds.name);
    assert.equal(verify.data.certificate.courseTitle, state.course.title);

    const bogus = await anon.get('/api/certificates/verify/AFR-DOESNOTEXIST');
    assert.equal(bogus.data.valid, false);

    const pdf = await student.get(`/api/certificates/${state.certId}/pdf`);
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers.get('content-type') || '', /application\/pdf/);
    assert.equal(pdf.buffer.subarray(0, 4).toString(), '%PDF');
    assert.ok(pdf.buffer.length > 500, 'PDF has content');
  });

  it('admin can log in and create a course', async () => {
    const login = await admin.post('/api/auth/login', {
      email: 'admin@afritech.academy',
      password: 'Admin123!',
    });
    assert.equal(login.status, 200, JSON.stringify(login.data));
    assert.equal(login.data.user.role, 'admin');

    const stats = await admin.get('/api/admin/stats');
    assert.equal(stats.status, 200);
    assert.ok(stats.data.stats.courses >= 100);

    const created = await admin.post('/api/admin/courses', {
      title: 'Test Administration Course',
      category: 'Programming & Software Engineering',
      level: 'Beginner',
      description: 'Created by the automated test suite.',
      priceKes: 2500,
      durationHours: 6,
      thumbnailHue: 160,
      objectives: ['Verify admin course creation'],
      prerequisites: ['None'],
      published: true,
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.course.title, 'Test Administration Course');
    assert.equal(created.data.course.priceKes, 2500);
    assert.ok(created.data.course.slug);

    const listed = await anon.get('/api/courses?search=Test%20Administration');
    assert.ok(listed.data.courses.some((c) => c.id === created.data.course.id));
  });

  it('instructor is blocked from admin endpoints', async () => {
    const login = await instructor.post('/api/auth/login', {
      email: 'instructor@afritech.academy',
      password: 'Instructor123!',
    });
    assert.equal(login.status, 200, JSON.stringify(login.data));
    assert.equal(login.data.user.role, 'instructor');

    assert.equal((await instructor.get('/api/admin/stats')).status, 403);
    assert.equal((await instructor.get('/api/admin/users')).status, 403);
    assert.equal(
      (await instructor.post('/api/admin/courses', { title: 'Instructor Nope' })).status, 403);
  });
});
