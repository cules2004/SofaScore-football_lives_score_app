import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApi } from './lib/api.js';
import { useUser } from './lib/context.js';

function TeamSearch() {
  const [text, setText] = useState('');
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const { data, error } = useApi(keyword ? `/teams/search?keyword=${encodeURIComponent(keyword)}` : null);
  const open = keyword !== '' && text.trim() !== '' && (data || error);

  return (
    <div className="search" onKeyDown={(e) => e.key === 'Escape' && setText('')}>
      <input type="search" aria-label="Tìm đội" placeholder="Tìm đội…" value={text} onChange={(e) => setText(e.target.value)} />
      {open && (
        <ul>
          {data?.map((t) => <li key={t.id}><Link to={`/doi/${t.id}`} onClick={() => setText('')}>{t.name}</Link></li>)}
          {data?.length === 0 && <li>Không có đội nào khớp.</li>}
          {error && <li>{error.message}</li>}
        </ul>
      )}
    </div>
  );
}

export default function Layout() {
  const { user } = useUser();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <>
      <header>
        <Link to="/" className="brand">LOGO</Link>
        <nav aria-label="Chính">
          <NavLink to="/" end>Trận đấu</NavLink>
          <NavLink to="/bang-xep-hang">Bảng xếp hạng</NavLink>
          <NavLink to="/cham-diem">Chấm điểm mô hình</NavLink>
          <NavLink to="/tran-mau">Trận mẫu</NavLink>
          {user?.role === 'admin' && <NavLink to="/quan-tri">Quản trị</NavLink>}
        </nav>
        <TeamSearch />
        <Link to="/tai-khoan" className="button">{user ? user.username : 'Đăng nhập'}</Link>
      </header>
      <main><Outlet /></main>
      <footer>Nguồn dữ liệu: football-data.org · Đồ án tốt nghiệp</footer>
    </>
  );
}
