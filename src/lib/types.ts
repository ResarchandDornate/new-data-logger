// Shapes of the Hopewind backend (see API reference). Decimal columns from
// `devices/` and `readings/` arrive as strings: always go through num().

export type Dec = string | number | null;
export type IsoTime = string;

export interface Paged<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: string;
  department?: string;
  contact_number?: string;
  is_staff: boolean;
}

export type DeviceStatus = "live" | "recovering" | "unsynced" | "stale" | "offline";

export interface Manufacturer {
  id: number;
  company_name: string;
  company_alias: string;
  company_address: string;
  phone: string;
  email: string;
  country: string;
  website: string;
  gst_number: string | null;
  created_at: IsoTime;
  updated_at: IsoTime;
}

export interface Device {
  id: number;
  user: number;
  name: string;
  serial_number: string;
  manufacturer: Manufacturer | null;
  device_type: string;
  model: string | null;
  description: string | null;
  firmware_version: string | null;
  firmware_reported: string | null;
  capacity: Dec;
  installation_date: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  latitude: Dec;
  longitude: Dec;
  is_hidden: boolean;
  status: DeviceStatus;
  live_status?: DeviceStatus;
  is_online: boolean;
  last_seen: IsoTime | null;
  last_heard_at: IsoTime | null;
  link_state: "online" | "offline";
  link_state_since: IsoTime | null;
  link_path: string | null;
  poll_interval_s: number | null;
  /** backend DEVICE_ONLINE_GRACE_MINUTES (25); use graceMinutes() from lib/status */
  online_grace_minutes?: number;
  units_configured: number | null;
  units_answering: number | null;
  created_at: IsoTime;
  updated_at: IsoTime;
}

export interface Overview {
  devices_total: number;
  devices_online: number;
  devices_offline: number;
  status_breakdown: Partial<Record<DeviceStatus, number>>;
  /** backend DEVICE_ONLINE_GRACE_MINUTES (25); use graceMinutes() from lib/status */
  online_grace_minutes?: number;
  co2_avoided_kg: number;
  coal_saved_kg: number;
  trees_equivalent: number;
  active_faults: number;
  live_power_w: number;
  avg_temperature_c: number | null;
  today_energy_kwh: number;
  lifetime_energy_kwh: number;
  total_capacity_w: number;
  generated_at: IsoTime;
}

export interface FleetSummaryRow {
  unit_count: number;
  units_online: number;
  units_faulted: number;
  /** backend DEVICE_ONLINE_GRACE_MINUTES (25); use graceMinutes() from lib/status */
  online_grace_minutes?: number;
  power: number | null;
  today_energy_kwh: number | null;
  last_seen: IsoTime | null;
  temperature: number | null;
  voltage: number | null;
}
export type FleetSummary = Record<string, FleetSummaryRow>;

export interface GenerationPoint {
  time: IsoTime;
  power_w?: number | null;
  energy_kwh?: number | null;
  units?: number;
  samples?: number;
}
export interface Generation {
  range: string;
  bucket: "minute" | "day";
  points: GenerationPoint[];
}

export interface EnergySummary {
  period: "day" | "month" | "year";
  total_energy_kwh: number;
  points: { time: IsoTime; energy_kwh: number | null; peak_power_w: number | null }[];
}

export interface Comparison {
  range: string;
  bucket: string;
  buckets: IsoTime[];
  series: { device: number; name: string; values: (number | null)[] }[];
}

export interface FaultEvent {
  device_id: number;
  device_name: string;
  serial_number: string;
  timestamp: IsoTime;
  fault_bitmask: number | null;
  fault_value: number | null;
  fault_hex: string | null;
  hw_fault: boolean;
  status?: string;
  unit_id?: number;
  fault?: string;
}
export interface Faults {
  live: FaultEvent[];
  history: FaultEvent[];
  history_truncated: boolean;
}

export interface SiteSummary {
  device: number;
  serial_number: string;
  unit_count: number;
  units_online: number;
  units_faulted: number;
  /** backend DEVICE_ONLINE_GRACE_MINUTES (25); use graceMinutes() from lib/status */
  online_grace_minutes?: number;
  power: number | null;
  total_dc_power: number | null;
  reactive_power: number | null;
  today_energy_kwh: number | null;
  total_energy_kwh: number | null;
  voltage: number | null;
  current: number | null;
  grid_frequency: number | null;
  power_factor: number | null;
  efficiency: number | null;
  internal_temperature: number | null;
  last_seen: IsoTime | null;
  active_faults: { unit_id: number; fault: string }[];
  active_alarms: { unit_id: number; alarm: string }[];
}

export interface UnitLatest {
  timestamp: IsoTime | null;
  voltage: number | null;
  current: number | null;
  power: number | null;
  grid_frequency: number | null;
  power_factor: number | null;
  efficiency: number | null;
  internal_temperature: number | null;
  total_dc_power: number | null;
  today_energy_kwh: number | null;
  total_energy_kwh: number | null;
  device_status: string | null;
  grid_connected: boolean | null;
  hw_fault: boolean | null;
  active_faults: string[];
  night_faults_hidden: boolean;
  active_alarms: string[];
  queued_offline: boolean;
}

export interface InverterUnit {
  unit_id: number;
  name: string;
  state: string;
  state_reason: string | null;
  serial_number: string | null;
  rated_kw: number | null;
  rated_v: number | null;
  n_mppt: number | null;
  n_str: number | null;
  logger_slot: number | null;
  configured: boolean;
  reading_count: number;
  is_online: boolean;
  /** newest LIVE reading with power > 0 (backend 0 W rule ages from this); absent on old backends */
  last_generating_at?: IsoTime | null;
  latest: UnitLatest | null;
}
export interface UnitsResponse {
  device: number;
  serial_number: string;
  unit_count: number;
  units_online: number;
  /** backend DEVICE_ONLINE_GRACE_MINUTES (25); use graceMinutes() from lib/status */
  online_grace_minutes?: number;
  units: InverterUnit[];
}

export interface PvInput {
  index: number;
  voltage: number | null;
  current: number | null;
  power: number | null;
}

export interface Reading {
  id: number;
  device: number;
  serial_number: string;
  inverter_id: number;
  timestamp: IsoTime;
  timestamp_is_estimated: boolean;
  queued_offline: boolean;
  [field: string]: unknown;
  pv_strings: PvInput[];
  mppt_inputs: PvInput[];
  active_faults: string[];
  active_alarms: string[];
  fault_words: Record<string, number> | null;
  metrics: Record<string, unknown> | null;
}

export interface MeterRow {
  id: number;
  meter_id: number;
  meter_serial: string;
  timestamp: IsoTime;
  [field: string]: unknown;
}
export interface MeterResponse {
  meters: { meter_id: number; meter_serial: string; latest: MeterRow | null }[];
  count: number;
  page: number;
  page_size: number;
  results: MeterRow[];
}

export type CommandStatus = "pending" | "sent" | "success" | "failed" | "publish_failed";
export interface InverterCommand {
  id: number;
  device: number;
  unit_id: number;
  cmd: "start" | "shutdown" | "reset";
  msgid: string;
  status: CommandStatus;
  publish_error: string | null;
  response: unknown;
  responded_at: IsoTime | null;
  created_at: IsoTime;
  requested_by: string;
}

export interface AppUser {
  id: number;
  email: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  department?: string;
  contact_number?: string;
  is_staff?: boolean;
  is_verified?: boolean;
}

// ---------------------------------------------------------------- OTA
export interface OtaAsset {
  id: number;
  kind: string;
  file_name: string;
  file_size: number;
  sha256: string;
}
export interface OtaRelease {
  id: number;
  firmware_id: string;
  product: string;
  hardware_revision: string;
  version: string;
  file_name: string;
  file_size: number;
  sha256: string;
  signed: boolean;
  embedded_version: string | null;
  embedded_project: string | null;
  chip: string | null;
  notes: string;
  assets: OtaAsset[];
  uploaded_by: string;
  created_at: IsoTime;
}
export type OtaJobState = "queued" | "requested" | "downloading" | "verifying" | "installing" | "rebooting" | "success" | "failed" | "rollback" | "cancelled" | "skipped";
export interface OtaJob {
  id: number;
  device_id: number;
  serial_number: string;
  device_name: string;
  link_state: string;
  link_state_since: IsoTime | null;
  last_heard_at: IsoTime | null;
  state: OtaJobState;
  progress: number;
  next_chunk: number;
  total_chunks: number;
  resends: number;
  attempt: number;
  from_version: string | null;
  reported_version: string | null;
  error: string | null;
  started_at: IsoTime | null;
  last_activity_at: IsoTime | null;
  finished_at: IsoTime | null;
}
export interface OtaCampaign {
  id: number;
  name: string;
  status: "running" | "paused" | "completed" | "cancelled";
  chunk_size: number;
  max_parallel: number;
  skip_if_current: boolean;
  release: OtaRelease;
  created_by: string;
  created_at: IsoTime;
  finished_at: IsoTime | null;
  counts: Partial<Record<OtaJobState, number>>;
  total: number;
  jobs?: OtaJob[];
  skipped_busy?: number[];
}
export interface OtaEvent {
  at: IsoTime;
  kind: string;
  message: string;
  detail: unknown;
}

// ---------------------------------------------------------------- websocket
export interface LivePayload {
  device_id: number;
  serial_number: string;
  name: string;
  model: string | null;
  manufacturer: string | null;
  voltage: Dec;
  current: Dec;
  power: Dec;
  temperature: Dec;
  humidity: Dec;
  grid_connected: boolean | null;
  hw_fault: boolean | null;
  status: DeviceStatus;
  is_online?: boolean;
  online_grace_minutes?: number;
  /** server ARRIVAL time of this logger's data (last_ingest_at); null = never. Absent on old backends. */
  last_heard_at?: IsoTime | null;
  timestamp: IsoTime | null;
  capacity: Dec;
  efficiency: Dec;
}
