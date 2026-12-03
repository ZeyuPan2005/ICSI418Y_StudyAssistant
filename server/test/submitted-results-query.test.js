const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryRepositories } = require('../database/memory-repositories');
const { createMongoRepositories } = require('../database/mongo-repositories');

const time = '2026-12-03T15:00:00.000Z';
const earlier = '2026-12-02T15:00:00.000Z';
function fixtures() {
  const data = { users: [{ id: 's1', role: 'Student', displayName: 'Student One', accountState: 'disabled', passwordHash: 'private' }, { id: 's2', role: 'Student', displayName: 'Student Two' }], quizzes: [], attempts: [], results: [], lectureMaterials: [{ id: 'm1', courseId: 'c1', filename: 'lecture.pdf', storageKey: 'private' }, { id: 'm2', courseId: 'c2', filename: 'other.pdf' }] };
  function add(id, { courseId = 'c1', studentId = 's1', kind = 'regular', submittedAt = time, draft = false } = {}) {
    const quizId = `q-${id}`, attemptId = `a-${id}`;
    data.quizzes.push({ id: quizId, studentId, courseId, materialId: courseId === 'c1' ? 'm1' : 'm2', kind, items: [{ correctOptionId: 'private' }] });
    data.attempts.push({ id: attemptId, quizId, studentId, state: draft ? 'draft' : 'submitted', ...(draft ? {} : { resultId: id, submittedAt }), answers: { q: 'private' } });
    if (!draft) data.results.push({ id, quizId, attemptId, studentId, courseId, submittedAt, score: 2, total: 3, percentage: 67, feedback: [{ correctOptionId: 'private' }] });
  }
  add('r1', { submittedAt: earlier }); add('r2', { kind: 'practice' }); add('r3', { studentId: 's2' }); add('foreign', { courseId: 'c2' }); add('draft', { draft: true });
  return { data, add };
}
// A deliberately small fake Mongo query engine. This tests adapter query shape,
// batch projections and shared semantics, not the real driver/server execution.
function fakeMongo(data) {
  const calls = [];
  function matches(row, filter) {
    return Object.entries(filter).every(([key, value]) => key === '$or' ? value.some(x => matches(row, x)) : value && typeof value === 'object' ? ('$in' in value ? value.$in.includes(row[key]) : '$lt' in value ? row[key] < value.$lt : false) : row[key] === value);
  }
  return { calls, db: { collection(name) { return { find(filter, options) {
    calls.push({ name, filter, options });
    let rows = data[name].filter(row => matches(row, filter));
    const cursor = { sort(order) { rows.sort((a,b) => { for (const [key, direction] of Object.entries(order)) { if (a[key] !== b[key]) return (a[key] < b[key] ? -1 : 1) * direction; } return 0; }); return cursor; }, limit(n) { rows = rows.slice(0,n); return cursor; }, async toArray() { return rows.map(row => Object.fromEntries(Object.entries(row).filter(([key]) => options.projection[key] === 1))); } };
    return cursor;
  } }; } } };
}
function setup(data) {
  const memory = createMemoryRepositories({ users: data.users });
  for (const [collection, map] of [['quizzes','quizzes'],['attempts','attempts'],['results','results'],['lectureMaterials','materials']]) for (const row of data[collection]) memory._state[map].set(row.id, row);
  const fake = fakeMongo(data);
  return { repos: [memory, createMongoRepositories(fake.db)], calls: fake.calls };
}
const resultIds = page => page.items.map(row => row.resultId);

test('repository parity: course isolation, draft exclusion, historical disabled student, safe projection and stable pagination', async () => {
  const { repos, calls } = setup(fixtures().data);
  const pages = [];
  for (const repo of repos) {
    const first = await repo.listSubmittedResultsByCourse('c1', { limit: 2 });
    assert.deepEqual(resultIds(first), ['r3','r2']);
    assert.deepEqual(first.nextPosition, { submittedAt: time, id: 'r2' });
    const second = await repo.listSubmittedResultsByCourse('c1', { limit: 2, after: first.nextPosition });
    assert.deepEqual(resultIds(second), ['r1']); assert.equal(second.nextPosition, null);
    assert.deepEqual(second.items[0], { resultId: 'r1', studentId: 's1', studentName: 'Student One', quizId: 'q-r1', quizTitle: 'lecture.pdf — Regular Quiz', kind: 'regular', score: 2, total: 3, percentage: 67, submittedAt: earlier });
    assert.ok(!JSON.stringify([first, second]).includes('private'));
    assert.deepEqual(await repo.listSubmittedResultsByCourse('none'), { items: [], nextPosition: null });
    assert.deepEqual(resultIds(await repo.listSubmittedResultsByCourse('c2')), ['foreign']);
    pages.push([first,second]);
  }
  assert.deepEqual(pages[0],pages[1]);
  assert.ok(calls.filter(x => x.name === 'results').every(x => typeof x.filter.courseId === 'string'));
  assert.ok(calls.every(x => !x.options.projection.answers && !x.options.projection.feedback && !x.options.projection.items && !x.options.projection.passwordHash));
});
test('kind and student filters precede pagination even across a full candidate batch', async () => {
  const f = fixtures();
  for (let i=0;i<105;i++) f.add(`z${String(i).padStart(3,'0')}`);
  const { repos, calls } = setup(f.data);
  for (const repo of repos) {
    assert.deepEqual(resultIds(await repo.listSubmittedResultsByCourse('c1',{ kind:'practice', studentId:'s1', limit:1 })), ['r2']);
    assert.equal((await repo.listSubmittedResultsByCourse('c1',{ kind:'practice', studentId:'s1', limit:1 })).nextPosition,null);
    assert.deepEqual(resultIds(await repo.listSubmittedResultsByCourse('c1',{ studentId:'s2' })), ['r3']);
  }
  assert.ok(calls.some(x => x.name === 'results' && x.filter.$or));
  assert.ok(calls.length < 30, `Expected batched reads, got ${calls.length}`);
});
test('inconsistent linked records fail closed in both adapters', async () => {
  for (const corrupt of [d => d.attempts.find(x => x.id==='a-r3').state='draft', d => d.quizzes.find(x => x.id==='q-r3').courseId='c2', d => d.attempts.find(x => x.id==='a-r3').resultId='other', d => d.users.splice(1,1), d => d.results.find(x => x.id==='r3').percentage=99, d => d.lectureMaterials.splice(0,1)]) {
    const { data } = fixtures(); corrupt(data);
    for (const repo of setup(data).repos) await assert.rejects(repo.listSubmittedResultsByCourse('c1'), { code: 'RESULT_INTEGRITY_ERROR' });
  }
});
test('invalid internal pagination and filters are rejected in both adapters', async () => {
  for (const repo of setup(fixtures().data).repos) for (const query of [{limit:0},{limit:101},{limit:1.5},{kind:'other'},{studentId:{}},{after:{id:'r3',submittedAt:'bad'}},null]) await assert.rejects(repo.listSubmittedResultsByCourse('c1',query), { code:'INVALID_RESULT_QUERY' });
});
