import { Link } from 'react-router-dom';
import { Card, Notice, Placeholder, Stat } from '../components.jsx';
import { useApi } from '../lib/api.js';
import { useMatches, useUser } from '../lib/context.js';

export default function Admin() {
  const { user } = useUser();
  const { matches } = useMatches();
  const { data: tournaments = [], error } = useApi('/tournaments');

  // Chỉ để ẩn giao diện. Quyền thật do server kiểm tra ở từng API.
  if (user?.role !== 'admin') {
    return <><h1>Quản trị</h1><p>Trang này chỉ dành cho tài khoản quản trị. <Link to="/tai-khoan">Đăng nhập</Link></p></>;
  }

  const count = (list, status) => list.filter((m) => m.status === status).length;
  return (
    <>
      <h1>Quản trị: đồng bộ dữ liệu</h1>
      <div className="thirds">
        <Stat label="Giải trong database" value={tournaments.length} note="Mục tiêu: 5 giải" />
        <Stat label="Trận trong database" value={matches.length.toLocaleString('vi-VN')} note={`${count(matches, 'LIVE')} trận đang đá`} />
        <Stat label="Lỗi chưa xử lý" value="–" note="Chờ phần server ghi nhật ký" />
      </div>
      <Card title="Trạng thái từng giải">
        {error && <Notice>{error.message}</Notice>}
        <table>
          <thead><tr><th>Giải đấu</th><th className="num">Số trận</th><th className="num">Đã xong</th><th className="num">Chưa đá</th></tr></thead>
          <tbody>
            {tournaments.map((t) => {
              const own = matches.filter((m) => m.tournament_id === t.id);
              return (
                <tr key={t.id}>
                  <td>{t.name}</td><td className="num">{own.length}</td>
                  <td className="num">{count(own, 'FINISHED')}</td><td className="num">{count(own, 'PENDING')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Placeholder>Giờ đồng bộ lần cuối, lỗi và nút Chạy lại. Chờ phần server.</Placeholder>
      </Card>
      <Card title="Nhật ký"><Placeholder>Giờ, việc đã chạy, kết quả. Chờ phần server ghi nhật ký.</Placeholder></Card>
    </>
  );
}
