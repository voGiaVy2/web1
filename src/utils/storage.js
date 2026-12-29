import { DEFAULT_RATE } from "./format.js";

const STORAGE_KEY = "int_qr_orders_v2";
const CHANNEL_NAME = "int_qr_orders_sync_v2";

export function makeId(len = 16) {
  const chars = "0123456789abcdef";
  let out = "";
  const arr = new Uint8Array(len);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    for (let i = 0; i < len; i += 1) out += chars[arr[i] % chars.length];
    return out;
  }
  for (let i = 0; i < len; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function createEmptyState() {
  return {
    globalRate: DEFAULT_RATE,
    theme: "light",
    orders: [],
    guests: [],
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.orders)) return createEmptyState();
    return {
      globalRate: Number(parsed.globalRate) > 0 ? Number(parsed.globalRate) : DEFAULT_RATE,
      theme: parsed.theme === "dark" ? "dark" : "light",
      orders: parsed.orders,
      guests: Array.isArray(parsed.guests) ? parsed.guests : [],
    };
  } catch {
    return createEmptyState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err && err.name === "QuotaExceededError"
          ? "Bộ nhớ trình duyệt đã đầy. Hãy xóa bớt ảnh bill cũ."
          : "Không lưu được dữ liệu trên trình duyệt.",
    };
  }
}

export function createSyncChannel(onExternalUpdate) {
  let bc = null;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (ev) => {
        if (ev.data === "updated") onExternalUpdate();
      };
    } catch {
      bc = null;
    }
  }
  const onStorage = (ev) => {
    if (ev.key === STORAGE_KEY) onExternalUpdate();
  };
  window.addEventListener("storage", onStorage);

  return {
    notify() {
      try {
        bc?.postMessage("updated");
      } catch {
        // ignore
      }
    },
    destroy() {
      window.removeEventListener("storage", onStorage);
      try {
        bc?.close();
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Hash routes:
 * - "" / "#/"                -> owner mode (full control)
 * - "#/all" / "#/guest"      -> dedicated full-page all-orders overview (strictly read-only viewer!)
 * - "#/overview"             -> full-page all-orders overview (owner mode)
 * - "#/join/<tokenOrOrder>"  -> shared join route (matches guest token or order id; defaults to read-only viewer!)
 * - "#/join/<id>?d=<base64>" -> includes lightweight snapshot for viewing on another device
 */
export function parseHashRoute() {
  const hash = window.location.hash || "";
  if (hash === "#/all" || hash === "#/all/" || hash === "#/guest" || hash === "#/guest/") {
    return { mode: "all", token: null, snapshot: null };
  }
  if (hash === "#/overview" || hash === "#/overview/") {
    return { mode: "overview", token: null, snapshot: null };
  }
  const m = hash.match(/^#\/join\/([a-zA-Z0-9_-]+)(?:\?(.+))?$/);
  if (!m) return { mode: "owner", token: null, snapshot: null };

  const token = m[1];
  let snapshot = null;
  if (m[2]) {
    const params = new URLSearchParams(m[2]);
    const encoded = params.get("d");
    if (encoded) {
      snapshot = decodeOrderSnapshot(encoded);
    }
  }
  return { mode: "join", token, snapshot };
}

export function buildAllOrdersShareUrl() {
  return `${window.location.origin}${window.location.pathname}#/all`;
}

export function buildOrderShareUrl(order, globalRate = DEFAULT_RATE) {
  const base = `${window.location.origin}${window.location.pathname}`;
  const snapshot = encodeOrderSnapshot({
    type: "order",
    id: order.id,
    name: order.name,
    customerName: order.customerName || "",
    quantity: order.quantity || "",
    rate: order.rate || String(globalRate),
    note: order.note || "",
    paid: Boolean(order.paid),
    paidAt: order.paidAt || null,
    createdAt: order.createdAt || null,
    updatedAt: order.updatedAt || null,
  });
  return `${base}#/join/${order.id}?d=${snapshot}`;
}

export function buildGuestShareUrl(guest) {
  const base = `${window.location.origin}${window.location.pathname}`;
  const snapshot = encodeOrderSnapshot({
    type: "guest",
    id: guest.id,
    name: guest.name,
    role: guest.role === "editor" ? "editor" : "viewer",
  });
  return `${base}#/join/${guest.token}?d=${snapshot}`;
}

export function orderBelongsToGuest(order, guestName) {
  const target = (guestName || "").trim().toLowerCase();
  if (!target || !order) return false;
  if ((order.customerName || "").trim().toLowerCase() === target) return true;
  if ((order.name || "").trim().toLowerCase().includes(target)) return true;
  if (
    Array.isArray(order.bills) &&
    order.bills.some((b) => (b.senderName || "").trim().toLowerCase() === target)
  ) {
    return true;
  }
  return false;
}

function encodeOrderSnapshot(obj) {
  try {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return encodeURIComponent(btoa(bin));
  } catch {
    return "";
  }
}

function decodeOrderSnapshot(encoded) {
  try {
    const bin = atob(decodeURIComponent(encoded));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    return parsed && (parsed.id || parsed.name) ? parsed : null;
  } catch {
    return null;
  }
}
