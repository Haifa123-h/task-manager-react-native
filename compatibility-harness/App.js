import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

const results = [];
const RFC_VECTORS = [
  {
    password: 'passwd',
    salt: 'salt',
    c: 1,
    dkLen: 64,
    expected: '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783',
  },
  {
    password: 'Password',
    salt: 'NaCl',
    c: 80000,
    dkLen: 64,
    expected: '4ddcd8f60b98be21830cee5ef22701f9641a4418d04c0414aeff08876b34ab56a1d425a1225833549adb841b51c9b3176a272bde bba1d078478f62b397f33c8d'.replaceAll(' ', ''),
  },
];

function record(name, detail = '', onUpdate) {
  results.push(`PASS ${name}${detail ? `: ${detail}` : ''}`);
  onUpdate([...results]);
}

async function runCompatibilityChecks(onUpdate) {
  const saltA = await Crypto.getRandomBytesAsync(16);
  const saltB = await Crypto.getRandomBytesAsync(16);
  if (!(saltA instanceof Uint8Array) || saltA.length !== 16) {
    throw new Error('getRandomBytesAsync did not return 16 bytes');
  }
  if (!(saltB instanceof Uint8Array) || saltB.length !== 16) {
    throw new Error('second getRandomBytesAsync result was not 16 bytes');
  }
  if (bytesToHex(saltA) === bytesToHex(saltB)) {
    throw new Error('independently generated salts unexpectedly matched');
  }
  record('Expo Crypto secure random', 'two independent 16-byte Uint8Array values differed', onUpdate);

  for (const vector of RFC_VECTORS.filter(({ c }) => c === 1)) {
    const output = await pbkdf2Async(sha256, vector.password, vector.salt, {
      c: vector.c,
      dkLen: vector.dkLen,
      asyncTick: 100,
    });
    if (bytesToHex(output) !== vector.expected || output.length !== vector.dkLen) {
      throw new Error(`RFC 7914 vector failed at c=${vector.c}`);
    }
    record('RFC 7914 PBKDF2-HMAC-SHA-256', `c=${vector.c}, dkLen=${output.length}`, onUpdate);
  }

  const utf8Password = 'päss🔐';
  const utf8Salt = new Uint8Array([0, 1, 2, 253, 254, 255]);
  const expectedUtf8 = '925102b45577113a1d13645e05779aaa90a246a6777fb003fb2cd841bdaa99ca';
  const utf8Output = await pbkdf2Async(sha256, utf8Password, utf8Salt, {
    c: 1200,
    dkLen: 32,
    asyncTick: 100,
  });
  if (bytesToHex(utf8Output) !== expectedUtf8 || utf8Output.length !== 32) {
    throw new Error('UTF-8 password test vector failed');
  }
  record('UTF-8 password handling', `non-ASCII input, derived output ${utf8Output.length} bytes`, onUpdate);

  const probeKey = `m2b:compatibility:${Date.now()}`;
  try {
    await AsyncStorage.setItem(probeKey, 'storage-probe');
    if ((await AsyncStorage.getItem(probeKey)) !== 'storage-probe') {
      throw new Error('AsyncStorage read-back did not match');
    }
    record('AsyncStorage runtime', 'temporary probe value written, read back, and removed', onUpdate);
  } finally {
    await AsyncStorage.removeItem(probeKey);
  }
}

async function runBenchmarks(onProgress) {
  const samples = [];
  for (const c of [10000, 100000, 600000]) {
    const times = [];
    for (let run = 0; run < 3; run += 1) {
      const password = `compatibility-benchmark-only-${run}`;
      const salt = new Uint8Array(16);
      let heartbeatCount = 0;
      const heartbeat = setInterval(() => { heartbeatCount += 1; }, 50);
      const start = performance.now();
      const output = await pbkdf2Async(sha256, password, salt, {
        c,
        dkLen: 32,
        asyncTick: 100,
      });
      times.push(Number((performance.now() - start).toFixed(2)));
      clearInterval(heartbeat);
      if (output.length !== 32) throw new Error(`benchmark output length mismatch at c=${c}`);
      if (run === 0 && heartbeatCount === 0) {
        throw new Error(`async PBKDF2 did not yield to a 50ms heartbeat at c=${c}`);
      }
    }
    const ordered = [...times].sort((a, b) => a - b);
    samples.push({ c, samplesMs: times, medianMs: ordered[1] });
    onProgress([
      ...results,
      ...samples.map(({ c: count, samplesMs, medianMs }) =>
        `BENCH c=${count} runs=${samplesMs.join('/')}ms median=${medianMs}ms`),
      `Running c=${c === 10000 ? '100000' : c === 100000 ? '600000' : 'done'}…`,
    ]);
  }
  return samples;
}

export default function App() {
  const [lines, setLines] = useState(['Running compatibility checks…']);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await runCompatibilityChecks((nextLines) => { if (active) setLines(nextLines); });
        if (active) setLines([...results, 'Running PBKDF2 benchmarks…']);
        const samples = await runBenchmarks((nextLines) => { if (active) setLines(nextLines); });
        if (active) {
          setLines([...results, ...samples.map(({ c, samplesMs, medianMs }) =>
            `BENCH c=${c} runs=${samplesMs.join('/')}ms median=${medianMs}ms`), 'ALL CHECKS PASSED']);
        }
      } catch (error) {
        if (active) setLines([...results, `FAIL ${error?.message ?? String(error)}`]);
      }
    })();
    return () => { active = false; };
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>M2-B Compatibility Probe</Text>
      <Text style={styles.note}>Fixed test inputs only. No user credentials are used or stored.</Text>
      <View style={styles.results}>
        {lines.map((line, index) => <Text key={`${index}-${line}`} style={styles.line}>{line}</Text>)}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, backgroundColor: '#F5F8FC', padding: 24, paddingTop: 64 },
  title: { color: '#142C50', fontSize: 22, fontWeight: '700', marginBottom: 8 },
  note: { color: '#475569', fontSize: 14, marginBottom: 20 },
  results: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16 },
  line: { color: '#142C50', fontFamily: 'monospace', fontSize: 13, marginBottom: 8 },
});
