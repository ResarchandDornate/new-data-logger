export type ZoneId = "north" | "south" | "east" | "west";

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Role {
  id: string;
  name: string;
  color: string;
  description: string;
  permissions: string[];
  users: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  roles: string[];
  zones: ZoneId[];
  status: "active" | "invited";
  createdAt: number;
  lastLoginAt: number | null;
}

export interface Zone {
  id: ZoneId;
  name: string;
  color: string;
  states: string[];
  agencies: number;
  sites: number;
  users: number;
  units: number;
  online: number;
  powerW: number;
  capacityW: number;
}

export interface Agency {
  id: string;
  name: string;
  type: "Distributor" | "EPC";
  city: string;
  state: string;
  zone: ZoneId;
  contactName: string;
  phone: string;
  units?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ReadableParam {
  key: string;
  name: string;
  type: string;
  unit: string;
  min: number;
  max: number;
  customerAccess: boolean;
  agencyAccess: boolean;
  address: number;
  decimals: number;
  scale: number;
  endian: string;
  dataType: string;
  description: string;
  access: string[];
}

export interface WritableParam {
  key: string;
  name: string;
  unit: string;
  address: number;
  input: "number" | "enum";
  min: number;
  max: number;
  step: number;
  options?: string[];
  access: string[];
}

export interface ControlState extends WritableParam {
  value: number | string | null;
  updatedAt: number | null;
}

export interface InverterModelSummary {
  id: string;
  name: string;
  make: string;
  capacityW: number;
  phase: string;
  hybrid: boolean;
  hardware: string;
  firmware: string;
  description: string;
  units: number;
  readableCount: number;
  writableCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface InverterModel extends Omit<InverterModelSummary, "units" | "readableCount" | "writableCount"> {
  readable: ReadableParam[];
  writable: WritableParam[];
}

export interface Site {
  id: string;
  name: string;
  city: string;
  state: string;
  zone: ZoneId;
  agencyId: string;
  agencyName: string;
  lat: number;
  lng: number;
  createdAt: number;
  unitIds: string[];
  capacityW: number;
}

/** Compact live row pushed over the `unit-summary:<id>` topic. */
export interface UnitSummary {
  id: string;
  online: boolean;
  power: number;
  todayEnergy: number;
  lastSeen: number;
  faults: number;
}

export interface Unit {
  id: string;
  dataLoggerId: string;
  siteId: string;
  siteName: string;
  city: string;
  state: string;
  zone: ZoneId;
  agencyId: string;
  agencyName: string;
  modelId: string;
  modelName: string;
  make: string;
  capacityW: number;
  hybrid: boolean;
  lat: number;
  lng: number;
  dongleFirmware: string;
  inverterFirmware: string | null;
  registeredAt: number;
  modifiedAt: number;
  live: UnitSummary;
}

/** Full telemetry pushed over the `unit:<id>` topic. */
export interface UnitTelemetry {
  id: string;
  ts: number;
  online: boolean;
  power: number;
  capacityW: number;
  todayEnergy: number;
  temperature: number;
  faults: number;
  rssi: number | null;
  values: Record<string, number | null>;
}

export interface FleetStats {
  ts: number;
  units: number;
  connected: number;
  disconnected: number;
  powerW: number;
  capacityW: number;
  todayEnergyKWh: number;
  unitsWithFaults: number;
  alerts24h: number;
  zones: Record<string, { units: number; online: number; powerW: number; capacityW: number }>;
  sites: number;
  agencies: number;
  users: number;
  roles: number;
}

export interface Alert {
  id: string;
  ts: number;
  unitId: string;
  siteName: string;
  agencyName: string;
  zone: ZoneId;
  type: string;
  severity: "critical" | "warning" | "info";
  message: string;
  read: boolean;
}

export interface AuditLog {
  id: string;
  ts: number;
  event: string;
  userId: string;
  userName: string;
  description: string;
}

export interface HistoryResponse {
  keys: string[];
  from: number;
  to: number;
  points: [number, ...(number | null)[]][];
}
