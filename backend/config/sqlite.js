const fs = require('fs');
const path = require('path');
const env = require('./env');

let sqlite3 = null;
let db = null;
let initPromise = null;

function loadSqlite3() {
  if (!sqlite3) {
    // Lazy-load so serverless platforms without the native addon return a clear JSON error instead of crashing on import
    sqlite3 = require('sqlite3').verbose();
  }
  return sqlite3;
}

function ensureDirectory(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function runAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    if (!db) {
      return reject(new Error('SQLite database is not initialized.'));
    }
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function getAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    if (!db) {
      return reject(new Error('SQLite database is not initialized.'));
    }
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

function allAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    if (!db) {
      return reject(new Error('SQLite database is not initialized.'));
    }
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}

async function initSQLite(customPath) {
  if (db) {
    return db;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const dbPath = customPath || env.SQLITE_DB_PATH;
    ensureDirectory(dbPath);

    const driver = loadSqlite3();
    db = await new Promise((resolve, reject) => {
      const instance = new driver.Database(dbPath, (err) => {
        if (err) return reject(err);
        resolve(instance);
      });
    });

    // Enforce foreign key constraints on every connection
    await runAsync('PRAGMA foreign_keys = ON;');
    await runAsync('PRAGMA journal_mode = WAL;').catch(() => {});

    // Table 1: drives (Placement Drive Register)
    await runAsync(`
      CREATE TABLE IF NOT EXISTS drives (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_name TEXT NOT NULL CHECK(length(trim(company_name)) >= 2),
        drive_title TEXT NOT NULL CHECK(length(trim(drive_title)) >= 3),
        drive_date TEXT NOT NULL,
        location TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'on-campus' CHECK(mode IN ('on-campus', 'virtual', 'hybrid')),
        package_lpa REAL NOT NULL DEFAULT 0 CHECK(package_lpa >= 0),
        eligible_branches TEXT NOT NULL,
        min_cgpa REAL NOT NULL DEFAULT 0 CHECK(min_cgpa >= 0 AND min_cgpa <= 10),
        max_slots INTEGER NOT NULL DEFAULT 100 CHECK(max_slots > 0),
        status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'ongoing', 'completed', 'cancelled')),
        mongo_company_id TEXT,
        notes TEXT DEFAULT '',
        created_by TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    // Table 2: activity (Audit & Drive Activity Logs with Foreign Key to drives)
    await runAsync(`
      CREATE TABLE IF NOT EXISTS activity (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        drive_id INTEGER,
        actor_id TEXT,
        actor_role TEXT NOT NULL DEFAULT 'system',
        actor_email TEXT,
        action_type TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        description TEXT NOT NULL,
        metadata TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (drive_id) REFERENCES drives(id) ON DELETE SET NULL
      );
    `);

    // Helpful indexes for fast joins and filtering
    await runAsync('CREATE INDEX IF NOT EXISTS idx_drives_status_date ON drives(status, drive_date);');
    await runAsync('CREATE INDEX IF NOT EXISTS idx_activity_drive_id ON activity(drive_id);');
    await runAsync('CREATE INDEX IF NOT EXISTS idx_activity_created_at ON activity(created_at DESC);');

    console.log(`[SQLite] Connected and initialized: ${dbPath}`);
    return db;
  })().catch((err) => {
    db = null;
    throw err;
  }).finally(() => {
    initPromise = null;
  });

  return initPromise;
}

async function closeSQLite() {
  if (!db) return;
  const current = db;
  db = null;
  await new Promise((resolve, reject) => {
    current.close((err) => (err ? reject(err) : resolve()));
  });
}

function getSQLiteStatus() {
  return {
    connected: Boolean(db),
    path: path.basename(env.SQLITE_DB_PATH),
  };
}

module.exports = {
  initSQLite,
  closeSQLite,
  runAsync,
  getAsync,
  allAsync,
  getSQLiteStatus,
};
