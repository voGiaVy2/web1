import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  Lock,
  Plus,
  QrCode,
  Search,
  X,
} from "lucide-react";
import {
  formatQty,
  formatRate,
  formatTime,
  formatVnd,
  getOrderStats,
  normalizeSearchText,
  STATUS_META,
} from "../utils/format";
import { buildAllOrdersShareUrl, orderBelongsToGuest } from "../utils/storage";

export default function AllOrdersPage({
  orders,
  globalRate,
  isOwner,
  isViewer,
  currentGuestName,
  onSelectOrder,
  onCreateOrder,
  onToast,
}) {
  const [query, setQuery] = useState(currentGuestName || "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl = useMemo(() => buildAllOrdersShareUrl(), []);

  const enriched = useMemo(
    () =>
      orders.map((order) => ({
        order,
        stats: getOrderStats(order, globalRate),
      })),
    [orders, globalRate]
  );

  // Distinct customer names for 1-click chips
  const customerNames = useMemo(() => {
    const counts = new Map();
    for (const { order } of enriched) {
      const c = (order.customerName || "").trim();
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
      for (const b of order.bills || []) {
        const s = (b.senderName || "").trim();
        if (s && s !== c) counts.set(s, (counts.get(s) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi"))
      .slice(0, 14);
  }, [enriched]);

  // Accent-insensitive search across customerName, order name, note, id, and bill senderName
  const searchMatched = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) return enriched;
    return enriched.filter(({ order }) => {
      const parts = [
        order.customerName,
        order.name,
        order.note,
        order.id,
        ...(order.bills || []).map((b) => b.senderName),
      ];
      return parts.some((p) => normalizeSearchText(p).includes(q));
    });
  }, [enriched, query]);

  const statusCounts = useMemo(() => {
    let collecting = 0;
    let full = 0;
    let paid = 0;
    for (const item of searchMatched) {
      if (item.stats.status === "paid") paid += 1;
      else if (item.stats.status === "full") full += 1;
      else collecting += 1;
    }
    return {
      all: searchMatched.length,
      collecting,
      full,
      paid,
    };
  }, [searchMatched]);

  const filtered = useMemo(() => {
    if (statusFilter === "all") return searchMatched;
    return searchMatched.filter((x) => x.stats.status === statusFilter);
  }, [searchMatched, statusFilter]);

  const totals = useMemo(() => {
    let targetVnd = 0;
    let paidVnd = 0;
    let remainingVnd = 0;
    for (const { stats } of filtered) {
      targetVnd += stats.targetVnd;
      paidVnd += stats.paidVnd;
      if (stats.status !== "paid") remainingVnd += stats.remainingVnd;
    }
    return { targetVnd, paidVnd, remainingVnd, count: filtered.length };
  }, [filtered]);

  const groups = useMemo(() => {
    return [
      {
        key: "collecting",
        label: "Đang gom",
        rows: filtered.filter((x) => x.stats.status === "collecting"),
      },
      {
        key: "full",
        label: "Đủ số lượng — chờ xác nhận",
        rows: filtered.filter((x) => x.stats.status === "full"),
      },
      {
        key: "paid",
        label: "Đã thanh toán",
        rows: filtered.filter((x) => x.stats.status === "paid"),
      },
    ].filter((g) => statusFilter === "all" || g.key === statusFilter);
  }, [filtered, statusFilter]);

  async function handleCopyAllLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
      onToast("Đã copy link trang tổng hợp đơn (Chỉ xem) cho khách");
    } catch {
      onToast("Không copy tự động được — link là: " + shareUrl);
    }
  }

  const hasActiveSearch = Boolean(query.trim());

  return (
    <div className="all-page">
      {/* ===== Hero Header & Summary Cards ===== */}
      <section className="all-hero" aria-label="Tổng quan tất cả đơn">
        <div className="all-hero-top">
          <div>
            <h1 className="all-hero-title">
              <span>Tổng hợp tất cả đơn</span>
              {isViewer && (
                <span className="role-chip viewer">
                  <Lock size={11} /> Chỉ xem
                </span>
              )}
            </h1>
            <p className="all-hero-sub">
              {isViewer
                ? "Nhập tên của bạn vào ô tìm kiếm bên dưới để xem ngay các đơn của bạn hoặc xem toàn bộ đơn khác (không thể chỉnh sửa)."
                : "Gửi 1 link duy nhất này cho khách để khách tự nhập tên tìm đơn của mình và xem tất cả đơn khác ở chế độ Chỉ xem."}
            </p>
          </div>

          <div className="all-hero-actions">
            <button
              type="button"
              className={`btn${isOwner ? " primary" : ""}`}
              onClick={handleCopyAllLink}
            >
              {copiedLink ? <Check size={14} /> : <Copy size={14} />}
              {copiedLink ? "Đã copy link" : "Copy link"}
            </button>

            {isOwner && (
              <>
                <a
                  className="btn"
                  href="#/all"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Eye size={14} /> Mở trang khách
                </a>
                <button
                  type="button"
                  className="btn primary"
                  onClick={onCreateOrder}
                >
                  <Plus size={14} /> Tạo đơn mới
                </button>
              </>
            )}
          </div>
        </div>

        <div className="all-stats-grid">
          <div className="all-stat-card">
            <span className="all-stat-label">
              {hasActiveSearch ? "Đơn tìm thấy" : "Tổng số đơn"}
            </span>
            <span className="all-stat-value">{totals.count}</span>
          </div>
          <div className="all-stat-card">
            <span className="all-stat-label">Tổng tiền đơn</span>
            <span className="all-stat-value">{formatVnd(totals.targetVnd)}</span>
          </div>
          <div className="all-stat-card">
            <span className="all-stat-label">Đã dán bill</span>
            <span className="all-stat-value good">{formatVnd(totals.paidVnd)}</span>
          </div>
          <div className="all-stat-card">
            <span className="all-stat-label">Còn thiếu</span>
            <span className={`all-stat-value${totals.remainingVnd > 0 ? " warn" : " good"}`}>
              {totals.remainingVnd > 0 ? formatVnd(totals.remainingVnd) : "0 ₫"}
            </span>
          </div>
        </div>
      </section>

      {/* ===== Prominent Customer Search Panel ===== */}
      <section className="all-search-panel" aria-label="Tìm kiếm đơn của khách">
        <div className="all-search-box">
          <Search size={18} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập tên khách để tìm đơn (không cần gõ dấu)..."
            aria-label="Tìm đơn theo tên khách"
          />
          {query && (
            <button
              type="button"
              className="all-search-clear"
              onClick={() => setQuery("")}
              aria-label="Xóa từ khóa tìm kiếm"
              title="Xóa"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <div className="all-filter-bar">
          <div className="all-status-pills" role="group" aria-label="Lọc theo trạng thái">
            <button
              type="button"
              className={`status-filter-btn${statusFilter === "all" ? " active" : ""}`}
              onClick={() => setStatusFilter("all")}
            >
              Tất cả <span className="tabular">({statusCounts.all})</span>
            </button>
            <button
              type="button"
              className={`status-filter-btn${statusFilter === "collecting" ? " active" : ""}`}
              onClick={() => setStatusFilter("collecting")}
            >
              <span className="dot collecting" /> Đang gom{" "}
              <span className="tabular">({statusCounts.collecting})</span>
            </button>
            <button
              type="button"
              className={`status-filter-btn${statusFilter === "full" ? " active" : ""}`}
              onClick={() => setStatusFilter("full")}
            >
              <span className="dot full" /> Đủ tiền{" "}
              <span className="tabular">({statusCounts.full})</span>
            </button>
            <button
              type="button"
              className={`status-filter-btn${statusFilter === "paid" ? " active" : ""}`}
              onClick={() => setStatusFilter("paid")}
            >
              <span className="dot paid" /> Đã thanh toán{" "}
              <span className="tabular">({statusCounts.paid})</span>
            </button>
          </div>
        </div>

        {customerNames.length > 0 && (
          <div className="customer-chips">
            <span className="small muted" style={{ fontWeight: 600 }}>
              Tên khách nhanh:
            </span>
            {customerNames.map(([name, count]) => {
              const isActive =
                normalizeSearchText(query) === normalizeSearchText(name) &&
                Boolean(query.trim());
              return (
                <button
                  key={name}
                  type="button"
                  className={`customer-chip-btn${isActive ? " active" : ""}`}
                  onClick={() => setQuery(isActive ? "" : name)}
                >
                  {name} ({count})
                </button>
              );
            })}
          </div>
        )}

        {hasActiveSearch && (
          <div className="search-result-bar">
            <span>
              Kết quả cho &ldquo;{query.trim()}&rdquo;: {totals.count} đơn
            </span>
            <span>
              Tổng: {formatVnd(totals.targetVnd)} · Đã bill: {formatVnd(totals.paidVnd)}
              {totals.remainingVnd > 0
                ? ` · Còn thiếu: ${formatVnd(totals.remainingVnd)}`
                : ""}
            </span>
          </div>
        )}
      </section>

      {/* ===== Grouped Order Rows ===== */}
      {orders.length === 0 ? (
        <div className="empty-state">
          <QrCode size={36} strokeWidth={1.5} />
          <h2 style={{ margin: 0, fontFamily: "var(--font-ui)" }}>
            Chưa có đơn hàng nào
          </h2>
          <p className="small muted" style={{ margin: 0, maxWidth: 420 }}>
            {isViewer
              ? "Hiện chủ đơn chưa tạo đơn nào. Khi có đơn mới, tất cả đơn sẽ tự hiển thị tại đây để bạn tìm và xem."
              : "Tạo đơn đầu tiên để bắt đầu quản lý QR, số lượng × tỉ giá 3.950 và bill."}
          </p>
          {isOwner && (
            <button type="button" className="btn primary" onClick={onCreateOrder}>
              <Plus size={15} /> Tạo đơn mới
            </button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <Search size={32} strokeWidth={1.5} />
          <h2 style={{ margin: 0, fontFamily: "var(--font-ui)" }}>
            Không tìm thấy đơn nào khớp &ldquo;{query}&rdquo;
          </h2>
          <p className="small muted" style={{ margin: 0 }}>
            Thử gõ ngắn hơn (ví dụ tên riêng không dấu) hoặc xóa bộ lọc trạng thái.
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setQuery("");
              setStatusFilter("all");
            }}
          >
            Xem tất cả {orders.length} đơn
          </button>
        </div>
      ) : (
        <div className="all-order-row-wrap">
          {groups.map((g) => (
            <section className="orders-section" key={g.key} style={{ padding: 0 }}>
              <div className="orders-section-head">
                <span className={`dot ${g.key}`} />
                <span>{g.label}</span>
                <span className="count-pill">{g.rows.length}</span>
              </div>

              {g.rows.length === 0 ? (
                <div className="small muted" style={{ paddingLeft: 14 }}>
                  Không có đơn nào ở nhóm này.
                </div>
              ) : (
                <ul className="order-list">
                  {g.rows.map(({ order, stats }) => {
                    const isMine =
                      (currentGuestName &&
                        orderBelongsToGuest(order, currentGuestName)) ||
                      (hasActiveSearch &&
                        orderBelongsToGuest(order, query.trim()));
                    return (
                      <li key={order.id}>
                        <button
                          type="button"
                          className={`order-row all-order-row ${stats.status}`}
                          onClick={() => onSelectOrder(order.id)}
                        >
                          <div className="all-order-thumb">
                            {order.qrUrl ? (
                              <img src={order.qrUrl} alt="QR" />
                            ) : (
                              <QrCode size={22} strokeWidth={1.5} />
                            )}
                          </div>

                          <div className="order-main">
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                flexWrap: "wrap",
                              }}
                            >
                              <span className="order-name">
                                {order.name || "Đơn chưa đặt tên"}
                              </span>
                              {isMine && (
                                <span className="order-mine-pill">Khớp tên</span>
                              )}
                            </div>
                            <span className="order-money">
                              SL: <strong>{formatQty(stats.paidQty)}</strong> /{" "}
                              {formatQty(stats.targetQty)} (tỉ giá{" "}
                              {formatRate(stats.rate)})
                            </span>
                            <span className="order-dong">
                              = {formatVnd(stats.targetVnd)}
                            </span>
                            <div className="bar" style={{ marginTop: 2 }}>
                              <div
                                className={`bar-fill${
                                  stats.status === "paid"
                                    ? " paid"
                                    : stats.status === "full"
                                      ? " full"
                                      : ""
                                }`}
                                style={{ width: `${stats.progress}%` }}
                              />
                            </div>
                          </div>

                          <div className="order-people">
                            <span className="small muted">Tên khách</span>
                            <span style={{ fontWeight: 700, fontSize: 13.5 }}>
                              {order.customerName || "Chưa ghi tên"}
                            </span>
                            <span className="small muted tabular">
                              {stats.billCount} bill · đã trả{" "}
                              {formatVnd(stats.paidVnd)}
                            </span>
                            {stats.remainingVnd > 0 && stats.status !== "paid" && (
                              <span
                                style={{
                                  color: "var(--warn)",
                                  fontSize: 12,
                                  fontWeight: 600,
                                }}
                              >
                                Còn thiếu {formatVnd(stats.remainingVnd)}
                              </span>
                            )}
                          </div>

                          <div className="order-times">
                            <span
                              className={`order-tag ${
                                stats.status === "paid"
                                  ? "done"
                                  : stats.status === "full"
                                    ? "waiting"
                                    : "collecting"
                              }`}
                            >
                              {STATUS_META[stats.status].label}
                            </span>
                            <span className="small muted tabular">
                              Cập nhật: {formatTime(order.updatedAt)}
                            </span>
                            <span
                              className="small"
                              style={{ color: "var(--accent)", fontWeight: 600 }}
                            >
                              Xem QR &amp; bill →
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
