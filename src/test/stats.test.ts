import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { cpuLevel, formatBytes, formatCpu, formatUsage, parseBytes, parseStats, scaleCpu, sumUsage } from '../stats';

test('reads sizes with binary and decimal units', () => {
  assert.equal(parseBytes('12.5MiB'), 12.5 * 1024 * 1024);
  assert.equal(parseBytes('1GiB'), 1024 ** 3);
  assert.equal(parseBytes('500kB'), 500000);
  assert.equal(parseBytes('0B'), 0);
  assert.equal(parseBytes('--'), undefined);
});

test('reads docker stats lines', () => {
  const output = [
    JSON.stringify({ ID: 'abc', CPUPerc: '0.15%', MemUsage: '12.5MiB / 7.667GiB' }),
    JSON.stringify({ ID: 'def', CPUPerc: '--', MemUsage: '-- / --' }),
    'not json',
    '',
  ].join('\n');
  const stats = parseStats(output);
  assert.deepEqual([...stats.keys()], ['abc']);
  assert.equal(stats.get('abc')?.cpu, 0.15);
  assert.equal(stats.get('abc')?.memory, 12.5 * 1024 * 1024);
});

test('formats memory and cpu in a short form', () => {
  assert.equal(formatBytes(300 * 1024), '300 KB');
  assert.equal(formatBytes(5.25 * 1024 ** 2), '5.3 MB');
  assert.equal(formatBytes(312 * 1024 ** 2), '312 MB');
  assert.equal(formatBytes(1.5 * 1024 ** 3), '1.5 GB');
  assert.equal(formatCpu(0.04), '0.0%');
  assert.equal(formatCpu(3.46), '3.5%');
  assert.equal(formatCpu(48.7), '49%');
  assert.deepEqual(formatUsage({ cpu: 1.2, memory: 48 * 1024 ** 2 }), { memory: '48 MB', cpu: '1.2%', level: 11 });
});

test('sums the usage of several containers', () => {
  assert.equal(sumUsage([]), undefined);
  assert.deepEqual(sumUsage([{ cpu: 1, memory: 10 }, { cpu: 2.5, memory: 20 }]), { cpu: 3.5, memory: 30 });
});

test('maps cpu to a bar level that stays readable at low values', () => {
  assert.equal(cpuLevel(0), 0);
  assert.equal(cpuLevel(1), 10);
  assert.equal(cpuLevel(4), 20);
  assert.equal(cpuLevel(100), 100);
  assert.equal(cpuLevel(450), 100);
});

test('scaleCpu shows the share of all cores, so busy containers never pass 100%', () => {
  const usage = new Map([['a', { cpu: 100.5, memory: 10 }], ['b', { cpu: 250, memory: 20 }], ['c', { cpu: 1000, memory: 30 }]]);
  const scaled = scaleCpu(usage, 10);
  assert.equal(scaled.get('a')?.cpu, 10.05);
  assert.equal(scaled.get('b')?.cpu, 25);
  assert.equal(scaled.get('c')?.cpu, 100);
  assert.equal(scaled.get('a')?.memory, 10);
});

test('scaleCpu falls back to one core when the count is unknown', () => {
  const usage = new Map([['a', { cpu: 80, memory: 1 }], ['b', { cpu: 300, memory: 1 }]]);
  for (const cpus of [0, Number.NaN, -2]) {
    const scaled = scaleCpu(usage, cpus);
    assert.equal(scaled.get('a')?.cpu, 80);
    assert.equal(scaled.get('b')?.cpu, 100);
  }
});

test('the total of a project never passes 100%', () => {
  assert.equal(sumUsage([{ cpu: 60, memory: 1 }, { cpu: 60, memory: 2 }])?.cpu, 100);
  assert.equal(sumUsage([{ cpu: 60, memory: 1 }, { cpu: 60, memory: 2 }])?.memory, 3);
});
