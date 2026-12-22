'use strict';
/**
 * Export the seed catalogue to public/demo-data.json for the static
 * GitHub Pages demo. The Express/Render deployment does not use this
 * file (it serves the real API from SQLite); the SPA only falls back
 * to it when /api/* is unreachable (e.g. GitHub Pages, which cannot
 * run the backend). Re-run after changing db/seed.js:
 *   npm run export-demo
 */
const fs = require('fs');
const path = require('path');
const { COURSES, ANNOUNCEMENTS } = require('../db/seed');

let moduleId = 0;
let lessonId = 0;
let questionId = 0;

const courses = COURSES.map((c, i) => ({
  id: i + 1,
  slug: c.slug,
  title: c.title,
  category: c.category,
  level: c.level,
  description: c.description,
  objectives: String(c.objectives || '').split('\n').filter(Boolean),
  prerequisites: [c.prerequisites].filter(Boolean),
  priceKes: c.price_kes,
  durationHours: c.duration_hours,
  thumbnailHue: c.thumbnail_hue,
  sample: !!c.sample,
  published: !!c.published,
  modules: c.modules.map((m) => ({
    id: ++moduleId,
    title: m.title,
    lessons: m.lessons.map((l) => ({
      id: ++lessonId,
      title: l.title,
      content: l.content,
      videoUrl: l.video_url || null,
      durationMin: l.duration_min,
      free: !!l.is_free,
    })),
  })),
  quiz: {
    title: c.quiz.title,
    passPercent: 60,
    questions: c.quiz.questions.map((q) => ({
      id: ++questionId,
      question: q.question,
      options: q.options,
      // Demo only: answers ship in the static file so the quiz can be
      // scored in-browser. The real server never exposes answer_index.
      answerIndex: q.answer_index,
    })),
  },
  project: {
    title: c.project.title,
    description: c.project.description,
    requirements: c.project.requirements,
  },
}));

const categories = [...new Set(courses.map((c) => c.category))]
  .sort()
  .map((name) => ({ name, count: courses.filter((c) => c.category === name).length }));

const out = {
  generatedFrom: 'db/seed.js via scripts/export-demo-data.js',
  demo: true,
  announcements: (ANNOUNCEMENTS || []).map((a, i) => ({
    id: i + 1, title: a.title, body: a.body,
    createdAt: new Date(Date.now() - i * 86400000).toISOString(),
  })),
  categories,
  courses,
};

const dest = path.join(__dirname, '..', 'public', 'demo-data.json');
fs.writeFileSync(dest, JSON.stringify(out));
console.log(`Wrote ${dest}: ${courses.length} courses, ${lessonId} lessons, ${(fs.statSync(dest).size / 1024).toFixed(0)} KB`);
