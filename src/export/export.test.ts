import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { camelName, CUSTOM_PREFIX, newCustomAttr } from '../model/custom';
import { defaultProject, newInstance } from '../model/store';
import type { CustomCapSpec, Project } from '../model/types';
import { buildFiles, validate, validateCustomCap } from './bundle';
import { buildCapabilityDefinition, buildCapabilityPresentation } from './customCapability';
import { buildDeviceConfig } from './deviceConfig';
import { buildProfile } from './profile';

function withCustom(): Project {
  const p = defaultProject();
  const spec: CustomCapSpec = {
    key: camelName('Fan Speed Mode'),
    name: 'Fan Speed Mode',
    attributes: [newCustomAttr('mode'), { name: 'speed', type: 'integer', enum: [], min: 0, max: 10, step: 1, unit: '%', settable: true, displayType: 'slider', label: 'Speed' }],
    buttons: [{ command: 'boost', label: 'Boost' }],
    dashboardStateAttr: 'mode',
  };
  p.namespace = 'testns';
  p.customCaps = [spec];
  p.components[0].caps.push(newInstance(CUSTOM_PREFIX + spec.key, p));
  return p;
}

describe('profile', () => {
  it('builds components, categories and metadata', () => {
    const p = defaultProject();
    const prof = buildProfile(p, 'abc');
    expect(prof.components[0].id).toBe('main');
    expect((prof.components[0].capabilities as { id: string }[]).map((c) => c.id)).toEqual(['switch', 'switchLevel', 'colorTemperature', 'refresh']);
    expect(prof.components[0].categories).toEqual([{ name: 'Light' }]);
    expect(prof.metadata.vid).toBe('abc');
  });

  it('writes overrides to config.values', () => {
    const p = defaultProject();
    p.components[0].caps[1].overrides = { level: { min: 1, max: 99 } };
    const caps = buildProfile(p).components[0].capabilities as { config?: unknown }[];
    expect(caps[1].config).toEqual({ values: [{ key: 'level.value', range: [1, 99] }] });
  });

  it('maps custom capability ids with namespace', () => {
    const p = withCustom();
    const text = buildFiles(p)[0].content;
    const parsed = yaml.load(text) as { components: { capabilities: { id: string }[] }[] };
    expect(parsed.components[0].capabilities.at(-1)!.id).toBe('testns.fanSpeedMode');
  });
});

describe('device config', () => {
  it('skips capabilities without UI and fills dashboard', () => {
    const dc = buildDeviceConfig(defaultProject());
    const caps = (dc.detailView as { capability: string }[]).map((d) => d.capability);
    expect(caps).not.toContain('refresh');
    expect(dc.dashboard.states[0]).toMatchObject({ component: 'main', capability: 'switch' });
    expect(dc.dashboard.actions[0]).toMatchObject({ capability: 'switch' });
  });

  it('respects hidden flags', () => {
    const p = defaultProject();
    p.components[0].caps[1].showInDetail = false;
    p.components[0].caps[1].inActions = false;
    const dc = buildDeviceConfig(p);
    expect((dc.detailView as { capability: string }[]).map((d) => d.capability)).not.toContain('switchLevel');
    expect((dc.automation.actions as { capability: string }[]).map((d) => d.capability)).not.toContain('switchLevel');
  });
});

describe('custom capability', () => {
  it('builds definition with setters and buttons', () => {
    const spec = withCustom().customCaps[0];
    const def = buildCapabilityDefinition(spec) as { attributes: Record<string, { setter?: string }>; commands: Record<string, unknown> };
    expect(def.attributes.mode.setter).toBe('setMode');
    expect(Object.keys(def.commands).sort()).toEqual(['boost', 'setMode', 'setSpeed']);
  });

  it('builds presentation entries per widget', () => {
    const spec = withCustom().customCaps[0];
    const pres = buildCapabilityPresentation(spec, 'testns.fanSpeedMode') as { detailView: { displayType: string }[]; id: string };
    expect(pres.detailView.map((d) => d.displayType)).toEqual(['list', 'slider', 'pushButton']);
    expect(pres.id).toBe('testns.fanSpeedMode');
  });

  it('exports standbyPowerSwitch like toggleSwitch and allows it as dashboard action', () => {
    const spec = withCustom().customCaps[0];
    spec.attributes[0] = { ...spec.attributes[0], displayType: 'standbyPowerSwitch' };
    spec.dashboardActionAttr = 'mode';
    const pres = buildCapabilityPresentation(spec, 'testns.fanSpeedMode') as {
      detailView: { displayType: string; standbyPowerSwitch?: { command: { name: string; on: string; off: string } } }[];
      dashboard: { actions: { displayType: string }[] };
    };
    expect(pres.detailView[0].displayType).toBe('standbyPowerSwitch');
    expect(pres.detailView[0].standbyPowerSwitch!.command).toMatchObject({ name: 'setMode', on: 'low', off: 'high' });
    expect(pres.dashboard.actions[0].displayType).toBe('standbyPowerSwitch');
  });

  it('exports multiArgCommand to definition, automation actions and Lua', () => {
    const p = withCustom();
    const spec = p.customCaps[0];
    spec.multiCommands = [{ command: 'setModeSpeed', label: 'Mode and speed', args: ['mode', 'speed'] }];
    const def = buildCapabilityDefinition(spec) as { commands: Record<string, { arguments: { name: string; schema: { type: string } }[] }> };
    expect(def.commands.setModeSpeed.arguments.map((a) => [a.name, a.schema.type])).toEqual([
      ['mode', 'string'],
      ['speed', 'integer'],
    ]);
    const pres = buildCapabilityPresentation(spec, 'testns.fanSpeedMode') as {
      detailView: { displayType: string }[];
      automation: { actions: { displayType: string; multiArgCommand?: { command: string; arguments: { displayType: string; [k: string]: unknown }[] } }[] };
    };
    expect(pres.detailView.map((d) => d.displayType)).not.toContain('multiArgCommand');
    const m = pres.automation.actions.find((a) => a.displayType === 'multiArgCommand')!.multiArgCommand!;
    expect(m.command).toBe('setModeSpeed');
    expect(m.arguments.map((a) => a.displayType)).toEqual(['list', 'numberField']);
    expect(m.arguments[1].numberField).toEqual({ name: 'speed', argumentType: 'integer', range: [0, 10] });
    expect(validate(p).filter((i) => i.level === 'error')).toEqual([]);
    const lua = buildFiles(p).find((f) => f.lang === 'lua')!.content;
    expect(lua).toContain('commands.setModeSpeed.NAME');
    expect(lua).toContain('command.args.mode, command.args.speed');
  });

  it('rejects multiArgCommand with missing args or clashing name', () => {
    const spec = withCustom().customCaps[0];
    spec.multiCommands = [
      { command: 'setMode', label: '', args: ['mode'] },
      { command: 'setBoth', label: '', args: ['gone'] },
      { command: 'setNone', label: '', args: [] },
    ];
    const msgs = validateCustomCap(spec).map((i) => i.msg);
    expect(msgs.some((m) => m.includes("'setMode'이 중복"))).toBe(true);
    expect(msgs.some((m) => m.includes("인자 'gone'"))).toBe(true);
    expect(msgs.some((m) => m.includes("'setNone'에 인자"))).toBe(true);
  });

  it('validates clean project without errors', () => {
    expect(validate(withCustom()).filter((i) => i.level === 'error')).toEqual([]);
  });

  it('flags missing namespace', () => {
    const p = withCustom();
    p.namespace = '';
    expect(validate(p).some((i) => i.msg.includes('네임스페이스'))).toBe(true);
  });
});

describe('import', () => {
  it('round-trips a profile YAML', async () => {
    const { importProfile } = await import('./importer');
    const p = withCustom();
    p.components[0].caps[1].overrides = { level: { min: 1, max: 99 } };
    const text = buildFiles(p)[0].content;
    const back = importProfile(text, p);
    expect(back.components[0].caps.map((c) => c.capId)).toEqual(p.components[0].caps.map((c) => c.capId));
    expect(back.components[0].caps[1].overrides).toEqual({ level: { min: 1, max: 99 } });
    expect(back.namespace).toBe('testns');
    expect(back.dashboard.state).toBeDefined();
  });
});

describe('preferences', () => {
  const prefsProject = async () => {
    const { newPreference } = await import('../model/preferences');
    const p = defaultProject();
    p.preferences = [newPreference('number', []), newPreference('enumeration', []), newPreference('boolean', []), newPreference('string', [])];
    p.preferences[0] = { ...p.preferences[0], name: 'tempOffset' };
    return p;
  };

  it('exports every type to profile preferences', async () => {
    const p = await prefsProject();
    const prof = yaml.load(buildFiles(p)[0].content) as { preferences: Record<string, unknown>[] };
    expect(prof.preferences.map((x) => x.preferenceType)).toEqual(['number', 'enumeration', 'boolean', 'string']);
    expect(prof.preferences[0]).toMatchObject({ name: 'tempOffset', definition: { minimum: -10, maximum: 10, default: 0 } });
    expect(prof.preferences[1]).toMatchObject({ definition: { options: { '0': 'Off', '1': 'On' }, default: '0' } });
    expect(prof.preferences[3]).toMatchObject({ definition: { stringType: 'text', maxLength: 32 } });
  });

  it('omits preferences block when empty', () => {
    expect(buildFiles(defaultProject())[0].content).not.toContain('preferences');
  });

  it('round-trips through import, keeping preferenceId refs', async () => {
    const { importProfile } = await import('./importer');
    const p = await prefsProject();
    p.preferences.push({ uid: 'x', name: 'motionSensitivity', title: 'x', required: false, type: 'string', options: [], preferenceId: 'motionSensitivity' });
    const text = buildFiles(p)[0].content;
    expect(text).toContain('preferenceId: motionSensitivity');
    const back = importProfile(text, p);
    expect(back.preferences.map(({ uid: _u, ...rest }) => rest.name)).toEqual(p.preferences.map((x) => x.name));
    expect(buildFiles(back)[0].content).toBe(text);
  });

  it('validates bad definitions', async () => {
    const { validatePreference } = await import('./bundle');
    const p = (await prefsProject()).preferences[0];
    expect(validatePreference({ ...p, min: 5, max: 1 }).length).toBeGreaterThan(0);
    expect(validatePreference({ ...p, default: 99 }).length).toBeGreaterThan(0);
    expect(validatePreference({ ...p, name: '1bad' }).length).toBeGreaterThan(0);
    expect(validatePreference(p)).toEqual([]);
  });

  it('adds lua handlers for preferences', async () => {
    const p = await prefsProject();
    const lua = buildFiles(p).find((f) => f.lang === 'lua')!;
    expect(lua.content).toContain('device.preferences.tempOffset');
    expect(lua.content).toContain('infoChanged');
  });
});

describe('standard preference refs', () => {
  it('exports only preferenceId and explicit', async () => {
    const { standardRef } = await import('../model/preferences');
    const p = defaultProject();
    p.preferences = [standardRef('reverse'), standardRef('ns.customThing')];
    const prof = yaml.load(buildFiles(p)[0].content) as { preferences: unknown[] };
    expect(prof.preferences).toEqual([
      { preferenceId: 'reverse', explicit: true },
      { preferenceId: 'ns.customThing', explicit: true },
    ]);
  });

  it('uses catalog for preview and brackets for namespaced Lua access', async () => {
    const { standardRef } = await import('../model/preferences');
    expect(standardRef('leakSensitivity')).toMatchObject({ type: 'enumeration', default: '1' });
    const p = defaultProject();
    p.preferences = [standardRef('tempOffset'), standardRef('ns.customThing')];
    const lua = buildFiles(p).find((f) => f.lang === 'lua')!.content;
    expect(lua).toContain('device.preferences.tempOffset');
    expect(lua).toContain('device.preferences["ns.customThing"]');
    expect(lua).toContain('old["ns.customThing"] ~= device.preferences["ns.customThing"]');
  });

  it('warns on unknown ids and rejects bad ones', async () => {
    const { standardRef } = await import('../model/preferences');
    const { validatePreference } = await import('./bundle');
    expect(validatePreference(standardRef('tempOffset'))).toEqual([]);
    expect(validatePreference(standardRef('ns.thing')).map((i) => i.level)).toEqual(['warn']);
    expect(validatePreference({ ...standardRef('x'), preferenceId: 'bad id' }).some((i) => i.level === 'error')).toBe(true);
  });
});

describe('schedule templates', () => {
  it('adds 10 settings and numbers a second copy as a group', async () => {
    const { presetToPrefs, PREF_PRESETS } = await import('../model/preferences');
    const i = PREF_PRESETS.findIndex((x) => x.label.startsWith('스케줄'));
    const first = presetToPrefs(i, []);
    expect(first.map((p) => p.name)).toEqual([
      'scheduleEnabled', 'scheduleHour', 'scheduleMinute',
      'scheduleMon', 'scheduleTue', 'scheduleWed', 'scheduleThu', 'scheduleFri', 'scheduleSat', 'scheduleSun',
    ]);
    const second = presetToPrefs(i, first.map((p) => p.name));
    expect(second.every((p) => p.name.endsWith('2'))).toBe(true);

    const { validate } = await import('./bundle');
    const p = defaultProject();
    p.preferences = [...first, ...second];
    expect(validate(p).filter((x) => x.level === 'error')).toEqual([]);
    const lua = buildFiles(p).find((f) => f.lang === 'lua')!.content;
    expect(lua).toContain('local function pref_schedule_due(device)');
    expect(lua).toContain('local function pref_schedule_due_2(device)');
    expect(lua).toContain('Mon = p.scheduleMon2');
  });

  it('builds a valid schedule capability with list and toggles', async () => {
    const { scheduleCapability } = await import('../model/templates');
    const { validateCustomCap } = await import('./bundle');
    const spec = scheduleCapability('Schedule', 'schedule');
    expect(validateCustomCap(spec)).toEqual([]);
    const pres = buildCapabilityPresentation(spec, 'ns.schedule') as { detailView: { displayType: string }[]; dashboard: { actions: unknown[] } };
    expect(pres.detailView.map((d) => d.displayType)).toEqual(['toggleSwitch', 'list', 'list', ...Array(7).fill('toggleSwitch')]);
    expect(pres.dashboard.actions.length).toBe(1);

    const p = defaultProject();
    p.namespace = 'ns';
    p.customCaps = [spec];
    p.components[0].caps.push(newInstance(CUSTOM_PREFIX + 'schedule', p));
    const lua = buildFiles(p).find((f) => f.lang === 'lua')!.content;
    expect(lua).toContain('local function schedule_due(device, component)');
    // 공통 판단 함수와 이름이 겹치지 않아야 한다
    expect(lua.match(/local function (\w+)\(/g)!.length).toBe(new Set(lua.match(/local function (\w+)\(/g)).size);
    expect(lua).toContain('return check_schedule(v("enabled") == "on"');
    expect(lua).toContain('v("monday") == "on"');
  });
});
