/// <reference types="vite/client" />
import { afterEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { RecorderWizard, singlePoseFlow } from '../src/recorder';

afterEach(() => { vi.useRealTimers(); });
it('requires fresh tracking frames for each recording sample', async () => {
  vi.useFakeTimers();
  document.body.innerHTML = html.split('<body>')[1].split('</body>')[0];
  const recorder = new RecorderWizard();
  const recording = recorder.run(singlePoseFlow('draw', 'Draw'));
  const hand = { landmarks: Array.from({ length: 21 }, () => ({ x: 0, y: 1, z: 0 })), handedness: 'Right' as const };
  await vi.advanceTimersByTimeAsync(3100);
  recorder.feedHands([hand]);
  await vi.advanceTimersByTimeAsync(1200);
  expect(recorder.isOpen).toBe(true);
  recorder.cancel();
  await vi.advanceTimersByTimeAsync(1000);
  expect(await recording).toBeNull();
});
