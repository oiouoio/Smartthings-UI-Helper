import { useDraggable } from '@dnd-kit/core';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { STANDARD_CAPS } from '../model/catalog';
import { camelName, customToDef } from '../model/custom';
import { CUSTOM_TEMPLATES } from '../model/templates';
import { findCap, useStore } from '../model/store';
import type { CapabilityDef, CustomCapSpec } from '../model/types';

/** 지금 선택된 컴포넌트 (없으면 main) */
function useTargetComp() {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  if (selection.kind === 'component') return selection.uid;
  if (selection.kind === 'cap') return findCap(project, selection.uid)?.comp.uid ?? project.components[0]?.uid;
  return project.components[0]?.uid;
}

function PaletteItem({ def, extra }: { def: CapabilityDef; extra?: React.ReactNode }) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: `pal:${def.id}`, data: { type: 'palette', capId: def.id } });
  const addCap = useStore((s) => s.addCap);
  const target = useTargetComp();
  return (
    <div ref={setNodeRef} className={`pal-item ${isDragging ? 'dragging' : ''}`} {...attributes} {...listeners} title={def.description ?? def.id}>
      <div className="pal-text">
        <div className="pal-name">{def.name}</div>
        <div className="pal-id">{def.custom ? '커스텀' : def.id}</div>
      </div>
      {extra}
      <button
        type="button"
        className="icon-btn"
        title="선택한 컴포넌트에 추가"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => target && addCap(target, def.id)}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

export function Palette({ onEditCustom }: { onEditCustom: (spec?: CustomCapSpec) => void }) {
  const [q, setQ] = useState('');
  const customCaps = useStore((s) => s.project.customCaps);
  const removeCustomCap = useStore((s) => s.removeCustomCap);
  const addCustomAndPlace = useStore((s) => s.addCustomAndPlace);
  const target = useTargetComp();

  const addTemplate = (i: number) => {
    const t = CUSTOM_TEMPLATES[i];
    const keys = customCaps.map((c) => c.key);
    let name = t.baseName;
    for (let n = 2; keys.includes(camelName(name)); n++) name = `${t.baseName} ${n}`;
    if (target) addCustomAndPlace(t.make(name, camelName(name)), target);
  };

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const match = (d: CapabilityDef) => !needle || d.name.toLowerCase().includes(needle) || d.id.toLowerCase().includes(needle);
    const map = new Map<string, CapabilityDef[]>();
    for (const d of STANDARD_CAPS.filter(match)) map.set(d.group, [...(map.get(d.group) ?? []), d]);
    return [...map.entries()];
  }, [q]);

  return (
    <aside className="palette">
      <div className="search">
        <Search size={14} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="capability 검색" />
      </div>
      <div className="pal-scroll">
        <div className="pal-group">
          <div className="pal-group-title">
            커스텀
            <button type="button" className="link-btn" onClick={() => onEditCustom()}>
              <Plus size={13} /> 새로 만들기
            </button>
          </div>
          <select
            className="pal-template"
            value=""
            onChange={(e) => {
              if (e.target.value !== '') addTemplate(Number(e.target.value));
            }}
          >
            <option value="">템플릿으로 만들기…</option>
            {CUSTOM_TEMPLATES.map((t, i) => (
              <option key={t.label} value={i}>
                {t.label}
              </option>
            ))}
          </select>
          {customCaps.length === 0 && <div className="muted small pad">직접 만든 capability가 여기에 보입니다.</div>}
          {customCaps.map((spec) => (
            <PaletteItem
              key={spec.key}
              def={customToDef(spec)}
              extra={
                <>
                  <button type="button" className="icon-btn" title="편집" onPointerDown={(e) => e.stopPropagation()} onClick={() => onEditCustom(spec)}>
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="삭제"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      if (confirm(`'${spec.name}'을 삭제할까요? 배치된 것도 함께 지워집니다.`)) removeCustomCap(spec.key);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              }
            />
          ))}
        </div>
        {groups.map(([group, defs]) => (
          <div key={group} className="pal-group">
            <div className="pal-group-title">{group}</div>
            {defs.map((d) => (
              <PaletteItem key={d.id} def={d} />
            ))}
          </div>
        ))}
      </div>
    </aside>
  );
}

