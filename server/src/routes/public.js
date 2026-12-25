import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { dbAll, dbGet, dbRun, nowIso, daysBetween } from '../db.js';
import { signToken, requireAuth, publicUser, verifyPassword } from '../auth.js';

const router = Router();
const EXPIRY_WARNING_DAYS = Number(process.env.EXPIRY_WARNING_DAYS || 7);

const planShape = (row) => ({
  id: row.id,
  name: row.name,
  description: row.description,
  price: row.price,
  durationDays: row.duration_days,
  requiresTrainer: Boolean(row.requires_trainer),
  featured: Boolean(row.featured),
});

// Public catalogue: no member or owner data is exposed here.
router.get('/plans', (req, res) => {
  res.json(dbAll('SELECT * FROM plans ORDER BY price ASC').map(planShape));
});

router.get('/trainers', (req, res) => {
  res.json(
    dbAll('SELECT * FROM trainers ORDER BY active DESC, name ASC').map((row) => ({
      id: row.id,
      name: row.name,
      specialty: row.specialty,
      bio: row.bio,
      phone: row.phone,
      ratePerSession: row.rate_per_session,
      active: Boolean(row.active),
    }))
  );
});

router.get('/equipment', (req, res) => {
  res.json(dbAll('SELECT * FROM equipment ORDER BY type, name'));
});

// Customers log in to see their own membership and any renewal reminders.
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
  const user = dbGet('SELECT * FROM customers WHERE email = ?', [String(email).trim().toLowerCase()]);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  return res.json({ token: signToken(user), user: publicUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  res.json(publicUser(req.user));
});

router.get('/me/membership', requireAuth, (req, res) => {
  if (req.user.role !== 'customer') return res.status(403).json({ error: 'Customers only' });

  const rows = dbAll(
    `SELECT m.id, m.start_date, m.end_date, m.payment_status, p.name AS plan_name, p.price
     FROM memberships m
     JOIN plans p ON p.id = m.plan_id
     WHERE m.customer_id = ?
     ORDER BY m.end_date DESC`,
    [req.user.id]
  );

  const current =
    rows.find((r) => new Date(r.end_date) > new Date(nowIso())) ||
    rows[0] ||
    null;

  const membership = current
    ? {
        id: current.id,
        plan: current.plan_name,
        price: current.price,
        startDate: current.start_date,
        endDate: current.end_date,
        paymentStatus: current.payment_status,
        status: new Date(current.end_date) >= new Date(nowIso()) ? 'active' : 'expired',
        daysRemaining: Math.max(0, daysBetween(nowIso(), current.end_date)),
        renewsWithinWarning:
          new Date(current.end_date) >= new Date(nowIso()) &&
          daysBetween(nowIso(), current.end_date) <= EXPIRY_WARNING_DAYS,
        warningDays: EXPIRY_WARNING_DAYS,
      }
    : null;

  // A customer may hold more than one historical membership; the API returns
  // the latest one as current and the rest as history.
  const history = rows.map((r) => ({
    id: r.id,
    plan: r.plan_name,
    price: r.price,
    startDate: r.start_date,
    endDate: r.end_date,
    paymentStatus: r.payment_status,
    status: new Date(r.end_date) >= new Date(nowIso()) ? 'active' : 'expired',
  }));

  res.json({ membership, history, warningDays: EXPIRY_WARNING_DAYS });
});

// Optional public signup lets customers create their own account, which makes
// the customer flow testable without the owner managing every record.
router.post('/signup', (req, res) => {
  const { name, email, password, phone = '' } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  const normalized = String(email).trim().toLowerCase();
  const existing = dbGet('SELECT id FROM customers WHERE email = ?', [normalized]);
  if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

  const info = dbRun(
    'INSERT INTO customers (name, email, phone, role, password_hash) VALUES (?, ?, ?, ?, ?)',
    [name.trim(), normalized, phone, 'customer', bcrypt.hashSync(password, 10)]
  );
  const user = dbGet('SELECT id, name, email, role FROM customers WHERE id = ?', [info.lastInsertRowid]);
  return res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

export default router;