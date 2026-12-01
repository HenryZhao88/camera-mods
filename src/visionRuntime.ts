import { dependencies } from '../package.json';

// The JS bindings and native WASM graph must come from the same release.
export const WASM_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${dependencies['@mediapipe/tasks-vision']}/wasm`;
