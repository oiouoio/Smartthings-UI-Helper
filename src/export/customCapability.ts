import { customToDef, setterName } from '../model/custom';
import { luaPrefAccess } from '../model/preferences';
import { DAYS, isScheduleCap, scheduleGroupsInPrefs } from '../model/templates';
import type { AttributeDef, CustomCapSpec, PreferenceDef, WidgetDef } from '../model/types';

// 커스텀 capability → SmartThings 정의 JSON / 프레젠테이션 JSON
// 모든 출력은 CapabilityDef(공통 구조)에서 규칙으로 만든다.

type Json = Record<string, unknown>;

function valueSchema(a: AttributeDef): Json {
  if (a.type === 'string') return a.enum?.length ? { type: 'string', enum: a.enum.map((e) => e.key) } : { type: 'string', maxLength: 255 };
  const s: Json = { type: a.type };
  if (a.min !== undefined) s.minimum = a.min;
  if (a.max !== undefined) s.maximum = a.max;
  return s;
}

const alternatives = (a: AttributeDef) => a.enum?.map((e) => ({ key: e.key, value: e.label, type: 'active' }));
const unitRef = (a: AttributeDef) => (a.unit ? `${a.name}.unit` : undefined);
const range = (a: AttributeDef) => [a.min ?? 0, a.max ?? 100];

/** 인자 이름 → 속성 정의 (없는 이름은 검증에서 걸러지므로 건너뛴다) */
const multiArgAttrs = (args: string[], attrs: AttributeDef[]) => args.flatMap((n) => attrs.filter((a) => a.name === n));

/** multiArgCommand의 인자 하나: 속성 형태에 맞는 입력 (실제 드라이버 presentation과 같은 모양) */
function argEntry(a: AttributeDef, label: string): Json {
  if (a.enum) return { label, displayType: 'list', list: { name: a.name, alternatives: alternatives(a), argumentType: 'string' } };
  if (a.type === 'string') return { label, displayType: 'textField', textField: { name: a.name, argumentType: 'string' } };
  return { label, displayType: 'numberField', numberField: { name: a.name, argumentType: a.type, range: range(a) } };
}

/** capabilities:create 입력 */
export function buildCapabilityDefinition(spec: CustomCapSpec): Json {
  const def = customToDef(spec);
  const attributes: Json = {};
  const commands: Json = {};
  for (const a of def.attributes) {
    const properties: Json = { value: valueSchema(a) };
    if (a.unit) properties.unit = { type: 'string', enum: [a.unit], default: a.unit };
    attributes[a.name] = {
      schema: { type: 'object', properties, additionalProperties: false, required: ['value'] },
      ...(a.setter ? { setter: a.setter } : {}),
      enumCommands: [],
    };
    if (a.setter) {
      commands[a.setter] = {
        name: a.setter,
        arguments: [{ name: 'value', optional: false, schema: valueSchema(a) }],
      };
    }
  }
  for (const b of spec.buttons) commands[b.command] = { name: b.command, arguments: [] };
  for (const m of def.multiCommands ?? []) {
    commands[m.command] = {
      name: m.command,
      arguments: multiArgAttrs(m.args, def.attributes).map((a) => ({ name: a.name, optional: false, schema: valueSchema(a) })),
    };
  }
  return { name: spec.name, attributes, commands };
}

/** 상세 화면 위젯 하나 → presentation detailView 항목 (버튼은 여러 개가 될 수 있음) */
function detailEntries(w: WidgetDef, attrs: AttributeDef[]): Json[] {
  if (w.displayType === 'pushButton') {
    return (w.buttons ?? []).map((b) => ({ label: b.label, displayType: 'pushButton', pushButton: { command: b.command } }));
  }
  const a = attrs.find((x) => x.name === w.attribute);
  if (!a) return [];
  const value = `${a.name}.value`;
  const label = w.label;
  switch (w.displayType) {
    case 'state':
      return [{ label, displayType: 'state', state: { label: `{{${value}}}${a.unit ? ` {{${a.name}.unit}}` : ''}`, ...(a.enum ? { alternatives: alternatives(a) } : {}) } }];
    case 'list':
      return [
        {
          label,
          displayType: 'list',
          list: {
            command: { name: a.setter, alternatives: alternatives(a), argumentType: 'string' },
            state: { value, valueType: 'string', alternatives: alternatives(a) },
          },
        },
      ];
    case 'toggleSwitch':
    case 'standbyPowerSwitch':
      return [
        {
          label,
          displayType: w.displayType,
          [w.displayType]: {
            command: { name: a.setter, on: w.on, off: w.off, argumentType: 'string' },
            state: { value, valueType: 'string', on: w.on, off: w.off, label: `{{${value}}}`, alternatives: alternatives(a) },
          },
        },
      ];
    case 'slider':
    case 'stepper':
      return [
        {
          label,
          displayType: w.displayType,
          [w.displayType]: {
            range: range(a),
            step: a.step ?? 1,
            ...(unitRef(a) ? { unit: unitRef(a) } : {}),
            command: a.setter,
            argumentType: a.type,
            value,
            valueType: a.type,
          },
        },
      ];
    case 'numberField':
      return [
        {
          label,
          displayType: 'numberField',
          numberField: { value, valueType: a.type, command: a.setter, argumentType: a.type, range: range(a), ...(unitRef(a) ? { unit: unitRef(a) } : {}) },
        },
      ];
    case 'textField':
      return [{ label, displayType: 'textField', textField: { value, valueType: 'string', command: a.setter, argumentType: 'string' } }];
    default:
      return [];
  }
}

function conditionEntry(a: AttributeDef, label: string): Json {
  const value = `${a.name}.value`;
  if (a.enum) return { label, displayType: 'list', list: { alternatives: alternatives(a), value, valueType: 'string' } };
  if (a.type === 'string') return { label, displayType: 'textField', textField: { value, valueType: 'string' } };
  return { label, displayType: 'numberField', numberField: { value, valueType: a.type, range: range(a), ...(unitRef(a) ? { unit: unitRef(a) } : {}) } };
}

function actionEntry(a: AttributeDef, label: string): Json {
  if (a.enum) return { label, displayType: 'list', list: { alternatives: alternatives(a), command: a.setter, argumentType: 'string' } };
  if (a.type === 'string') return { label, displayType: 'textField', textField: { command: a.setter, argumentType: 'string' } };
  return { label, displayType: 'numberField', numberField: { command: a.setter, argumentType: a.type, range: range(a), ...(unitRef(a) ? { unit: unitRef(a) } : {}) } };
}

/** capabilities:presentation:create 입력 */
export function buildCapabilityPresentation(spec: CustomCapSpec, capId: string): Json {
  const def = customToDef(spec);
  const labelOf = (name: string) => spec.attributes.find((a) => a.name === name)?.label || name;

  const stateAttr = def.attributes.find((a) => a.name === spec.dashboardStateAttr);
  const dashStates = def.dashboardState ? [{ label: def.dashboardState, ...(stateAttr?.enum ? { alternatives: alternatives(stateAttr) } : {}) }] : [];
  const dashActions = def.dashboardAction ? detailEntries(def.dashboardAction, def.attributes).map(({ label: _l, ...rest }) => rest) : [];

  const actions: Json[] = def.attributes.filter((a) => a.setter).map((a) => actionEntry(a, labelOf(a.name)));
  // 인자 없는 명령: 목록의 key가 명령 이름
  if (spec.buttons.length) {
    actions.push({
      label: spec.name,
      displayType: 'list',
      list: { alternatives: spec.buttons.map((b) => ({ key: b.command, value: b.label, type: 'active' })) },
    });
  }
  for (const m of def.multiCommands ?? []) {
    actions.push({
      label: m.label || m.command,
      displayType: 'multiArgCommand',
      multiArgCommand: { command: m.command, arguments: multiArgAttrs(m.args, def.attributes).map((a) => argEntry(a, labelOf(a.name))) },
    });
  }

  return {
    dashboard: { states: dashStates, actions: dashActions, basicPlus: [] },
    detailView: def.widgets.flatMap((w) => detailEntries(w, def.attributes)),
    automation: {
      conditions: def.attributes.map((a) => conditionEntry(a, labelOf(a.name))),
      actions,
    },
    id: capId,
    version: 1,
  };
}

/** Edge 드라이버(Lua)에서 쓰는 예시 코드: 커스텀 capability + 설정값 */
export function buildLuaSnippet(specs: CustomCapSpec[], namespace: string, prefs: PreferenceDef[] = []): string {
  const lines: string[] = ['-- SmartThings UI Helper가 만든 예시 코드', 'local capabilities = require "st.capabilities"', ''];

  if (specs.length) {
    lines.push('---------------------------------------------', '-- 커스텀 capability', '---------------------------------------------');
    for (const spec of specs) lines.push(`local ${spec.key} = capabilities["${namespace || 'namespace'}.${spec.key}"]`);
    lines.push('', '-- 상태 보내기 (기기 → 앱)');
    for (const spec of specs) {
      for (const a of spec.attributes) {
        const sample = a.type === 'string' ? `"${a.enum[0]?.key ?? 'text'}"` : String(a.min ?? 0);
        const unit = a.unit ? `, unit = "${a.unit}"` : '';
        lines.push(`-- device:emit_event(${spec.key}.${a.name}({ value = ${sample}${unit} }))`);
      }
    }
    lines.push('', '-- 명령 받기 (앱 → 기기): Driver 템플릿의 capability_handlers에 넣는다', 'local capability_handlers = {');
    for (const spec of specs) {
      const argHint = (args: string[]) => `      -- ${args.length ? args.map((n) => `command.args.${n}`).join(', ') + ' 로 값을 받는다' : '인자 없음'}`;
      const cmds: [string, string][] = [
        ...spec.attributes.filter((a) => a.settable).map((a): [string, string] => [setterName(a.name), argHint(['value'])]),
        ...spec.buttons.map((b): [string, string] => [b.command, argHint([])]),
        ...(spec.multiCommands ?? []).map((m): [string, string] => [m.command, argHint(m.args)]),
      ];
      if (!cmds.length) continue;
      lines.push(`  [${spec.key}.ID] = {`);
      for (const [c, hint] of cmds) {
        lines.push(`    [${spec.key}.commands.${c}.NAME] = function(driver, device, command)`);
        lines.push(hint);
        lines.push('    end,');
      }
      lines.push('  },');
    }
    lines.push('}', '');
  } else {
    lines.push('local capability_handlers = {}', '');
  }

  if (prefs.length) {
    lines.push('---------------------------------------------', '-- 설정 화면 (preferences)', '---------------------------------------------', '-- 읽기:');
    for (const p of prefs) lines.push(`--   ${luaPrefAccess(p.name)}  -- ${p.title}${p.preferenceId ? ' (preferenceId 참조)' : ` (${p.type})`}`);
    lines.push(
      '',
      '-- 사용자가 설정을 바꾸면 infoChanged가 온다',
      'local function info_changed(driver, device, event, args)',
      '  local old = args.old_st_store.preferences',
    );
    for (const p of prefs) {
      lines.push(`  if ${luaPrefAccess(p.name).replace('device.preferences', 'old')} ~= ${luaPrefAccess(p.name)} then`);
      lines.push(`    -- ${p.title} 변경 처리`);
      lines.push('  end');
    }
    lines.push('end', '', '-- Driver 템플릿: lifecycle_handlers = { infoChanged = info_changed }', '');
  }

  lines.push(...scheduleLua(specs, prefs));

  lines.push('return {', '  capability_handlers = capability_handlers,');
  if (prefs.length) lines.push('  lifecycle_handlers = { infoChanged = info_changed },');
  lines.push('}', '');
  return lines.join('\n');
}

/** 스케줄 묶음(설정 화면 또는 커스텀 capability)이 있으면 판단 함수를 만든다 */
function scheduleLua(specs: CustomCapSpec[], prefs: PreferenceDef[]): string[] {
  const groups = scheduleGroupsInPrefs(prefs);
  const caps = specs.filter(isScheduleCap);
  if (!groups.length && !caps.length) return [];
  const out = [
    '---------------------------------------------',
    '-- 스케줄 도우미',
    '---------------------------------------------',
    '-- 주의: 허브의 os.date는 UTC일 수 있습니다. 실제 기기에서 시간대를 꼭 확인하세요.',
    'local WDAY = { "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" } -- os.date("*t").wday: 1 = 일요일',
    '',
    '-- enabled: boolean, hour/minute: 숫자, days: { Mon = true, ... }',
    'local function check_schedule(enabled, hour, minute, days)',
    '  local now = os.date("*t")',
    '  return enabled == true and now.hour == hour and now.min == minute and days[WDAY[now.wday]] == true',
    'end',
    '',
  ];
  const fns: string[] = [];
  for (const g of groups) {
    const fn = `pref_schedule_due${g ? `_${g}` : ''}`;
    fns.push(fn);
    const days = DAYS.map((d) => `${d.short} = p.schedule${d.short}${g}`).join(', ');
    out.push(
      `-- 설정 화면 스케줄 (scheduleHour${g} 등)`,
      `local function ${fn}(device)`,
      '  local p = device.preferences',
      `  return check_schedule(p.scheduleEnabled${g}, tonumber(p.scheduleHour${g}), tonumber(p.scheduleMinute${g}),`,
      `    { ${days} })`,
      'end',
      '',
    );
  }
  for (const spec of caps) {
    const fn = `${spec.key}_due`;
    fns.push(fn);
    const days = DAYS.map((d) => `${d.short} = v("${d.full.toLowerCase()}") == "on"`).join(', ');
    out.push(
      `-- 상세 화면 스케줄 (${spec.name})`,
      `local function ${fn}(device, component)`,
      '  component = component or "main"',
      `  local function v(attr) return device:get_latest_state(component, ${spec.key}.ID, ${spec.key}[attr].NAME) end`,
      '  return check_schedule(v("enabled") == "on", tonumber(v("hour")), tonumber(v("minute")),',
      `    { ${days} })`,
      'end',
      '',
    );
  }
  out.push(
    '-- 매분 확인 예시: init 이벤트에서 등록',
    '-- device.thread:call_on_schedule(60, function()',
    `--   if ${fns[0]}(device) then`,
    '--     -- 여기서 동작 실행',
    '--   end',
    '-- end, "schedule-check")',
    '',
  );
  return out;
}
