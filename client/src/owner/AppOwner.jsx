import { useEffect, useState } from 'react';
import axios from 'axios';

function LoginForm({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await axios.post('/api/login', { email, password });
    onLogin(res.data.token, res.data.user);
    setError('');
  };

  return (
    <div style={{ maxWidth: 360, margin: '2rem auto', padding: 2rem, border: '1px solid #e2e8f0', borderRadius: 6 }}>
      <h2 style={{ textAlign: 'center', marginBottom: 1.5 }}>Log in as owner</h2>
      {error && <p style={{ color: 'red', textAlign: 'center', marginBottom: 1rem }}>{error}</p>}
      <form onSubmit={handleSubmit} style={{ marginTop: 1rem }}>
        <input placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required style={{ width: '100%', padding: 0.5rem, marginBottom: 0.5rem }} />
        <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required style={{ width: '100%', padding: 0.5rem }} />
        <button type="submit" style={{ width: '100%', padding: 0.5rem }}>Sign in</button>
      </form>
    </div>
  );
}

function Dashboard({ trainers }) {
  const [expiring, setExpiring] = useState([]);
  const [overdue, setOverdue] = useState([]);
  const [load, setLoad] = useState({ members: 0, expiring: 0, unpaid: 0, trainers: 0, available: 0 });

  useEffect(() => {
    let ignore = false;
    axios.get('/api/owner/dashboard').then(r => {
      if (!ignore) { setExpiring(r.data.expiringSoon); setOverdue(r.data.overdueMembers); setLoad(r.data.counts); }
    });
    return () => { ignore = true; };
  }, []);

  return (
    <div style={{ padding: 1rem }}>
      <h2>Gym Dashboard</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit', gap: '1rem', marginBottom: 1rem }}>
        <div style={{ background: '#e2e8f0', padding: 1rem, borderRadius: 6 }}>Members: {load.members}</div>
        <div style={{ background: '#e2e8f0', padding: 1rem, borderRadius: 6 }}>Expiring: {load.expiring}</div>
        <div style={{ background: '#e2e8f0', padding: 1rem, borderRadius: 6 }}>Unpaid: {load.unpaid}</div>
        <div style={{ background: '#e2e8f0', padding: 1rem, borderRadius: 6 }}>Trainers: {load.trainers}</div>
        <div style={{ background: '#e2e8f0', padding: 1rem, borderRadius: 6 }}>Available: {load.trainersAvailable}</div>
      </div>
      <h3>Expiring soon (≤7 days)</h3>
      <ul>
        {expiring.map(m => (
          <li key={m.customerId}>
            {m.customerName} – {m.plan} – ends {new Date(m.endDate).toLocaleDateString()} ({m.daysRemaining} days left)
          </li>
        ))}
      </ul>
      <h3>Overdue members</h3>
      <ul>
        {overdue.map(m => (
          <li key={m.customerId}>
            {m.customerName} – {m.plan} – ended {new Date(m.endDate).toLocaleDateString()} ({m.daysOverdue} days overdue)
          </li>
        ))}
      </ul>
    </div>
  );
}

function TrainerManagement({ trainers, onReassign }) {
  const [form, setForm] = useState({ name: '', email: '', specialty: '', rate: '', active: true });
  const [clientList, setClientList] = useState([]);
  const [assignForm, setAssignForm] = useState({ customer_id: '' });

  useEffect(() => {
    axios.get('/api/owner/trainers').then(r => {
      setForm(r.data[0] || {});
      setClientList(r.data.map(t => ({ id: t.id, name: t.name, clientCount: t.clientCount })));
    });
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    await axios.post('/api/owner/trainers', form);
    setForm({ name: '', email: '', specialty: '', rate: '', active: true });
    useEffect(() => {}, []);
  };

  const handleReassign = async (e) => {
    e.preventDefault();
    await axios.post('/api/owner/trainers/reassign', {});
    if (onReassign) onReassign();
  };

  return (
    <div style={{ marginTop: 2rem }}>
      <h3>Trainers</h3>
      <pre style={{ fontSize: 12, marginBottom: 1rem, whiteSpace: 'pre-wrap' }}>{JSON.stringify(trainers, null, 2)}</pre>
      <button onClick={handleReassign} style={{ marginBottom: 0.5rem }}>Refresh trainer list</button>
      <h4>Add / edit trainer</h4>
      <form onSubmit={handleCreate} style={{ marginBottom: 1rem }}>
        <input name="name" defaultValue={form.name} placeholder="Name" required style={{ width: '48%', padding: 0.5rem, marginRight: 1rem }} />
        <input name="email" defaultValue={form.email} placeholder="Email" required style={{ width: '48%', padding: 0.5rem }} />
        <input name="specialty" defaultValue={form.specialty} placeholder="Specialty" style={{ width: '100%', padding: 0.5rem, marginBottom: 0.5rem }} />
        <input name="rate" defaultValue={form.rate} placeholder="Rate per session" type="number" style={{ width: '48%', padding: 0.5rem }} />
        <label>
          <input type="checkbox" checked={form.active} defaultChecked={form.active} name="active" />
          Active
        </label>
        <button type="submit">Save trainer</button>
      </form>
      <h4>Assign client to trainer</h4>
      <form onSubmit={async (e) => { e.preventDefault(); const cid = e.target.customer_id.value; await axios.post('/api/owner/trainers/clients', { customer_id: cid }); setAssignForm({ customer_id: '' }); }}>
        <input name="customer_id" defaultValue={assignForm.customer_id} placeholder="Customer ID" required style={{ width: '50%', padding: 0.5rem }} />
        <button type="submit">Assign</button>
      </form>
    </div>
  );
}

export default function AppOwner() {
  const [user, setUser] = useState(null);
  const [trainers, setTrainers] = useState([]);

  useEffect(() => {
    axios.get('/api/me').then(r => { setUser(r.data.user); if (r.data.user.role === 'owner') axios.get('/api/owner/trainers').then(r => setTrainers(r.data)); });
  }, []);

  if (!user?.role || user.role !== 'owner') {
    return <LoginForm onLogin={(token, u) => { setUser(u); }} />;
  }

  return (
    <div style={{ minHeight: '100vh', fontFamily: 'system-ui, sans-serif' }}>
      <header style={{ background: #1e293b, color: #fff, padding: 1rem }}>
        <span>Owner Dashboard</span>
      </header>
      <main style={{ padding: 1rem }}>
        <Dashboard trainers={trainers} />
        <TrainerManagement trainers={trainers} onReassign={() => { useEffect(() => {}, []); }} />
      </main>
    </div>
  );
}