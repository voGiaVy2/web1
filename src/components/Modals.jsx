import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Lock,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  formatQty,
  formatRate,
  formatTime,
  formatVnd,
  getOrderStats,
  STATUS_META,
} from "../utils/format";
import { downloadDataUrl } from "../utils/image";
import {
  buildAllOrdersShareUrl,
  buildGuestShareUrl,
  buildOrderShareUrl,
  orderBelongsToGuest,
} from "../utils/storage";
import { isCloudEnabled } from "../utils/supabase";

export function OrdersModal({
  orders,
  globalRate,
  currentGuestName,
  onSelect,
  onClose,
}) {
  const [personFilter, setPersonFilter] = useState(
    currentGuestName ? "__mine__" : "all"
  );

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const enriched = useMemo(
    () => orders.map((order) => ({ order, stats: getOrderStats(order, globalRate) })),
    [orders, globalRate]
  );

  const people = useMemo(() => {
    const set = new Set();
    for (const { order } of enriched) {
      if (order.customerName?.trim()) set.add(order.customerName.trim());
      for (const b of order.bills || []) {
        if (b.senderName?.trim()) set.add(b.senderName.trim());
      }
    }
    return [...set];
  }, [enriched]);

  const filtered = useMemo(() => {
    if (personFilter === "all") return enriched;
    if (personFilter === "__mine__" && currentGuestName) {
      return enriched.filter(({ order }) =>
        orderBelongsToGuest(order, currentGuestName)
      );
    }
    return enriched.filter(({ order }) => orderBelongsToGuest(order, personFilter));
  }, [enriched, personFilter, currentGuestName]);

  const groups = useMemo(() => {
    const collecting = filtered.filter((x) => x.stats.status === "collecting");
    const full = filtered.filter((x) => x.stats.status === "full");
    const paid = filtered.filter((x) => x.stats.status === "paid");
    return [
      { key: "collecting", label: "Chưa chuyển đủ", rows: collecting },
      { key: "full", label: "Hoàn thành", rows: full },
      { key: "paid", label: "Hoàn thành (đã chuyển đủ)", rows: paid },
    ].filter((g) => g.key !== "full" || g.rows.length > 0);
  }, [filtered]);

  const totalRemainingVnd = useMemo(
    () =>
      filtered
        .filter((x) => x.stats.status !== "paid")
        .reduce((acc, x) => acc + x.stats.remainingVnd, 0),
    [filtered]
  );

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="modal orders"
        role="dialog"
        aria-modal="true"
        aria-label="Tổng hợp tất cả đơn"
      >
        <div className="modal-head">
          <h2>Tổng hợp đơn hàng</h2>
          <select
            className="filter-select"
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            aria-label="Lọc theo tên khách"
          >
            <option value="all">Tất cả các đơn ({orders.length})</option>
            {currentGuestName && (
              <option value="__mine__">Đơn của tôi ({currentGuestName})</option>
            )}
            {people
              .filter(
                (p) =>
                  !currentGuestName ||
                  p.toLowerCase() !== currentGuestName.trim().toLowerCase()
              )
              .map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
          </select>
          {totalRemainingVnd > 0 && (
            <span className="orders-to-pay">
              Cần thu thêm: {formatVnd(totalRemainingVnd)}
            </span>
          )}
          <button
            type="button"
            className="icon-btn"
            style={{ marginLeft: totalRemainingVnd > 0 ? 0 : "auto" }}
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {orders.length === 0 ? (
            <div className="bills-empty-ro">Chưa có đơn hàng nào.</div>
          ) : (
            groups.map((g) => (
              <section className="orders-section" key={g.key}>
                <div className="orders-section-head">
                  <span className={`dot ${g.key}`} />
                  <span>{g.label}</span>
                  <span className="count-pill">{g.rows.length}</span>
                </div>

                {g.rows.length === 0 ? (
                  <div className="small muted" style={{ paddingLeft: 14 }}>
                    Không có đơn nào ở trạng thái này.
                  </div>
                ) : (
                  <ul className="order-list">
                    {g.rows.map(({ order, stats }) => {
                      const isMine =
                        currentGuestName &&
                        orderBelongsToGuest(order, currentGuestName);
                      return (
                        <li key={order.id}>
                          <button
                            type="button"
                            className={`order-row ${stats.status}`}
                            onClick={() => {
                              onSelect(order.id);
                              onClose();
                            }}
                          >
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
                                  <span className="order-mine-pill">Của bạn</span>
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
                              <div className="bar" style={{ marginTop: 3 }}>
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
                              <span className="small muted">Khách / bill</span>
                              <span style={{ fontWeight: 600, fontSize: 13 }}>
                                {order.customerName || "—"}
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
                              {order.paidAt && (
                                <span
                                  className="small"
                                  style={{ color: "var(--good)" }}
                                >
                                  TT lúc: {formatTime(order.paidAt)}
                                </span>
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function ShareModal({
  initialTab = "guests",
  orders,
  guests,
  activeOrder,
  activeStats,
  globalRate,
  onAddGuest,
  onUpdateGuestRole,
  onDeleteGuest,
  onOpenRoute,
  onClose,
  onToast,
}) {
  const [tab, setTab] = useState(
    initialTab === "order" && activeOrder ? "order" : "guests"
  );
  const [guestName, setGuestName] = useState("");
  const [guestRole, setGuestRole] = useState("viewer");
  const [copiedKey, setCopiedKey] = useState(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const orderShareUrl = useMemo(
    () => (activeOrder ? buildOrderShareUrl(activeOrder, globalRate) : ""),
    [activeOrder, globalRate]
  );

  const generalGuestUrl = useMemo(() => buildAllOrdersShareUrl(), []);

  const summaryText = useMemo(() => {
    if (!activeOrder || !activeStats) return "";
    const lines = [
      `ĐƠN: ${activeOrder.name || "Đơn chưa đặt tên"}`,
      activeOrder.customerName ? `Khách: ${activeOrder.customerName}` : null,
      `Số lượng: ${formatQty(activeStats.targetQty)} × ${formatRate(activeStats.rate)} = ${formatVnd(activeStats.targetVnd)}`,
      `Đã dán bill: ${formatQty(activeStats.paidQty)} (${formatVnd(activeStats.paidVnd)}) · ${activeStats.billCount} bill`,
      activeStats.remainingVnd > 0 && activeStats.status !== "paid"
        ? `Còn thiếu: ${formatQty(activeStats.remainingQty)} (${formatVnd(activeStats.remainingVnd)})`
        : `Trạng thái: ${STATUS_META[activeStats.status].label}`,
      activeOrder.note ? `Ghi chú: ${activeOrder.note}` : null,
      `Link xem đơn (chỉ xem): ${orderShareUrl}`,
    ].filter(Boolean);
    return lines.join("\n");
  }, [activeOrder, activeStats, orderShareUrl]);

  async function copyValue(text, key, msg) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
      onToast(msg);
    } catch {
      onToast("Không copy tự động được — hãy chọn và nhấn Ctrl+C");
    }
  }

  function handleSubmitGuest(e) {
    e.preventDefault();
    const name = guestName.trim();
    if (!name) {
      onToast("Hãy nhập tên khách trước khi thêm");
      return;
    }
    onAddGuest(name, guestRole);
    setGuestName("");
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="modal"
        style={{ maxWidth: 580 }}
        role="dialog"
        aria-modal="true"
        aria-label="Khách và chia sẻ"
      >
        <div className="modal-head">
          <h2>Khách &amp; Chia sẻ</h2>
          <button
            type="button"
            className="icon-btn"
            style={{ marginLeft: "auto" }}
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ maxHeight: "78dvh" }}>
          <div className="modal-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "guests"}
              className={tab === "guests" ? "active" : ""}
              onClick={() => setTab("guests")}
            >
              <Users size={14} /> Thêm khách ({guests.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "order"}
              className={tab === "order" ? "active" : ""}
              onClick={() => setTab("order")}
              disabled={!activeOrder}
            >
              <Link2 size={14} /> Link đơn hiện tại
            </button>
          </div>

          {tab === "guests" ? (
            <>
              <form className="invite-row" onSubmit={handleSubmitGuest}>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Nhập tên khách để tạo link riêng..."
                  aria-label="Tên khách"
                />
                <select
                  value={isCloudEnabled ? "viewer" : guestRole}
                  onChange={(e) => setGuestRole(e.target.value)}
                  aria-label="Quyền truy cập"
                  disabled={isCloudEnabled}
                >
                  <option value="viewer">Chỉ xem (không sửa)</option>
                  {!isCloudEnabled && <option value="editor">Có thể chỉnh sửa</option>}
                </select>
                <button type="submit" className="btn primary">
                  <UserPlus size={14} /> Thêm khách
                </button>
              </form>

              <div className="notice-box" style={{ display: "grid", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Lock size={13} />
                  <strong>Quyền Chỉ xem (mặc định cho khách):</strong>
                </div>
                <div>
                  Khách mở link sẽ thấy mục <strong>Đơn của tôi</strong> (tự lọc theo tên khách) và
                  toàn bộ <strong>Tất cả các đơn khác</strong> để tra cứu, phóng to/tải QR &amp; bill —{" "}
                  <strong>không thể sửa, dán, xóa hay đổi trạng thái</strong>.
                </div>
              </div>

              {guests.length === 0 ? (
                <div className="bills-empty-ro">
                  Chưa có khách nào được thêm. Nhập tên khách ở trên để tạo link xem riêng.
                </div>
              ) : (
                <ul className="member-list">
                  {guests.map((g) => {
                    const matchCount = orders.filter((o) =>
                      orderBelongsToGuest(o, g.name)
                    ).length;
                    const gUrl = buildGuestShareUrl(g);
                    const isCopied = copiedKey === g.id;
                    return (
                      <li key={g.id} className="member-card">
                        <div className="member-card-top">
                          <span className="member-name">{g.name}</span>
                          <span className={`role-chip ${g.role}`}>
                            {g.role === "viewer" ? (
                              <>
                                <Lock size={11} /> Chỉ xem
                              </>
                            ) : (
                              "Có thể sửa"
                            )}
                          </span>
                          <span className="member-count">
                            {matchCount} đơn trùng tên
                          </span>
                          <div className="member-actions">
                            {!isCloudEnabled && (
                              <select
                                className="filter-select"
                                style={{ padding: "4px 7px", fontSize: 11.5 }}
                                value={g.role}
                                onChange={(e) => onUpdateGuestRole(g.id, e.target.value)}
                                aria-label={`Đổi quyền của ${g.name}`}
                              >
                                <option value="viewer">Chỉ xem</option>
                                <option value="editor">Có thể sửa</option>
                              </select>
                            )}
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 28, height: 28 }}
                              onClick={() => onDeleteGuest(g.id)}
                              title="Xóa khách"
                              aria-label={`Xóa ${g.name}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div className="link-field">
                          <input
                            type="text"
                            readOnly
                            value={gUrl}
                            onFocus={(e) => e.target.select()}
                          />
                          <button
                            type="button"
                            className="btn small"
                            onClick={() =>
                              copyValue(gUrl, g.id, `Đã copy link cho ${g.name}`)
                            }
                          >
                            {isCopied ? <Check size={13} /> : <Copy size={13} />}
                            {isCopied ? "Đã copy" : "Copy"}
                          </button>
                          <button
                            type="button"
                            className="btn primary small"
                            onClick={() => {
                              onOpenRoute(`#/join/${g.token}`);
                              onClose();
                            }}
                          >
                            <ExternalLink size={13} /> Xem thử
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="field" style={{ marginTop: 4 }}>
                <span className="field-label">
                  Link xem chung tất cả đơn (Chỉ xem)
                </span>
                <div className="link-field">
                  <input
                    type="text"
                    readOnly
                    value={generalGuestUrl}
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    className="btn small"
                    onClick={() =>
                      copyValue(
                        generalGuestUrl,
                        "general",
                        "Đã copy link xem chung (Chỉ xem)"
                      )
                    }
                  >
                    {copiedKey === "general" ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === "general" ? "Đã copy" : "Copy"}
                  </button>
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => {
                      onOpenRoute("#/all");
                      onClose();
                    }}
                  >
                    <ExternalLink size={13} /> Mở
                  </button>
                </div>
              </div>
            </>
          ) : (
            activeOrder &&
            activeStats && (
              <>
                <div className="field">
                  <span className="field-label">
                    Đường dẫn chỉ xem đơn hiện tại (#/join/{activeOrder.id.slice(0, 8)}…)
                  </span>
                  <div className="link-field">
                    <input
                      type="text"
                      readOnly
                      value={orderShareUrl}
                      onFocus={(e) => e.target.select()}
                    />
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() =>
                        copyValue(
                          orderShareUrl,
                          "order-link",
                          "Đã copy link chỉ xem đơn"
                        )
                      }
                    >
                      {copiedKey === "order-link" ? (
                        <Check size={14} />
                      ) : (
                        <Copy size={14} />
                      )}
                      {copiedKey === "order-link" ? "Đã copy" : "Copy"}
                    </button>
                  </div>
                </div>

                <div className="field">
                  <span className="field-label">
                    Tóm tắt nhanh (gửi Zalo / Messenger)
                  </span>
                  <textarea
                    className="field-textarea"
                    rows={5}
                    readOnly
                    value={summaryText}
                    onFocus={(e) => e.target.select()}
                    style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}
                  />
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                      justifyContent: "flex-end",
                    }}
                  >
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        copyValue(
                          summaryText,
                          "order-text",
                          "Đã copy tóm tắt đơn"
                        )
                      }
                    >
                      {copiedKey === "order-text" ? (
                        <Check size={14} />
                      ) : (
                        <Copy size={14} />
                      )}
                      {copiedKey === "order-text" ? "Đã copy" : "Copy tóm tắt"}
                    </button>
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => {
                        onOpenRoute(`#/join/${activeOrder.id}`);
                        onClose();
                      }}
                    >
                      <ExternalLink size={14} /> Mở trang khách xem
                    </button>
                  </div>
                </div>
              </>
            )
          )}

          <div className="notice-box" style={{ fontSize: 12 }}>
            {isCloudEnabled ? (
              <>
                <strong>Đang đồng bộ Cloud (Supabase Realtime):</strong> Mọi đơn hàng, ảnh QR và
                ảnh bill bạn cập nhật ở trang chủ sẽ tự hiện ngay trên link khách cho 50+ người xem
                cùng lúc. Khách bị khóa ở quyền <strong>Chỉ xem (RLS)</strong> — không thể sửa hay
                phá dữ liệu.
              </>
            ) : (
              <>
                <strong>Đang chạy chế độ trên máy (localStorage):</strong> Khi nối Supabase và
                deploy Vercel (xem file <code>DEPLOY_VERCEL_SUPABASE.md</code>), toàn bộ đơn, ảnh
                QR &amp; bill sẽ đồng bộ trực tuyến thời gian thực cho 50+ khách và có đăng nhập
                bảo mật cho Chủ đơn.
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Lightbox({ item, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!item) return null;

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh phóng to"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <img src={item.src} alt={item.title || "Ảnh phóng to"} />
      <div className="lightbox-bar">
        {item.title && (
          <span
            style={{
              color: "#fff",
              fontSize: 13,
              fontWeight: 600,
              marginRight: 8,
            }}
          >
            {item.title}
          </span>
        )}
        <button
          type="button"
          className="btn primary small"
          onClick={() => downloadDataUrl(item.src, item.filename || "anh-bill.jpg")}
        >
          <Download size={13} /> {item.downloadLabel || "Tải ảnh bill"}
        </button>
        <button type="button" className="btn small" onClick={onClose}>
          <X size={13} /> Đóng (Esc)
        </button>
      </div>
    </div>
  );
}
