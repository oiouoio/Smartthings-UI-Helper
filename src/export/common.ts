import type { AttrOverride, AttributeDef } from '../model/types';

/** 프로필 덮어쓰기를 적용한 속성 */
export function effectiveAttr(a: AttributeDef, o?: AttrOverride): AttributeDef {
  if (!o) return a;
  const out: AttributeDef = { ...a };
  if (o.min !== undefined) out.min = o.min;
  if (o.max !== undefined) out.max = o.max;
  if (o.step !== undefined) out.step = o.step;
  if (o.enabledValues && a.enum) out.enum = a.enum.filter((e) => o.enabledValues!.includes(e.key));
  return out;
}

/**
 * 덮어쓰기 → SmartThings config.values 항목.
 * 같은 배열을 프로필 config.values와 device-config values에 함께 쓴다.
 */
export function overrideValues(attrs: AttributeDef[], overrides: Record<string, AttrOverride>): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const a of attrs) {
    const o = overrides[a.name];
    if (!o) continue;
    if (a.type !== 'string' && (o.min !== undefined || o.max !== undefined)) {
      const v: Record<string, unknown> = { key: `${a.name}.value`, range: [o.min ?? a.min ?? 0, o.max ?? a.max ?? 100] };
      if (o.step !== undefined) v.step = o.step;
      out.push(v);
    } else if (a.type !== 'string' && o.step !== undefined) {
      out.push({ key: `${a.name}.value`, step: o.step });
    }
    if (a.enum && o.enabledValues) {
      out.push({ key: `${a.name}.value`, enabledValues: o.enabledValues });
      if (a.setter) out.push({ key: a.setter, enabledValues: o.enabledValues });
    }
  }
  return out;
}

export function safeFileName(s: string): string {
  return s.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'profile';
}
