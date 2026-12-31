import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { api, API_URL } from './lib/api.js';
import { MatchesContext, PredictionsContext, UserContext } from './lib/context.js';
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
  const [state, setState] = useState({ matches: [], loading: true, error: null, simulationVersion: 0 });
  const [predictions, setPredictions] = useState({ byMatch: new Map(), loading: true, error: null });

  useEffect(() => {
    let active = true;
    const load = () => api('/matches').then(
      (matches) => active && setState((s) => ({ ...s, matches, loading: false, error: null })),
      (error) => active && setState((s) => ({ ...s, loading: false, error })),
    );
    const loadPredictions = () => api('/predictions').then(
      (rows) => active && setPredictions({ byMatch: new Map(rows.map((p) => [p.match_id, p])), loading: false, error: null }),
      (error) => active && setPredictions((s) => ({ ...s, loading: false, error })),
    );
    load();
    loadPredictions();

    const socket = io(API_URL);
    socket.on('update_matches', (updates) =>
      setState((s) => ({ ...s, matches: mergeMatches(s.matches, updates) })));
    socket.on('update_predictions', loadPredictions);
    const reloadSimulations = () => setState((s) => ({ ...s, simulationVersion: s.simulationVersion + 1 }));
    socket.on('update_simulations', reloadSimulations);
    socket.io.on('reconnect', () => { load(); loadPredictions(); reloadSimulations(); }); // Mất mạng thì có thể đã lỡ vài cập nhật
    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);

  return <MatchesContext value={state}><PredictionsContext value={predictions}>{children}</PredictionsContext></MatchesContext>;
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
