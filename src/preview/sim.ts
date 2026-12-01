import { create } from 'zustand';
import type { AttributeDef } from '../model/types';
import { initialValue, type SimApi, type SimValue } from './Widget';

// 미리보기에서 누른 토글/슬라이더 값 (저장하지 않음)
interface SimState {
  values: Record<string, SimValue>;
  set(key: string, v: SimValue): void;
}

export const useSim = create<SimState>((set) => ({
  values: {},
  set: (key, v) => set((s) => ({ values: { ...s.values, [key]: v } })),
}));

/** capUid 범위의 SimApi. 값이 범위를 벗어나면 초기값으로 돌린다. */
export function simFor(values: Record<string, SimValue>, setValue: (k: string, v: SimValue) => void, scope: string, attrs: AttributeDef[]): SimApi {
  return {
    get(attr) {
      const a = attrs.find((x) => x.name === attr);
      if (!a) return undefined;
      const v = values[`${scope}.${attr}`];
      if (v === undefined) return initialValue(a);
      if (a.enum && !a.enum.some((e) => e.key === v)) return initialValue(a);
      if (typeof v === 'number' && ((a.min !== undefined && v < a.min) || (a.max !== undefined && v > a.max))) return initialValue(a);
      return v;
    },
    set(attr, v) {
      setValue(`${scope}.${attr}`, v);
    },
  };
}
