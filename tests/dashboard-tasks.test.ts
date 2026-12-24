import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPendingTasks } from '../src/lib/dashboard-tasks';

test('buildPendingTasks: empty inputs returns empty array', () => {
  const tasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 0, oldestUnrepliedAt: null },
    googlePlatformCheck: { failing: false, lastCheckedAt: null },
    churnedCustomers: { count: 0 },
  });
  assert.deepEqual(tasks, []);
});

test('buildPendingTasks: reply task only when unreplied count > 0', () => {
  const tasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 12, oldestUnrepliedAt: new Date('2026-05-04T07:00:00Z') },
    googlePlatformCheck: { failing: false, lastCheckedAt: null },
    churnedCustomers: { count: 0 },
  });
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].type, 'reply');
  assert.equal(tasks[0].severity, 'high');
  assert.match(tasks[0].title, /12 geri bildirim yanıtsız/);
});

test('buildPendingTasks: platform task only when Google sync failing', () => {
  const tasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 0, oldestUnrepliedAt: null },
    googlePlatformCheck: { failing: true, lastCheckedAt: new Date() },
    churnedCustomers: { count: 0 },
  });
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].type, 'platform');
  assert.equal(tasks[0].severity, 'medium');
  assert.match(tasks[0].title, /Google yorum bağlantısı açılmıyor/);
  assert.match(tasks[0].meta ?? '', /^Son kontrol /);
});

test('buildPendingTasks: reminder task only when churned > 0', () => {
  const tasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 0, oldestUnrepliedAt: null },
    googlePlatformCheck: { failing: false, lastCheckedAt: null },
    churnedCustomers: { count: 8 },
  });
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].type, 'reminder');
  assert.equal(tasks[0].severity, 'low');
  assert.match(tasks[0].title, /8 müşteri/);
});

test('buildPendingTasks: severity sort high → medium → low', () => {
  const tasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 12, oldestUnrepliedAt: new Date() },
    googlePlatformCheck: { failing: true, lastCheckedAt: new Date() },
    churnedCustomers: { count: 8 },
  });
  assert.equal(tasks.length, 3);
  assert.equal(tasks[0].severity, 'high');
  assert.equal(tasks[1].severity, 'medium');
  assert.equal(tasks[2].severity, 'low');
});

test('buildPendingTasks: respects limit param', () => {
  const tasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 12, oldestUnrepliedAt: new Date() },
    googlePlatformCheck: { failing: true, lastCheckedAt: new Date() },
    churnedCustomers: { count: 8 },
    limit: 2,
  });
  assert.equal(tasks.length, 2);
  assert.equal(tasks[0].severity, 'high');
  assert.equal(tasks[1].severity, 'medium');
});

test('buildPendingTasks: locale EN', () => {
  const tasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 5, oldestUnrepliedAt: new Date() },
    googlePlatformCheck: { failing: true, lastCheckedAt: new Date() },
    churnedCustomers: { count: 3 },
    isTr: false,
  });
  assert.match(tasks[0].title, /5 reviews awaiting reply/);
  assert.match(tasks[1].title, /Google review link does not open/);
  assert.match(tasks[2].title, /3 customers haven't returned/);
});

test('buildPendingTasks: reply task no oldestUnrepliedAt fallback', () => {
  const tasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 5, oldestUnrepliedAt: null },
    googlePlatformCheck: { failing: false, lastCheckedAt: null },
    churnedCustomers: { count: 0 },
  });
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].meta, 'Yanıt bekliyor');
});

test('buildPendingTasks: href format type-prefixed', () => {
  const tasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 1, oldestUnrepliedAt: new Date() },
    googlePlatformCheck: { failing: true, lastCheckedAt: new Date() },
    churnedCustomers: { count: 1 },
  });
  assert.match(tasks[0].href, /\/dashboard\/feedbacks/);
  // The failing check is about the review link: fixed on the Google platform page.
  assert.equal(tasks[1].href, '/tr/dashboard/platforms/google');
  assert.match(tasks[2].href, /\/dashboard\/customers/);
});

test('buildPendingTasks: staff waiting for an answer come first and lead to the requests', () => {
  const none = { failing: true, lastCheckedAt: new Date() };
  const base = { unrepliedFeedbacks: { count: 0, oldestUnrepliedAt: null }, googlePlatformCheck: none, churnedCustomers: { count: 2 } };
  const [first, ...rest] = buildPendingTasks({ ...base, staffRequests: { count: 2, oldestAt: new Date(Date.now() - 2 * 3_600_000) } });
  assert.equal(first.type, 'staff');
  assert.equal(first.title, '2 personel isteği onayınızı bekliyor');
  assert.equal(first.meta, 'En eskisi 2 saat önce geldi');
  assert.equal(first.href, '/tr/dashboard/attendance');
  assert.deepEqual(rest.map((task) => task.type), ['platform', 'reminder']);

  const [english] = buildPendingTasks({ ...base, isTr: false, staffRequests: { count: 1, oldestAt: null } });
  assert.equal(english.title, '1 staff request needs your answer');
  assert.equal(english.meta, undefined);
  assert.equal(english.href, '/en/dashboard/attendance');

  assert.ok(!buildPendingTasks({ ...base, staffRequests: { count: 0, oldestAt: null } }).some((task) => task.type === 'staff'));
});
