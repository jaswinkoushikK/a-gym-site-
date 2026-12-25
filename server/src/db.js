import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

const db = new DatabaseSync(process.env.DB_PATH || './gym.db');

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

const args = (params) => (Array.isArray(params) ? params : [params]);
const dbRun = (sql, params = []) => db.prepare(sql).run(...args(params));
const dbAll = (sql, params = []) => db.prepare(sql).all(...args(params));
const dbGet = (sql, params = []) => db.prepare(sql).get(...args(params));

const nowIso = () => new Date().toISOString();
const toIso = (value) => (value ? new Date(value).toISOString() : null);
const daysBetween = (a, b) => Math.ceil((new Date(b) - new Date(a)) / 86400000);

// Seed data. Membership end dates are computed from the current date so the
// demo reliably shows an active, an expiring-soon and an expired account.
const SEED = {
  plans: [
    { name: 'Day Pass', description: 'Full access to the gym and its equipment for one day.', price: 15, duration_days: 1, requires_trainer: 0, featured: 1 },
    { name: 'Standard', description: 'Unlimited gym access and locker rooms. Ideal for regular training.', price: 40, duration_days: 30, requires_trainer: 0, featured: 1 },
    { name: 'Premium', description: 'Everything in Standard plus a monthly trainer check-in and priority booking.', price: 75, duration_days: 30, requires_trainer: 1, featured: 1 },
    { name: 'Family', description: 'Up to two members share one membership and receive guest passes.', price: 120, duration_days: 90, requires_trainer: 0, featured: 0 },
  ],
  trainers: [
    { name: 'Marcus Bell', email: 'marcus.gym@example.com', specialty: 'Strength & Conditioning', bio: 'Twelve years coaching powerlifting and general strength. Can help with form, programming and load progression.', phone: '+1 555 0142', rate_per_session: 45, active: 1 },
    { name: 'Priya Nair', email: 'priya.gym@example.com', specialty: 'Weight Loss & Cardio', bio: 'Former endurance athlete focused on sustainable fat loss and endurance building.', phone: '+1 555 0188', rate_per_session: 40, active: 1 },
    { name: 'Diego Ramos', email: 'diego.gym@example.com', specialty: 'Mobility & Injury Recovery', bio: 'Sports massage and mobility specialist who works with returning and older members.', phone: '+1 555 0117', rate_per_session: 50, active: 0 },
    { name: 'Aisha Khan', email: 'aisha.gym@example.com', specialty: 'Beginners & Group Fitness', bio: 'Teaches small-group classes and helps first-timers build confidence with machines.', phone: '+1 555 0163', rate_per_session: 35, active: 1 },
  ],
  equipment: [
    { name: 'Treadmill', type: 'Cardio', quantity: 4, condition: 'Good', description: 'Commercial-grade incline treadmills with heart-rate displays.' },
    { name: 'Dumbbell Set (5-40 kg)', type: 'Free Weights', quantity: 12, condition: 'Good', description: 'Adjustable dumbbells plus a full rack of fixed weights.' },
    { name: 'Squat Rack', type: 'Strength', quantity: 2, condition: 'Fair', description: 'Rack with safety arms for assisted and unassisted lifts.' },
    { name: 'Elliptical Trainer', type: 'Cardio', quantity: 3, condition: 'Good', description: 'Low-impact ellipticals with programmable resistance.' },
    { name: 'Rowing Machine', type: 'Cardio', quantity: 2, condition: 'Excellent', description: 'Water-resistant rowing machines with workout tracking.' },
    { name: 'Cable Crossover', type: 'Strength', quantity: 1, condition: 'Fair', description: 'Multi-station cable machine for functional training.' },
  ],
  customers: [
    { name: 'Sofia Martinez', email: 'sofia@example.com', phone: '+1 555 0101', role: 'customer', password: 'password123' },
    { name: 'James Okafor', email: 'james@example.com', phone: '+1 555 0102', role: 'customer', password: 'password123' },
    { name: 'Lena Fischer', email: 'lena@example.com', phone: '+1 555 0103', role: 'customer', password: 'password123' },
    { name: 'Owner Demo', email: 'owner@example.com', phone: '+1 555 0000', role: 'owner', password: 'ownerpass' },
  ],
};

const seedDatabase = () => {
  const now = Date.now();
  const insertPlan = db.prepare(
    `INSERT INTO plans (name, description, price, duration_days, requires_trainer, featured)
     VALUES (@name, @description, @price, @duration_days, @requires_trainer, @featured)`
  );
  for (const plan of SEED.plans) insertPlan.run(plan);

  const insertTrainer = db.prepare(
    `INSERT INTO trainers (name, email, specialty, bio, phone, rate_per_session, active)
     VALUES (@name, @email, @specialty, @bio, @phone, @rate_per_session, @active)`
  );
  for (const trainer of SEED.trainers) insertTrainer.run(trainer);

  const insertEquipment = db.prepare(
    `INSERT INTO equipment (name, type, quantity, condition, description)
     VALUES (@name, @type, @quantity, @condition, @description)`
  );
  for (const item of SEED.equipment) insertEquipment.run(item);

  const insertCustomer = db.prepare(
    `INSERT INTO customers (name, email, phone, role, password_hash)
     VALUES (?, ?, ?, ?, ?)`
  );
  for (const customer of SEED.customers) {
    insertCustomer.run(
      customer.name,
      customer.email,
      customer.phone,
      customer.role,
      bcrypt.hashSync(customer.password, 10)
    );
  }

  const insertMembership = db.prepare(
    `INSERT INTO memberships (customer_id, plan_id, start_date, end_date, payment_status, created_at)
     VALUES ((SELECT id FROM customers WHERE email = ?),
             (SELECT id FROM plans WHERE name = ?), ?, ?, ?, ?)`
  );
  const memberships = [
    // Active, about 20 days left.
    ['sofia@example.com', 'Standard', now - 1000 * 60 * 60 * 24 * 40, now + 1000 * 60 * 60 * 24 * 20, 'paid'],
    // Renewing soon: about 3 days left.
    ['james@example.com', 'Premium', now - 1000 * 60 * 60 * 24 * 27, now + 1000 * 60 * 60 * 24 * 3, 'paid'],
    // Expired about 10 days ago.
    ['lena@example.com', 'Day Pass', now - 1000 * 60 * 60 * 24 * 45, now - 1000 * 60 * 60 * 24 * 10, 'paid'],
  ];
  for (const [email, plan, start, end, status] of memberships) {
    insertMembership.run(
      email,
      plan,
      new Date(start).toISOString(),
      new Date(end).toISOString(),
      status,
      new Date(start).toISOString()
    );
  }

  const insertPayment = db.prepare(
    `INSERT INTO payments (membership_id, amount, status, method, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const payments = [
    ['sofia@example.com', 'Standard', 40, 'paid', 'Card', 'Monthly membership payment'],
    ['james@example.com', 'Premium', 75, 'paid', 'Card', 'Monthly membership payment'],
    ['lena@example.com', 'Day Pass', 15, 'paid', 'Cash', 'Day pass at front desk'],
  ];
  for (const [email, plan, amount, status, method, note] of payments) {
    const membership = dbGet(
      `SELECT m.id FROM memberships m
       JOIN customers c ON c.id = m.customer_id
       JOIN plans p ON p.id = m.plan_id
       WHERE c.email = ? AND p.name = ?`,
      email,
      plan
    );
    if (membership) {
      insertPayment.run(
        membership.id,
        amount,
        status,
        method,
        note,
        new Date(now - 1000 * 60 * 60 * 24 * 20).toISOString()
      );
    }
  }

  // Link a couple of customers to trainers so the owner dashboard shows both
  // available and busy trainers. This is a workload record, not a membership.
  const linkTrainer = db.prepare(
    'INSERT OR IGNORE INTO trainer_clients (trainer_id, customer_id) VALUES (?, ?)'
  );
  const customerId = (email) => dbGet('SELECT id FROM customers WHERE email = ?', [email]).id;
  const trainerId = (email) => dbGet('SELECT id FROM trainers WHERE email = ?', [email]).id;
  linkTrainer.run(trainerId('priya.gym@example.com'), customerId('james@example.com'));
  linkTrainer.run(trainerId('aisha.gym@example.com'), customerId('sofia@example.com'));
  linkTrainer.run(trainerId('marcus.gym@example.com'), customerId('sofia@example.com'));
};

// Schema runs on every boot; seed only when the tables are empty so demo
// records are not duplicated if the database already exists.
db.exec(`
  CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    price REAL NOT NULL DEFAULT 0,
    duration_days INTEGER NOT NULL DEFAULT 30,
    requires_trainer INTEGER NOT NULL DEFAULT 0,
    featured INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS trainers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    specialty TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    rate_per_session REAL NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS equipment (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT '',
    quantity INTEGER NOT NULL DEFAULT 1,
    condition TEXT NOT NULL DEFAULT 'Good',
    description TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'owner')),
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS memberships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    plan_id INTEGER NOT NULL REFERENCES plans(id),
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    payment_status TEXT NOT NULL DEFAULT 'unpaid'
      CHECK (payment_status IN ('paid', 'unpaid')),
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_memberships_customer ON memberships(customer_id);
  CREATE INDEX IF NOT EXISTS idx_memberships_plan ON memberships(plan_id);

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    membership_id INTEGER NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
    amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'unpaid', 'refunded')),
    method TEXT NOT NULL DEFAULT 'Card',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_payments_membership ON payments(membership_id);

  CREATE TABLE IF NOT EXISTS trainer_clients (
    trainer_id INTEGER NOT NULL REFERENCES trainers(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    PRIMARY KEY (trainer_id, customer_id)
  );
`);

if (dbGet('SELECT COUNT(*) AS n FROM plans').n === 0) {
  seedDatabase();
}

export { db, dbRun, dbAll, dbGet, toIso, daysBetween, nowIso, SEED };