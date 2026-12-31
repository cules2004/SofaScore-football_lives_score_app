import { Link, useParams } from 'react-router-dom';
import { Card, Logo, Notice, Placeholder } from '../components.jsx';
import { useApi } from '../lib/api.js';
import { useMatches } from '../lib/context.js';
import { finishedOf, upcomingOf } from '../lib/football.js';
import { formatDayMonth } from '../lib/format.js';

const POSITIONS = { G: 'Thủ môn', D: 'Hậu vệ', M: 'Tiền vệ', F: 'Tiền đạo' };

export default function Team() {
  const { id } = useParams();
  const teamId = Number(id);
  const { matches } = useMatches();
  const { data: team, error } = useApi(`/teams/${id}`);
  const { data: players = [] } = useApi(`/teams/${id}/players`);
  const { data: tournaments = [] } = useApi('/tournaments');
  const { data: standings = [] } = useApi(team?.tournament_id ? `/standings/${team.tournament_id}` : null);

  if (!team) return <Notice>{error?.message ?? 'Đang tải đội bóng…'}</Notice>;

  const rank = standings.find((t) => t.id === teamId);
  const info = [
    tournaments.find((t) => t.id === team.tournament_id)?.name,
    rank && `Hạng ${rank.position}`,
    rank && `${rank.points} điểm`,
    team.stadium && `Sân ${team.stadium}`,
  ].filter(Boolean).join(' · ');
  const recent = finishedOf(matches, teamId).slice(0, 5);
  const upcoming = upcomingOf(matches, teamId).slice(0, 5);

  return (
    <>
      <section className="card team-title">
        <Logo src={team.logo_url} large />
        <div><h1>{team.name}</h1><p className="muted">{info}</p></div>
      </section>
      <div className="columns">
        <div>
          <Card title="Điểm tích lũy qua từng vòng">
            <Placeholder>Biểu đồ đường: điểm của đội so với đội đứng thứ 4. Vẽ ở bước sau.</Placeholder>
          </Card>
          <Card title="Kết quả gần đây">
            {recent.length === 0 ? <Notice>Chưa có trận nào đã xong.</Notice> : (
              <table>
                <thead><tr><th>Vòng</th><th>Trận</th><th className="num">Tỉ số</th><th>Mô hình</th></tr></thead>
                <tbody>
                  {recent.map((m) => (
                    <tr key={m.id}>
                      <td>{m.matchday ? `Vòng ${m.matchday}` : formatDayMonth(m.kickoff_at)}</td>
                      <td><Link to={`/tran/${m.id}`}>{m.home_team_name} – {m.away_team_name}</Link></td>
                      <td className="num">{m.home_score} - {m.away_score}</td>
                      <td className="muted">Chưa có</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <aside>
          <Card title="Mô hình đánh giá đội này"><Placeholder>Chỉ số tấn công và phòng ngự. Chờ phần dự đoán.</Placeholder></Card>
          <Card title="Dự kiến cuối mùa"><Placeholder>Khả năng vô địch và vào top 4. Chờ phần mô phỏng.</Placeholder></Card>
          <Card title="Trận sắp tới">
            {upcoming.length === 0 && <Notice>Chưa có lịch.</Notice>}
            {upcoming.map((m) => {
              const home = m.home_team_id === teamId;
              return (
                <div className="line" key={m.id}>
                  <Link to={`/tran/${m.id}`}>{home ? m.away_team_name : m.home_team_name} ({home ? 'sân nhà' : 'sân khách'})</Link>
                  <span>{formatDayMonth(m.kickoff_at)}</span>
                </div>
              );
            })}
          </Card>
        </aside>
      </div>
      {players.length > 0 && (
        <details className="card">
          <summary>Danh sách cầu thủ ({players.length})</summary>
          <table>
            <thead><tr><th>Tên</th><th>Vị trí</th><th className="num">Số áo</th></tr></thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.id}><td>{p.name}</td><td>{POSITIONS[p.position] ?? '–'}</td><td className="num">{p.jersey_number ?? '–'}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </>
  );
}
