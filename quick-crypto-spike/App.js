import { useEffect, useState } from 'react';
import { ScrollView, Text, Platform, StyleSheet } from 'react-native';
import { getRandomBytesAsync } from 'expo-crypto';
import { pbkdf2 as noblePbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { timingSafeEqual } from 'react-native-quick-crypto';
import { compareVerifiers, derivePbkdf2, deriveVerifier } from './credentialCrypto';

const VECTOR1 = '120fb6cffcf8b32c43e7225256c4f837a86548c9';
const VECTOR2 = 'c5e478d59288c841aa530db6845c4c8d962893a0';
const UTF8_EXPECTED = 'd96f225f3856cf04e51c6c7793b5336125ccefcf2e6b763530e25367f569836d';
const UTF8_PASSWORD = 'päss🔐';
const UTF8_SALT = new Uint8Array([0, 1, 2, 253, 254, 255]);
const rows = [];
let uiHeartbeatTicks = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function report(setRows, label, detail = '') {
  const line = `PASS ${label}${detail ? ` — ${detail}` : ''}`;
  rows.push(line);
  console.log(`[quick-crypto-spike] ${line}`);
  setRows([...rows]);
}

async function randomSalt(length) {
  return new Uint8Array(await getRandomBytesAsync(length));
}

function assertThrows(callback, ErrorType, message) {
  try {
    callback();
  } catch (error) {
    assert(error instanceof ErrorType, `${message}: unexpected ${error.name}`);
    return;
  }
  throw new Error(`${message}: expected ${ErrorType.name}`);
}

function nearestRank95(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
}

async function knownAnswerTests(setRows) {
  const first = await derivePbkdf2('password', new TextEncoder().encode('salt'), 1, 20);
  assert(bytesToHex(first) === VECTOR1, 'PBKDF2-HMAC-SHA-256 check 1 mismatch');
  report(setRows, 'PBKDF2-HMAC-SHA-256 vector 1', `password=password; salt=73616c74; c=1; dkLen=20; dk=${bytesToHex(first)}`);

  const second = await derivePbkdf2('password', new TextEncoder().encode('salt'), 4096, 20);
  assert(bytesToHex(second) === VECTOR2, 'PBKDF2-HMAC-SHA-256 check 2 mismatch');
  report(setRows, 'PBKDF2-HMAC-SHA-256 vector 2', `password=password; salt=73616c74; c=4,096; dkLen=20; dk=${bytesToHex(second)}`);

  const utf8Bytes = new TextEncoder().encode(UTF8_PASSWORD);
  const utf8 = await derivePbkdf2(UTF8_PASSWORD, UTF8_SALT, 1200, 32);
  assert(utf8.byteLength === 32, `approved output length was ${utf8.byteLength}, expected 32`);
  assert(bytesToHex(utf8) === UTF8_EXPECTED, 'UTF-8 expected output mismatch');
  const noble = noblePbkdf2(sha256, utf8Bytes, UTF8_SALT, { c: 1200, dkLen: 32 });
  assert(bytesToHex(utf8) === bytesToHex(noble), 'Noble parity mismatch');
  report(setRows, 'Approved UTF-8 32-byte case', `password=päss🔐 (UTF-8=${bytesToHex(utf8Bytes)}); salt=000102fdfeff; c=1,200; dkLen=${utf8.byteLength}; dk=${bytesToHex(utf8)}`);

  const fixedSalt = new Uint8Array([9, 8, 7, 6, 5, 4, 3, 2]);
  const base = await derivePbkdf2('deterministic-test-only', fixedSalt, 1200, 32);
  const repeated = await derivePbkdf2('deterministic-test-only', fixedSalt, 1200, 32);
  const changedPassword = await derivePbkdf2('deterministic-test-only!', fixedSalt, 1200, 32);
  const changedSaltBytes = new Uint8Array(fixedSalt);
  changedSaltBytes[0] ^= 1;
  const changedSalt = await derivePbkdf2('deterministic-test-only', changedSaltBytes, 1200, 32);
  assert(base.byteLength === 32, 'deterministic case output was not 32 bytes');
  assert(bytesToHex(base) === bytesToHex(repeated), 'identical inputs produced different outputs');
  assert(bytesToHex(base) !== bytesToHex(changedPassword), 'changed password produced identical output');
  assert(bytesToHex(base) !== bytesToHex(changedSalt), 'changed salt produced identical output');
  report(setRows, 'Deterministic/changed-input checks', 'same inputs stable; changed password and changed salt each changed the 32-byte output');

  const saltA = await randomSalt(16);
  const saltB = await randomSalt(16);
  assert(saltA.byteLength === 16 && saltB.byteLength === 16, 'random salt API did not return 16 bytes');
  assert(bytesToHex(saltA) !== bytesToHex(saltB), 'independent random salt calls returned equal bytes');
  report(setRows, 'Expo Crypto random salt calls', 'two asynchronous getRandomBytesAsync(16) results were 16 bytes and differed; values withheld');

  const equal = new Uint8Array(32).fill(7);
  assert(timingSafeEqual(equal, new Uint8Array(equal)) === true, 'direct timingSafeEqual rejected equal buffers');
  const different = new Uint8Array(equal);
  different[15] ^= 1;
  assert(timingSafeEqual(equal, different) === false, 'direct timingSafeEqual accepted different equal-length buffers');
  for (const index of [0, 15, 31]) {
    const changed = new Uint8Array(equal);
    changed[index] ^= 1;
    assert(!compareVerifiers(equal, changed), `adapter difference at byte ${index} compared equal`);
  }
  let directUnequalRejected = false;
  let directUnequalError = '';
  try {
    timingSafeEqual(equal, new Uint8Array(31));
  } catch (error) {
    directUnequalRejected = true;
    directUnequalError = `${error.name}: ${error.message}`;
  }
  assert(directUnequalRejected, 'direct timingSafeEqual did not reject unequal lengths');
  let adapterUnequalRejected = false;
  try {
    compareVerifiers(equal, new Uint8Array(31));
  } catch (error) {
    adapterUnequalRejected = error instanceof RangeError;
  }
  assert(adapterUnequalRejected, 'adapter did not reject unequal verifier lengths');
  report(setRows, 'timingSafeEqual', `equal=true; equal-length difference=false; first/middle/last differences=false; direct 32/31 rejected (${directUnequalError}); adapter 31-byte input rejected before primitive`);

  assertThrows(() => compareVerifiers('not-bytes', equal), TypeError, 'comparison rejects non-byte input');
  assertThrows(() => deriveVerifier('password', new Uint8Array(15), 1), RangeError, 'verifier rejects short salt');
  assertThrows(() => derivePbkdf2('password', new Uint8Array([1]), 0, 32), TypeError, 'PBKDF2 rejects zero iterations');
  assertThrows(() => derivePbkdf2('password', new Uint8Array([1]), Number.MAX_SAFE_INTEGER + 1, 32), TypeError, 'PBKDF2 rejects unsafe iteration count');
  assertThrows(() => derivePbkdf2('password', new Uint8Array([1]), 1, 65), RangeError, 'PBKDF2 rejects excessive output length');
  report(setRows, 'Malformed input checks', 'invalid comparison type, short credential salt, zero/unsafe iterations, and output length >64 rejected');
}

async function passwordBoundaryTests(setRows) {
  const salt = new Uint8Array(16).fill(11);
  const cases = [
    { password: '🔐', expectedCodePoints: 1 },
    { password: `${'a'.repeat(127)}🔐`, expectedCodePoints: 128 },
  ];

  for (const testCase of cases) {
    assert(Array.from(testCase.password).length === testCase.expectedCodePoints, 'Unicode code-point fixture length mismatch');
    const verifier = await deriveVerifier(testCase.password, salt, 1);
    assert(verifier.byteLength === 32, `${testCase.expectedCodePoints}-code-point verifier length mismatch`);
  }

  const overLimit = `${'a'.repeat(128)}🔐`;
  assert(Array.from(overLimit).length === 129, '129-code-point fixture length mismatch');
  assertThrows(() => deriveVerifier(overLimit, salt, 1), RangeError, 'login rejects 129 code points');
  assertThrows(() => deriveVerifier('', salt, 1), RangeError, 'login rejects empty password');
  report(setRows, 'Login password boundaries', '1 and 128 Unicode code points derive 32-byte outputs; 0 and 129 are rejected');
}

async function benchmark(setRows) {
  const results = [];
  for (const iterations of [10000, 80000, 100000, 600000]) {
    let timerTicks = 0;
    const heartbeatStart = uiHeartbeatTicks;
    const timer = setInterval(() => { timerTicks += 1; }, 50);
    try {
      const warmup = await deriveVerifier('quick-crypto-benchmark-only', new Uint8Array(16).fill(42), iterations);
      assert(warmup.byteLength === 32, `warm-up output length mismatch at ${iterations}`);
      const durations = [];
      for (let run = 0; run < 5; run += 1) {
        const start = performance.now();
        const output = await deriveVerifier('quick-crypto-benchmark-only', new Uint8Array(16).fill(42), iterations);
        durations.push(performance.now() - start);
        assert(output.byteLength === 32, `benchmark output length mismatch at ${iterations}`);
        console.log(`[quick-crypto-spike] SAMPLE c=${iterations} run=${run + 1}/5 ms=${durations[run].toFixed(1)}`);
      }
      const sorted = [...durations].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const p95 = nearestRank95(durations);
      const item = {
        iterations,
        durations: durations.map((value) => Number(value.toFixed(1))),
        median: Number(median.toFixed(1)),
        p95: Number(p95.toFixed(1)),
        timerTicks,
        uiHeartbeatTicks: uiHeartbeatTicks - heartbeatStart,
      };
      results.push(item);
      report(setRows, 'BENCH', `c=${iterations}; warmup=1; ms=${item.durations.join(',')}; median=${item.median}; nearest-rank p95=${item.p95}; 50ms JS ticks=${item.timerTicks}; rendered 100ms UI heartbeat ticks=${item.uiHeartbeatTicks}`);
    } finally {
      clearInterval(timer);
    }
  }
  return results;
}

export default function App() {
  const [lines, setLines] = useState(['Starting cross-platform crypto checks...']);
  const [heartbeat, setHeartbeat] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      uiHeartbeatTicks += 1;
      setHeartbeat(uiHeartbeatTicks);
    }, 100);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await knownAnswerTests((next) => mounted && setLines(next));
        await passwordBoundaryTests((next) => mounted && setLines(next));
        const results = await benchmark((next) => mounted && setLines(next));
        const complete = `COMPLETE platform=${Platform.OS}; platformVersion=${Platform.Version}; benchmarkRows=${results.length}; renderedHeartbeatTicks=${uiHeartbeatTicks}`;
        rows.push(complete);
        console.log(`[quick-crypto-spike] ${complete}`);
        if (mounted) setLines([...rows]);
      } catch (error) {
        const failure = `FAIL ${error?.stack ?? String(error)}`;
        rows.push(failure);
        console.error(`[quick-crypto-spike] ${failure}`);
        if (mounted) setLines([...rows]);
      }
    })();
    return () => { mounted = false; };
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Cross-Platform Crypto Spike</Text>
      <Text>Platform {Platform.OS} / version {Platform.Version}</Text>
      <Text>UI heartbeat {heartbeat} (100 ms interval)</Text>
      {lines.map((line, index) => <Text key={index} style={styles.line}>{line}</Text>)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 48 },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 12 },
  line: { marginVertical: 5, fontFamily: Platform.OS === 'web' ? 'monospace' : undefined },
});
