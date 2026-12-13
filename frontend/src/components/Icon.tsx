import React from 'react';
import { colors as c } from '../theme';
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Bell,
  Bot, BriefcaseBusiness, CalendarClock, CalendarDays, Check, CheckCircle2,
  ChevronDown, ChevronRight, CircleAlert, CircleDollarSign, CircleHelp,
  Clock3, Cloud, CreditCard, Droplets, Eye, EyeOff, FileClock, Flame,
  Gauge, Gift, House, Landmark, LayoutDashboard, LockKeyhole, LogOut, Mail,
  Menu, MessageCircle, MoreHorizontal, Music2, Pencil, Plus, ReceiptText,
  RefreshCw, Search, Send, Settings2, ShieldCheck, SlidersHorizontal,
  Smartphone, Sparkles, Target, TrendingUp, Tv, UserRound, Wallet,
  Wifi, X, Zap, type LucideIcon,
} from 'lucide-react-native';

export const icons = {
  Activity, ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Bell,
  Bot, BriefcaseBusiness, CalendarClock, CalendarDays, Check, CheckCircle2,
  ChevronDown, ChevronRight, CircleAlert, CircleDollarSign, CircleHelp,
  Clock3, Cloud, CreditCard, Droplets, Eye, EyeOff, FileClock, Flame,
  Gauge, Gift, House, Landmark, LayoutDashboard, LockKeyhole, LogOut, Mail,
  Menu, MessageCircle, MoreHorizontal, Music2, Pencil, Plus, ReceiptText,
  RefreshCw, Search, Send, Settings2, ShieldCheck, SlidersHorizontal,
  Smartphone, Sparkles, Target, TrendingUp, Tv, UserRound, Wallet,
  Wifi, X, Zap,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

export function Icon({ name, size = 18, color = c.text, strokeWidth = 1.8 }: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const Component = icons[name];
  return <Component size={size} color={color} strokeWidth={strokeWidth} accessibilityElementsHidden importantForAccessibility="no" />;
}
