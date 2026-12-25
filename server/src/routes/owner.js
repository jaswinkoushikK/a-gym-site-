import { Router } from 'express';
import { dbAll, dbGet, dbRun, nowIso, daysBetween } from '../db.js';
import { requireOwner } from '../auth.js';

const router = Router();
router.use(requireOwner);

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

const trainerShape = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  specialty: row.specialty,
  bio: row.bio,
  phone: row.phone,
  ratePerSession: row.rate_per_session,
  active: Boolean(row.active),
});

const equipmentShape = (row) => ({
  id: row.id,
  name: row.name,
  type: row.type,
  quantity: row.quantity,
  condition: row.condition,
  description: row.description,
});

function validatePlan(body) {
  const errors = [];
  const plan = {
    name: String(body.name || '').trim(),
    description: String(body.description || '').trim(),
    price: Number(body.price),
    duration_days: Number(body.duration_days),
    requires_trainer: body.requires_trainer ? 1 : 0,
    featured: body.featured ? 1 : 0,
  };
  if (!plan.name) errors.push('Name is required');
  if (!(plan.price >= 0)) errors.push('Price must be zero or greater');
  if (!(plan.duration_days > 0)) errors.push('Duration must be greater than zero days');
  if (errors.length) return { errors };
  return { plan };
}

function validateTrainer(body) {
  const errors = [];
  const trainer = {
    name: String(body.name || '').trim(),
    email: String(body.email || '').trim().toLowerCase(),
    specialty: String(body.specialty || '').trim(),
    bio: String(body.bio || '').trim(),
    phone: String(body.phone || '').trim(),
    rate_per_session: Number(body.rate_per_session || 0),
    active: body.active ? 1 : 0,
  };
  if (!trainer.name) errors.push('Name is required');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trainer.email)) errors.push('A valid email is required');
  if (errors.length) return { errors };
  return { trainer };
}

function validateEquipment(body) {
  const errors = [];
  const item = {
    name: String(body.name || '').trim(),
    type: String(body.type || '').trim(),
    quantity: Number(body.quantity),
    condition: String(body.condition || 'Good').trim(),
    description: String(body.description || '').trim(),
  };
  if (!item.name) errors.push('Name is required');
  if (!(item.quantity > 0)) errors.push('Quantity must be greater than zero');
  if (errors.length) return { errors };
  return { item };
}

function validationError(res, errors) {
  return res.status(400).json({ error: errors[0], errors });
}

// ---------------------------------------------------------------- catalogue

router.get('/plans', (req, res) => res.json(dbAll('SELECT * FROM plans ORDER BY id').map(planShape)));

router.post('/plans', (req, res) => {
  const { plan, errors } = validatePlan(req.body || {});
  if (errors) return validationError(res, errors);
  const info = dbRun(
    'INSERT INTO plans (name, description, price, duration_days, requires_trainer, featured) VALUES (@name, @description, @price, @duration_days, @requires_trainer, @featured)',
    plan
  );
  res.status(201).json(planShape(dbGet('SELECT * FROM plans WHERE id = ?', [info.lastInsertRowid])));
});

router.patch('/plans/:id', (req, res) => {
  const existing = dbGet('SELECT * FROM plans WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Plan not found' });
  const { plan, errors } = validatePlan({ ...existing, ...req.body });
  if (errors) return validationError(res, errors);
  dbRun(
    'UPDATE plans SET name=@name, description=@description, price=@price, duration_days=@duration_days, requires_trainer=@requires_trainer, featured=@featured WHERE id=@id',
    { ...plan, id: existing.id }
  );
  res.json(planShape(dbGet('SELECT * FROM plans WHERE id = ?', [existing.id])));
});

router.delete('/plans/:id', (req, res) => {
  const existing = dbGet('SELECT id FROM plans WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Plan not found' });
  const inUse = dbGet('SELECT COUNT(*) AS n FROM memberships WHERE plan_id = ?', [existing.id]).n;
  if (inUse > 0) return res.status(409).json({ error: 'Cannot delete a plan that has memberships' });
  dbRun('DELETE FROM plans WHERE id = ?', [existing.id]);
  res.status(204).end();
});

router.get('/trainers', (req, res) =>
  res.json(
    dbAll(
      `SELECT t.id, t.name, t.email, t.specialty, t.bio, t.phone, t.rate_per_session, t.active,
              (SELECT COUNT(*) FROM trainer_clients tc WHERE tc.trainer_id = t.id) AS client_count
       FROM trainers t ORDER BY t.id`
    ).map((row) => ({ ...trainerShape(row), clientCount: Number(row.client_count) }))
  )
);

router.post('/trainers', (req, res) => {
  const { trainer, errors } = validateTrainer(req.body || {});
  if (errors) return validationError(res, errors);
  const exists = dbGet('SELECT id FROM trainers WHERE email = ?', [trainer.email]);
  if (exists) return res.status(409).json({ error: 'A trainer with this email already exists' });
  const info = dbRun(
    `INSERT INTO trainers (name, email, specialty, bio, phone, rate_per_session, active)
     VALUES (@name, @email, @specialty, @bio, @phone, @rate_per_session, @active)`,
    trainer
  );
  res.status(201).json(trainerShape(dbGet('SELECT * FROM trainers WHERE id = ?', [info.lastInsertRowid])));
});

router.patch('/trainers/:id', (req, res) => {
  const existing = dbGet('SELECT * FROM trainers WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Trainer not found' });
  const { trainer, errors } = validateTrainer({
    ...existing,
    ...req.body,
    active: req.body.active ?? existing.active,
  });
  if (errors) return validationError(res, errors);
  dbRun(
    'UPDATE trainers SET name=@name, email=@email, specialty=@specialty, bio=@bio, phone=@phone, rate_per_session=@rate_per_session, active=@active WHERE id=@id',
    { ...trainer, id: existing.id }
  );
  res.json(trainerShape(dbGet('SELECT * FROM trainers WHERE id = ?', [existing.id])));
});

router.delete('/trainers/:id', (req, res) => {
  const existing = dbGet('SELECT id FROM trainers WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Trainer not found' });
  dbRun('UPDATE trainers SET active = 0 WHERE id = ?', [existing.id]);
  res.json({ ok: true, active: false });
});

router.get('/trainers/:id/clients', (req, res) => {
  const trainer = dbGet('SELECT id, name, active FROM trainers WHERE id = ?', [req.params.id]);
  if (!trainer) return res.status(404).json({ error: 'Trainer not found' });
  const clients = dbAll(
    `SELECT c.id, c.name, c.email, c.phone FROM trainer_clients tc
     JOIN customers c ON c.id = tc.customer_id
     WHERE tc.trainer_id = ? ORDER BY c.name`,
    [trainer.id]
  );
  res.json({ trainer, clients });
});

router.post('/trainers/:id/clients', (req, res) => {
  const trainer = dbGet('SELECT id FROM trainers WHERE id = ?', [req.params.id]);
  const customer = dbGet('SELECT id FROM customers WHERE id = ? AND role = "customer"', [req.body?.customer_id]);
  if (!trainer) return res.status(404).json({ error: 'Trainer not found' });
  if (!customer) return res.status(400).json({ error: 'Valid customer id is required' });
  dbRun('INSERT OR IGNORE INTO trainer_clients (trainer_id, customer_id) VALUES (?, ?)', [trainer.id, customer.id]);
  res.status(201).json({ ok: true });
});

router.delete('/trainers/:id/clients/:customerId', (req, res) => {
  dbRun('DELETE FROM trainer_clients WHERE trainer_id = ? AND customer_id = ?', [req.params.id, req.params.customerId]);
  res.status(204).end();
});

router.get('/equipment', (req, res) => res.json(dbAll('SELECT * FROM equipment ORDER BY id').map(equipmentShape)));

router.post('/equipment', (req, res) => {
  const { item, errors } = validateEquipment(req.body || {});
  if (errors) return validationError(res, errors);
  const info = dbRun(
    'INSERT INTO equipment (name, type, quantity, condition, description) VALUES (@name, @type, @quantity, @condition, @description)',
    item
  );
  res.status(201).json(equipmentShape(dbGet('SELECT * FROM equipment WHERE id = ?', [info.lastInsertRowid])));
});

router.patch('/equipment/:id', (req, res) => {
  const existing = dbGet('SELECT * FROM equipment WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Equipment not found' });
  const { item, errors } = validateEquipment({ ...existing, ...req.body });
  if (errors) return validationError(res, errors);
  dbRun(
    'UPDATE equipment SET name=@name, type=@type, quantity=@quantity, condition=@condition, description=@description WHERE id=@id',
    { ...item, id: existing.id }
  );
  res.json(equipmentShape(dbGet('SELECT * FROM equipment WHERE id = ?', [existing.id])));
});

router.delete('/equipment/:id', (req, res) => {
  const existing = dbGet('SELECT id FROM equipment WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Equipment not found' });
  dbRun('DELETE FROM equipment WHERE id = ?', [existing.id]);
  res.status(204).end();
});

// ---------------------------------------------------------------- members

// Derives payment and expiry status from dates, so lists and alerts always
// reflect the current date without a cron job.
router.get('/customers', (req, res) => {
  const members = dbAll(
    `SELECT c.id, c.name, c.email, c.phone,
            m.id AS membership_id, m.start_date, m.end_date, m.payment_status,
            p.name AS plan_name, p.price AS plan_price, p.duration_days
     FROM customers c
     LEFT JOIN memberships m ON m.id = (
       SELECT id FROM memberships WHERE customer_id = c.id ORDER BY end_date DESC LIMIT 1
     )
     LEFT JOIN plans p ON p.id = m.plan_id
     WHERE c.role = 'customer'
     ORDER BY c.name`
  ).map((row) => {
    const end = row.end_date ? new Date(row.end_date) : null;
    const daysRemaining = end ? daysBetween(nowIso(), row.end_date) : null;
    const expired = Boolean(end && end < new Date(nowIso()));
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      membershipId: row.membership_id,
      plan: row.plan_name || 'No active membership',
      planPrice: row.plan_price,
      startDate: row.start_date,
      endDate: row.end_date,
      daysRemaining,
      status: expired ? 'expired' : end ? 'active' : 'none',
      paymentStatus: row.payment_status === 'paid' ? 'paid' : 'unpaid',
    };
  });
  res.json(members);
});

router.get('/customers/:id/membership', (req, res) => {
  const member = dbGet(
    `SELECT c.id, c.name, c.email, c.phone, p.name AS plan_name, p.price AS plan_price
     FROM customers c
     LEFT JOIN memberships m ON m.id = (
       SELECT id FROM memberships WHERE customer_id = c.id ORDER BY end_date DESC LIMIT 1
     )
     LEFT JOIN plans p ON p.id = m.plan_id
     WHERE c.id = ? AND c.role = 'customer'`,
    [req.params.id]
  );
  if (!member) return res.status(404).json({ error: 'Customer not found' });
  const history = dbAll(
    `SELECT m.id, m.start_date, m.end_date, m.payment_status, p.name AS plan_name, p.price
     FROM memberships m JOIN plans p ON p.id = m.plan_id
     WHERE m.customer_id = ? ORDER BY m.end_date DESC`,
    [req.params.id]
  ).map((r) => ({
    id: r.id,
    plan: r.plan_name,
    price: r.price,
    startDate: r.start_date,
    endDate: r.end_date,
    paymentStatus: r.payment_status,
    status: new Date(r.end_date) >= new Date(nowIso()) ? 'active' : 'expired',
    daysRemaining: daysBetween(nowIso(), r.end_date),
  }));
  res.json({ customer: { id: member.id, name: member.name, email: member.email, phone: member.phone }, history });
});

// Owner records a payment or renews a membership. Dates are authoritative,
// so renewals extend the existing end date rather than replacing it.
router.post('/memberships/:id/renew', (req, res) => {
  const membership = dbGet('SELECT * FROM memberships WHERE id = ?', [req.params.id]);
  if (!membership) return res.status(404).json({ error: 'Membership not found' });
  const plan = dbGet('SELECT * FROM plans WHERE id = ?', [membership.plan_id]);
  const amount = Number(req.body?.amount ?? plan.price);
  const method = String(req.body?.method || 'Card');
  const status = req.body?.payment_status || 'paid';
  if (status !== 'paid' && status !== 'unpaid') return res.status(400).json({ error: 'Invalid payment status' });
  if (!(amount >= 0)) return res.status(400).json({ error: 'Invalid amount' });

  const start = req.body?.start_date || membership.start_date;
  const end = req.body?.end_date || new Date(Date.now() + plan.duration_days * 86400000).toISOString();
  if (new Date(end) <= new Date(start)) return res.status(400).json({ error: 'End date must be after start date' });

  dbRun('UPDATE memberships SET start_date=?, end_date=?, payment_status=? WHERE id=?', [start, end, status, membership.id]);
  dbRun(
    `INSERT INTO payments (membership_id, amount, status, method, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [membership.id, amount, status, method, 'Membership renewal', new Date().toISOString()]
  );

  const updated = dbGet('SELECT * FROM memberships WHERE id = ?', [membership.id]);
  res.json({ membership: updated, amount, method });
});

// ---------------------------------------------------------------- payments

router.get('/payments', (req, res) => {
  res.json(
    dbAll(
      `SELECT p.id, p.amount, p.status, p.method, p.note, p.created_at,
              c.id AS customer_id, c.name AS customer_name, c.email AS customer_email,
              m.id AS membership_id, m.end_date,
              pl.name AS plan_name
       FROM payments p
       JOIN memberships m ON m.id = p.membership_id
       JOIN customers c ON c.id = m.customer_id
       JOIN plans pl ON pl.id = m.plan_id
       ORDER BY p.created_at DESC`
    ).map((r) => ({
      id: r.id,
      amount: r.amount,
      status: r.status,
      method: r.method,
      note: r.note,
      createdAt: r.created_at,
      customerId: r.customer_id,
      customerName: r.customer_name,
      customerEmail: r.customer_email,
      membershipId: r.membership_id,
      membershipEndDate: r.end_date,
      plan: r.plan_name,
    }))
  );
});

// ---------------------------------------------------------------- dashboard

router.get('/dashboard', (req, res) => {
  const members = dbAll(
    `SELECT c.id, c.name, c.email, c.phone, m.end_date, m.payment_status, p.name AS plan_name
     FROM customers c
     LEFT JOIN memberships m ON m.id = (
       SELECT id FROM memberships WHERE customer_id = c.id ORDER BY end_date DESC LIMIT 1
     )
     LEFT JOIN plans p ON p.id = m.plan_id
     WHERE c.role = 'customer'`
  );

  const now = new Date(nowIso());
  const warningEnd = new Date(now);
  warningEnd.setDate(warningEnd.getDate() + EXPIRY_WARNING_DAYS);

  const expiringSoon = members
    .filter((m) => m.end_date && new Date(m.end_date) >= now && new Date(m.end_date) <= warningEnd)
    .map((m) => ({ ...m, daysRemaining: daysBetween(nowIso(), m.end_date) }));

  const unpaid = members
    .filter((m) => m.end_date && new Date(m.end_date) < now && m.payment_status !== 'paid')
    .map((m) => ({ ...m, daysOverdue: Math.abs(daysBetween(m.end_date, nowIso())) }));

  const trainers = dbAll(
    `SELECT t.id, t.name, t.email, t.active,
            (SELECT COUNT(*) FROM trainer_clients tc WHERE tc.trainer_id = t.id) AS client_count
     FROM trainers t ORDER BY t.id`
  );
  const activeTrainers = trainers.filter((t) => t.active === 1);
  const available = activeTrainers.filter((t) => Number(t.client_count) === 0);

  res.json({
    generatedAt: nowIso(),
    expiryWarningDays: EXPIRY_WARNING_DAYS,
    trainerSummary: {
      total: activeTrainers.length,
      available: available.length,
      busy: activeTrainers.length - available.length,
    },
    trainers: activeTrainers.map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      clientCount: Number(t.client_count),
      available: Number(t.client_count) === 0,
    })),
    expiringSoon: expiringSoon.map((m) => ({
      customerId: m.id,
      customerName: m.name,
      customerEmail: m.email,
      customerPhone: m.phone,
      plan: m.plan_name,
      endDate: m.end_date,
      daysRemaining: daysBetween(nowIso(), m.end_date),
    })),
    overdueMembers: unpaid.map((m) => ({
      customerId: m.id,
      customerName: m.name,
      customerEmail: m.email,
      customerPhone: m.phone,
      plan: m.plan_name,
      endDate: m.end_date,
      daysOverdue: Math.abs(daysBetween(m.end_date, nowIso())),
    })),
    counts: {
      members: members.length,
      expiringSoon: expiringSoon.length,
      unpaid: unpaid.length,
      trainers: activeTrainers.length,
      trainersAvailable: available.length,
    },
  });
});

export default router;