'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const QRCode = require('qrcode');
const { openDb, hashPassword, verifyPassword, recomputeFreeLessons, ROOT } = require('./db');
const { makePdf, textToLines } = require('./pdf');
const pesapal = require('./pesapal');

const COOKIE = 'afritech_session';
const SESSION_MS = 7 * 24 * 3600 * 1000;
const isProd = () => process.env.NODE_ENV === 'production';
const appBase = (req) => (process.env.APP_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const nowIso = () => new Date().toISOString();
const slugify = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course';

// ---------- validation helpers ----------
const isEmail = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
const isStr = (v, min = 1, max = 5000) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
function parseList(v) {
  if (Array.isArray(v)) return v.map(String);
  try { const p = JSON.parse(v); if (Array.isArray(p)) return p.map(String); } catch {}
  return String(v || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}

// ---------- rate limiting (simple in-memory, per IP) ----------
function rateLimit({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
    arr.push(now); hits.set(key, arr);
    if (arr.length > max) return bad(res, 'Too many requests, please try again later', 429);
    next();
  };
}

function createApp({ dbPath } = {}) {
  const db = openDb(dbPath);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false })); // SPA uses inline assets; tighten when frontend is final
  app.use(express.json({ limit: '8mb' })); // base64 resource uploads (5MB file ~= 6.7MB b64)
  app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 60 }));
  app.use('/api', rateLimit({ windowMs: 60 * 1000, max: 600 }));

  // ---------- auth plumbing ----------
  function parseCookies(req) {
    const out = {};
    for (const part of String(req.headers.cookie || '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
    return out;
  }
  function currentUser(req) {
    const token = parseCookies(req)[COOKIE];
    if (!token) return null;
    const row = db.prepare(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha256(token), nowIso());
    return row || null;
  }
  const publicUser = (u) => u && ({ id: u.id, name: u.name, email: u.email, role: u.role });
  function startSession(res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)')
      .run(sha256(token), userId, new Date(Date.now() + SESSION_MS).toISOString());
    res.setHeader('Set-Cookie',
      `${COOKIE}=${token}; HttpOnly; Path=/; Max-Age=${SESSION_MS / 1000}; SameSite=Lax${isProd() ? '; Secure' : ''}`);
  }
  const requireAuth = (req, res, next) => {
    req.user = currentUser(req);
    if (!req.user) return bad(res, 'Login required', 401);
    next();
  };
  const requireRole = (...roles) => (req, res, next) => {
    req.user = currentUser(req);
    if (!req.user) return bad(res, 'Login required', 401);
    if (!roles.includes(req.user.role)) return bad(res, 'Forbidden', 403);
    next();
  };
  const notify = (userId, title, body = '') =>
    db.prepare('INSERT INTO notifications (user_id,title,body) VALUES (?,?,?)').run(userId, title, body);

  // ---------- course helpers ----------
  const courseBySlug = (slug) => db.prepare('SELECT * FROM courses WHERE slug=? AND published=1').get(slug);
  const courseById = (id) => db.prepare('SELECT * FROM courses WHERE id=?').get(id);
  const isEnrolled = (userId, courseId) =>
    !!db.prepare('SELECT 1 FROM enrollments WHERE user_id=? AND course_id=?').get(userId, courseId);
  function courseLessons(courseId) {
    return db.prepare(
      `SELECT l.*, m.title AS module_title, m.course_id FROM lessons l
       JOIN modules m ON m.id=l.module_id WHERE m.course_id=?
       ORDER BY m.sort_order, m.id, l.sort_order, l.id`).all(courseId);
  }
  function progressFor(userId, courseId) {
    const total = courseLessons(courseId).length;
    const done = userId ? db.prepare(
      `SELECT COUNT(*) c FROM progress p JOIN lessons l ON l.id=p.lesson_id
       JOIN modules m ON m.id=l.module_id
       WHERE p.user_id=? AND m.course_id=? AND p.completed=1`).get(userId, courseId).c : 0;
    return { completedLessons: done, totalLessons: total, percent: total ? Math.round(done / total * 100) : 0 };
  }
  function courseSummary(c) {
    const counts = db.prepare(
      `SELECT (SELECT COUNT(*) FROM modules WHERE course_id=?) mc,
              (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=?) lc`)
      .get(c.id, c.id);
    return {
      id: c.id, slug: c.slug, title: c.title, category: c.category, level: c.level,
      description: c.description, priceKes: c.price_kes, durationHours: c.duration_hours,
      thumbnailHue: c.thumbnail_hue, lessonCount: counts.lc, moduleCount: counts.mc,
      sample: !!c.sample,
    };
  }
  /** Can this user open this lesson? Free lessons + enrolled + staff. */
  function canAccessLesson(user, lesson) {
    if (lesson.is_free) return true;
    if (!user) return false;
    if (user.role === 'admin') return true;
    const course = courseById(lesson.course_id);
    if (user.role === 'instructor' && course && course.instructor_id === user.id) return true;
    return isEnrolled(user.id, lesson.course_id);
  }
  const lessonWithCourse = (id) => db.prepare(
    `SELECT l.*, m.title AS module_title, m.course_id, c.slug AS course_slug, c.title AS course_title
     FROM lessons l JOIN modules m ON m.id=l.module_id JOIN courses c ON c.id=m.course_id
     WHERE l.id=?`).get(id);

  app.get('/api/health', (req, res) => res.json({ ok: true, service: 'afritech-academy' }));

  // ================= AUTH =================
  app.post('/api/auth/register', (req, res) => {
    const { name, email, password } = req.body || {};
    if (!isStr(name, 2, 120)) return bad(res, 'Name is required');
    if (!isEmail(email)) return bad(res, 'Valid email is required');
    if (!isStr(password, 8, 200)) return bad(res, 'Password must be at least 8 characters');
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return bad(res, 'Email already registered', 409);
    const info = db.prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)')
      .run(name.trim(), email.toLowerCase(), hashPassword(password), 'student');
    const user = db.prepare('SELECT * FROM users WHERE id=?').get(info.lastInsertRowid);
    startSession(res, user.id);
    notify(user.id, 'Welcome to AfriTech Academy', 'Start with a free preview lesson in any course.');
    res.status(201).json({ user: publicUser(user) });
  });
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!isEmail(email) || !isStr(password, 1, 200)) return bad(res, 'Email and password are required');
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (!user || !verifyPassword(password, user.password_hash)) return bad(res, 'Invalid email or password', 401);
    startSession(res, user.id);
    res.json({ user: publicUser(user) });
  });
  app.post('/api/auth/logout', (req, res) => {
    const token = parseCookies(req)[COOKIE];
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha256(token));
    res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`);
    res.json({ ok: true });
  });
  app.get('/api/auth/me', (req, res) => res.json({ user: publicUser(currentUser(req)) }));
  app.post('/api/auth/forgot', (req, res) => {
    const { email } = req.body || {};
    if (!isEmail(email)) return bad(res, 'Valid email is required');
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    const out = { message: 'If that email is registered, a password reset link has been sent.' };
    if (user) {
      const token = crypto.randomBytes(32).toString('hex');
      db.prepare('INSERT INTO password_resets (token_hash,user_id,expires_at) VALUES (?,?,?)')
        .run(sha256(token), user.id, new Date(Date.now() + 3600 * 1000).toISOString());
      // TODO: email the reset link via a mail provider. In non-production the
      // token is returned so the demo flow can be completed end to end.
      if (!isProd()) out.resetToken = token;
    }
    res.json(out);
  });
  app.post('/api/auth/reset', (req, res) => {
    const { token, password } = req.body || {};
    if (!isStr(token, 10, 200) || !isStr(password, 8, 200)) return bad(res, 'Token and a password of 8+ characters are required');
    const row = db.prepare('SELECT * FROM password_resets WHERE token_hash=? AND expires_at>?').get(sha256(token), nowIso());
    if (!row) return bad(res, 'Invalid or expired reset token', 400);
    db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(password), row.user_id);
    db.prepare('DELETE FROM password_resets WHERE user_id=?').run(row.user_id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id);
    res.json({ ok: true, message: 'Password updated. Please log in.' });
  });
  app.put('/api/auth/profile', requireAuth, (req, res) => {
    const { name } = req.body || {};
    if (!isStr(name, 2, 120)) return bad(res, 'Name is required');
    db.prepare('UPDATE users SET name=? WHERE id=?').run(name.trim(), req.user.id);
    res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)) });
  });
  app.put('/api/auth/password', requireAuth, (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!verifyPassword(currentPassword || '', req.user.password_hash)) return bad(res, 'Current password is incorrect', 401);
    if (!isStr(newPassword, 8, 200)) return bad(res, 'New password must be at least 8 characters');
    db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(newPassword), req.user.id);
    res.json({ ok: true });
  });

  // ================= PUBLIC =================
  app.get('/api/courses', (req, res) => {
    const { search = '', category = '', level = '', sort = '' } = req.query;
    let rows = db.prepare('SELECT * FROM courses WHERE published=1').all();
    if (search) { const q = String(search).toLowerCase(); rows = rows.filter(c => (c.title + ' ' + c.description + ' ' + c.category).toLowerCase().includes(q)); }
    if (category) rows = rows.filter(c => c.category.toLowerCase() === String(category).toLowerCase());
    if (level) rows = rows.filter(c => c.level.toLowerCase() === String(level).toLowerCase());
    const sorts = {
      'price-asc': (a, b) => a.price_kes - b.price_kes,
      'price-desc': (a, b) => b.price_kes - a.price_kes,
      title: (a, b) => a.title.localeCompare(b.title),
      duration: (a, b) => b.duration_hours - a.duration_hours,
    };
    rows.sort(sorts[sort] || ((a, b) => a.id - b.id));
    res.json({ courses: rows.map(courseSummary) });
  });
  app.get('/api/categories', (req, res) => {
    const rows = db.prepare(
      `SELECT category AS name, COUNT(*) AS count FROM courses WHERE published=1
       GROUP BY category ORDER BY category`).all();
    res.json({ categories: rows });
  });
  app.get('/api/courses/:slug', (req, res) => {
    const course = courseBySlug(req.params.slug);
    if (!course) return bad(res, 'Course not found', 404);
    const user = currentUser(req);
    const enrolled = user ? isEnrolled(user.id, course.id) : false;
    const modules = db.prepare('SELECT * FROM modules WHERE course_id=? ORDER BY sort_order,id').all(course.id)
      .map(m => ({
        id: m.id, title: m.title,
        lessons: db.prepare('SELECT * FROM lessons WHERE module_id=? ORDER BY sort_order,id').all(m.id)
          .map(l => ({
            id: l.id, title: l.title, durationMin: l.duration_min, free: !!l.is_free,
            locked: !canAccessLesson(user, { ...l, course_id: course.id }),
            hasVideo: !!l.video_url,
          })),
      }));
    res.json({
      course: {
        ...courseSummary(course),
        objectives: parseList(course.objectives),
        prerequisites: parseList(course.prerequisites),
        modules,
      },
      enrolled,
      progress: progressFor(user && user.id, course.id),
    });
  });
  app.get('/api/announcements', (req, res) => {
    res.json({ announcements: db.prepare('SELECT * FROM announcements ORDER BY id DESC LIMIT 50').all() });
  });
  app.post('/api/contact', (req, res) => {
    const { name, email, message } = req.body || {};
    if (!isStr(name, 2, 120) || !isEmail(email) || !isStr(message, 5, 5000)) return bad(res, 'Name, valid email and message are required');
    db.prepare('INSERT INTO contact_messages (name,email,message) VALUES (?,?,?)').run(name.trim(), email, message.trim());
    res.status(201).json({ ok: true, message: 'Thanks - we will get back to you.' });
  });
  app.get('/api/certificates/verify/:certId', (req, res) => {
    const cert = db.prepare(
      `SELECT cert.*, u.name AS student_name, c.title AS course_title FROM certificates cert
       JOIN users u ON u.id=cert.user_id JOIN courses c ON c.id=cert.course_id
       WHERE cert.cert_id=?`).get(req.params.certId);
    if (!cert) return res.json({ valid: false });
    res.json({
      valid: true,
      certificate: {
        certId: cert.cert_id, studentName: cert.student_name,
        courseTitle: cert.course_title, completedAt: cert.completed_at,
      },
    });
  });

  // ================= LEARNING =================
  app.get('/api/lessons/:id', (req, res) => {
    const lesson = lessonWithCourse(Number(req.params.id));
    if (!lesson) return bad(res, 'Lesson not found', 404);
    const user = currentUser(req);
    if (!canAccessLesson(user, lesson)) {
      return res.status(403).json({ error: 'This lesson is locked. Purchase the course to continue.', locked: true });
    }
    const resources = db.prepare('SELECT * FROM resources WHERE lesson_id=? ORDER BY id').all(lesson.id)
      .map(r => ({
        id: r.id, title: r.title, type: r.type,
        url: r.file_path ? `/api/resources/${r.id}/download` : r.url,
      }));
    res.json({
      lesson: {
        id: lesson.id, title: lesson.title, content: lesson.content,
        videoUrl: lesson.video_url, resources,
        moduleTitle: lesson.module_title, courseSlug: lesson.course_slug,
        durationMin: lesson.duration_min, free: !!lesson.is_free,
      },
    });
  });
  app.get('/api/resources/:id/download', (req, res) => {
    const r = db.prepare('SELECT * FROM resources WHERE id=?').get(Number(req.params.id));
    if (!r || !r.file_path) return bad(res, 'Resource not found', 404);
    const lesson = lessonWithCourse(r.lesson_id);
    if (!canAccessLesson(currentUser(req), lesson)) return bad(res, 'Locked', 403);
    const file = path.join(uploadDir(), path.basename(r.file_path));
    if (!fs.existsSync(file)) return bad(res, 'File missing', 404);
    res.download(file, r.title);
  });
  app.get('/api/lessons/:id/notes.pdf', (req, res) => {
    const lesson = lessonWithCourse(Number(req.params.id));
    if (!lesson) return bad(res, 'Lesson not found', 404);
    if (!canAccessLesson(currentUser(req), lesson)) {
      return res.status(403).json({ error: 'This lesson is locked.', locked: true });
    }
    const pdf = makePdf([
      { text: 'AfriTech Academy', size: 11, bold: true },
      { text: lesson.course_title, size: 13, gap: 22 },
      { text: `${lesson.module_title} - ${lesson.title}`, size: 16, bold: true, gap: 26 },
      ...textToLines(lesson.content),
    ]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${slugify(lesson.title)}-notes.pdf"`);
    res.send(pdf);
  });
  app.post('/api/progress', requireAuth, (req, res) => {
    const { lessonId, completed } = req.body || {};
    const lesson = lessonWithCourse(Number(lessonId));
    if (!lesson) return bad(res, 'Lesson not found', 404);
    if (!canAccessLesson(req.user, lesson)) return res.status(403).json({ error: 'Locked', locked: true });
    db.prepare(
      `INSERT INTO progress (user_id,lesson_id,completed,completed_at) VALUES (?,?,?,?)
       ON CONFLICT(user_id,lesson_id) DO UPDATE SET completed=excluded.completed, completed_at=excluded.completed_at`)
      .run(req.user.id, lesson.id, completed ? 1 : 0, completed ? nowIso() : null);
    res.json({ progress: progressFor(req.user.id, lesson.course_id) });
  });
  const certRow = (c) => ({
    id: c.id, certId: c.cert_id, courseId: c.course_id,
    courseTitle: c.course_title, completedAt: c.completed_at,
  });
  const myCertificates = (userId) => db.prepare(
    `SELECT cert.*, c.title AS course_title FROM certificates cert
     JOIN courses c ON c.id=cert.course_id WHERE cert.user_id=? ORDER BY cert.id DESC`).all(userId).map(certRow);

  app.get('/api/dashboard', requireAuth, (req, res) => {
    const enrolledRows = db.prepare(
      `SELECT c.* FROM enrollments e JOIN courses c ON c.id=e.course_id
       WHERE e.user_id=? ORDER BY e.id DESC`).all(req.user.id);
    const enrolled = enrolledRows.map(c => {
      const lessons = courseLessons(c.id);
      const doneIds = new Set(db.prepare('SELECT lesson_id FROM progress WHERE user_id=? AND completed=1')
        .all(req.user.id).map(r => r.lesson_id));
      const next = lessons.find(l => !doneIds.has(l.id)) || lessons[lessons.length - 1];
      return { course: courseSummary(c), progress: progressFor(req.user.id, c.id), lastLessonId: next ? next.id : null };
    });
    const wishlist = db.prepare(
      `SELECT c.* FROM wishlist w JOIN courses c ON c.id=w.course_id WHERE w.user_id=? ORDER BY w.created_at DESC`)
      .all(req.user.id).map(courseSummary);
    const notifications = db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 30').all(req.user.id);
    const certificates = myCertificates(req.user.id);
    res.json({
      enrolled, wishlist, certificates, notifications,
      stats: {
        enrolledCount: enrolled.length,
        completedCourses: enrolled.filter(e => e.progress.percent === 100).length,
        certificatesCount: certificates.length,
        lessonsCompleted: db.prepare('SELECT COUNT(*) c FROM progress WHERE user_id=? AND completed=1').get(req.user.id).c,
      },
    });
  });
  app.post('/api/wishlist', requireAuth, (req, res) => {
    const course = courseById(Number((req.body || {}).courseId));
    if (!course) return bad(res, 'Course not found', 404);
    const existing = db.prepare('SELECT 1 FROM wishlist WHERE user_id=? AND course_id=?').get(req.user.id, course.id);
    if (existing) db.prepare('DELETE FROM wishlist WHERE user_id=? AND course_id=?').run(req.user.id, course.id);
    else db.prepare('INSERT INTO wishlist (user_id,course_id) VALUES (?,?)').run(req.user.id, course.id);
    res.json({ wishlisted: !existing });
  });

  // Quiz / project access: enrolled (or staff). Free-preview users must enrol.
  function requireCourseAccess(req, res) {
    const course = courseBySlug(req.params.slug);
    if (!course) { bad(res, 'Course not found', 404); return null; }
    const staff = req.user.role === 'admin' || (req.user.role === 'instructor' && course.instructor_id === req.user.id);
    if (!staff && !isEnrolled(req.user.id, course.id)) {
      res.status(403).json({ error: 'Enrol in this course to access this.', locked: true });
      return null;
    }
    return course;
  }
  app.get('/api/courses/:slug/quiz', requireAuth, (req, res) => {
    const course = requireCourseAccess(req, res); if (!course) return;
    const quiz = db.prepare('SELECT * FROM quizzes WHERE course_id=?').get(course.id);
    if (!quiz) return bad(res, 'No quiz for this course', 404);
    const questions = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id=? ORDER BY sort_order,id').all(quiz.id)
      .map(q => ({ id: q.id, question: q.question, options: parseList(q.options) }));
    res.json({ quiz: { id: quiz.id, title: quiz.title, questions } });
  });
  app.post('/api/courses/:slug/quiz/submit', requireAuth, (req, res) => {
    const course = requireCourseAccess(req, res); if (!course) return;
    const quiz = db.prepare('SELECT * FROM quizzes WHERE course_id=?').get(course.id);
    if (!quiz) return bad(res, 'No quiz for this course', 404);
    const answers = (req.body || {}).answers || {};
    const questions = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id=?').all(quiz.id);
    let score = 0;
    for (const q of questions) if (Number(answers[q.id]) === q.correct_index) score++;
    const total = questions.length;
    const passed = total > 0 && (score / total * 100) >= (quiz.pass_percent || 60);
    db.prepare('INSERT INTO quiz_attempts (user_id,quiz_id,score,total,passed) VALUES (?,?,?,?,?)')
      .run(req.user.id, quiz.id, score, total, passed ? 1 : 0);
    res.json({ score, total, passed });
  });
  app.get('/api/courses/:slug/project', requireAuth, (req, res) => {
    const course = requireCourseAccess(req, res); if (!course) return;
    const project = db.prepare('SELECT * FROM projects WHERE course_id=?').get(course.id);
    if (!project) return bad(res, 'No project for this course', 404);
    res.json({ project });
  });
  app.post('/api/submissions', requireAuth, (req, res) => {
    const { courseId, link, text } = req.body || {};
    const course = courseById(Number(courseId));
    if (!course) return bad(res, 'Course not found', 404);
    if (!isEnrolled(req.user.id, course.id) && req.user.role === 'student') {
      return res.status(403).json({ error: 'Enrol in this course to submit a project.', locked: true });
    }
    if (!isStr(link || '', 0, 1000) && !isStr(text || '', 0, 10000)) return bad(res, 'Provide a project link and/or description');
    if (link && !/^https?:\/\//i.test(link)) return bad(res, 'Link must start with http:// or https://');
    const info = db.prepare('INSERT INTO submissions (user_id,course_id,link,text) VALUES (?,?,?,?)')
      .run(req.user.id, course.id, String(link || ''), String(text || ''));
    res.status(201).json({ submission: db.prepare('SELECT * FROM submissions WHERE id=?').get(info.lastInsertRowid) });
  });
  app.get('/api/submissions/mine', requireAuth, (req, res) => {
    const submissions = db.prepare(
      `SELECT s.*, c.title AS course_title, c.slug AS course_slug FROM submissions s
       JOIN courses c ON c.id=s.course_id WHERE s.user_id=? ORDER BY s.id DESC`).all(req.user.id);
    res.json({ submissions });
  });
  app.post('/api/courses/:slug/complete-check', requireAuth, (req, res) => {
    const course = requireCourseAccess(req, res); if (!course) return;
    const progress = progressFor(req.user.id, course.id);
    const quiz = db.prepare('SELECT * FROM quizzes WHERE course_id=?').get(course.id);
    const quizPassed = !quiz || !!db.prepare(
      'SELECT 1 FROM quiz_attempts WHERE user_id=? AND quiz_id=? AND passed=1').get(req.user.id, quiz.id);
    const completed = progress.totalLessons > 0 && progress.percent === 100 && quizPassed;
    if (!completed) return res.json({ completed: false, progress, quizPassed });
    let cert = db.prepare(
      `SELECT cert.*, c.title AS course_title FROM certificates cert JOIN courses c ON c.id=cert.course_id
       WHERE cert.user_id=? AND cert.course_id=?`).get(req.user.id, course.id);
    if (!cert) {
      const certId = 'AFR-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      db.prepare('INSERT INTO certificates (cert_id,user_id,course_id) VALUES (?,?,?)').run(certId, req.user.id, course.id);
      notify(req.user.id, 'Certificate earned', `You completed ${course.title}. Certificate ${certId}.`);
      cert = db.prepare(
        `SELECT cert.*, c.title AS course_title FROM certificates cert JOIN courses c ON c.id=cert.course_id
         WHERE cert.cert_id=?`).get(certId);
    }
    res.json({ completed: true, progress, quizPassed, certificate: certRow(cert) });
  });

  // ================= CERTIFICATES =================
  app.get('/api/certificates/mine', requireAuth, (req, res) => res.json({ certificates: myCertificates(req.user.id) }));
  function certForPdf(req, res) {
    const cert = db.prepare(
      `SELECT cert.*, u.name AS student_name, c.title AS course_title FROM certificates cert
       JOIN users u ON u.id=cert.user_id JOIN courses c ON c.id=cert.course_id
       WHERE cert.cert_id=?`).get(req.params.certId);
    if (!cert) { bad(res, 'Certificate not found', 404); return null; }
    const user = currentUser(req);
    if (!user || (user.id !== cert.user_id && user.role !== 'admin')) { bad(res, 'Forbidden', 403); return null; }
    return cert;
  }
  app.get('/api/certificates/:certId/pdf', (req, res) => {
    const cert = certForPdf(req, res); if (!cert) return;
    const verifyUrl = `${appBase(req)}/verify/${cert.cert_id}`;
    // QR code is served separately at /api/certificates/:certId/qr.png
    // (embedding PNGs in a hand-rolled PDF is intentionally avoided).
    const pdf = makePdf([
      { text: 'AfriTech Academy', size: 20, bold: true, center: true, gap: 90 },
      { text: 'Certificate of Completion', size: 28, bold: true, center: true, gap: 60 },
      { text: 'This certifies that', size: 14, center: true, gap: 44 },
      { text: cert.student_name, size: 26, bold: true, center: true, gap: 44 },
      { text: 'has successfully completed', size: 14, center: true, gap: 40 },
      { text: cert.course_title, size: 20, bold: true, center: true, gap: 42 },
      { text: `Completed: ${String(cert.completed_at).slice(0, 10)}`, size: 12, center: true, gap: 40 },
      { text: `Certificate ID: ${cert.cert_id}`, size: 12, center: true, gap: 24 },
      { text: `Verify at: ${verifyUrl}`, size: 11, center: true, gap: 22 },
    ], { landscape: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.cert_id}.pdf"`);
    res.send(pdf);
  });
  app.get('/api/certificates/:certId/qr.png', async (req, res) => {
    const cert = certForPdf(req, res); if (!cert) return;
    try {
      const png = await QRCode.toBuffer(`${appBase(req)}/verify/${cert.cert_id}`, { width: 320, margin: 2 });
      res.setHeader('Content-Type', 'image/png');
      res.send(png);
    } catch { bad(res, 'Could not generate QR code', 500); }
  });

  // ================= PAYMENTS =================
  function uploadDir() {
    const dir = path.resolve(ROOT, process.env.UPLOAD_DIR || './uploads');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }
  const sandboxDemo = () => !pesapal.hasCreds() && !isProd();
  function unlock(userId, course, source) {
    db.prepare('INSERT OR IGNORE INTO enrollments (user_id,course_id,source) VALUES (?,?,?)')
      .run(userId, course.id, source);
  }
  function completeTransaction(txn, status) {
    // Duplicate-safe: only a pending transaction can transition.
    const info = db.prepare(
      "UPDATE transactions SET status=?, updated_at=datetime('now') WHERE id=? AND status='pending'")
      .run(status, txn.id);
    if (info.changes === 0) return false;
    if (status === 'completed') {
      const course = courseById(txn.course_id);
      unlock(txn.user_id, course, txn.mode);
      notify(txn.user_id, 'Course unlocked', `Payment confirmed. ${course.title} is now in your dashboard.`);
    }
    return true;
  }
  const txnRow = (t) => ({
    id: t.id, reference: t.reference, courseId: t.course_id, courseTitle: t.course_title,
    amount: t.amount, currency: t.currency, status: t.status, mode: t.mode, createdAt: t.created_at,
  });

  app.post('/api/payments/checkout', requireAuth, async (req, res) => {
    const { courseId, currency = 'KES' } = req.body || {};
    const course = courseById(Number(courseId));
    if (!course || !course.published) return bad(res, 'Course not found', 404);
    if (isEnrolled(req.user.id, course.id)) return bad(res, 'Already enrolled in this course', 409);
    const cur = String(currency).toUpperCase() === 'USD' ? 'USD' : 'KES';
    const amount = cur === 'USD' ? Math.max(1, Math.round(course.price_kes / 130 * 100) / 100) : course.price_kes;
    const reference = 'AFR-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();

    if (course.price_kes === 0) {
      unlock(req.user.id, course, 'free');
      return res.json({ mode: 'sandbox-demo', reference, message: 'Free course - enrolled.', enrolled: true });
    }
    if (pesapal.hasCreds()) {
      db.prepare('INSERT INTO transactions (reference,user_id,course_id,amount,currency,mode) VALUES (?,?,?,?,?,?)')
        .run(reference, req.user.id, course.id, amount, cur, 'pesapal');
      try {
        const ipnId = await pesapal.getIpnId(appBase(req));
        const order = await pesapal.submitOrder({
          reference, amount, currency: cur,
          description: `AfriTech Academy - ${course.title}`.slice(0, 100),
          callbackUrl: `${appBase(req)}/api/payments/pesapal/callback`,
          ipnId, email: req.user.email, name: req.user.name,
        });
        if (!order.redirect_url) throw new Error(order.error?.message || 'PesaPal did not return a redirect URL');
        db.prepare('UPDATE transactions SET pesapal_tracking_id=? WHERE reference=?')
          .run(order.order_tracking_id || null, reference);
        return res.json({ mode: 'pesapal', redirectUrl: order.redirect_url, reference, message: 'Redirecting to PesaPal to complete payment.' });
      } catch (err) {
        db.prepare("UPDATE transactions SET status='failed' WHERE reference=?").run(reference);
        return bad(res, `Payment provider error: ${err.message}`, 502);
      }
    }
    if (isProd()) {
      return bad(res, 'Payments are not configured yet. Please contact AfriTech Academy.', 503);
    }
    // Sandbox demo: no real money. Frontend confirms via /sandbox/confirm,
    // which simulates the verified provider callback.
    db.prepare('INSERT INTO transactions (reference,user_id,course_id,amount,currency,mode) VALUES (?,?,?,?,?,?)')
      .run(reference, req.user.id, course.id, amount, cur, 'sandbox-demo');
    res.json({
      mode: 'sandbox-demo', reference,
      message: 'Sandbox demo checkout (no PesaPal credentials configured, no real payment). Confirm to simulate a verified payment callback.',
    });
  });
  app.post('/api/payments/sandbox/confirm', requireAuth, (req, res) => {
    if (!sandboxDemo()) return bad(res, 'Sandbox demo payments are disabled', 403);
    const { reference, outcome } = req.body || {};
    if (!['success', 'failed'].includes(outcome)) return bad(res, "outcome must be 'success' or 'failed'");
    const txn = db.prepare('SELECT * FROM transactions WHERE reference=? AND user_id=?').get(reference, req.user.id);
    if (!txn) return bad(res, 'Transaction not found', 404);
    if (txn.mode !== 'sandbox-demo') return bad(res, 'Not a sandbox transaction', 400);
    completeTransaction(txn, outcome === 'success' ? 'completed' : 'failed');
    const fresh = db.prepare('SELECT * FROM transactions WHERE id=?').get(txn.id);
    res.json({
      reference, status: fresh.status,
      enrolled: fresh.status === 'completed' && isEnrolled(req.user.id, txn.course_id),
      message: fresh.status === 'completed' ? 'Demo payment confirmed - course unlocked.' : 'Demo payment failed.',
    });
  });
  async function verifyPesapal(orderTrackingId, merchantReference) {
    if (!pesapal.hasCreds() || !orderTrackingId) return false;
    const status = await pesapal.getTransactionStatus(orderTrackingId);
    const ref = merchantReference || status.merchant_reference;
    const txn = db.prepare('SELECT * FROM transactions WHERE reference=?').get(ref);
    if (!txn) return false;
    const desc = String(status.payment_status_description || '').toLowerCase();
    if (desc === 'completed') completeTransaction(txn, 'completed');
    else if (['failed', 'invalid', 'reversed'].includes(desc)) completeTransaction(txn, 'failed');
    return true;
  }
  app.post('/api/payments/pesapal/ipn', async (req, res) => {
    // PesaPal IPN: verify server-side via GetTransactionStatus, never trust the body.
    try {
      const { OrderTrackingId, OrderMerchantReference } = req.body || {};
      await verifyPesapal(OrderTrackingId, OrderMerchantReference);
      res.json({ orderNotificationType: 'IPNCHANGE', orderTrackingId: OrderTrackingId, orderMerchantReference: OrderMerchantReference, status: 200 });
    } catch (err) {
      console.error('[pesapal ipn]', err.message);
      res.status(500).json({ error: 'IPN verification failed' });
    }
  });
  app.get('/api/payments/pesapal/callback', async (req, res) => {
    try { await verifyPesapal(req.query.OrderTrackingId, req.query.OrderMerchantReference); }
    catch (err) { console.error('[pesapal callback]', err.message); }
    res.redirect('/dashboard?payment=returned');
  });
  app.get('/api/payments/mine', requireAuth, (req, res) => {
    const payments = db.prepare(
      `SELECT t.*, c.title AS course_title FROM transactions t JOIN courses c ON c.id=t.course_id
       WHERE t.user_id=? ORDER BY t.id DESC`).all(req.user.id).map(txnRow);
    res.json({ payments });
  });
  app.get('/api/payments/:reference/receipt', requireAuth, (req, res) => {
    const t = db.prepare(
      `SELECT t.*, c.title AS course_title, u.name AS student_name, u.email AS student_email
       FROM transactions t JOIN courses c ON c.id=t.course_id JOIN users u ON u.id=t.user_id
       WHERE t.reference=?`).get(req.params.reference);
    if (!t || (t.user_id !== req.user.id && req.user.role !== 'admin')) return bad(res, 'Receipt not found', 404);
    res.json({
      receipt: {
        ...txnRow(t), studentName: t.student_name, studentEmail: t.student_email,
        issuer: 'AfriTech Academy', issuedAt: t.updated_at,
      },
    });
  });

  // ================= ADMIN + INSTRUCTOR =================
  const adminOnly = requireRole('admin');
  const staffOnly = requireRole('admin', 'instructor');
  /** Instructor may only touch own courses; admin any. Returns course or null (responds). */
  function staffCourse(req, res, courseId) {
    const course = courseById(Number(courseId));
    if (!course) { bad(res, 'Course not found', 404); return null; }
    if (req.user.role === 'instructor' && course.instructor_id !== req.user.id) {
      bad(res, 'Forbidden - not your course', 403); return null;
    }
    return course;
  }
  function courseFields(body, existing = {}) {
    const f = { ...existing };
    if (body.title !== undefined) f.title = String(body.title).trim();
    if (body.slug !== undefined) f.slug = slugify(body.slug);
    else if (!f.slug && f.title) f.slug = slugify(f.title);
    if (body.category !== undefined) f.category = String(body.category).trim() || 'General';
    if (body.level !== undefined) f.level = String(body.level).trim() || 'Beginner';
    if (body.description !== undefined) f.description = String(body.description);
    if (body.priceKes !== undefined) f.price_kes = Math.max(0, Math.round(Number(body.priceKes) || 0));
    if (body.durationHours !== undefined) f.duration_hours = Math.max(0, Number(body.durationHours) || 0);
    if (body.thumbnailHue !== undefined) f.thumbnail_hue = Math.round(Number(body.thumbnailHue) || 210) % 360;
    if (body.objectives !== undefined) f.objectives = JSON.stringify(parseList(body.objectives));
    if (body.prerequisites !== undefined) f.prerequisites = JSON.stringify(parseList(body.prerequisites));
    if (body.sample !== undefined) f.sample = body.sample ? 1 : 0;
    if (body.instructorId !== undefined) f.instructor_id = body.instructorId ? Number(body.instructorId) : null;
    if (body.published !== undefined) f.published = body.published ? 1 : 0;
    return f;
  }
  function saveCourse(res, f, id) {
    if (!isStr(f.title || '', 3, 200)) { bad(res, 'Course title is required'); return null; }
    let slug = f.slug, n = 2;
    while (db.prepare('SELECT 1 FROM courses WHERE slug=? AND id IS NOT ?').get(slug, id || null)) slug = `${f.slug}-${n++}`;
    const vals = [slug, f.title, f.category || 'General', f.level || 'Beginner', f.description || '',
      f.price_kes || 0, f.duration_hours || 0, f.thumbnail_hue ?? 210, f.objectives || '[]',
      f.prerequisites || '[]', f.sample || 0, f.instructor_id || null, f.published ?? 1];
    if (id) {
      db.prepare(`UPDATE courses SET slug=?,title=?,category=?,level=?,description=?,price_kes=?,
        duration_hours=?,thumbnail_hue=?,objectives=?,prerequisites=?,sample=?,instructor_id=?,published=? WHERE id=?`)
        .run(...vals, id);
      return courseById(id);
    }
    const info = db.prepare(`INSERT INTO courses (slug,title,category,level,description,price_kes,
      duration_hours,thumbnail_hue,objectives,prerequisites,sample,instructor_id,published)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...vals);
    return courseById(info.lastInsertRowid);
  }
  const adminCourse = (c) => ({ ...courseSummary(c), objectives: parseList(c.objectives), prerequisites: parseList(c.prerequisites), instructorId: c.instructor_id, published: !!c.published });

  app.get('/api/admin/stats', adminOnly, (req, res) => {
    const one = (sql) => db.prepare(sql).get().c;
    res.json({
      stats: {
        users: one('SELECT COUNT(*) c FROM users'),
        students: one("SELECT COUNT(*) c FROM users WHERE role='student'"),
        courses: one('SELECT COUNT(*) c FROM courses'),
        lessons: one('SELECT COUNT(*) c FROM lessons'),
        enrollments: one('SELECT COUNT(*) c FROM enrollments'),
        certificates: one('SELECT COUNT(*) c FROM certificates'),
        submissions: one('SELECT COUNT(*) c FROM submissions'),
        revenueKes: db.prepare("SELECT COALESCE(SUM(amount),0) c FROM transactions WHERE status='completed' AND currency='KES'").get().c,
        transactions: one('SELECT COUNT(*) c FROM transactions'),
        contactMessages: one('SELECT COUNT(*) c FROM contact_messages'),
      },
    });
  });
  app.get('/api/admin/courses', adminOnly, (req, res) => {
    res.json({ courses: db.prepare('SELECT * FROM courses ORDER BY id').all().map(adminCourse) });
  });
  app.post('/api/admin/courses', adminOnly, (req, res) => {
    const course = saveCourse(res, courseFields(req.body || {}));
    if (course) res.status(201).json({ course: adminCourse(course) });
  });
  app.put('/api/admin/courses/:id', adminOnly, (req, res) => {
    const existing = courseById(Number(req.params.id));
    if (!existing) return bad(res, 'Course not found', 404);
    const course = saveCourse(res, courseFields(req.body || {}, existing), existing.id);
    if (course) res.json({ course: adminCourse(course) });
  });
  app.delete('/api/admin/courses/:id', adminOnly, (req, res) => {
    const info = db.prepare('DELETE FROM courses WHERE id=?').run(Number(req.params.id));
    if (!info.changes) return bad(res, 'Course not found', 404);
    res.json({ ok: true });
  });

  function createModule(req, res) {
    const course = staffCourse(req, res, req.params.id); if (!course) return;
    const { title, sortOrder } = req.body || {};
    if (!isStr(title, 2, 200)) return bad(res, 'Module title is required');
    const info = db.prepare('INSERT INTO modules (course_id,title,sort_order) VALUES (?,?,?)')
      .run(course.id, title.trim(), Number(sortOrder) || 0);
    res.status(201).json({ module: db.prepare('SELECT * FROM modules WHERE id=?').get(info.lastInsertRowid) });
  }
  function createLesson(req, res) {
    const mod = db.prepare('SELECT * FROM modules WHERE id=?').get(Number(req.params.id));
    if (!mod) return bad(res, 'Module not found', 404);
    if (!staffCourse(req, res, mod.course_id)) return;
    const { title, content = '', videoUrl = null, durationMin = 10, sortOrder = 0 } = req.body || {};
    if (!isStr(title, 2, 200)) return bad(res, 'Lesson title is required');
    if (videoUrl && !/^https?:\/\//i.test(videoUrl)) return bad(res, 'videoUrl must be an http(s) URL');
    const info = db.prepare('INSERT INTO lessons (module_id,title,content,video_url,duration_min,sort_order) VALUES (?,?,?,?,?,?)')
      .run(mod.id, title.trim(), String(content), videoUrl || null, Math.max(1, Number(durationMin) || 10), Number(sortOrder) || 0);
    recomputeFreeLessons(db, mod.course_id);
    res.status(201).json({ lesson: db.prepare('SELECT * FROM lessons WHERE id=?').get(info.lastInsertRowid) });
  }
  function updateLesson(req, res) {
    const lesson = lessonWithCourse(Number(req.params.id));
    if (!lesson) return bad(res, 'Lesson not found', 404);
    if (!staffCourse(req, res, lesson.course_id)) return;
    const b = req.body || {};
    db.prepare('UPDATE lessons SET title=?,content=?,video_url=?,duration_min=?,sort_order=? WHERE id=?').run(
      b.title !== undefined ? String(b.title).trim() : lesson.title,
      b.content !== undefined ? String(b.content) : lesson.content,
      b.videoUrl !== undefined ? (b.videoUrl || null) : lesson.video_url,
      b.durationMin !== undefined ? Math.max(1, Number(b.durationMin) || 10) : lesson.duration_min,
      b.sortOrder !== undefined ? Number(b.sortOrder) || 0 : lesson.sort_order,
      lesson.id);
    recomputeFreeLessons(db, lesson.course_id);
    res.json({ lesson: db.prepare('SELECT * FROM lessons WHERE id=?').get(lesson.id) });
  }
  function deleteLesson(req, res) {
    const lesson = lessonWithCourse(Number(req.params.id));
    if (!lesson) return bad(res, 'Lesson not found', 404);
    if (!staffCourse(req, res, lesson.course_id)) return;
    db.prepare('DELETE FROM lessons WHERE id=?').run(lesson.id);
    recomputeFreeLessons(db, lesson.course_id);
    res.json({ ok: true });
  }
  app.post('/api/admin/courses/:id/modules', adminOnly, createModule);
  app.post('/api/admin/modules/:id/lessons', adminOnly, createLesson);
  app.put('/api/admin/lessons/:id', adminOnly, updateLesson);
  app.delete('/api/admin/lessons/:id', adminOnly, deleteLesson);
  app.post('/api/instructor/courses/:id/modules', staffOnly, createModule);
  app.post('/api/instructor/modules/:id/lessons', staffOnly, createLesson);
  app.put('/api/instructor/lessons/:id', staffOnly, updateLesson);
  app.delete('/api/instructor/lessons/:id', staffOnly, deleteLesson);

  // Resource upload: base64 JSON (no multipart dependency).
  // {title, filename, base64} or {title, url}. Types pdf/txt/md/png/jpg, max 5MB.
  // Stored on local disk (UPLOAD_DIR) - use cloud object storage in production.
  const ALLOWED_EXT = { '.pdf': 'application/pdf', '.txt': 'text/plain', '.md': 'text/markdown', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
  function uploadResource(req, res) {
    const lesson = lessonWithCourse(Number(req.params.id));
    if (!lesson) return bad(res, 'Lesson not found', 404);
    if (!staffCourse(req, res, lesson.course_id)) return;
    const { title, filename, base64, url } = req.body || {};
    if (!isStr(title, 1, 200)) return bad(res, 'Resource title is required');
    if (url && !base64) {
      if (!/^https?:\/\//i.test(url)) return bad(res, 'url must be http(s)');
      const info = db.prepare('INSERT INTO resources (lesson_id,title,type,url) VALUES (?,?,?,?)')
        .run(lesson.id, title.trim(), 'link', url);
      return res.status(201).json({ resource: db.prepare('SELECT * FROM resources WHERE id=?').get(info.lastInsertRowid) });
    }
    const ext = path.extname(String(filename || '')).toLowerCase();
    if (!ALLOWED_EXT[ext]) return bad(res, 'Only pdf, txt, md, png, jpg files are allowed');
    if (!isStr(base64, 10, 8 * 1024 * 1024)) return bad(res, 'base64 file data is required');
    const buf = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ''), 'base64');
    if (buf.length === 0 || buf.length > 5 * 1024 * 1024) return bad(res, 'File must be between 1 byte and 5MB');
    const stored = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(uploadDir(), stored), buf);
    const info = db.prepare('INSERT INTO resources (lesson_id,title,type,file_path,mime,size) VALUES (?,?,?,?,?,?)')
      .run(lesson.id, title.trim(), ext.slice(1), stored, ALLOWED_EXT[ext], buf.length);
    res.status(201).json({ resource: db.prepare('SELECT * FROM resources WHERE id=?').get(info.lastInsertRowid) });
  }
  app.post('/api/admin/lessons/:id/resources', adminOnly, uploadResource);
  app.post('/api/instructor/lessons/:id/resources', staffOnly, uploadResource);

  // Quiz / project authoring (admin; instructor for own courses)
  function saveQuiz(req, res) {
    const course = staffCourse(req, res, req.params.id); if (!course) return;
    const { title = 'Course Quiz', passPercent = 60, questions } = req.body || {};
    if (!Array.isArray(questions) || !questions.length) return bad(res, 'questions array is required');
    for (const q of questions) {
      if (!isStr(q.question, 3, 1000) || !Array.isArray(q.options) || q.options.length < 2 ||
          !Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= q.options.length) {
        return bad(res, 'Each question needs question, 2+ options and a valid correctIndex');
      }
    }
    db.prepare(`INSERT INTO quizzes (course_id,title,pass_percent) VALUES (?,?,?)
      ON CONFLICT(course_id) DO UPDATE SET title=excluded.title, pass_percent=excluded.pass_percent`)
      .run(course.id, String(title), Math.min(100, Math.max(1, Number(passPercent) || 60)));
    const quiz = db.prepare('SELECT * FROM quizzes WHERE course_id=?').get(course.id);
    db.prepare('DELETE FROM quiz_questions WHERE quiz_id=?').run(quiz.id);
    const ins = db.prepare('INSERT INTO quiz_questions (quiz_id,question,options,correct_index,sort_order) VALUES (?,?,?,?,?)');
    questions.forEach((q, i) => ins.run(quiz.id, q.question, JSON.stringify(q.options.map(String)), q.correctIndex, i));
    res.status(201).json({ quiz: { id: quiz.id, title: quiz.title, questionCount: questions.length } });
  }
  function saveProject(req, res) {
    const course = staffCourse(req, res, req.params.id); if (!course) return;
    const { title, description = '', requirements = '' } = req.body || {};
    if (!isStr(title, 3, 200)) return bad(res, 'Project title is required');
    db.prepare(`INSERT INTO projects (course_id,title,description,requirements) VALUES (?,?,?,?)
      ON CONFLICT(course_id) DO UPDATE SET title=excluded.title, description=excluded.description, requirements=excluded.requirements`)
      .run(course.id, title.trim(), String(description), String(requirements));
    res.status(201).json({ project: db.prepare('SELECT * FROM projects WHERE course_id=?').get(course.id) });
  }
  app.post('/api/admin/courses/:id/quiz', adminOnly, saveQuiz);
  app.post('/api/admin/courses/:id/project', adminOnly, saveProject);
  app.post('/api/instructor/courses/:id/quiz', staffOnly, saveQuiz);
  app.post('/api/instructor/courses/:id/project', staffOnly, saveProject);

  app.get('/api/admin/users', adminOnly, (req, res) => {
    res.json({ users: db.prepare('SELECT id,name,email,role,created_at FROM users ORDER BY id').all() });
  });
  app.put('/api/admin/users/:id', adminOnly, (req, res) => {
    const { role } = req.body || {};
    if (!['student', 'instructor', 'admin'].includes(role)) return bad(res, 'Invalid role');
    const info = db.prepare('UPDATE users SET role=? WHERE id=?').run(role, Number(req.params.id));
    if (!info.changes) return bad(res, 'User not found', 404);
    res.json({ user: db.prepare('SELECT id,name,email,role FROM users WHERE id=?').get(Number(req.params.id)) });
  });
  app.get('/api/admin/transactions', adminOnly, (req, res) => {
    const transactions = db.prepare(
      `SELECT t.*, c.title AS course_title, u.email AS user_email FROM transactions t
       JOIN courses c ON c.id=t.course_id JOIN users u ON u.id=t.user_id ORDER BY t.id DESC LIMIT 500`)
      .all().map(t => ({ ...txnRow(t), userEmail: t.user_email }));
    res.json({ transactions });
  });
  app.get('/api/admin/certificates', adminOnly, (req, res) => {
    const certificates = db.prepare(
      `SELECT cert.*, c.title AS course_title, u.name AS student_name, u.email AS student_email
       FROM certificates cert JOIN courses c ON c.id=cert.course_id JOIN users u ON u.id=cert.user_id
       ORDER BY cert.id DESC`).all()
      .map(c => ({ ...certRow(c), studentName: c.student_name, studentEmail: c.student_email }));
    res.json({ certificates });
  });
  app.post('/api/admin/announcements', adminOnly, (req, res) => {
    const { title, body = '' } = req.body || {};
    if (!isStr(title, 3, 200)) return bad(res, 'Announcement title is required');
    const info = db.prepare('INSERT INTO announcements (title,body) VALUES (?,?)').run(title.trim(), String(body));
    res.status(201).json({ announcement: db.prepare('SELECT * FROM announcements WHERE id=?').get(info.lastInsertRowid) });
  });
  app.delete('/api/admin/announcements/:id', adminOnly, (req, res) => {
    const info = db.prepare('DELETE FROM announcements WHERE id=?').run(Number(req.params.id));
    if (!info.changes) return bad(res, 'Announcement not found', 404);
    res.json({ ok: true });
  });
  app.get('/api/admin/progress', adminOnly, (req, res) => {
    const progress = db.prepare(
      `SELECT u.id AS user_id, u.name, u.email, c.id AS course_id, c.title AS course_title,
              COUNT(DISTINCT l.id) AS total_lessons,
              SUM(CASE WHEN p.completed=1 THEN 1 ELSE 0 END) AS completed_lessons
       FROM enrollments e JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id
       LEFT JOIN modules m ON m.course_id=c.id LEFT JOIN lessons l ON l.module_id=m.id
       LEFT JOIN progress p ON p.lesson_id=l.id AND p.user_id=u.id
       GROUP BY u.id, c.id ORDER BY u.id, c.id`).all()
      .map(r => ({ ...r, percent: r.total_lessons ? Math.round((r.completed_lessons || 0) / r.total_lessons * 100) : 0 }));
    res.json({ progress });
  });

  app.get('/api/instructor/courses', staffOnly, (req, res) => {
    const rows = req.user.role === 'admin'
      ? db.prepare('SELECT * FROM courses ORDER BY id').all()
      : db.prepare('SELECT * FROM courses WHERE instructor_id=? ORDER BY id').all(req.user.id);
    res.json({ courses: rows.map(adminCourse) });
  });
  app.get('/api/instructor/submissions', staffOnly, (req, res) => {
    const base = `SELECT s.*, c.title AS course_title, u.name AS student_name, u.email AS student_email
      FROM submissions s JOIN courses c ON c.id=s.course_id JOIN users u ON u.id=s.user_id`;
    const submissions = req.user.role === 'admin'
      ? db.prepare(`${base} ORDER BY s.id DESC`).all()
      : db.prepare(`${base} WHERE c.instructor_id=? ORDER BY s.id DESC`).all(req.user.id);
    res.json({ submissions });
  });
  app.post('/api/instructor/submissions/:id/feedback', staffOnly, (req, res) => {
    const sub = db.prepare('SELECT * FROM submissions WHERE id=?').get(Number(req.params.id));
    if (!sub) return bad(res, 'Submission not found', 404);
    if (!staffCourse(req, res, sub.course_id)) return;
    const { feedback, grade } = req.body || {};
    if (!isStr(feedback, 1, 5000)) return bad(res, 'Feedback is required');
    db.prepare("UPDATE submissions SET feedback=?, grade=?, status='reviewed' WHERE id=?")
      .run(feedback.trim(), grade ? String(grade).slice(0, 20) : null, sub.id);
    notify(sub.user_id, 'Project feedback received', `Your project submission was reviewed${grade ? ` - grade ${grade}` : ''}.`);
    res.json({ submission: db.prepare('SELECT * FROM submissions WHERE id=?').get(sub.id) });
  });

  // ================= STATIC + SPA =================
  app.use('/api', (req, res) => bad(res, 'Not found', 404));
  const publicDir = path.join(ROOT, 'public');
  app.use(express.static(publicDir));
  app.get('*', (req, res) => {
    const index = path.join(publicDir, 'index.html');
    if (fs.existsSync(index)) return res.sendFile(index);
    res.status(404).send('AfriTech Academy API is running. Frontend not built yet.');
  });
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') return bad(res, 'Payload too large (max 5MB file)', 413);
    if (err instanceof SyntaxError) return bad(res, 'Invalid JSON body');
    console.error(err);
    bad(res, 'Internal server error', 500);
  });

  app.locals.db = db;
  return app;
}

module.exports = { createApp };
