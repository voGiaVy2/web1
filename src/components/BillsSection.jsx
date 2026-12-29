import { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  ImagePlus,
  Trash2,
  Upload,
} from "lucide-react";
import { formatTime } from "../utils/format";

export default function BillsSection({
  bills,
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

  const openBillDownloadView = (bill) => {
    onZoom({
      src: bill.imageUrl,
      title: `Bill đã thanh toán${bill.senderName ? ` — ${bill.senderName}` : ""}`,
      downloadLabel: "Tải ảnh bill",
      filename: `bill-${bill.id.slice(0, 6)}.jpg`,
    });
  };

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
        <div className="bills-empty-ro">Chưa có ảnh bill nào được thêm vào đơn này.</div>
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
                  Bấm chọn ảnh, kéo thả hoặc Ctrl+V để đăng ngay
                </span>
              </button>
            </li>
          )}

          {filtered.map((bill) => (
            <li key={bill.id} className="tx-card verified">
              <div className="tx-thumb-wrap">
                <button
                  type="button"
                  className="tx-thumb"
                  onClick={() => openBillDownloadView(bill)}
                  aria-label="Xem và tải ảnh bill"
                >
                  <img src={bill.imageUrl} alt={bill.senderName || "Ảnh bill đã thanh toán"} />
                </button>

                <span className="tx-badge-corner good">Đã thanh toán</span>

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
                      onChange={(e) =>
                        onUpdateBill(bill.id, { senderName: e.target.value })
                      }
                    />

                    <button
                      type="button"
                      className="tx-paid-btn"
                      onClick={() => openBillDownloadView(bill)}
                    >
                      <CheckCircle2 size={15} />
                      <span>Đã thanh toán</span>
                      <span className="tx-paid-sub">
                        <Download size={12} /> Tải ảnh bill
                      </span>
                    </button>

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
                      {bill.senderName?.trim() || "Khách hàng"}
                    </div>

                    <button
                      type="button"
                      className="tx-paid-btn"
                      onClick={() => openBillDownloadView(bill)}
                    >
                      <CheckCircle2 size={15} />
                      <span>Đã thanh toán</span>
                      <span className="tx-paid-sub">
                        <Download size={12} /> Tải ảnh bill
                      </span>
                    </button>

                    {bill.note && <div className="ro-note-line">{bill.note}</div>}
                  </>
                )}

                <div className="tx-foot">
                  <span className="tabular">{formatTime(bill.createdAt)}</span>
                  <button
                    type="button"
                    className="tx-verify-btn verified"
                    onClick={() => openBillDownloadView(bill)}
                  >
                    <Download size={11} /> Tải ảnh bill
                  </button>
                </div>
              </div>
            </li>
          ))}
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
