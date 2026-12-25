import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
      setToken(data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div style={{ maxWidth: 360, margin: '2rem auto', padding: '2rem', border: '1px solid #e2e8f0', borderRadius: 6 }}>
      <h2 style={{ textAlign: 'center', marginBottom: '1.5rem' }}>Log in</h2>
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
        <Link to="/owner">Owner portal</Link>
      </p>
    </div>
  );
}

function MembershipView({ user, onLogout }) {
  const [membership, setMembership] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [showAlert, setShowAlert] = useState(false);

  useEffect(() => {
    let ignore = false;
    apiRequest('/api/me/membership')
      .then((data) => {
        if (!ignore) {
          setMembership(data.membership);
          setHistory(data.history || []);
          setShowAlert(Boolean(data.membership?.renewsWithinWarning));
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [user]);

  const handleRenew = () => {
    alert('Renew your membership - speak to the owner.');
    setShowAlert(false);
  };

  return (
    <div style={{ padding: '1rem', maxWidth: 720, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Welcome, {user.name}</h2>
        <button onClick={onLogout}>Log out</button>
      </div>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      {showAlert && membership && (
        <div style={{ background: '#fef3c7', border: '1px solid #f59e0b', borderRadius: 6, padding: '1rem', marginBottom: '1rem' }}>
          <strong>Your membership is about to expire!</strong> {membership.daysRemaining} day(s) remaining.{' '}
          <button onClick={handleRenew}>Renew now</button>
        </div>
      )}
      {!membership && !error && <p>No active membership found.</p>}
      {membership && (
        <dl style={{ marginTop: '1rem' }}>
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
        {history.map((m) => (
          <li key={m.id}>
            {m.plan} - {m.status} (ended {new Date(m.endDate).toLocaleDateString()})
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!getToken()) return;
    apiRequest('/api/me')
      .then((data) => {
        if (data?.role === 'owner') {
          navigate('/owner');
        } else {
          setUser(data);
        }
      })
      .catch(() => {
        setToken(null);
        setUser(null);
      });
  }, [navigate]);

  const handleLogin = (u) => {
    if (u.role === 'owner') {
      navigate('/owner');
    } else {
      setUser(u);
      navigate('/');
    }
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    navigate('/');
  };

  return (
    <div style={{ minHeight: '100vh', fontFamily: 'system-ui, sans-serif' }}>
      {user?.role === 'customer' ? (
        <MembershipView user={user} onLogout={handleLogout} />
      ) : (
        <LoginForm onLogin={handleLogin} />
      )}
    </div>
  );
}
