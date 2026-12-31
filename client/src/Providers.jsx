import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { api, API_URL } from './lib/api.js';
import { MatchesContext, UserContext } from './lib/context.js';
import { mergeMatches } from './lib/football.js';

const USER_KEY = 'user';

const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
};

// Danh sách trận dùng chung cho mọi trang, tự cập nhật khi server báo có thay đổi
function MatchesProvider({ children }) {
  const [state, setState] = useState({ matches: [], loading: true, error: null });

  useEffect(() => {
    let active = true;
    const load = () => api('/matches').then(
      (matches) => active && setState({ matches, loading: false, error: null }),
      (error) => active && setState((s) => ({ ...s, loading: false, error })),
    );
    load();

    const socket = io(API_URL);
    socket.on('update_matches', (updates) =>
      setState((s) => ({ ...s, matches: mergeMatches(s.matches, updates) })));
    socket.io.on('reconnect', load); // Mất mạng thì có thể đã lỡ vài cập nhật
    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);

  return <MatchesContext value={state}>{children}</MatchesContext>;
}

function UserProvider({ children }) {
  const [user, setUser] = useState(readUser);

  const login = useCallback(({ username, token, role }) => {
    const next = { username, token, role };
    localStorage.setItem(USER_KEY, JSON.stringify(next));
    setUser(next);
  }, []);
  const logout = useCallback(() => {
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout]);
  return <UserContext value={value}>{children}</UserContext>;
}

export default function Providers({ children }) {
  return <UserProvider><MatchesProvider>{children}</MatchesProvider></UserProvider>;
}
