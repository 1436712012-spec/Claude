// 接口约定的底线：内容能无损地走一趟 JSON，现场结果里没有能定位到人的字段。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ContentSpot } from '../src/contract/api.ts';
import { API_PREFIX, ENDPOINTS, ERROR_STATUS, EXAMPLES, LIMITS } from '../src/contract/api.ts';
import type { Spot } from '../src/data/spots.ts';
import { SPOTS } from '../src/data/spots.ts';
import { buildTarget } from '../src/engine/shot.ts';

test('景点与机位经过 JSON 往返后不变，可以由服务端下发', () => {
  const spots: ContentSpot[] = SPOTS.map((s) => ({ ...s, cards: s.cards.map((c) => ({ ...c, revision: 1, evidence: { level: 'sketch', verifiedAt: null } })) }));
  const back = JSON.parse(JSON.stringify(spots)) as ContentSpot[];
  assert.deepEqual(back, spots);
  // 类型上可以直接当 Spot 用，引导目标也算得一样
  const asSpots: Spot[] = back;
  for (const [i, s] of asSpots.entries()) for (const [j, c] of s.cards.entries()) assert.deepEqual(buildTarget(c.spec), buildTarget(SPOTS[i].cards[j].spec));
});

test('机位编号全局唯一：接口只用 cardId 定位', () => {
  const ids = SPOTS.flatMap((s) => s.cards.map((c) => c.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('现场结果只有白名单字段，没有照片、坐标、账号与时间', () => {
  assert.deepEqual(Object.keys(EXAMPLES.outcome).sort(), ['cardId', 'cardRevision', 'device', 'id', 'result', 'score', 'seconds', 'standOffset', 'stuck']);
  assert.ok(new TextEncoder().encode(JSON.stringify(EXAMPLES.outcome)).length < LIMITS.outcomeBytes);
  const total = Object.values(EXAMPLES.outcome.stuck).reduce((a, b) => a + b, 0);
  assert.ok(total <= EXAMPLES.outcome.seconds);
});

test('接口表自洽：路径带版本前缀，编辑接口全部需要鉴权', () => {
  for (const [name, e] of Object.entries(ENDPOINTS)) {
    assert.ok(e.path.startsWith(`${API_PREFIX}/`), name);
    assert.equal(e.auth, e.path.startsWith(`${API_PREFIX}/admin/`), name);
  }
  assert.ok(EXAMPLES.error.error.code in ERROR_STATUS);
  assert.ok(EXAMPLES.insight.tries >= LIMITS.insightMinTries && EXAMPLES.insightTooFew.tries < LIMITS.insightMinTries);
});
