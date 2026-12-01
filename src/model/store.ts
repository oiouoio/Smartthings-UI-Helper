import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CATEGORIES } from './catalog';
import { CUSTOM_PREFIX, resolveCap } from './custom';
import type { CapInstance, ComponentNode, CustomCapSpec, PreferenceDef, Project } from './types';

export type Selection = { kind: 'none' } | { kind: 'component'; uid: string } | { kind: 'cap'; uid: string } | { kind: 'pref'; uid: string };

let seq = 0;
export const uid = (p: string) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;

export function newInstance(capId: string, project: Project): CapInstance {
  const def = resolveCap(project, capId);
  return {
    uid: uid('cap'),
    capId,
    showInDetail: true,
    inConditions: def?.canCondition ?? false,
    inActions: def?.canAction ?? false,
    overrides: {},
  };
}

export function defaultProject(): Project {
  const p: Project = {
    name: 'my-light',
    deviceLabel: '거실 조명',
    category: 'Light',
    ocfDeviceType: 'oic.d.light',
    mnmn: 'SmartThingsCommunity',
    namespace: '',
    components: [],
    customCaps: [],
    preferences: [],
    dashboard: {},
  };
  const caps = ['switch', 'switchLevel', 'colorTemperature', 'refresh'].map((id) => newInstance(id, p));
  p.components = [{ uid: uid('comp'), id: 'main', label: 'Main', caps }];
  p.dashboard = { state: { capUid: caps[0].uid }, action: { capUid: caps[0].uid } };
  return p;
}

// ---- 조회 헬퍼 ----

export function findCap(p: Project, capUid: string): { comp: ComponentNode; cap: CapInstance; index: number } | undefined {
  for (const comp of p.components) {
    const index = comp.caps.findIndex((c) => c.uid === capUid);
    if (index >= 0) return { comp, cap: comp.caps[index], index };
  }
  return undefined;
}

/** 삭제된 cap을 가리키는 대시보드 참조 정리 */
function cleanDashboard(p: Project): Project {
  const exists = (r?: { capUid: string }) => (r && findCap(p, r.capUid) ? r : undefined);
  return { ...p, dashboard: { state: exists(p.dashboard.state), action: exists(p.dashboard.action) } };
}

// ---- 스토어 ----

interface State {
  project: Project;
  selection: Selection;
  past: Project[];
  future: Project[];
  toast?: string;

  select(sel: Selection): void;
  showToast(msg?: string): void;
  /** 모든 변경은 commit을 거친다 (되돌리기 기록) */
  commit(fn: (p: Project) => Project): void;
  undo(): void;
  redo(): void;

  updateMeta(patch: Partial<Project>): void;
  addCap(compUid: string, capId: string, index?: number): boolean;
  moveCap(capUid: string, toCompUid: string, toIndex: number): boolean;
  updateCap(capUid: string, patch: Partial<CapInstance>): void;
  removeCap(capUid: string): void;

  addComponent(): void;
  updateComponent(compUid: string, patch: Partial<ComponentNode>): void;
  removeComponent(compUid: string): void;
  moveComponent(compUid: string, dir: -1 | 1): void;

  upsertCustomCap(spec: CustomCapSpec, oldKey?: string): void;
  removeCustomCap(key: string): void;

  setDashboard(kind: 'state' | 'action', capUid?: string): void;
  loadProject(p: Project): void;

  addPref(pref: PreferenceDef): void;
  addPrefs(prefs: PreferenceDef[]): void;
  /** 커스텀 capability를 만들고 바로 배치 (되돌리기 한 번) */
  addCustomAndPlace(spec: CustomCapSpec, compUid: string): void;
  updatePref(uid: string, patch: Partial<PreferenceDef> | ((p: PreferenceDef) => PreferenceDef)): void;
  removePref(uid: string): void;
  movePref(uid: string, toIndex: number): void;
}

/** 예전 버전에서 저장된 프로젝트 보정 */
export function normalizeProject(p: Project): Project {
  return { ...p, preferences: p.preferences ?? [], customCaps: p.customCaps ?? [], dashboard: p.dashboard ?? {} };
}

const HISTORY = 100;

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      project: defaultProject(),
      selection: { kind: 'none' },
      past: [],
      future: [],

      select: (selection) => set({ selection }),
      showToast: (toast) => set({ toast }),

      commit: (fn) => {
        const prev = get().project;
        const next = fn(prev);
        if (next === prev) return;
        set({ project: next, past: [...get().past, prev].slice(-HISTORY), future: [] });
      },
      undo: () => {
        const { past, project, future } = get();
        if (!past.length) return;
        set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future] });
      },
      redo: () => {
        const { past, project, future } = get();
        if (!future.length) return;
        set({ project: future[0], past: [...past, project], future: future.slice(1) });
      },

      updateMeta: (patch) =>
        get().commit((p) => {
          const next = { ...p, ...patch };
          // 카테고리를 바꾸면 ocfDeviceType도 맞춰준다
          if (patch.category && !patch.ocfDeviceType) {
            const c = CATEGORIES.find((x) => x.name === patch.category);
            if (c) next.ocfDeviceType = c.ocf;
          }
          return next;
        }),

      addCap: (compUid, capId, index) => {
        const p = get().project;
        const comp = p.components.find((c) => c.uid === compUid);
        if (!comp) return false;
        if (comp.caps.some((c) => c.capId === capId)) {
          get().showToast(`'${comp.id}' 컴포넌트에 이미 있는 capability입니다.`);
          return false;
        }
        const inst = newInstance(capId, p);
        get().commit((pr) => ({
          ...pr,
          components: pr.components.map((c) => {
            if (c.uid !== compUid) return c;
            const caps = [...c.caps];
            caps.splice(index ?? caps.length, 0, inst);
            return { ...c, caps };
          }),
        }));
        set({ selection: { kind: 'cap', uid: inst.uid } });
        return true;
      },

      moveCap: (capUid, toCompUid, toIndex) => {
        const p = get().project;
        const from = findCap(p, capUid);
        const to = p.components.find((c) => c.uid === toCompUid);
        if (!from || !to) return false;
        if (from.comp.uid !== to.uid && to.caps.some((c) => c.capId === from.cap.capId)) {
          get().showToast(`'${to.id}' 컴포넌트에 이미 있는 capability입니다.`);
          return false;
        }
        get().commit((pr) => {
          const comps = pr.components.map((c) => ({ ...c, caps: c.caps.filter((x) => x.uid !== capUid) }));
          const target = comps.find((c) => c.uid === toCompUid)!;
          // 빼고 나서 toIndex에 넣는다 (dnd-kit arrayMove와 같은 규칙)
          target.caps.splice(Math.min(toIndex, target.caps.length), 0, from.cap);
          return { ...pr, components: comps };
        });
        return true;
      },

      updateCap: (capUid, patch) =>
        get().commit((p) => ({
          ...p,
          components: p.components.map((c) => ({ ...c, caps: c.caps.map((x) => (x.uid === capUid ? { ...x, ...patch } : x)) })),
        })),

      removeCap: (capUid) => {
        get().commit((p) =>
          cleanDashboard({ ...p, components: p.components.map((c) => ({ ...c, caps: c.caps.filter((x) => x.uid !== capUid) })) }),
        );
        set({ selection: { kind: 'none' } });
      },

      addComponent: () => {
        const p = get().project;
        let n = p.components.length;
        while (p.components.some((c) => c.id === `component${n}`)) n++;
        const comp: ComponentNode = { uid: uid('comp'), id: `component${n}`, label: `Component ${n}`, caps: [] };
        get().commit((pr) => ({ ...pr, components: [...pr.components, comp] }));
        set({ selection: { kind: 'component', uid: comp.uid } });
      },
      updateComponent: (compUid, patch) =>
        get().commit((p) => ({ ...p, components: p.components.map((c) => (c.uid === compUid ? { ...c, ...patch } : c)) })),
      removeComponent: (compUid) => {
        get().commit((p) => cleanDashboard({ ...p, components: p.components.filter((c) => c.uid !== compUid) }));
        set({ selection: { kind: 'none' } });
      },
      moveComponent: (compUid, dir) =>
        get().commit((p) => {
          const i = p.components.findIndex((c) => c.uid === compUid);
          const j = i + dir;
          // main(0번)은 항상 맨 위에 둔다
          if (i <= 0 || j <= 0 || j >= p.components.length) return p;
          const comps = [...p.components];
          [comps[i], comps[j]] = [comps[j], comps[i]];
          return { ...p, components: comps };
        }),

      upsertCustomCap: (spec, oldKey) =>
        get().commit((p) => {
          const exists = oldKey !== undefined && p.customCaps.some((c) => c.key === oldKey);
          const customCaps = exists ? p.customCaps.map((c) => (c.key === oldKey ? spec : c)) : [...p.customCaps, spec];
          // 키가 바뀌면 배치된 인스턴스도 따라 바꾼다
          const components =
            exists && oldKey !== spec.key
              ? p.components.map((c) => ({
                  ...c,
                  caps: c.caps.map((x) => (x.capId === CUSTOM_PREFIX + oldKey ? { ...x, capId: CUSTOM_PREFIX + spec.key } : x)),
                }))
              : p.components;
          return { ...p, customCaps, components };
        }),
      removeCustomCap: (key) => {
        get().commit((p) =>
          cleanDashboard({
            ...p,
            customCaps: p.customCaps.filter((c) => c.key !== key),
            components: p.components.map((c) => ({ ...c, caps: c.caps.filter((x) => x.capId !== CUSTOM_PREFIX + key) })),
          }),
        );
        set({ selection: { kind: 'none' } });
      },

      setDashboard: (kind, capUid) =>
        get().commit((p) => ({ ...p, dashboard: { ...p.dashboard, [kind]: capUid ? { capUid } : undefined } })),

      loadProject: (project) => {
        get().commit(() => normalizeProject(project));
        set({ selection: { kind: 'none' } });
      },

      addPrefs: (prefs) => {
        if (!prefs.length) return;
        get().commit((p) => ({ ...p, preferences: [...p.preferences, ...prefs] }));
        set({ selection: { kind: 'pref', uid: prefs[0].uid } });
      },
      addCustomAndPlace: (spec, compUid) => {
        const p = get().project;
        const withSpec = { ...p, customCaps: [...p.customCaps, spec] };
        const inst = newInstance(CUSTOM_PREFIX + spec.key, withSpec);
        get().commit(() => ({
          ...withSpec,
          components: withSpec.components.map((c) => (c.uid === compUid ? { ...c, caps: [...c.caps, inst] } : c)),
        }));
        set({ selection: { kind: 'cap', uid: inst.uid } });
      },
      addPref: (pref) => {
        get().commit((p) => ({ ...p, preferences: [...p.preferences, pref] }));
        set({ selection: { kind: 'pref', uid: pref.uid } });
      },
      updatePref: (uid, patch) =>
        get().commit((p) => ({
          ...p,
          preferences: p.preferences.map((x) => (x.uid !== uid ? x : typeof patch === 'function' ? patch(x) : { ...x, ...patch })),
        })),
      removePref: (uid) => {
        get().commit((p) => ({ ...p, preferences: p.preferences.filter((x) => x.uid !== uid) }));
        set({ selection: { kind: 'none' } });
      },
      movePref: (uid, toIndex) =>
        get().commit((p) => {
          const from = p.preferences.findIndex((x) => x.uid === uid);
          if (from < 0 || from === toIndex) return p;
          const list = [...p.preferences];
          const [item] = list.splice(from, 1);
          list.splice(toIndex, 0, item);
          return { ...p, preferences: list };
        }),
    }),
    {
      name: 'st-ui-helper',
      version: 2,
      partialize: (s) => ({ project: s.project }),
      migrate: (state) => {
        const s = state as { project?: Project };
        return s.project ? { ...s, project: normalizeProject(s.project) } : s;
      },
    },
  ),
);
