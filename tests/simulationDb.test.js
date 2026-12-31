// Kiểm tra việc lưu mô phỏng trong MySQL thật. Chỉ chạy khi có TEST_DB_NAME.
// Dùng một database riêng (thêm đuôi _mo_phong); database đó bị XOÁ rồi tạo lại.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'fs/promises';
import mysql from 'mysql2/promise';
import { dbConfig } from '../config/env.js';
import { createSimulationJob, readSimulations } from '../services/simulationService.js';

const database = process.env.TEST_DB_NAME && `${process.env.TEST_DB_NAME}_mo_phong`;

test('lưu mô phỏng lúc này và từng vòng đã đá', { skip: !database }, async (t) => {
  assert.notEqual(database, dbConfig.database);
  const setup = await mysql.createConnection({ ...dbConfig, database: undefined, multipleStatements: true });
  t.after(() => setup.end());
  await setup.query('DROP DATABASE IF EXISTS ??; CREATE DATABASE ?? CHARACTER SET utf8mb4; USE ??', [database, database, database]);
  await setup.query(await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8'));
  const db = mysql.createPool({ ...dbConfig, database });
  t.after(() => db.end());

  await db.query("INSERT INTO tournaments (id, external_id, name) VALUES (1, 'fd:2021', 'Giải')");
  await db.query("INSERT INTO teams (id, name) VALUES (1, 'A'), (2, 'B')");
  await db.query(`INSERT INTO matches (id, external_id, tournament_id, season, home_team_id, away_team_id, kickoff_at, status, source_status, home_score)
    VALUES (1, 'fd:1', 1, 2026, 1, 2, '2026-12-01', 'FINISHED', 'FINISHED', 2), (2, 'fd:2', 1, 2026, 2, 1, '2027-02-01', 'PENDING', 'TIMED', 0)`);
  // B bị trừ 4 điểm
  await db.query('INSERT INTO standings (tournament_id, team_id, wins, losses, points) VALUES (1, 1, 1, 0, 3), (1, 2, 0, 1, -4)');

  const requests = [];
  let title = 0.8;
  let gate = null;
  const simulate = async (request) => {
    requests.push(request);
    await gate;
    return request.jobs.map(({ league, round }) => ({ league, round, teams: {
      A: { title, top4: 1, playoff: 0, relegation: 0 }, B: { title: 1 - title, top4: 1, playoff: 0, relegation: 0 },
    } }));
  };
  const events = [];
  let clock = Date.parse('2026-12-31T12:00:00Z');
  const job = createSimulationJob({ db, io: { emit: (name) => events.push(name) }, simulate, now: () => clock });

  await job({ stale: false });
  assert.deepEqual(requests.map((r) => r.jobs), [[{ league: 'en', round: null }], [{ league: 'en', round: 1 }]], 'lúc này trước, vòng cũ sau');
  assert.deepEqual(requests[0].adjustments, { en: { B: -4 } });
  assert.deepEqual(events, ['update_simulations', 'update_simulations']);
  let reports = await readSimulations(db, 1);
  assert.deepEqual(reports.map((r) => r.round), [1, null]);
  assert.equal(reports[1].teams[1].title, 0.8);
  assert.equal(reports[1].simulated_at.toISOString(), '2026-12-31T12:00:00.000Z');

  await job({ stale: false });
  assert.equal(requests.length, 2, 'không có tỉ số mới thì không chạy lại');

  title = 0.6;
  await job({ stale: true });
  reports = await readSimulations(db, 1);
  assert.deepEqual(reports.map((r) => r.teams[1].title), [0.8, 0.6], 'vòng cũ giữ nguyên, lúc này được ghi đè');
  assert.equal(requests.length, 3);

  // Có tỉ số mới trong lúc đang mô phỏng: không chạy chồng, nhưng lượt sau phải tính lại
  let open;
  gate = new Promise((resolve) => { open = resolve; });
  const slow = job({ stale: true });
  await job({ stale: true });
  open();
  await slow;
  assert.equal(requests.length, 4);
  await job({ stale: false });
  assert.equal(requests.length, 5);

  // Mô hình lỗi: server vẫn chạy tiếp, chờ rồi thử lại
  let failures = 0;
  const broken = createSimulationJob({ db, io: { emit() {} }, now: () => clock, simulate: async () => { failures++; throw new Error('chưa cài Python'); } });
  await broken({ stale: true });
  await broken({ stale: true });
  assert.equal(failures, 1);
  clock += 10 * 60_000;
  await broken({ stale: false });
  assert.equal(failures, 2);
});
