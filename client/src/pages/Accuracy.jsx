import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, Card, Notice, ProbBar, Stat, Tabs } from '../components.jsx';
import { useApi } from '../lib/api.js';
import { backtest } from '../lib/backtest.js';
import { useMatches, usePredictions } from '../lib/context.js';
import { formatDate, formatNumber, formatPercent } from '../lib/format.js';
import { backtestRows, calibration, GRADE_LABELS, liveRows, outcomeOf, summarise, topPick, worstMisses } from '../lib/predictions.js';

const PAGE_SIZE = 20;
const FEW_MATCHES = 100; // Dưới mức này, tỉ lệ đúng còn dao động khoảng 10 điểm phần trăm hoặc hơn

const MatchName = ({ row }) => {
  const name = `${row.home} – ${row.away}`;
  return row.matchId ? <Link to={`/tran/${row.matchId}`}>{name}</Link> : name;
};
const score = (row) => (row.result === null ? '–' : `${row.home_score} - ${row.away_score}`);
const side = (row, outcome) => [row.home, 'Hòa', row.away][outcome];

function Scores({ rows, elo }) {
  const total = summarise(rows);
  const rounded = (p) => Math.round(p * 1000) / 10; // Trừ hai số đã làm tròn, để khớp với hai số đang hiện trên trang
  const gain = rounded(total.accuracy) - rounded(total.alwaysHome);
  const leagues = [...new Set(rows.map((r) => r.league))];
  return (
    <>
      <div className="thirds">
        <Stat label="Tỉ lệ đoán đúng" value={formatPercent(total.accuracy)}
          note={`Đúng ${total.right.toLocaleString('vi-VN')} trên ${total.matches.toLocaleString('vi-VN')} trận`} />
        <Stat label="Sai số RPS" value={formatNumber(total.rps, 4)} note="Càng thấp càng tốt" />
        <Stat label="So với cách đoán đơn giản" value={`${gain >= 0 ? '+' : '−'}${formatNumber(Math.abs(gain), 1)} điểm`} note="So với luôn đoán đội nhà thắng" />
      </div>
      <div className="columns">
        <div>
          <Card title={elo ? 'So với hai mốc đơn giản' : 'So với mốc đơn giản'}>
            <Bar label="Mô hình của đồ án" percent={total.accuracy * 100} />
            {elo && <Bar label="Chỉ dùng điểm Elo" percent={elo} />}
            <Bar label="Luôn đoán đội nhà" percent={total.alwaysHome * 100} />
          </Card>
          <Card title="Những trận đoán sai nhất">
            <div className="scroll">
              <table>
                <thead><tr><th>Trận</th><th className="num">Tỉ số</th><th>Mô hình nghiêng về</th><th className="num">Khả năng đã báo cho kết quả thật</th></tr></thead>
                <tbody>
                  {worstMisses(rows).map((r) => (
                    <tr key={r.id}>
                      <td><MatchName row={r} /></td>
                      <td className="num">{score(r)}</td>
                      <td>{side(r, topPick(r.probs))}, {formatPercent(Math.max(...r.probs))}</td>
                      <td className="num">{formatPercent(r.probs[outcomeOf(r.home_score, r.away_score)])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        <aside>
          <Card title="Khi báo 60% thì có đúng 60% không?">
            <table>
              <thead><tr><th>Mô hình báo</th><th className="num">Xảy ra thật</th><th className="num">Số lần</th></tr></thead>
              <tbody>
                {calibration(rows).map((g) => (
                  <tr key={g.from}>
                    <td>{formatPercent(g.predicted)}</td>
                    <td className="num">{formatPercent(g.happened)}</td>
                    <td className="num">{g.count.toLocaleString('vi-VN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted">Hai cột phần trăm càng gần nhau thì con số mô hình báo càng đáng tin. Mỗi trận góp ba lần: thắng, hòa, thua.</p>
          </Card>
          {leagues.length > 1 && (
            <Card title="Đúng theo từng giải">
              {leagues.map((name) => (
                <Bar key={name} label={name} percent={summarise(rows.filter((r) => r.league === name)).accuracy * 100} />
              ))}
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}

function PredictionTable({ rows }) {
  const [page, setPage] = useState(0);
  // Trận đã chấm lên trước, để không bị các trận sắp đá đẩy xuống trang sau
  const sorted = useMemo(() => [...rows].sort((a, b) =>
    (b.result !== null) - (a.result !== null) || new Date(b.date) - new Date(a.date)), [rows]);
  const last = Math.ceil(sorted.length / PAGE_SIZE) - 1;
  return (
    <Card title="Toàn bộ dự đoán">
      <div className="scroll">
        <table>
          <thead><tr><th>Ngày</th><th>Trận</th><th>Thắng / hòa / thua</th><th className="num">Tỉ số</th><th>Đánh giá</th></tr></thead>
          <tbody>
            {sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((r) => (
              <tr key={r.id}>
                <td>{formatDate(r.date)}</td>
                <td><MatchName row={r} /></td>
                <td><ProbBar probs={r.probs} digits={0} /></td>
                <td className="num">{score(r)}</td>
                <td>{GRADE_LABELS[r.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {last > 0 && (
        <div className="tabs">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Trước</button>
          <button type="button" disabled={page === last} onClick={() => setPage(page + 1)}>Sau ›</button>
          <span className="muted">Trang {page + 1} / {last + 1}</span>
        </div>
      )}
    </Card>
  );
}

function Report({ rows, live }) {
  const [league, setLeague] = useState('');
  const leagues = [...new Set(rows.map((r) => r.league))];
  const own = useMemo(() => rows.filter((r) => !league || r.league === league), [rows, league]);
  const graded = own.filter((r) => r.result !== null);
  const count = (status) => own.filter((r) => r.status === status).length;
  const skipped = count('late') + count('void');
  return (
    <>
      <Tabs label="Giải đấu" value={league} onChange={setLeague}
        options={[{ value: '', label: 'Tất cả' }, ...leagues.map((l) => ({ value: l, label: l }))]} />
      {live && (
        <Card>
          <p>Mỗi dự đoán được lưu trước giờ đá, khóa khi trận bắt đầu và tự chấm khi có tỉ số.
            Đã chấm {graded.length} trận, đang chờ kết quả {count('waiting')} trận{skipped > 0 && `, không tính ${skipped} trận`}.</p>
          {graded.length > 0 && graded.length < FEW_MATCHES && (
            <p className="muted">Mới có {graded.length} trận nên các con số dưới đây còn dao động mạnh, chưa đủ để kết luận.</p>
          )}
        </Card>
      )}
      {graded.length > 0 && <Scores rows={graded} elo={!live && !league && backtest.elo} />}
      <PredictionTable key={league} rows={own} />
    </>
  );
}

function Live() {
  const { matches, loading, error } = useMatches();
  const predictions = usePredictions();
  const { data: tournaments = [] } = useApi('/tournaments');
  const rows = useMemo(() => liveRows(matches, predictions.byMatch, tournaments), [matches, predictions.byMatch, tournaments]);
  if (rows.length > 0) return <Report rows={rows} live />;
  if (loading || predictions.loading) return <Notice>Đang tải dự đoán…</Notice>;
  return <Card><Notice>{(error ?? predictions.error)?.message ?? 'Chưa có dự đoán nào được lưu. Bật server để web tự dự đoán các trận trong 14 ngày tới.'}</Notice></Card>;
}

function Backtest() {
  const { data, error } = useApi('/backtest');
  const rows = useMemo(() => data && backtestRows(data), [data]);
  if (!rows) return <Notice>{error?.message ?? 'Đang tải kết quả chạy thử…'}</Notice>;
  return <Report rows={rows} />;
}

export default function Accuracy() {
  const [mode, setMode] = useState('backtest');
  return (
    <>
      <h1>Mô hình đoán đúng bao nhiêu?</h1>
      <Tabs label="Nguồn số liệu" value={mode} onChange={setMode}
        options={[{ value: 'live', label: 'Dự đoán thật mùa này' }, { value: 'backtest', label: 'Chạy thử lại mùa 2025/26' }]} />
      {mode === 'backtest' ? <Backtest /> : <Live />}
    </>
  );
}
