// Ghi dữ liệu đã chuẩn hoá từ nguồn vào MySQL và báo thay đổi qua Socket.IO.

const MINUTE = 60_000;
export const LIVE_INTERVAL = MINUTE;       // Khi có trận đang đá hoặc sắp đá
export const IDLE_INTERVAL = 10 * MINUTE;  // Khi không có trận nào
const TEAMS_INTERVAL = 24 * 60 * MINUTE;   // Đội bóng ít thay đổi

// Ghi nhiều dòng một lần, dòng nào đã có (theo khoá UNIQUE) thì cập nhật
const upsert = async (conn, table, columns, rows) => {
  if (rows.length === 0) return;
  const updates = columns.map((c) => `${c} = VALUES(${c})`).join(', ');
  await conn.query(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES ? ON DUPLICATE KEY UPDATE ${updates}`,
    [rows]
  );
};

// Một trận có gì khác so với dòng đang lưu trong database không?
export const hasChanged = (old, m) =>
  !old ||
  old.status !== m.status ||
  old.source_status !== m.sourceStatus ||
  old.home_score !== m.homeScore ||
  old.away_score !== m.awayScore ||
  old.live_minute !== m.liveMinute ||
  old.matchday !== m.matchday ||
  old.season !== m.season ||
  old.kickoff_at?.getTime() !== m.utcDate.getTime();

// Các đội vừa ghi bàn giữa hai lần đồng bộ. Tỉ số giảm (VAR huỷ bàn) không tính.
export const findScorers = (old, m) => {
  if (!old || old.status === 'FINISHED' || m.status === 'PENDING') return [];
  const scorers = [];
  if (m.homeScore > old.home_score) scorers.push('home');
  if (m.awayScore > old.away_score) scorers.push('away');
  return scorers;
};

export const createSyncService = ({ db, provider, io, now = () => Date.now() }) => {
  let tournamentId = null;
  let teamsSyncedAt = -Infinity;
  let standingsSyncedAt = -Infinity;
  let firstRun = true; // Lần đầu sau khi bật server: không báo lại các bàn thắng cũ

  const teamIds = async () => {
    const [rows] = await db.query('SELECT id, external_id FROM teams WHERE external_id IS NOT NULL');
    return new Map(rows.map((r) => [r.external_id, r.id]));
  };

  const syncTeams = async () => {
    const { tournament, teams } = await provider.fetchTeams();
    await upsert(db, 'tournaments', ['external_id', 'name', 'logo_url', 'synced_at'],
      [[tournament.externalId, tournament.name, tournament.logoUrl, new Date(now())]]);
    const [[row]] = await db.query('SELECT id FROM tournaments WHERE external_id = ?', [tournament.externalId]);
    tournamentId = row.id;

    await upsert(db, 'teams', ['external_id', 'tournament_id', 'name', 'stadium', 'manager_name', 'logo_url'],
      teams.map((t) => [t.externalId, tournamentId, t.name, t.stadium, t.managerName, t.logoUrl]));

    const ids = await teamIds();
    await upsert(db, 'players', ['external_id', 'team_id', 'name', 'position', 'nationality', 'jersey_number'],
      teams.flatMap((t) => t.players.map((p) =>
        [p.externalId, ids.get(t.externalId), p.name, p.position, p.nationality, p.jerseyNumber])));

    // Xoá cầu thủ không còn trong đội hình. Đội mà nguồn không trả đội hình thì giữ nguyên.
    // Cầu thủ chuyển đội trong cùng giải đã đổi team_id ở bước trên. Chuyển sang giải khác thì được thêm lại khi giải đó đồng bộ.
    for (const t of teams.filter((team) => team.players.length > 0)) {
      await db.query('DELETE FROM players WHERE team_id = ? AND external_id IS NOT NULL AND external_id NOT IN (?)',
        [ids.get(t.externalId), t.players.map((p) => p.externalId)]);
    }
    teamsSyncedAt = now();
  };

  const syncStandings = async () => {
    const table = await provider.fetchStandings();
    const ids = await teamIds();
    const rows = table
      .filter((r) => ids.has(r.teamExternalId))
      .map((r) => [tournamentId, ids.get(r.teamExternalId), r.played, r.wins, r.draws, r.losses, r.goalsFor, r.goalsAgainst, r.points]);
    if (rows.length === 0) return;

    // Thay cả bảng trong một transaction, để đội xuống hạng mùa trước không còn sót lại
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('DELETE FROM standings WHERE tournament_id = ?', [tournamentId]);
      await upsert(conn, 'standings',
        ['tournament_id', 'team_id', 'matches_played', 'wins', 'draws', 'losses', 'scores_for', 'scores_against', 'points'], rows);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
    standingsSyncedAt = now();
  };

  const syncMatches = async () => {
    const [matches, ids] = [await provider.fetchMatches(), await teamIds()];
    const [oldRows] = await db.query(
      'SELECT * FROM matches WHERE tournament_id = ? AND external_id IS NOT NULL', [tournamentId]);
    const oldById = new Map(oldRows.map((r) => [r.external_id, r]));

    const known = matches.filter((m) => ids.has(m.homeTeamExternalId) && ids.has(m.awayTeamExternalId));
    const changed = known.filter((m) => hasChanged(oldById.get(m.externalId), m));

    await upsert(db, 'matches',
      ['external_id', 'tournament_id', 'season', 'matchday', 'kickoff_at', 'home_team_id', 'away_team_id',
        'status', 'source_status', 'home_score', 'away_score', 'live_minute'],
      changed.map((m) => [m.externalId, tournamentId, m.season, m.matchday, m.utcDate,
        ids.get(m.homeTeamExternalId), ids.get(m.awayTeamExternalId),
        m.status, m.sourceStatus, m.homeScore, m.awayScore, m.liveMinute]));

    if (changed.length > 0) {
      const [rows] = await db.query(`
        SELECT m.*, t1.name AS home_team_name, t1.logo_url AS home_logo,
               t2.name AS away_team_name, t2.logo_url AS away_logo
        FROM matches m
        JOIN teams t1 ON m.home_team_id = t1.id
        JOIN teams t2 ON m.away_team_id = t2.id
        WHERE m.external_id IN (?)`, [changed.map((m) => m.externalId)]);
      io.emit('update_matches', rows);

      if (!firstRun) {
        const rowById = new Map(rows.map((r) => [r.external_id, r]));
        for (const m of changed) {
          const row = rowById.get(m.externalId);
          for (const side of findScorers(oldById.get(m.externalId), m)) {
            io.emit('goal', {
              matchId: row.id,
              team: row[`${side}_team_name`],
              minute: row.live_minute,
              score: `${row.home_team_name} ${row.home_score} - ${row.away_score} ${row.away_team_name}`,
            });
          }
        }
      }
    }

    // Trận đang đá chưa làm dự đoán đổi, chỉ tỉ số cuối cùng hoặc lịch mới
    const affectsPredictions = changed.some((m) => m.status !== 'LIVE');
    const justFinished = changed.some((m) => m.status === 'FINISHED');
    // Trận đang đá, hoặc giờ bóng lăn nằm trong khoảng 3 giờ trước đến 10 phút sau
    const active = known.some((m) => {
      const untilKickoff = m.utcDate.getTime() - now();
      return m.status === 'LIVE' ||
        (['SCHEDULED', 'TIMED'].includes(m.sourceStatus) && untilKickoff < IDLE_INTERVAL && untilKickoff > -180 * MINUTE);
    });
    return { changed: changed.length, justFinished, affectsPredictions, active };
  };

  const runOnce = async () => {
    if (now() - teamsSyncedAt >= TEAMS_INTERVAL) await syncTeams();
    const result = await syncMatches();
    firstRun = false;
    if (result.justFinished || now() - standingsSyncedAt >= IDLE_INTERVAL) await syncStandings();
    return result;
  };

  return { runOnce };
};

// Chạy lần lượt từng giải khi đến hẹn. Mỗi giải có lịch riêng, và một giải lỗi không làm dừng giải khác.
// leagues: [{ name, service }]. afterRound chạy sau mỗi lượt, vd để lưu dự đoán mới.
export const createScheduler = ({ leagues, afterRound = async () => {}, now = () => Date.now() }) => {
  const nextAt = new Map(leagues.map((league) => [league, -Infinity]));
  let timer = null;
  let stopped = false;

  const runDue = async () => {
    let stale = false;
    for (const league of leagues) {
      if (stopped) return;
      if (nextAt.get(league) > now()) continue;
      let delay = LIVE_INTERVAL;
      try {
        const { changed, active, affectsPredictions } = await league.service.runOnce();
        if (changed > 0) console.log(`🔄 ${league.name}: đã cập nhật ${changed} trận.`);
        if (affectsPredictions) stale = true;
        if (!active) delay = IDLE_INTERVAL;
      } catch (err) {
        console.error(`❌ ${league.name}: lỗi đồng bộ dữ liệu:`, err.message);
        delay = Math.max(LIVE_INTERVAL, err.retryAfterMs ?? 0);
      }
      nextAt.set(league, now() + delay);
    }
    await afterRound({ stale });
  };

  // Chờ lượt này xong mới hẹn lượt sau, nên không bao giờ có hai lần đồng bộ chồng nhau
  const loop = async () => {
    await runDue();
    if (!stopped) timer = setTimeout(loop, Math.max(0, Math.min(...nextAt.values()) - now()));
  };

  return {
    runDue,
    start: loop,
    stop() { stopped = true; clearTimeout(timer); },
  };
};
