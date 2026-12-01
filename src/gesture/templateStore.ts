import type { GestureTemplate } from '../types';

const V1_KEY = 'cammods.templates';
const KEY = 'cammods.templates.v2';

function validHand(points: unknown): boolean {
  return Array.isArray(points) && points.length === 21 && points.every(p =>
    p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
}

function upgrade(entry: Record<string, unknown>): GestureTemplate {
  if (!entry || typeof entry !== 'object' || typeof entry.effectId !== 'string' || !entry.effectId) {
    throw new Error('invalid gesture template');
  }
  const kind = entry.kind ?? 'hand';
  let valid: boolean;
  switch (kind) {
    case 'hand':
      valid = validHand(entry.landmarks);
      break;
    case 'two-hand':
      valid = validHand(entry.left) && validHand(entry.right)
        && typeof entry.span === 'number' && Number.isFinite(entry.span) && entry.span >= 0;
      break;
    case 'stages':
      valid = Array.isArray(entry.stages) && entry.stages.length === 2 && entry.stages.every(validHand);
      break;
    default:
      throw new Error(`unknown template kind: ${String(kind)}`);
  }
  if (!valid) throw new Error(`invalid gesture data for ${entry.effectId}`);
  return { ...entry, kind } as GestureTemplate;
}

// Recover usable recordings independently when an older store contains a bad record.
function readStored(raw: string): GestureTemplate[] {
  const entries = JSON.parse(raw);
  if (!Array.isArray(entries)) return [];
  return entries.flatMap(entry => {
    try { return [upgrade(entry)]; } catch { return []; }
  });
}

function write(all: GestureTemplate[]): void {
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function loadTemplates(): GestureTemplate[] {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try {
      return readStored(raw);
    } catch {
      return [];
    }
  }
  // one-time migration from the v1 (kindless, one-hand-only) store
  const v1 = localStorage.getItem(V1_KEY);
  if (!v1) return [];
  try {
    const migrated = readStored(v1);
    write(migrated);
    localStorage.removeItem(V1_KEY);
    return migrated;
  } catch {
    return [];
  }
}

export function saveTemplate(t: GestureTemplate): void {
  const all = loadTemplates().filter(x => x.effectId !== t.effectId);
  all.push(t);
  write(all);
}

export function removeTemplate(effectId: string): void {
  write(loadTemplates().filter(x => x.effectId !== effectId));
}

export function clearTemplates(): void {
  localStorage.removeItem(KEY);
  localStorage.removeItem(V1_KEY);
}

export function exportTemplates(): string {
  return JSON.stringify(loadTemplates(), null, 2);
}

export function importTemplates(json: string): GestureTemplate[] {
  const parsed = JSON.parse(json);
  if (!Array.isArray(parsed)) throw new Error('invalid templates file');
  const upgraded = parsed.map(upgrade);
  write(upgraded);
  return upgraded;
}
