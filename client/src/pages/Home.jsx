import { Link, useSearchParams } from 'react-router-dom';
import { Card, Logo, Notice, Placeholder, ProbBar, Tabs } from '../components.jsx';
import { useApi } from '../lib/api.js';
import { backtest } from '../lib/backtest.js';
import { useMatches, usePredictions } from '../lib/context.js';
import { addDays, isSameDay, matchesOnDay, nearestMatchDay, parseDayKey, toDayKey } from '../lib/football.js';
import { formatDay, formatPercent, statusLabel } from '../lib/format.js';
import { grade, GRADE_LABELS, isLocked, liveRows, summarise } from '../lib/predictions.js';

const note = (prediction, match) => {
  const verdict = grade(prediction, match);
  if (verdict !== 'waiting') return GRADE_LABELS[verdict];
  return `Thắng / hòa / thua · ${isLocked(match) ? 'đã khóa trước giờ đá' : 'sẽ khóa khi bóng lăn'}`;
};

function MatchRow({ match, prediction }) {
  const score = (n) => (match.status === 'PENDING' ? '–' : n);
  return (
    <Link to={`/tran/${match.id}`} className="match-row">
      <span className="muted">{statusLabel(match)}</span>
      <span className="teams">
        <span><Logo src={match.home_logo} /> {match.home_team_name} <b>{score(match.home_score)}</b></span>
        <span><Logo src={match.away_logo} /> {match.away_team_name} <b>{score(match.away_score)}</b></span>
      </span>
      {prediction ? (
        <span className="row-prediction">
          <ProbBar probs={prediction.probs} digits={0} />
          <span className="muted">{note(prediction, match)}</span>
        </span>
      ) : <span className="no-prediction">{isLocked(match) ? 'Không có dự đoán' : 'Chưa có dự đoán'}</span>}
    </Link>
  );
}

export default function Home() {
  const [params, setParams] = useSearchParams();
  const { matches, loading, error } = useMatches();
  const { data: tournaments = [] } = useApi('/tournaments');

  const { byMatch } = usePredictions();
  const graded = liveRows(matches, byMatch, tournaments).filter((r) => r.result !== null);
  const live = graded.length > 0 && summarise(graded);

  const today = new Date();
  const day = parseDayKey(params.get('ngay')) ?? addDays(today, 0);
  const league = params.get('giai') ?? '';
  const update = (key, value) => setParams((p) => {
    if (value) p.set(key, value); else p.delete(key);
    return p;
  });
  const goTo = (d) => update('ngay', isSameDay(d, today) ? '' : toDayKey(d));

  const inLeague = matches.filter((m) => !league || String(m.tournament_id) === league);
  const ofDay = matchesOnDay(inLeague, day);
  const groups = [
    ...tournaments.map((t) => ({ ...t, matches: ofDay.filter((m) => m.tournament_id === t.id) })),
    { id: null, name: 'Trận khác', matches: ofDay.filter((m) => !tournaments.some((t) => t.id === m.tournament_id)) },
    // Trận admin tự tạo chưa có ngày giờ, nếu không hiện ở đây thì không ai thấy
    { id: 'undated', name: 'Chưa có ngày giờ', matches: isSameDay(day, today) ? inLeague.filter((m) => !m.kickoff_at) : [] },
  ].filter((g) => g.matches.length > 0);
  const nearest = groups.length === 0 ? nearestMatchDay(inLeague, day) : null;

  return (
    <>
      <h1>{isSameDay(day, today) ? 'Trận đấu hôm nay' : `Trận đấu ${formatDay(day)}`}</h1>
      <div className="tabs">
        <button type="button" onClick={() => goTo(addDays(day, -1))}>‹ Hôm trước</button>
        <button type="button" aria-pressed={isSameDay(day, today)} onClick={() => goTo(today)}>Hôm nay</button>
        <button type="button" onClick={() => goTo(addDays(day, 1))}>Hôm sau ›</button>
        <input type="date" aria-label="Chọn ngày" value={toDayKey(day)}
          onChange={(e) => { const d = parseDayKey(e.target.value); if (d) goTo(d); }} />
      </div>
      <Tabs label="Giải đấu" value={league} onChange={(v) => update('giai', v)}
        options={[{ value: '', label: 'Tất cả' }, ...tournaments.map((t) => ({ value: String(t.id), label: t.name }))]} />

      <div className="columns">
        <div>
          {loading && <Notice>Đang tải trận đấu…</Notice>}
          {error && <Notice>{error.message}</Notice>}
          {!loading && !error && groups.length === 0 && (
            <Card>
              <p>Không có trận nào trong ngày này.</p>
              {nearest && <button type="button" onClick={() => goTo(nearest)}>Tới ngày có trận gần nhất: {formatDay(nearest)}</button>}
            </Card>
          )}
          {groups.map((g) => (
            <section className="card" key={g.id}>
              <div className="card-head">
                <h2>{g.name}</h2>
                {typeof g.id === 'number' && <Link to={`/bang-xep-hang?giai=${g.id}`}>Bảng xếp hạng</Link>}
              </div>
              {g.matches.map((m) => <MatchRow key={m.id} match={m} prediction={byMatch.get(m.id)} />)}
            </section>
          ))}
        </div>
        <aside>
          <Card title="Mô hình đang đúng bao nhiêu?">
            <div className="big">{backtest.model.toLocaleString('vi-VN', { minimumFractionDigits: 1 })}%</div>
            <p className="muted">Chạy thử lại trên {backtest.matches.toLocaleString('vi-VN')} trận mùa 2025/26</p>
            <p>{live
              ? `Dự đoán thật mùa này: đúng ${live.right}/${live.matches} trận (${formatPercent(live.accuracy)})`
              : 'Dự đoán thật mùa này: chưa có trận nào kết thúc.'}</p>
            <Link to="/cham-diem" className="button">Xem chấm điểm</Link>
          </Card>
          <Card title="Ai sẽ vô địch?">
            <Placeholder>Ba đội có khả năng vô địch cao nhất. Chờ phần mô phỏng mùa giải.</Placeholder>
            <Link to="/bang-xep-hang" className="button">Xem bảng xếp hạng</Link>
          </Card>
        </aside>
      </div>
    </>
  );
}
