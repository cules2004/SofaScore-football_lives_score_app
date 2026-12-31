// Nguồn football-data.org. File này là nơi DUY NHẤT biết định dạng dữ liệu của nguồn.
// Muốn đổi sang nguồn khác (vd để lấy V.League), viết một file có cùng ba hàm
// fetchTeams / fetchMatches / fetchStandings, trả về cùng cấu trúc.

const externalId = (id) => `fd:${id}`;

const STATUS_MAP = {
  IN_PLAY: 'LIVE',
  PAUSED: 'LIVE',
  EXTRA_TIME: 'LIVE',
  PENALTY_SHOOTOUT: 'LIVE',
  FINISHED: 'FINISHED',
  AWARDED: 'FINISHED',
  // SCHEDULED, TIMED, POSTPONED, SUSPENDED, CANCELLED: chưa đá hoặc không đá -> PENDING
};

const mapPosition = (position) => {
  if (!position) return null;
  if (/goalkeeper/i.test(position)) return 'G';
  if (/back|defen[cs]e|defender/i.test(position)) return 'D';
  if (/midfield/i.test(position)) return 'M';
  return 'F';
};

export const mapCompetition = (c) => ({
  externalId: externalId(c.id),
  name: c.name,
  logoUrl: c.emblem ?? null,
});

export const mapTeam = (t) => ({
  externalId: externalId(t.id),
  name: t.name,
  stadium: t.venue ?? null,
  managerName: t.coach?.name ?? null,
  logoUrl: t.crest ?? null,
  // Đội hình có thể không nằm trong gói miễn phí, khi đó mảng này rỗng
  players: (t.squad ?? []).map((p) => ({
    externalId: externalId(p.id),
    name: p.name,
    position: mapPosition(p.position),
    nationality: p.nationality ?? null,
    jerseyNumber: p.shirtNumber ?? null,
  })),
});

export const mapMatch = (m) => {
  const status = STATUS_MAP[m.status] ?? 'PENDING';
  const minute = Number.parseInt(m.minute, 10);
  return {
    externalId: externalId(m.id),
    season: m.season?.startDate ? Number(m.season.startDate.slice(0, 4)) : null,
    matchday: m.matchday ?? null,
    utcDate: new Date(m.utcDate),
    // Vòng loại trực tiếp có thể chưa xác định đội
    homeTeamExternalId: m.homeTeam?.id ? externalId(m.homeTeam.id) : null,
    awayTeamExternalId: m.awayTeam?.id ? externalId(m.awayTeam.id) : null,
    status,
    sourceStatus: m.status,
    homeScore: m.score?.fullTime?.home ?? 0,
    awayScore: m.score?.fullTime?.away ?? 0,
    liveMinute: status === 'LIVE' && Number.isInteger(minute) ? minute : null,
  };
};

export const mapStandingRow = (row) => ({
  teamExternalId: externalId(row.team.id),
  played: row.playedGames,
  wins: row.won,
  draws: row.draw,
  losses: row.lost,
  goalsFor: row.goalsFor,
  goalsAgainst: row.goalsAgainst,
  points: row.points,
});

// Mỗi giải một provider. beforeRequest dùng chung giữa các giải để không vượt giới hạn lượt gọi.
export const createFootballDataProvider = ({ apiKey, baseUrl, competition, beforeRequest = async () => {} }) => {
  const get = async (resource) => {
    await beforeRequest();
    const res = await fetch(`${baseUrl}/competitions/${encodeURIComponent(competition)}/${resource}`, {
      headers: { 'X-Auth-Token': apiKey },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const err = new Error(`football-data.org trả về ${res.status}: ${body.message ?? res.statusText}`);
      // Hết lượt gọi: nguồn cho biết còn bao nhiêu giây nữa thì được gọi lại
      if (res.status === 429) {
        err.retryAfterMs = (Number(res.headers.get('X-RequestCounter-Reset')) || 60) * 1000;
      }
      throw err;
    }
    return res.json();
  };

  return {
    async fetchTeams() {
      const data = await get('teams');
      return { tournament: mapCompetition(data.competition), teams: data.teams.map(mapTeam) };
    },
    async fetchMatches() {
      return (await get('matches')).matches.map(mapMatch);
    },
    async fetchStandings() {
      const total = (await get('standings')).standings.filter((s) => s.type === 'TOTAL');
      return total.flatMap((s) => s.table).map(mapStandingRow);
    },
  };
};
