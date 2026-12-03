import { useDroppable } from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, ChevronLeft, EyeOff, GripVertical, MoreVertical, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { effectiveAttr } from '../export/common';
import { resolveCap } from '../model/custom';
import { findCap, useStore } from '../model/store';
import type { CapabilityDef, CapInstance, ComponentNode, Project } from '../model/types';
import { CategoryIcon } from '../preview/icons';
import { SettingsControls, SettingsView } from './Settings';
import { simFor, useSim } from '../preview/sim';
import { fillTemplate, PowerButton, Widget } from '../preview/Widget';
import { useDrag, useUi, type Tab } from './uiStore';

// ---- 공용 ----

function useCapSim(inst: CapInstance, def?: CapabilityDef) {
  const values = useSim((s) => s.values);
  const setValue = useSim((s) => s.set);
  const attrs = def ? def.attributes.map((a) => effectiveAttr(a, inst.overrides[a.name])) : [];
  return { attrs, sim: simFor(values, setValue, inst.uid, attrs) };
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([k, label]) => (
        <button key={k} type="button" className={value === k ? 'active' : ''} onClick={() => onChange(k)}>
          {label}
        </button>
      ))}
    </div>
  );
}

// ---- 캔버스 ----

export function Canvas() {
  const ui = useUi();
  return (
    <main className="canvas">
      <div className="canvas-toolbar">
        <Seg<Tab>
          value={ui.tab}
          onChange={(tab) => ui.set({ tab })}
          options={[
            ['detail', '상세 화면'],
            ['dashboard', '대시보드'],
            ['automation', '자동화'],
            ['settings', '설정'],
          ]}
        />
        <div className="spacer" />
        <Seg value={ui.mode} onChange={(mode) => ui.set({ mode })} options={[['edit', '편집'], ['preview', '미리보기']]} />
        <Seg value={ui.frame} onChange={(frame) => ui.set({ frame })} options={[['phone', '폰'], ['tablet', '태블릿']]} />
        <Seg value={ui.theme} onChange={(theme) => ui.set({ theme })} options={[['light', '라이트'], ['dark', '다크']]} />
      </div>
      {ui.tab === 'dashboard' && <DashboardControls />}
      {ui.tab === 'settings' && <SettingsControls />}
      <div className="canvas-scroll">
        <div className={`device ${ui.frame} st-${ui.theme} ${ui.mode}`}>
          {ui.tab === 'detail' && <DetailView />}
          {ui.tab === 'dashboard' && <DashboardView />}
          {ui.tab === 'automation' && <AutomationView />}
          {ui.tab === 'settings' && <SettingsView />}
        </div>
      </div>
    </main>
  );
}

// ---- 상세 화면 ----

function DetailView() {
  const project = useStore((s) => s.project);
  const stateRef = project.dashboard.state ? findCap(project, project.dashboard.state.capUid) : undefined;
  return (
    <div className="st-screen">
      <div className="st-header">
        <ChevronLeft size={22} />
        <div className="st-header-title">{project.deviceLabel || project.name}</div>
        <MoreVertical size={20} />
      </div>
      <div className="st-hero">
        <div className="st-hero-icon">
          <CategoryIcon category={project.category} size={30} />
        </div>
        <div className="st-hero-state">{stateRef ? <DashState project={project} inst={stateRef.cap} /> : '—'}</div>
      </div>
      {project.components.map((comp) => (
        <ComponentSection key={comp.uid} comp={comp} />
      ))}
    </div>
  );
}

function DashState({ project, inst }: { project: Project; inst: CapInstance }) {
  const def = resolveCap(project, inst.capId);
  const { attrs, sim } = useCapSim(inst, def);
  return <>{def?.dashboardState ? fillTemplate(def.dashboardState, attrs, sim) : def?.name ?? inst.capId}</>;
}

function ComponentSection({ comp }: { comp: ComponentNode }) {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const { mode, frame } = useUi();
  const { setNodeRef, isOver } = useDroppable({ id: `comp:${comp.uid}`, data: { type: 'comp', compUid: comp.uid } });
  const editing = mode === 'edit';
  const isMain = comp.id === 'main';
  const visible = comp.caps.filter((c) => editing || isVisible(project, c));
  const selected = selection.kind === 'component' && selection.uid === comp.uid;

  if (!editing && !visible.length) return null;

  return (
    <section ref={setNodeRef} className={`st-section ${isOver ? 'over' : ''} ${selected ? 'selected' : ''}`}>
      {editing ? (
        <button type="button" className="comp-chip" onClick={() => select({ kind: 'component', uid: comp.uid })}>
          {comp.id}
          {comp.label && comp.label !== comp.id ? ` · ${comp.label}` : ''}
        </button>
      ) : (
        !isMain && <div className="st-section-title">{comp.label || comp.id}</div>
      )}
      <SortableContext items={comp.caps.map((c) => c.uid)} strategy={frame === 'tablet' ? rectSortingStrategy : verticalListSortingStrategy}>
        <div className="st-cards">
          {visible.map((inst) => (
            <SortableCap key={inst.uid} inst={inst} compUid={comp.uid} />
          ))}
        </div>
      </SortableContext>
      {editing && !comp.caps.length && <div className="drop-empty">왼쪽에서 capability를 끌어다 놓으세요</div>}
    </section>
  );
}

function isVisible(p: Project, inst: CapInstance) {
  const def = resolveCap(p, inst.capId);
  return inst.showInDetail && (def ? def.widgets.length > 0 : true);
}

function SortableCap({ inst, compUid }: { inst: CapInstance; compUid: string }) {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const mode = useUi((s) => s.mode);
  const drag = useDrag();
  const editing = mode === 'edit';
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: inst.uid,
    data: { type: 'cap', compUid },
    disabled: !editing,
  });
  const def = resolveCap(project, inst.capId);
  const { attrs, sim } = useCapSim(inst, def);
  const selected = selection.kind === 'cap' && selection.uid === inst.uid;
  const visible = isVisible(project, inst);

  // 팔레트나 다른 컴포넌트에서 끌어올 때 들어갈 자리 표시
  const fromElsewhere = drag.activeId && (drag.activeId.startsWith('pal:') || findCap(project, drag.activeId)?.comp.uid !== compUid);
  const indicator = editing && fromElsewhere && drag.overId === inst.uid ? (drag.after ? 'after' : 'before') : '';

  let body: ReactNode;
  if (!def) {
    body = (
      <div className="st-card unknown">
        <div className="st-label">{inst.capId}</div>
        <div className="st-sub">정의를 모르는 capability (export는 그대로 됨)</div>
      </div>
    );
  } else if (!visible) {
    body = (
      <div className="ghost-row">
        <EyeOff size={14} /> {def.name} <span className="muted">— {def.widgets.length ? '상세 화면에서 숨김' : '화면 요소 없음'}</span>
      </div>
    );
  } else {
    body = def.widgets.map((w, i) => <Widget key={i} w={w} attrs={attrs} sim={sim} />);
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`cap ${selected ? 'selected' : ''} ${isDragging ? 'dragging' : ''} ${indicator} ${visible ? '' : 'hidden-cap'}`}
      onClickCapture={editing ? () => select({ kind: 'cap', uid: inst.uid }) : undefined}
    >
      {editing && (
        <div className="cap-handle" {...attributes} {...listeners} title="끌어서 순서 바꾸기">
          <GripVertical size={14} />
          <span>{def?.custom ? def.name : inst.capId}</span>
        </div>
      )}
      <div className="cap-body">{body}</div>
    </div>
  );
}

// ---- 대시보드 ----

function DashboardControls() {
  const project = useStore((s) => s.project);
  const setDashboard = useStore((s) => s.setDashboard);
  const all = project.components.flatMap((comp) => comp.caps.map((inst) => ({ comp, inst, def: resolveCap(project, inst.capId) })));
  const label = (x: (typeof all)[number]) => `${x.comp.id} · ${x.def?.name ?? x.inst.capId}`;
  return (
    <div className="dash-controls">
      <label>
        상태 문구
        <select value={project.dashboard.state?.capUid ?? ''} onChange={(e) => setDashboard('state', e.target.value || undefined)}>
          <option value="">(없음)</option>
          {all
            .filter((x) => x.def?.dashboardState)
            .map((x) => (
              <option key={x.inst.uid} value={x.inst.uid}>
                {label(x)}
              </option>
            ))}
        </select>
      </label>
      <label>
        버튼
        <select value={project.dashboard.action?.capUid ?? ''} onChange={(e) => setDashboard('action', e.target.value || undefined)}>
          <option value="">(없음)</option>
          {all
            .filter((x) => x.def?.dashboardAction)
            .map((x) => (
              <option key={x.inst.uid} value={x.inst.uid}>
                {label(x)}
              </option>
            ))}
        </select>
      </label>
      <span className="muted">버튼은 on/off 형태(switch, toggleSwitch, standbyPowerSwitch)만 고를 수 있습니다.</span>
    </div>
  );
}

const FAKE_TILES = [
  { name: '침실 조명', cat: 'Light', state: '꺼짐' },
  { name: '현관문', cat: 'ContactSensor', state: '닫힘' },
  { name: '에어컨', cat: 'AirConditioner', state: '24 °C' },
];

function DashboardView() {
  const project = useStore((s) => s.project);
  const st = project.dashboard.state ? findCap(project, project.dashboard.state.capUid) : undefined;
  const ac = project.dashboard.action ? findCap(project, project.dashboard.action.capUid) : undefined;
  return (
    <div className="st-screen">
      <div className="st-home-title">우리집</div>
      <div className="st-room-title">거실</div>
      <div className="st-tiles">
        <div className="st-tile mine">
          <div className="st-tile-top">
            <CategoryIcon category={project.category} size={26} />
            {ac && <TileAction project={project} inst={ac.cap} />}
          </div>
          <div className="st-tile-name">{project.deviceLabel || project.name}</div>
          <div className="st-tile-state">{st ? <DashState project={project} inst={st.cap} /> : ''}</div>
        </div>
        {FAKE_TILES.map((t) => (
          <div key={t.name} className="st-tile fake">
            <div className="st-tile-top">
              <CategoryIcon category={t.cat} size={26} />
            </div>
            <div className="st-tile-name">{t.name}</div>
            <div className="st-tile-state">{t.state}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TileAction({ project, inst }: { project: Project; inst: CapInstance }) {
  const def = resolveCap(project, inst.capId);
  const { sim } = useCapSim(inst, def);
  const w = def?.dashboardAction;
  if (!w?.attribute) return null;
  const on = sim.get(w.attribute) === w.on;
  return <PowerButton on={on} onClick={() => sim.set(w.attribute!, on ? w.off! : w.on!)} />;
}

// ---- 자동화 ----

function summary(def: CapabilityDef, inst: CapInstance, kind: 'inConditions' | 'inActions'): string {
  const parts = def.attributes.map((a0) => {
    const a = effectiveAttr(a0, inst.overrides[a0.name]);
    if (a.enum) return a.enum.map((e) => e.label).join(' / ');
    if (a.type === 'string') return '텍스트';
    return `${a.min ?? ''}–${a.max ?? ''}${a.unit ? ` ${a.unit}` : ''}`;
  });
  const buttons = def.widgets.flatMap((w) => (w.displayType === 'pushButton' ? (w.buttons ?? []).map((b) => b.label) : []));
  const multis = kind === 'inActions' ? (def.multiCommands ?? []).map((m) => `${m.label || m.command}(${m.args.join(', ')})`) : [];
  return [...parts, ...buttons, ...multis].filter(Boolean).join(' · ') || def.name;
}

function AutomationView() {
  const project = useStore((s) => s.project);
  const updateCap = useStore((s) => s.updateCap);
  const select = useStore((s) => s.select);
  const editing = useUi((s) => s.mode) === 'edit';
  const multi = project.components.length > 1;

  const list = (kind: 'inConditions' | 'inActions') => {
    const can = kind === 'inConditions' ? 'canCondition' : 'canAction';
    const rows = project.components.flatMap((comp) =>
      comp.caps.map((inst) => ({ comp, inst, def: resolveCap(project, inst.capId) })).filter((x) => (x.def ? x.def[can] : true)),
    );
    const shown = rows.filter((x) => editing || x.inst[kind]);
    if (!shown.length) return <div className="st-card st-sub">항목 없음</div>;
    return shown.map(({ comp, inst, def }) => (
      <div
        key={inst.uid}
        className={`st-card st-row st-click ${inst[kind] ? '' : 'excluded'}`}
        onClick={editing ? () => select({ kind: 'cap', uid: inst.uid }) : undefined}
      >
        <div>
          <div className="st-label">
            {multi ? `${comp.label || comp.id} · ` : ''}
            {def?.name ?? inst.capId}
          </div>
          <div className="st-sub">{def ? summary(def, inst, kind) : ''}</div>
        </div>
        {editing && (
          <button
            type="button"
            className={`check ${inst[kind] ? 'on' : ''}`}
            title={inst[kind] ? '빼기' : '넣기'}
            onClick={(e) => {
              e.stopPropagation();
              updateCap(inst.uid, { [kind]: !inst[kind] });
            }}
          >
            {inst[kind] ? <Check size={14} /> : <Plus size={14} />}
          </button>
        )}
      </div>
    ));
  };

  return (
    <div className="st-screen">
      <div className="st-header">
        <ChevronLeft size={22} />
        <div className="st-header-title">{project.deviceLabel || project.name}</div>
        <span />
      </div>
      <div className="st-auto-cols">
        <div>
          <div className="st-section-title">조건 (If)</div>
          <div className="st-cards single">{list('inConditions')}</div>
        </div>
        <div>
          <div className="st-section-title">동작 (Then)</div>
          <div className="st-cards single">{list('inActions')}</div>
        </div>
      </div>
    </div>
  );
}
