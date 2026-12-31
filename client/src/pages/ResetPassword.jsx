import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';

export default function ResetPassword() {
  const { id, token } = useParams();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const newPassword = new FormData(e.currentTarget).get('newPassword');
    setBusy(true);
    try {
      setMessage((await api(`/auth/reset-password/${id}/${token}`, { newPassword })).message);
      setDone(true);
    } catch (err) {
      setMessage(err.message);
    }
    setBusy(false);
  };

  return (
    <section className="card">
      <h1>Đặt mật khẩu mới</h1>
      {!done && (
        <form onSubmit={submit}>
          <label>Mật khẩu mới (ít nhất 6 ký tự)
            <input name="newPassword" type="password" autoComplete="new-password" minLength={6} required />
          </label>
          <button type="submit" className="primary" disabled={busy}>Đổi mật khẩu</button>
        </form>
      )}
      {message && <p role="status" className="message">{message}</p>}
      {done && <Link to="/tai-khoan" className="button">Đăng nhập</Link>}
    </section>
  );
}
