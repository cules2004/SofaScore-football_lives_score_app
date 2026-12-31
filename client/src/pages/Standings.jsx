import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card, Form, Logo, Notice, Placeholder, Tabs } from '../components.jsx';
import { useApi } from '../lib/api.js';
import { useMatches } from '../lib/context.js';
import { currentSeasonMatches, formOf, venueTable } from '../lib/football.js';

const VENUES = [{ value: 'all', label: 'Cả mùa' }, { value: 'home', label: 'Sân nhà' }, { value: 'away', label: 'Sân khách' }];

export default function Standings() {
  const [params, setParams] = useSearchParams();
  const [venue, setVenue] = useState('all');
  const { matches } = useMatches();
  const { data: tournaments, error: tournamentsError } = useApi('/tournaments');
  const league = params.get('giai') ?? (tournaments?.[0] ? String(tournaments[0].id) : null);
  const { data: standings, error: standingsError } = useApi(league && `/standings/${league}`);
  const error = tournamentsError ?? standingsError;

  const season = currentSeasonMatches(matches, Number(league));
  const rows = !standings || venue === 'all' ? standings : venueTable(standings, season, venue);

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
                  <th>5 trận gần nhất</th><th className="num">Vô địch</th><th className="num">Top 4</th><th className="num">Xuống hạng</th>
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
                    <td className="num">–</td><td className="num">–</td><td className="num">–</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted">Ba cột cuối chờ phần mô phỏng: chơi thử phần còn lại của mùa giải nhiều lần rồi đếm.</p>
      </section>

      <div className="halves">
        <Card title="Khả năng vô địch"><Placeholder>Phần trăm vô địch của từng đội. Chờ phần mô phỏng.</Placeholder></Card>
        <Card title="Khả năng này đổi thế nào qua các vòng?">
          <Placeholder>Biểu đồ đường: mỗi đội một đường, trục ngang là vòng đấu. Chờ phần mô phỏng.</Placeholder>
        </Card>
      </div>
    </>
  );
}
