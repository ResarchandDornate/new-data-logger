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
  /** battery PCS units behind this logger (schema ornate-pcs-1); 0 / absent = inverter logger */
  pcs_units?: number;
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

// ---------------------------------------------------------------- battery PCS (schema ornate-pcs-1, read-only)
// PCS values are in the protocol's units (kW, kvar, kVA, V, A, Hz, °C, kΩ, kWh), NOT watts:
// never pass them to fmtPower(). Keys are the protocol names without the "PCS-1-0---" prefix.
// null = "not read" (never 0); a missing key = that data part never arrived.
export type PcsValues = Record<string, number | string | null>;
export type PcsLoggerState = "online" | "offline" | "unknown";

export interface PcsReading {
  /** logger clock (display only; loggers can run hours off) */
  timestamp: IsoTime;
  pcs_id: number;
  /** data parts merged into this reading, 1 AC · 2 power · 3 DC · 4 status */
  parts: number[];
  queued_offline: boolean;
  timestamp_is_estimated: boolean;
  uplink: string | null;
  source: string | null;
  values: PcsValues;
  /** register dumps, only on `latest` */
  raw?: Record<string, string> | null;
}

/** The logger's retained status message (60 s heartbeat) for one PCS. */
export interface PcsStatusMsg {
  state?: string | null;
  fw?: string | null;
  uplink?: string | null;
  source?: string | null;
  pcs_link?: string | null;
  pcs_peer?: string | null;
  pcs_age_s?: number | null;
  pcs_state?: string | null;
  faults?: number | null;
  pcs_error?: string | null;
  control_local?: boolean | null;
  control_remote?: boolean | null;
  heartbeat?: boolean | null;
  buffered?: number | null;
  uptime_s?: number | null;
  poll_ok?: number | null;
  poll_fail?: number | null;
  free_heap?: number | null;
  [key: string]: unknown;
}

interface PcsUnitBase {
  pcs_id: number;
  name: string | null;
  asn: string | null;
  logger_state: PcsLoggerState;
  logger_last_seen_at: IsoTime | null;
  /** logger clock of the latest reading: display only */
  last_reading_at: IsoTime | null;
  /** SERVER arrival of the latest reading: age THIS against online_grace_minutes */
  last_received_at: IsoTime | null;
  online_grace_minutes?: number;
  latest: PcsReading | null;
}

/** devices/pcs_fleet/ row: one per (logger, pcs_id). */
export interface PcsFleetRow extends PcsUnitBase {
  device_id: number;
  device_name: string;
  device_serial: string;
  site: string | null;
  pcs_link: string | null;
  pcs_state: string | null;
  pcs_age_s: number | null;
  faults_active: number | null;
  uplink: string | null;
  fw: string | null;
  /** present once the backend adds it to the fleet row; else the detail page shows it */
  pcs_error?: string | null;
}

/** devices/{id}/pcs/ unit. */
export interface PcsUnit extends PcsUnitBase {
  dsp_ver: string | null;
  cpld_ver: string | null;
  info: Record<string, unknown> | null;
  info_updated_at: IsoTime | null;
  status: PcsStatusMsg | null;
  status_updated_at: IsoTime | null;
}

export interface PcsResponse {
  units: PcsUnit[];
  /** newest first, without `raw` */
  series: PcsReading[];
  count: number;
  page?: number;
  page_size?: number;
}

export interface PcsActiveFault {
  code: string;
  /** logger-local "YYYY-MM-DD HH:MM:SS" text, shown as sent */
  since: string | null;
  reset: string | null;
  register: string | null;
  bit: number | null;
  group: string | null;
  name: string | null;
  what_to_do: string | null;
}

export interface PcsFaultState {
  pcs_id: number;
  updated_at: IsoTime;
  timestamp: IsoTime | null;
  /** FW1..FW8 = registers 0x1700..0x1707 */
  fw: (number | null)[] | null;
  faults: number | null;
  /** active faults that did not fit the 960-byte message (still set in fw) */
  not_shown: number | null;
  active: PcsActiveFault[];
}

export interface PcsEvent {
  event: "FAULT_RAISED" | "FAULT_CLEARED" | string;
  code: string;
  word: string | null;
  name: string | null;
  reset: string | null;
  what_to_do: string | null;
  first_seen: string | null;
  last_seen: string | null;
  cleared: string | null;
  timestamp: IsoTime;
  received_at: IsoTime | null;
  pcs_id?: number;
}

export interface PcsFaultsResponse {
  fault_state: PcsFaultState | null;
  events: PcsEvent[];
}

/** A step the logger reported on pcs/<n>/cmd/response (this portal never sends commands). */
export interface PcsCommandLog {
  msgid: string | null;
  cmd: string | null;
  cmd_source: string | null;
  status: string | null;
  stage: string | null;
  text: string | null;
  duration_ms: number | null;
  timestamp: IsoTime | null;
  received_at: IsoTime | null;
  values: PcsValues;
  pcs_id?: number;
}

// ---------------------------------------------------------------- connection health (GET devices/health/)
export type HealthPipelineStatus = "ok" | "degraded" | "down";
/** pipeline.issues[].code; "down" ones stop data, the last two only delay it / hide its state */
export type HealthIssueCode = "mqtt_worker_down" | "broker_disconnected" | "bridge_down" | "cloud_unreachable" | "queue_stalled" | "queue_backlog" | "redis_unreachable";
export interface HealthIssue {
  code: HealthIssueCode | (string & {});
  title: string;
  detail: string;
  since: IsoTime | null;
}
export interface HealthPipeline {
  status: HealthPipelineStatus;
  mqtt_worker: "ok" | "stale" | "unknown";
  broker: "connected" | "disconnected" | "unknown";
  bridge: "ok" | "down" | "unknown";
  cloud: "ok" | "unreachable" | "unknown";
  last_message_at: IsoTime | null;
  queue: { lag: number | null; pending: number | null; deadletter: number | null };
  issues: HealthIssue[];
}
/** first matching code wins (backend devices/health.py classify_device) */
export type HealthDeviceCode = "ok" | "pipeline_down" | "logger_offline" | "no_contact" | "units_not_answering" | "pcs_unreachable" | "never_connected";
export interface HealthDevice {
  id: number;
  serial_number: string;
  name: string;
  kind: "pcs" | "inverter";
  status: "ok" | "issue";
  code: HealthDeviceCode | (string & {});
  title: string;
  detail: string;
  since: IsoTime | null;
  last_contact_at: IsoTime | null;
}
export interface HealthResponse {
  server_time: IsoTime;
  pipeline: HealthPipeline;
  devices: HealthDevice[];
  /** devices with status "issue" + pipeline issues */
  issue_count: number;
}
