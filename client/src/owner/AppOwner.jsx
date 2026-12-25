import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, getToken, setToken } from '../api.js';

function LoginForm({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const data = await apiRequest('/api/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (data.user?.role !== 'owner') {
        setError('Owner account required.');
        return;
      }
      setToken(data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div style={{ maxWidth: 360, margin: '2rem auto', padding: '2rem', border: '1px solid #e2e8f0', borderRadius: 6 }}>
      <h2 style={{ textAlign: 'center', marginBottom: '1.5rem' }}>Log in as owner</h2>
      {error && <p style={{ color: 'red', textAlign: 'center', marginBottom: '1rem' }}>{error}</p>}
      <form onSubmit={handleSubmit} style={{ marginTop: '1rem' }}>
        <input
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={{ width: '100%', padding: '0.5rem', marginBottom: '0.5rem', boxSizing: 'border-box' }}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={{ width: '100%', padding: '0.5rem', marginBottom: '0.75rem', boxSizing: 'border-box' }}
        />
        <button type="submit" style={{ width: '100%', padding: '0.5rem' }}>Sign in</button>
      </form>
      <p style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.9rem' }}>
        <Link to="/">Customer portal</Link>
      </p>
    </div>
  );
}

function Dashboard({ refreshKey }) {
  const [expiring, setExpiring] = useState([]);
  const [overdue, setOverdue] = useState([]);
  const [counts, setCounts] = useState({
    members: 0,
    expiringSoon: 0,
    unpaid: 0,
    trainers: 0,
    trainersAvailable: 0,
  });
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    apiRequest('/api/owner/dashboard')
      .then((data) => {
        if (!ignore) {
          setExpiring(data.expiringSoon || []);
          setOverdue(data.overdueMembers || []);
          setCounts(data.counts || counts);
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [refreshKey]);

  return (
    <div style={{ padding: '1rem' }}>
      <h2>Gym Dashboard</h2>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
        <div style={{ background: '#e2e8f0', padding: '1rem', borderRadius: 6 }}>Members: {counts.members}</div>
        <div style={{ background: '#e2e8f0', padding: '1rem', borderRadius: 6 }}>Expiring: {counts.expiringSoon}</div>
        <div style={{ background: '#e2e8f0', padding: '1rem', borderRadius: 6 }}>Unpaid: {counts.unpaid}</div>
        <div style={{ background: '#e2e8f0', padding: '1rem', borderRadius: 6 }}>Trainers: {counts.trainers}</div>
        <div style={{ background: '#e2e8f0', padding: '1rem', borderRadius: 6 }}>Available: {counts.trainersAvailable}</div>
      </div>
      <h3>Expiring soon (&le;7 days)</h3>
      <ul>
        {expiring.map((m) => (
          <li key={m.customerId}>
            {m.customerName} - {m.plan} - ends {new Date(m.endDate).toLocaleDateString()} ({m.daysRemaining} days left)
          </li>
        ))}
      </ul>
      <h3>Overdue members</h3>
      <ul>
        {overdue.map((m) => (
          <li key={m.customerId}>
            {m.customerName} - {m.plan} - ended {new Date(m.endDate).toLocaleDateString()} ({m.daysOverdue} days overdue)
          </li>
        ))}
      </ul>
    </div>
  );
}

function TrainerManagement({ trainers, onRefresh }) {
  const [form, setForm] = useState({ name: '', email: '', specialty: '', rate_per_session: '', active: true });
  const [assignForm, setAssignForm] = useState({ trainer_id: '', customer_id: '' });
  const [message, setMessage] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    setMessage('');
    try {
      await apiRequest('/api/owner/trainers', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          rate_per_session: Number(form.rate_per_session || 0),
        }),
      });
      setForm({ name: '', email: '', specialty: '', rate_per_session: '', active: true });
      setMessage('Trainer saved.');
      onRefresh();
    } catch (err) {
      setMessage(err.message);
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    setMessage('');
    try {
      await apiRequest(`/api/owner/trainers/${assignForm.trainer_id}/clients`, {
        method: 'POST',
        body: JSON.stringify({ customer_id: Number(assignForm.customer_id) }),
      });
      setAssignForm({ trainer_id: '', customer_id: '' });
      setMessage('Client assigned.');
      onRefresh();
    } catch (err) {
      setMessage(err.message);
    }
  };

  return (
    <div style={{ marginTop: '2rem', padding: '1rem' }}>
      <h3>Trainers</h3>
      {message && <p>{message}</p>}
      <pre style={{ fontSize: 12, marginBottom: '1rem', whiteSpace: 'pre-wrap' }}>
        {JSON.stringify(trainers, null, 2)}
      </pre>
      <button onClick={onRefresh} style={{ marginBottom: '1rem' }}>Refresh trainer list</button>
      <h4>Add trainer</h4>
      <form onSubmit={handleCreate} style={{ marginBottom: '1rem', display: 'grid', gap: '0.5rem', maxWidth: 480 }}>
        <input
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Name"
          required
          style={{ padding: '0.5rem' }}
        />
        <input
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          placeholder="Email"
          required
          style={{ padding: '0.5rem' }}
        />
        <input
          value={form.specialty}
          onChange={(e) => setForm({ ...form, specialty: e.target.value })}
          placeholder="Specialty"
          style={{ padding: '0.5rem' }}
        />
        <input
          value={form.rate_per_session}
          onChange={(e) => setForm({ ...form, rate_per_session: e.target.value })}
          placeholder="Rate per session"
          type="number"
          style={{ padding: '0.5rem' }}
        />
        <label>
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />{' '}
          Active
        </label>
        <button type="submit">Save trainer</button>
      </form>
      <h4>Assign client to trainer</h4>
      <form onSubmit={handleAssign} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <input
          value={assignForm.trainer_id}
          onChange={(e) => setAssignForm({ ...assignForm, trainer_id: e.target.value })}
          placeholder="Trainer ID"
          required
          style={{ padding: '0.5rem' }}
        />
        <input
          value={assignForm.customer_id}
          onChange={(e) => setAssignForm({ ...assignForm, customer_id: e.target.value })}
          placeholder="Customer ID"
          required
          style={{ padding: '0.5rem' }}
        />
        <button type="submit">Assign</button>
      </form>
    </div>
  );
}

export default function AppOwner() {
  const [user, setUser] = useState(null);
  const [trainers, setTrainers] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadTrainers = useCallback(() => {
    apiRequest('/api/owner/trainers')
      .then((data) => setTrainers(data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    apiRequest('/api/me')
      .then((data) => {
        if (data?.role === 'owner') {
          setUser(data);
        }
      })
      .catch(() => {
        setToken(null);
      });
  }, []);

  useEffect(() => {
    if (user?.role === 'owner') {
      loadTrainers();
    }
  }, [user, refreshKey, loadTrainers]);

  const handleRefresh = () => setRefreshKey((k) => k + 1);

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setTrainers([]);
  };

  if (!user || user.role !== 'owner') {
    return <LoginForm onLogin={setUser} />;
  }

  return (
    <div style={{ minHeight: '100vh', fontFamily: 'system-ui, sans-serif' }}>
      <header style={{ background: '#1e293b', color: '#fff', padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>Owner Dashboard</span>
        <button onClick={handleLogout}>Log out</button>
      </header>
      <main style={{ padding: '1rem', maxWidth: 960, margin: '0 auto' }}>
        <Dashboard refreshKey={refreshKey} />
        <TrainerManagement trainers={trainers} onRefresh={handleRefresh} />
      </main>
    </div>
  );
}
