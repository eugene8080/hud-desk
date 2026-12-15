import {
  ImuReportPace, RebuildPageContainer, TextContainerProperty, TextContainerUpgrade, type EvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import { createImuProbe, IMU_STEPS, IMU_TARGET_DEG, type ImuCalibration, type ImuStep, type ImuVector } from './imu';
import { t, type Key } from './i18n';

const prompts: Record<ImuStep, Key> = {
  still: 'imuStill', neutral: 'imuNeutral', up: 'imuUp', down: 'imuDown', tiltLeft: 'imuTiltLeft', tiltRight: 'imuTiltRight',
};
export const IMU_PACES = [
  ImuReportPace.P100, ImuReportPace.P200, ImuReportPace.P300, ImuReportPace.P400, ImuReportPace.P500,
  ImuReportPace.P600, ImuReportPace.P700, ImuReportPace.P800, ImuReportPace.P900, ImuReportPace.P1000,
] as const;
const compact = (v?: ImuVector, digits = 3) => v ? v.map(n => n.toFixed(digits)).join(' / ') : '—';
const line = { containerID: 2, containerName: 'imu-line' };
const native = (content: string, yPosition: number, height: number, isEventCapture = 0) =>
  new TextContainerProperty({
    ...(isEventCapture ? { containerID: 1, containerName: 'imu-input' } : line),
    xPosition: 0, yPosition, width: 576, height, content, isEventCapture, paddingLength: 8, textColor: 4,
  });
type Platform = Pick<EvenAppBridge, 'rebuildPageContainer' | 'textContainerUpgrade'>;
type Gui = ReturnType<typeof mountHeadMotionTest>;

export function mountHeadMotionTest(doc: Document, toggle: (pace: ImuReportPace) => void, initialPace = IMU_PACES[0] as ImuReportPace) {
  const root = doc.getElementById('imu-test');
  if (!root) return;
  const pace = root.querySelector<HTMLSelectElement>('#imu-pace')!;
  const button = root.querySelector<HTMLButtonElement>('#imu-run')!;
  const results = root.querySelector<HTMLElement>('#imu-test-results')!;
  const status = root.querySelector<HTMLElement>('#imu-status')!;
  const live = root.querySelector<HTMLElement>('#imu-live')!;
  const summary = root.querySelector<HTMLTextAreaElement>('#imu-summary')!;
  const reveal = root.querySelector<HTMLButtonElement>('#imu-reveal')!;
  const copy = root.querySelector<HTMLButtonElement>('#imu-copy')!;
  const feedback = root.querySelector<HTMLElement>('#imu-copy-status')!;
  for (const n of IMU_PACES) {
    const option = doc.createElement('option');
    option.value = option.textContent = String(n);
    option.selected = n === initialPace;
    pace.append(option);
  }
  button.addEventListener('click', () => toggle(IMU_PACES.find(p => p === Number(pace.value)) ?? IMU_PACES[0]));
  reveal.addEventListener('click', () => {
    summary.hidden = copy.hidden = !summary.hidden;
    reveal.setAttribute('aria-expanded', String(!summary.hidden));
  });
  copy.addEventListener('click', async () => {
    feedback.hidden = false;
    try {
      await navigator.clipboard.writeText(summary.value);
      feedback.textContent = t('batteryLogCopied');
    } catch {
      summary.focus();
      summary.select();
      feedback.textContent = t('batteryLogSelected');
    }
  });
  function running(on: boolean) {
    const key = on ? 'imuStop' : 'imuRun';
    button.dataset.i18n = key;
    button.textContent = t(key);
    pace.disabled = on;
  }
  return {
    status(message: string) { results.hidden = false; status.textContent = message; },
    start() {
      results.hidden = false;
      running(true);
      status.textContent = t('imuPreparing');
      live.textContent = '';
      summary.value = feedback.textContent = '';
      feedback.hidden = true;
      summary.hidden = reveal.hidden = copy.hidden = true;
      reveal.setAttribute('aria-expanded', 'false');
    },
    update(message: string, numbers: string) {
      status.textContent = message;
      live.textContent = numbers;
    },
    end(message: string, report?: string) {
      running(false);
      status.textContent = message;
      if (report) {
        summary.value = report;
        reveal.hidden = false;
      }
    },
  };
}

export function createHeadMotionTest(gui: NonNullable<Gui>, platform: Platform,
  control: (pace?: ImuReportPace) => Promise<boolean | void>, pace: ImuReportPace,
  ended: (calibration?: ImuCalibration) => void) {
  let stopped = false, enabling = false, writing = false;
  let previousLine = '';
  let timer: ReturnType<typeof setInterval> | undefined;
  let start = 0;
  let probe: ReturnType<typeof createImuProbe> | undefined;
  let refused = false;

  function stop(message = t('imuStopped'), report?: string) {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    if (enabling) void control().catch(() => undefined);
    gui.end(message, report);
  }
  function finish(message: string, report?: string, calibration?: ImuCalibration) {
    stop(message, report);
    ended(calibration);
  }
  function tick() {
    if (stopped || !probe) return;
    const now = performance.now();
    const { step, angle, seconds } = probe.advance(now);
    const snap = probe.snapshot();
    const { count, latest, hz, still } = snap;
    const numbers = `X / Y / Z  ${compact(latest)}\n${hz.toFixed(1)} Hz  ·  n=${count}`;
    const stillLines = still ? [
      `${t('imuMin')}  ${compact(still.min)}`,
      `${t('imuMax')}  ${compact(still.max)}`,
      `${t('imuJitter')}  ${compact(still.jitter)}`,
    ] : [];
    if (step >= IMU_STEPS.length || (!count && now - start >= 3600)) {
      const message = !count ? t(refused ? 'imuRejected' : 'imuNoEvents')
        : t(snap.neutralDrift ? 'imuDrift' : snap.calibration ? 'imuGravity' : 'imuUnknown');
      gui.update(message, [numbers, ...stillLines].join('\n'));
      const calibration = snap.calibration;
      const steps = snap.held.map((s, i) => {
        const delta = i % 2 ? snap.excursions?.[Math.floor(i / 2)] : undefined;
        const drift = snap.neutralDrift?.find(d => d.step === i);
        return `${i + 1}. ${t(prompts[IMU_STEPS[i]], IMU_TARGET_DEG)}  ${compact(s?.mean)}  n=${s?.count ?? 0}`
          + (delta ? `  Δ ${compact(delta)}` : '') + (drift ? `  ⚠ ${drift.degrees.toFixed(1)}°` : '');
      });
      const report = [
        `${t('imuTitle')}  P${pace}`, numbers, message, ...stillLines,
        `${t('imuNeutralMean')}  ${compact(snap.neutral)}`,
        ...(calibration ? [`|g| ≈ ${calibration.magnitude.toFixed(3)}`] : []),
        'X / Y / Z', ...steps,
      ].join('\n');
      finish(message, report, snap.calibration);
      return;
    }
    const target = step % 2 ? IMU_TARGET_DEG : 0;
    const prompt = `${step + 1}/${IMU_STEPS.length}  ${t(prompts[IMU_STEPS[step]], IMU_TARGET_DEG)}`;
    const filled = Math.round(10 * Math.min(1, Math.max(0, target ? angle / target : 1 - angle / IMU_TARGET_DEG)));
    const progress = `${Math.round(angle)}° / ${target}°  [${'#'.repeat(filled)}${'-'.repeat(10 - filled)}]`;
    gui.update(`${prompt}  ·  ${seconds}s`, [progress, numbers, ...stillLines].join('\n'));
    const content = `${prompt}\n${progress}\n${numbers}`;
    if (writing || content === previousLine) return;
    writing = true;
    previousLine = content;
    void platform.textContainerUpgrade(new TextContainerUpgrade({ ...line, content, textColor: 4 }))
      .catch(() => undefined).finally(() => { writing = false; });
  }
  return {
    stop,
    sample(time: number, value: ImuVector) { probe?.add(time, value); },
    async start() {
      gui.start();
      try {
        const shown = await platform.rebuildPageContainer(new RebuildPageContainer({
          containerTotalNum: 2,
          textObject: [native(' ', 0, 288, 1), native(t('imuPreparing'), 28, 174)],
        }));
        if (stopped) return;
        if (!shown) { finish(t('imuUnavailable')); return; }
        start = performance.now();
        probe = createImuProbe(start);
        enabling = true;
        // Reports can arrive before the host acknowledges start. Give them the same deadline when it rejects.
        void control(pace).then(result => { refused = result === false; }, () => { refused = true; });
        tick();
        timer = setInterval(tick, 250);
      } catch {
        if (!stopped) finish(t('imuUnavailable'));
      }
    },
  };
}
