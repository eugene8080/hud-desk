import type { ImuReportPace } from '@evenrealities/even_hub_sdk';

export const IMU_STEPS = ['still', 'up', 'down', 'left', 'right', 'tiltLeft', 'tiltRight'] as const;
export const IMU_STEP_MS = 3000;
export const IMU_SETTLE_MS = 400;
export const IMU_REPAINT_MS = 600;
export const IMU_STREAM_GAP_MS = 2000;
export const IMU_MAX_ROLL_DEG = 25;
export type ImuStep = typeof IMU_STEPS[number];
export type ImuVector = readonly [number, number, number];
export type MotionOffset = Readonly<{ x: number; y: number; roll?: number }>;
export const IMU_CENTER: MotionOffset = { x: 0, y: 0, roll: 0 };
const axes = [0, 1, 2] as const;
type Axis = typeof axes[number];
type Sample = { time: number; value: ImuVector };
type Stats = { count: number; mean: ImuVector; min: ImuVector; max: ImuVector; jitter: ImuVector };
type Direction = { axis: Axis; span: number };
export type ImuCalibration =
  | { kind: 'gravity'; pitch: ImuVector; roll: ImuVector; magnitude: number }
  | { kind: 'angles'; pitch: Direction; yaw: Direction; roll: Direction };
export type ImuReading = 'gravity' | 'angles' | 'rates' | 'unknown';
export type ImuConfig = { calibration: ImuCalibration; pace: ImuReportPace };
export const IMU_CALIBRATION_KEY = 'hud-head-motion-calibration';
// Measured on physical G2, P100 / 10 Hz. Neutral is captured anew whenever the HUD opens.
export const DEFAULT_G2_IMU: ImuConfig = {
  calibration: { kind: 'gravity', pitch: [1, 0, 0], roll: [0, 1, 0], magnitude: 1 },
  pace: 100,
};

const vec = (fn: (axis: Axis) => number): ImuVector => [fn(0), fn(1), fn(2)];
const sub = (a: ImuVector, b: ImuVector) => vec(i => a[i] - b[i]);
const length = ([x, y, z]: ImuVector) => Math.hypot(x, y, z);
const dot = (a: ImuVector, b: ImuVector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: ImuVector) => vec(i => a[i] / length(a));
const clamp = (a: number, cap: number) => Math.max(-cap, Math.min(cap, a));

const gravityMagnitude = (g: number) => (g >= 0.8 && g <= 1.2) || (g >= 8 && g <= 11.5);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? value as Record<string, unknown> : {};

export function restoreImuConfig(saved: string): ImuConfig {
  let parsed: Record<string, unknown>;
  try { parsed = record(JSON.parse(saved)); } catch { return DEFAULT_G2_IMU; }
  const { pace } = parsed;
  if (!finite(pace) || pace < 100 || pace > 1000 || pace % 100 !== 0) return DEFAULT_G2_IMU;
  const calibration = record(parsed.calibration);
  const unitVector = (value: unknown): value is ImuVector =>
    Array.isArray(value) && value.length === 3 && value.every(finite) && Math.abs(Math.hypot(...value) - 1) < 0.02;
  const direction = (value: unknown): value is Direction => {
    const { axis, span } = record(value);
    return (axis === 0 || axis === 1 || axis === 2) && finite(span) && span !== 0;
  };
  const { kind, pitch, roll, yaw, magnitude } = calibration;
  if (kind === 'gravity' && unitVector(pitch) && unitVector(roll) && Math.abs(dot(pitch, roll)) < 0.4
    && finite(magnitude) && gravityMagnitude(magnitude)) {
    return { pace: pace as ImuReportPace, calibration: { kind, pitch, roll, magnitude } };
  }
  if (kind === 'angles' && direction(pitch) && direction(yaw) && direction(roll)
    && new Set([pitch.axis, yaw.axis, roll.axis]).size === 3) {
    return { pace: pace as ImuReportPace, calibration: { kind, pitch, yaw, roll } };
  }
  return DEFAULT_G2_IMU;
}

export function imuVector(data?: { x?: number; y?: number; z?: number }): ImuVector | undefined {
  return data && typeof data.x === 'number' && typeof data.y === 'number' && typeof data.z === 'number'
    && [data.x, data.y, data.z].every(Number.isFinite) ? [data.x, data.y, data.z] : undefined;
}

function stats(samples: readonly Sample[]): Stats | undefined {
  const count = samples.length;
  if (!count) return;
  const mean = vec(i => samples.reduce((sum, sample) => sum + sample.value[i], 0) / count);
  return {
    count, mean,
    min: vec(i => samples.reduce((min, s) => Math.min(min, s.value[i]), Infinity)),
    max: vec(i => samples.reduce((max, s) => Math.max(max, s.value[i]), -Infinity)),
    jitter: vec(i => Math.sqrt(samples.reduce((sum, s) => sum + (s.value[i] - mean[i]) ** 2, 0) / count)),
  };
}

export function createImuProbe(start: number) {
  const samples = IMU_STEPS.map((): Sample[] => []);
  let first: Sample | undefined;
  let latest: Sample | undefined;
  let count = 0;
  const stepAt = (now: number) => Math.min(IMU_STEPS.length, Math.floor((now - start) / IMU_STEP_MS));
  return {
    stepAt,
    add(time: number, value: ImuVector) {
      if (latest && time < latest.time) return;
      const bucket = samples[stepAt(time)];
      if (!bucket) return;
      latest = { time, value };
      first ??= latest;
      count++;
      bucket.push(latest);
    },
    snapshot() {
      const span = latest && first ? latest.time - first.time : 0;
      const still = stats(samples[0]);
      const held = samples.map((s, i) => stats(s.filter(({ time }) => time - start - i * IMU_STEP_MS >= 1600)));
      return {
        count, latest: latest?.value, hz: span > 0 ? (count - 1) * 1000 / span : 0, still, held,
        ...classifyImu(held, samples),
      };
    },
  };
}

function classifyImu(held: readonly (Stats | undefined)[], samples: readonly Sample[][]):
  { reading: ImuReading; calibration?: ImuCalibration } {
  if (held.some(s => !s || s.count < 2)) return { reading: 'unknown' };
  const [still, up, down, left, right, tiltLeft, tiltRight] = held as Stats[];
  const neutral = still.mean;
  const noise = length(still.jitter);
  const gravity = length(neutral);
  const inGravityRange = gravityMagnitude(gravity);
  const pitch = sub(up.mean, down.mean);
  const roll = sub(tiltRight.mean, tiltLeft.mean);
  const yaw = sub(right.mean, left.mean);
  const stable = (a: Stats, b: Stats, span: number) =>
    Math.max(noise, length(a.jitter), length(b.jitter)) < span * 0.15;
  const pitchLength = length(pitch);
  const rollLength = length(roll);
  if (inGravityRange && held.every(s => Math.abs(length(s!.mean) - gravity) <= gravity * 0.12)
    && pitchLength > gravity * 0.18 && rollLength > gravity * 0.18
    && stable(up, down, pitchLength) && stable(tiltLeft, tiltRight, rollLength)
    && length(yaw) < Math.min(pitchLength, rollLength) * 0.4
    && Math.abs(dot(unit(pitch), unit(roll))) < 0.4
    && Math.abs(dot(unit(pitch), unit(neutral))) < 0.4 && Math.abs(dot(unit(roll), unit(neutral))) < 0.4) {
    return { reading: 'gravity', calibration: { kind: 'gravity', pitch: unit(pitch), roll: unit(roll), magnitude: gravity } };
  }
  const pair = (a: Stats, b: Stats, delta: ImuVector): Direction | undefined => {
    const axis = axes.reduce((best, i) => Math.abs(delta[i]) > Math.abs(delta[best]) ? i : best);
    const span = delta[axis] / 2;
    const da = a.mean[axis] - neutral[axis], db = b.mean[axis] - neutral[axis];
    if (!span || da * db >= 0 || Math.min(Math.abs(da), Math.abs(db)) < Math.abs(span) * 0.25
      || Math.abs(delta[axis]) < length(delta) * 0.85 || !stable(a, b, Math.abs(span))) return;
    return { axis, span };
  };
  const p = pair(up, down, pitch), y = pair(right, left, yaw), r = pair(tiltRight, tiltLeft, roll);
  if (p && y && r && new Set([p.axis, y.axis, r.axis]).size === 3) {
    return { reading: 'angles', calibration: { kind: 'angles', pitch: p, yaw: y, roll: r } };
  }
  const transients = samples.slice(1).filter((step, i) => {
    const steady = held[i + 1]!;
    const threshold = Math.max(length(sub(steady.mean, neutral)) * 5, length(steady.jitter) * 5, noise * 8, 1e-6);
    return step.filter(s => length(sub(s.value, neutral)) > threshold).length >= 2;
  });
  return { reading: !inGravityRange && transients.length >= 4 ? 'rates' : 'unknown' };
}

export function createImuMotion(calibration: ImuCalibration) {
  let neutral: ImuVector | undefined;
  let filtered: ImuVector | undefined;
  let first = 0, previous = 0, stableSince = 0, painted = -Infinity;
  let candidate = IMU_CENTER;
  let output = IMU_CENTER;
  return (time: number, value: ImuVector): MotionOffset | undefined => {
    if (filtered && time <= previous) return;
    if (calibration.kind === 'gravity' && Math.abs(length(value) - calibration.magnitude) > calibration.magnitude * 0.18) {
      // A translation changes the magnitude. Restart the settle interval on the next valid sample.
      stableSince = time;
      return;
    }
    if (!filtered) first = time;
    const gain = 1 - Math.exp(-(time - previous) / 110);
    filtered = filtered ? vec(i => filtered![i] + gain * (value[i] - filtered![i])) : value;
    if (time - previous > IMU_STREAM_GAP_MS) stableSince = time;
    previous = time;
    if (!neutral) {
      if (time - first >= IMU_SETTLE_MS) {
        neutral = filtered;
        stableSince = time;
      }
      return;
    }
    const delta = sub(filtered, neutral);
    const gravityRad = (direction: ImuVector) =>
      Math.atan2(dot(filtered!, direction), dot(filtered!, unit(neutral!)))
      - Math.atan2(dot(neutral!, direction), length(neutral!));
    const pitch = calibration.kind === 'gravity' ? gravityRad(calibration.pitch) / (Math.PI / 9)
      : delta[calibration.pitch.axis] / calibration.pitch.span;
    const horizontal = calibration.kind === 'gravity' ? gravityRad(calibration.roll) / (Math.PI / 9)
      : delta[calibration.yaw.axis] / calibration.yaw.span;
    const rollRaw = calibration.kind === 'gravity' ? (gravityRad(calibration.roll) * 180) / Math.PI
      : (delta[calibration.roll.axis] / calibration.roll.span) * IMU_MAX_ROLL_DEG;
    const pixel = (amount: number, cap: number) => Math.abs(amount) < 0.08 ? 0 : Math.round(clamp(amount * cap, cap));
    const roll = Math.abs(rollRaw) < 2 ? 0 : Math.round(clamp(rollRaw, IMU_MAX_ROLL_DEG));
    const next: MotionOffset = { x: pixel(horizontal, 12), y: pixel(pitch, 8), roll };
    if (Math.abs(next.x - candidate.x) > 1 || Math.abs(next.y - candidate.y) > 1
      || Math.abs(roll - (candidate.roll ?? 0)) > 1) {
      stableSince = time;
      candidate = next;
    }
    const centered = next.x === 0 && next.y === 0 && roll === 0;
    const distance = Math.max(
      Math.abs(next.x - output.x),
      Math.abs(next.y - output.y),
      Math.abs(roll - (output.roll ?? 0)),
    );
    if (time - stableSince < IMU_SETTLE_MS || time - painted < IMU_REPAINT_MS
      || distance < (centered ? 1 : 2)) return;
    painted = time;
    return output = centered ? IMU_CENTER : next;
  };
}

// The SDK has one IMU switch. Serialize commands so a late enable cannot outlive a stop or a new owner.
export function createImuControl<P>(control: (on: boolean, pace?: P) => Promise<boolean | void>) {
  let pending = Promise.resolve();
  return (pace?: P) => {
    const result = pending.then(() => control(pace !== undefined, pace));
    pending = result.then(() => undefined, () => undefined);
    return result;
  };
}

type ImuStreamStatus = 'waiting' | 'refused' | 'noReports' | 'active';
export type ImuHudStatus = ImuStreamStatus | 'off' | 'style' | 'paused';
export type ImuHudDebug = { samples: number; enabled?: boolean; offset: MotionOffset };

export function imuHudAvailability(on: boolean, sodiumHaze: boolean, visibleHud: boolean): ImuHudStatus | undefined {
  if (!on) return 'off';
  if (!sodiumHaze) return 'style';
  if (!visibleHud) return 'paused';
}

// The report deadline starts with the request, so an unresponsive SDK call also gets a visible status.
export function createImuHudStream(calibration: ImuCalibration, onStatus: (status: ImuStreamStatus) => void,
  offset: (value: MotionOffset) => void) {
  let enabled: boolean | undefined;
  let samples = 0;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let move = createImuMotion(calibration);
  const expectReports = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      move = createImuMotion(calibration);
      onStatus('noReports');
      offset(IMU_CENTER);
    }, IMU_STREAM_GAP_MS);
  };
  onStatus('waiting');
  expectReports();
  return {
    debug: () => ({ samples, enabled }),
    result(ok: boolean | void) {
      if (stopped || samples > 0) return;
      if (typeof ok === 'boolean') enabled = ok;
      if (ok === false) {
        clearTimeout(timer);
        onStatus('refused');
        offset(IMU_CENTER);
      }
    },
    sample(time: number, value: ImuVector) {
      // SDK 0.0.16 maps a missing host acknowledgement to false. Reports on the mounted HUD
      // are stronger evidence that reporting is enabled.
      if (stopped) return;
      enabled = true;
      samples++;
      onStatus('active');
      expectReports();
      const next = move(time, value);
      if (next) offset(next);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
