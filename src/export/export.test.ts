import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { camelName, CUSTOM_PREFIX, newCustomAttr } from '../model/custom';
import { defaultProject, newInstance } from '../model/store';
import type { CustomCapSpec, Project } from '../model/types';
import { buildFiles, validate } from './bundle';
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
