import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, Form, Logo, Notice, ProbBar } from '../components.jsx';
import { useApi } from '../lib/api.js';
import { useMatches, usePredictions } from '../lib/context.js';
import { formOf, headToHead } from '../lib/football.js';
import { countdown, formatDate, formatDay, formatNumber, formatPercent, formatTime, statusLabel } from '../lib/format.js';
import { explain, grade, GRADE_LABELS, isLocked, outcomeOf, topPick } from '../lib/predictions.js';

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

const noPrediction = (match, locked) => {
  if (!match.external_id) return 'Trận tự tạo không có dự đoán. Mô hình chỉ dự đoán các trận của 5 giải.';
  if (locked) return 'Không có dự đoán nào được lưu trước giờ đá. Web không tạo bù dự đoán sau khi trận đã bắt đầu.';
  return 'Chưa có dự đoán. Web dự đoán các trận trong 14 ngày tới.';
};

const timing = (prediction, match, verdict, locked) => {
  const madeAt = `Dự đoán lúc ${formatTime(prediction.predicted_at)} ngày ${formatDate(prediction.predicted_at)}`;
  if (verdict === 'late') return `${madeAt}, sau giờ đá thật của trận, nên không được tính vào trang chấm điểm.`;
  if (verdict === 'void') return `${madeAt}. Trận không có kết quả trên sân nên không được chấm.`;
  if (match.status === 'FINISHED') return `${madeAt}, trước giờ đá. Trận này đã được tính vào trang chấm điểm.`;
  if (locked) return `${madeAt}, đã khóa, không sửa được nữa.`;
  if (match.source_status === 'POSTPONED') return `${madeAt}. Trận đang hoãn, dự đoán sẽ được tính lại khi có lịch mới.`;
  return `${madeAt}. Còn được tính lại khi có kết quả mới, và khóa lúc ${formatTime(match.kickoff_at)} khi trận bắt đầu.`;
};

const describe = ({ probs }, match) => {
  const teams = [match.home_team_name, null, match.away_team_name];
  const pick = topPick(probs);
  const result = outcomeOf(match.home_score, match.away_score);
  const leaned = `Mô hình nghiêng về ${teams[pick] ?? 'kết quả hòa'} (${formatPercent(probs[pick])})`;
  const happened = teams[result] ? `${teams[result]} thắng` : 'hai đội hòa';
  return `${leaned}, ${pick === result ? 'và' : 'nhưng'} ${happened}.`;
};

function Why({ prediction, home, away }) {
  const { why, expectedGoals } = prediction;
  const formula = (factors, goals) => `${factors.map((f) => formatNumber(f)).join(' × ')} ≈ ${formatNumber(goals)}`;
  const rows = [
    ['Bàn trung bình của giải, sân nhà và sân khách', why.home[0], why.away[0]],
    ['Sức tấn công (trung bình = 1, cao là tốt)', why.home[1], why.away[1]],
    ['Phòng ngự (trung bình = 1, thấp là tốt)', why.away[2], why.home[2]],
    ['Số bàn dự kiến', ...expectedGoals],
  ];
  return (
    <Card title="Vì sao đoán như vậy?">
      <p>{explain(prediction, home, away)}</p>
      <table>
        <thead><tr><th>Yếu tố</th><th className="num">Đội nhà</th><th className="num">Đội khách</th></tr></thead>
        <tbody>
          {rows.map(([label, ...values]) => (
            <tr key={label}><td>{label}</td>{values.map((v, i) => <td key={i} className="num">{formatNumber(v)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <div className="muted">
        <p>Bàn dự kiến = bàn trung bình × sức tấn công × phòng ngự của đối thủ</p>
        <p>{home}: {formula(why.home, expectedGoals[0])}</p>
        <p>{away}: {formula(why.away, expectedGoals[1])}</p>
      </div>
    </Card>
  );
}

export default function Match() {
  const { id } = useParams();
  const { matches, loading, error } = useMatches();
  const predictions = usePredictions();
  const { data: tournaments = [] } = useApi('/tournaments');
  const now = useNow();

  const match = matches.find((m) => String(m.id) === id);
  if (!match) return <Notice>{loading ? 'Đang tải trận đấu…' : error?.message ?? 'Không tìm thấy trận này.'}</Notice>;

  const pending = match.status === 'PENDING';
  const finished = match.status === 'FINISHED';
  const { home_team_name: home, away_team_name: away } = match;
  const locked = isLocked(match, now);
  const prediction = predictions.byMatch.get(match.id);
  const verdict = prediction && grade(prediction, match);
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
          <Card title={locked && prediction ? 'Dự đoán đã khóa trước trận' : 'Dự đoán của mô hình'}>
            {!prediction ? <Notice>{predictions.loading ? 'Đang tải dự đoán…' : predictions.error?.message ?? noPrediction(match, locked)}</Notice> : (
              <>
                <div>
                  <ProbBar probs={prediction.probs} large />
                  <div className="line muted legend"><span>{home} thắng</span><span>Hòa</span><span>{away} thắng</span></div>
                </div>
                {(verdict === 'right' || verdict === 'wrong') && <p className="message"><b>{GRADE_LABELS[verdict]}.</b> {describe(prediction, match)}</p>}
                <p className="muted">{timing(prediction, match, verdict, locked)}</p>
                {finished && <Link to="/cham-diem" className="button">Xem trang chấm điểm</Link>}
              </>
            )}
          </Card>
          {prediction && <Why prediction={prediction} home={home} away={away} />}
          {prediction && !finished && (
            <Card title="Tỉ số dễ xảy ra nhất">
              <div className="scores">
                {prediction.scores.map((s) => (
                  <div key={`${s.home}-${s.away}`}><b>{s.home} - {s.away}</b><div className="muted">{formatPercent(s.p)}</div></div>
                ))}
              </div>
            </Card>
          )}
        </div>
        <aside>
          {prediction && (verdict === 'right' || verdict === 'wrong') && (
            <Card title="Bàn dự kiến và bàn thật">
              <table>
                <thead><tr><th>Đội</th><th className="num">Dự kiến</th><th className="num">Thật</th></tr></thead>
                <tbody>
                  <tr><td>{home}</td><td className="num">{formatNumber(prediction.expectedGoals[0])}</td><td className="num">{match.home_score}</td></tr>
                  <tr><td>{away}</td><td className="num">{formatNumber(prediction.expectedGoals[1])}</td><td className="num">{match.away_score}</td></tr>
                </tbody>
              </table>
              <p className="muted">Đội ghi nhiều hơn dự kiến thì sức tấn công được chỉnh tăng, và phòng ngự của đối thủ bị chỉnh xấu đi.</p>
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
