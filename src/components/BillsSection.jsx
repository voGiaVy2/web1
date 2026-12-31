import { useMemo, useRef, useState } from "react";
import {
  ClipboardPaste,
  ImagePlus,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  calcVnd,
  formatQty,
  formatTime,
  formatVnd,
  parseNumber,
} from "../utils/format";
import {
  compressImageToDataUrl,
  extractImageFiles,
  readImagesFromClipboard,
} from "../utils/image";
import { hasRealBillImage } from "../utils/supabase";

export default function BillsSection({
  bills,
  rate,
  canEdit,
  onAddEmptyBill,
  onAttachBillImage,
  onUpdateBill,
  onDeleteBill,
  onZoom,
  onToast,
}) {
  const [personFilter, setPersonFilter] = useState("all");
  const fileInputRef = useRef(null);
  const targetBillIdRef = useRef(null);

  const people = useMemo(() => {
    const map = new Map();
    for (const b of bills) {
      const name = (b.senderName || "").trim() || "Chưa ghi tên";
      map.set(name, (map.get(name) || 0) + 1);
    }
    return [...map.entries()];
  }, [bills]);

  const filtered = useMemo(() => {
    if (personFilter === "all") return bills;
    return bills.filter(
      (b) => ((b.senderName || "").trim() || "Chưa ghi tên") === personFilter
    );
  }, [bills, personFilter]);

  async function applyImageFileToBill(billId, file) {
    if (!canEdit || !file) return;
    if (!file.type.startsWith("image/")) {
      onToast?.("Chỉ hỗ trợ file ảnh (PNG, JPG, WebP...)");
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxSide: 1200,
        quality: 0.76,
      });
      await onAttachBillImage(billId, dataUrl);
    } catch (err) {
      onToast?.(`Lỗi khi dán ảnh bill: ${err.message}`);
    }
  }

  async function handlePasteImageForBill(billId) {
    if (!canEdit) return;
    try {
      const files = await readImagesFromClipboard();
      if (!files.length) {
        onToast?.("Clipboard chưa có ảnh. Copy ảnh bill rồi bấm lại Dán ảnh nhé.");
        return;
      }
      await applyImageFileToBill(billId, files[0]);
    } catch (err) {
      onToast?.(err.message);
    }
  }

  function openFilePickerForBill(billId) {
    if (!canEdit) return;
    targetBillIdRef.current = billId;
    fileInputRef.current?.click();
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    const billId = targetBillIdRef.current;
    e.target.value = "";
    targetBillIdRef.current = null;
    if (file && billId) {
      applyImageFileToBill(billId, file);
    }
  }

  function handleCardPaste(e, billId) {
    if (!canEdit) return;
    const files = extractImageFiles(e.clipboardData);
    if (files.length) {
      e.preventDefault();
      e.stopPropagation();
      applyImageFileToBill(billId, files[0]);
    }
  }

  function handleCardDrop(e, billId) {
    if (!canEdit) return;
    const files = extractImageFiles(e.dataTransfer);
    if (files.length) {
      e.preventDefault();
      e.stopPropagation();
      applyImageFileToBill(billId, files[0]);
    }
  }

  const openBillDownloadView = (bill, billVnd) => {
    if (!hasRealBillImage(bill.imageUrl)) return;
    onZoom({
      src: bill.imageUrl,
      title: `Bill${bill.senderName ? ` — ${bill.senderName}` : ""}${
        billVnd !== null ? ` · ${formatVnd(billVnd)}` : ""
      }`,
      downloadLabel: "Tải ảnh bill",
      filename: `bill-${bill.id.slice(0, 6)}.jpg`,
    });
  };

  return (
    <section className="shots" aria-label="Ảnh bill chuyển khoản">
      {canEdit && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={handleFileChange}
        />
      )}
      <div className="shots-head">
        <div className="shots-title-wrap">
          <h2 className="shots-title">Ảnh bill / Chuyển khoản</h2>
          <span className="count-pill">{bills.length} lần chuyển</span>
        </div>

        <div className="shots-tools">
          {people.length > 1 && (
            <select
              className="filter-select"
              value={personFilter}
              onChange={(e) => setPersonFilter(e.target.value)}
              aria-label="Lọc theo tên người gửi"
            >
              <option value="all">Tất cả ({bills.length})</option>
              {people.map(([name, count]) => (
                <option key={name} value={name}>
                  {name} ({count})
                </option>
              ))}
            </select>
          )}
          {canEdit && (
            <button
              type="button"
              className="btn primary small"
              onClick={onAddEmptyBill}
            >
              <Plus size={14} /> Đăng bill
            </button>
          )}
        </div>
      </div>

      {!canEdit && bills.length === 0 ? (
        <div className="bills-empty-ro">Chưa có bill chuyển khoản nào cho đơn này.</div>
      ) : (
        <ul className="tx-grid">
          {canEdit && bills.length === 0 && (
            <li className="tx-add">
              <button type="button" onClick={onAddEmptyBill}>
                <span className="tx-add-plus" aria-hidden="true">
                  <Plus size={22} />
                </span>
                <span className="tx-add-title">Đăng bill</span>
                <span className="tx-add-note">
                  Tạo thẻ bill ngay — sau đó nhập số lượng và dán hoặc chọn ảnh
                </span>
              </button>
            </li>
          )}

          {filtered.map((bill) => {
            const qtyNum = parseNumber(bill.quantity);
            const billVnd = calcVnd(bill.quantity, rate);
            const missing = billVnd === null;
            const hasImage = hasRealBillImage(bill.imageUrl);

            return (
              <li
                key={bill.id}
                className={`tx-card${missing ? " needs-amount" : " verified"}`}
                tabIndex={canEdit ? -1 : undefined}
                onPaste={canEdit ? (e) => handleCardPaste(e, bill.id) : undefined}
                onDragOver={canEdit ? (e) => e.preventDefault() : undefined}
                onDrop={canEdit ? (e) => handleCardDrop(e, bill.id) : undefined}
              >
                <div className="tx-thumb-wrap">
                  {hasImage ? (
                    <button
                      type="button"
                      className="tx-thumb"
                      onClick={() => openBillDownloadView(bill, billVnd)}
                      aria-label="Xem và tải ảnh bill"
                    >
                      <img src={bill.imageUrl} alt={bill.senderName || "Ảnh bill"} />
                    </button>
                  ) : canEdit ? (
                    <div className="tx-img-empty">
                      <ImagePlus size={22} strokeWidth={1.6} />
                      <div className="tx-img-empty-btns">
                        <button
                          type="button"
                          className="btn primary small"
                          onClick={() => handlePasteImageForBill(bill.id)}
                        >
                          <ClipboardPaste size={13} /> Dán ảnh
                        </button>
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => openFilePickerForBill(bill.id)}
                        >
                          <ImagePlus size={13} /> Chọn ảnh
                        </button>
                      </div>
                      <span className="tx-img-empty-hint">
                        hoặc Ctrl+V / kéo thả ảnh
                      </span>
                    </div>
                  ) : (
                    <div className="tx-img-empty ro">
                      <ImagePlus size={20} strokeWidth={1.5} />
                      <span className="tx-img-empty-hint">Chưa đính kèm ảnh bill</span>
                    </div>
                  )}

                  {hasImage && (
                    <span className={`tx-badge-corner${missing ? " warn" : " good"}`}>
                      {missing ? "Chưa nhập SL" : `+ ${formatVnd(billVnd)}`}
                    </span>
                  )}

                  {canEdit && hasImage && (
                    <div className="tx-replace-group">
                      <button
                        type="button"
                        className="tx-replace"
                        onClick={() => handlePasteImageForBill(bill.id)}
                        title="Dán ảnh bill khác từ clipboard"
                        aria-label="Dán ảnh bill khác"
                      >
                        <ClipboardPaste size={13} /> Dán ảnh
                      </button>
                      <button
                        type="button"
                        className="tx-replace icon"
                        onClick={() => openFilePickerForBill(bill.id)}
                        title="Chọn ảnh bill khác từ thư viện"
                        aria-label="Chọn ảnh bill khác từ thư viện"
                      >
                        <ImagePlus size={13} />
                      </button>
                    </div>
                  )}

                  {canEdit && (
                    <button
                      type="button"
                      className="tx-delete"
                      onClick={() => onDeleteBill(bill.id)}
                      title="Xóa bill này"
                      aria-label="Xóa bill"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                <div className="tx-body">
                  {canEdit ? (
                    <>
                      <input
                        type="text"
                        className="tx-input"
                        value={bill.senderName || ""}
                        placeholder="Tên khách..."
                        onChange={(e) => onUpdateBill(bill.id, { senderName: e.target.value })}
                      />

                      <div className="qty-wrap compact">
                        <input
                          type="text"
                          inputMode="decimal"
                          className="qty-native-input tabular"
                          value={bill.quantity ?? ""}
                          placeholder="SL lần này"
                          onChange={(e) => onUpdateBill(bill.id, { quantity: e.target.value })}
                        />
                        <div className="qty-meta-row">
                          <span className="qty-formula-hint">
                            {qtyNum !== null && qtyNum > 0
                              ? `${formatQty(qtyNum)} × ${Math.round(rate).toLocaleString("vi-VN")}`
                              : "SL lần chuyển này"}
                          </span>
                          <span
                            className={`qty-corner-vnd${missing ? " empty" : ""}`}
                            style={{ fontSize: 10.5, padding: "2px 6px" }}
                          >
                            {missing ? "0 ₫" : `= ${formatVnd(billVnd)}`}
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="ro-text-line">
                      {bill.senderName?.trim() || "Khách hàng"}
                    </div>
                  )}

                  <button
                    type="button"
                    className={`tx-paid-btn${missing ? " pending" : ""}`}
                    onClick={() =>
                      hasImage
                        ? openBillDownloadView(bill, billVnd)
                        : canEdit
                          ? handlePasteImageForBill(bill.id)
                          : undefined
                    }
                    disabled={!hasImage && !canEdit}
                  >
                    <Wallet size={15} />
                    <span>
                      {missing
                        ? hasImage
                          ? "Xem bill"
                          : canEdit
                            ? "Dán ảnh bill"
                            : "Chưa có ảnh"
                        : `Đã chuyển ${formatVnd(billVnd)}`}
                    </span>
                  </button>

                  {canEdit ? (
                    <input
                      type="text"
                      className="tx-input"
                      value={bill.note || ""}
                      placeholder="Ghi chú (tùy chọn)"
                      onChange={(e) => onUpdateBill(bill.id, { note: e.target.value })}
                    />
                  ) : (
                    bill.note && <div className="ro-note-line">{bill.note}</div>
                  )}

                  <div className="tx-foot">
                    <span className="tabular">{formatTime(bill.createdAt)}</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
