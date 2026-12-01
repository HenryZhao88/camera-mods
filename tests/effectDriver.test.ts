import { describe, it, expect } from 'vitest';
import { GestureEngine } from '../src/gesture/gestureEngine';
import { EffectDriver, type DriverEffect } from '../src/effects/effectDriver';

function fake(id: string, mode: DriverEffect['mode']) {
  const calls = { start: 0, stop: 0 };
  const effect: DriverEffect = {
    id, mode,
    start: () => { calls.start++; },
    stop: () => { calls.stop++; },
  };
  return { effect, calls };
}

describe('EffectDriver', () => {
  it('oneshot effects start only on fired', () => {
    const a = fake('boom', 'oneshot');
    const d = new EffectDriver([a.effect]);
    d.apply([], new Set());
    expect(a.calls.start).toBe(0);
    d.apply(['boom'], new Set(['boom']));
    expect(a.calls.start).toBe(1);
  });

  it('hold effects start on enter and stop on leave, once each', () => {
    const a = fake('hold', 'hold');
    const d = new EffectDriver([a.effect]);
    d.apply([], new Set(['hold'])); // enter
    d.apply([], new Set(['hold'])); // still held
    expect(a.calls.start).toBe(1);
    expect(a.calls.stop).toBe(0);
    d.apply([], new Set());          // leave
    expect(a.calls.stop).toBe(1);
  });

  it('toggle effects start on each fired', () => {
    const a = fake('toggle', 'toggle');
    const d = new EffectDriver([a.effect]);
    d.apply(['toggle'], new Set(['toggle']));
    d.apply([], new Set(['toggle']));        // held, no new fire
    d.apply(['toggle'], new Set(['toggle'])); // fired again (after cooldown)
    expect(a.calls.start).toBe(2);
  });
});

it('fires a one-shot only once per held pose, even after cooldown', () => {
  const { effect, calls } = fake('blast', 'oneshot');
  const driver = new EffectDriver([effect]);
  const engine = new GestureEngine([{ effectId: 'blast', test: () => true }], { repeatWhileHeld: false });
  const hand = [{ x: 0, y: 0, z: 0 }];
  const frame = (present: boolean, now: number) => {
    const result = engine.update(present ? hand : null, now);
    driver.apply(result.fired, result.active);
  };
  frame(true, 0);
  frame(true, 900);
  expect(calls.start).toBe(1);
  frame(false, 901);
  frame(true, 902);
  expect(calls.start).toBe(2);
});

it('forgets a held pose silently when the compositor resets every effect', () => {
  const { effect, calls } = fake('shield', 'hold');
  const driver = new EffectDriver([effect]);
  driver.apply([], new Set(['shield']));
  driver.reset();
  driver.apply([], new Set(['shield']));
  expect(calls).toEqual({ start: 2, stop: 0 });
});
