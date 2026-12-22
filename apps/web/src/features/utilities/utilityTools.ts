import type { ComponentType } from 'react';
import {
  ArrowDownTrayIcon,
  ChartBarIcon,
  ClockIcon,
  DocumentArrowDownIcon,
  IdentificationIcon,
  PresentationChartLineIcon,
  ShareIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';

import { Routes as AppRoutes } from '../../Routes';

export interface UtilityTool {
  to: string;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

/**
 * Single source of truth for the eight Utilities tools, shared by the hub
 * (landing grid) and the tool nav (tab strip / phone menu) so the two can
 * never drift apart.
 */
export const UTILITY_TOOLS: UtilityTool[] = [
  {
    to: AppRoutes.VisitPrep,
    label: 'Visit prep',
    description: 'A summary to print for your next visit',
    icon: DocumentArrowDownIcon,
  },
  {
    to: AppRoutes.HealthMaintenance,
    label: 'Health maintenance',
    description: 'Screenings and vaccines that are due',
    icon: ShieldCheckIcon,
  },
  {
    to: AppRoutes.WalletCard,
    label: 'Wallet card',
    description: 'Emergency details to print and carry',
    icon: IdentificationIcon,
  },
  {
    to: AppRoutes.GrowthCharts,
    label: 'Growth charts',
    description: 'Height, weight and BMI by age',
    icon: PresentationChartLineIcon,
  },
  {
    to: AppRoutes.Trackers,
    label: 'Trackers',
    description: 'Log symptoms, mood, sleep and more',
    icon: ChartBarIcon,
  },
  {
    to: AppRoutes.RecordExport,
    label: 'Export',
    description: 'Download your records as a file',
    icon: ArrowDownTrayIcon,
  },
  {
    to: AppRoutes.Sharing,
    label: 'Sharing',
    description: 'Emergency details, caregivers and files',
    icon: ShareIcon,
  },
  {
    to: AppRoutes.AuditLog,
    label: 'Audit log',
    description: 'What was exported, shared or changed',
    icon: ClockIcon,
  },
];

/** The tool whose page is currently open, if the path matches one. */
export function findActiveTool(pathname: string): UtilityTool | undefined {
  const current = pathname.replace(/\/+$/, '') || '/';
  return UTILITY_TOOLS.find((tool) => {
    const target = tool.to.replace(/\/+$/, '');
    return current === target || current.startsWith(`${target}/`);
  });
}
