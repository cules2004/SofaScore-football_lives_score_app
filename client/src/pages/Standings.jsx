import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import TitleChart from '../TitleChart.jsx';
import { Bar, Card, Form, Logo, Notice, Tabs } from '../components.jsx';
import { useApi } from '../lib/api.js';
import { useMatches } from '../lib/context.js';
import { currentSeasonMatches, formOf, venueTable } from '../lib/football.js';
import { formatDayMonth, formatTime } from '../lib/format.js';
import { formatChance, latestOf, titleHistory, titleRace } from '../lib/simulation.js';

const VENUES = [{ value: 'all', label: 'Cả mùa' }, { value: 'home', label: 'Sân nhà' }, { value: 'away', label: 'Sân khách' }];

export default function Standings() {
  const [params, setParams] = useSearchParams();
  const [venue, setVenue] = useState('all');
  const { matches, simulationVersion } = useMatches();
  const { data: tournaments, error: tournamentsError } = useApi('/tournaments');
  const league = params.get('giai') ?? (tournaments?.[0] ? String(tournaments[0].id) : null);
  const { data: standings, error: standingsError } = useApi(league && `/standings/${league}`);
  const { data: reports, error: simulationError } = useApi(league && `/simulations/${league}`, simulationVersion);
  const error = tournamentsError ?? standingsError;

  const season = currentSeasonMatches(matches, Number(league));
  const rows = !standings || venue === 'all' ? standings : venueTable(standings, season, venue);

  const now = latestOf(reports);
  const race = titleRace(reports, standings ?? [], 4);
  const history = now && race.length > 0 ? titleHistory(reports, race) : null;
  const hasPlayoff = standings?.length === 18; // Bundesliga và Ligue 1
  const waiting = simulationError?.message
    ?? (reports ? 'Chưa có mô phỏng cho giải này. Server tự chạy sau khi lấy xong lịch và tỉ số.' : 'Đang tải mô phỏng…');
  const chance = (team, event) => (now?.teams[team.id] ? formatChance(now.teams[team.id][event]) : '–');

  return (
    <>
      <h1>Bảng xếp hạng và mô phỏng</h1>
      <Tabs label="Giải đấu" value={league} onChange={(v) => setParams({ giai: v })}
        options={(tournaments ?? []).map((t) => ({ value: String(t.id), label: t.name }))} />
      <Tabs label="Sân" value={venue} onChange={setVenue} options={VENUES} />

      <section className="card">
        {error && <Notice>{error.message}</Notice>}
        {!error && !rows && <Notice>{tournaments?.length === 0 ? 'Chưa có giải đấu nào.' : 'Đang tải bảng xếp hạng…'}</Notice>}
        {rows?.length === 0 && <Notice>Giải này chưa có bảng xếp hạng.</Notice>}
        {rows?.length > 0 && (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th className="num">#</th><th>Đội</th><th className="num">Trận</th><th className="num">Thắng</th>
                  <th className="num">Hòa</th><th className="num">Thua</th><th className="num">Hiệu số</th><th className="num">Điểm</th>
                  <th>5 trận gần nhất</th><th className="num">Vô địch</th><th className="num">Top 4</th>
                  {hasPlayoff && <th className="num">Play-off trụ hạng</th>}<th className="num">Xuống hạng</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td className="num">{t.position}</td>
                    <td><Link to={`/doi/${t.id}`}><Logo src={t.logo_url} /> {t.name}</Link></td>
                    <td className="num">{t.played}</td><td className="num">{t.wins}</td>
                    <td className="num">{t.draws}</td><td className="num">{t.losses}</td>
                    <td className="num">{t.goal_difference}</td><td className="num"><b>{t.points}</b></td>
                    <td><Form items={formOf(venue === 'all' ? season : season.filter((m) => m[`${venue}_team_id`] === t.id), t.id)} /></td>
                    <td className="num">{chance(t, 'title')}</td><td className="num">{chance(t, 'top4')}</td>
                    {hasPlayoff && <td className="num">{chance(t, 'playoff')}</td>}<td className="num">{chance(t, 'relegation')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {now ? (
          <>
            <p className="muted">
              Các cột phần trăm là kết quả mô phỏng: chơi thử phần còn lại của mùa giải 10.000 lần rồi đếm.
              Tính lúc {formatTime(now.simulated_at)} ngày {formatDayMonth(now.simulated_at)}, tự tính lại khi có tỉ số mới.
            </p>
            <details>
              <summary>Mô phỏng thế nào?</summary>
              <ol className="steps">
                <li>Bắt đầu từ bảng điểm hiện tại.</li>
                <li>Với mỗi trận còn lại, quay số ra một tỉ số. Tỉ số nào mô hình cho là dễ xảy ra hơn thì dễ quay trúng hơn.</li>
                <li>Cộng điểm rồi xếp hạng, đội bằng điểm thì xét theo luật của giải.</li>
                <li>Làm lại 10.000 lần. Đội vô địch 3.000 lần thì khả năng vô địch là 30%.</li>
              </ol>
              <p className="muted">
                Mô hình không biết chấn thương, chuyển nhượng hay lịch cúp châu Âu.
                {hasPlayoff && ' Đội phải đá play-off trụ hạng chưa tính là xuống hạng, vì mô hình không có dữ liệu giải hạng hai.'}
              </p>
            </details>
          </>
        ) : <Notice>{waiting}</Notice>}
      </section>

      <div className="halves">
        <Card title="Khả năng vô địch">
          {race.map((t) => <Bar key={t.id} label={t.name} percent={t.p * 100} digits={0} />)}
          {race.length === 0 && <Notice>{waiting}</Notice>}
        </Card>
        <Card title="Khả năng này đổi thế nào qua các vòng?">
          {history?.labels.length > 1 ? (
            <>
              <TitleChart {...history} />
              <p className="muted">Các vòng cũ được tính lại bằng mô hình hiện tại, và chỉ dùng tỉ số có đến lúc đó.</p>
            </>
          ) : <Notice>{now ? 'Chưa có số liệu theo vòng. Có sau khi đá xong vòng 1, và lần đầu server cần một hai phút để tính lại các vòng cũ.' : waiting}</Notice>}
        </Card>
      </div>
    </>
  );
}
