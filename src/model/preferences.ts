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
export const PREF_PRESETS: { label: string; make: () => Omit<PreferenceDef, 'uid'> }[] = [
  {
    label: '온도 보정',
    make: () => ({ name: 'tempOffset', title: 'Temperature offset', description: '측정 온도에 더할 값 (°C)', required: false, type: 'number', options: [], min: -10, max: 10, default: 0 }),
  },
  {
    label: '습도 보정',
    make: () => ({ name: 'humidityOffset', title: 'Humidity offset', description: '측정 습도에 더할 값 (%)', required: false, type: 'integer', options: [], min: -20, max: 20, default: 0 }),
  },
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

export function presetToPref(i: number, taken: string[]): PreferenceDef {
  const base = PREF_PRESETS[i].make();
  return { ...base, uid: prefUid(), name: uniqueName(base.name, taken) };
}

/** 미리보기 초기값 */
export function prefInitial(p: PreferenceDef): string | number | boolean {
  if (p.default !== undefined) return p.default;
  if (p.type === 'boolean') return false;
  if (p.type === 'enumeration') return p.options[0]?.key ?? '';
  if (p.type === 'string') return '';
  return p.min ?? 0;
}
