import yaml from 'js-yaml';
import { CATEGORIES } from '../model/catalog';
import { CUSTOM_PREFIX, resolveCap } from '../model/custom';
import { newInstance, normalizeProject, uid } from '../model/store';
import type { AttrOverride, CapInstance, PreferenceDef, PrefType, Project } from '../model/types';

/** 프로젝트 JSON 또는 프로필 YAML을 읽어서 프로젝트로 만든다 */
export function importText(text: string, current: Project): Project {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    const p = JSON.parse(trimmed) as Project;
    if (!Array.isArray(p.components)) throw new Error('프로젝트 파일 형식이 아닙니다.');
    return normalizeProject(p);
  }
  return importProfile(trimmed, current);
}

interface RawCap {
  id: string;
  version?: number;
  config?: { values?: { key: string; range?: number[]; step?: number; enabledValues?: string[] }[] };
}
interface RawProfile {
  name?: string;
  components?: { id: string; label?: string; capabilities?: RawCap[]; categories?: { name: string }[] }[];
  metadata?: { deviceType?: string; ocfDeviceType?: string; mnmn?: string };
  preferences?: RawPref[];
}

interface RawPref {
  name?: string;
  title?: string;
  description?: string;
  required?: boolean;
  preferenceType?: string;
  preferenceId?: string;
  definition?: {
    minimum?: number;
    maximum?: number;
    options?: Record<string, string>;
    stringType?: 'text' | 'paragraph' | 'password';
    minLength?: number;
    maxLength?: number;
    default?: string | number | boolean;
  };
}

const PREF_TYPES: PrefType[] = ['integer', 'number', 'boolean', 'enumeration', 'string'];

function parsePreference(r: RawPref, i: number): PreferenceDef {
  const uidP = uid('pref');
  if (r.preferenceId) {
    return { uid: uidP, name: r.preferenceId, title: r.preferenceId, required: false, type: 'string', options: [], preferenceId: r.preferenceId };
  }
  const d = r.definition ?? {};
  const type = PREF_TYPES.includes(r.preferenceType as PrefType) ? (r.preferenceType as PrefType) : 'string';
  return {
    uid: uidP,
    name: r.name ?? `pref${i + 1}`,
    title: r.title ?? r.name ?? `Preference ${i + 1}`,
    description: r.description,
    required: !!r.required,
    type,
    min: d.minimum,
    max: d.maximum,
    options: Object.entries(d.options ?? {}).map(([key, label]) => ({ key, label: String(label) })),
    stringType: d.stringType,
    minLength: d.minLength,
    maxLength: d.maxLength,
    default: type === 'enumeration' && d.default !== undefined ? String(d.default) : d.default,
  };
}

/** 기존 profiles/*.yml 가져오기. 커스텀 capability 정의는 편집기에 있는 것과 이름이 맞으면 연결한다. */
export function importProfile(text: string, current: Project): Project {
  const raw = yaml.load(text) as RawProfile;
  if (!raw || !Array.isArray(raw.components)) throw new Error('profile YAML에 components가 없습니다.');

  const category = raw.components[0]?.categories?.[0]?.name ?? raw.metadata?.deviceType ?? 'Others';
  const p: Project = {
    ...current,
    name: raw.name ?? 'imported',
    category,
    ocfDeviceType: raw.metadata?.ocfDeviceType ?? CATEGORIES.find((c) => c.name === category)?.ocf ?? 'oic.wk.d',
    mnmn: raw.metadata?.mnmn ?? 'SmartThingsCommunity',
    components: [],
    preferences: (raw.preferences ?? []).map(parsePreference),
    dashboard: {},
  };

  for (const rc of raw.components) {
    const caps: CapInstance[] = [];
    for (const cap of rc.capabilities ?? []) {
      let capId = cap.id;
      // 'ns.key' 형식이고 같은 key의 커스텀이 있으면 연결
      const dot = cap.id.indexOf('.');
      if (dot > 0) {
        const key = cap.id.slice(dot + 1);
        if (current.customCaps.some((c) => c.key === key)) capId = CUSTOM_PREFIX + key;
        if (!p.namespace) p.namespace = cap.id.slice(0, dot);
      }
      const inst = newInstance(capId, p);
      inst.overrides = parseOverrides(cap);
      caps.push(inst);
    }
    p.components.push({ uid: uid('comp'), id: rc.id, label: rc.label ?? (rc.id === 'main' ? 'Main' : rc.id), caps });
  }

  // 대시보드 기본값: 처음 나오는 상태/버튼 가능한 capability
  const all = p.components.flatMap((c) => c.caps);
  const st = all.find((i) => resolveCap(p, i.capId)?.dashboardState);
  const ac = all.find((i) => resolveCap(p, i.capId)?.dashboardAction);
  p.dashboard = { state: st && { capUid: st.uid }, action: ac && { capUid: ac.uid } };
  return p;
}

function parseOverrides(cap: RawCap): Record<string, AttrOverride> {
  const out: Record<string, AttrOverride> = {};
  for (const v of cap.config?.values ?? []) {
    const m = /^(\w+)\.value$/.exec(v.key);
    if (!m) continue;
    const o = (out[m[1]] ??= {});
    if (v.range) [o.min, o.max] = v.range;
    if (v.step !== undefined) o.step = v.step;
    if (v.enabledValues) o.enabledValues = v.enabledValues;
  }
  return out;
}
