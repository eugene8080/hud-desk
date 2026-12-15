import type { ImuReportPace } from '@evenrealities/even_hub_sdk';

export const IMU_STEPS = ['still', 'up', 'neutral', 'down', 'neutral', 'tiltLeft', 'neutral', 'tiltRight', 'neutral'] as const;
export const IMU_STEP_MS = 2500;
export const IMU_POSE_TIMEOUT_MS = 5000;
export const IMU_TARGET_DEG = 30;
export const IMU_NEUTRAL_DRIFT_DEG = 8;
export const IMU_SETTLE_MS = 400;
export const IMU_REPAINT_MS = 600;
export const IMU_STREAM_GAP_MS = 2000;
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
export type ImuConfig = { calibration: ImuCalibration; pace: ImuReportPace; calibratedAt?: number };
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
const cross = (a: ImuVector, b: ImuVector): ImuVector =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: ImuVector) => vec(i => a[i] / length(a));
const clamp = (a: number, cap: number) => Math.max(-cap, Math.min(cap, a));
const degrees = (rad: number) => rad * 180 / Math.PI;
const wrapAngle = (angle: number) => ((angle + 180) % 360 + 360) % 360 - 180;
const separation = (a: ImuVector, b: ImuVector) => degrees(Math.atan2(length(cross(a, b)), dot(a, b)));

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
  const calibratedAt = finite(parsed.calibratedAt) && parsed.calibratedAt > 0 && parsed.calibratedAt <= 8.64e15
    ? parsed.calibratedAt : undefined;
  const timestamp = calibratedAt === undefined ? {} : { calibratedAt };
  if (kind === 'gravity' && unitVector(pitch) && unitVector(roll) && Math.abs(dot(pitch, roll)) < 0.4
    && finite(magnitude) && gravityMagnitude(magnitude)) {
    return { pace: pace as ImuReportPace, calibration: { kind, pitch, roll, magnitude }, ...timestamp };
  }
  if (kind === 'angles' && direction(pitch) && direction(yaw) && direction(roll)
    && new Set([pitch.axis, yaw.axis, roll.axis]).size === 3) {
    return { pace: pace as ImuReportPace, calibration: { kind, pitch, yaw, roll }, ...timestamp };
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
  const held: (Stats | undefined)[] = IMU_STEPS.map(() => undefined);
  let first: Sample | undefined;
  let latest: Sample | undefined;
  let count = 0;
  let step = 0, stepStart = start, angle = 0;
  let inBandSince: number | undefined;
  const recent = (bucket: readonly Sample[], now: number) => bucket.filter(s => s.time > now - 1200);
  return {
    add(time: number, value: ImuVector) {
      if (latest && time < latest.time) return;
      const bucket = samples[step];
      if (!bucket) return;
      latest = { time, value };
      first ??= latest;
      count++;
      bucket.push(latest);
      const neutral = held[step - (step % 2 ? 1 : 2)]?.mean ?? held[0]?.mean ?? first.value;
      angle = separation(value, neutral);
      const validGravity = gravityMagnitude(length(value));
      const inBand = validGravity && (step % 2 ? angle >= 20 && angle <= 40 : angle <= 5);
      if (inBand) inBandSince ??= time;
      else inBandSince = undefined;
    },
    advance(now: number) {
      const bucket = samples[step];
      if (bucket && (now - stepStart >= IMU_POSE_TIMEOUT_MS || (now - stepStart >= IMU_STEP_MS
        && inBandSince !== undefined && latest && latest.time - inBandSince >= 1000))) {
        held[step] = stats(recent(bucket, now));
        step++;
        stepStart = now;
        inBandSince = undefined;
      }
      return { step, angle, seconds: Math.ceil(Math.max(0, IMU_POSE_TIMEOUT_MS - (now - stepStart)) / 1000) };
    },
    snapshot() {
      const span = latest && first ? latest.time - first.time : 0;
      const still = stats(samples[0]);
      return {
        count, latest: latest?.value, hz: span > 0 ? (count - 1) * 1000 / span : 0, still, held,
        ...calibrateImu(held),
      };
    },
  };
}

function calibrateImu(held: readonly (Stats | undefined)[]): {
  calibration?: Extract<ImuCalibration, { kind: 'gravity' }>;
  neutral?: ImuVector;
  neutralDrift?: readonly { step: number; degrees: number }[];
  excursions?: readonly ImuVector[];
} {
  if (held.some(s => !s || s.count < 2)) return {};
  const complete = held as readonly Stats[];
  const neutrals = complete.filter((_, i) => i % 2 === 0);
  // Weight each neutral hold equally even if some holds received fewer reports.
  const neutral = vec(i => neutrals.reduce((sum, s) => sum + s.mean[i], 0) / neutrals.length);
  const gravity = length(neutral);
  const excursions = complete.flatMap((s, i) => i % 2 ? [sub(s.mean, complete[i - 1].mean)] : []);
  const result = { neutral, excursions };
  if (!gravityMagnitude(gravity)) return result;
  const neutralDrift = neutrals.flatMap(({ mean }, i) => {
    // Compare each neutral against the other four so a single bad hold cannot hide in the average.
    const others = vec(axis => neutral[axis] * neutrals.length - mean[axis]);
    if (!length(mean) || !length(others)) return [];
    const drift = separation(mean, others);
    return drift >= IMU_NEUTRAL_DRIFT_DEG ? [{ step: i * 2, degrees: drift }] : [];
  });
  if (neutralDrift.length) return { ...result, neutralDrift };
  const [up, down, tiltLeft, tiltRight] = excursions;
  const pitch = sub(up, down);
  const roll = sub(tiltRight, tiltLeft);
  const pitchLength = length(pitch);
  const rollLength = length(roll);
  const opposed = (positive: ImuVector, negative: ImuVector, direction: ImuVector, span: number) =>
    dot(positive, unit(direction)) > span * 0.15 && dot(negative, unit(direction)) < -span * 0.15;
  if (complete.every(s => Math.abs(length(s.mean) - gravity) <= gravity * 0.12
      && length(s.jitter) < Math.min(pitchLength, rollLength) * 0.15)
    && pitchLength > gravity * 0.18 && rollLength > gravity * 0.18
    && opposed(up, down, pitch, pitchLength) && opposed(tiltRight, tiltLeft, roll, rollLength)
    && Math.abs(dot(unit(pitch), unit(roll))) < 0.4
    && Math.abs(dot(unit(pitch), unit(neutral))) < 0.4 && Math.abs(dot(unit(roll), unit(neutral))) < 0.4) {
    return { ...result, calibration: { kind: 'gravity', pitch: unit(pitch), roll: unit(roll), magnitude: gravity } };
  }
  return result;
}

export function createImuMotion(calibration: ImuCalibration) {
  let neutral: ImuVector | undefined;
  let filtered: ImuVector | undefined;
  let first = 0, previous = 0, stableSince = 0, painted = -Infinity;
  let candidate = IMU_CENTER;
  let output = IMU_CENTER;
  const pitchAxis = calibration.kind === 'gravity' ? calibration.pitch : undefined;
  const lateralAxis = calibration.kind === 'gravity'
    ? unit(sub(calibration.roll, vec(i => calibration.pitch[i] * dot(calibration.pitch, calibration.roll)))) : undefined;
  let verticalAxis: ImuVector | undefined;
  let attitude = { pitch: 0, roll: 0 };
  let neutralAttitude = attitude;
  function gravityAttitude(sample: ImuVector, previous: typeof attitude): typeof attitude {
    const x = dot(sample, pitchAxis!), y = dot(sample, lateralAxis!), z = dot(sample, verticalAxis!);
    const horizontal = Math.hypot(y, z);
    const pitch = degrees(Math.atan2(x, horizontal));
    const invertedPitch = degrees(Math.atan2(x, -horizontal));
    if (horizontal < length(sample) * 0.08) {
      // Roll is unobservable at the pole. Keep the last value and track pitch to the nearest branch.
      return { roll: previous.roll, pitch: Math.abs(wrapAngle(pitch - previous.pitch))
        <= Math.abs(wrapAngle(invertedPitch - previous.pitch)) ? pitch : invertedPitch };
    }
    const roll = degrees(Math.atan2(y, z));
    const invertedRoll = wrapAngle(roll + 180);
    const change = (p: number, r: number) =>
      Math.hypot(wrapAngle(p - previous.pitch), wrapAngle(r - previous.roll));
    // Gravity alone has two equivalent pitch/roll solutions. Follow the continuous branch.
    return change(invertedPitch, invertedRoll) < change(pitch, roll)
      ? { pitch: invertedPitch, roll: invertedRoll } : { pitch, roll };
  }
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
        if (pitchAxis && lateralAxis) {
          const vertical = cross(pitchAxis, lateralAxis);
          verticalAxis = dot(vertical, neutral) < 0 ? vec(i => -vertical[i]) : vertical;
          neutralAttitude = attitude = gravityAttitude(neutral, attitude);
        }
        stableSince = time;
      }
      return;
    }
    const delta = sub(filtered, neutral);
    if (calibration.kind === 'gravity') {
      if (length(filtered) < calibration.magnitude * 0.5) return;
      attitude = gravityAttitude(filtered, attitude);
    }
    const pitch = calibration.kind === 'gravity' ? wrapAngle(attitude.pitch - neutralAttitude.pitch) / 20
      : delta[calibration.pitch.axis] / calibration.pitch.span;
    const rollRaw = calibration.kind === 'gravity' ? wrapAngle(attitude.roll - neutralAttitude.roll)
      : wrapAngle(delta[calibration.roll.axis] / calibration.roll.span * 25);
    const pixel = (amount: number, cap: number) => Math.abs(amount) < 0.08 ? 0 : Math.round(clamp(amount * cap, cap));
    const roll = Math.abs(rollRaw) < 2 ? 0 : wrapAngle(Math.round(rollRaw));
    const next: MotionOffset = { x: 0, y: pixel(pitch, 8), roll };
    if (Math.abs(next.x - candidate.x) > 1 || Math.abs(next.y - candidate.y) > 1
      || Math.abs(wrapAngle(roll - (candidate.roll ?? 0))) > 1) {
      stableSince = time;
      candidate = next;
    }
    const centered = next.x === 0 && next.y === 0 && roll === 0;
    const distance = Math.max(
      Math.abs(next.x - output.x),
      Math.abs(next.y - output.y),
      Math.abs(wrapAngle(roll - (output.roll ?? 0))),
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

export function imuHudAvailability(on: boolean, motionStyle: boolean, visibleHud: boolean): ImuHudStatus | undefined {
  if (!on) return 'off';
  if (!motionStyle) return 'style';
  if (!visibleHud) return 'paused';
}

// The report deadline starts with the request, so an unresponsive SDK call also gets a visible status.
export type ImuHudStreamFactory = typeof createImuHudStream;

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
