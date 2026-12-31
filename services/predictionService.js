// Gọi mô hình Python (thư mục model) để dự đoán các trận của mùa đang đá. Chỉ đọc database, không ghi.
import { execFile } from 'child_process';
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
  const child = execFile(command, ['-m', 'model.predict'], { cwd: ROOT, maxBuffer: 50 * 1024 * 1024 },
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
