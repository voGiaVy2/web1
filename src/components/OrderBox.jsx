import { useRef } from "react";
import {
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Download,
  ImagePlus,
  QrCode,
  Replace,
  Trash2,
} from "lucide-react";
import {
  calcVnd,
  formatQty,
  formatRate,
  formatTime,
  formatVnd,
  parseNumber,
} from "../utils/format";
import {
  compressImageToDataUrl,
  downloadDataUrl,
  extractImageFiles,
  readImagesFromClipboard,
} from "../utils/image";

export default function OrderBox({
  order,
  stats,
  globalRate,
  canEdit,
  onUpdate,
  onApplyRateAll,
  onZoom,
  onToast,
}) {
  const qrInputRef = useRef(null);

  const qtyNum = parseNumber(order.quantity);
  const rateNum = stats.rate;
  const cornerVnd = calcVnd(order.quantity, rateNum);

  async function handleQrFile(file) {
    if (!canEdit || !file) return;
    if (!file.type.startsWith("image/")) {
      onToast("Vui lòng chọn file ảnh QR hợp lệ");
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file, { maxSide: 960, quality: 0.85 });
      onUpdate({ qrUrl: dataUrl });
      onToast("Đã dán mã QR vào đơn");
    } catch (err) {
      onToast(`Không tải được QR: ${err.message}`);
    }
  }

  async function handlePasteQrButton() {
    if (!canEdit) return;
    try {
      const files = await readImagesFromClipboard();
      if (!files.length) {
        onToast("Clipboard chưa có ảnh QR. Hãy copy ảnh QR trước.");
        return;
      }
      await handleQrFile(files[0]);
    } catch (err) {
      onToast(err.message);
    }
  }

  function handleQrPasteEvent(e) {
    if (!canEdit) return;
    const files = extractImageFiles(e.clipboardData);
    if (files.length) {
      e.preventDefault();
      e.stopPropagation();
      handleQrFile(files[0]);
    }
  }

  function handleQrDrop(e) {
    if (!canEdit) return;
    const files = extractImageFiles(e.dataTransfer);
    if (files.length) {
      e.preventDefault();
      e.stopPropagation();
      handleQrFile(files[0]);
    }
  }

  function handleSetStatus(nextStatus) {
    if (!canEdit) return;
    if (nextStatus === "paid") {
      onUpdate({ paid: true, paidAt: new Date().toISOString() });
      onToast("Đã đánh dấu Đã thanh toán");
    } else {
      onUpdate({ paid: false, paidAt: null });
    }
  }

  return (
    <section className="box" aria-label="Thông tin đơn và mã QR">
      {/* ===== Left: QR Code Slot ===== */}
      <div
        className="box-qr"
        tabIndex={canEdit ? -1 : undefined}
        onPaste={canEdit ? handleQrPasteEvent : undefined}
        onDragOver={canEdit ? (e) => e.preventDefault() : undefined}
        onDrop={canEdit ? handleQrDrop : undefined}
      >
        <div className="box-section-label">
          <span>Mã QR thanh toán</span>
          {order.qrUrl && (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => downloadDataUrl(order.qrUrl, `qr-${order.id.slice(0, 6)}.jpg`)}
              title="Tải ảnh QR về máy"
            >
              <Download size={13} /> Tải
            </button>
          )}
        </div>

        <div className="qr-slot">
          {order.qrUrl ? (
            <>
              <button
                type="button"
                className="qr-thumb"
                onClick={() =>
                  onZoom({ src: order.qrUrl, title: `Mã QR — ${order.name || "Đơn"}` })
                }
                aria-label="Phóng to mã QR"
              >
                <img src={order.qrUrl} alt="Mã QR thanh toán" />
              </button>
              {canEdit && (
                <div className="qr-actions">
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => qrInputRef.current?.click()}
                  >
                    <Replace size={13} /> Đổi QR
                  </button>
                  <button
                    type="button"
                    className="btn small danger"
                    onClick={() => {
                      onUpdate({ qrUrl: null });
                      onToast("Đã gỡ mã QR");
                    }}
                  >
                    <Trash2 size={13} /> Xóa
                  </button>
                </div>
              )}
            </>
          ) : canEdit ? (
            <div
              className="drop-zone qr-drop"
              tabIndex={0}
              onPaste={handleQrPasteEvent}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleQrDrop}
            >
              <QrCode size={32} strokeWidth={1.6} />
              <div>
                <strong>Dán hoặc kéo thả mã QR</strong>
                <div className="small muted">Nhấp vào ô này rồi Ctrl+V</div>
              </div>
              <div className="qr-drop-btns">
                <button
                  type="button"
                  className="btn primary small"
                  onClick={handlePasteQrButton}
                >
                  <ClipboardPaste size={13} /> Dán QR
                </button>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => qrInputRef.current?.click()}
                >
                  <ImagePlus size={13} /> Chọn ảnh
                </button>
              </div>
            </div>
          ) : (
            <div className="qr-empty">
              <QrCode size={28} strokeWidth={1.5} />
              <span>Chưa có mã QR</span>
            </div>
          )}

          {canEdit && (
            <input
              ref={qrInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                handleQrFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          )}
        </div>

        {canEdit && (
          <div className="qr-paste-hint">
            Nhấn vào khung QR rồi bấm <span className="kbd">Ctrl</span> +{" "}
            <span className="kbd">V</span> để dán nhanh ảnh QR.
          </div>
        )}
      </div>

      {/* ===== Right: Name, Qty x Rate = VND corner badge, Note, Progress ===== */}
      <div className="box-main">
        <div className="form-grid">
          <div className="field">
            <span className="field-label">Tên đơn / sản phẩm</span>
            {canEdit ? (
              <input
                type="text"
                className="field-input"
                value={order.name || ""}
                placeholder="Nhập tên đơn hoặc sản phẩm..."
                onChange={(e) => onUpdate({ name: e.target.value })}
              />
            ) : (
              <div className={`ro-box${!order.name ? " muted-empty" : ""}`}>
                {order.name || "Chưa đặt tên"}
              </div>
            )}
          </div>

          <div className="field">
            <span className="field-label">Tên khách</span>
            {canEdit ? (
              <input
                type="text"
                className="field-input"
                value={order.customerName || ""}
                placeholder="Nhập tên khách..."
                onChange={(e) => onUpdate({ customerName: e.target.value })}
              />
            ) : (
              <div className={`ro-box${!order.customerName ? " muted-empty" : ""}`}>
                {order.customerName || "Chưa ghi tên khách"}
              </div>
            )}
          </div>

          {/* Quantity with auto-calculated small VND amount in corner */}
          <div className="field">
            <span className="field-label">
              <span>Số lượng</span>
              <span className="small muted">Tự nhân tỉ giá</span>
            </span>
            {canEdit ? (
              <div className="qty-wrap">
                <input
                  type="text"
                  inputMode="decimal"
                  className="qty-native-input tabular"
                  value={order.quantity ?? ""}
                  placeholder="0"
                  onChange={(e) => onUpdate({ quantity: e.target.value })}
                />
                <div className="qty-meta-row">
                  <span className="qty-formula-hint">
                    {qtyNum !== null && qtyNum > 0
                      ? `${formatQty(qtyNum)} × ${formatRate(rateNum)}`
                      : `× ${formatRate(rateNum)}`}
                  </span>
                  <span
                    className={`qty-corner-vnd${cornerVnd === null ? " empty" : ""}`}
                    title="Số tiền tự động tính theo tỉ giá"
                  >
                    {cornerVnd !== null ? `= ${formatVnd(cornerVnd)}` : "0 ₫"}
                  </span>
                </div>
              </div>
            ) : (
              <div className="ro-qty-box">
                <span>{qtyNum !== null && qtyNum > 0 ? formatQty(qtyNum) : "0"}</span>
                <div className="qty-meta-row">
                  <span className="qty-formula-hint">
                    {qtyNum !== null && qtyNum > 0
                      ? `${formatQty(qtyNum)} × ${formatRate(rateNum)}`
                      : `× ${formatRate(rateNum)}`}
                  </span>
                  <span className={`qty-corner-vnd${cornerVnd === null ? " empty" : ""}`}>
                    {cornerVnd !== null ? `= ${formatVnd(cornerVnd)}` : "0 ₫"}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Exchange rate (defaults to 3950) */}
          <div className="field">
            <span className="field-label">
              <span>Tỉ giá</span>
              {canEdit && (
                <button
                  type="button"
                  className="btn ghost small"
                  style={{ padding: "1px 6px", fontSize: 11 }}
                  onClick={() => onApplyRateAll(rateNum)}
                  title="Áp dụng tỉ giá này cho tất cả các đơn"
                >
                  Áp dụng tất cả
                </button>
              )}
            </span>
            {canEdit ? (
              <div className="rate-wrap">
                <div className="rate-input-row">
                  <input
                    type="text"
                    inputMode="decimal"
                    className="qty-native-input tabular"
                    value={order.rate ?? String(globalRate)}
                    placeholder={String(globalRate)}
                    onChange={(e) => onUpdate({ rate: e.target.value })}
                  />
                  <span className="rate-unit">₫ / SL</span>
                </div>
                <span className="rate-sub">Mặc định: {formatRate(globalRate)} ₫</span>
              </div>
            ) : (
              <div className="rate-ro-box">
                <span className="rate-ro-val">1 = {formatVnd(rateNum)}</span>
                <span className="small muted">Áp dụng cho đơn này</span>
              </div>
            )}
          </div>

          <div className="field full-span">
            <span className="field-label">Ghi chú</span>
            {canEdit ? (
              <textarea
                className="field-textarea"
                rows={2}
                value={order.note || ""}
                placeholder="Thêm ghi chú cho đơn (tùy chọn)..."
                onChange={(e) => onUpdate({ note: e.target.value })}
              />
            ) : (
              <div className={`ro-box multiline${!order.note ? " muted-empty" : ""}`}>
                {order.note || "Không có ghi chú"}
              </div>
            )}
          </div>
        </div>

        {/* Summary Numbers & Progress Bar */}
        <div className="box-numbers">
          <div className="box-numbers-row">
            <div className="box-stat">
              <span className="box-caption">Tổng đã dán bill</span>
              <div className="box-big">
                <span>{formatQty(stats.paidQty)}</span>
                {stats.targetQty > 0 && (
                  <span className="box-of">/ {formatQty(stats.targetQty)}</span>
                )}
              </div>
              <div className="box-dong">
                = {formatVnd(stats.paidVnd)}
                {stats.targetVnd > 0 ? ` / ${formatVnd(stats.targetVnd)}` : ""}
              </div>
            </div>

            <div className="box-stat" style={{ textAlign: "right" }}>
              <span className="box-caption">
                {stats.overQty > 0
                  ? "Dư số lượng"
                  : stats.targetQty > 0 && stats.remainingQty === 0
                    ? "Trạng thái tiền"
                    : "Còn thiếu"}
              </span>
              <div
                className={`box-needed-val${
                  stats.targetQty > 0 && stats.remainingQty === 0 ? " done" : ""
                }`}
              >
                {stats.overQty > 0
                  ? `+${formatQty(stats.overQty)} (+${formatVnd(Math.round(stats.overQty * rateNum))})`
                  : stats.targetQty > 0 && stats.remainingQty === 0
                    ? "Đã đủ 100%"
                    : stats.targetQty > 0
                      ? `${formatQty(stats.remainingQty)} (${formatVnd(stats.remainingVnd)})`
                      : "Chưa nhập SL"}
              </div>
              <div className="small muted tabular">
                {stats.billCount} bill đã dán · {stats.verifiedCount} đã duyệt
              </div>
            </div>
          </div>

          <div className="bar" aria-label="Tiến độ thanh toán">
            <div
              className={`bar-fill${
                stats.status === "paid" ? " paid" : stats.status === "full" ? " full" : ""
              }`}
              style={{ width: `${stats.progress}%` }}
            />
          </div>

          <div className="box-foot-row">
            <span className="stamp-inline">
              {order.paid ? (
                <>
                  <CheckCircle2 size={14} style={{ color: "var(--good)" }} />
                  Đã thanh toán lúc {formatTime(order.paidAt)}
                </>
              ) : (
                <>
                  <Clock size={14} />
                  Cập nhật lúc {formatTime(order.updatedAt)}
                </>
              )}
            </span>

            {canEdit && (
              <div className="seg" role="group" aria-label="Trạng thái đơn">
                <button
                  type="button"
                  className={!order.paid && stats.status === "collecting" ? "active collecting" : ""}
                  onClick={() => handleSetStatus("collecting")}
                >
                  Đang gom
                </button>
                <button
                  type="button"
                  className={!order.paid && stats.status === "full" ? "active full" : ""}
                  onClick={() => handleSetStatus("full")}
                >
                  Đủ tiền
                </button>
                <button
                  type="button"
                  className={order.paid ? "active paid" : ""}
                  onClick={() => handleSetStatus("paid")}
                >
                  Đã thanh toán
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
