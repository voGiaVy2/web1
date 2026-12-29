import { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ClipboardPaste,
  ImagePlus,
  Trash2,
  Upload,
} from "lucide-react";
import {
  calcVnd,
  formatQty,
  formatTime,
  formatVnd,
  parseNumber,
} from "../utils/format";
import { readImagesFromClipboard } from "../utils/image";

export default function BillsSection({
  bills,
  rate,
  canEdit,
  onAddBillFiles,
  onUpdateBill,
  onDeleteBill,
  onZoom,
  onToast,
}) {
  const fileInputRef = useRef(null);
  const [personFilter, setPersonFilter] = useState("all");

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

  async function handlePasteClick() {
    if (!canEdit) return;
    try {
      const files = await readImagesFromClipboard();
      if (!files.length) {
        onToast("Clipboard chưa có ảnh bill. Copy ảnh rồi bấm lại nhé.");
        return;
      }
      await onAddBillFiles(files);
    } catch (err) {
      onToast(err.message);
    }
  }

  return (
    <section className="shots" aria-label="Ảnh bill chuyển khoản">
      <div className="shots-head">
        <div className="shots-title-wrap">
          <h2 className="shots-title">Ảnh bill / Chuyển khoản</h2>
          <span className="count-pill">{bills.length} bill</span>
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
            <>
              <button type="button" className="btn small" onClick={handlePasteClick}>
                <ClipboardPaste size={13} /> Dán bill
              </button>
              <button
                type="button"
                className="btn primary small"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={13} /> Tải ảnh bill
              </button>
            </>
          )}
        </div>
      </div>

      {canEdit && (
        <div className="paste-bar">
          <div className="paste-bar-info">
            <ClipboardPaste size={14} />
            <span>
              Nhấn <span className="kbd">Ctrl</span> + <span className="kbd">V</span> ở bất kỳ đâu
              hoặc kéo thả ảnh bill vào trang để dán ngay.
            </span>
          </div>
          <span className="small muted">
            Mỗi bill tự nhân <strong>SL × tỉ giá</strong> ra VNĐ ở góc
          </span>
        </div>
      )}

      {!canEdit && bills.length === 0 ? (
        <div className="bills-empty-ro">Chưa có ảnh bill nào được thêm vào đơn này.</div>
      ) : (
        <ul className="tx-grid">
          {canEdit && (
            <li className="tx-add">
              <button type="button" onClick={() => fileInputRef.current?.click()}>
                <span className="tx-add-plus" aria-hidden="true">
                  <ImagePlus size={20} />
                </span>
                <span className="tx-add-title">Dán hoặc thả bill</span>
                <span className="tx-add-note">
                  Ctrl+V từ clipboard, kéo thả hoặc bấm để chọn nhiều ảnh
                </span>
              </button>
            </li>
          )}

          {filtered.map((bill) => {
            const qtyNum = parseNumber(bill.quantity);
            const billVnd = calcVnd(bill.quantity, rate);
            const needsAmount = qtyNum === null || qtyNum <= 0;

            return (
              <li
                key={bill.id}
                className={`tx-card${needsAmount ? " needs-amount" : ""}${
                  bill.verified ? " verified" : ""
                }`}
              >
                <div className="tx-thumb-wrap">
                  <button
                    type="button"
                    className="tx-thumb"
                    onClick={() =>
                      onZoom({
                        src: bill.imageUrl,
                        title: `Bill ${bill.senderName || ""} ${
                          billVnd !== null ? `— ${formatVnd(billVnd)}` : ""
                        }`,
                      })
                    }
                    aria-label="Phóng to ảnh bill"
                  >
                    <img src={bill.imageUrl} alt={bill.senderName || "Ảnh bill"} />
                  </button>

                  <span className={`tx-badge-corner${billVnd !== null ? " good" : " warn"}`}>
                    {billVnd !== null ? formatVnd(billVnd) : "Chưa nhập SL"}
                  </span>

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
                        placeholder="Tên người chuyển..."
                        onChange={(e) =>
                          onUpdateBill(bill.id, { senderName: e.target.value })
                        }
                      />

                      <div className="qty-wrap compact">
                        <input
                          type="text"
                          inputMode="decimal"
                          className="qty-native-input tabular"
                          value={bill.quantity ?? ""}
                          placeholder="Số lượng"
                          onChange={(e) =>
                            onUpdateBill(bill.id, { quantity: e.target.value })
                          }
                        />
                        <div className="qty-meta-row">
                          <span className="qty-formula-hint">
                            {qtyNum !== null && qtyNum > 0
                              ? `${formatQty(qtyNum)} × ${Math.round(rate).toLocaleString("vi-VN")}`
                              : "SL bill"}
                          </span>
                          <span
                            className={`qty-corner-vnd${billVnd === null ? " empty" : ""}`}
                            style={{ fontSize: 10.5, padding: "2px 6px" }}
                          >
                            {billVnd !== null ? `= ${formatVnd(billVnd)}` : "0 ₫"}
                          </span>
                        </div>
                      </div>

                      <input
                        type="text"
                        className="tx-input"
                        value={bill.note || ""}
                        placeholder="Ghi chú (tùy chọn)"
                        onChange={(e) => onUpdateBill(bill.id, { note: e.target.value })}
                      />
                    </>
                  ) : (
                    <>
                      <div className="ro-text-line">
                        {bill.senderName?.trim() || "Chưa ghi tên"}
                      </div>

                      <div className="ro-qty-box compact">
                        <span>{qtyNum !== null && qtyNum > 0 ? formatQty(qtyNum) : "0"}</span>
                        <div className="qty-meta-row">
                          <span className="qty-formula-hint">
                            {qtyNum !== null && qtyNum > 0
                              ? `${formatQty(qtyNum)} × ${Math.round(rate).toLocaleString("vi-VN")}`
                              : "SL bill"}
                          </span>
                          <span
                            className={`qty-corner-vnd${billVnd === null ? " empty" : ""}`}
                            style={{ fontSize: 10.5, padding: "2px 6px" }}
                          >
                            {billVnd !== null ? `= ${formatVnd(billVnd)}` : "0 ₫"}
                          </span>
                        </div>
                      </div>

                      {bill.note && <div className="ro-note-line">{bill.note}</div>}
                    </>
                  )}

                  <div className="tx-foot">
                    <span className="tabular">{formatTime(bill.createdAt)}</span>
                    {canEdit ? (
                      <button
                        type="button"
                        className={`tx-verify-btn${bill.verified ? " verified" : ""}`}
                        onClick={() =>
                          onUpdateBill(bill.id, { verified: !bill.verified })
                        }
                      >
                        <CheckCircle2 size={12} />
                        {bill.verified ? "Đã duyệt" : "Duyệt"}
                      </button>
                    ) : (
                      bill.verified && (
                        <span className="tx-verify-btn verified">
                          <CheckCircle2 size={12} /> Đã duyệt
                        </span>
                      )
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canEdit && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = e.target.files ? [...e.target.files] : [];
            if (files.length) onAddBillFiles(files);
            e.target.value = "";
          }}
        />
      )}
    </section>
  );
}
