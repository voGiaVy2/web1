import { createClient } from "@supabase/supabase-js";
import { DEFAULT_RATE } from "./format.js";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || "").trim();
const SUPABASE_ANON_KEY = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ""
).trim();

export const isCloudEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = isCloudEnabled
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

// Tiny 1x1 transparent PNG sentinel so bills can be created without an image
// while staying compatible with the existing Postgres NOT NULL + data:image/ CHECK constraint.
export const NO_BILL_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export function hasRealBillImage(url) {
  return Boolean(url) && url !== NO_BILL_IMAGE;
}

function mapBillRow(b) {
  return {
    id: b.id,
    imageUrl: hasRealBillImage(b.image_url) ? b.image_url : "",
    senderName: b.sender_name || "",
    quantity: b.quantity || "",
    note: b.note || "",
    verified: Boolean(b.verified),
    createdAt: b.created_at,
  };
}

function mapOrderRow(o, billsByOrder) {
  return {
    id: o.id,
    name: o.name || "",
    customerName: o.customer_name || "",
    quantity: o.quantity || "",
    rate: o.rate || String(DEFAULT_RATE),
    note: o.note || "",
    qrUrl: o.qr_url || null,
    paid: Boolean(o.paid),
    paidAt: o.paid_at || null,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
    bills: billsByOrder.get(o.id) || [],
  };
}

function mapGuestRow(g) {
  return {
    id: g.id,
    name: g.name,
    role: g.role === "editor" ? "editor" : "viewer",
    token: g.token,
    createdAt: g.created_at,
  };
}

export async function fetchCloudData({ includeGuests = false } = {}) {
  if (!supabase) return null;

  const [settingsRes, ordersRes, billsRes, guestsRes] = await Promise.all([
    supabase.from("settings").select("global_rate").eq("id", 1).maybeSingle(),
    supabase.from("orders").select("*").order("created_at", { ascending: false }),
    supabase.from("bills").select("*").order("created_at", { ascending: false }),
    includeGuests
      ? supabase.from("guests").select("*").order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (ordersRes.error) throw ordersRes.error;
  if (billsRes.error) throw billsRes.error;

  const billsByOrder = new Map();
  for (const row of billsRes.data || []) {
    const list = billsByOrder.get(row.order_id) || [];
    list.push(mapBillRow(row));
    billsByOrder.set(row.order_id, list);
  }

  return {
    globalRate:
      Number(settingsRes.data?.global_rate) > 0
        ? Number(settingsRes.data.global_rate)
        : DEFAULT_RATE,
    orders: (ordersRes.data || []).map((o) => mapOrderRow(o, billsByOrder)),
    guests: includeGuests && !guestsRes.error ? (guestsRes.data || []).map(mapGuestRow) : [],
  };
}

function dataUrlToBlob(dataUrl) {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    throw new Error("Dữ liệu ảnh không hợp lệ");
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+);/i);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function uploadImageToCloud(dataUrl, pathPrefix = "img") {
  if (!supabase) return dataUrl;
  const blob = dataUrlToBlob(dataUrl);
  const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${pathPrefix}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;

  const { error } = await supabase.storage.from("qr-bills").upload(path, blob, {
    contentType: blob.type || "image/jpeg",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from("qr-bills").getPublicUrl(path);
  return data.publicUrl;
}

export async function deleteStorageImageByUrl(publicUrl) {
  if (!supabase || !publicUrl || !publicUrl.includes("/qr-bills/")) return;
  try {
    const idx = publicUrl.indexOf("/qr-bills/");
    const path = decodeURIComponent(publicUrl.slice(idx + "/qr-bills/".length).split("?")[0]);
    if (path) await supabase.storage.from("qr-bills").remove([path]);
  } catch {
    // non-fatal cleanup
  }
}

export async function insertOrderCloud(order) {
  if (!supabase) return;
  const { error } = await supabase.from("orders").insert({
    id: order.id,
    name: order.name || "",
    customer_name: order.customerName || "",
    quantity: order.quantity || "",
    rate: order.rate || String(DEFAULT_RATE),
    note: order.note || "",
    qr_url: order.qrUrl || null,
    paid: Boolean(order.paid),
    paid_at: order.paidAt || null,
    created_at: order.createdAt || new Date().toISOString(),
    updated_at: order.updatedAt || new Date().toISOString(),
  });
  if (error) throw error;
}

export async function updateOrderCloud(orderId, patch) {
  if (!supabase) return;
  const dbPatch = { updated_at: new Date().toISOString() };
  if ("name" in patch) dbPatch.name = patch.name ?? "";
  if ("customerName" in patch) dbPatch.customer_name = patch.customerName ?? "";
  if ("quantity" in patch) dbPatch.quantity = patch.quantity ?? "";
  if ("rate" in patch) dbPatch.rate = String(patch.rate ?? DEFAULT_RATE);
  if ("note" in patch) dbPatch.note = patch.note ?? "";
  if ("qrUrl" in patch) dbPatch.qr_url = patch.qrUrl ?? null;
  if ("paid" in patch) dbPatch.paid = Boolean(patch.paid);
  if ("paidAt" in patch) dbPatch.paid_at = patch.paidAt ?? null;

  const { error } = await supabase.from("orders").update(dbPatch).eq("id", orderId);
  if (error) throw error;
}

export async function deleteOrderCloud(orderId) {
  if (!supabase) return;
  const { error } = await supabase.from("orders").delete().eq("id", orderId);
  if (error) throw error;
}

export async function applyRateAllCloud(rate) {
  if (!supabase) return;
  const now = new Date().toISOString();
  const [sRes, oRes] = await Promise.all([
    supabase.from("settings").upsert({ id: 1, global_rate: rate, updated_at: now }),
    supabase.from("orders").update({ rate: String(rate), updated_at: now }).neq("id", ""),
  ]);
  if (sRes.error) throw sRes.error;
  if (oRes.error) throw oRes.error;
}

export async function updateGlobalRateCloud(rate) {
  if (!supabase) return;
  const { error } = await supabase
    .from("settings")
    .upsert({ id: 1, global_rate: rate, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function insertBillCloud(orderId, bill) {
  if (!supabase) return;
  const { error } = await supabase.from("bills").insert({
    id: bill.id,
    order_id: orderId,
    image_url: bill.imageUrl || NO_BILL_IMAGE,
    sender_name: bill.senderName || "",
    quantity: bill.quantity || "",
    note: bill.note || "",
    verified: Boolean(bill.verified),
    created_at: bill.createdAt || new Date().toISOString(),
  });
  if (error) throw error;
}

export async function updateBillCloud(billId, patch) {
  if (!supabase) return;
  const dbPatch = {};
  if ("imageUrl" in patch) dbPatch.image_url = patch.imageUrl || NO_BILL_IMAGE;
  if ("senderName" in patch) dbPatch.sender_name = patch.senderName ?? "";
  if ("quantity" in patch) dbPatch.quantity = patch.quantity ?? "";
  if ("note" in patch) dbPatch.note = patch.note ?? "";
  if ("verified" in patch) dbPatch.verified = Boolean(patch.verified);

  const { error } = await supabase.from("bills").update(dbPatch).eq("id", billId);
  if (error) throw error;
}

export async function deleteBillCloud(billId) {
  if (!supabase) return;
  const { error } = await supabase.from("bills").delete().eq("id", billId);
  if (error) throw error;
}

export async function insertGuestCloud(guest) {
  if (!supabase) return;
  const { error } = await supabase.from("guests").insert({
    id: guest.id,
    name: guest.name,
    role: "viewer",
    token: guest.token,
    created_at: guest.createdAt || new Date().toISOString(),
  });
  if (error) throw error;
}

export async function deleteGuestCloud(guestId) {
  if (!supabase) return;
  const { error } = await supabase.from("guests").delete().eq("id", guestId);
  if (error) throw error;
}

export function subscribeCloudChanges(onChange) {
  if (!supabase) return () => {};
  const channel = supabase
    .channel("int-orders-realtime")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "orders" },
      () => onChange()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "bills" },
      () => onChange()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "settings" },
      () => onChange()
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
