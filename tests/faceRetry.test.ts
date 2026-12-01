import { expect, it, vi } from 'vitest';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { FaceTracker } from '../src/faceTracker';
it('shares in-flight face initialization and retries after a failed download', async () => {
  const resolve = vi.spyOn(FilesetResolver, 'forVisionTasks')
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ wasmLoaderPath: '', wasmBinaryPath: '' });
  vi.spyOn(FaceLandmarker, 'createFromOptions').mockResolvedValue({} as FaceLandmarker);
  const tracker = new FaceTracker();
  await expect(tracker.init()).rejects.toThrow('offline');
  await Promise.all([tracker.init(), tracker.init()]);
  expect(resolve).toHaveBeenCalledTimes(2);
  expect(tracker.ready).toBe(true);
});

it('loads WebAssembly from the same release as the JavaScript runtime', async () => {
  const resolve = vi.spyOn(FilesetResolver, 'forVisionTasks').mockResolvedValue({ wasmLoaderPath: '', wasmBinaryPath: '' });
  vi.spyOn(FaceLandmarker, 'createFromOptions').mockResolvedValue({} as FaceLandmarker);
  const { version } = await import('../node_modules/@mediapipe/tasks-vision/package.json');
  await new FaceTracker().init();
  expect(resolve).toHaveBeenLastCalledWith(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}/wasm`);
});
