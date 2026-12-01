/// <reference types="vite/client" />
import { beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
let Camera: typeof import('../src/camera').Camera;
let HandTracker: typeof import('../src/handTracker').HandTracker;
let PixiCompositor: typeof import('../src/pixiCompositor').PixiCompositor;

const startButton = () => document.querySelector<HTMLButtonElement>('#globals button')!;
const state = () => document.querySelector('#state')!.textContent;
beforeEach(async () => {
  vi.restoreAllMocks();
  vi.resetModules();
  ({ Camera } = await import('../src/camera'));
  ({ HandTracker } = await import('../src/handTracker'));
  ({ PixiCompositor } = await import('../src/pixiCompositor'));
  localStorage.clear();
  document.body.innerHTML = html.split('<body>')[1].split('</body>')[0];
  vi.spyOn(Camera.prototype, 'start').mockResolvedValue();
  vi.spyOn(Camera.prototype, 'stop').mockImplementation(() => {});
  vi.spyOn(HandTracker.prototype, 'init').mockResolvedValue();
  vi.spyOn(PixiCompositor.prototype, 'init').mockResolvedValue();
  vi.spyOn(PixiCompositor.prototype, 'start').mockImplementation(() => {});
  await import('../src/main');
});
it('serializes clicks while the camera is starting', async () => {
  startButton().click();
  startButton().click();
  await vi.waitFor(() => expect(state()).toBe('live'));
  expect(Camera.prototype.start).toHaveBeenCalledTimes(1);
});

it('releases the camera after model initialization fails and permits retry', async () => {
  vi.mocked(HandTracker.prototype.init).mockRejectedValueOnce(new Error('download failed'));
  startButton().click();
  await vi.waitFor(() => expect(state()).toBe('download failed'));
  expect(Camera.prototype.stop).toHaveBeenCalledOnce();
  startButton().click();
  await vi.waitFor(() => expect(state()).toBe('live'));
});

it('selects an imported recording without asking the user to record it again', async () => {
  const template = { kind: 'hand', effectId: 'pinch-draw', createdAt: 'today', handedness: 'Right',
    landmarks: Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 })) };
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, 'files', { value: [{ text: async () => JSON.stringify([template]) }] });
  input.dispatchEvent(new Event('change'));
  await vi.waitFor(() => expect(state()).toBe('gestures imported'));
  const select = document.querySelectorAll<HTMLSelectElement>('#cards .card select')[2];
  select.value = 'custom';
  select.dispatchEvent(new Event('change'));
  expect(document.querySelectorAll<HTMLSelectElement>('#cards .card select')[2].value).toBe('custom');
});
