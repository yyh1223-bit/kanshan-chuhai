'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');

let db;

function database() {
  if (db) return db;
  const { DatabaseSync } = require('node:sqlite');
  const filename = path.resolve(config.root, process.env.DAILY_BRIEF_DB || 'data/daily-brief.sqlite');
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS daily_brief_issue (
      beijing_date TEXT PRIMARY KEY,
      generated_at TEXT NOT NULL,
      issue_json TEXT NOT NULL CHECK(json_valid(issue_json))
    );
  `);
  return db;
}

function read(date) {
  const row = database().prepare('SELECT issue_json FROM daily_brief_issue WHERE beijing_date = ?').get(date);
  return row ? JSON.parse(row.issue_json) : null;
}

function freeze(issue) {
  const result = database().prepare(
    'INSERT INTO daily_brief_issue VALUES (?, ?, ?) ON CONFLICT(beijing_date) DO NOTHING'
  ).run(issue.beijingDate, new Date().toISOString(), JSON.stringify(issue));
  return { issue: read(issue.beijingDate), regenerated: result.changes === 1 };
}

function dates() {
  return database().prepare('SELECT beijing_date FROM daily_brief_issue ORDER BY beijing_date DESC').all()
    .map((row) => row.beijing_date);
}

function saveEditorial(original, localized) {
  return database().prepare(
    'UPDATE daily_brief_issue SET issue_json = ? WHERE beijing_date = ? AND issue_json = ?'
  ).run(JSON.stringify(localized), original.beijingDate, JSON.stringify(original)).changes === 1;
}

module.exports = { read, freeze, dates, saveEditorial };
