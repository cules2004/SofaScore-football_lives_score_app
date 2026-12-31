import { useState } from 'react';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { Card, Placeholder } from '../components.jsx';
import { api } from '../lib/api.js';
import { useUser } from '../lib/context.js';

const GOOGLE_CLIENT_ID = '462048970857-r86aktrklktk51akj7o90pnlf54bqr96.apps.googleusercontent.com';

const MODES = {
  login: { title: 'Đăng nhập', submit: 'Đăng nhập', path: '/auth/login', fields: ['username', 'password'] },
  register: { title: 'Tạo tài khoản', submit: 'Đăng ký', path: '/auth/register', fields: ['username', 'email', 'password'] },
  forgot: { title: 'Quên mật khẩu', submit: 'Gửi link đặt lại mật khẩu', path: '/auth/forgot-password', fields: ['email'] },
};

const FIELDS = {
  username: { label: 'Tên đăng nhập', type: 'text', autoComplete: 'username' },
  email: { label: 'Email', type: 'email', autoComplete: 'email' },
  password: { label: 'Mật khẩu', type: 'password' },
};

function AuthForm() {
  const { login } = useUser();
  const [mode, setMode] = useState('login');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { title, submit, path, fields } = MODES[mode];

  const switchTo = (next) => { setMode(next); setMessage(''); };

  const send = async (url, body) => {
    setBusy(true);
    setMessage('');
    try {
      const data = await api(url, body);
      if (data.token) return login(data); // Trang tự chuyển sang phần tài khoản
      if (mode === 'register') setMode('login');
      setMessage(data.message);
    } catch (err) {
      setMessage(err.message);
    }
    setBusy(false);
  };

  return (
    <section className="card">
      <h1>{title}</h1>
      <form onSubmit={(e) => { e.preventDefault(); send(path, Object.fromEntries(new FormData(e.currentTarget))); }}>
        {fields.map((name) => {
          const { label, ...input } = FIELDS[name];
          if (name === 'password') {
            input.autoComplete = mode === 'login' ? 'current-password' : 'new-password';
            if (mode === 'register') input.minLength = 6;
          }
          return <label key={name}>{label}<input name={name} required {...input} /></label>;
        })}
        {message && <p role="status" className="message">{message}</p>}
        <button type="submit" className="primary" disabled={busy}>{submit}</button>
      </form>
      {mode !== 'forgot' && (
        <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
          <GoogleLogin onSuccess={({ credential }) => send('/auth/google-login', { credential })}
            onError={() => setMessage('Không đăng nhập được bằng Google.')} />
        </GoogleOAuthProvider>
      )}
      <div className="tabs">
        {mode !== 'login' && <button type="button" onClick={() => switchTo('login')}>Quay lại đăng nhập</button>}
        {mode === 'login' && <button type="button" onClick={() => switchTo('register')}>Chưa có tài khoản? Đăng ký</button>}
        {mode === 'login' && <button type="button" onClick={() => switchTo('forgot')}>Quên mật khẩu?</button>}
      </div>
    </section>
  );
}

export default function Account() {
  const { user, logout } = useUser();
  return (
    <div className="columns">
      {user ? (
        <section className="card">
          <h1>Tài khoản</h1>
          <p>Bạn đang đăng nhập với tên <b>{user.username}</b>.</p>
          <button type="button" onClick={logout}>Đăng xuất</button>
        </section>
      ) : <AuthForm />}
      <aside>
        <Card title="Đội của tôi">
          <Placeholder>Các đội bạn theo dõi. Trận của các đội này sẽ lên đầu trang chủ. Chờ phần server lưu đội theo dõi.</Placeholder>
        </Card>
      </aside>
    </div>
  );
}
