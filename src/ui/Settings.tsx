import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronLeft, ChevronRight, GripVertical, Plus } from 'lucide-react';
import { newPreference, PREF_PRESETS, PREF_TYPE_LABEL, PREFERENCE_ID, prefInitial, presetToPrefs, STANDARD_PREFS, standardRef } from '../model/preferences';
import { useStore } from '../model/store';
import type { PreferenceDef, PrefType } from '../model/types';
import { useSim } from '../preview/sim';
import { useUi } from './uiStore';

const TYPES: PrefType[] = ['integer', 'number', 'boolean', 'enumeration', 'string'];

// ---- 상단 추가 막대 ----

export function SettingsControls() {
  const prefs = useStore((s) => s.project.preferences);
  const addPref = useStore((s) => s.addPref);
  const addPrefs = useStore((s) => s.addPrefs);
  const showToast = useStore((s) => s.showToast);
  const taken = prefs.map((p) => p.name);
  return (
    <div className="dash-controls">
      <span className="muted small">추가</span>
      {TYPES.map((t) => (
        <button key={t} type="button" onClick={() => addPref(newPreference(t, taken))}>
          <Plus size={13} /> {PREF_TYPE_LABEL[t]}
        </button>
      ))}
      <select
        value=""
        style={{ width: 'auto' }}
        onChange={(e) => {
          if (e.target.value !== '') addPrefs(presetToPrefs(Number(e.target.value), taken));
        }}
      >
        <option value="">템플릿에서 추가…</option>
        {PREF_PRESETS.map((p, i) => (
          <option key={p.label} value={i}>
            {p.label}
          </option>
        ))}
      </select>
      <select
        value=""
        style={{ width: 'auto' }}
        title="SmartThings가 정의해 둔 설정을 preferenceId로 참조합니다"
        onChange={(e) => {
          const v = e.target.value;
          if (!v) return;
          const id = v === '__custom' ? window.prompt('preferenceId를 입력하세요. (예: tempOffset, ns.myPref)')?.trim() : v;
          if (!id) return;
          if (!PREFERENCE_ID.test(id)) return showToast('preferenceId 형식이 맞지 않습니다.');
          if (taken.includes(id)) return showToast(`'${id}'는 이미 있습니다.`);
          addPref(standardRef(id));
        }}
      >
        <option value="">기본 설정 참조…</option>
        {STANDARD_PREFS.map((s) => (
          <option key={s.id} value={s.id} disabled={taken.includes(s.id)}>
            {s.label} ({s.id})
          </option>
        ))}
        <option value="__custom">직접 입력…</option>
      </select>
    </div>
  );
}

// ---- 설정 화면 미리보기 ----

export function SettingsView() {
  const project = useStore((s) => s.project);
  const editing = useUi((s) => s.mode) === 'edit';
  const prefs = project.preferences;
  return (
    <div className="st-screen">
      <div className="st-header">
        <ChevronLeft size={22} />
        <div className="st-header-title">설정</div>
        <span />
      </div>
      <div className="st-section-title">{project.deviceLabel || project.name}</div>
      {prefs.length === 0 ? (
        editing ? <div className="drop-empty">위의 버튼으로 설정 항목을 추가하세요</div> : <div className="st-card st-sub">설정 항목 없음</div>
      ) : (
        <SortableContext items={prefs.map((p) => p.uid)} strategy={verticalListSortingStrategy}>
          <div className="st-group">
            {prefs.map((p) => (
              <PrefRow key={p.uid} pref={p} />
            ))}
          </div>
        </SortableContext>
      )}
    </div>
  );
}

function PrefRow({ pref }: { pref: PreferenceDef }) {
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const editing = useUi((s) => s.mode) === 'edit';
  const value = useSim((s) => s.values[`pref.${pref.uid}`]);
  const setSim = useSim((s) => s.set);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: pref.uid,
    data: { type: 'pref' },
    disabled: !editing,
  });

  // 정의가 바뀌어 맞지 않는 값이면 초기값으로
  const v = fitValue(pref, value);
  const set = (x: string | number | boolean) => setSim(`pref.${pref.uid}`, x);
  const selected = selection.kind === 'pref' && selection.uid === pref.uid;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`st-pref cap ${selected ? 'selected' : ''} ${isDragging ? 'dragging' : ''}`}
      onClickCapture={editing ? () => select({ kind: 'pref', uid: pref.uid }) : undefined}
    >
      {editing && (
        <div className="pref-handle" {...attributes} {...listeners} title="끌어서 순서 바꾸기">
          <GripVertical size={14} />
        </div>
      )}
      <PrefBody pref={pref} v={v} set={set} editing={editing} />
    </div>
  );
}

function fitValue(p: PreferenceDef, v: unknown): string | number | boolean {
  if (v === undefined) return prefInitial(p);
  if (p.type === 'boolean') return typeof v === 'boolean' ? v : prefInitial(p);
  if (p.type === 'enumeration') return p.options.some((o) => o.key === v) ? (v as string) : prefInitial(p);
  if (p.type === 'string') return typeof v === 'string' ? v : prefInitial(p);
  return typeof v === 'number' ? v : prefInitial(p);
}

function PrefBody({ pref: p, v, set, editing }: { pref: PreferenceDef; v: string | number | boolean; set: (x: string | number | boolean) => void; editing: boolean }) {
  const title = (
    <div className="st-label">
      {p.title}
      {editing && p.required && <span className="req">필수</span>}
      {editing && p.preferenceId && <span className="badge">기본 설정</span>}
    </div>
  );
  const desc = p.description ? <div className="st-sub">{p.description}</div> : null;

  switch (p.type) {
    case 'boolean':
      return (
        <div className="st-pref-body">
          <div>
            {title}
            {desc}
          </div>
          <button type="button" className={`st-toggle ${v ? 'on' : ''}`} onClick={() => set(!v)} aria-pressed={!!v}>
            <span />
          </button>
        </div>
      );
    case 'enumeration':
      return (
        <label className="st-pref-body st-click">
          <div>
            {title}
            <div className="st-sub accent">{p.options.find((o) => o.key === v)?.label ?? String(v)}</div>
            {desc}
          </div>
          <ChevronRight size={18} className="st-dim" />
          <select className="st-native" value={String(v)} onChange={(e) => set(e.target.value)}>
            {p.options.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      );
    case 'integer':
    case 'number':
      return (
        <div className="st-pref-body">
          <div>
            {title}
            {desc ?? <div className="st-sub">{rangeText(p)}</div>}
          </div>
          <input
            className="st-field"
            type="number"
            value={String(v)}
            min={p.min}
            max={p.max}
            step={p.type === 'integer' ? 1 : 'any'}
            onChange={(e) => set(e.target.value === '' ? 0 : Number(e.target.value))}
          />
        </div>
      );
    case 'string':
      return (
        <div className="st-pref-body col">
          <div>
            {title}
            {desc}
          </div>
          {p.stringType === 'paragraph' ? (
            <textarea className="st-field wide" rows={3} value={String(v)} maxLength={p.maxLength} placeholder="입력" onChange={(e) => set(e.target.value)} />
          ) : (
            <input
              className="st-field wide"
              type={p.stringType === 'password' ? 'password' : 'text'}
              value={String(v)}
              maxLength={p.maxLength}
              placeholder="입력"
              onChange={(e) => set(e.target.value)}
            />
          )}
        </div>
      );
  }
}

function rangeText(p: PreferenceDef) {
  if (p.min === undefined && p.max === undefined) return '';
  return `${p.min ?? ''} – ${p.max ?? ''}`;
}
