export const PLANT_ID = 'PLANT-UTAMA';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'artdofar@gmail.com';

export type UserRole = 'operator' | 'teknisi' | 'manajemen';
export type ShiftName = 'Shift 1' | 'Shift 2' | 'Shift 3' | 'Non-Shift';
export type ReportShift = 'Shift 1' | 'Shift 2' | 'Shift 3';
export type MachineStatus = 'normal' | 'trobel' | 'perbaikan' | 'maintenance';
export type TroubleStatus = 'dilaporkan' | 'ditangani' | 'menunggu_part' | 'selesai';
export type TroubleSeverity = 'rendah' | 'sedang' | 'tinggi' | 'kritis';
export type TroubleCategory =
  | 'Mekanik'
  | 'Elektrik'
  | 'Pneumatik/Hidrolik'
  | 'Sensor/PLC'
  | 'Kualitas/Kalibrasi'
  | 'Lainnya';

export type NavSection =
  | 'dashboard'
  | 'reports'
  | 'performance'
  | 'history'
  | 'costs'
  | 'machines'
  | 'users';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  department: string;
  shift: ShiftName;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Machine {
  id: string;
  plantId: string;
  code: string;
  name: string;
  line: string;
  category: string;
  status: MachineStatus;
  monthlyOperatingHours: number;
  pmIntervalDays: number;
  lastMaintenanceDate: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TroubleReport {
  id: string;
  plantId: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  line: string;
  title: string;
  description: string;
  category: TroubleCategory;
  severity: TroubleSeverity;
  shift: ReportShift;
  status: TroubleStatus;
  reportedByUid: string;
  reportedByName: string;
  assignedTechUid: string;
  assignedTechName: string;
  rootCause: string;
  repairAction: string;
  replacedPartsNote: string;
  responseMinutes: number;
  downtimeMinutes: number;
  monthKey: string;
  occurredAtIso: string;
  respondedAtIso: string;
  resolvedAtIso: string;
  hasCostRecord: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RepairCost {
  id: string;
  plantId: string;
  reportId: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  monthKey: string;
  partsReplaced: string;
  partsQuantity: number;
  sparePartCost: number;
  technicianFee: number;
  externalVendorFee: number;
  totalCost: number;
  invoiceNumber: string;
  notes: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PreventiveSchedule {
  id: string;
  plantId: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  taskTitle: string;
  checklist: string;
  dueDateIso: string;
  status: 'terjadwal' | 'selesai';
  completedByName: string;
  completedAtIso: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const TROUBLE_CATEGORIES: TroubleCategory[] = [
  'Mekanik',
  'Elektrik',
  'Pneumatik/Hidrolik',
  'Sensor/PLC',
  'Kualitas/Kalibrasi',
  'Lainnya',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  operator: 'Operator Produksi',
  teknisi: 'Tim Teknisi',
  manajemen: 'Manajemen Pabrik',
};

export const STATUS_LABELS: Record<TroubleStatus, string> = {
  dilaporkan: 'Menunggu Teknisi',
  ditangani: 'Sedang Ditangani',
  menunggu_part: 'Menunggu Suku Cadang',
  selesai: 'Perbaikan Selesai',
};

export const SEVERITY_LABELS: Record<TroubleSeverity, string> = {
  rendah: 'Rendah',
  sedang: 'Sedang',
  tinggi: 'Tinggi',
  kritis: 'Kritis',
};

export const MACHINE_STATUS_LABELS: Record<MachineStatus, string> = {
  normal: 'Beroperasi Normal',
  trobel: 'Trobel Aktif',
  perbaikan: 'Dalam Perbaikan',
  maintenance: 'Preventive Maintenance',
};

/**
 * Sanitizes and truncates strings to strictly match firebase-blueprint.json maxLength limits.
 */
export function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

/**
 * Generates Firestore-safe document IDs matching ^[a-zA-Z0-9_\-]+$ (max 64 chars).
 */
export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12);
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}_${ts}_${rand}`.slice(0, 64);
}
