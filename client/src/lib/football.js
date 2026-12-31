// Các phép tính thuần trên danh sách trận từ /api/matches (không gọi mạng, không dùng React).

export const isSameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const addDays = (day, n) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + n);

// Ngày theo giờ máy người xem <-> chuỗi "2027-01-09" dùng trên thanh địa chỉ
export const toDayKey = (d) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');

export const parseDayKey = (key) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? '');
  return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
};

export const matchesOnDay = (matches, day) =>
  matches
    .filter((m) => m.kickoff_at && isSameDay(new Date(m.kickoff_at), day))
    .sort((a, b) => new Date(a.kickoff_at) - new Date(b.kickoff_at));

// Ngày có trận gần với `day` nhất, để gợi ý khi ngày đang xem trống
export const nearestMatchDay = (matches, day) => {
  let best = null;
  for (const m of matches) {
    if (!m.kickoff_at) continue;
    const d = new Date(m.kickoff_at);
    if (!best || Math.abs(d - day) < Math.abs(best - day)) best = d;
  }
  return best;
};

const byNewest = (a, b) => new Date(b.kickoff_at) - new Date(a.kickoff_at);

export const finishedOf = (matches, teamId, before = null) =>
  matches
    .filter((m) => m.status === 'FINISHED' && m.kickoff_at &&
      (m.home_team_id === teamId || m.away_team_id === teamId) &&
      (!before || new Date(m.kickoff_at) < new Date(before)))
    .sort(byNewest);

export const headToHead = (matches, teamA, teamB, before) =>
  finishedOf(matches, teamA, before).filter((m) => m.home_team_id === teamB || m.away_team_id === teamB);

export const upcomingOf = (matches, teamId, now = new Date()) =>
  matches
    .filter((m) => m.status === 'PENDING' && m.source_status !== 'CANCELLED' && m.kickoff_at &&
      new Date(m.kickoff_at) > now && (m.home_team_id === teamId || m.away_team_id === teamId))
    .sort((a, b) => byNewest(b, a));

// T: thắng, H: hòa, B: thua
export const resultFor = (m, teamId) => {
  const diff = (m.home_score - m.away_score) * (m.home_team_id === teamId ? 1 : -1);
  return diff > 0 ? 'T' : diff < 0 ? 'B' : 'H';
};

// 5 trận gần nhất, trận mới nhất nằm bên phải
export const formOf = (matches, teamId, before = null) =>
  finishedOf(matches, teamId, before).slice(0, 5).reverse().map((m) => ({ id: m.id, result: resultFor(m, teamId) }));

export const currentSeasonMatches = (matches, tournamentId) => {
  const own = matches.filter((m) => m.tournament_id === tournamentId);
  const season = own.reduce((max, m) => Math.max(max, m.season ?? 0), 0);
  return own.filter((m) => (m.season ?? 0) === season);
};

// Bảng xếp hạng chỉ tính trận sân nhà ('home') hoặc sân khách ('away').
// `standings` là bảng cả mùa từ server, dùng để biết giải có những đội nào.
export const venueTable = (standings, seasonMatches, venue) =>
  standings
    .map((team) => {
      const row = { ...team, played: 0, wins: 0, draws: 0, losses: 0, goals_for: 0, goals_against: 0 };
      for (const m of seasonMatches) {
        if (m.status !== 'FINISHED' || m[`${venue}_team_id`] !== team.id) continue;
        const other = venue === 'home' ? 'away' : 'home';
        const result = resultFor(m, team.id);
        row.played++;
        row[{ T: 'wins', H: 'draws', B: 'losses' }[result]]++;
        row.goals_for += m[`${venue}_score`];
        row.goals_against += m[`${other}_score`];
      }
      row.goal_difference = row.goals_for - row.goals_against;
      row.points = row.wins * 3 + row.draws;
      return row;
    })
    .sort((a, b) => b.points - a.points || b.goal_difference - a.goal_difference || b.goals_for - a.goals_for)
    .map((row, i) => ({ ...row, position: i + 1 }));

// Gộp các trận server vừa báo qua Socket.IO vào danh sách đang có
export const mergeMatches = (current, updates) => {
  const byId = new Map(updates.map((m) => [m.id, m]));
  const merged = current.map((m) => {
    const update = byId.get(m.id);
    byId.delete(m.id);
    return update ? { ...m, ...update } : m;
  });
  return [...merged, ...byId.values()];
};
