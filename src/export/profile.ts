import yaml from 'js-yaml';
import { exportCapId, resolveCap } from '../model/custom';
import type { PreferenceDef, Project } from '../model/types';
import { overrideValues } from './common';

export const VID_PLACEHOLDER = 'REPLACE_WITH_VID';

/** profiles/<name>.yml 내용 (객체) */
export function buildProfile(p: Project, vid = VID_PLACEHOLDER) {
  return {
    name: p.name,
    components: p.components.map((comp, i) => {
      const c: Record<string, unknown> = { id: comp.id };
      if (comp.label && comp.label !== comp.id) c.label = comp.label;
      c.capabilities = comp.caps.map((inst) => {
        const def = resolveCap(p, inst.capId);
        const cap: Record<string, unknown> = { id: exportCapId(p, inst.capId), version: def?.version ?? 1 };
        const values = def ? overrideValues(def.attributes, inst.overrides) : [];
        if (values.length) cap.config = { values };
        return cap;
      });
      if (i === 0) c.categories = [{ name: p.category }];
      return c;
    }),
    ...(p.preferences.length ? { preferences: p.preferences.map(buildPreference) } : {}),
    metadata: {
      deviceType: p.category,
      ocfDeviceType: p.ocfDeviceType,
      deviceTypeId: p.category,
      mnmn: p.mnmn,
      vid,
    },
  };
}

export function profileYaml(p: Project, vid?: string): string {
  return yaml.dump(buildProfile(p, vid), { lineWidth: 120, noRefs: true, flowLevel: -1 });
}

/** 설정 항목 → profile preferences 항목 */
export function buildPreference(p: PreferenceDef): Record<string, unknown> {
  if (p.preferenceId) return { preferenceId: p.preferenceId, explicit: true };
  const definition: Record<string, unknown> = {};
  switch (p.type) {
    case 'integer':
    case 'number':
      if (p.min !== undefined) definition.minimum = p.min;
      if (p.max !== undefined) definition.maximum = p.max;
      break;
    case 'enumeration':
      definition.options = Object.fromEntries(p.options.map((o) => [o.key, o.label]));
      break;
    case 'string':
      definition.stringType = p.stringType ?? 'text';
      if (p.minLength !== undefined) definition.minLength = p.minLength;
      if (p.maxLength !== undefined) definition.maxLength = p.maxLength;
      break;
  }
  if (p.default !== undefined && !(p.type === 'string' && p.default === '')) definition.default = p.default;
  const out: Record<string, unknown> = { name: p.name, title: p.title };
  if (p.description) out.description = p.description;
  out.required = p.required;
  out.preferenceType = p.type;
  out.definition = definition;
  return out;
}
