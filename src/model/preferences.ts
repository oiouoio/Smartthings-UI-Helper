import { commonSuffix, schedulePrefs } from './templates';
import type { PreferenceDef, PrefType } from './types';

let seq = 0;
const prefUid = () => `pref_${Date.now().toString(36)}${(seq++).toString(36)}`;

export const PREF_TYPE_LABEL: Record<PrefType, string> = {
  integer: '정수',
  number: '실수',
  boolean: '켜기/끄기',
  enumeration: '선택',
  string: '텍스트',
};

/** 타입을 바꿀 때 그 타입에 맞는 기본 필드 */
export function typeDefaults(type: PrefType): Partial<PreferenceDef> {
  switch (type) {
    case 'integer':
      return { min: 0, max: 100, default: 0 };
    case 'number':
      return { min: -10, max: 10, default: 0 };
    case 'boolean':
      return { default: false };
    case 'enumeration':
      return {
        options: [
          { key: '0', label: 'Off' },
          { key: '1', label: 'On' },
        ],
        default: '0',
      };
    case 'string':
      return { stringType: 'text', maxLength: 32, default: '' };
  }
}

/** 타입 전용 필드를 모두 지우고 새 타입 기본값을 넣는다 */
export function changeType(p: PreferenceDef, type: PrefType): PreferenceDef {
  const { min: _a, max: _b, stringType: _c, minLength: _d, maxLength: _e, default: _f, ...rest } = p;
  return { ...rest, options: [], type, ...typeDefaults(type) };
}

function uniqueName(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}${n}`)) n++;
  return `${base}${n}`;
}

export function newPreference(type: PrefType, taken: string[]): PreferenceDef {
  const name = uniqueName(`${type === 'enumeration' ? 'option' : type}Pref`, taken);
  return { uid: prefUid(), name, title: `${PREF_TYPE_LABEL[type]} 설정`, required: false, options: [], type, ...typeDefaults(type) };
}

/** 자주 쓰는 설정 템플릿. 추가하면 일반 설정과 똑같이 편집된다. */
export const PREF_PRESETS: { label: string; make: () => Omit<PreferenceDef, 'uid'> | Omit<PreferenceDef, 'uid'>[] }[] = [
  { label: '스케줄 (시간 + 요일, 10개)', make: schedulePrefs },
  {
    label: '보고 주기',
    make: () => ({ name: 'reportInterval', title: 'Report interval', description: '상태를 보내는 주기 (초)', required: false, type: 'integer', options: [], min: 10, max: 3600, default: 300 }),
  },
  {
    label: '전원 복구 동작',
    make: () => ({
      name: 'powerRestore',
      title: 'Power restore',
      description: '정전 후 전원이 돌아왔을 때',
      required: false,
      type: 'enumeration',
      options: [
        { key: '0', label: 'Off' },
        { key: '1', label: 'On' },
        { key: '2', label: 'Previous state' },
      ],
      default: '2',
    }),
  },
  {
    label: 'LED 표시',
    make: () => ({ name: 'ledIndicator', title: 'LED indicator', required: false, type: 'boolean', options: [], default: true }),
  },
];

/** 템플릿 → 설정 항목들. 여러 개면 같은 번호를 붙여 묶음을 유지한다. */
export function presetToPrefs(i: number, taken: string[]): PreferenceDef[] {
  const made = PREF_PRESETS[i].make();
  const list = Array.isArray(made) ? made : [made];
  const suffix = commonSuffix(
    list.map((p) => p.name),
    taken,
  );
  return list.map((p) => ({ ...p, uid: prefUid(), name: p.name + suffix }));
}

/** 미리보기 초기값 */
export function prefInitial(p: PreferenceDef): string | number | boolean {
  if (p.default !== undefined) return p.default;
  if (p.type === 'boolean') return false;
  if (p.type === 'enumeration') return p.options[0]?.key ?? '';
  if (p.type === 'string') return '';
  return p.min ?? 0;
}

// ---- SmartThings 기본 설정 참조 (preferenceId) ----
// SmartThingsEdgeDrivers 공식 저장소의 profiles/*.yml에서 네임스페이스 없이 쓰이는 것들.
// 실제 제목·범위는 SmartThings가 정한다. 아래 값은 미리보기용 추정이다.

export interface StandardPref {
  id: string;
  label: string; // 목록에 보일 이름
  preview: Omit<PreferenceDef, 'uid' | 'name' | 'preferenceId' | 'required'>;
}

const sensitivity = [
  { key: '0', label: 'Low' },
  { key: '1', label: 'Medium' },
  { key: '2', label: 'High' },
];

export const STANDARD_PREFS: StandardPref[] = [
  { id: 'tempOffset', label: '온도 보정', preview: { title: 'Temperature offset', type: 'number', options: [], default: 0 } },
  { id: 'humidityOffset', label: '습도 보정', preview: { title: 'Humidity offset', type: 'number', options: [], default: 0 } },
  { id: 'reverse', label: '방향 반전 (블라인드)', preview: { title: 'Reverse direction', type: 'boolean', options: [], default: false } },
  { id: 'presetPosition', label: '프리셋 위치 (블라인드)', preview: { title: 'Preset position', type: 'integer', options: [], min: 0, max: 100, default: 50 } },
  { id: 'reportingInterval', label: '보고 주기 (분)', preview: { title: 'Reporting interval', type: 'integer', options: [], default: 5 } },
  { id: 'leakSensitivity', label: '누수 감도', preview: { title: 'Leak sensitivity', type: 'enumeration', options: sensitivity, default: '1' } },
  { id: 'freezeSensitivity', label: '동결 감도', preview: { title: 'Freeze sensitivity', type: 'enumeration', options: sensitivity, default: '1' } },
  { id: 'rainSensitivity', label: '강우 감도', preview: { title: 'Rain sensitivity', type: 'enumeration', options: sensitivity, default: '1' } },
];

export const PREFERENCE_ID = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)?$/;

/** 기본 설정 참조 항목 만들기. 목록에 없는 id면 텍스트 미리보기로 둔다. */
export function standardRef(id: string, uidOverride?: string): PreferenceDef {
  const known = STANDARD_PREFS.find((s) => s.id === id);
  const preview = known?.preview ?? { title: id, type: 'string' as const, options: [] };
  return { ...preview, uid: uidOverride ?? prefUid(), name: id, required: false, preferenceId: id };
}

/** 드라이버 Lua에서 읽는 식. 'ns.id'는 대괄호로 읽는다. */
export function luaPrefAccess(name: string): string {
  return name.includes('.') ? `device.preferences["${name}"]` : `device.preferences.${name}`;
}
