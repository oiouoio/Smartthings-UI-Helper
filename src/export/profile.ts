import yaml from 'js-yaml';
import { exportCapId, resolveCap } from '../model/custom';
import type { Project } from '../model/types';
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
