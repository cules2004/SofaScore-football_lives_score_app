import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, Form, Logo, Notice, Placeholder } from '../components.jsx';
import { useApi } from '../lib/api.js';
import { useMatches } from '../lib/context.js';
import { formOf, headToHead } from '../lib/football.js';
import { countdown, formatDate, formatDay, statusLabel } from '../lib/format.js';

const useNow = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
};

const TeamHead = ({ id, name, logo }) => (
  <Link to={`/doi/${id}`} className="team-head"><Logo src={logo} large />{name}</Link>
);

export default function Match() {
  const { id } = useParams();
  const { matches, loading, error } = useMatches();
  const { data: tournaments = [] } = useApi('/tournaments');
  const now = useNow();

  const match = matches.find((m) => String(m.id) === id);
  if (!match) return <Notice>{loading ? 'Đang tải trận đấu…' : error?.message ?? 'Không tìm thấy trận này.'}</Notice>;

  const pending = match.status === 'PENDING';
  const finished = match.status === 'FINISHED';
  const label = statusLabel(match);
  const timed = pending && match.kickoff_at && !['POSTPONED', 'CANCELLED', 'SUSPENDED'].includes(match.source_status);
  const info = [
    tournaments.find((t) => t.id === match.tournament_id)?.name,
    match.matchday && `Vòng ${match.matchday}`,
    match.kickoff_at && formatDay(match.kickoff_at),
  ].filter(Boolean).join(' · ');
  const meetings = headToHead(matches, match.home_team_id, match.away_team_id, match.kickoff_at).slice(0, 5);

  return (
    <>
      <Link to="/">‹ Về danh sách trận</Link>
      <section className="card">
        <h1 className="sr-only">{match.home_team_name} – {match.away_team_name}</h1>
        <p className="muted center">{info}</p>
        <div className="scoreboard">
          <TeamHead id={match.home_team_id} name={match.home_team_name} logo={match.home_logo} />
          <div className="center">
            <div className="big">{pending ? label : `${match.home_score} - ${match.away_score}`}</div>
            <div className="muted">{timed ? countdown(match.kickoff_at, now) : !pending && label}</div>
          </div>
          <TeamHead id={match.away_team_id} name={match.away_team_name} logo={match.away_logo} />
        </div>
      </section>
      <div className="columns">
        <div>
          <Card title={pending ? 'Dự đoán của mô hình' : 'Dự đoán đã khóa trước trận'}>
            <Placeholder>Phần trăm đội nhà thắng, hòa, đội khách thắng{finished && ', và mô hình đoán đúng hay sai'}. Chờ phần dự đoán.</Placeholder>
          </Card>
          <Card title="Vì sao đoán như vậy?">
            <Placeholder>Bảng sức tấn công, phòng ngự, lợi thế sân nhà và số bàn dự kiến của hai đội. Chờ phần dự đoán.</Placeholder>
          </Card>
          {pending && (
            <Card title="Tỉ số dễ xảy ra nhất">
              <Placeholder>Bốn tỉ số có khả năng cao nhất. Chờ phần dự đoán.</Placeholder>
            </Card>
          )}
        </div>
        <aside>
          {finished && (
            <Card title="Điểm mô hình sau trận">
              <Placeholder>Chỉ số tấn công, phòng ngự trước và sau trận. Chờ phần dự đoán.</Placeholder>
            </Card>
          )}
          <Card title={pending ? 'Phong độ 5 trận gần nhất' : 'Phong độ 5 trận trước đó'}>
            <div className="line"><span>{match.home_team_name}</span><Form items={formOf(matches, match.home_team_id, match.kickoff_at)} /></div>
            <div className="line"><span>{match.away_team_name}</span><Form items={formOf(matches, match.away_team_id, match.kickoff_at)} /></div>
            <p className="muted">T: thắng, H: hòa, B: thua</p>
          </Card>
          <Card title="Đối đầu gần đây">
            {meetings.length === 0 ? <Notice>Chưa có trận đối đầu nào trong dữ liệu.</Notice> : (
              <table>
                <thead><tr><th>Ngày</th><th>Trận</th><th>Tỉ số</th></tr></thead>
                <tbody>
                  {meetings.map((m) => (
                    <tr key={m.id}>
                      <td>{formatDate(m.kickoff_at)}</td>
                      <td><Link to={`/tran/${m.id}`}>{m.home_team_name} – {m.away_team_name}</Link></td>
                      <td className="num">{m.home_score} - {m.away_score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}
