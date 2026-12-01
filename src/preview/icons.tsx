import {
  Activity,
  Blinds,
  Box,
  DoorOpen,
  Droplet,
  Fan,
  Flame,
  Gamepad2,
  Lightbulb,
  Lock,
  Plug,
  Snowflake,
  Speaker,
  Thermometer,
  ToggleLeft,
  Tv,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { CATEGORIES } from '../model/catalog';

const ICONS: Record<string, LucideIcon> = {
  lightbulb: Lightbulb,
  toggle: ToggleLeft,
  plug: Plug,
  thermometer: Thermometer,
  snowflake: Snowflake,
  fan: Fan,
  blinds: Blinds,
  lock: Lock,
  door: DoorOpen,
  droplet: Droplet,
  activity: Activity,
  flame: Flame,
  wind: Wind,
  tv: Tv,
  speaker: Speaker,
  remote: Gamepad2,
  box: Box,
};

export function CategoryIcon({ category, size = 22 }: { category: string; size?: number }) {
  const key = CATEGORIES.find((c) => c.name === category)?.icon ?? 'box';
  const Icon = ICONS[key] ?? Box;
  return <Icon size={size} />;
}
