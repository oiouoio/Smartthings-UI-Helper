import { STANDARD_CAPS } from './catalog';
import type { CapabilityDef, CustomAttrSpec, CustomCapSpec, DisplayType, Project, WidgetDef } from './types';

export const CUSTOM_PREFIX = 'custom:';

/** 'Fan Speed Mode' → 'fanSpeedMode' */
export function camelName(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.map((w, i) => (i === 0 ? w.charAt(0).toLowerCase() + w.slice(1) : w.charAt(0).toUpperCase() + w.slice(1))).join('');
}

/** 'mode' → 'setMode' */
export function setterName(attr: string): string {
  return 'set' + attr.charAt(0).toUpperCase() + attr.slice(1);
}

/** setter 하나로 두 값을 오가는 스위치 (대시보드 버튼으로 쓸 수 있음) */
export const isTwoStateSwitch = (d: DisplayType) => d === 'toggleSwitch' || d === 'standbyPowerSwitch';

/** 속성 형태에 맞는 displayType 목록 (첫 번째가 기본값) */
export function allowedDisplayTypes(a: Pick<CustomAttrSpec, 'type' | 'enum' | 'settable'>): DisplayType[] {
  if (!a.settable) return ['state'];
  if (a.type === 'string') {
    if (a.enum.length === 0) return ['textField', 'state'];
    if (a.enum.length === 2) return ['list', 'toggleSwitch', 'standbyPowerSwitch', 'state'];
    return ['list', 'state'];
  }
  return ['slider', 'stepper', 'numberField', 'state'];
}

export function customCapId(spec: CustomCapSpec, namespace: string): string {
  return `${namespace || 'namespace'}.${spec.key}`;
}

/** 작성 양식 → 공통 구조 */
export function customToDef(spec: CustomCapSpec): CapabilityDef {
  const widgets: WidgetDef[] = spec.attributes.map((a) => ({
    displayType: a.displayType,
    label: a.label || a.name,
    attribute: a.name,
    ...(isTwoStateSwitch(a.displayType) && a.enum.length === 2 ? { on: a.enum[0].key, off: a.enum[1].key } : {}),
  }));
  for (const b of spec.buttons) {
    widgets.push({ displayType: 'pushButton', label: b.label, buttons: [b] });
  }
  const stateAttr = spec.attributes.find((a) => a.name === spec.dashboardStateAttr);
  const actionWidget = widgets.find((w) => w.attribute === spec.dashboardActionAttr && isTwoStateSwitch(w.displayType));
  return {
    id: CUSTOM_PREFIX + spec.key,
    name: spec.name,
    version: 1,
    custom: true,
    group: '커스텀',
    attributes: spec.attributes.map((a) => ({
      name: a.name,
      type: a.type,
      enum: a.type === 'string' && a.enum.length ? a.enum : undefined,
      min: a.type !== 'string' ? a.min : undefined,
      max: a.type !== 'string' ? a.max : undefined,
      step: a.type !== 'string' ? a.step : undefined,
      unit: a.unit || undefined,
      setter: a.settable ? setterName(a.name) : undefined,
    })),
    widgets,
    dashboardState: stateAttr ? `{{${stateAttr.name}.value}}${stateAttr.unit ? ` {{${stateAttr.name}.unit}}` : ''}` : undefined,
    dashboardAction: actionWidget,
    multiCommands: spec.multiCommands ?? [],
    canCondition: spec.attributes.length > 0,
    canAction: spec.attributes.some((a) => a.settable) || spec.buttons.length > 0 || !!spec.multiCommands?.length,
  };
}

/** capId로 정의 찾기 (표준 + 커스텀) */
export function resolveCap(project: Project, capId: string): CapabilityDef | undefined {
  if (capId.startsWith(CUSTOM_PREFIX)) {
    const spec = project.customCaps.find((c) => CUSTOM_PREFIX + c.key === capId);
    return spec ? customToDef(spec) : undefined;
  }
  return STANDARD_CAPS.find((c) => c.id === capId);
}

/** export에 쓰는 실제 capability id */
export function exportCapId(project: Project, capId: string): string {
  if (capId.startsWith(CUSTOM_PREFIX)) {
    const key = capId.slice(CUSTOM_PREFIX.length);
    return `${project.namespace || 'namespace'}.${key}`;
  }
  return capId;
}

export function newCustomAttr(name = 'mode'): CustomAttrSpec {
  return {
    name,
    type: 'string',
    enum: [
      { key: 'low', label: 'Low' },
      { key: 'high', label: 'High' },
    ],
    settable: true,
    displayType: 'list',
    label: 'Mode',
  };
}
