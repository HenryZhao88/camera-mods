import { Filter, GlProgram, type Texture } from 'pixi.js';

// Default Pixi v8 filter vertex (same as pixi-filters' default2): outputs
// vTextureCoord in input-texture units and binds the global filter uniforms.
const vertex = `in vec2 aPosition;
out vec2 vTextureCoord;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition( void )
{
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;

    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord( void )
{
    return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void)
{
    gl_Position = filterVertexPosition();
    vTextureCoord = filterTextureCoord();
}
`;

// Noise-threshold ink dissolve: reveal where fractal-noise-displaced distance
// from the cast origin falls below a sweeping threshold. The advancing front
// gets a dark "wet ink" rim. progress 0 = nothing, 1 = fully revealed;
// run it backwards for the collapse (ink retreats into the origin).
const fragment = `precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uNoiseTexture;
uniform float uProgress;
uniform vec2 uOrigin;      // normalized frame coords (0..1)
uniform float uAspect;     // frame width / height
uniform float uNoiseTiles; // noise repetitions across the frame height

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;

void main(void)
{
    vec4 c = texture(uTexture, vTextureCoord);

    // true 0..1 coords over the filtered frame (input textures are padded)
    vec2 frameUV = vTextureCoord * uInputSize.xy / uOutputFrame.zw;

    vec2 d = frameUV - uOrigin;
    d.x *= uAspect; // isotropic distance in height-units
    float dist = length(d);

    // two noise reads at different scales: large billows + fine wicking detail
    vec2 nUV = frameUV * vec2(uAspect, 1.0) * uNoiseTiles;
    float n1 = texture(uNoiseTexture, nUV).r;
    float n2 = texture(uNoiseTexture, nUV * 3.7 + 17.31).r;
    float noise = n1 * 0.72 + n2 * 0.28;

    float m = dist + (noise - 0.47) * 0.85;

    // threshold sweeps past every reachable m value across progress 0..1
    // (max ~2.49 for a corner cast + peak noise — 2.65 guarantees full cover)
    float th = mix(-0.55, 2.65, uProgress);

    float a = 1.0 - smoothstep(th - 0.045, th + 0.045, m);

    // wet-ink rim just inside the advancing front
    float rim = smoothstep(th - 0.16, th - 0.03, m) * a;
    vec3 rgb = mix(c.rgb, vec3(0.045, 0.002, 0.012) * c.a, rim * 0.85);

    finalColor = vec4(rgb * a, c.a * a);
}
`;

export interface InkDissolve {
  filter: Filter;
  setProgress(p: number): void;
  setOrigin(x: number, y: number): void; // normalized frame coords
  setAspect(a: number): void;
}

export function createInkDissolveFilter(noise: Texture): InkDissolve {
  // mirror-repeat hides the (non-tileable) noise canvas seams
  noise.source.style.addressMode = 'mirror-repeat';

  const filter = new Filter({
    glProgram: GlProgram.from({ vertex, fragment, name: 'ink-dissolve-filter' }),
    resources: {
      inkUniforms: {
        uProgress: { value: 0, type: 'f32' },
        uOrigin: { value: { x: 0.5, y: 0.5 }, type: 'vec2<f32>' },
        uAspect: { value: 16 / 9, type: 'f32' },
        uNoiseTiles: { value: 2.2, type: 'f32' },
      },
      uNoiseTexture: noise.source,
    },
  });

  const u = filter.resources.inkUniforms.uniforms as {
    uProgress: number;
    uOrigin: { x: number; y: number };
    uAspect: number;
    uNoiseTiles: number;
  };

  return {
    filter,
    setProgress: p => { u.uProgress = p; },
    setOrigin: (x, y) => { u.uOrigin.x = x; u.uOrigin.y = y; },
    setAspect: a => { u.uAspect = a; },
  };
}
