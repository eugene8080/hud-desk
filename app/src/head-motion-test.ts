import {
  ImuReportPace, RebuildPageContainer, TextContainerProperty, TextContainerUpgrade, type EvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import { createImuProbe, IMU_STEP_MS, IMU_STEPS, type ImuCalibration, type ImuVector } from './imu';
import { t, type Key } from './i18n';

const prompts = ['imuStill', 'imuUp', 'imuDown', 'imuLeft', 'imuRight', 'imuTiltLeft', 'imuTiltRight'] as const;
const reading: Record<ReturnType<ReturnType<typeof createImuProbe>['snapshot']>['reading'], Key> = {
  angles: 'imuAngles', gravity: 'imuGravity', rates: 'imuRates', unknown: 'imuUnknown',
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

export function mountHeadMotionTest(doc: Document, toggle: (pace: ImuReportPace) => void) {
  const root = doc.getElementById('imu-test');
  if (!root) return;
  const pace = root.querySelector<HTMLSelectElement>('#imu-pace')!;
  const button = root.querySelector<HTMLButtonElement>('#imu-run')!;
  const status = root.querySelector<HTMLElement>('#imu-status')!;
  const live = root.querySelector<HTMLElement>('#imu-live')!;
  const summary = root.querySelector<HTMLTextAreaElement>('#imu-summary')!;
  const reveal = root.querySelector<HTMLButtonElement>('#imu-reveal')!;
  const copy = root.querySelector<HTMLButtonElement>('#imu-copy')!;
  const feedback = root.querySelector<HTMLElement>('#imu-copy-status')!;
  for (const n of IMU_PACES) {
    const option = doc.createElement('option');
    option.value = option.textContent = String(n);
    pace.append(option);
  }
  button.addEventListener('click', () => toggle(IMU_PACES.find(p => p === Number(pace.value)) ?? IMU_PACES[0]));
  reveal.addEventListener('click', () => {
    summary.hidden = copy.hidden = !summary.hidden;
    reveal.setAttribute('aria-expanded', String(!summary.hidden));
  });
  copy.addEventListener('click', async () => {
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
    status(message: string) { status.textContent = message; },
    start() {
      running(true);
      status.textContent = t('imuPreparing');
      live.textContent = '';
      summary.value = feedback.textContent = '';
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
    const step = probe.stepAt(now);
    const snap = probe.snapshot();
    const { count, latest, hz, still } = snap;
    const numbers = `X / Y / Z  ${compact(latest)}\n${hz.toFixed(1)} Hz  ·  n=${count}`;
    const stillLines = still ? [
      `${t('imuMin')}  ${compact(still.min)}`,
      `${t('imuMax')}  ${compact(still.max)}`,
      `${t('imuJitter')}  ${compact(still.jitter)}`,
    ] : [];
    if (step >= IMU_STEPS.length || (!count && now - start >= 3600)) {
      const message = count ? t(reading[snap.reading]) : t('imuNoEvents');
      gui.update(message, [numbers, ...stillLines].join('\n'));
      const calibration = snap.calibration;
      const positiveAxes = calibration?.kind === 'angles'
        ? ([[1, calibration.pitch], [4, calibration.yaw], [6, calibration.roll]] as const)
          .map(([step, { axis, span }]) => `${t(prompts[step])} → ${'XYZ'[axis]}${span > 0 ? '+' : '−'}`)
        : calibration?.kind === 'gravity' ? [`|g| ≈ ${calibration.magnitude.toFixed(3)}`] : [];
      const report = [
        `${t('imuTitle')}  P${pace}`, numbers, message, ...positiveAxes, ...stillLines,
        'X / Y / Z',
        ...snap.held.map((s, i) => `${t(prompts[i])}  ${compact(s?.mean)}  n=${s?.count ?? 0}`),
      ].join('\n');
      finish(message, report, snap.calibration);
      return;
    }
    const prompt = `${step + 1}/${IMU_STEPS.length}  ${t(prompts[step])}`;
    const seconds = Math.ceil(((step + 1) * IMU_STEP_MS - (now - start)) / 1000);
    gui.update(`${prompt}  ·  ${seconds}s`, [numbers, ...stillLines].join('\n'));
    const content = `${prompt}\n${numbers}`;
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
        enabling = true;
        if (await control(pace).catch(() => false) === false) {
          if (!stopped) finish(t('imuRejected'));
          return;
        }
        if (stopped) return;
        start = performance.now();
        probe = createImuProbe(start);
        tick();
        timer = setInterval(tick, 250);
      } catch {
        if (!stopped) finish(t('imuUnavailable'));
      }
    },
  };
}
