import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
      <h2 style={{ textAlign: 'center', marginBottom: 1.5 }}>Log in</h2>
      {error && <p style={{ color: 'red', textAlign: 'center', marginBottom: 1rem }}>{error}</p>}
      <form onSubmit={handleSubmit} style={{ marginTop: 1rem }}>
        <input
          placeholder="Email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          style={{ width: '100%', padding: 0.5rem, marginBottom: 0.5rem }}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
          style={{ width: '100%', padding: 0.5rem }}
        />
        <button type="submit" style={{ width: '100%', padding: 0.5rem }}>Sign in</button>
      </form>
    </div>
  );
}

function MembershipView({ user }) {
  const [membership, setMembership] = useState(null);
  const [history, setHistory] = useState([]);
  const [warningDays, setWarningDays] = useState(7);
  const [showAlert, setShowAlert] = useState(false);

  useEffect(() => {
    let ignore = false;
    axios.get('/api/me/membership', { params: { warningDays } })
      .then(r => { if (!ignore) { setMembership(r.data.membership); setHistory(r.data.history); } });
    return () => { ignore = true; };
  }, [warningDays, user]);

  useEffect(() => {
    if (!membership) return;
    if (membership.renewsWithinWarning) setShowAlert(true);
  }, [membership]);

  const handleRenew = () => {
    // Navigate to owner renewal or just alert
    alert('Renew your membership – speak to the owner.');
    setShowAlert(false);
  };

  return (
    <div style={{ padding: 1rem }}>
      {showAlert && (
        <div style={{ background: '#fef3c7', border: '1px solid #f59e0b', borderRadius: 6, padding: 1rem, marginBottom: 1rem }}>
          <strong>Your membership is about to expire!</strong> {membership.daysRemaining} day(s) remaining. <button onClick={handleRenew}>Renew now</button>
        </div>
      )}
      {!membership && <p>No active membership found.</p>}
      {membership && (
        <dl style={{ marginTop: 1rem }}>
          <div>Plan: {membership.plan}</div>
          <div>Price: ${membership.price}</div>
          <div>Start: {new Date(membership.startDate).toLocaleDateString()}</div>
          <div>End: {new Date(membership.endDate).toLocaleDateString()}</div>
          <div>Status: {membership.status}</div>
          {membership.daysRemaining !== null && <div>Days remaining: {membership.daysRemaining}</div>}
        </dl>
      )}
      <h3>Membership history</h3>
      <ul>
        {history.map(m => (
          <li key={m.id}> {m.plan} — {m.status} (ended {new Date(m.endDate).toLocaleDateString()}) </li>
        ))}
      </ul>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    axios.get('/api/me').then(r => setUser(r.data.user)).catch(() => setUser(null));
  }, []);

  useEffect(() => {
    if (!user?.role) navigate('/login');
  }, [user]);

  return (
    <div style={{ minHeight: '100vh', fontFamily: 'system-ui, sans-serif' }}>
      {user?.role === 'customer'
        ? <MembershipView user={user} />
        : user?.role === 'owner'
          ? null
          : <LoginForm onLogin={(token, u) => { setUser(u); navigate('/'); }} />
      }
    </div>
  );
}