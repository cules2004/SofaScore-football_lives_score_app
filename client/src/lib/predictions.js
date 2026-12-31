// Chấm điểm dự đoán. Toàn phép tính thuần, cùng công thức với model/metrics.py.
// Kết quả là vị trí trong probs: 0 đội nhà thắng, 1 hòa, 2 đội khách thắng.

export const outcomeOf = (homeScore, awayScore) => (homeScore > awayScore ? 0 : homeScore === awayScore ? 1 : 2);

export const topPick = (probs) => probs.indexOf(Math.max(...probs));

// Ranked Probability Score: 0 là hoàn hảo. Đoán "thắng" mà hòa thì bị phạt nhẹ hơn mà thua.
export const rps = (probs, result) =>
  ((probs[0] - (result === 0)) ** 2 + (probs[0] + probs[1] - (result <= 1)) ** 2) / 2;

export const isLocked = (match, now = new Date()) =>
  match.status !== 'PENDING' || match.source_status === 'SUSPENDED' ||
  (match.source_status !== 'POSTPONED' && match.kickoff_at !== null && new Date(match.kickoff_at) <= now);

// Chỉ tính dự đoán có trước giờ đá. Lịch của nguồn có thể trễ: nếu sau này mới biết trận đá sớm hơn thì dự đoán đó bị loại.
export const madeBeforeKickoff = (prediction, match) =>
  new Date(prediction.predicted_at) < new Date(match.kickoff_at);

// waiting: chưa có kết quả, late: có sau giờ đá, void: trận hủy hoặc xử thắng thua, right / wrong: đã chấm
export const grade = (prediction, match) => {
  if (['AWARDED', 'CANCELLED'].includes(match.source_status)) return 'void';
  if (!madeBeforeKickoff(prediction, match)) return 'late';
  if (match.status !== 'FINISHED') return 'waiting';
  return topPick(prediction.probs) === outcomeOf(match.home_score, match.away_score) ? 'right' : 'wrong';
};

export const GRADE_LABELS = {
  right: 'Đoán đúng', wrong: 'Đoán sai', waiting: 'Chờ kết quả', late: 'Không tính: có sau giờ đá', void: 'Không tính: trận không có kết quả trên sân',
};

const withResult = (row, status) => ({
  ...row, status, result: ['right', 'wrong'].includes(status) ? outcomeOf(row.home_score, row.away_score) : null,
});

export const liveRows = (matches, byMatch, tournaments) => {
  const names = new Map(tournaments.map((t) => [t.id, t.name]));
  return matches
    .filter((m) => byMatch.has(m.id))
    .map((m) => withResult({
      id: m.id, matchId: m.id, league: names.get(m.tournament_id) ?? 'Giải khác', date: m.kickoff_at,
      home: m.home_team_name, away: m.away_team_name, home_score: m.home_score, away_score: m.away_score,
      probs: byMatch.get(m.id).probs,
    }, grade(byMatch.get(m.id), m)));
};

export const backtestRows = (rows) => rows.map((r, i) =>
  withResult({ ...r, id: i }, topPick(r.probs) === outcomeOf(r.home_score, r.away_score) ? 'right' : 'wrong'));

const mean = (rows, score) => rows.reduce((sum, r) => sum + score(r), 0) / rows.length;

// rows: các dòng đã chấm (result khác null), ít nhất một dòng
export const summarise = (rows) => ({
  matches: rows.length,
  right: rows.filter((r) => r.status === 'right').length,
  accuracy: mean(rows, (r) => r.status === 'right'),
  rps: mean(rows, (r) => rps(r.probs, r.result)),
  alwaysHome: mean(rows, (r) => r.result === 0),
});

// Khi mô hình báo khoảng 60% thì việc đó có xảy ra khoảng 60% không? Gộp cả ba loại kết quả.
export const calibration = (rows) => {
  const groups = Array.from({ length: 10 }, () => []);
  for (const { probs, result } of rows) {
    probs.forEach((p, i) => groups[Math.min(Math.floor(p * 10), 9)].push({ p, happened: i === result }));
  }
  return groups
    .map((g, i) => ({ from: i * 10, count: g.length, predicted: mean(g, (x) => x.p), happened: mean(g, (x) => x.happened) }))
    .filter((g) => g.count > 0);
};

export const worstMisses = (rows, n = 5) =>
  rows.filter((r) => r.status === 'wrong').sort((a, b) => rps(b.probs, b.result) - rps(a.probs, a.result)).slice(0, n);

// Lý do bằng lời, lấy đúng từ các con số mô hình đã nhân với nhau.
// why.home = [bàn trung bình của chủ nhà, tấn công đội nhà, phòng ngự đội khách], why.away tương tự
export const explain = ({ expectedGoals, why }, homeName, awayName) => {
  const homeFavoured = expectedGoals[0] >= expectedGoals[1];
  const [own, other] = homeFavoured ? [why.home, why.away] : [why.away, why.home];
  const reasons = [
    own[1] > other[1] && 'tấn công mạnh hơn',
    other[2] < own[2] && 'thủng lưới ít hơn',
    homeFavoured && own[0] > other[0] && 'được đá sân nhà',
  ].filter(Boolean);
  const list = new Intl.ListFormat('vi-VN').format(reasons);
  return `${homeFavoured ? homeName : awayName} được đánh giá cao hơn${list && ` vì ${list}`}.`;
};
