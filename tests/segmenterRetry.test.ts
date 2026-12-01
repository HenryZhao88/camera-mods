import { expect, it, vi } from 'vitest';
import { FilesetResolver } from '@mediapipe/tasks-vision';
import { PersonSegmenter } from '../src/segmenter';
import { Camera } from '../src/camera';
it('retries a failed segmentation load on the next cast', async () => {
  const resolve = vi.spyOn(FilesetResolver, 'forVisionTasks').mockRejectedValue(new Error('offline'));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const segmenter = new PersonSegmenter(new Camera());
  segmenter.ensureStarted();
  await vi.waitFor(() => expect(console.warn).toHaveBeenCalledOnce());
  segmenter.stop();
  segmenter.ensureStarted();
  expect(resolve).toHaveBeenCalledTimes(2);
});
