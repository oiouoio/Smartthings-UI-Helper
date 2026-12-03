import { ChevronRight, Minus, Pause, Play, Plus, Power } from 'lucide-react';
import type { AttributeDef, WidgetDef } from '../model/types';

export type SimValue = string | number | boolean;

export interface SimApi {
  get(attr: string): SimValue | undefined;
  set(attr: string, v: SimValue): void;
}

/** 속성의 초기 시뮬레이션 값 */
export function initialValue(a: AttributeDef): SimValue {
  if (a.enum?.length) return a.enum[0].key;
  if (a.type === 'string') return '';
  const min = a.min ?? 0;
  const max = a.max ?? 100;
  const mid = min + (max - min) / 2;
  return a.type === 'integer' ? Math.round(mid) : Math.round(mid * 10) / 10;
}

export function formatValue(a: AttributeDef | undefined, v: SimValue | undefined): string {
  if (!a || v === undefined) return '—';
  if (a.enum) return a.enum.find((e) => e.key === v)?.label ?? String(v);
  if (a.type === 'string') return v === '' ? '—' : String(v);
  return `${v}${a.unit ? ` ${a.unit.replace('^3', '³')}` : ''}`;
}

/** '{{level.value}} {{level.unit}}' 같은 템플릿 채우기 */
export function fillTemplate(tpl: string, attrs: AttributeDef[], sim: SimApi): string {
  return tpl
    .replace(/\{\{\s*(\w+)\.value\s*\}\}/g, (_, name) => {
      const a = attrs.find((x) => x.name === name);
      const v = sim.get(name);
      if (a?.enum) return a.enum.find((e) => e.key === v)?.label ?? String(v ?? '');
      return v === undefined ? '' : String(v);
    })
    .replace(/\{\{\s*(\w+)\.unit\s*\}\}/g, (_, name) => (attrs.find((x) => x.name === name)?.unit ?? '').replace('^3', '³'))
    .trim();
}

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`st-toggle ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on}>
      <span />
    </button>
  );
}

export function PowerButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`st-power ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on}>
      <Power size={18} />
    </button>
  );
}

/** 카드 하나 (SmartThings 상세 화면 스타일) */
export function Widget({ w, attrs, sim }: { w: WidgetDef; attrs: AttributeDef[]; sim: SimApi }) {
  const a = attrs.find((x) => x.name === w.attribute);
  const v = w.attribute ? sim.get(w.attribute) : undefined;
  const title = w.label ? <div className="st-label">{w.label}</div> : null;

  switch (w.displayType) {
    case 'switch':
    case 'toggleSwitch':
    case 'standbyPowerSwitch': {
      const on = v === w.on;
      const flip = () => w.attribute && sim.set(w.attribute, on ? w.off! : w.on!);
      return (
        <div className="st-card st-row">
          <div>
            {title}
            <div className="st-sub">{formatValue(a, v)}</div>
          </div>
          {w.displayType === 'standbyPowerSwitch' ? <PowerButton on={on} onClick={flip} /> : <Toggle on={on} onClick={flip} />}
        </div>
      );
    }
    case 'slider':
    case 'colorPicker': {
      const isColor = w.displayType === 'colorPicker';
      const n = Number(v ?? 0);
      return (
        <div className="st-card">
          <div className="st-row">
            {title}
            <div className="st-value">{isColor ? <span className="st-swatch" style={{ background: `hsl(${n * 3.6} 85% 55%)` }} /> : formatValue(a, v)}</div>
          </div>
          <input
            className={`st-slider ${isColor ? 'hue' : ''}`}
            type="range"
            min={a?.min ?? 0}
            max={a?.max ?? 100}
            step={a?.step ?? 1}
            value={n}
            style={{ ['--pct' as string]: `${((n - (a?.min ?? 0)) / ((a?.max ?? 100) - (a?.min ?? 0) || 1)) * 100}%` }}
            onChange={(e) => w.attribute && sim.set(w.attribute, Number(e.target.value))}
          />
        </div>
      );
    }
    case 'stepper': {
      const n = Number(v ?? 0);
      const step = a?.step ?? 1;
      const clamp = (x: number) => Math.min(a?.max ?? Infinity, Math.max(a?.min ?? -Infinity, Math.round(x * 100) / 100));
      return (
        <div className="st-card st-row">
          {title}
          <div className="st-stepper">
            <button type="button" onClick={() => w.attribute && sim.set(w.attribute, clamp(n - step))}>
              <Minus size={16} />
            </button>
            <span>{formatValue(a, v)}</span>
            <button type="button" onClick={() => w.attribute && sim.set(w.attribute, clamp(n + step))}>
              <Plus size={16} />
            </button>
          </div>
        </div>
      );
    }
    case 'list':
      return (
        <label className="st-card st-row st-click">
          <div>
            {title}
            <div className="st-sub accent">{formatValue(a, v)}</div>
          </div>
          <ChevronRight size={18} className="st-dim" />
          <select className="st-native" value={String(v ?? '')} onChange={(e) => w.attribute && sim.set(w.attribute, e.target.value)}>
            {a?.enum?.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      );
    case 'numberField':
    case 'textField':
      return (
        <div className="st-card st-row">
          {title}
          <input
            className="st-field"
            type={w.displayType === 'numberField' ? 'number' : 'text'}
            value={String(v ?? '')}
            min={a?.min}
            max={a?.max}
            placeholder="입력"
            onChange={(e) => w.attribute && sim.set(w.attribute, w.displayType === 'numberField' ? Number(e.target.value) : e.target.value)}
          />
        </div>
      );
    case 'state':
      return (
        <div className="st-card">
          {title}
          <div className="st-big">{formatValue(a, v)}</div>
        </div>
      );
    case 'pushButton':
      return (
        <div className="st-card">
          {title}
          <div className="st-buttons">
            {(w.buttons ?? []).map((b) => (
              <button type="button" key={b.command} className="st-btn">
                {b.label}
              </button>
            ))}
          </div>
        </div>
      );
    case 'playPause': {
      const playing = v === 'playing';
      return (
        <div className="st-card st-row">
          <div>
            {title}
            <div className="st-sub">{formatValue(a, v)}</div>
          </div>
          <button type="button" className="st-power on" onClick={() => w.attribute && sim.set(w.attribute, playing ? 'paused' : 'playing')}>
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
        </div>
      );
    }
  }
}
