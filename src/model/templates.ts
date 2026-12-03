import type { CustomAttrSpec, CustomCapSpec, EnumOption, PreferenceDef } from './types';

// 템플릿 = 기존 화면 요소를 여러 개 묶어서 한 번에 넣는 것.
// SmartThings에는 시간 선택기·요일 버튼이 없어서 목록(list/enumeration)과 켜기/끄기로 만든다.

const pad = (n: number) => String(n).padStart(2, '0');

/** 0~23시 */
export const HOUR_OPTIONS: EnumOption[] = Array.from({ length: 24 }, (_, h) => ({ key: String(h), label: pad(h) }));
/** 0~55분, 5분 간격 */
export const MINUTE_OPTIONS: EnumOption[] = Array.from({ length: 12 }, (_, i) => ({ key: String(i * 5), label: pad(i * 5) }));
/** 월~일 (Lua os.date의 wday와 짝을 맞추려고 영어 약어를 쓴다) */
export const DAYS: { short: string; full: string; weekday: boolean }[] = [
  { short: 'Mon', full: 'Monday', weekday: true },
  { short: 'Tue', full: 'Tuesday', weekday: true },
  { short: 'Wed', full: 'Wednesday', weekday: true },
  { short: 'Thu', full: 'Thursday', weekday: true },
  { short: 'Fri', full: 'Friday', weekday: true },
  { short: 'Sat', full: 'Saturday', weekday: false },
  { short: 'Sun', full: 'Sunday', weekday: false },
];

// ---- 설정 화면용 (preferences) ----

export function schedulePrefs(): Omit<PreferenceDef, 'uid'>[] {
  const base = { required: false, options: [] as EnumOption[] };
  return [
    { ...base, name: 'scheduleEnabled', title: 'Schedule', description: '정한 시간과 요일에 동작', type: 'boolean', default: false },
    { ...base, name: 'scheduleHour', title: 'Hour', type: 'enumeration', options: HOUR_OPTIONS, default: '7' },
    { ...base, name: 'scheduleMinute', title: 'Minute', type: 'enumeration', options: MINUTE_OPTIONS, default: '0' },
    ...DAYS.map((d) => ({ ...base, name: `schedule${d.short}`, title: d.full, type: 'boolean' as const, default: d.weekday })),
  ];
}

// ---- 상세 화면용 (커스텀 capability) ----

const onOff: EnumOption[] = [
  { key: 'on', label: 'On' },
  { key: 'off', label: 'Off' },
];

function toggle(name: string, label: string): CustomAttrSpec {
  return { name, type: 'string', enum: onOff, settable: true, displayType: 'toggleSwitch', label };
}
function pick(name: string, label: string, options: EnumOption[]): CustomAttrSpec {
  return { name, type: 'string', enum: options, settable: true, displayType: 'list', label };
}

export function scheduleCapability(name: string, key: string): CustomCapSpec {
  return {
    key,
    name,
    attributes: [
      toggle('enabled', 'Schedule'),
      pick('hour', 'Hour', HOUR_OPTIONS),
      pick('minute', 'Minute', MINUTE_OPTIONS),
      ...DAYS.map((d) => toggle(d.full.toLowerCase(), d.full)),
    ],
    buttons: [],
    multiCommands: [{ command: 'setTime', label: 'Time', args: ['hour', 'minute'] }],
    dashboardStateAttr: 'enabled',
    dashboardActionAttr: 'enabled',
  };
}

export const CUSTOM_TEMPLATES: { label: string; baseName: string; make: (name: string, key: string) => CustomCapSpec }[] = [
  { label: '스케줄 (시간 + 요일)', baseName: 'Schedule', make: scheduleCapability },
];

// ---- 이름 겹침 피하기: 묶음 전체에 같은 번호를 붙인다 ----

export function commonSuffix(names: string[], taken: string[]): string {
  if (names.every((n) => !taken.includes(n))) return '';
  for (let i = 2; ; i++) if (names.every((n) => !taken.includes(`${n}${i}`))) return String(i);
}

// ---- 구조로 스케줄 묶음 찾기 (Lua 도우미용) ----

const DAY_ATTRS = DAYS.map((d) => d.full.toLowerCase());

/** 설정 이름에서 스케줄 묶음의 번호 목록 ('', '2', ...) */
export function scheduleGroupsInPrefs(prefs: PreferenceDef[]): string[] {
  const names = new Set(prefs.map((p) => p.name));
  return prefs
    .map((p) => /^scheduleHour(\d*)$/.exec(p.name)?.[1])
    .filter((s): s is string => s !== undefined)
    .filter((s) => ['scheduleEnabled', 'scheduleMinute', ...DAYS.map((d) => `schedule${d.short}`)].every((n) => names.has(n + s)));
}

/** 스케줄 구조(enabled, hour, minute, 요일 7개)를 가진 커스텀 capability인지 */
export function isScheduleCap(spec: CustomCapSpec): boolean {
  const names = new Set(spec.attributes.map((a) => a.name));
  return ['enabled', 'hour', 'minute', ...DAY_ATTRS].every((n) => names.has(n));
}
