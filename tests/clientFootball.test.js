import test from 'node:test';
import assert from 'node:assert/strict';
import { formOf, headToHead, matchesOnDay, mergeMatches, nearestMatchDay, parseDayKey, toDayKey, venueTable } from '../client/src/lib/football.js';

const match = (id, home, away, hs, as, day, extra = {}) => ({
  id, home_team_id: home, away_team_id: away, home_score: hs, away_score: as,
  status: 'FINISHED', kickoff_at: new Date(2027, 0, day, 20).toISOString(), ...extra,
});
const matches = [match(1, 1, 2, 2, 0, 1), match(2, 2, 1, 1, 1, 5), match(3, 1, 3, 0, 1, 9),
  match(4, 1, 2, 0, 0, 12, { status: 'PENDING' })];

test('phong độ: trận mới nhất ở bên phải, chỉ tính trận trước mốc', () => {
  assert.deepEqual(formOf(matches, 1).map((f) => f.result), ['T', 'H', 'B']);
  assert.deepEqual(formOf(matches, 1, matches[2].kickoff_at).map((f) => f.result), ['T', 'H']);
});

test('đối đầu chỉ gồm trận đã xong giữa hai đội, mới nhất trước', () => {
  assert.deepEqual(headToHead(matches, 1, 2).map((m) => m.id), [2, 1]);
});

test('bảng sân nhà và sân khách', () => {
  const teams = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const home = venueTable(teams, matches, 'home');
  assert.deepEqual(home.map((r) => [r.id, r.position, r.played, r.points, r.goal_difference]), [[1, 1, 2, 3, 1], [2, 2, 1, 1, 0], [3, 3, 0, 0, 0]]);
  assert.deepEqual(venueTable(teams, matches, 'away').map((r) => [r.id, r.points]), [[3, 3], [1, 1], [2, 0]]);
});

test('lọc theo ngày và tìm ngày có trận gần nhất', () => {
  assert.equal(toDayKey(parseDayKey('2027-01-09')), '2027-01-09');
  assert.equal(parseDayKey('linh tinh'), null);
  assert.deepEqual(matchesOnDay(matches, parseDayKey('2027-01-09')).map((m) => m.id), [3]);
  assert.equal(toDayKey(nearestMatchDay(matches, parseDayKey('2027-01-20'))), '2027-01-12');
});

test('gộp cập nhật trực tiếp: sửa trận đã có, thêm trận mới', () => {
  const merged = mergeMatches([{ id: 1, home_logo: 'a', home_score: 0 }], [{ id: 1, home_score: 1 }, { id: 2 }]);
  assert.deepEqual(merged, [{ id: 1, home_logo: 'a', home_score: 1 }, { id: 2 }]);
});
