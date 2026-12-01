import { expect, it } from 'vitest';
import { PinchDraw } from '../src/effects/pinchDraw';
it('can keep drawing after clearing lines mid-pinch', () => {
  const draw = new PinchDraw();
  draw.start();
  draw.clear();
  const hand = { landmarks: Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 })), handedness: 'Left' as const };
  draw.update(0.02, { now: 20, width: 640, height: 480, hand, hands: [hand], face: null });
  expect(draw.isActive()).toBe(true);
});
