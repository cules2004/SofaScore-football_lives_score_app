import { useEffect, useState } from 'react';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export const api = async (path, body) => {
  let res;
  try {
    res = await fetch(`${API_URL}/api${path}`, body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Không kết nối được với server.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Server báo lỗi, vui lòng thử lại.');
  return data;
};

// Lấy dữ liệu theo đường dẫn. path = null nghĩa là chưa cần gọi. version đổi thì gọi lại, trong lúc chờ vẫn giữ dữ liệu cũ.
export const useApi = (path, version = 0) => {
  const [state, setState] = useState({ path: null });

  useEffect(() => {
    if (!path) return;
    let active = true;
    api(path).then(
      (data) => active && setState({ path, data }),
      (error) => active && setState({ path, error }),
    );
    return () => { active = false; };
  }, [path, version]);

  return state.path === path ? state : { path };
};
