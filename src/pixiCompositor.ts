import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { ScreenShake } from './fx/shake';
import { TransientFx } from './fx/transients';
import { buildFxTextures, type FxTextures } from './fx/proceduralTextures';
import { buildFilterRig, type FilterRig, type ScreenFilter } from './filters';
import { drawHandSkeleton } from './overlay';
import { EffectDriver } from './effects/effectDriver';
import type { Camera } from './camera';
import type { HandTracker } from './handTracker';
import type { FaceTracker } from './faceTracker';
import type { GestureEngine } from './gesture/gestureEngine';
import type { Effect, EffectStage, FaceResult, HandResult, RenderContext } from './types';

export interface CompositorHooks {
  onFrame?: (
    hand: HandResult | null,
    fired: string[],
    active: Set<string>,
  ) => void;
  onHands?: (hands: HandResult[]) => void; // every frame, all tracked hands
}

// WebGL compositor: mirrored video sprite + effect layers + shake + transient
// shader FX + the selected screen-filter rig. Created ONCE and reused across
// start/stop cycles (a Pixi Application must not be re-created per start).
export class PixiCompositor {
  showLandmarks = false;
  trackFace = false;

  private app = new Application();
  private root = new Container();      // gets the screen-filter rig (final grade)
  private world = new Container();     // shaken; video + effects + overlay
  private backdropLayer = new Container();
  private effectsLayer = new Container();
  private overlayGfx = new Graphics();
  private screenLayer = new Container(); // "on the lens": splats, flashes, dim grade
  private videoSprite: Sprite | null = null;

  private shake = new ScreenShake();
  private transients!: TransientFx;
  private textures!: FxTextures;

  private _screenFilter: ScreenFilter = 'none';
  private rig: FilterRig | null = null;
  private rigT = 0;

  private driver: EffectDriver;
  private raf = 0;
  private last = 0;
  private inited = false;

  constructor(
    private camera: Camera,
    private tracker: HandTracker,
    private faceTracker: FaceTracker,
    private engine: GestureEngine,
    private effects: Effect[],
    private hooks: CompositorHooks = {},
  ) {
    this.driver = new EffectDriver(effects);
  }

  // Must be awaited once before start(). Mounts the scene graph and inits effects.
  async init(canvas: HTMLCanvasElement): Promise<void> {
    if (this.inited) return;
    await this.app.init({
      canvas,
      width: 1280,
      height: 720,
      preference: 'webgl', // OBS browser-source safe; no WebGPU surprises
      antialias: true,
      background: '#000000',
      autoStart: false,
      sharedTicker: false,
    });
    this.app.ticker.stop(); // we drive rendering from our own rAF loop

    this.world.addChild(this.backdropLayer, this.effectsLayer, this.overlayGfx);
    this.root.addChild(this.world, this.screenLayer);
    this.app.stage.addChild(this.root);

    this.textures = buildFxTextures();
    this.transients = new TransientFx(this.world, this.screenLayer);

    const stage: EffectStage = {
      world: this.world,
      backdrop: this.backdropLayer,
      effects: this.effectsLayer,
      screen: this.screenLayer,
      fx: { shake: this.shake, transients: this.transients, textures: this.textures },
    };
    for (const e of this.effects) e.init(stage);

    this.applyFilter();
    this.inited = true;
  }

  get screenFilter(): ScreenFilter { return this._screenFilter; }
  set screenFilter(id: ScreenFilter) {
    this._screenFilter = id;
    if (this.inited) this.applyFilter();
  }

  private applyFilter(): void {
    this.rig?.destroy();
    this.rig = buildFilterRig(this._screenFilter);
    this.root.filters = this.rig ? this.rig.filters : [];
    this.rigT = 0;
  }

  start(): void {
    if (!this.inited) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.engine.reset();
  }

  resetEffects(): void {
    this.driver.reset();
    this.transients.clear();
    this.shake.reset();
    for (const effect of this.effects) effect.reset?.();
  }

  private frame(now: number): void {
    if (!this.inited) return;
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;

    const w = this.camera.width, h = this.camera.height;
    if (!w || !h || this.camera.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    if (this.app.renderer.width !== w || this.app.renderer.height !== h) {
      this.app.renderer.resize(w, h);
    }

    // Keep ownership of the camera element. Destroying a Pixi VideoSource
    // pauses and reloads that element, even when its MediaStream is still live.
    if (!this.videoSprite) {
      const tex = Texture.from(this.camera.video, true); // skipCache: fresh per stream
      this.videoSprite = new Sprite(tex);
      this.videoSprite.scale.x = -1; // mirrored selfie view
      this.world.addChildAt(this.videoSprite, 0);
    } else {
      this.videoSprite.texture.source.resize(w, h);
    }
    this.videoSprite.x = w;
    // backstop refresh (VideoSource autoUpdate covers steady state; this helps after stream rebinds)
    this.videoSprite.texture.source.update();

    const hands = this.tracker.detect(this.camera.video, now);
    const hand = hands[0] ?? null;
    this.hooks.onHands?.(hands);

    let face: FaceResult | null = null;
    if (this.trackFace && this.faceTracker.ready) {
      face = this.faceTracker.detect(this.camera.video, now)[0] ?? null;
    }

    const ctx: RenderContext = { width: w, height: h, hand, hands, face, now };

    const result = this.engine.update(hands.map(hd => hd.landmarks), now);
    this.driver.apply(result.fired, result.active);
    this.hooks.onFrame?.(hand, result.fired, result.active);

    for (const e of this.effects) {
      const index = result.handIndices.get(e.id);
      e.update(dt, index === undefined ? ctx : { ...ctx, hand: hands[index] });
    }

    this.overlayGfx.clear();
    if (this.showLandmarks) {
      for (const hd of hands) drawHandSkeleton(this.overlayGfx, hd.landmarks, w, h);
    }

    this.shake.update(dt);
    const off = this.shake.offset();
    this.world.position.set(off.x, off.y);

    this.transients.setSize(w, h);
    this.transients.update(dt);

    this.rigT += dt;
    this.rig?.update(dt, this.rigT);

    this.app.renderer.render(this.app.stage);
  }
}
