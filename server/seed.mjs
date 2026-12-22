// Deterministic seed data for the mock monitoring backend.
// Everything here is fictional demo data.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const R = mulberry32(20261222);
const pick = (arr, r = R) => arr[Math.floor(r() * arr.length)];
const DAY = 86_400_000;
const NOW = Date.now();

function uuid(r = R) {
  const hex = () => Math.floor(r() * 16).toString(16);
  const part = (n) => Array.from({ length: n }, hex).join("");
  return `${part(8)}-${part(4)}-4${part(3)}-${pick(["8", "9", "a", "b"], r)}${part(3)}-${part(12)}`;
}

// ---------------------------------------------------------------- zones
export const ZONES = [
  { id: "north", name: "North Zone", color: "blue", states: ["Delhi", "Punjab", "Haryana", "Uttar Pradesh", "Rajasthan"] },
  { id: "south", name: "South Zone", color: "orange", states: ["Telangana", "Karnataka", "Tamil Nadu", "Kerala", "Andhra Pradesh"] },
  { id: "east", name: "East Zone", color: "green", states: ["Odisha", "West Bengal", "Bihar", "Jharkhand"] },
  { id: "west", name: "West Zone", color: "red", states: ["Gujarat", "Maharashtra", "Goa", "Madhya Pradesh"] },
];

const CITIES = [
  ["Ahmedabad", "Gujarat", "west", 23.02, 72.57], ["Surat", "Gujarat", "west", 21.17, 72.83],
  ["Vadodara", "Gujarat", "west", 22.31, 73.18], ["Rajkot", "Gujarat", "west", 22.3, 70.8],
  ["Pune", "Maharashtra", "west", 18.52, 73.86], ["Mumbai", "Maharashtra", "west", 19.08, 72.88],
  ["Nagpur", "Maharashtra", "west", 21.15, 79.09], ["Indore", "Madhya Pradesh", "west", 22.72, 75.86],
  ["New Delhi", "Delhi", "north", 28.61, 77.21], ["Jaipur", "Rajasthan", "north", 26.91, 75.79],
  ["Jodhpur", "Rajasthan", "north", 26.24, 73.02], ["Lucknow", "Uttar Pradesh", "north", 26.85, 80.95],
  ["Ludhiana", "Punjab", "north", 30.9, 75.86], ["Gurugram", "Haryana", "north", 28.46, 77.03],
  ["Hyderabad", "Telangana", "south", 17.39, 78.49], ["Bengaluru", "Karnataka", "south", 12.97, 77.59],
  ["Chennai", "Tamil Nadu", "south", 13.08, 80.27], ["Coimbatore", "Tamil Nadu", "south", 11.02, 76.96],
  ["Kochi", "Kerala", "south", 9.93, 76.27], ["Vijayawada", "Andhra Pradesh", "south", 16.51, 80.65],
  ["Bhubaneswar", "Odisha", "east", 20.3, 85.82], ["Khorda", "Odisha", "east", 20.18, 85.62],
  ["Kolkata", "West Bengal", "east", 22.57, 88.36], ["Patna", "Bihar", "east", 25.59, 85.14],
  ["Ranchi", "Jharkhand", "east", 23.34, 85.31],
];

// ---------------------------------------------------------------- roles
export const ROLES = [
  { id: "admin", name: "Admin", color: "blue", description: "Full access to every module, user and device setting.", permissions: ["dashboard:read", "iam:write", "zones:write", "agencies:write", "inverters:write", "sites:write", "units:write", "units:control", "alerts:write", "audit:read"] },
  { id: "manager", name: "Manager", color: "pink", description: "Manages agencies, sites and units inside assigned zones.", permissions: ["dashboard:read", "agencies:write", "sites:write", "units:write", "units:control", "alerts:write"] },
  { id: "service", name: "Service", color: "green", description: "Field service engineers: diagnostics and device control.", permissions: ["dashboard:read", "sites:read", "units:read", "units:control", "alerts:write"] },
  { id: "viewer", name: "Viewer", color: "purple", description: "Read-only access to dashboards and unit telemetry.", permissions: ["dashboard:read", "sites:read", "units:read", "alerts:read"] },
];

// ---------------------------------------------------------------- agencies
const AGENCY_NAMES = [
  ["Suryoday Energy Pvt Ltd", "Distributor"], ["Helios Power Systems", "EPC"], ["Aditya Green Tech", "EPC"],
  ["Prakash Solar Solutions", "Distributor"], ["Nova Grid Solutions", "EPC"], ["Aether Peak Agency", "Distributor"],
  ["Sunbeam EPC Services", "EPC"], ["Kiran Renewables", "Distributor"], ["Tejas Solar Works", "EPC"],
  ["Urja Infra Projects", "EPC"], ["Ravi Power Distributors", "Distributor"], ["Deccan Sun Energy", "EPC"],
];

export const AGENCIES = AGENCY_NAMES.map(([name, type], i) => {
  const c = CITIES[(i * 7) % CITIES.length];
  const created = NOW - (420 - i * 31) * DAY - Math.floor(R() * DAY);
  return {
    id: `ag-${i + 1}`,
    name,
    type,
    city: c[0],
    state: c[1],
    zone: c[2],
    contactName: pick(["Rahul Mehta", "Priya Nair", "Arjun Rao", "Sneha Patil", "Vikram Joshi", "Anita Desai"]),
    phone: `+91 9${Math.floor(100000000 + R() * 899999999)}`,
    createdAt: created,
    updatedAt: created + Math.floor(R() * 60) * DAY,
  };
});

// ---------------------------------------------------------------- users
const FIRST = ["Aarav", "Diya", "Kabir", "Isha", "Rohan", "Meera", "Yash", "Tanvi", "Neel", "Riya", "Dev", "Ananya", "Karan", "Pooja"];
const LAST = ["Shah", "Patel", "Iyer", "Reddy", "Mehta", "Das", "Prajapati", "Kulkarni", "Singh", "Nair", "Bose", "Gupta", "Joshi", "Rao"];

export const USERS = [
  { id: "u-1", name: "Ornate OEM Admin", email: "oem-admin@ornatesolar.com", roles: ["admin"], zones: ["north", "south", "east", "west"], status: "active", createdAt: NOW - 400 * DAY, lastLoginAt: NOW - 3600_000 },
  ...Array.from({ length: 14 }, (_, i) => {
    const first = FIRST[i % FIRST.length];
    const last = LAST[(i * 5) % LAST.length];
    const roleCount = R() < 0.2 ? 2 : 1;
    const roles = [...new Set(Array.from({ length: roleCount }, () => pick(ROLES).id))];
    const zoneCount = Math.floor(R() * 4);
    const zones = [...new Set(Array.from({ length: zoneCount }, () => pick(ZONES).id))];
    return {
      id: `u-${i + 2}`,
      name: `${first} ${last}`,
      email: `${first}.${last}`.toLowerCase() + "@example.com",
      roles: i === 6 ? [] : roles,
      zones,
      status: R() < 0.9 ? "active" : "invited",
      createdAt: NOW - Math.floor((300 - i * 18) * DAY + R() * DAY),
      lastLoginAt: NOW - Math.floor(R() * 20 * DAY),
    };
  }),
];

// ---------------------------------------------------------------- inverter models
const RP = (key, name, unit, address, extra = {}) => ({
  key, name, type: "FLOAT", unit, min: -1000000, max: 1000000,
  customerAccess: true, agencyAccess: true, address, decimals: 1, scale: 0.1,
  endian: "Mid-Little (ML)", dataType: "INT16", description: name,
  access: ["Admin", "Manager", "Service", "Viewer"], ...extra,
});

const READABLE_BASE = [
  RP("pv1-voltage", "PV1 Voltage", "V", 12001),
  RP("pv1-current", "PV1 Current", "A", 12002, { decimals: 2, scale: 0.01 }),
  RP("pv2-voltage", "PV2 Voltage", "V", 12003),
  RP("pv2-current", "PV2 Current", "A", 12004, { decimals: 2, scale: 0.01 }),
  RP("total-pv-power", "Total PV Power", "W", 12005, { decimals: 0, scale: 1, dataType: "UINT32" }),
  RP("grid-voltage", "Grid Voltage", "V", 12010),
  RP("grid-current", "Grid Current", "A", 12011, { decimals: 2, scale: 0.01 }),
  RP("grid-frequency", "Grid Frequency", "Hz", 12012, { decimals: 2, scale: 0.01, dataType: "UINT16" }),
  RP("active-power", "Active Power", "W", 12013, { decimals: 0, scale: 1, dataType: "INT32" }),
  RP("inverter-temperature", "Inverter Temperature", "°C", 12030),
  RP("dc-temperature", "DC Temperature", "°C", 12031),
  RP("today-energy", "Today Energy", "kWh", 12040, { decimals: 2, scale: 0.01, dataType: "UINT32", customerAccess: true }),
  RP("total-energy", "Total Energy", "kWh", 12042, { decimals: 1, scale: 0.1, dataType: "UINT32" }),
];
const READABLE_BATTERY = [
  RP("battery-current", "Battery Current", "A", 12021),
  RP("battery-power", "Battery Power", "W", 12022, { decimals: 0, scale: 1, dataType: "INT32" }),
  RP("battery-soc", "Battery SOC", "%", 12023, { decimals: 1 }),
  RP("battery-voltage", "Battery Voltage", "V", 12024),
  RP("bus-voltage", "Bus Voltage", "V", 12025, { agencyAccess: false, access: ["Admin", "Service"] }),
];

const WP = (key, name, unit, address, extra = {}) => ({
  key, name, unit, address, input: "number", min: 0, max: 100000, step: 1, default: null,
  access: ["Admin", "Manager", "Service"], ...extra,
});

const WRITABLE = [
  WP("active-power-limit", "Active Power Limit", "%", 13001, { min: 0, max: 110, step: 0.1, default: 100 }),
  WP("allowed-export-power", "Allowed Export Power", "W", 13002, { max: 20000, default: "capacity" }),
  WP("connect-time", "Connect Time", "s", 13003, { max: 600 }),
  WP("display-language", "Display Language", "", 13004, { input: "enum", options: ["English", "Hindi", "Gujarati", "Tamil", "Telugu"], default: "English" }),
  WP("g100-export-limit", "G100 Export Limit", "A", 13005, { max: 100, step: 0.1 }),
  WP("g100-function-enable", "G100 Function Enable", "", 13006, { input: "enum", options: ["Enable", "Disable"] }),
  WP("g100-import-limit", "G100 Import Limit", "A", 13007, { max: 100, step: 0.1 }),
  WP("grid-f-max-limit-1", "Grid F Max Limit 1", "Hz", 13008, { min: 50, max: 55, step: 0.01 }),
  WP("grid-f-max-trip", "Grid F Max Trip", "s", 13009, { max: 60, step: 0.01 }),
  WP("grid-f-min-limit-1", "Grid F Min Limit 1", "Hz", 13010, { min: 45, max: 50, step: 0.01 }),
  WP("grid-f-min-trip", "Grid F Min Trip", "s", 13011, { max: 60, step: 0.01 }),
  WP("grid-f-reconnect-high", "Grid F Reconnect High", "Hz", 13012, { min: 50, max: 55, step: 0.01 }),
  WP("grid-v-max-limit", "Grid V Max Limit", "V", 13013, { min: 230, max: 300, step: 0.1 }),
  WP("grid-v-min-limit", "Grid V Min Limit", "V", 13014, { min: 150, max: 230, step: 0.1 }),
  WP("power-factor", "Power Factor", "", 13015, { min: -1, max: 1, step: 0.01, default: 1 }),
];

export const INVERTER_MODELS = [
  { id: "os-h3300", name: "OS-H3300 Hybrid", make: "Ornate", capacityW: 3300, phase: "Single", hybrid: true, hardware: "HW 2.1", firmware: "FW 3.4.2", weight: 0.32 },
  { id: "os-g3600", name: "OS-G3600 Grid-Tie", make: "Ornate", capacityW: 3600, phase: "Single", hybrid: false, hardware: "HW 1.4", firmware: "FW 2.9.0", weight: 0.26 },
  { id: "os-g5000", name: "OS-G5000 Grid-Tie", make: "Ornate", capacityW: 5000, phase: "Single", hybrid: false, hardware: "HW 1.4", firmware: "FW 2.9.0", weight: 0.2 },
  { id: "os-h6000", name: "OS-H6000 Hybrid", make: "Ornate", capacityW: 6000, phase: "Single", hybrid: true, hardware: "HW 2.2", firmware: "FW 3.5.0", weight: 0.14 },
  { id: "os-t10k", name: "OS-T10K Three Phase", make: "Ornate", capacityW: 10000, phase: "Three", hybrid: false, hardware: "HW 3.0", firmware: "FW 4.0.1", weight: 0.08 },
].map((m, i) => ({
  ...m,
  description: `${m.name}, Hardware ${m.hardware} and Firmware ${m.firmware}`,
  readable: m.hybrid ? [...READABLE_BATTERY, ...READABLE_BASE] : READABLE_BASE,
  writable: WRITABLE,
  createdAt: NOW - (380 - i * 40) * DAY,
  updatedAt: NOW - (90 - i * 12) * DAY,
}));

function pickModel(r) {
  let x = r();
  for (const m of INVERTER_MODELS) {
    if ((x -= m.weight) <= 0) return m;
  }
  return INVERTER_MODELS[0];
}

// ---------------------------------------------------------------- sites & units
const SURNAMES = ["Patel", "Shah", "Reddy", "Iyer", "Sharma", "Verma", "Nair", "Rao", "Das", "Bose", "Kulkarni", "Joshi", "Desai", "Gupta", "Mehta", "Singh", "Pillai", "Menon", "Chauhan", "Jain"];
const SITE_KIND = ["Residence", "Residence", "Residence", "Villa", "Farm House", "Factory", "Warehouse", "School", "Clinic", "Cold Storage"];

export function buildFleet(count) {
  const r = mulberry32(777);
  const sites = [];
  const units = [];
  let siteSeq = 0;
  for (let i = 0; i < count; i++) {
    // ~8% of sites carry a second unit
    let site;
    if (sites.length && r() < 0.08) {
      site = sites[sites.length - 1];
    } else {
      const c = pick(CITIES, r);
      const agency = pick(AGENCIES.filter((a) => a.zone === c[2]).concat(AGENCIES), r);
      siteSeq++;
      site = {
        id: `site-${siteSeq}`,
        name: `${pick(SURNAMES, r)} ${pick(SITE_KIND, r)}`,
        city: c[0],
        state: c[1],
        zone: c[2],
        agencyId: agency.id,
        agencyName: agency.name,
        lat: +(c[3] + (r() - 0.5) * 0.2).toFixed(5),
        lng: +(c[4] + (r() - 0.5) * 0.2).toFixed(5),
        createdAt: NOW - Math.floor(r() * 360 * DAY) - 2 * DAY,
        unitIds: [],
        capacityW: 0,
      };
      sites.push(site);
    }
    const model = pickModel(r);
    const registeredAt = site.createdAt + Math.floor(r() * DAY);
    const unit = {
      id: `OS26${String(100001 + i)}`,
      dataLoggerId: uuid(r),
      siteId: site.id,
      siteName: site.name,
      city: site.city,
      state: site.state,
      zone: site.zone,
      agencyId: site.agencyId,
      agencyName: site.agencyName,
      modelId: model.id,
      modelName: model.name,
      make: model.make,
      capacityW: model.capacityW,
      hybrid: model.hybrid,
      lat: site.lat,
      lng: site.lng,
      dongleFirmware: pick(["1.1.0", "1.1.0", "1.2.3", "1.0.8"], r),
      inverterFirmware: r() < 0.2 ? null : model.firmware,
      registeredAt,
      modifiedAt: registeredAt + Math.floor(r() * 30 * DAY),
    };
    site.unitIds.push(unit.id);
    site.capacityW += unit.capacityW;
    units.push(unit);
  }
  return { sites, units };
}

// ---------------------------------------------------------------- audit logs
export function seedAuditLogs() {
  const r = mulberry32(99);
  const out = [];
  const events = [
    ["User Logged In", (u) => `User '${u.name}' (${u.email}) logged in`],
    ["User Logged In", (u) => `User '${u.name}' (${u.email}) logged in`],
    ["User Logged In", (u) => `User '${u.name}' (${u.email}) logged in`],
    ["User Logged Out", (u) => `User '${u.name}' (${u.email}) logged out`],
    ["Unit Registered", (u) => `User '${u.name}' registered a new unit`],
    ["Parameter Updated", (u) => `User '${u.name}' updated Active Power Limit on a unit`],
    ["Agency Updated", (u) => `User '${u.name}' updated agency '${pick(AGENCIES, r).name}'`],
    ["Role Updated", (u) => `User '${u.name}' updated role permissions`],
  ];
  for (let i = 0; i < 900; i++) {
    const user = r() < 0.55 ? USERS[0] : pick(USERS, r);
    const [event, desc] = pick(events, r);
    out.push({ id: `log-${i + 1}`, ts: NOW - Math.floor(r() * 30 * DAY), event, userId: user.id, userName: user.name, description: desc(user) });
  }
  return out.sort((a, b) => b.ts - a.ts);
}
