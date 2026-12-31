// Kiểm tra phần ghi vào MySQL thật. Chỉ chạy khi có TEST_DB_NAME; database đó bị XOÁ rồi tạo lại.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'fs/promises';
import mysql from 'mysql2/promise';
import { dbConfig } from '../config/env.js';
import { createSyncService } from '../services/syncService.js';

const database = process.env.TEST_DB_NAME;

test('đồng bộ một trận từ lúc chưa đá đến khi kết thúc', { skip: !database }, async (t) => {
  assert.notEqual(database, dbConfig.database, 'TEST_DB_NAME phải khác DB_NAME');
  const setup = await mysql.createConnection({ ...dbConfig, database: undefined, multipleStatements: true });
  t.after(() => setup.end());
  await setup.query('DROP DATABASE IF EXISTS ??; CREATE DATABASE ?? CHARACTER SET utf8mb4; USE ??', [database, database, database]);
  await setup.query(await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8'));
  const db = mysql.createPool({ ...dbConfig, database });
  t.after(() => db.end());

  const kickoff = new Date('2026-12-30T20:00:00Z');
  let clock = kickoff.getTime() - 5 * 60_000;
  const team = (n) => ({ externalId: `fd:${n}`, name: `Đội ${n}`, stadium: null, managerName: null, logoUrl: null,
    players: [{ externalId: `fd:p${n}`, name: 'Cầu thủ', position: 'G', nationality: null, jerseyNumber: 1 }] });
  let match = { externalId: 'fd:1', season: 2026, matchday: 19, utcDate: kickoff, homeTeamExternalId: 'fd:10', awayTeamExternalId: 'fd:20',
    status: 'PENDING', sourceStatus: 'TIMED', homeScore: 0, awayScore: 0, liveMinute: null };
  let standingsCalls = 0;
  const row = (id, points) => ({ teamExternalId: id, played: 1, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points });
  let table = [row('fd:10', 0), row('fd:20', 0)];
  const provider = {
    fetchTeams: async () => ({ tournament: { externalId: 'fd:PL', name: 'Giải mẫu', logoUrl: null }, teams: [team(10), team(20)] }),
    fetchMatches: async () => [match],
    fetchStandings: async () => { standingsCalls++; return table; },
  };
  const events = [];
  const service = createSyncService({ db, provider, io: { emit: (name, data) => events.push([name, data]) }, now: () => clock });

  // Trận admin tự tạo phải còn nguyên sau khi đồng bộ
  assert.equal((await service.runOnce()).active, true, 'sắp đá thì gọi nhanh');
  await db.query('INSERT INTO matches (home_team_id, away_team_id, home_score) SELECT MIN(id), MAX(id), 9 FROM teams');

  const [[saved]] = await db.query("SELECT * FROM matches WHERE external_id = 'fd:1'");
  assert.equal(saved.kickoff_at.toISOString(), kickoff.toISOString());

  events.length = 0;
  assert.equal((await service.runOnce()).changed, 0, 'không có gì mới thì không ghi');
  assert.equal(events.length, 0);

  clock = kickoff.getTime() + 2 * 60_000;
  match = { ...match, status: 'LIVE', sourceStatus: 'IN_PLAY', homeScore: 1, liveMinute: 2 };
  await service.runOnce();
  assert.deepEqual(events.map(([name]) => name), ['update_matches', 'goal']);
  assert.equal(events[1][1].score, 'Đội 10 1 - 0 Đội 20');

  const before = standingsCalls;
  match = { ...match, status: 'FINISHED', sourceStatus: 'FINISHED', liveMinute: null };
  table = [row('fd:10', 3)];
  assert.equal((await service.runOnce()).active, false);
  assert.equal(standingsCalls, before + 1, 'trận kết thúc thì lấy lại bảng xếp hạng');
  const [standings] = await db.query('SELECT points FROM standings');
  assert.deepEqual(standings.map((s) => s.points), [3], 'đội không còn trong bảng bị bỏ đi');

  // Ngày hôm sau: đội 10 thay cầu thủ, đội 20 không có đội hình trong dữ liệu trả về
  clock += 25 * 60 * 60_000;
  provider.fetchTeams = async () => ({ tournament: { externalId: 'fd:PL', name: 'Giải mẫu', logoUrl: null }, teams: [
    { ...team(10), players: [{ ...team(10).players[0], externalId: 'fd:p11' }] },
    { ...team(20), players: [] },
  ] });
  await service.runOnce();
  const [squad] = await db.query('SELECT external_id FROM players ORDER BY external_id');
  assert.deepEqual(squad.map((p) => p.external_id), ['fd:p11', 'fd:p20'], 'chỉ bỏ cầu thủ đã rời đội 10');

  // Giải thứ hai không được đụng tới dữ liệu của giải thứ nhất
  const other = createSyncService({ db, io: { emit() {} }, now: () => clock, provider: {
    fetchTeams: async () => ({ tournament: { externalId: 'fd:PD', name: 'Giải mẫu 2', logoUrl: null }, teams: [team(30)] }),
    fetchMatches: async () => [],
    fetchStandings: async () => [row('fd:30', 1)],
  } });
  await other.runOnce();
  const [perLeague] = await db.query('SELECT tournament_id, COUNT(*) AS n FROM standings GROUP BY tournament_id');
  assert.deepEqual(perLeague.map((r) => r.n), [1, 1]);

  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM matches');
  assert.equal(n, 2);
  const [[admin]] = await db.query('SELECT home_score FROM matches WHERE external_id IS NULL');
  assert.equal(admin.home_score, 9);
});
