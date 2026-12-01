import { exportCapId, resolveCap } from '../model/custom';
import { findCap } from '../model/store';
import type { CapInstance, ComponentNode, Project } from '../model/types';
import { overrideValues } from './common';

function ref(p: Project, comp: ComponentNode, inst: CapInstance) {
  const def = resolveCap(p, inst.capId);
  return {
    component: comp.id,
    capability: exportCapId(p, inst.capId),
    version: def?.version ?? 1,
    values: def ? overrideValues(def.attributes, inst.overrides) : [],
  };
}

/** `smartthings presentation:device-config:create -i` 입력 파일 */
export function buildDeviceConfig(p: Project) {
  const detailView: unknown[] = [];
  const conditions: unknown[] = [];
  const actions: unknown[] = [];

  for (const comp of p.components) {
    for (const inst of comp.caps) {
      const def = resolveCap(p, inst.capId);
      const r = ref(p, comp, inst);
      // 위젯이 없는 capability(refresh 등)는 화면에 넣지 않는다
      const hasUi = def ? def.widgets.length > 0 : true;
      if (inst.showInDetail && hasUi) detailView.push({ ...r, patch: [] });
      if (inst.inConditions && (def?.canCondition ?? true)) conditions.push({ ...r, patch: [], exclusion: [] });
      if (inst.inActions && (def?.canAction ?? true)) actions.push({ ...r, patch: [], exclusion: [] });
    }
  }

  const dashRef = (capUid?: string) => {
    const f = capUid ? findCap(p, capUid) : undefined;
    return f ? ref(p, f.comp, f.cap) : undefined;
  };
  const st = dashRef(p.dashboard.state?.capUid);
  const ac = dashRef(p.dashboard.action?.capUid);

  return {
    type: 'profile',
    iconUrl: null,
    dashboard: {
      states: st ? [{ ...st, idx: 0, group: 'main', composite: false }] : [],
      actions: ac ? [{ ...ac, idx: 0, group: 'main', inline: null }] : [],
      basicPlus: [],
    },
    detailView,
    automation: { conditions, actions },
  };
}
