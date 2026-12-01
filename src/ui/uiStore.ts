import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Tab = 'detail' | 'dashboard' | 'automation' | 'settings';

interface UiState {
  tab: Tab;
  mode: 'edit' | 'preview';
  frame: 'phone' | 'tablet';
  theme: 'light' | 'dark';
  set(patch: Partial<Omit<UiState, 'set'>>): void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      tab: 'detail',
      mode: 'edit',
      frame: 'tablet',
      theme: 'light',
      set: (patch) => set(patch),
    }),
    { name: 'st-ui-helper-view', partialize: ({ set: _s, ...rest }) => rest },
  ),
);

/** 드래그 중 표시용 상태 */
interface DragState {
  activeId?: string;
  overId?: string;
  after: boolean;
  set(patch: Partial<Omit<DragState, 'set'>>): void;
}

export const useDrag = create<DragState>((set) => ({
  after: false,
  set: (patch) => set(patch),
}));
