import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Cloud,
  Copy,
  Eye,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Share2,
  Sun,
  Trash2,
  Users,
  X,
} from "lucide-react";
import BrandLogo from "./components/BrandLogo";
import AllOrdersPage from "./components/AllOrdersPage";
import OrderBox from "./components/OrderBox";
import BillsSection from "./components/BillsSection";
import OwnerLogin from "./components/OwnerLogin";
import { Lightbox, OrdersModal, ShareModal } from "./components/Modals";
import {
  DEFAULT_RATE,
  formatQty,
  formatRate,
  formatVnd,
  getOrderStats,
  parseNumber,
  STATUS_META,
} from "./utils/format";
import { compressImageToDataUrl, extractImageFiles } from "./utils/image";
import {
  buildAllOrdersShareUrl,
  createSyncChannel,
  loadState,
  makeId,
  orderBelongsToGuest,
  parseHashRoute,
  saveState,
} from "./utils/storage";
import {
  applyRateAllCloud,
  deleteBillCloud,
  deleteGuestCloud,
  deleteOrderCloud,
  deleteStorageImageByUrl,
  fetchCloudData,
  insertBillCloud,
  insertGuestCloud,
  insertOrderCloud,
  isCloudEnabled,
  subscribeCloudChanges,
  supabase,
  updateBillCloud,
  updateGlobalRateCloud,
  updateOrderCloud,
  uploadImageToCloud,
} from "./utils/supabase";

export default function App() {
  const [state, setState] = useState(() => {
    const base = loadState();
    if (isCloudEnabled) {
      try {
        const saved = localStorage.getItem("int_theme_pref");
        if (saved === "dark" || saved === "light") {
          return { ...base, theme: saved, orders: [], guests: [] };
        }
      } catch {
        // ignore
      }
      return { ...base, orders: [], guests: [] };
    }
    return base;
  });
  const [route, setRoute] = useState(() => parseHashRoute());
  const [authSession, setAuthSession] = useState(null);
  const [authReady, setAuthReady] = useState(!isCloudEnabled);
  const [cloudLoading, setCloudLoading] = useState(isCloudEnabled);
  const [cloudError, setCloudError] = useState("");
  const [selectedId, setSelectedId] = useState(() => {
    const r = parseHashRoute();
    const s = loadState();
    if (r.mode === "join" && r.token && s.orders.some((o) => o.id === r.token)) {
      return r.token;
    }
    return s.orders[0]?.id || null;
  });
  const [selectedGuestFilter, setSelectedGuestFilter] = useState("");
  const [viewingOrderInAll, setViewingOrderInAll] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [showOrders, setShowOrders] = useState(false);
  const [shareModalTab, setShareModalTab] = useState(null); // null | "guests" | "order"
  const [lightbox, setLightbox] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [toast, setToast] = useState(null);

  const toastTimer = useRef(null);
  const syncRef = useRef(null);
  const dragDepthRef = useRef(0);
  const editSeqRef = useRef(0);
  const orderPendingRef = useRef(new Map());
  const billPendingRef = useRef(new Map());
  const globalRatePendingRef = useRef({ value: null, version: 0, timer: null });

  const mergeCloudOrdersWithPending = useCallback((serverOrders) => {
    const oPending = orderPendingRef.current;
    const bPending = billPendingRef.current;
    if (!oPending.size && !bPending.size) return serverOrders;

    return serverOrders.map((o) => {
      const oEntry = oPending.get(o.id);
      const nextBills = Array.isArray(o.bills)
        ? o.bills.map((b) => {
            const bEntry = bPending.get(b.id);
            return bEntry && Object.keys(bEntry.patch).length
              ? { ...b, ...bEntry.patch }
              : b;
          })
        : o.bills;
      if (oEntry && Object.keys(oEntry.patch).length) {
        return { ...o, ...oEntry.patch, bills: nextBills };
      }
      return nextBills !== o.bills ? { ...o, bills: nextBills } : o;
    });
  }, []);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  // Theme attribute (saved locally per device)
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme === "dark" ? "dark" : "light";
  }, [state.theme]);

  // Hash navigation listener
  useEffect(() => {
    const onHash = () => {
      const next = parseHashRoute();
      setRoute(next);
      setViewingOrderInAll(false);
      if (next.mode === "join" && next.token) {
        setSelectedId((prev) => prev || next.token);
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Supabase Auth session listener
  useEffect(() => {
    if (!isCloudEnabled || !supabase) return undefined;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setAuthSession(data.session || null);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setAuthSession(nextSession || null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const isOwnerRoute = route.mode === "owner" || route.mode === "overview";

  // Initial cloud fetch + realtime subscription (50+ customers update live!)
  useEffect(() => {
    if (!isCloudEnabled) return undefined;
    let cancelled = false;
    let debounce = null;

    const load = async (silent) => {
      if (!silent) {
        setCloudLoading(true);
        setCloudError("");
      }
      try {
        const includeGuests = Boolean(isOwnerRoute && authSession);
        const data = await fetchCloudData({ includeGuests });
        if (cancelled || !data) return;
        setState((prev) => ({
          ...prev,
          globalRate:
            globalRatePendingRef.current.value !== null
              ? globalRatePendingRef.current.value
              : data.globalRate,
          orders: mergeCloudOrdersWithPending(data.orders),
          guests: includeGuests ? data.guests : prev.guests,
        }));
      } catch (err) {
        if (!cancelled && !silent) {
          setCloudError(err?.message || "Không tải được dữ liệu từ Supabase.");
        }
      } finally {
        if (!cancelled && !silent) setCloudLoading(false);
      }
    };

    const timer = setTimeout(() => {
      load(false);
    }, 0);
    const unsubscribe = subscribeCloudChanges(() => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        load(true);
      }, 280);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(debounce);
      unsubscribe();
    };
  }, [isOwnerRoute, authSession, mergeCloudOrdersWithPending]);

  // Local mode cross-tab sync (when Supabase env vars are NOT set)
  useEffect(() => {
    if (isCloudEnabled) return undefined;
    const ch = createSyncChannel(() => {
      setState(loadState());
    });
    syncRef.current = ch;
    return () => ch.destroy();
  }, []);

  // Resolve current role & guest identity
  // IMPORTANT: On cloud mode, ANY customer link (#/all, #/join/...) is strictly read-only viewer!
  const session = useMemo(() => {
    if (isOwnerRoute) {
      return { role: "owner", guest: null, isIsolatedCustomer: false };
    }
    if (route.mode === "all") {
      return { role: "viewer", guest: null, isIsolatedCustomer: true };
    }
    // route.mode === "join"
    const matchedGuest = state.guests.find((g) => g.token === route.token);
    if (matchedGuest) {
      return {
        role: !isCloudEnabled && matchedGuest.role === "editor" ? "editor" : "viewer",
        guest: matchedGuest,
        isIsolatedCustomer: true,
      };
    }
    if (route.snapshot?.type === "guest") {
      return {
        role: !isCloudEnabled && route.snapshot.role === "editor" ? "editor" : "viewer",
        guest: {
          id: route.snapshot.id,
          name: route.snapshot.name,
          role: !isCloudEnabled && route.snapshot.role === "editor" ? "editor" : "viewer",
          token: route.token,
        },
        isIsolatedCustomer: true,
      };
    }
    return { role: "viewer", guest: null, isIsolatedCustomer: true };
  }, [isOwnerRoute, route, state.guests]);

  const role = session.role;
  const isOwner = role === "owner";
  const isViewer = role === "viewer";
  const isIsolatedCustomer = session.isIsolatedCustomer;
  const canEdit =
    (role === "owner" && (!isCloudEnabled || Boolean(authSession))) ||
    (!isCloudEnabled && role === "editor");

  const isAllOrdersPage =
    (route.mode === "all" || route.mode === "overview") && !viewingOrderInAll;

  const activeGuestName = session.guest?.name || selectedGuestFilter || "";

  // Persist helper for local mode (and theme preference in both modes)
  const updateLocalState = useCallback(
    (updater, { allowViewer = false } = {}) => {
      if (!allowViewer && isViewer) return;
      setState((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        if (!isCloudEnabled) {
          const res = saveState(next);
          if (!res.ok) {
            showToast(res.error);
            return prev;
          }
          syncRef.current?.notify();
        } else {
          // Only theme is persisted to localStorage in cloud mode
          try {
            const raw = localStorage.getItem("int_theme_pref");
            if (raw !== next.theme) localStorage.setItem("int_theme_pref", next.theme);
          } catch {
            // ignore
          }
        }
        return next;
      });
    },
    [isViewer, showToast]
  );



  const allCustomerNames = useMemo(() => {
    const set = new Set();
    for (const g of state.guests) {
      if (g.name?.trim()) set.add(g.name.trim());
    }
    for (const o of state.orders) {
      if (o.customerName?.trim()) set.add(o.customerName.trim());
      for (const b of o.bills || []) {
        if (b.senderName?.trim()) set.add(b.senderName.trim());
      }
    }
    return [...set];
  }, [state.guests, state.orders]);

  const activeOrder = useMemo(() => {
    const found = state.orders.find((o) => o.id === selectedId);
    if (found) return found;
    if (route.mode === "join" && route.token) {
      const byToken = state.orders.find((o) => o.id === route.token);
      if (byToken) return byToken;
      if (!isCloudEnabled && route.snapshot && route.snapshot.type === "order") {
        return {
          ...route.snapshot,
          qrUrl: null,
          bills: [],
          createdAt: route.snapshot.createdAt || null,
          updatedAt: route.snapshot.updatedAt || null,
          _fromSnapshot: true,
        };
      }
    }
    return state.orders[0] || null;
  }, [state.orders, selectedId, route]);

  useEffect(() => {
    if (isAllOrdersPage) {
      document.title = isIsolatedCustomer
        ? "Tra cứu đơn hàng — Chỉ xem"
        : "Tổng hợp tất cả đơn — I.N.T Đơn";
    } else if (activeOrder?.name) {
      document.title = `${activeOrder.name} — I.N.T Đơn`;
    } else {
      document.title = isIsolatedCustomer
        ? "Tra cứu đơn hàng — Chỉ xem"
        : "I.N.T — Quản lý đơn QR & Bill";
    }
  }, [isAllOrdersPage, isIsolatedCustomer, activeOrder?.name]);

  const activeStats = useMemo(
    () => (activeOrder ? getOrderStats(activeOrder, state.globalRate) : null),
    [activeOrder, state.globalRate]
  );

  const summary = useMemo(() => {
    let totalOrders = state.orders.length;
    let collecting = 0;
    let full = 0;
    let paid = 0;
    let totalTargetVnd = 0;
    let totalPaidVnd = 0;

    for (const o of state.orders) {
      const s = getOrderStats(o, state.globalRate);
      if (s.status === "paid") paid += 1;
      else if (s.status === "full") full += 1;
      else collecting += 1;
      totalTargetVnd += s.targetVnd;
      totalPaidVnd += s.paidVnd;
    }

    const overallProgress =
      totalTargetVnd > 0
        ? Math.min(100, Math.round((totalPaidVnd / totalTargetVnd) * 100))
        : 0;

    return {
      totalOrders,
      collecting,
      full,
      paid,
      totalTargetVnd,
      totalPaidVnd,
      overallProgress,
    };
  }, [state.orders, state.globalRate]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return state.orders;
    return state.orders.filter((o) => {
      const hay = `${o.name || ""} ${o.customerName || ""} ${o.note || ""} ${o.id}`.toLowerCase();
      return hay.includes(q);
    });
  }, [state.orders, search]);

  const myOrders = useMemo(() => {
    if (!activeGuestName) return [];
    return filteredOrders.filter((o) => orderBelongsToGuest(o, activeGuestName));
  }, [filteredOrders, activeGuestName]);

  const otherOrders = useMemo(() => {
    if (!activeGuestName) return filteredOrders;
    return filteredOrders.filter((o) => !orderBelongsToGuest(o, activeGuestName));
  }, [filteredOrders, activeGuestName]);

  // === Mutations (Cloud Supabase with Storage + Local fallback) ===
  const handleUpdateOrder = useCallback(
    async (patch) => {
      if (!canEdit || !activeOrder || activeOrder._fromSnapshot) return;
      const orderId = activeOrder.id;
      const previousQr = activeOrder.qrUrl;

      // Upload QR image to Supabase Storage first if it's a fresh dataURL
      let finalPatch = { ...patch };
      if (
        isCloudEnabled &&
        "qrUrl" in patch &&
        typeof patch.qrUrl === "string" &&
        patch.qrUrl.startsWith("data:")
      ) {
        showToast("Đang tải ảnh QR lên cloud...");
        try {
          finalPatch.qrUrl = await uploadImageToCloud(patch.qrUrl, `qr/${orderId}`);
          if (previousQr) deleteStorageImageByUrl(previousQr);
        } catch (err) {
          showToast(`Lỗi tải QR lên cloud: ${err.message}`);
          return;
        }
      } else if (isCloudEnabled && "qrUrl" in patch && patch.qrUrl === null && previousQr) {
        deleteStorageImageByUrl(previousQr);
      }

      // Immediate optimistic UI update
      setState((prev) => {
        const next = {
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? { ...o, ...finalPatch, updatedAt: new Date().toISOString() }
              : o
          ),
        };
        if (!isCloudEnabled) {
          saveState(next);
          syncRef.current?.notify();
        }
        return next;
      });

      if (!isCloudEnabled) return;

      // Accumulate patches per order with field-level versions so fast typing,
      // tabbing between fields, and Supabase realtime echoes never overwrite/drop input.
      let entry = orderPendingRef.current.get(orderId);
      if (!entry) {
        entry = { patch: {}, versions: {}, timer: null };
        orderPendingRef.current.set(orderId, entry);
      }
      for (const [field, value] of Object.entries(finalPatch)) {
        const seq = ++editSeqRef.current;
        entry.patch[field] = value;
        entry.versions[field] = seq;
      }

      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }

      const immediate = "qrUrl" in finalPatch || "paid" in finalPatch;
      const flush = async () => {
        const current = orderPendingRef.current.get(orderId);
        if (!current) return;
        current.timer = null;
        const toSend = { ...current.patch };
        const sentVersions = { ...current.versions };
        if (!Object.keys(toSend).length) {
          orderPendingRef.current.delete(orderId);
          return;
        }
        try {
          await updateOrderCloud(orderId, toSend);
          for (const [field, ver] of Object.entries(sentVersions)) {
            if (current.versions[field] === ver) {
              delete current.patch[field];
              delete current.versions[field];
            }
          }
          if (!Object.keys(current.patch).length && !current.timer) {
            orderPendingRef.current.delete(orderId);
          }
        } catch (err) {
          showToast(`Lưu cloud thất bại: ${err.message}`);
        }
      };

      if (immediate) {
        await flush();
      } else {
        entry.timer = setTimeout(flush, 450);
      }
    },
    [canEdit, activeOrder, showToast]
  );

  const handleCreateOrder = useCallback(async () => {
    if (!canEdit) return;
    const id = makeId(24);
    const now = new Date().toISOString();
    const newOrder = {
      id,
      name: "",
      customerName: "",
      quantity: "",
      rate: String(state.globalRate || DEFAULT_RATE),
      note: "",
      qrUrl: null,
      paid: false,
      paidAt: null,
      createdAt: now,
      updatedAt: now,
      bills: [],
    };

    if (isCloudEnabled) {
      try {
        await insertOrderCloud(newOrder);
      } catch (err) {
        showToast(`Không tạo được đơn: ${err.message}`);
        return;
      }
    }

    updateLocalState((prev) => ({
      ...prev,
      orders: [newOrder, ...prev.orders],
    }));
    setSelectedId(id);
    setViewingOrderInAll(true);
    if (route.mode === "overview") window.location.hash = "";
    setSidebarOpen(false);
    showToast("Đã tạo đơn mới — dán QR, nhập tên & số lượng");
  }, [canEdit, state.globalRate, route.mode, updateLocalState, showToast]);

  const handleDeleteOrder = useCallback(async () => {
    if (!canEdit || !activeOrder || activeOrder._fromSnapshot) return;
    const ok = window.confirm(
      `Xóa đơn "${activeOrder.name || "Đơn chưa đặt tên"}" và toàn bộ ảnh bill bên trong?`
    );
    if (!ok) return;

    const targetId = activeOrder.id;
    const targetQr = activeOrder.qrUrl;
    const targetBills = activeOrder.bills || [];

    const pendingOrder = orderPendingRef.current.get(targetId);
    if (pendingOrder?.timer) clearTimeout(pendingOrder.timer);
    orderPendingRef.current.delete(targetId);
    for (const b of targetBills) {
      const pendingBill = billPendingRef.current.get(b.id);
      if (pendingBill?.timer) clearTimeout(pendingBill.timer);
      billPendingRef.current.delete(b.id);
    }

    if (isCloudEnabled) {
      try {
        await deleteOrderCloud(targetId);
        if (targetQr) deleteStorageImageByUrl(targetQr);
        for (const b of targetBills) {
          if (b.imageUrl) deleteStorageImageByUrl(b.imageUrl);
        }
      } catch (err) {
        showToast(`Không xóa được đơn: ${err.message}`);
        return;
      }
    }

    updateLocalState((prev) => {
      const remaining = prev.orders.filter((o) => o.id !== targetId);
      if (selectedId === targetId) {
        setSelectedId(remaining[0]?.id || null);
      }
      return { ...prev, orders: remaining };
    });
    showToast("Đã xóa đơn");
  }, [canEdit, activeOrder, selectedId, updateLocalState, showToast]);

  const handleApplyRateAll = useCallback(
    async (newRate) => {
      if (!canEdit) return;
      const n = parseNumber(newRate);
      if (!n || n <= 0) {
        showToast("Tỉ giá không hợp lệ");
        return;
      }
      if (isCloudEnabled) {
        try {
          await applyRateAllCloud(n);
        } catch (err) {
          showToast(`Lỗi cập nhật tỉ giá: ${err.message}`);
          return;
        }
      }
      updateLocalState((prev) => ({
        ...prev,
        globalRate: n,
        orders: prev.orders.map((o) => ({
          ...o,
          rate: String(n),
          updatedAt: new Date().toISOString(),
        })),
      }));
      showToast(`Đã áp dụng tỉ giá ${formatRate(n)} ₫ cho tất cả đơn`);
    },
    [canEdit, updateLocalState, showToast]
  );

  const handleAddEmptyBill = useCallback(async () => {
    if (!canEdit || !activeOrder || activeOrder._fromSnapshot) return;
    const now = new Date().toISOString();
    const newBill = {
      id: makeId(12),
      imageUrl: "",
      senderName: activeOrder.customerName || "",
      quantity: "",
      note: "",
      verified: false,
      createdAt: now,
    };

    if (isCloudEnabled) {
      try {
        await insertBillCloud(activeOrder.id, newBill);
      } catch (err) {
        showToast(`Không tạo được bill: ${err.message}`);
        return;
      }
    }

    updateLocalState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === activeOrder.id
          ? {
              ...o,
              bills: [newBill, ...(o.bills || [])],
              updatedAt: now,
            }
          : o
      ),
    }));
    showToast("Đã thêm bill — nhập SL và bấm Dán ảnh");
  }, [canEdit, activeOrder, updateLocalState, showToast]);

  const handleAttachBillImage = useCallback(
    async (billId, dataUrl) => {
      if (!canEdit || !activeOrder || activeOrder._fromSnapshot) return;
      const orderId = activeOrder.id;
      const targetBill = (activeOrder.bills || []).find((b) => b.id === billId);
      const previousUrl = targetBill?.imageUrl || "";

      let finalUrl = dataUrl;
      if (isCloudEnabled) {
        showToast("Đang tải ảnh bill lên cloud...");
        try {
          finalUrl = await uploadImageToCloud(dataUrl, `bills/${orderId}`);
          if (previousUrl) deleteStorageImageByUrl(previousUrl);
        } catch (err) {
          showToast(`Lỗi tải ảnh bill: ${err.message}`);
          return;
        }
      }

      if (isCloudEnabled) {
        let entry = billPendingRef.current.get(billId);
        if (!entry) {
          entry = { patch: {}, versions: {}, timer: null };
          billPendingRef.current.set(billId, entry);
        }
        const ver = ++editSeqRef.current;
        entry.patch.imageUrl = finalUrl;
        entry.versions.imageUrl = ver;
      }

      // Optimistic UI update
      setState((prev) => {
        const next = {
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  bills: (o.bills || []).map((b) =>
                    b.id === billId ? { ...b, imageUrl: finalUrl } : b
                  ),
                  updatedAt: new Date().toISOString(),
                }
              : o
          ),
        };
        if (!isCloudEnabled) {
          saveState(next);
          syncRef.current?.notify();
        }
        return next;
      });

      if (isCloudEnabled) {
        const entry = billPendingRef.current.get(billId);
        const ver = entry?.versions?.imageUrl;
        try {
          await updateBillCloud(billId, { imageUrl: finalUrl });
          if (entry && entry.versions.imageUrl === ver) {
            delete entry.patch.imageUrl;
            delete entry.versions.imageUrl;
          }
          if (entry && !Object.keys(entry.patch).length && !entry.timer) {
            billPendingRef.current.delete(billId);
          }
        } catch (err) {
          showToast(`Lưu ảnh bill thất bại: ${err.message}`);
          return;
        }
      }

      showToast("Đã dán ảnh bill");
    },
    [canEdit, activeOrder, showToast]
  );

  const handleAddBillFiles = useCallback(
    async (files) => {
      if (!canEdit || !activeOrder || activeOrder._fromSnapshot || !files.length) return;
      const imageFiles = files.filter((f) => f.type.startsWith("image/"));
      if (!imageFiles.length) {
        showToast("Chỉ hỗ trợ file ảnh (PNG, JPG, WebP...)");
        return;
      }
      showToast(
        imageFiles.length > 1
          ? `Đang tải ${imageFiles.length} ảnh bill...`
          : "Đang dán ảnh bill..."
      );
      try {
        const compressed = await Promise.all(
          imageFiles.map((f) =>
            compressImageToDataUrl(f, { maxSide: 1200, quality: 0.76 })
          )
        );
        const now = new Date().toISOString();
        const uploadedUrls = isCloudEnabled
          ? await Promise.all(
              compressed.map((url) => uploadImageToCloud(url, `bills/${activeOrder.id}`))
            )
          : compressed;

        const newBills = uploadedUrls.map((imageUrl) => ({
          id: makeId(12),
          imageUrl,
          senderName: activeOrder.customerName || "",
          quantity: "",
          note: "",
          verified: false,
          createdAt: now,
        }));

        if (isCloudEnabled) {
          await Promise.all(newBills.map((b) => insertBillCloud(activeOrder.id, b)));
        }

        updateLocalState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === activeOrder.id
              ? {
                  ...o,
                  bills: [...newBills, ...(o.bills || [])],
                  updatedAt: now,
                }
              : o
          ),
        }));
        showToast(
          newBills.length > 1
            ? `Đã đăng ${newBills.length} bill — nhập số lượng từng bill để cộng dồn`
            : "Đã đăng bill — nhập số lượng lần chuyển này để cộng dồn"
        );
      } catch (err) {
        showToast(`Lỗi khi thêm bill: ${err.message}`);
      }
    },
    [canEdit, activeOrder, updateLocalState, showToast]
  );

  const handleUpdateBill = useCallback(
    async (billId, patch) => {
      if (!canEdit || !activeOrder || activeOrder._fromSnapshot) return;
      const orderId = activeOrder.id;

      setState((prev) => {
        const next = {
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  bills: (o.bills || []).map((b) =>
                    b.id === billId ? { ...b, ...patch } : b
                  ),
                  updatedAt: new Date().toISOString(),
                }
              : o
          ),
        };
        if (!isCloudEnabled) {
          saveState(next);
          syncRef.current?.notify();
        }
        return next;
      });

      if (!isCloudEnabled) return;

      let entry = billPendingRef.current.get(billId);
      if (!entry) {
        entry = { patch: {}, versions: {}, timer: null };
        billPendingRef.current.set(billId, entry);
      }
      for (const [field, value] of Object.entries(patch)) {
        const seq = ++editSeqRef.current;
        entry.patch[field] = value;
        entry.versions[field] = seq;
      }

      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }

      const immediate = "verified" in patch;
      const flush = async () => {
        const current = billPendingRef.current.get(billId);
        if (!current) return;
        current.timer = null;
        const toSend = { ...current.patch };
        const sentVersions = { ...current.versions };
        if (!Object.keys(toSend).length) {
          billPendingRef.current.delete(billId);
          return;
        }
        try {
          await updateBillCloud(billId, toSend);
          for (const [field, ver] of Object.entries(sentVersions)) {
            if (current.versions[field] === ver) {
              delete current.patch[field];
              delete current.versions[field];
            }
          }
          if (!Object.keys(current.patch).length && !current.timer) {
            billPendingRef.current.delete(billId);
          }
        } catch (err) {
          showToast(`Lưu bill thất bại: ${err.message}`);
        }
      };

      if (immediate) await flush();
      else entry.timer = setTimeout(flush, 450);
    },
    [canEdit, activeOrder, showToast]
  );

  const handleDeleteBill = useCallback(
    async (billId) => {
      if (!canEdit || !activeOrder || activeOrder._fromSnapshot) return;
      const targetBill = (activeOrder.bills || []).find((b) => b.id === billId);

      const pendingBill = billPendingRef.current.get(billId);
      if (pendingBill?.timer) clearTimeout(pendingBill.timer);
      billPendingRef.current.delete(billId);

      if (isCloudEnabled) {
        try {
          await deleteBillCloud(billId);
          if (targetBill?.imageUrl) deleteStorageImageByUrl(targetBill.imageUrl);
        } catch (err) {
          showToast(`Không xóa được bill: ${err.message}`);
          return;
        }
      }

      updateLocalState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === activeOrder.id
            ? {
                ...o,
                bills: (o.bills || []).filter((b) => b.id !== billId),
                updatedAt: new Date().toISOString(),
              }
            : o
        ),
      }));
      showToast("Đã xóa ảnh bill");
    },
    [canEdit, activeOrder, updateLocalState, showToast]
  );

  const handleAddGuest = useCallback(
    async (name, nextRole) => {
      if (!canEdit) return;
      const guest = {
        id: makeId(10),
        name,
        role: isCloudEnabled ? "viewer" : nextRole === "editor" ? "editor" : "viewer",
        token: makeId(20),
        createdAt: new Date().toISOString(),
      };
      if (isCloudEnabled) {
        try {
          await insertGuestCloud(guest);
        } catch (err) {
          showToast(`Không thêm được khách: ${err.message}`);
          return;
        }
      }
      updateLocalState((prev) => ({
        ...prev,
        guests: [guest, ...(prev.guests || [])],
      }));
      showToast(`Đã thêm khách "${name}" (Chỉ xem)`);
    },
    [canEdit, updateLocalState, showToast]
  );

  const handleUpdateGuestRole = useCallback(
    (guestId, nextRole) => {
      if (!canEdit || isCloudEnabled) return;
      updateLocalState((prev) => ({
        ...prev,
        guests: prev.guests.map((g) =>
          g.id === guestId
            ? { ...g, role: nextRole === "editor" ? "editor" : "viewer" }
            : g
        ),
      }));
      showToast("Đã cập nhật quyền truy cập");
    },
    [canEdit, updateLocalState, showToast]
  );

  const handleDeleteGuest = useCallback(
    async (guestId) => {
      if (!canEdit) return;
      if (isCloudEnabled) {
        try {
          await deleteGuestCloud(guestId);
        } catch (err) {
          showToast(`Không xóa được khách: ${err.message}`);
          return;
        }
      }
      updateLocalState((prev) => ({
        ...prev,
        guests: prev.guests.filter((g) => g.id !== guestId),
      }));
      showToast("Đã xóa khách khỏi danh sách");
    },
    [canEdit, updateLocalState, showToast]
  );

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setAuthSession(null);
    showToast("Đã đăng xuất");
  };

  const handleCopyCustomerLink = async () => {
    const url = buildAllOrdersShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      showToast("Đã copy link trang khách xem");
    } catch {
      showToast("Không copy tự động được — hãy copy địa chỉ trên thanh trình duyệt");
    }
  };

  // Global Ctrl+V paste (DISABLED in viewer mode & on overview page!)
  useEffect(() => {
    if (!canEdit || isAllOrdersPage) return undefined;
    const onPaste = (e) => {
      if (!activeOrder || shareModalTab || showOrders || lightbox) return;
      const target = e.target;
      if (target && target.closest && (target.closest(".box-qr") || target.closest(".tx-card"))) return;
      const files = extractImageFiles(e.clipboardData);
      if (files.length) {
        e.preventDefault();
        handleAddBillFiles(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [
    canEdit,
    isAllOrdersPage,
    activeOrder,
    shareModalTab,
    showOrders,
    lightbox,
    handleAddBillFiles,
  ]);

  // Global drag & drop (DISABLED in viewer mode!)
  const onDragEnter = (e) => {
    if (!canEdit || isAllOrdersPage) return;
    if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };
  const onDragOver = (e) => {
    if (!canEdit || isAllOrdersPage) return;
    if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
    e.preventDefault();
  };
  const onDragLeave = (e) => {
    if (!canEdit || isAllOrdersPage) return;
    if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragging(false);
  };
  const onDrop = (e) => {
    if (!canEdit || isAllOrdersPage) return;
    dragDepthRef.current = 0;
    setIsDragging(false);
    const files = extractImageFiles(e.dataTransfer);
    if (files.length) {
      e.preventDefault();
      handleAddBillFiles(files);
    }
  };

  const toggleTheme = () => {
    updateLocalState(
      (prev) => ({
        ...prev,
        theme: prev.theme === "dark" ? "light" : "dark",
      }),
      { allowViewer: true }
    );
  };

  // === Auth gate for Owner route when Supabase cloud is enabled ===
  if (isCloudEnabled && isOwnerRoute && !authReady) {
    return (
      <div className="loading-screen">
        <BrandLogo />
        <span>Đang kiểm tra bảo mật...</span>
      </div>
    );
  }

  if (isCloudEnabled && isOwnerRoute && !authSession) {
    return <OwnerLogin onSignedIn={(s) => setAuthSession(s)} />;
  }

  const renderSidebarOrderItem = (o, { isMine = false } = {}) => {
    const s = getOrderStats(o, state.globalRate);
    const isSelected = !isAllOrdersPage && activeOrder?.id === o.id;
    return (
      <li key={o.id}>
        <button
          type="button"
          className={`page-item${isSelected ? " active" : ""}${
            s.status === "paid" ? " is-paid" : ""
          }`}
          onClick={() => {
            setSelectedId(o.id);
            if (route.mode === "all" || route.mode === "overview") {
              setViewingOrderInAll(true);
            }
            setSidebarOpen(false);
          }}
        >
          <div className="page-item-row">
            <span className={`dot ${s.status}`} />
            <span className="page-name">{o.name || "Đơn chưa đặt tên"}</span>
            {isMine && <span className="mine-tag">Của tôi</span>}
            {s.targetVnd > 0 && (
              <span className="page-item-hint">{formatVnd(s.targetVnd)}</span>
            )}
          </div>
          <div className="page-meta">
            {s.targetQty > 0
              ? `${formatQty(s.paidQty)} / ${formatQty(s.targetQty)} × ${formatRate(s.rate)}`
              : o.customerName || "Chưa nhập SL"}
          </div>
          <div className="row-bar">
            <span
              className={
                s.status === "paid" ? "paid" : s.status === "full" ? "full" : ""
              }
              style={{ width: `${s.progress}%` }}
            />
          </div>
        </button>
      </li>
    );
  };

  return (
    <div
      className="app"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Mobile Sidebar Scrim */}
      <div
        className={`scrim${sidebarOpen ? " open" : ""}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      {/* ===== Sidebar ===== */}
      <aside
        className={`sidebar${sidebarOpen ? " open" : ""}`}
        aria-label="Danh sách đơn hàng"
      >
        <div className="sb-head">
          <div className="brand">
            <BrandLogo />
            <div className="brand-text">
              <div className="brand-name">
                I.N.T Đơn <span className="brand-dot" />
              </div>
              <div className="brand-caption">
                {isIsolatedCustomer
                  ? "Tra cứu đơn · Chỉ xem"
                  : "Quản trị · QR & Bill"}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn nav-toggle"
            onClick={() => setSidebarOpen(false)}
            aria-label="Đóng menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sb-summary">
          <div className="sb-summary-top">
            <span>Tổng hợp đơn</span>
            <span className="tabular">{summary.overallProgress}%</span>
          </div>
          <div>
            <div className="sb-summary-main">{formatVnd(summary.totalPaidVnd)}</div>
            <div className="sb-summary-sub">
              / {formatVnd(summary.totalTargetVnd)} ({summary.totalOrders} đơn)
            </div>
          </div>
          <div className="bar">
            <div
              className={`bar-fill${
                summary.overallProgress >= 100 && summary.totalTargetVnd > 0
                  ? " paid"
                  : ""
              }`}
              style={{ width: `${summary.overallProgress}%` }}
            />
          </div>
          <div className="sb-summary-legend">
            <span className="legend-item">
              <span className="dot collecting" /> {summary.collecting} chưa đủ
            </span>
            <span className="legend-item">
              <span className="dot paid" /> {summary.paid} hoàn thành
            </span>
          </div>
          <button
            type="button"
            className="sb-orders-link"
            onClick={() => {
              setViewingOrderInAll(false);
              window.location.hash = isOwner ? "#/overview" : "#/all";
              setSidebarOpen(false);
            }}
          >
            <ListChecks size={13} /> Xem tổng hợp tất cả đơn →
          </button>
        </div>

        {isOwner && (
          <div className="sb-actions">
            <button
              type="button"
              className="sb-guest-btn"
              onClick={() => {
                setShareModalTab("guests");
                setSidebarOpen(false);
              }}
            >
              <Users size={14} />
              <span>Khách &amp; Quyền xem</span>
              <span className="count-badge">{state.guests.length}</span>
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={handleCreateOrder}
              title="Tạo đơn mới"
              aria-label="Tạo đơn mới"
              style={{ padding: "8px 10px" }}
            >
              <Plus size={16} />
            </button>
          </div>
        )}

        <div className="sb-list-wrap">
          <div className="sb-search">
            <Search size={14} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên đơn, tên khách..."
            />
          </div>

          {activeGuestName && (
            <>
              <div className="sb-group-head">
                <span>Đơn của tôi ({activeGuestName})</span>
                <span className="tabular">{myOrders.length}</span>
              </div>
              {myOrders.length === 0 ? (
                <div
                  className="small muted"
                  style={{ padding: "6px 8px 10px", fontSize: 12 }}
                >
                  Chưa có đơn trùng tên này.
                </div>
              ) : (
                <ul className="page-list" style={{ marginBottom: 10 }}>
                  {myOrders.map((o) => renderSidebarOrderItem(o, { isMine: true }))}
                </ul>
              )}
            </>
          )}

          <div className="sb-group-head">
            <span>{activeGuestName ? "Tất cả các đơn khác" : "Danh sách đơn"}</span>
            <span className="tabular">{otherOrders.length}</span>
          </div>

          <ul className="page-list">
            {otherOrders.map((o) => renderSidebarOrderItem(o))}
            {filteredOrders.length === 0 && (
              <li
                className="small muted"
                style={{ padding: "14px 10px", textAlign: "center" }}
              >
                {cloudLoading
                  ? "Đang tải đơn..."
                  : state.orders.length === 0
                    ? "Chưa có đơn nào"
                    : "Không tìm thấy đơn phù hợp"}
              </li>
            )}
          </ul>
        </div>

        <div className="sb-foot">
          {isOwner && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className={`sync-pill ${isCloudEnabled ? "live" : "local"}`}>
                <Cloud size={11} />
                {isCloudEnabled ? "Cloud trực tuyến" : "Lưu trên máy này"}
              </span>
              {isCloudEnabled && authSession && (
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={handleSignOut}
                  style={{ padding: "3px 6px", fontSize: 11 }}
                  title="Đăng xuất chủ đơn"
                >
                  <LogOut size={12} /> Thoát
                </button>
              )}
            </div>
          )}

          {isOwner ? (
            <label className="rate-chip" title="Tỉ giá mặc định cho đơn mới">
              <span className="rate-chip-label">Tỉ giá mặc định</span>
              <input
                type="text"
                inputMode="decimal"
                value={state.globalRate}
                onChange={(e) => {
                  const n = parseNumber(e.target.value);
                  if (n !== null && n > 0) {
                    updateLocalState((prev) => ({ ...prev, globalRate: n }));
                    if (isCloudEnabled) {
                      const seq = ++editSeqRef.current;
                      const ref = globalRatePendingRef.current;
                      ref.value = n;
                      ref.version = seq;
                      if (ref.timer) clearTimeout(ref.timer);
                      ref.timer = setTimeout(async () => {
                        ref.timer = null;
                        const sentVal = ref.value;
                        const sentVer = ref.version;
                        try {
                          await updateGlobalRateCloud(sentVal);
                          if (ref.version === sentVer) ref.value = null;
                        } catch {
                          // ignore
                        }
                      }, 450);
                    }
                  }
                }}
              />
            </label>
          ) : (
            <div className="rate-chip">
              <span className="rate-chip-label">Tỉ giá chung</span>
              <strong className="tabular" style={{ fontFamily: "var(--font-ui)" }}>
                {formatRate(state.globalRate)} ₫
              </strong>
            </div>
          )}

          <div className="sb-foot-row">
            <button
              type="button"
              className="btn ghost small"
              onClick={toggleTheme}
              aria-label="Đổi giao diện sáng tối"
            >
              {state.theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
              {state.theme === "dark" ? "Sáng" : "Tối"}
            </button>

            {/* STRICT ISOLATION: Customer page (#/all & #/join/...) NEVER shows any link back to Owner home page! */}
            {isOwner ? (
              <a
                className="btn ghost small"
                href="#/all"
                target="_blank"
                rel="noopener noreferrer"
                title="Mở trang khách xem ở tab mới"
              >
                <Eye size={14} /> Xem trang khách
              </a>
            ) : (
              <button
                type="button"
                className="btn ghost small"
                onClick={handleCopyCustomerLink}
              >
                <Copy size={13} /> Copy link
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* ===== Main Content ===== */}
      <main className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn nav-toggle outlined"
            onClick={() => setSidebarOpen(true)}
            aria-label="Mở danh sách đơn"
          >
            <Menu size={18} />
          </button>

          <div className="doc-title-wrap">
            {(route.mode === "all" || route.mode === "overview") && viewingOrderInAll && (
              <button
                type="button"
                className="btn small"
                onClick={() => setViewingOrderInAll(false)}
                title="Quay lại trang tổng hợp đơn"
              >
                <ArrowLeft size={14} />{" "}
                <span className="hide-narrow">Tổng hợp đơn</span>
              </button>
            )}

            {isAllOrdersPage ? (
              <span className="doc-title-text">Tổng hợp tất cả đơn</span>
            ) : activeOrder && canEdit && !activeOrder._fromSnapshot ? (
              <input
                type="text"
                className="doc-title-input"
                value={activeOrder.name || ""}
                placeholder="Nhập tên đơn..."
                onChange={(e) => handleUpdateOrder({ name: e.target.value })}
                aria-label="Tên đơn"
              />
            ) : (
              <span className="doc-title-text">
                {activeOrder
                  ? activeOrder.name || "Đơn chưa đặt tên"
                  : isViewer
                    ? "Trang xem đơn (Chỉ xem)"
                    : "Quản lý đơn QR & Bill"}
              </span>
            )}

            {!isAllOrdersPage && activeStats && (
              <span className={`status-pill ${activeStats.status}`}>
                <span className={`dot ${activeStats.status}`} />
                <span className="hide-narrow">
                  {STATUS_META[activeStats.status].label}
                </span>
                {activeStats.targetVnd > 0 && (
                  <span className="tabular">· {formatVnd(activeStats.targetVnd)}</span>
                )}
              </span>
            )}
          </div>

          <div className="topbar-right">
            <span className={`role-chip ${role}`}>
              {isViewer ? (
                <>
                  <Lock size={11} /> Chỉ xem
                </>
              ) : role === "editor" ? (
                "Có thể sửa"
              ) : (
                "Chủ đơn"
              )}
            </span>

            {isIsolatedCustomer && !isAllOrdersPage && (
              <button
                type="button"
                className="btn small"
                onClick={handleCopyCustomerLink}
              >
                <Copy size={13} /> Copy link
              </button>
            )}

            {isOwner && (
              <>
                <button
                  type="button"
                  className="btn small hide-narrow"
                  onClick={() => {
                    setViewingOrderInAll(false);
                    window.location.hash = isAllOrdersPage ? "" : "#/overview";
                  }}
                >
                  <ListChecks size={14} />{" "}
                  {isAllOrdersPage ? "Về chi tiết đơn" : "Tổng hợp đơn"}
                </button>
                <button
                  type="button"
                  className="btn small hide-narrow"
                  onClick={handleCopyCustomerLink}
                  title="Copy link chỉ xem cho khách"
                >
                  <Copy size={13} /> Copy link khách
                </button>
                <button
                  type="button"
                  className="btn primary small"
                  onClick={() =>
                    setShareModalTab(activeOrder && !isAllOrdersPage ? "order" : "guests")
                  }
                >
                  <Share2 size={14} /> Chia sẻ
                </button>
                {!isAllOrdersPage && activeOrder && !activeOrder._fromSnapshot && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ color: "var(--bad)" }}
                    onClick={handleDeleteOrder}
                    title="Xóa đơn này"
                    aria-label="Xóa đơn"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        <div className="page-scroll">
          {cloudError && (
            <div className="login-error" style={{ marginBottom: 14 }}>
              Lỗi kết nối Supabase: {cloudError}
            </div>
          )}

          {isAllOrdersPage ? (
            <AllOrdersPage
              orders={state.orders}
              globalRate={state.globalRate}
              isOwner={isOwner}
              isViewer={isViewer}
              currentGuestName={activeGuestName}
              onSelectOrder={(id) => {
                setSelectedId(id);
                setViewingOrderInAll(true);
              }}
              onCreateOrder={handleCreateOrder}
              onToast={showToast}
            />
          ) : (
            <>
              {isViewer && (
                <div className="viewer-banner">
                  <div className="viewer-banner-left">
                    <Lock size={15} />
                    <div>
                      <strong>Chế độ Chỉ xem</strong>
                      {session.guest ? ` (${session.guest.name})` : ""} — Bạn xem được{" "}
                      <strong>đơn của mình</strong> và <strong>tất cả đơn khác</strong>, không thể
                      chỉnh sửa.
                    </div>
                  </div>
                  <div className="viewer-banner-right">
                    {!session.guest && allCustomerNames.length > 0 && (
                      <select
                        className="filter-select"
                        value={selectedGuestFilter}
                        onChange={(e) => setSelectedGuestFilter(e.target.value)}
                        aria-label="Chọn tên của bạn để lọc đơn"
                      >
                        <option value="">Chọn tên của bạn...</option>
                        {allCustomerNames.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      className="btn small"
                      onClick={handleCopyCustomerLink}
                    >
                      <Copy size={13} /> Copy link
                    </button>
                  </div>
                </div>
              )}

              {activeOrder && activeStats ? (
                <div className={`box-area${canEdit && isDragging ? " dragging" : ""}`}>
                  <OrderBox
                    order={activeOrder}
                    stats={activeStats}
                    globalRate={state.globalRate}
                    canEdit={canEdit && !activeOrder._fromSnapshot}
                    onUpdate={handleUpdateOrder}
                    onApplyRateAll={handleApplyRateAll}
                    onZoom={setLightbox}
                    onToast={showToast}
                  />

                  <BillsSection
                    bills={activeOrder.bills || []}
                    rate={activeStats.rate}
                    canEdit={canEdit && !activeOrder._fromSnapshot}
                    onAddEmptyBill={handleAddEmptyBill}
                    onAttachBillImage={handleAttachBillImage}
                    onUpdateBill={handleUpdateBill}
                    onDeleteBill={handleDeleteBill}
                    onZoom={setLightbox}
                    onToast={showToast}
                  />
                </div>
              ) : (
                <div className="empty-state">
                  <BrandLogo />
                  <h2 style={{ margin: 0, fontFamily: "var(--font-ui)" }}>
                    {cloudLoading
                      ? "Đang tải dữ liệu..."
                      : isViewer
                        ? "Chưa có đơn hàng nào"
                        : "Bắt đầu tạo đơn đầu tiên"}
                  </h2>
                  <p className="small muted" style={{ margin: 0, maxWidth: 440 }}>
                    {isViewer
                      ? "Hiện chưa có đơn nào được đăng. Khi có đơn mới, bạn sẽ xem được đơn của mình và tất cả đơn khác tại đây."
                      : "Bấm nút bên dưới để tạo đơn mới, dán mã QR, nhập tên + số lượng (tự nhân tỉ giá 3.950 ra tiền ở góc) và dán bill."}
                  </p>
                  {isOwner && !cloudLoading && (
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        flexWrap: "wrap",
                        justifyContent: "center",
                      }}
                    >
                      <button
                        type="button"
                        className="btn primary"
                        onClick={handleCreateOrder}
                      >
                        <Plus size={15} /> Tạo đơn mới
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setShareModalTab("guests")}
                      >
                        <Users size={15} /> Thêm khách chỉ xem
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Modals */}
      {showOrders && (
        <OrdersModal
          orders={state.orders}
          globalRate={state.globalRate}
          currentGuestName={activeGuestName}
          onSelect={(id) => {
            setSelectedId(id);
          }}
          onClose={() => setShowOrders(false)}
        />
      )}

      {shareModalTab && isOwner && (
        <ShareModal
          initialTab={shareModalTab}
          orders={state.orders}
          guests={state.guests}
          activeOrder={activeOrder}
          activeStats={activeStats}
          globalRate={state.globalRate}
          onAddGuest={handleAddGuest}
          onUpdateGuestRole={handleUpdateGuestRole}
          onDeleteGuest={handleDeleteGuest}
          onOpenRoute={(hash) => {
            window.open(hash, "_blank", "noopener,noreferrer");
          }}
          onClose={() => setShareModalTab(null)}
          onToast={showToast}
        />
      )}

      {lightbox && <Lightbox item={lightbox} onClose={() => setLightbox(null)} />}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
