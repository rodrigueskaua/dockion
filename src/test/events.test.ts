import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLabels } from '../parse';
import { mergeLogs } from '../problems';
import { changesList, DockerEvent, parseEvent, ProblemTracker } from '../events';

let clock = 1000000;

const line = (type: string, action: string, id: string, attributes: Record<string, string> = {}, at = clock): string =>
  JSON.stringify({ Type: type, Action: action, Actor: { ID: id, Attributes: { name: `${id}-name`, ...attributes } }, time: Math.floor(at / 1000), timeNano: at * 1e6 });

const ev = (action: string, id: string, attributes: Record<string, string> = {}, at = clock): DockerEvent => {
  const parsed = parseEvent(line('container', action, id, attributes, at));
  assert.ok(parsed);
  return parsed;
};

test('parseEvent reads type, action, id, name and exit code', () => {
  const event = parseEvent(line('container', 'die', 'abc', { exitCode: '3' }));
  assert.equal(event?.type, 'container');
  assert.equal(event?.action, 'die');
  assert.equal(event?.id, 'abc');
  assert.equal(event?.name, 'abc-name');
  assert.equal(event?.attributes.exitCode, '3');
});

test('parseEvent splits the detail of health and exec actions', () => {
  const health = parseEvent(line('container', 'health_status: unhealthy', 'abc'));
  assert.equal(health?.action, 'health_status');
  assert.equal(health?.detail, 'unhealthy');
  const exec = parseEvent(line('container', 'exec_create: redis-cli ping', 'abc'));
  assert.equal(exec?.action, 'exec_create');
  assert.equal(exec?.detail, 'redis-cli ping');
});

test('parseEvent ignores lines that are not events', () => {
  assert.equal(parseEvent(''), undefined);
  assert.equal(parseEvent('not json'), undefined);
  assert.equal(parseEvent('{"foo":1}'), undefined);
});

test('changesList keeps lifecycle events and drops the exec noise of healthchecks', () => {
  for (const action of ['start', 'die', 'stop', 'oom', 'health_status: healthy']) {
    assert.equal(changesList(parseEvent(line('container', action, 'a'))!), true, action);
  }
  for (const action of ['exec_create: ping', 'exec_start: ping', 'exec_die', 'attach', 'resize', 'top']) {
    assert.equal(changesList(parseEvent(line('container', action, 'a'))!), false, action);
  }
  assert.equal(changesList(parseEvent(line('image', 'pull', 'a'))!), true);
  assert.equal(changesList(parseEvent(line('volume', 'create', 'a'))!), true);
  assert.equal(changesList(parseEvent(line('network', 'create', 'a'))!), false);
});

test('a container that exits with an error is a problem with its exit code', () => {
  const tracker = new ProblemTracker();
  const problem = tracker.feed(ev('die', 'a', { exitCode: '3' }));
  assert.deepEqual(problem, { kind: 'exit', id: 'a', name: 'a-name', exitCode: 3 });
});

test('a clean exit is not a problem', () => {
  assert.equal(new ProblemTracker().feed(ev('die', 'a', { exitCode: '0' })), undefined);
});

test('stopping a container by hand is not a problem even with exit code 137', () => {
  const tracker = new ProblemTracker();
  assert.equal(tracker.feed(ev('kill', 'a', { signal: '15' }, 1000)), undefined);
  assert.equal(tracker.feed(ev('kill', 'a', { signal: '9' }, 11000)), undefined);
  assert.equal(tracker.feed(ev('stop', 'a', {}, 11001)), undefined);
  assert.equal(tracker.feed(ev('die', 'a', { exitCode: '137' }, 11002)), undefined);
});

test('an out of memory kill is reported as oom and not as a plain exit', () => {
  const tracker = new ProblemTracker();
  assert.equal(tracker.feed(ev('oom', 'a', {}, 5000)), undefined);
  const problem = tracker.feed(ev('die', 'a', { exitCode: '137' }, 5010));
  assert.equal(problem?.kind, 'oom');
  assert.equal(problem?.exitCode, 137);
});

test('an unhealthy container is reported, a healthy one is not', () => {
  const tracker = new ProblemTracker();
  assert.equal(tracker.feed(ev('health_status: healthy', 'a')), undefined);
  assert.equal(tracker.feed(parseEvent(line('container', 'health_status: unhealthy', 'a'))!)?.kind, 'unhealthy');
});

test('a crash loop notifies once a minute at most', () => {
  const tracker = new ProblemTracker();
  assert.ok(tracker.feed(ev('die', 'a', { exitCode: '1' }, 0)));
  assert.equal(tracker.feed(ev('die', 'a', { exitCode: '1' }, 10000)), undefined);
  assert.equal(tracker.feed(ev('die', 'a', { exitCode: '1' }, 59000)), undefined);
  assert.ok(tracker.feed(ev('die', 'a', { exitCode: '1' }, 61000)));
});

test('different containers do not silence each other', () => {
  const tracker = new ProblemTracker();
  assert.ok(tracker.feed(ev('die', 'a', { exitCode: '1' }, 0)));
  assert.ok(tracker.feed(ev('die', 'b', { exitCode: '1' }, 1)));
});

test('removing a container clears its history', () => {
  const tracker = new ProblemTracker();
  assert.ok(tracker.feed(ev('die', 'a', { exitCode: '1' }, 0)));
  tracker.feed(ev('destroy', 'a', {}, 1));
  assert.ok(tracker.feed(ev('die', 'a', { exitCode: '1' }, 2)));
});

test('events of other types are ignored', () => {
  assert.equal(new ProblemTracker().feed(parseEvent(line('volume', 'die', 'a', { exitCode: '1' }))!), undefined);
});

test('mergeLogs interleaves stdout and stderr by timestamp and keeps the last lines', () => {
  const out = '2026-01-01T10:00:01.000Z first\n2026-01-01T10:00:03.000Z third\n';
  const err = '2026-01-01T10:00:02.000Z second error\n';
  assert.deepEqual(mergeLogs(out, err, 5), ['first', 'second error', 'third']);
  assert.deepEqual(mergeLogs(out, err, 2), ['second error', 'third']);
});

test('mergeLogs trims long lines and skips empty ones', () => {
  const long = `2026-01-01T10:00:01.000Z ${'x'.repeat(300)}\n\n`;
  const [line] = mergeLogs(long, '', 5);
  assert.equal(line.length, 140);
  assert.ok(line.endsWith('…'));
  assert.deepEqual(mergeLogs('', '', 5), []);
});

test('parseLabels keeps a value that contains commas', () => {
  const labels = parseLabels('a=1,com.docker.compose.project.config_files=/p/a.yml,/p/b.yml,b=2');
  assert.equal(labels['com.docker.compose.project.config_files'], '/p/a.yml,/p/b.yml');
  assert.equal(labels.a, '1');
  assert.equal(labels.b, '2');
});
