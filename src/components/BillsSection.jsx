import { useMemo, useRef, useState } from "react";
import { ImagePlus, Trash2, Upload, Wallet } from "lucide-react";
import {
  calcVnd,
  formatQty,
  formatTime,
  formatVnd,
  parseNumber,
} from "../utils/format";

export default function BillsSection({
  bills,
  rate,
  canEdit,
  onAddBillFiles,
  onUpdateBill,
  onDeleteBill,
  onZoom,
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

  const openBillDownloadView = (bill, billVnd) => {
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
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} /> Đăng bill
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
              <button type="button" onClick={() => fileInputRef.current?.click()}>
                <span className="tx-add-plus" aria-hidden="true">
                  <ImagePlus size={20} />
                </span>
                <span className="tx-add-title">Đăng bill</span>
                <span className="tx-add-note">
                  Khách chuyển nhiều lần thì đăng từng bill, web tự cộng dồn
                </span>
              </button>
            </li>
          )}

          {filtered.map((bill) => {
            const qtyNum = parseNumber(bill.quantity);
            const billVnd = calcVnd(bill.quantity, rate);
            const missing = billVnd === null;

            return (
              <li key={bill.id} className={`tx-card${missing ? " needs-amount" : " verified"}`}>
                <div className="tx-thumb-wrap">
                  <button
                    type="button"
                    className="tx-thumb"
                    onClick={() => openBillDownloadView(bill, billVnd)}
                    aria-label="Xem và tải ảnh bill"
                  >
                    <img src={bill.imageUrl} alt={bill.senderName || "Ảnh bill"} />
                  </button>

                  <span className={`tx-badge-corner${missing ? " warn" : " good"}`}>
                    {missing ? "Chưa nhập số tiền" : `+ ${formatVnd(billVnd)}`}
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
                    onClick={() => openBillDownloadView(bill, billVnd)}
                  >
                    <Wallet size={15} />
                    <span>{missing ? "Xem bill" : `Đã chuyển ${formatVnd(billVnd)}`}</span>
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
