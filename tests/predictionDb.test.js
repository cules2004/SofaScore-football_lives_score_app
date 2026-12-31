// Kiểm tra việc lưu và khóa dự đoán trong MySQL thật. Chỉ chạy khi có TEST_DB_NAME.
// Dùng một database riêng (thêm đuôi _du_doan) vì chạy cùng lúc với syncDb.test.js; database đó bị XOÁ rồi tạo lại.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'fs/promises';
import mysql from 'mysql2/promise';
import { dbConfig } from '../config/env.js';
import { createPredictionJob, listPredictions } from '../services/predictionService.js';

const database = process.env.TEST_DB_NAME && `${process.env.TEST_DB_NAME}_du_doan`;
const HOUR = 3_600_000;

test('lưu dự đoán trước giờ đá, khóa khi trận bắt đầu', { skip: !database }, async (t) => {
  assert.notEqual(database, dbConfig.database);
  const setup = await mysql.createConnection({ ...dbConfig, database: undefined, multipleStatements: true });
  t.after(() => setup.end());
  await setup.query('DROP DATABASE IF EXISTS ??; CREATE DATABASE ?? CHARACTER SET utf8mb4; USE ??', [database, database, database]);
  const schema = await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8');
  await setup.query(schema);
  const db = mysql.createPool({ ...dbConfig, database });
  t.after(() => db.end());

  const start = Date.parse('2027-01-02T12:00:00Z');
  let clock = start;
  await db.query("INSERT INTO teams (id, name) VALUES (1, 'A'), (2, 'B')");
  const kickoffs = { 1: start + 2 * HOUR, 2: start - 1000, 3: start + 20 * 24 * HOUR, 4: start + 48 * HOUR };
  for (const [id, at] of Object.entries(kickoffs)) {
    await db.query("INSERT INTO matches (id, external_id, home_team_id, away_team_id, kickoff_at, source_status) VALUES (?, ?, 1, 2, ?, 'TIMED')",
      [id, `fd:${id}`, new Date(at)]);
  }

  let home = 0.5;
  let calls = 0;
  let duringModel = () => {};
  const predict = async () => {
    calls++;
    const [rows] = await db.query('SELECT * FROM matches');
    duringModel();
    return rows.map((r) => ({ ...r, prediction: {
      probs: [home, 0.3, 0.7 - home], expectedGoals: [1.5, 1], scores: [{ home: 1, away: 0, p: 0.1 }], why: { home: [1, 1, 1], away: [1, 1, 1] },
    } }));
  };
  const events = [];
  const job = createPredictionJob({ db, io: { emit: (name) => events.push(name) }, predict, now: () => clock });
  const saved = async () => Object.fromEntries((await listPredictions(db)).map((p) => [p.match_id, p]));

  await job({ stale: false });
  let rows = await saved();
  assert.deepEqual(Object.keys(rows), ['1', '4'], 'bỏ qua trận đã qua giờ đá và trận còn quá xa');
  assert.equal(rows[1].predicted_at.toISOString(), '2027-01-02T12:00:00.000Z');
  assert.deepEqual(rows[1].probs.map((p) => p.toFixed(1)), ['0.5', '0.3', '0.2']);
  assert.deepEqual(rows[1].scores, [{ home: 1, away: 0, p: 0.1 }]);
  assert.deepEqual(events, ['update_predictions']);

  clock += 60_000;
  await job({ stale: false });
  assert.equal(calls, 1, 'không có gì mới thì không chạy mô hình');

  home = 0.6;
  await job({ stale: true });
  assert.equal((await saved())[1].probs[0], 0.6, 'trước giờ đá thì được tính lại');

  // Bóng lăn đúng lúc mô hình đang chạy: kết quả đó tới muộn nên không được ghi
  home = 0.7;
  clock = kickoffs[1] - 500;
  duringModel = () => { clock = kickoffs[1]; };
  await job({ stale: true });
  duringModel = () => {};
  rows = await saved();
  assert.equal(rows[1].probs[0], 0.6);
  assert.equal(rows[4].probs[0], 0.7);

  // Trận đang đá bị dừng, rồi xếp sang ngày khác: dự đoán vẫn khóa
  await db.query("UPDATE matches SET status = 'LIVE', source_status = 'IN_PLAY' WHERE id = 1");
  await job({ stale: false });
  await db.query("UPDATE matches SET status = 'PENDING', source_status = 'TIMED', kickoff_at = ? WHERE id = 1", [new Date(clock + 24 * HOUR)]);
  home = 0.4;
  await job({ stale: true });
  rows = await saved();
  assert.equal(rows[1].probs[0], 0.6);
  assert.equal(rows[4].probs[0], 0.4);

  // Mô hình lỗi: server vẫn chạy tiếp, chờ rồi thử lại
  const broken = createPredictionJob({ db, io: { emit() {} }, now: () => clock, predict: async () => { calls++; throw new Error('chưa cài Python'); } });
  const before = calls;
  await broken({ stale: true });
  clock += 60_000;
  await broken({ stale: true });
  assert.equal(calls, before + 1);
  clock += 10 * 60_000;
  await broken({ stale: false });
  assert.equal(calls, before + 2);

  // Chạy lại npm run db:setup không mất dự đoán đã lưu
  await setup.query(schema);
  assert.equal(Object.keys(await saved()).length, 2);
});
