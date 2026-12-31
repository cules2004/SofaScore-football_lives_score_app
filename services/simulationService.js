// Mô phỏng phần còn lại của mùa giải bằng model/simulate.py, và lưu kết quả cho trang bảng xếp hạng.
import { loadMatches, toModelMatch } from './predictionService.js';
import { runPython } from './runPython.js';

const RUNS = 10_000;
const NOW = 0;                      // Giá trị cột round của mô phỏng từ bây giờ
const RETRY_INTERVAL = 10 * 60_000;
const TIMEOUT = 15 * 60_000;        // Lần đầu phải tính lại mọi vòng đã đá, máy chậm có thể mất vài phút

const runSimulation = (request) => runPython('model.simulate', request, TIMEOUT);

const isDecided = (row) => ['FINISHED', 'AWARDED'].includes(row.source_status);

// Trận bị xử thắng thua vẫn tính vào bảng điểm, dù không nói lên sức mạnh hai đội
export const toSimulationMatch = (row) => ({
  ...toModelMatch(row),
  awarded: row.source_status === 'AWARDED' ? [row.home_score, row.away_score] : null,
});

// Gom các trận theo giải, chỉ lấy mùa mới nhất và bỏ trận đã hủy.
// rounds: số vòng đã đá xong, tính theo số trận trung bình mỗi đội.
export const currentSeasons = (rows) => {
  const seasons = new Map();
  for (const row of rows) {
    const known = seasons.get(row.tournament_id);
    if (!known || row.season > known.season) seasons.set(row.tournament_id, { season: row.season, tournamentId: row.tournament_id, matches: [] });
    if (row.season === seasons.get(row.tournament_id).season && row.source_status !== 'CANCELLED') {
      seasons.get(row.tournament_id).matches.push(row);
    }
  }
  return [...seasons.values()].filter((s) => s.matches.length > 0).map((s) => {
    const teams = new Map(s.matches.flatMap((m) => [[m.home, m.home_team_id], [m.away, m.away_team_id]]));
    return {
      ...s, teams,
      league: toModelMatch(s.matches[0]).league,
      rounds: Math.floor((2 * s.matches.filter(isDecided).length) / teams.size),
    };
  });
};

// Điểm bị trừ hoặc cộng do kỷ luật = điểm trên bảng chính thức − điểm tính từ số trận thắng, hòa
const loadAdjustments = async (db, seasons) => {
  const [rows] = await db.query(`
    SELECT s.tournament_id, t.name, CAST(s.points AS SIGNED) - 3 * s.wins - s.draws AS points
    FROM standings s JOIN teams t ON t.id = s.team_id`);
  return Object.fromEntries(seasons.map((season) => [season.league, Object.fromEntries(
    rows.filter((r) => r.tournament_id === season.tournamentId && r.points !== 0 && season.teams.has(r.name))
      .map((r) => [r.name, r.points]))]));
};

const save = async (db, seasons, reports, simulatedAt) => {
  const rows = reports.flatMap(({ league, round, teams }) => {
    const season = seasons.find((s) => s.league === league);
    return Object.entries(teams).map(([name, p]) =>
      [season.tournamentId, season.season, round ?? NOW, season.teams.get(name.normalize('NFC')), p.title, p.top4, p.playoff, p.relegation, simulatedAt]);
  });
  if (rows.length === 0) return;
  const columns = ['p_title', 'p_top4', 'p_playoff', 'p_relegation', 'simulated_at'];
  await db.query(`INSERT INTO season_simulations (tournament_id, season, round, team_id, ${columns.join(', ')}) VALUES ?
    ON DUPLICATE KEY UPDATE ${columns.map((c) => `${c} = VALUES(${c})`).join(', ')}`, [rows]);
};

// Mô phỏng từ bây giờ cho mọi giải, rồi tính các vòng đã đá mà database chưa có (để vẽ biểu đồ theo vòng).
export const simulateSeasons = async (db, { simulate = runSimulation, now = () => Date.now(), onSaved = () => {} } = {}) => {
  const seasons = currentSeasons((await loadMatches(db)).map((r) => ({ ...r, home: r.home.normalize('NFC'), away: r.away.normalize('NFC') })));
  const [saved] = await db.query('SELECT DISTINCT tournament_id, season, round FROM season_simulations');
  const has = new Set(saved.map((r) => `${r.tournament_id} ${r.season} ${r.round}`));
  const missing = seasons.flatMap((s) => Array.from({ length: s.rounds }, (_, i) => i + 1)
    .filter((round) => !has.has(`${s.tournamentId} ${s.season} ${round}`))
    .map((round) => ({ league: s.league, round })));

  const base = {
    matches: seasons.flatMap((s) => s.matches).map(toSimulationMatch),
    adjustments: await loadAdjustments(db, seasons),
    runs: RUNS,
  };
  for (const jobs of [seasons.map((s) => ({ league: s.league, round: null })), missing]) {
    if (jobs.length === 0) continue;
    await save(db, seasons, await simulate({ ...base, jobs }), new Date(now()));
    onSaved();
  }
  return seasons.length;
};

// Chạy sau mỗi lượt đồng bộ có tỉ số hoặc lịch mới. Không bao giờ có hai lần mô phỏng chạy cùng lúc.
export const createSimulationJob = ({ db, io, simulate, now = () => Date.now() }) => {
  let pending = true;
  let running = false;
  let retryAt = -Infinity;
  return async ({ stale }) => {
    if (stale) pending = true;
    if (!pending || running || now() < retryAt) return;
    running = true;
    pending = false;
    try {
      const count = await simulateSeasons(db, { simulate, now, onSaved: () => io.emit('update_simulations') });
      if (count > 0) console.log(`🎲 Đã mô phỏng phần còn lại của ${count} giải.`);
    } catch (err) {
      pending = true;
      retryAt = now() + RETRY_INTERVAL;
      const hint = err.code === 'ER_NO_SUCH_TABLE' ? 'Chưa có bảng season_simulations. Chạy npm run db:setup.' : err.message;
      console.error('❌ Không mô phỏng được mùa giải:', hint);
    } finally {
      running = false;
    }
  };
};

// Kết quả của mùa mới nhất: [{ round, simulated_at, teams: { id đội: { title, top4, playoff, relegation } } }].
// round là null: từ bây giờ, nằm cuối danh sách.
export const readSimulations = async (db, tournamentId) => {
  const [rows] = await db.query(`
    SELECT * FROM season_simulations
    WHERE tournament_id = ? AND season = (SELECT MAX(season) FROM matches WHERE tournament_id = ?)
    ORDER BY round = ${NOW}, round`, [tournamentId, tournamentId]);
  const reports = new Map();
  for (const r of rows) {
    if (!reports.has(r.round)) reports.set(r.round, { round: r.round === NOW ? null : r.round, simulated_at: r.simulated_at, teams: {} });
    reports.get(r.round).teams[r.team_id] = { title: r.p_title, top4: r.p_top4, playoff: r.p_playoff, relegation: r.p_relegation };
  }
  return [...reports.values()];
};
