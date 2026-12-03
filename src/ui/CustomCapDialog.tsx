import { Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { validateCustomCap } from '../export/bundle';
import { allowedDisplayTypes, camelName, customToDef, isTwoStateSwitch, newCustomAttr, setterName } from '../model/custom';
import { useStore } from '../model/store';
import type { CustomAttrSpec, CustomCapSpec, DisplayType, MultiArgCommandDef, ValueType } from '../model/types';
import { simFor } from '../preview/sim';
import { Widget, type SimValue } from '../preview/Widget';

const DISPLAY_LABEL: Record<DisplayType, string> = {
  list: '목록 (list)',
  toggleSwitch: '토글 (toggleSwitch)',
  standbyPowerSwitch: '전원/대기 버튼 (standbyPowerSwitch)',
  state: '상태만 (state)',
  textField: '텍스트 입력 (textField)',
  slider: '슬라이더 (slider)',
  stepper: '+/- 버튼 (stepper)',
  numberField: '숫자 입력 (numberField)',
  switch: 'switch',
  pushButton: 'pushButton',
  playPause: 'playPause',
  colorPicker: 'colorPicker',
};

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));

/** 형태가 바뀌면 표시 방식을 허용 범위로 맞춘다 */
function fixAttr(a: CustomAttrSpec): CustomAttrSpec {
  const allowed = allowedDisplayTypes(a);
  return allowed.includes(a.displayType) ? a : { ...a, displayType: allowed[0] };
}

function blank(): CustomCapSpec {
  return { key: 'mySetting', name: 'My Setting', attributes: [newCustomAttr()], buttons: [], dashboardStateAttr: 'mode' };
}

export function CustomCapDialog({ initial, onClose }: { initial?: CustomCapSpec; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const upsert = useStore((s) => s.upsertCustomCap);
  const [spec, setSpec] = useState<CustomCapSpec>(() => structuredClone(initial ?? blank()));
  const [sim, setSim] = useState<Record<string, SimValue>>({});

  const draft = { ...spec, key: camelName(spec.name) };
  const def = customToDef(draft);
  const issues = validateCustomCap(draft);
  const clash = project.customCaps.some((c) => c.key === draft.key && c.key !== initial?.key);
  const simApi = simFor(sim, (k, v) => setSim((s) => ({ ...s, [k]: v })), 'draft', def.attributes);

  const setAttr = (i: number, patch: Partial<CustomAttrSpec>) =>
    setSpec((s) => ({ ...s, attributes: s.attributes.map((a, j) => (j === i ? fixAttr({ ...a, ...patch }) : a)) }));
  const removeAttr = (i: number) => setSpec((s) => ({ ...s, attributes: s.attributes.filter((_, j) => j !== i) }));
  const addAttr = () => {
    let n = spec.attributes.length + 1;
    while (spec.attributes.some((a) => a.name === `value${n}`)) n++;
    setSpec((s) => ({
      ...s,
      attributes: [...s.attributes, { name: `value${n}`, type: 'integer', enum: [], min: 0, max: 100, step: 1, settable: true, displayType: 'slider', label: `Value ${n}` }],
    }));
  };

  const save = () => {
    upsert(draft, initial?.key);
    onClose();
  };

  const toggleAttrs = spec.attributes.filter((a) => isTwoStateSwitch(a.displayType));
  const multis = spec.multiCommands ?? [];
  const setMulti = (i: number, patch: Partial<MultiArgCommandDef>) =>
    setSpec((s) => ({ ...s, multiCommands: (s.multiCommands ?? []).map((m, j) => (j === i ? { ...m, ...patch } : m)) }));
  // 인자 순서는 속성 순서를 따른다
  const toggleArg = (i: number, name: string, on: boolean) =>
    setMulti(i, { args: spec.attributes.map((a) => a.name).filter((n) => (n === name ? on : multis[i].args.includes(n))) });

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide-modal">
        <div className="modal-head">
          <h2>{initial ? '커스텀 capability 편집' : '새 커스텀 capability'}</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="cc-body">
          <div className="cc-form">
            <label className="field">
              <span className="field-label">이름 (영문)</span>
              <input value={spec.name} onChange={(e) => setSpec({ ...spec, name: e.target.value })} />
              <span className="field-hint mono">
                id: {project.namespace || 'namespace'}.{draft.key || '?'}
              </span>
            </label>

            <div className="cc-section-title">
              속성 (상태값)
              <button type="button" className="link-btn" onClick={addAttr}>
                <Plus size={13} /> 속성 추가
              </button>
            </div>
            {spec.attributes.map((a, i) => (
              <div key={i} className="cc-attr">
                <div className="cc-grid">
                  <label className="field">
                    <span className="field-label">이름</span>
                    <input className="mono" value={a.name} onChange={(e) => setAttr(i, { name: e.target.value.trim() })} />
                  </label>
                  <label className="field">
                    <span className="field-label">화면 라벨</span>
                    <input value={a.label} onChange={(e) => setAttr(i, { label: e.target.value })} />
                  </label>
                  <label className="field">
                    <span className="field-label">값 종류</span>
                    <select
                      value={a.type}
                      onChange={(e) => {
                        const type = e.target.value as ValueType;
                        setAttr(i, type === 'string' ? { type } : { type, min: a.min ?? 0, max: a.max ?? 100, step: a.step ?? 1 });
                      }}
                    >
                      <option value="string">문자열</option>
                      <option value="integer">정수</option>
                      <option value="number">실수</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">표시 방식</span>
                    <select value={a.displayType} onChange={(e) => setAttr(i, { displayType: e.target.value as DisplayType })}>
                      {allowedDisplayTypes(a).map((d) => (
                        <option key={d} value={d}>
                          {DISPLAY_LABEL[d]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="check-row">
                  <input type="checkbox" checked={a.settable} onChange={(e) => setAttr(i, { settable: e.target.checked })} />
                  앱에서 바꿀 수 있음 <span className="muted mono">{a.settable ? `(명령 ${setterName(a.name)})` : '(읽기 전용)'}</span>
                </label>

                {a.type === 'string' ? (
                  <div className="cc-enum">
                    <div className="muted small">값 목록 (비우면 자유 텍스트)</div>
                    {a.enum.map((o, k) => (
                      <div key={k} className="cc-enum-row">
                        <input
                          className="mono"
                          placeholder="값 (key)"
                          value={o.key}
                          onChange={(e) => setAttr(i, { enum: a.enum.map((x, m) => (m === k ? { ...x, key: e.target.value } : x)) })}
                        />
                        <input
                          placeholder="표시 이름"
                          value={o.label}
                          onChange={(e) => setAttr(i, { enum: a.enum.map((x, m) => (m === k ? { ...x, label: e.target.value } : x)) })}
                        />
                        <button type="button" className="icon-btn" onClick={() => setAttr(i, { enum: a.enum.filter((_, m) => m !== k) })}>
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                    <button type="button" className="link-btn" onClick={() => setAttr(i, { enum: [...a.enum, { key: `value${a.enum.length + 1}`, label: `Value ${a.enum.length + 1}` }] })}>
                      <Plus size={13} /> 값 추가
                    </button>
                  </div>
                ) : (
                  <div className="cc-grid four">
                    {(['min', 'max', 'step'] as const).map((k) => (
                      <label key={k} className="field">
                        <span className="field-label">{{ min: '최소', max: '최대', step: '간격' }[k]}</span>
                        <input type="number" value={a[k] ?? ''} onChange={(e) => setAttr(i, { [k]: num(e.target.value) })} />
                      </label>
                    ))}
                    <label className="field">
                      <span className="field-label">단위</span>
                      <input value={a.unit ?? ''} placeholder="%, °C…" onChange={(e) => setAttr(i, { unit: e.target.value || undefined })} />
                    </label>
                  </div>
                )}
                <button type="button" className="link-btn danger" onClick={() => removeAttr(i)}>
                  <Trash2 size={13} /> 속성 삭제
                </button>
              </div>
            ))}

            <div className="cc-section-title">
              버튼 (인자 없는 명령)
              <button
                type="button"
                className="link-btn"
                onClick={() => setSpec({ ...spec, buttons: [...spec.buttons, { command: `action${spec.buttons.length + 1}`, label: `Action ${spec.buttons.length + 1}` }] })}
              >
                <Plus size={13} /> 버튼 추가
              </button>
            </div>
            {spec.buttons.map((b, i) => (
              <div key={i} className="cc-enum-row">
                <input
                  className="mono"
                  placeholder="명령 이름"
                  value={b.command}
                  onChange={(e) => setSpec({ ...spec, buttons: spec.buttons.map((x, j) => (j === i ? { ...x, command: e.target.value.trim() } : x)) })}
                />
                <input
                  placeholder="버튼 글자"
                  value={b.label}
                  onChange={(e) => setSpec({ ...spec, buttons: spec.buttons.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                />
                <button type="button" className="icon-btn" onClick={() => setSpec({ ...spec, buttons: spec.buttons.filter((_, j) => j !== i) })}>
                  <X size={14} />
                </button>
              </div>
            ))}

            <div className="cc-section-title">
              여러 값 명령 (자동화 동작 전용)
              <button
                type="button"
                className="link-btn"
                onClick={() => setSpec({ ...spec, multiCommands: [...multis, { command: `setValues${multis.length + 1}`, label: `Set values ${multis.length + 1}`, args: [] }] })}
              >
                <Plus size={13} /> 명령 추가
              </button>
            </div>
            {multis.length > 0 && <div className="muted small">루틴의 동작에서 고른 속성들을 한 번에 입력받아 명령 하나로 보냅니다 (multiArgCommand). 상세 화면에는 보이지 않습니다.</div>}
            {multis.map((m, i) => (
              <div key={i} className="cc-attr">
                <div className="cc-enum-row">
                  <input className="mono" placeholder="명령 이름" value={m.command} onChange={(e) => setMulti(i, { command: e.target.value.trim() })} />
                  <input placeholder="루틴에 보일 이름" value={m.label} onChange={(e) => setMulti(i, { label: e.target.value })} />
                  <button type="button" className="icon-btn" onClick={() => setSpec({ ...spec, multiCommands: multis.filter((_, j) => j !== i) })}>
                    <X size={14} />
                  </button>
                </div>
                <div className="muted small">인자로 쓸 속성</div>
                {spec.attributes.map((a) => (
                  <label key={a.name} className="check-row">
                    <input type="checkbox" checked={m.args.includes(a.name)} onChange={(e) => toggleArg(i, a.name, e.target.checked)} />
                    <span className="mono">{a.name}</span> <span className="muted">{a.label}</span>
                  </label>
                ))}
              </div>
            ))}

            <div className="cc-section-title">대시보드</div>
            <div className="cc-grid">
              <label className="field">
                <span className="field-label">상태 문구로 쓸 속성</span>
                <select value={spec.dashboardStateAttr ?? ''} onChange={(e) => setSpec({ ...spec, dashboardStateAttr: e.target.value || undefined })}>
                  <option value="">(없음)</option>
                  {spec.attributes.map((a) => (
                    <option key={a.name}>{a.name}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">버튼으로 쓸 속성</span>
                <select value={spec.dashboardActionAttr ?? ''} onChange={(e) => setSpec({ ...spec, dashboardActionAttr: e.target.value || undefined })}>
                  <option value="">(없음)</option>
                  {toggleAttrs.map((a) => (
                    <option key={a.name}>{a.name}</option>
                  ))}
                </select>
                <span className="field-hint">toggleSwitch / standbyPowerSwitch 속성만 고를 수 있습니다.</span>
              </label>
            </div>
          </div>

          <div className="cc-preview">
            <div className="muted small">미리보기</div>
            <div className="device phone st-light embed">
              <div className="st-screen">
                <div className="st-cards single">
                  {def.widgets.map((w, i) => (
                    <Widget key={i} w={w} attrs={def.attributes} sim={simApi} />
                  ))}
                </div>
              </div>
            </div>
            {(issues.length > 0 || clash) && (
              <ul className="issues">
                {clash && <li className="error">같은 id의 커스텀 capability가 이미 있습니다.</li>}
                {issues.map((x, i) => (
                  <li key={i} className={x.level}>
                    {x.msg}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" onClick={onClose}>
            취소
          </button>
          <button type="button" className="primary" disabled={issues.some((x) => x.level === 'error') || clash} onClick={save}>
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
