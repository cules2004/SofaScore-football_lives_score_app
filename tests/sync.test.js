import test from 'node:test';
import assert from 'node:assert/strict';
import { mapMatch, mapTeam, createFootballDataProvider } from '../services/footballDataProvider.js';
import { createRateLimiter } from '../services/rateLimiter.js';
import { createScheduler, findScorers, hasChanged } from '../services/syncService.js';

// Cấu trúc theo tài liệu https://docs.football-data.org/general/v4/match.html, giá trị là dữ liệu mẫu
const apiMatch = (over = {}) => ({
  id: 1, utcDate: '2026-12-30T20:00:00Z', status: 'TIMED', matchday: 19,
  season: { startDate: '2026-08-15' },
  homeTeam: { id: 10 }, awayTeam: { id: 20 },
  score: { fullTime: { home: null, away: null } },
  ...over,
});

test('trận chưa đá: tỉ số null thành 0-0, giữ đúng giờ UTC', () => {
  const m = mapMatch(apiMatch());
  assert.equal(m.status, 'PENDING');
  assert.deepEqual([m.homeScore, m.awayScore, m.liveMinute], [0, 0, null]);
  assert.equal(m.utcDate.toISOString(), '2026-12-30T20:00:00.000Z');
  assert.equal(m.season, 2026);
});

test('ánh xạ trạng thái của nguồn', () => {
  const statusOf = (status) => mapMatch(apiMatch({ status })).status;
  assert.equal(statusOf('IN_PLAY'), 'LIVE');
  assert.equal(statusOf('PAUSED'), 'LIVE');
  assert.equal(statusOf('AWARDED'), 'FINISHED');
  assert.equal(statusOf('POSTPONED'), 'PENDING');
});

test('phút thi đấu là null khi nguồn không trả về', () => {
  assert.equal(mapMatch(apiMatch({ status: 'IN_PLAY' })).liveMinute, null);
  assert.equal(mapMatch(apiMatch({ status: 'IN_PLAY', minute: 67 })).liveMinute, 67);
});

test('trận chưa biết đội và đội không có đội hình không gây lỗi', () => {
  assert.equal(mapMatch(apiMatch({ homeTeam: { id: null } })).homeTeamExternalId, null);
  assert.deepEqual(mapTeam({ id: 1, name: 'A' }).players, []);
});

test('phát hiện bàn thắng, bỏ qua bàn bị huỷ và trận đã kết thúc', () => {
  const live = (homeScore, awayScore) => ({ status: 'LIVE', homeScore, awayScore });
  const old = { status: 'LIVE', home_score: 1, away_score: 0 };
  assert.deepEqual(findScorers(old, live(2, 0)), ['home']);
  assert.deepEqual(findScorers(old, live(2, 1)), ['home', 'away']);
  assert.deepEqual(findScorers(old, live(0, 0)), []);
  assert.deepEqual(findScorers({ ...old, status: 'FINISHED' }, live(2, 0)), []);
  assert.deepEqual(findScorers(undefined, live(2, 0)), []);
});

test('nhận ra trận bị dời giờ', () => {
  const m = mapMatch(apiMatch());
  const row = { status: 'PENDING', source_status: 'TIMED', home_score: 0, away_score: 0, live_minute: null, matchday: 19, season: 2026, kickoff_at: new Date('2026-12-30T20:00:00Z') };
  assert.equal(hasChanged(row, m), false);
  assert.equal(hasChanged({ ...row, kickoff_at: new Date('2026-12-31T20:00:00Z') }, m), true);
});

test('hết lượt gọi (429): báo lại thời gian phải chờ', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    new Response('{"message":"limit"}', { status: 429, headers: { 'X-RequestCounter-Reset': '23' } }));
  const provider = createFootballDataProvider({ apiKey: 'k', baseUrl: 'http://x', competition: 'PL' });
  await assert.rejects(provider.fetchMatches(), (err) => err.retryAfterMs === 23_000);
});

test('giới hạn lượt gọi: lượt thứ 3 phải chờ hết cửa sổ 60 giây', async () => {
  let clock = 0;
  const waits = [];
  const take = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => clock,
    sleep: async (ms) => { waits.push(ms); clock += ms; } });
  await take();
  clock = 10_000;
  await Promise.all([take(), take(), take()]);
  assert.deepEqual(waits, [50_000, 10_000]);
});

test('lịch chạy: mỗi giải theo nhịp riêng, giải lỗi không chặn giải khác', async (t) => {
  t.mock.method(console, 'error', () => {});
  let clock = 0;
  const runs = [];
  const league = (name, runOnce) => ({ name, service: { runOnce: async () => { runs.push(name); return runOnce(); } } });
  const scheduler = createScheduler({ now: () => clock, leagues: [
    league('lỗi', () => { throw Object.assign(new Error('429'), { retryAfterMs: 90_000 }); }),
    league('đang đá', () => ({ changed: 0, active: true })),
    league('nghỉ', () => ({ changed: 0, active: false })),
  ] });
  const runAt = async (ms) => { clock = ms; runs.length = 0; await scheduler.runDue(); return [...runs]; };
  assert.deepEqual(await runAt(0), ['lỗi', 'đang đá', 'nghỉ']);
  assert.deepEqual(await runAt(60_000), ['đang đá']);
  assert.deepEqual(await runAt(90_000), ['lỗi']);
  assert.deepEqual(await runAt(600_000), ['lỗi', 'đang đá', 'nghỉ']);
});

test('sau mỗi lượt đồng bộ thì báo có cần tính lại dự đoán không', async () => {
  let clock = 0;
  let affectsPredictions = true;
  const rounds = [];
  const scheduler = createScheduler({
    now: () => clock,
    leagues: [{ name: 'PL', service: { runOnce: async () => ({ changed: 1, active: true, affectsPredictions }) } }],
    afterRound: async (round) => { rounds.push(round); },
  });
  await scheduler.runDue();
  affectsPredictions = false; // vd chỉ đổi số phút của trận đang đá
  clock = 60_000;
  await scheduler.runDue();
  assert.deepEqual(rounds, [{ stale: true }, { stale: false }]);
});
