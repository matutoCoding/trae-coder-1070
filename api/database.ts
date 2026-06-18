import initSqlJs, { type Database } from 'sql.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const DB_PATH = path.join(__dirname, '..', 'data', 'db.sqlite')

let db: Database | null = null

const DDL = `
CREATE TABLE IF NOT EXISTS User (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin', 'consultant', 'doctor', 'dean', 'receptionist')),
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS Room (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  equipment TEXT NOT NULL DEFAULT '',
  floor INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'maintenance', 'disabled')),
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS Customer (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS Project (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  durationMinutes INTEGER NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS Appointment (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customerId INTEGER NOT NULL REFERENCES Customer(id),
  projectId INTEGER NOT NULL REFERENCES Project(id),
  roomId INTEGER REFERENCES Room(id),
  date TEXT NOT NULL,
  startTime TEXT NOT NULL,
  endTime TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK(status IN ('pending_approval', 'approved', 'rejected', 'pre_surgery', 'executing', 'completed', 'cancelled')),
  allocationReason TEXT,
  createdBy INTEGER NOT NULL REFERENCES User(id),
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS Approval (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  appointmentId INTEGER NOT NULL REFERENCES Appointment(id),
  userId INTEGER NOT NULL REFERENCES User(id),
  role TEXT NOT NULL CHECK(role IN ('consultant', 'doctor', 'dean')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
  comment TEXT,
  source TEXT CHECK(source IN ('approvals_page', 'detail_page', 'api', 'batch')) DEFAULT 'api',
  failReason TEXT,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS Execution (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  appointmentId INTEGER NOT NULL REFERENCES Appointment(id),
  preSurgeryAssessment TEXT,
  doctorSignature TEXT,
  startedAt TEXT,
  completedAt TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pre_surgery' CHECK(status IN ('pre_surgery', 'executing', 'completed'))
);

CREATE INDEX IF NOT EXISTS idx_appointment_date ON Appointment(date);
CREATE INDEX IF NOT EXISTS idx_appointment_room_date ON Appointment(roomId, date, startTime);
CREATE INDEX IF NOT EXISTS idx_approval_appointment ON Approval(appointmentId);
CREATE INDEX IF NOT EXISTS idx_approval_user ON Approval(userId);
CREATE INDEX IF NOT EXISTS idx_execution_appointment ON Execution(appointmentId);
`

const SEED_DATA = `
INSERT OR IGNORE INTO User (id, name, username, password, role) VALUES (1, '系统管理员', 'admin', 'admin123', 'admin');
INSERT OR IGNORE INTO User (id, name, username, password, role) VALUES (2, '张咨询师', 'consultant1', '123456', 'consultant');
INSERT OR IGNORE INTO User (id, name, username, password, role) VALUES (3, '李主诊', 'doctor1', '123456', 'doctor');
INSERT OR IGNORE INTO User (id, name, username, password, role) VALUES (4, '王院长', 'dean1', '123456', 'dean');
INSERT OR IGNORE INTO User (id, name, username, password, role) VALUES (5, '赵前台', 'receptionist1', '123456', 'receptionist');

INSERT OR IGNORE INTO Room (id, name, equipment, floor, status) VALUES (1, '操作室A1', '激光仪、冷风机', 1, 'available');
INSERT OR IGNORE INTO Room (id, name, equipment, floor, status) VALUES (2, '操作室A2', '微针仪、消毒柜', 1, 'available');
INSERT OR IGNORE INTO Room (id, name, equipment, floor, status) VALUES (3, '操作室B1', '超声刀、监护仪', 2, 'available');
INSERT OR IGNORE INTO Room (id, name, equipment, floor, status) VALUES (4, '操作室B2', '光子嫩肤仪', 2, 'available');
INSERT OR IGNORE INTO Room (id, name, equipment, floor, status) VALUES (5, '操作室C1', '吸脂机、麻醉机', 3, 'available');

INSERT OR IGNORE INTO Customer (id, name, phone, notes) VALUES (1, '陈女士', '13800001111', '过敏体质');
INSERT OR IGNORE INTO Customer (id, name, phone, notes) VALUES (2, '刘女士', '13800002222', '');
INSERT OR IGNORE INTO Customer (id, name, phone, notes) VALUES (3, '周先生', '13800003333', '首次到店');

INSERT OR IGNORE INTO Project (id, name, durationMinutes, category, description) VALUES (1, '光子嫩肤', 60, '光电', '利用强脉冲光改善肤质');
INSERT OR IGNORE INTO Project (id, name, durationMinutes, category, description) VALUES (2, '超声刀紧致', 90, '光电', '聚焦超声提升紧致');
INSERT OR IGNORE INTO Project (id, name, durationMinutes, category, description) VALUES (3, '微针美塑', 45, '注射', '微针导入营养液');
INSERT OR IGNORE INTO Project (id, name, durationMinutes, category, description) VALUES (4, '玻尿酸填充', 30, '注射', '玻尿酸面部填充');
INSERT OR IGNORE INTO Project (id, name, durationMinutes, category, description) VALUES (5, '吸脂塑形', 120, '手术', '负压吸脂体雕');
`

export function persistDb(): void {
  if (!db) return
  const data = db.export()
  const dir = path.dirname(DB_PATH)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  fs.writeFileSync(DB_PATH, Buffer.from(data))
}

export function all<T = Record<string, unknown>>(sql: string, params?: unknown[]): T[] {
  const database = getDb()
  const stmt = database.prepare(sql)
  if (params) stmt.bind(params)
  const rows: T[] = []
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T)
  }
  stmt.free()
  return rows
}

export function run(sql: string, params?: unknown[]): void {
  const database = getDb()
  if (params) {
    database.run(sql, params)
  } else {
    database.run(sql)
  }
  persistDb()
}

export function get(sql: string, params?: unknown[]): Record<string, unknown> | undefined {
  const rows = all(sql, params)
  return rows[0]
}

export async function initDb(): Promise<Database> {
  if (db) return db

  const SQL = await initSqlJs()

  const dir = path.dirname(DB_PATH)
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH)
    db = new SQL.Database(fileBuffer)
    try {
      db.run('ALTER TABLE Approval ADD COLUMN source TEXT CHECK(source IN (\'approvals_page\', \'detail_page\', \'api\', \'batch\')) DEFAULT \'api\'')
    } catch (_) {}
    try {
      db.run('ALTER TABLE Approval ADD COLUMN failReason TEXT')
    } catch (_) {}
    persistDb()
  } else {
    db = new SQL.Database()
    db.run(DDL)
    db.run(SEED_DATA)
    persistDb()
  }

  return db
}

export function getDb(): Database {
  if (!db) throw new Error('Database not initialized. Call initDb() first.')
  return db
}
