/**
 * Test script: Bosch laser-meter protocol adapter — CRC, frame building, and
 * notification parsing against the documented byte vectors (docs/ble-protocol.md).
 * Run with: npx tsx test-laser-adapters.ts
 */
import {
  boschCrc8,
  buildBoschFrame,
  parseBoschDistanceMeters,
  BOSCH_AUTOSYNC_ENABLE,
  BOSCH_AUTOSYNC_DISABLE,
  BOSCH_MEASURE,
  boschLaserMeterAdapter,
} from './src/lib/services/laserMeterAdapters.js';

let passed = 0;
let failed = 0;

function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ✅ ${name}`);
  } else {
    failed++;
    console.log(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const hex = (bytes: ArrayLike<number>) =>
  Array.from(bytes as ArrayLike<number>, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');

const dv = (bytes: number[]) => new DataView(Uint8Array.from(bytes).buffer);

// ---------------------------------------------------------------------------
console.log('=== CRC-8 (poly 0xA6, init 0xAA) ===');

// Worked examples from docs/ble-protocol.md §4 / §5.5
check('crc(C0 55 02 01 00) == 0x1A', boschCrc8([0xc0, 0x55, 0x02, 0x01, 0x00]) === 0x1a);
check('crc(00 00) == 0x82', boschCrc8([0x00, 0x00]) === 0x82);

// Every complete frame in §5.1–5.3: CRC of all-but-last equals the final byte.
const documentedFrames: [string, number[]][] = [
  ['BuzzerOn', [0xc0, 0x45, 0x00, 0xd0]],
  ['BuzzerOff', [0xc0, 0x46, 0x00, 0x58]],
  ['GetCommInfo', [0xc0, 0x00, 0x00, 0xfc]],
  ['GetDevName', [0xc0, 0x05, 0x00, 0xc2]],
  ['GetDevInfo', [0xc0, 0x06, 0x00, 0x4a]],
  ['MeasureFront', [0xc0, 0x40, 0x01, 0x00, 0xfa]],
  ['LaserOn', [0xc0, 0x41, 0x00, 0x96]],
  ['LaserOff', [0xc0, 0x42, 0x00, 0x1e]],
  ['BatterySOC', [0xc0, 0x4b, 0x00, 0xea]],
  ['GetHWError', [0xc0, 0x0d, 0x00, 0x4e]],
  ['AutoSyncEnable', [0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]],
  ['AutoSyncDisable', [0xc0, 0x55, 0x02, 0x00, 0x00, 0x62]],
  ['GISAsyncEnable', [0xc0, 0x5e, 0x02, 0x01, 0x00, 0x5c]],
  ['Echo2', [0xc0, 0x3e, 0x02, 0x77, 0x88, 0xfe]],
  ['MeasureNoParam', [0xc0, 0x40, 0x00, 0xee]],
  ['BacklightOn', [0xc0, 0x47, 0x00, 0x20]],
  ['BacklightOff', [0xc0, 0x48, 0x00, 0x62]],
  ['ResponseOK', [0x00, 0x00, 0x82]],
];
for (const [name, frame] of documentedFrames) {
  const body = frame.slice(0, -1);
  const crc = boschCrc8(body);
  check(`crc reproduces ${name} (${hex(frame)})`, crc === frame[frame.length - 1], `got 0x${crc.toString(16)}`);
}

// ---------------------------------------------------------------------------
console.log('\n=== Frame building ===');
check('buildBoschFrame(0x55,[01,00]) == C0 55 02 01 00 1A', hex(buildBoschFrame(0x55, [0x01, 0x00])) === 'C0 55 02 01 00 1A');
check('buildBoschFrame(0x40,[00]) == C0 40 01 00 FA', hex(buildBoschFrame(0x40, [0x00])) === 'C0 40 01 00 FA');
check('buildBoschFrame(0x40,[]) == C0 40 00 EE', hex(buildBoschFrame(0x40, [])) === 'C0 40 00 EE');
check('buildBoschFrame(0x41,[]) == C0 41 00 96', hex(buildBoschFrame(0x41, [])) === 'C0 41 00 96');
check('buildBoschFrame(0x45,[]) == C0 45 00 D0', hex(buildBoschFrame(0x45, [])) === 'C0 45 00 D0');
check('BOSCH_AUTOSYNC_ENABLE == C0 55 02 01 00 1A', hex(BOSCH_AUTOSYNC_ENABLE) === 'C0 55 02 01 00 1A');
check('BOSCH_AUTOSYNC_DISABLE == C0 55 02 00 00 62', hex(BOSCH_AUTOSYNC_DISABLE) === 'C0 55 02 00 00 62');
check('BOSCH_MEASURE == C0 40 01 00 FA', hex(BOSCH_MEASURE) === 'C0 40 01 00 FA');

// ---------------------------------------------------------------------------
console.log('\n=== Notification parsing ===');

// float32 LE self-check: 1.234 m -> B6 F3 9D 3F
check('float32 LE B6 F3 9D 3F == 1.234', Math.abs(dv([0xb6, 0xf3, 0x9d, 0x3f]).getFloat32(0, true) - 1.234) < 1e-4);

// (a) AutoSync ExchangeDataContainer event: C0 55 10 06 <DevStatus> <UID> <Result float32 LE> <Component1> <Component2> <CRC>
function autoSyncFrame(resultBytes: number[], devModeRef = 0x06): number[] {
  const body = [
    0xc0, 0x55, 0x10, // Mode, cmd 0x55, len 16
    devModeRef, 0x01, 0x00, 0x00, // DevModeRef, DevStatus (laser on), UniqueID (2)
    ...resultBytes, // Result float32 LE (frame bytes 7..10)
    0x00, 0x00, 0x00, 0x00, // Component1
    0x00, 0x00, 0x00, 0x00, // Component2
  ];
  return [...body, boschCrc8(body)];
}
const eventFrame = autoSyncFrame([0xb6, 0xf3, 0x9d, 0x3f]); // 1.234 m, DevMode 1 (SingleDistance)
const eventMeters = parseBoschDistanceMeters(dv(eventFrame));
check('AutoSync event (DevMode 1) -> 1.234 m', eventMeters !== null && Math.abs(eventMeters - 1.234) < 1e-4, `got ${eventMeters}`);

// error event (DevMode 63 -> DevModeRef 0xFC) is rejected
check('AutoSync error event (DevMode 63) -> null', parseBoschDistanceMeters(dv(autoSyncFrame([0x01, 0x00, 0x00, 0x00], 0xfc))) === null);

// non-distance mode (DevMode 3 = Area -> DevModeRef 0x0C) is rejected
check('AutoSync area event (DevMode 3) -> null', parseBoschDistanceMeters(dv(autoSyncFrame([0x00, 0x00, 0x80, 0x3f], 0x0c))) === null);

// (b) Command-64 reply: <status> 04 <uint32 50µm LE> <crc>. raw 2000 -> 100 mm -> 0.1 m
function cmd64Reply(raw: number): number[] {
  const b = [0x00, 0x04, raw & 0xff, (raw >> 8) & 0xff, (raw >> 16) & 0xff, (raw >> 24) & 0xff];
  return [...b, boschCrc8(b)];
}
const replyMeters = parseBoschDistanceMeters(dv(cmd64Reply(2000)));
check('Command-64 reply raw 2000 (50µm) -> 0.1 m', replyMeters !== null && Math.abs(replyMeters - 0.1) < 1e-9, `got ${replyMeters}`);
check('Command-64 reply raw 0 -> null (measurement error)', parseBoschDistanceMeters(dv(cmd64Reply(0))) === null);

// bare OK ack is not a distance
check('OK ack 00 00 82 -> null', parseBoschDistanceMeters(dv([0x00, 0x00, 0x82])) === null);
// empty / short frames don't throw
check('empty frame -> null', parseBoschDistanceMeters(dv([])) === null);

// adapter surface routes through the same parser
check('adapter.parseDistanceMeters matches core parser', boschLaserMeterAdapter.parseDistanceMeters(dv(eventFrame)) === eventMeters);
check('adapter exposes both GATT profiles (PLR + GLM)', boschLaserMeterAdapter.gattProfiles.length === 2);
check('adapter initFrames enable AutoSync', hex(boschLaserMeterAdapter.initFrames()[0]) === 'C0 55 02 01 00 1A');

// ---------------------------------------------------------------------------
console.log(`\n${failed === 0 ? '✅' : '❌'} ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
