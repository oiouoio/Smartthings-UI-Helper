import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { CATEGORIES } from '../model/catalog';
import { CUSTOM_PREFIX, resolveCap } from '../model/custom';
import { findCap, useStore } from '../model/store';
import { PrefPanel } from './PrefPanel';
import type { AttrOverride, AttributeDef, CustomCapSpec } from '../model/types';

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Inspector({ onEditCustom }: { onEditCustom: (spec?: CustomCapSpec) => void }) {
  const selection = useStore((s) => s.selection);
  return (
    <aside className="inspector">
      {selection.kind === 'pref' ? (
        <PrefPanel uid={selection.uid} onBack={() => useStore.getState().select({ kind: 'none' })} />
      ) : selection.kind === 'cap' ? (
        <CapPanel uid={selection.uid} onEditCustom={onEditCustom} />
      ) : selection.kind === 'component' ? (
        <ComponentPanel uid={selection.uid} />
      ) : (
        <DevicePanel />
      )}
    </aside>
  );
}

// ---- 기기 설정 ----

function DevicePanel() {
  const p = useStore((s) => s.project);
  const updateMeta = useStore((s) => s.updateMeta);
  const addComponent = useStore((s) => s.addComponent);
  const select = useStore((s) => s.select);
  return (
    <div className="panel">
      <h3>기기 설정</h3>
      <Field label="프로필 이름" hint="profiles/<이름>.yml 로 저장됩니다.">
        <input value={p.name} onChange={(e) => updateMeta({ name: e.target.value })} />
      </Field>
      <Field label="미리보기 기기 이름">
        <input value={p.deviceLabel} onChange={(e) => updateMeta({ deviceLabel: e.target.value })} />
      </Field>
      <Field label="카테고리" hint="아이콘과 기기 종류를 정합니다.">
        <select value={p.category} onChange={(e) => updateMeta({ category: e.target.value })}>
          {CATEGORIES.map((c) => (
            <option key={c.name}>{c.name}</option>
          ))}
        </select>
      </Field>
      <Field label="ocfDeviceType">
        <input value={p.ocfDeviceType} onChange={(e) => updateMeta({ ocfDeviceType: e.target.value })} />
      </Field>
      <Field label="mnmn">
        <input value={p.mnmn} onChange={(e) => updateMeta({ mnmn: e.target.value })} />
      </Field>
      <Field label="네임스페이스" hint="커스텀 capability id 앞부분. 예: streetsmart12345">
        <input value={p.namespace} placeholder="(커스텀을 쓸 때 필요)" onChange={(e) => updateMeta({ namespace: e.target.value.trim() })} />
      </Field>

      <h3>
        컴포넌트
        <button type="button" className="link-btn" onClick={addComponent}>
          <Plus size={13} /> 추가
        </button>
      </h3>
      <div className="comp-list">
        {p.components.map((c) => (
          <button key={c.uid} type="button" className="comp-row" onClick={() => select({ kind: 'component', uid: c.uid })}>
            <b>{c.id}</b> <span className="muted">{c.label}</span>
            <span className="muted right">{c.caps.length}개</span>
          </button>
        ))}
      </div>
      <p className="muted small">캔버스에서 카드나 컴포넌트 이름표를 누르면 여기서 자세히 바꿀 수 있습니다.</p>
    </div>
  );
}

// ---- 컴포넌트 ----

function ComponentPanel({ uid }: { uid: string }) {
  const p = useStore((s) => s.project);
  const { updateComponent, removeComponent, moveComponent, select } = useStore.getState();
  const comp = p.components.find((c) => c.uid === uid);
  if (!comp) return <DevicePanel />;
  const isMain = p.components[0].uid === uid;
  return (
    <div className="panel">
      <BackLink onClick={() => select({ kind: 'none' })} />
      <h3>컴포넌트</h3>
      <Field label="id" hint={isMain ? '첫 컴포넌트는 main이어야 합니다.' : '영문/숫자만. 예: switch1'}>
        <input value={comp.id} disabled={isMain} onChange={(e) => updateComponent(uid, { id: e.target.value.trim() })} />
      </Field>
      <Field label="표시 이름">
        <input value={comp.label} onChange={(e) => updateComponent(uid, { label: e.target.value })} />
      </Field>
      {!isMain && (
        <div className="row-btns">
          <button type="button" onClick={() => moveComponent(uid, -1)}>
            <ArrowUp size={14} /> 위로
          </button>
          <button type="button" onClick={() => moveComponent(uid, 1)}>
            <ArrowDown size={14} /> 아래로
          </button>
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (!comp.caps.length || confirm(`'${comp.id}'와 안의 capability ${comp.caps.length}개를 지울까요?`)) removeComponent(uid);
            }}
          >
            <Trash2 size={14} /> 삭제
          </button>
        </div>
      )}
    </div>
  );
}

// ---- capability ----

function CapPanel({ uid, onEditCustom }: { uid: string; onEditCustom: (spec?: CustomCapSpec) => void }) {
  const p = useStore((s) => s.project);
  const { updateCap, removeCap, select, setDashboard } = useStore.getState();
  const found = findCap(p, uid);
  if (!found) return <DevicePanel />;
  const { cap, comp } = found;
  const def = resolveCap(p, cap.capId);
  const spec = cap.capId.startsWith(CUSTOM_PREFIX) ? p.customCaps.find((s) => CUSTOM_PREFIX + s.key === cap.capId) : undefined;
  const isState = p.dashboard.state?.capUid === uid;
  const isAction = p.dashboard.action?.capUid === uid;

  const setOverride = (attr: string, o: AttrOverride) => {
    const next = { ...cap.overrides };
    const clean = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as AttrOverride;
    if (Object.keys(clean).length) next[attr] = clean;
    else delete next[attr];
    updateCap(uid, { overrides: next });
  };

  return (
    <div className="panel">
      <BackLink onClick={() => select({ kind: 'none' })} />
      <h3>{def?.name ?? cap.capId}</h3>
      <div className="muted small mono">
        {comp.id} / {spec ? `${p.namespace || 'namespace'}.${spec.key}` : cap.capId}
      </div>
      {def?.description && <p className="muted small">{def.description}</p>}
      {spec && (
        <button type="button" className="wide" onClick={() => onEditCustom(spec)}>
          <Pencil size={14} /> 커스텀 capability 편집
        </button>
      )}

      <h4>보이기</h4>
      <Check label="상세 화면에 표시" checked={cap.showInDetail} disabled={def ? !def.widgets.length : false} onChange={(v) => updateCap(uid, { showInDetail: v })} />
      <Check label="자동화 조건으로 사용" checked={cap.inConditions} disabled={def ? !def.canCondition : false} onChange={(v) => updateCap(uid, { inConditions: v })} />
      <Check label="자동화 동작으로 사용" checked={cap.inActions} disabled={def ? !def.canAction : false} onChange={(v) => updateCap(uid, { inActions: v })} />

      <h4>대시보드</h4>
      <Check label="대시보드 상태 문구로 사용" checked={isState} disabled={!def?.dashboardState} onChange={(v) => setDashboard('state', v ? uid : undefined)} />
      <Check label="대시보드 버튼으로 사용" checked={isAction} disabled={!def?.dashboardAction} onChange={(v) => setDashboard('action', v ? uid : undefined)} />

      {def && def.attributes.length > 0 && (
        <>
          <h4>범위·값 제한</h4>
          <p className="muted small">프로필의 config.values로 내보냅니다. 비우면 기본값.</p>
          {def.attributes.map((a) => (
            <OverrideEditor key={a.name} attr={a} value={cap.overrides[a.name]} onChange={(o) => setOverride(a.name, o)} />
          ))}
        </>
      )}

      <button type="button" className="wide danger" onClick={() => removeCap(uid)}>
        <Trash2 size={14} /> 이 capability 빼기
      </button>
    </div>
  );
}

function OverrideEditor({ attr, value, onChange }: { attr: AttributeDef; value?: AttrOverride; onChange: (o: AttrOverride) => void }) {
  const o = value ?? {};
  if (attr.enum) {
    const enabled = o.enabledValues ?? attr.enum.map((e) => e.key);
    const toggle = (k: string) => {
      const next = enabled.includes(k) ? enabled.filter((x) => x !== k) : [...enabled, k];
      const all = attr.enum!.every((e) => next.includes(e.key));
      onChange({ ...o, enabledValues: all ? undefined : attr.enum!.filter((e) => next.includes(e.key)).map((e) => e.key) });
    };
    return (
      <div className="ov">
        <div className="ov-name mono">{attr.name}</div>
        <div className="chips">
          {attr.enum.map((e) => (
            <button key={e.key} type="button" className={`chip ${enabled.includes(e.key) ? 'on' : ''}`} onClick={() => toggle(e.key)}>
              {e.label}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (attr.type === 'string') return null;
  return (
    <div className="ov">
      <div className="ov-name mono">
        {attr.name} {attr.unit && <span className="muted">({attr.unit})</span>}
      </div>
      <div className="ov-nums">
        <input type="number" placeholder={`최소 ${attr.min ?? ''}`} value={o.min ?? ''} onChange={(e) => onChange({ ...o, min: num(e.target.value) })} />
        <input type="number" placeholder={`최대 ${attr.max ?? ''}`} value={o.max ?? ''} onChange={(e) => onChange({ ...o, max: num(e.target.value) })} />
        <input type="number" placeholder={`간격 ${attr.step ?? ''}`} value={o.step ?? ''} onChange={(e) => onChange({ ...o, step: num(e.target.value) })} />
      </div>
    </div>
  );
}

function Check({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`check-row ${disabled ? 'disabled' : ''}`}>
      <input type="checkbox" checked={checked && !disabled} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="back-link" onClick={onClick}>
      ← 기기 설정
    </button>
  );
}

