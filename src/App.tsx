import { DndContext, DragOverlay, PointerSensor, pointerWithin, closestCenter, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragMoveEvent } from '@dnd-kit/core';
import { Download, FilePlus2, FileUp, Redo2, Save, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { safeFileName } from './export/common';
import { importText } from './export/importer';
import { resolveCap } from './model/custom';
import { defaultProject, findCap, useStore } from './model/store';
import type { CustomCapSpec } from './model/types';
import { Canvas } from './ui/Canvas';
import { CustomCapDialog } from './ui/CustomCapDialog';
import { download, ExportDialog } from './ui/ExportDialog';
import { Inspector } from './ui/Inspector';
import { Palette } from './ui/Palette';
import { useDrag } from './ui/uiStore';

// 포인터가 들어간 영역을 먼저 보고, 없으면 가장 가까운 것
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const caps = hits.filter((h) => !String(h.id).startsWith('comp:'));
  if (caps.length) return caps;
  if (hits.length) return hits;
  return closestCenter(args);
};

export default function App() {
  const [customEdit, setCustomEdit] = useState<{ spec?: CustomCapSpec } | null>(null);
  const [exporting, setExporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { project, past, future, undo, redo, loadProject, addCap, moveCap, toast, showToast } = useStore();
  const drag = useDrag();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  // 단축키: Ctrl+Z / Ctrl+Shift+Z / Delete
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const sel = useStore.getState().selection;
        if (sel.kind === 'cap') useStore.getState().removeCap(sel.uid);
        if (sel.kind === 'pref') useStore.getState().removePref(sel.uid);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => showToast(undefined), 2500);
    return () => clearTimeout(t);
  }, [toast, showToast]);

  const onDragMove = (e: DragMoveEvent) => {
    const over = e.over;
    const rect = e.active.rect.current.translated;
    const after = !!(over && rect && rect.top + rect.height / 2 > over.rect.top + over.rect.height / 2);
    drag.set({ overId: over ? String(over.id) : undefined, after });
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    const after = useDrag.getState().after;
    document.body.classList.remove('is-dragging');
    drag.set({ activeId: undefined, overId: undefined });
    if (!over) return;
    const a = active.data.current as { type: string; capId?: string } | undefined;
    // 설정 항목 순서 바꾸기
    if (a?.type === 'pref') {
      const prefs = useStore.getState().project.preferences;
      const to = prefs.findIndex((x) => x.uid === over.id);
      if (to >= 0) useStore.getState().movePref(String(active.id), to);
      return;
    }
    const o = over.data.current as { type: string; compUid: string } | undefined;
    if (!a || !o) return;

    const p = useStore.getState().project;
    const comp = p.components.find((c) => c.uid === o.compUid);
    if (!comp) return;
    const overIndex = o.type === 'cap' ? comp.caps.findIndex((c) => c.uid === over.id) : comp.caps.length;

    if (a.type === 'palette' && a.capId) {
      addCap(comp.uid, a.capId, o.type === 'cap' ? overIndex + (after ? 1 : 0) : overIndex);
      return;
    }
    if (a.type === 'cap') {
      const from = findCap(p, String(active.id));
      if (!from || active.id === over.id) return;
      if (from.comp.uid === comp.uid) moveCap(String(active.id), comp.uid, o.type === 'cap' ? overIndex : comp.caps.length - 1);
      else moveCap(String(active.id), comp.uid, o.type === 'cap' ? overIndex + (after ? 1 : 0) : overIndex);
    }
  };

  const activeLabel = (() => {
    const id = drag.activeId;
    if (!id) return null;
    if (id.startsWith('pal:')) return resolveCap(project, id.slice(4))?.name ?? id.slice(4);
    const f = findCap(project, id);
    return f ? resolveCap(project, f.cap.capId)?.name ?? f.cap.capId : null;
  })();

  const openFile = async (file: File) => {
    try {
      loadProject(importText(await file.text(), useStore.getState().project));
      showToast(`'${file.name}'을 불러왔습니다.`);
    } catch (err) {
      showToast(`불러오기 실패: ${(err as Error).message}`);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          SmartThings <b>UI Helper</b>
        </div>
        <div className="proj-name">{project.name}</div>
        <div className="spacer" />
        <button type="button" className="icon-btn" title="되돌리기 (Ctrl+Z)" disabled={!past.length} onClick={undo}>
          <Undo2 size={17} />
        </button>
        <button type="button" className="icon-btn" title="다시하기 (Ctrl+Shift+Z)" disabled={!future.length} onClick={redo}>
          <Redo2 size={17} />
        </button>
        <span className="divider" />
        <button
          type="button"
          onClick={() => {
            if (confirm('지금 프로젝트를 버리고 새로 시작할까요? (되돌리기 가능)')) loadProject(defaultProject());
          }}
        >
          <FilePlus2 size={15} /> 새로
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} title="project.st-ui.json 또는 profiles/*.yml">
          <FileUp size={15} /> 열기
        </button>
        <button type="button" onClick={() => download(`${safeFileName(project.name)}.st-ui.json`, JSON.stringify(project, null, 2), 'application/json')}>
          <Save size={15} /> 저장
        </button>
        <button type="button" className="primary" onClick={() => setExporting(true)}>
          <Download size={15} /> Export
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.yml,.yaml"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) openFile(f);
            e.target.value = '';
          }}
        />
      </header>

      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={(e) => {
          document.body.classList.add('is-dragging');
          drag.set({ activeId: String(e.active.id) });
        }}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          document.body.classList.remove('is-dragging');
          drag.set({ activeId: undefined, overId: undefined });
        }}
      >
        <div className="workspace">
          <Palette onEditCustom={(spec) => setCustomEdit({ spec })} />
          <Canvas />
          <Inspector onEditCustom={(spec) => setCustomEdit({ spec })} />
        </div>
        <DragOverlay dropAnimation={null}>{activeLabel && drag.activeId?.startsWith('pal:') ? <div className="drag-ghost">{activeLabel}</div> : null}</DragOverlay>
      </DndContext>

      {customEdit && <CustomCapDialog initial={customEdit.spec} onClose={() => setCustomEdit(null)} />}
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
