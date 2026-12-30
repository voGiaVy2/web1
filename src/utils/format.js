export const DEFAULT_RATE = 3950;

export function parseNumber(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).trim().replace(/\s+/g, "").replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function calcVnd(qty, rate) {
  const q = parseNumber(qty);
  const r = parseNumber(rate);
  if (q === null || r === null || q <= 0 || r <= 0) return null;
  return Math.round(q * r);
}

export function formatVnd(amount) {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "—";
  return `${Math.round(amount).toLocaleString("vi-VN")} ₫`;
}

export function formatRate(rate) {
  const r = parseNumber(rate);
  if (r === null) return "—";
  return r.toLocaleString("vi-VN");
}

export function formatQty(qty) {
  const q = parseNumber(qty);
  if (q === null) return "0";
  return q.toLocaleString("vi-VN", { maximumFractionDigits: 4 });
}

export function formatTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function getOrderStats(order, globalRate = DEFAULT_RATE) {
  const rate = parseNumber(order.rate) ?? globalRate;
  const targetQty = parseNumber(order.quantity) ?? 0;
  const targetVnd = targetQty > 0 && rate > 0 ? Math.round(targetQty * rate) : 0;

  const bills = Array.isArray(order.bills) ? order.bills : [];
  let paidQty = 0;
  let verifiedCount = 0;
  let missingQtyCount = 0;

  for (const b of bills) {
    const q = parseNumber(b.quantity);
    if (q !== null && q > 0) paidQty += q;
    else missingQtyCount += 1;
    if (b.verified) verifiedCount += 1;
  }


  const paidVnd = Math.round(paidQty * rate);
  const remainingQty = Math.max(0, Number((targetQty - paidQty).toFixed(4)));
  const remainingVnd = Math.max(0, targetVnd - paidVnd);
  const overQty = paidQty > targetQty && targetQty > 0 ? Number((paidQty - targetQty).toFixed(4)) : 0;
  const progress =
    targetQty > 0
      ? Math.min(100, Math.round((paidQty / targetQty) * 100))
      : bills.length > 0
        ? 100
        : 0;

  // Partial transfers add up; the order completes only when the transferred total covers it.
  const autoComplete = targetQty > 0 && paidQty >= targetQty;
  const status = order.paid || autoComplete ? "paid" : "collecting";

  return {
    rate,
    targetQty,
    targetVnd,
    paidQty: Number(paidQty.toFixed(4)),
    paidVnd,
    remainingQty,
    remainingVnd,
    overQty,
    progress,
    status,
    autoComplete,
    billCount: bills.length,
    verifiedCount,
    missingQtyCount,
  };
}

export const STATUS_META = {
  collecting: { label: "Chưa chuyển đủ", short: "Chưa đủ" },
  full: { label: "Hoàn thành", short: "Hoàn thành" },
  paid: { label: "Hoàn thành", short: "Hoàn thành" },
};

export function normalizeSearchText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}

