import {
  ArrowRight, Bell, CalendarDays, Check, CircleHelp, Download, Grid2X2, Link2, LogOut,
  MapPin, Plus, Search, Settings, Sparkles, Users, X, LayoutTemplate,
  type LucideIcon,
} from 'lucide-react';

const icons: Record<string, LucideIcon> = {
  grid: Grid2X2, calendar: CalendarDays, users: Users, template: LayoutTemplate,
  arrow: ArrowRight, plus: Plus, search: Search, bell: Bell, check: Check,
  close: X, settings: Settings, help: CircleHelp, location: MapPin,
  link: Link2, download: Download, sparkle: Sparkles, logout: LogOut,
};

export function Icon({ name, className = '' }: { name: string; className?: string }) {
  const Component = icons[name] || CalendarDays;
  return <Component className={`h-5 w-5 shrink-0 ${className}`} aria-hidden="true" />;
}
