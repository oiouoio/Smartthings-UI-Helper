import { Plus, Trash2, X } from 'lucide-react';
import { validatePreference } from '../export/bundle';
import { changeType, luaPrefAccess, PREF_TYPE_LABEL, STANDARD_PREFS, standardRef } from '../model/preferences';
import { useStore } from '../model/store';
import type { PreferenceDef, PrefType } from '../model/types';

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));

export function PrefPanel({ uid, onBack }: { uid: string; onBack: () => void }) {
  const prefs = useStore((s) => s.project.preferences);
  const { updatePref, removePref } = useStore.getState();
  const p = prefs.find((x) => x.uid === uid);
  if (!p) return null;
  const set = (patch: Partial<PreferenceDef>) => updatePref(uid, patch);
  const issues = validatePreference(p, prefs);

  return (
    <div className="panel">
      <button type="button" className="back-link" onClick={onBack}>
        ← 기기 설정
      </button>
      <h3>설정 항목</h3>
      <div className="muted small mono">{luaPrefAccess(p.name)}</div>

      {p.preferenceId !== undefined ? (
        <RefFields p={p} set={set} />
      ) : (
        <>
          <label className="field">
            <span className="field-label">이름 (코드에서 쓰는 키)</span>
            <input className="mono" value={p.name} onChange={(e) => set({ name: e.target.value.trim() })} />
          </label>
          <label className="field">
            <span className="field-label">제목</span>
            <input value={p.title} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <label className="field">
            <span className="field-label">설명</span>
            <input value={p.description ?? ''} placeholder="(선택)" onChange={(e) => set({ description: e.target.value || undefined })} />
          </label>
          <label className="field">
            <span className="field-label">종류</span>
            <select value={p.type} onChange={(e) => updatePref(uid, (x) => changeType(x, e.target.value as PrefType))}>
              {(Object.keys(PREF_TYPE_LABEL) as PrefType[]).map((t) => (
                <option key={t} value={t}>
                  {PREF_TYPE_LABEL[t]} ({t})
                </option>
              ))}
            </select>
          </label>
          <label className="check-row">
            <input type="checkbox" checked={p.required} onChange={(e) => set({ required: e.target.checked })} />
            필수 입력
          </label>

          <h4>값</h4>
          <TypeFields p={p} set={set} />
        </>
      )}

      {issues.length > 0 && (
        <ul className="issues inline">
          {issues.map((x, i) => (
            <li key={i} className={x.level}>
              {x.msg.replace(/^설정 '[^']*': /, '')}
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="wide danger" onClick={() => removePref(uid)}>
        <Trash2 size={14} /> 이 설정 빼기
      </button>
    </div>
  );
}

function TypeFields({ p, set }: { p: PreferenceDef; set: (patch: Partial<PreferenceDef>) => void }) {
  switch (p.type) {
    case 'integer':
    case 'number':
      return (
        <div className="ov-nums">
          <NumField label="최소" value={p.min} onChange={(v) => set({ min: v })} />
          <NumField label="최대" value={p.max} onChange={(v) => set({ max: v })} />
          <NumField label="기본값" value={typeof p.default === 'number' ? p.default : undefined} onChange={(v) => set({ default: v })} />
        </div>
      );
    case 'boolean':
      return (
        <label className="check-row">
          <input type="checkbox" checked={p.default === true} onChange={(e) => set({ default: e.target.checked })} />
          기본값: 켜짐
        </label>
      );
    case 'enumeration':
      return (
        <>
          <div className="muted small">선택지 (값 / 표시 이름)</div>
          {p.options.map((o, i) => (
            <div key={i} className="cc-enum-row">
              <input className="mono" value={o.key} onChange={(e) => set({ options: p.options.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)) })} />
              <input value={o.label} onChange={(e) => set({ options: p.options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
              <button type="button" className="icon-btn" onClick={() => set({ options: p.options.filter((_, j) => j !== i) })}>
                <X size={14} />
              </button>
            </div>
          ))}
          <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => set({ options: [...p.options, { key: String(p.options.length), label: `Option ${p.options.length + 1}` }] })}>
            <Plus size={13} /> 선택지 추가
          </button>
          <label className="field">
            <span className="field-label">기본값</span>
            <select value={p.default === undefined ? '' : String(p.default)} onChange={(e) => set({ default: e.target.value === '' ? undefined : e.target.value })}>
              <option value="">(없음)</option>
              {p.options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </>
      );
    case 'string':
      return (
        <>
          <label className="field">
            <span className="field-label">입력 형태</span>
            <select value={p.stringType ?? 'text'} onChange={(e) => set({ stringType: e.target.value as PreferenceDef['stringType'] })}>
              <option value="text">한 줄 (text)</option>
              <option value="paragraph">여러 줄 (paragraph)</option>
              <option value="password">비밀번호 (password)</option>
            </select>
          </label>
          <div className="ov-nums">
            <NumField label="최소 길이" value={p.minLength} onChange={(v) => set({ minLength: v })} />
            <NumField label="최대 길이" value={p.maxLength} onChange={(v) => set({ maxLength: v })} />
          </div>
          <label className="field">
            <span className="field-label">기본값</span>
            <input value={typeof p.default === 'string' ? p.default : ''} onChange={(e) => set({ default: e.target.value })} />
          </label>
        </>
      );
  }
}

function NumField({ label, value, onChange }: { label: string; value?: number; onChange: (v?: number) => void }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input type="number" value={value ?? ''} onChange={(e) => onChange(num(e.target.value))} />
    </label>
  );
}

/** 기본 설정 참조: 내보내는 것은 preferenceId뿐. 나머지는 미리보기용. */
function RefFields({ p, set }: { p: PreferenceDef; set: (patch: Partial<PreferenceDef>) => void }) {
  const updatePref = useStore((s) => s.updatePref);
  const known = STANDARD_PREFS.find((s) => s.id === p.preferenceId);
  return (
    <>
      <p className="muted small">
        SmartThings가 정의해 둔 설정을 참조합니다. 프로필에는 <span className="mono">preferenceId</span>와 <span className="mono">explicit: true</span>만 들어가고, 제목과 값 범위는 SmartThings가 정합니다.
      </p>
      <label className="field">
        <span className="field-label">preferenceId</span>
        <select
          value={known ? p.preferenceId : '__custom'}
          onChange={(e) => {
            if (e.target.value !== '__custom') updatePref(p.uid, () => standardRef(e.target.value, p.uid));
          }}
        >
          {STANDARD_PREFS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label} ({s.id})
            </option>
          ))}
          <option value="__custom">직접 입력</option>
        </select>
      </label>
      {!known && (
        <label className="field">
          <span className="field-label">직접 입력한 id</span>
          <input className="mono" value={p.preferenceId} onChange={(e) => set({ preferenceId: e.target.value.trim(), name: e.target.value.trim() })} />
          <span className="field-hint">다른 조직의 설정(예: ns.myPref)은 그 조직이 허용해야 쓸 수 있습니다.</span>
        </label>
      )}

      <h4>미리보기용 (내보내지 않음)</h4>
      <label className="field">
        <span className="field-label">제목</span>
        <input value={p.title} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <label className="field">
        <span className="field-label">종류</span>
        <select value={p.type} onChange={(e) => updatePref(p.uid, (x) => ({ ...changeType(x, e.target.value as PrefType), preferenceId: x.preferenceId }))}>
          {(Object.keys(PREF_TYPE_LABEL) as PrefType[]).map((t) => (
            <option key={t} value={t}>
              {PREF_TYPE_LABEL[t]} ({t})
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="wide"
        title="참조를 끊고 이 항목을 직접 정의합니다"
        onClick={() => updatePref(p.uid, ({ preferenceId: _id, ...rest }) => ({ ...rest, name: rest.name.replace(/\./g, '') }))}
      >
        직접 정의로 바꾸기
      </button>
    </>
  );
}
