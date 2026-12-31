// Gọi mô hình Python (thư mục model) để dự đoán các trận của mùa đang đá, và lưu dự đoán trước giờ đá.
import { execFile } from 'child_process';
import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PYTHON = process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python'];

// Mã giải của football-data.org, và tên giải trong model/data/matches.csv
const LEAGUES = { 'fd:2021': 'en', 'fd:2014': 'es', 'fd:2002': 'de', 'fd:2019': 'it', 'fd:2015': 'fr' };

// Chỉ trận đá xong mới có tỉ số. Trận bị xử thắng thua (AWARDED) không nói lên sức mạnh hai đội nên coi như chưa đá.
export const toModelMatch = (row) => {
  const played = row.source_status === 'FINISHED';
  return {
    id: row.id,
    league: LEAGUES[row.league],
    season: row.season,
    date: row.kickoff_at.toISOString().slice(0, 10),
    home: row.home,
    away: row.away,
    homeGoals: played ? row.home_score : null,
    awayGoals: played ? row.away_score : null,
  };
};

export const isUpcoming = (row, now, days) =>
  ['SCHEDULED', 'TIMED'].includes(row.source_status) &&
  row.kickoff_at > now && row.kickoff_at - now < days * 24 * 3600 * 1000;

const run = (command, input) => new Promise((resolve, reject) => {
  const child = execFile(command, ['-m', 'model.predict'], { cwd: ROOT, maxBuffer: 50 * 1024 * 1024, timeout: 60_000 },
    (error, stdout, stderr) => {
      if (error) return reject(Object.assign(error, { stderr }));
      if (stderr) console.warn(stderr.trim()); // vd có đội mô hình chưa từng thấy
      resolve(JSON.parse(stdout));
    });
  child.stdin.on('error', () => {}); // Lỗi khởi động đã được báo ở trên
  child.stdin.end(input);
});

export const runModel = async (matches) => {
  for (const command of PYTHON) {
    try {
      return await run(command, JSON.stringify(matches));
    } catch (err) {
      // 9009: Windows chưa cài Python, chỉ có lối tắt mở Microsoft Store
      if (err.code !== 'ENOENT' && err.code !== 9009) throw new Error(err.stderr || err.message);
    }
  }
  throw Object.assign(new Error('Không tìm thấy Python. Cài Python 3.9 trở lên từ python.org rồi thử lại.'), { code: 'NO_PYTHON' });
};

// Mọi trận của 5 giải trong database, mỗi trận kèm dự đoán tính từ kết quả của các ngày trước đó
export const predictMatches = async (db) => {
  const [rows] = await db.query(`
    SELECT m.id, t.external_id AS league, t.name AS league_name, m.season, m.kickoff_at, m.source_status,
           h.name AS home, a.name AS away, m.home_score, m.away_score
    FROM matches m
    JOIN tournaments t ON m.tournament_id = t.id
    JOIN teams h ON m.home_team_id = h.id
    JOIN teams a ON m.away_team_id = a.id
    WHERE t.external_id IN (?) AND m.external_id IS NOT NULL
    ORDER BY t.id, m.kickoff_at`, [Object.keys(LEAGUES)]);
  if (rows.length === 0) return [];
  const byId = new Map((await runModel(rows.map(toModelMatch))).map((p) => [p.id, p]));
  return rows.map((row) => ({ ...row, prediction: byId.get(row.id) }));
};

const MINUTE = 60_000;
export const SAVE_DAYS = 14;               // Lưu trước 14 ngày, để server tắt vài hôm vẫn không lỡ trận
const REFRESH_INTERVAL = 60 * MINUTE;      // Không có gì mới thì mỗi giờ tính lại một lần
const RETRY_INTERVAL = 10 * MINUTE;        // Mô hình lỗi (vd chưa cài Python) thì chờ rồi thử lại

// Trận đã bắt đầu thì dự đoán bị khóa hẳn
const lockStarted = (db) => db.query(`
  UPDATE predictions p JOIN matches m ON m.id = p.match_id
  SET p.locked = TRUE
  WHERE p.locked = FALSE AND (m.status <> 'PENDING' OR m.source_status = 'SUSPENDED')`);

// Lưu dự đoán các trận sắp đá. Trận đã qua giờ đá không bao giờ được ghi, nên không có dự đoán tạo bù.
export const savePredictions = async (db, { predict = predictMatches, now = () => Date.now() } = {}) => {
  const matches = await predict(db);
  // Lấy giờ SAU khi mô hình chạy xong. DATETIME chỉ lưu đến giây, bỏ phần lẻ để MySQL không làm tròn lên.
  const predictedAt = new Date(Math.floor(now() / 1000) * 1000);
  const [lockedRows] = await db.query('SELECT match_id FROM predictions WHERE locked = TRUE');
  const locked = new Set(lockedRows.map((r) => r.match_id));
  const rows = matches
    .filter((m) => isUpcoming(m, predictedAt, SAVE_DAYS) && !locked.has(m.id))
    .map(({ id, prediction: { probs, expectedGoals, scores, why } }) =>
      [id, predictedAt, ...probs, ...expectedGoals, JSON.stringify({ scores, why })]);
  if (rows.length === 0) return 0;
  const columns = ['predicted_at', 'p_home', 'p_draw', 'p_away', 'home_goals', 'away_goals', 'detail'];
  await db.query(`INSERT INTO predictions (match_id, ${columns.join(', ')}) VALUES ?
    ON DUPLICATE KEY UPDATE ${columns.map((c) => `${c} = VALUES(${c})`).join(', ')}`, [rows]);
  return rows.length;
};

// Chạy sau mỗi lượt đồng bộ. stale: lượt đó có tỉ số hoặc lịch mới nên cần tính lại.
export const createPredictionJob = ({ db, io, predict, now = () => Date.now() }) => {
  let pending = true;
  let savedAt = -Infinity;
  let retryAt = -Infinity;
  return async ({ stale }) => {
    if (stale) pending = true;
    try {
      await lockStarted(db);
      if (now() < retryAt || (!pending && now() - savedAt < REFRESH_INTERVAL)) return;
      const count = await savePredictions(db, { predict, now });
      pending = false;
      savedAt = now();
      if (count > 0) {
        console.log(`🔮 Đã lưu dự đoán cho ${count} trận sắp đá.`);
        io.emit('update_predictions');
      }
    } catch (err) {
      retryAt = now() + RETRY_INTERVAL;
      const hint = err.code === 'ER_NO_SUCH_TABLE' ? 'Chưa có bảng predictions. Chạy npm run db:setup.' : err.message;
      console.error('❌ Không lưu được dự đoán:', hint);
    }
  };
};

export const listPredictions = async (db) => {
  const [rows] = await db.query('SELECT * FROM predictions');
  return rows.map((r) => ({
    match_id: r.match_id,
    predicted_at: r.predicted_at,
    probs: [r.p_home, r.p_draw, r.p_away],
    expectedGoals: [r.home_goals, r.away_goals],
    ...JSON.parse(r.detail),
  }));
};

// Từng dự đoán của lần chạy thử lại mùa 2025/26, lấy từ bài thi của mô hình (python -m model.evaluate)
const LEAGUE_NAMES = { en: 'Premier League', es: 'La Liga', de: 'Bundesliga', it: 'Serie A', fr: 'Ligue 1' };
export const readBacktest = async () => {
  const text = await readFile(new URL('../model/results/test_predictions.csv', import.meta.url), 'utf8');
  return text.trim().split(/\r?\n/).slice(1)
    .map((line) => line.split(','))
    .filter(([, date]) => date < '2026-07-01')
    .map(([league, date, home, away, homeScore, awayScore, ...rest]) => ({
      league: LEAGUE_NAMES[league], date, home, away,
      home_score: Number(homeScore), away_score: Number(awayScore), probs: rest.slice(0, 3).map(Number),
    }));
};
