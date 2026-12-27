// Instant anti-flicker session guard saat pindah antar halaman menu
(function initInstantSessionGuard() {
    try {
        if (localStorage.getItem("MDS_312_SESSION_V2")) {
            document.documentElement.classList.add("has-session");
            if (!document.getElementById("mds-session-guard-style")) {
                const st = document.createElement("style");
                st.id = "mds-session-guard-style";
                st.textContent = "html.has-session #login-view { display: none !important; } html.has-session #app-view { display: block !important; }";
                (document.head || document.documentElement).appendChild(st);
            }
        }
    } catch (_) {}
})();

// Konfigurasi ID Admin Penuh (default: 64593) & 1 ID Admin Khusus Lihat Semua Aktivitas (Read-Only)
const FULL_ADMIN_IDS = ["64593"];
const READONLY_ADMIN_IDS = ["312"];

function isReadOnlyAdminUser(user = currentUser) {
    if (!user) return false;
    const uid = normalizeIdToken(user.User_ID).toLowerCase();
    if (!uid) return false;
    const roList = READONLY_ADMIN_IDS
        .map(id => normalizeIdToken(id).toLowerCase())
        .filter(id => id && id !== "312");
    return roList.includes(uid);
}

function isFullAdminUser(user = currentUser) {
    if (!user) return false;
    if (isReadOnlyAdminUser(user)) return false;
    const uid = normalizeIdToken(user.User_ID).toLowerCase();
    const role = normalizeRoleName(user.Role);
    const fullList = FULL_ADMIN_IDS.map(id => normalizeIdToken(id).toLowerCase());
    return fullList.includes(uid) || isAdminRole(role);
}

function isAnyAdminViewUser(user = currentUser) {
    return isFullAdminUser(user) || isReadOnlyAdminUser(user);
}
function getGroupAuthId(grp) {
    if (!grp) return "";
    const direct = normalizeIdToken(grp.AuthID);
    if (direct) return direct;
    if (Array.isArray(grp.items)) {
        for (const it of grp.items) {
            const aid = normalizeIdToken(it && it.AuthID);
            if (aid) return aid;
        }
    }
    return "";
}

function isDiscManualSelfAuthorized(rowOrGrp, sheetName = activeTab) {
    if (normalizeRoleName(sheetName) !== "DISC MANUAL") return false;
    if (!rowOrGrp) return false;

    const extractCoreId = (val) => {
        const s = normalizeIdToken(val).toUpperCase();
        if (!s || s === "-") return "";
        return s;
    };
    const stripPosSuffix = (s) => s.replace(/^0+/, "").replace(/[A-Z]+$/i, "");

    const checkPair = (cRaw, aRaw) => {
        const c = extractCoreId(cRaw);
        const a = extractCoreId(aRaw);
        if (!c || !a) return false;
        if (c === a) return true;
        const cs = stripPosSuffix(c);
        const as = stripPosSuffix(a);
        return Boolean(cs && as && cs === as);
    };

    if (checkPair(rowOrGrp.CashNum, rowOrGrp.AuthID)) return true;
    if (Array.isArray(rowOrGrp.items) && rowOrGrp.items.length > 0) {
        return rowOrGrp.items.every(it => it && checkPair(it.CashNum, it.AuthID));
    }
    return false;
}

function canUserVerifyGroup(grp) {
    if (!currentUser || !grp) return false;
    if (isReadOnlyAdminUser(currentUser)) return false;
    if (isDiscManualSelfAuthorized(grp, activeTab)) return false;
    const isFullAdmin = isFullAdminUser(currentUser);
    const role = normalizeRoleName(currentUser.Role);
    const isSpv = !isFullAdmin && isSpvVerifierRole(role);
    if (!isFullAdmin && !isSpv) return false;

    const authId = getGroupAuthId(grp);
    if (!authId) return false;

    if (isSpv) {
        const myId = normalizeIdToken(currentUser.User_ID).toLowerCase();
        return authId.toLowerCase() === myId;
    }

    return true;
}
const STORE_ROLES = [
    "ADMIN",
    "STORE - ADMIN STAFF HR",
    "STORE - ASSISTANT STORE MANAGER",
    "STORE - ASSISTANT SUPERVISOR CASHIER",
    "STORE - CASHIER",
    "STORE - EDP",
    "STORE - EXPEDITION",
    "STORE - MONITOR & MCC",
    "STORE - SALES ASSOCIATE",
    "STORE - STORE MANAGER",
    "STORE - SUPERVISOR AREA",
    "STORE - SUPERVISOR CASHIER",
    "STORE - SUPERVISOR EXPEDITION",
    "STORE - SUPERVISOR HR & GA",
    "STORE - SUPERVISOR VM",
    "STORE - VM ARTIST"
];

const SPV_VERIFIER_ROLES = [
    "STORE - ASSISTANT STORE MANAGER",
    "STORE - ASSISTANT SUPERVISOR CASHIER",
    "STORE - STORE MANAGER",
    "STORE - SUPERVISOR AREA",
    "STORE - SUPERVISOR CASHIER",
    "STORE - SUPERVISOR EXPEDITION",
    "STORE - SUPERVISOR HR & GA",
    "STORE - SUPERVISOR VM"
];

const SELF_SCOPED_ROLES = [
    "STORE - CASHIER",
    "STORE - SALES ASSOCIATE"
];

function normalizeRoleName(role) {
    return String(role || "").trim().toUpperCase().replace(/\s+/g, " ");
}

function isAdminRole(role) {
    return normalizeRoleName(role) === "ADMIN";
}

function isSpvVerifierRole(role) {
    const r = normalizeRoleName(role);
    return SPV_VERIFIER_ROLES.includes(r) || r.includes("SUPERVISOR") || r.includes("MANAGER");
}

function isSelfScopedRole(role) {
    const r = normalizeRoleName(role);
    return SELF_SCOPED_ROLES.includes(r) || r.includes("CASHIER") || r.includes("SALES ASSOCIATE");
}

function populateRoleSelect(defaultRole = "STORE - CASHIER") {
    const sel = document.getElementById("mu-role");
    if (!sel) return;
    const normDefault = normalizeRoleName(defaultRole);
    const list = STORE_ROLES.includes(normDefault) || !normDefault
        ? STORE_ROLES
        : [normDefault, ...STORE_ROLES];
    sel.innerHTML = list.map(r => `<option value="${r}">${r}</option>`).join("");
    sel.value = normDefault || "STORE - CASHIER";
}

const GROUP_BY_TRXNUM_SHEETS = [
    "Item Correct",
    "Return",
    "Print Duplicate",
    "Disc Manual"
];
const GROUP_BY_TRXTIME_SHEETS = [
    "Void-Bill Cancelation"
];

function isValidTrxNum(val) {
    const s = normalizeIdToken(val);
    return Boolean(s && s !== "-" && s !== "0");
}

function formatGroupTrxHeader(trxNum, trxTime) {
    const cleanTrx = isValidTrxNum(trxNum) ? normalizeIdToken(trxNum) : "Tanpa No Trx";
    const cleanTime = String(trxTime || "").trim() || "-";
    return `${cleanTrx} • ${cleanTime}`;
}

function groupRowsForDisplay(sheetName, rows) {
    const byTrxNum = GROUP_BY_TRXNUM_SHEETS.includes(sheetName);
    const byTrxTime = GROUP_BY_TRXTIME_SHEETS.includes(sheetName);

    if (!byTrxNum && !byTrxTime) {
        return rows.map(r => {
            const price = toNum(r.Price);
            const amount = toNum(r.Amount) || price;
            const disc = getRowDiscValue(r);
            const net = toNum(r.NetAmount !== undefined ? r.NetAmount : Math.max(0, amount - disc));
            const cleanTrx = isValidTrxNum(r.TRXNUM) ? normalizeIdToken(r.TRXNUM) : "-";
            return {
                groupKey: String(r._rowIndex || Math.random()),
                groupLabel: cleanTrx,
                primaryRow: r,
                items: [r],
                rowIndexes: [Number(r._rowIndex || 0)],
                TrxDate: r.TrxDate || "",
                TrxTime: r.TrxTime || "",
                RegNum: r.RegNum || "",
                TRXNUM: cleanTrx,
                rawTrxNum: isValidTrxNum(r.TRXNUM) ? normalizeIdToken(r.TRXNUM) : "",
                CashNum: r.CashNum || "",
                CashName: r.CashName || "",
                AuthID: r.AuthID || "",
                AuthName: r.AuthName || "",
                totalPrice: price,
                totalAmount: amount,
                totalDisc: disc,
                totalNet: net,
                DiscPrc: r.DiscPrc || "",
                Remarks_Kasir: r.Remarks_Kasir || "",
                Waktu_Remarks_Kasir: r.Waktu_Remarks_Kasir || "",
                Status_Verifikasi_SPV: r.Status_Verifikasi_SPV || "PENDING",
                Catatan_SPV: r.Catatan_SPV || "",
                SPV_Verifikator_Nama: r.SPV_Verifikator_Nama || "",
                Paraf_TTD_Digital_SPV: r.Paraf_TTD_Digital_SPV || ""
            };
        });
    }

    const map = new Map();
    rows.forEach((r, idx) => {
        let key = "";
        let label = "";
        const validTrx = isValidTrxNum(r.TRXNUM) ? normalizeIdToken(r.TRXNUM) : "";
        if (byTrxNum) {
            const dt = String(r.TrxDate || "").trim();
            key = validTrx ? `TRX|${dt}|${validTrx}` : `ROW|${r._rowIndex || idx}`;
            label = validTrx || "-";
        } else if (byTrxTime) {
            const tm = String(r.TrxTime || "").trim();
            const dt = String(r.TrxDate || "").trim();
            const reg = normalizeIdToken(r.RegNum);
            const cash = normalizeIdToken(r.CashNum);
            key = tm ? `TIME|${dt}|${tm}|${reg}|${cash}` : `ROW|${r._rowIndex || idx}`;
            label = formatGroupTrxHeader(validTrx, tm);
        }

        const price = toNum(r.Price);
        const amount = toNum(r.Amount) || price;
        const disc = getRowDiscValue(r);
        const net = toNum(r.NetAmount !== undefined ? r.NetAmount : Math.max(0, amount - disc));

        if (!map.has(key)) {
            map.set(key, {
                groupKey: key,
                groupLabel: label,
                primaryRow: r,
                items: [r],
                rowIndexes: [Number(r._rowIndex || 0)],
                TrxDate: r.TrxDate || "",
                TrxTime: r.TrxTime || "",
                RegNum: r.RegNum || "",
                TRXNUM: label,
                rawTrxNum: validTrx,
                CashNum: r.CashNum || "",
                CashName: r.CashName || "",
                AuthID: r.AuthID || "",
                AuthName: r.AuthName || "",
                totalPrice: price,
                totalAmount: amount,
                totalDisc: disc,
                totalNet: net,
                DiscPrc: r.DiscPrc || "",
                Remarks_Kasir: r.Remarks_Kasir || "",
                Waktu_Remarks_Kasir: r.Waktu_Remarks_Kasir || "",
                Status_Verifikasi_SPV: r.Status_Verifikasi_SPV || "PENDING",
                Catatan_SPV: r.Catatan_SPV || "",
                SPV_Verifikator_Nama: r.SPV_Verifikator_Nama || "",
                Paraf_TTD_Digital_SPV: r.Paraf_TTD_Digital_SPV || ""
            });
        } else {
            const grp = map.get(key);
            grp.items.push(r);
            grp.rowIndexes.push(Number(r._rowIndex || 0));
            grp.totalPrice += price;
            grp.totalAmount += amount;
            grp.totalDisc += disc;
            grp.totalNet += net;
            if (!grp.rawTrxNum && validTrx) {
                grp.rawTrxNum = validTrx;
                if (byTrxTime) {
                    grp.TRXNUM = formatGroupTrxHeader(validTrx, grp.TrxTime || r.TrxTime);
                    grp.groupLabel = grp.TRXNUM;
                }
            }
            if (!grp.CashNum && r.CashNum) grp.CashNum = r.CashNum;
            if (!grp.CashName && r.CashName) grp.CashName = r.CashName;
            if (!grp.AuthID && r.AuthID) grp.AuthID = r.AuthID;
            if (!grp.AuthName && r.AuthName) grp.AuthName = r.AuthName;
            if (!grp.Remarks_Kasir && r.Remarks_Kasir) {
                grp.Remarks_Kasir = r.Remarks_Kasir;
                grp.Waktu_Remarks_Kasir = r.Waktu_Remarks_Kasir || "";
            }
            if (grp.Status_Verifikasi_SPV === "PENDING" && r.Status_Verifikasi_SPV && r.Status_Verifikasi_SPV !== "PENDING") {
                grp.Status_Verifikasi_SPV = r.Status_Verifikasi_SPV;
                grp.Catatan_SPV = r.Catatan_SPV || "";
                grp.SPV_Verifikator_Nama = r.SPV_Verifikator_Nama || "";
                grp.Paraf_TTD_Digital_SPV = r.Paraf_TTD_Digital_SPV || "";
            }
        }
    });

    return Array.from(map.values()).sort((a, b) => {
        const da = `${a.TrxDate || ""} ${a.TrxTime || ""}`;
        const db = `${b.TrxDate || ""} ${b.TrxTime || ""}`;
        return da.localeCompare(db);
    });
}
const REMARKS_TEMPLATES = {
    "Unmatch Transaksi": [
        "Selisih sistem POS dengan fisik struk / EDC",
        "Double input transaksi pada mesin EDC / POS",
        "Transaksi gagal cetak struk namun tercatat di sistem",
        "Koreksi metode pembayaran (Tunai / Debit / QRIS / Kredit)"
    ],
    "Parked Invoice": [
        "Customer mengambil barang tambahan / ketinggalan barang",
        "Customer menunggu konfirmasi pembayaran / transfer / limit kartu",
        "Antrean kasir dialihkan sementara ke POS lain",
        "Transaksi batal setelah di-park (sudah konfirmasi SPV)"
    ],
    "Item Correct": [
        "Salah scan barcode / double scan item oleh kasir",
        "Customer batal membeli sebagian item sebelum pembayaran",
        "Penyesuaian kuantitas (QTY) pembelian customer",
        "Salah input kode SKU / ukuran / warna barang"
    ],
    "Void-Bill Cancelation": [
        "Customer membatalkan seluruh pembelian sebelum pembayaran",
        "Salah metode pembayaran / salah input promo sehingga bill di-void dan input ulang",
        "Kendala jaringan EDC / QRIS saat proses pembayaran",
        "Double transaksi pada nomor struk yang sama"
    ],
    "Return": [
        "Penukaran ukuran / warna barang (sesuai syarat & ketentuan)",
        "Barang cacat / rusak saat diterima customer",
        "Salah beli item oleh customer (dengan struk asli & otorisasi SPV)",
        "Selisih harga / promo tidak terbaca saat transaksi awal"
    ],
    "Price Overide": [
        "Penyesuaian harga sesuai label rak / POP promo berjalan",
        "Barang display / minor defect dengan persetujuan SPV / Store Manager",
        "Koreksi harga sistem yang belum ter-update",
        "Harga khusus member / event store resmi"
    ],
    "Print Duplicate": [
        "Kertas struk habis / macet / terpotong saat pencetakan pertama",
        "Permintaan copy struk oleh customer untuk klaim / garansi",
        "Copy struk untuk arsip administrasi / finance store",
        "Hasil cetak struk pertama buram / tidak terbaca"
    ],
    "Disc Manual": [
        "Diskon promo store / event berjalan yang belum otomatis di POS",
        "Diskon voucher / kupon fisik / member khusus",
        "Diskon persetujuan SPV / Store Manager (barang last piece / minor defect)",
        "Koreksi diskon bundel / beli 2 gratis 1 yang tidak terbaca sistem"
    ]
};

const DEFAULT_GAS_URL = "https://script.google.com/macros/s/AKfycbwEOxipUNxnKSwMYImTzUxa6-9uiCr4Th__eiCcWu8J0AsmjBa-2gYlQn2rr07tcks/exec";
const STORAGE_KEY = "MDS_312_AUDIT_DB_V2";
const GAS_URL_KEY = "MDS_312_GAS_URL_V2";
const SIM_MODE_KEY = "MDS_312_SIM_MODE_V2";
const SESSION_KEY = "MDS_312_SESSION_V2";

const TRANSACTION_SHEETS = [
    "Unmatch Transaksi",
    "Parked Invoice",
    "Item Correct",
    "Void-Bill Cancelation",
    "Return",
    "Price Overide",
    "Print Duplicate",
    "Disc Manual"
];

const SHEET_PAGE_MAP = {
    "Unmatch Transaksi": "index.html",
    "Parked Invoice": "parked-invoice.html",
    "Item Correct": "item-correct.html",
    "Void-Bill Cancelation": "void-bill.html",
    "Return": "return.html",
    "Price Overide": "price-override.html",
    "Print Duplicate": "print-duplicate.html",
    "Disc Manual": "disc-manual.html",
    "MASTER_USER": "master-user.html"
};

const DEFAULT_USERS = [];

let db = {
    sheets: Object.fromEntries(TRANSACTION_SHEETS.map(s => [s, []])),
    users: []
};

let currentUser = null;
let activeTab = window.PAGE_SHEET || TRANSACTION_SHEETS[0];
let activeRemarksCtx = null;
let activeSpvCtx = null;
let isDrawingSig = false;
let currentPageNum = 1;
const PAGE_SIZE = 50;

function normalizeIdToken(val) {
    if (val === null || val === undefined) return "";
    let s = String(val).trim();
    if (s.endsWith(".0")) s = s.slice(0, -2);
    return s;
}

function getGasUrl() {
    return (localStorage.getItem(GAS_URL_KEY) || DEFAULT_GAS_URL || "").trim();
}

function isSimulationMode() {
    return localStorage.getItem(SIM_MODE_KEY) === "1";
}

function enableSimulationMode() {
    localStorage.setItem(SIM_MODE_KEY, "1");
    updateConnectionBadge("Simulasi Lokal", "amber");
    hideConnectionError();
    if (currentUser) {
        renderTabs();
        renderSheetView();
    }
}

function saveDb() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (_) {}
}

function extractUsersArray(payloadData) {
    if (!payloadData) return [];
    if (Array.isArray(payloadData)) return payloadData;
    if (Array.isArray(payloadData.users)) return payloadData.users;
    if (Array.isArray(payloadData.MASTER_USER)) return payloadData.MASTER_USER;
    if (Array.isArray(payloadData.masterUser)) return payloadData.masterUser;
    if (payloadData.sheets && Array.isArray(payloadData.sheets.MASTER_USER)) return payloadData.sheets.MASTER_USER;
    if (payloadData.data) return extractUsersArray(payloadData.data);
    return [];
}

function mergeUsers(serverUsers) {
    const list = extractUsersArray(serverUsers);
    const map = new Map();
    list.forEach(raw => {
        if (!raw || typeof raw !== "object") return;
        const uid = normalizeIdToken(
            pickField(raw, ["User_ID", "User_ID (CashNum / AuthID)", "UserId", "ID", "CashNum", "AuthID"])
        );
        if (!uid) return;
        const lowerUid = uid.toLowerCase();
        if (lowerUid === "user_id" || lowerUid === "user_id (cashnum / authid)" || lowerUid === "no") return;

        const pinRaw = pickField(raw, ["PIN_Password", "PIN", "Password", "Pin", "PIN Password"]);
        const pin = normalizeIdToken(pinRaw);
        if (!pin) return;

        const nama = String(pickField(raw, ["Nama_Lengkap", "Nama Lengkap", "Nama", "Name"]) || uid).trim();
        const role = String(pickField(raw, ["Role", "Jabatan", "Hak_Akses"]) || "STORE - CASHIER").trim().toUpperCase();
        const status = String(pickField(raw, ["Status_Aktif", "Status Aktif", "Status"]) || "AKTIF").trim().toUpperCase();

        map.set(lowerUid, {
            User_ID: uid,
            Nama_Lengkap: nama,
            Role: role,
            PIN_Password: pin,
            Status_Aktif: status
        });
    });
    return Array.from(map.values());
}

async function syncMasterUsersFromServer() {
    if (isSimulationMode() || !getGasUrl()) return { ok: false, error: "Mode simulasi atau URL GAS kosong." };

    // 1. Coba action khusus getMasterUser terlebih dahulu (ringan & langsung baca sheet MASTER_USER)
    let res = await callGasApi({ action: "getMasterUser" });
    let usersList = res.ok ? extractUsersArray(res.data) : [];

    // 2. Fallback ke getAllData jika Code.gs versi lama hanya punya getAllData
    if (!usersList.length) {
        res = await callGasApi({ action: "getAllData" });
        if (res.ok && res.data) {
            if (res.data.sheets) {
                TRANSACTION_SHEETS.forEach(sheetName => {
                    const list = Array.isArray(res.data.sheets[sheetName]) ? res.data.sheets[sheetName] : [];
                    db.sheets[sheetName] = list.map((row, idx) => normalizeServerRow(sheetName, row, idx));
                });
            }
            usersList = extractUsersArray(res.data);
        }
    }

    if (usersList.length) {
        db.users = mergeUsers(usersList);
        saveDb();
        return { ok: true, count: db.users.length };
    }

    return {
        ok: false,
        error: (res && !res.ok && res.error) ? res.error : "Sheet MASTER_USER kosong atau tidak terbaca dari server."
    };
}

function loadDbFromStorage() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.sheets) {
            TRANSACTION_SHEETS.forEach(s => {
                db.sheets[s] = Array.isArray(parsed.sheets[s]) ? parsed.sheets[s] : [];
            });
        }
        if (parsed && Array.isArray(parsed.users) && parsed.users.length) {
            db.users = mergeUsers(parsed.users);
        }
    } catch (_) {}
}

function showConnectionError(msg) {
    const textEl = document.getElementById("connection-error-text");
    const bannerEl = document.getElementById("connection-error-banner");
    if (textEl) textEl.textContent = "Gagal terhubung ke server Apps Script: " + msg;
    if (bannerEl) bannerEl.classList.remove("hidden");
    updateConnectionBadge("Terputus", "rose");
}

function hideConnectionError() {
    const bannerEl = document.getElementById("connection-error-banner");
    if (bannerEl) bannerEl.classList.add("hidden");
}

function updateConnectionBadge(text, color = "emerald") {
    const el = document.getElementById("connection-badge");
    if (!el) return;
    const map = {
        emerald: "bg-emerald-100 text-emerald-800",
        amber: "bg-amber-100 text-amber-800",
        rose: "bg-rose-100 text-rose-800"
    };
    el.className = `px-2.5 py-0.5 rounded-full text-xs font-semibold ${map[color] || map.emerald}`;
    el.textContent = text;
}

function updateSyncTimeBadge(customText) {
    const el = document.getElementById("sync-time-badge");
    if (!el) return;
    if (customText) {
        el.textContent = customText;
        return;
    }
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    el.textContent = `Sync: ${hh}:${mm}:${ss}`;
}

function toNum(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    if (v === null || v === undefined || v === "") return 0;
    const n = Number(String(v).replace(/[^\d.-]+/g, ""));
    return isFinite(n) ? n : 0;
}

function formatRupiah(val) {
    return "Rp " + Math.round(toNum(val)).toLocaleString("id-ID");
}

function pickField(obj, names) {
    if (!obj) return undefined;
    for (const name of names) {
        if (obj[name] !== undefined && obj[name] !== null && obj[name] !== "") {
            return obj[name];
        }
    }
    const lowerMap = {};
    for (const k of Object.keys(obj)) {
        lowerMap[k.toLowerCase().replace(/[^a-z0-9]/g, "")] = obj[k];
    }
    for (const name of names) {
        const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (lowerMap[key] !== undefined && lowerMap[key] !== null && lowerMap[key] !== "") {
            return lowerMap[key];
        }
    }
    return undefined;
}

function excelSerialToLocalDate(serial) {
    const utcDays = Math.floor(serial - 25569);
    const utcMs = utcDays * 86400 * 1000;
    const d = new Date(utcMs);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function formatDateParts(year, month, day) {
    const y = Number(year);
    const m = Number(month);
    const d = Number(day);
    if (!y || m < 1 || m > 12 || d < 1 || d > 31) return "";
    const fullYear = y < 100 ? (2000 + y) : y;
    return `${String(fullYear).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function normalizeDateIso(val) {
    if (val === null || val === undefined || val === "") return "";

    if (typeof val === "number" && isFinite(val)) {
        if (val > 20000 && val < 80000) {
            const dt = excelSerialToLocalDate(val);
            return formatDateParts(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
        }
        return "";
    }

    if (val instanceof Date && !isNaN(val.getTime())) {
        const shifted = new Date(val.getTime() + 12 * 3600 * 1000);
        return formatDateParts(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
    }

    const s = String(val).trim();
    if (!s) return "";

    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
        const parsedIso = new Date(s);
        if (!isNaN(parsedIso.getTime())) {
            const shifted = new Date(parsedIso.getTime() + 12 * 3600 * 1000);
            return formatDateParts(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
        }
    }

    const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
        if (Number(isoMatch[1]) <= 1900) return "";
        return formatDateParts(isoMatch[1], isoMatch[2], isoMatch[3]);
    }

    const slashMatch = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})(?:\s|$)/);
    if (slashMatch) {
        const first = parseInt(slashMatch[1], 10);
        const second = parseInt(slashMatch[2], 10);
        const yearPart = slashMatch[3];
        let month = first;
        let day = second;
        if (first > 12 && second <= 12) {
            day = first;
            month = second;
        } else if (second > 12 && first <= 12) {
            month = first;
            day = second;
        }
        return formatDateParts(yearPart, month, day);
    }

    return "";
}

function normalizeTimeVal(val) {
    if (val === null || val === undefined || val === "") return "";
    if (typeof val === "number" && isFinite(val) && val >= 0) {
        const frac = val % 1;
        const totalSeconds = Math.round(frac * 86400);
        const hh = String(Math.floor(totalSeconds / 3600) % 24).padStart(2, "0");
        const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
        const ss = String(totalSeconds % 60).padStart(2, "0");
        return `${hh}:${mm}:${ss}`;
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
        const hh = String(val.getHours()).padStart(2, "0");
        const mm = String(val.getMinutes()).padStart(2, "0");
        const ss = String(val.getSeconds()).padStart(2, "0");
        return `${hh}:${mm}:${ss}`;
    }
    const s = String(val).trim();
    const plainTime = s.match(/^(\d{1,2}:\d{2}(?::\d{2})?)$/);
    if (plainTime) {
        const parts = plainTime[1].split(":");
        const hh = String(parts[0]).padStart(2, "0");
        const mm = String(parts[1]).padStart(2, "0");
        const ss = String(parts[2] || "00").padStart(2, "0");
        return `${hh}:${mm}:${ss}`;
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
        const d = new Date(s);
        if (!isNaN(d.getTime())) {
            const hh = String(d.getHours()).padStart(2, "0");
            const mm = String(d.getMinutes()).padStart(2, "0");
            const ss = String(d.getSeconds()).padStart(2, "0");
            return `${hh}:${mm}:${ss}`;
        }
    }
    const match = s.match(/(\d{1,2}:\d{2}(?::\d{2})?)/);
    return match ? match[1] : s;
}

function getColumnEValue(raw) {
    if (!raw || typeof raw !== "object") return "";
    const keys = Object.keys(raw).filter(k => !k.startsWith("_"));
    if (keys.length >= 5) {
        return raw[keys[4]];
    }
    return "";
}

function getRowDiscValue(row) {
    const direct = toNum(pickField(row, ["Disc", "Total Disc", "Disc Manual", "Disc Auto"]));
    if (direct > 0) return direct;
    const price = toNum(pickField(row, ["Price", "Amount"]));
    const net = toNum(pickField(row, ["NetAmount", "Payment"]));
    if (price > 0 && net > 0 && price > net) {
        return price - net;
    }
    return 0;
}

function normalizeServerRow(sheetName, raw, idx = 0) {
    let trxDate = normalizeDateIso(
        pickField(raw, ["TrxDate", "Trx Date", "Date", "CounterDate", "Counter Date", "TransactionDate", "Tanggal"])
    );
    if (!trxDate && String(sheetName).toLowerCase() === "parked invoice") {
        trxDate = normalizeDateIso(raw._groupDate || "");
    }

    const trxTime = normalizeTimeVal(
        pickField(raw, ["TrxTime", "Trx Time", "CreateTime", "TimeOfParking", "Time Of Parking", "Time", "Jam"])
    );
    const regNum = normalizeIdToken(
        pickField(raw, ["RegNum", "Reg Num", "POS", "Pos", "CounterID", "Counter ID", "Counter", "RegNo", "Reg No"])
    );
    const trxNum = normalizeIdToken(
        pickField(raw, ["TrxNum", "TRXNUM", "Trx Num", "Parked Invoice Number", "Parked Invoice", "Invoice", "Receipt"])
    );
    const sku = normalizeIdToken(pickField(raw, ["SKU", "Sku"]));
    const description = String(
        pickField(raw, ["Description", "Desc", "ItemDesc"]) ||
        (String(sheetName).toLowerCase() === "parked invoice" && trxNum ? `Parked Invoice ${trxNum}` : "")
    ).trim();
    const qty = toNum(pickField(raw, ["QTY", "Qty"])) || (sku || trxNum ? 1 : 0);
    const cashNum = normalizeIdToken(pickField(raw, ["CashNum", "Cash Num", "Cashier Name and ID", "CashierID"]));
    const cashName = String(pickField(raw, ["CashName", "CashierName"]) || "").trim();
    const authId = normalizeIdToken(pickField(raw, ["AuthID", "AuthId", "Auth ID"]));
    const authName = String(pickField(raw, ["AuthName", "Auth Name"]) || "").trim();

    const price = toNum(pickField(raw, ["Price", "OrigPrice", "NewPrice"]));
    const amount = toNum(pickField(raw, ["Amount"])) || price;
    const discManual = toNum(pickField(raw, ["Disc Manual", "DiscManual"]));
    const totalDisc = toNum(pickField(raw, ["Total Disc", "TotalDisc"]));
    const discAuto = toNum(pickField(raw, ["Disc Auto", "DiscAuto"]));

    let disc = toNum(pickField(raw, ["Disc"]));
    if (String(sheetName).toLowerCase() === "disc manual") {
        disc = totalDisc > 0 ? totalDisc : (discManual > 0 ? discManual : (discAuto > 0 ? discAuto : disc));
    } else if (disc === 0 && (totalDisc > 0 || discManual > 0 || discAuto > 0)) {
        disc = totalDisc > 0 ? totalDisc : (discManual > 0 ? discManual : discAuto);
    }

    const paymentRaw = pickField(raw, ["Payment", "NetAmount"]);
    const netAmount = (paymentRaw !== undefined && paymentRaw !== null && paymentRaw !== "")
        ? toNum(paymentRaw)
        : Math.max(0, amount - disc);
    const discPrc = String(pickField(raw, ["Disc Prc", "DiscPrc"]) || "").trim();

    const remarksKasir = String(pickField(raw, ["Remarks_Kasir", "RemarksKasir", "Remarks"]) || "").trim();
    const waktuRemarksKasir = String(pickField(raw, ["Waktu_Remarks_Kasir", "WaktuRemarksKasir"]) || "").trim();
    const statusSpv = String(pickField(raw, ["Status_Verifikasi_SPV", "StatusVerifikasiSPV"]) || "PENDING").trim().toUpperCase();
    const spvId = normalizeIdToken(pickField(raw, ["SPV_Verifikator_ID"]));
    const spvName = String(pickField(raw, ["SPV_Verifikator_Nama"]) || "").trim();
    const catatanSpv = String(pickField(raw, ["Catatan_SPV", "CatatanSPV"]) || "").trim();
    const parafSpv = String(pickField(raw, ["Paraf_TTD_Digital_SPV", "ParafSPV"]) || "").trim();
    const waktuSpv = String(pickField(raw, ["Waktu_Verifikasi_SPV", "WaktuVerifikasiSPV"]) || "").trim();

    return {
        ...raw,
        _rowIndex: Number(raw._rowIndex) || (idx + 2),
        TrxDate: trxDate,
        TrxTime: trxTime,
        RegNum: regNum,
        TRXNUM: trxNum,
        SKU: sku,
        Description: description,
        QTY: qty,
        CashNum: cashNum,
        CashName: cashName,
        AuthID: authId,
        AuthName: authName,
        Price: price,
        Amount: amount,
        Disc: disc,
        disc: disc,
        DiscManual: discManual,
        TotalDisc: totalDisc,
        DiscAuto: discAuto,
        DiscPrc: discPrc,
        Payment: netAmount,
        NetAmount: netAmount,
        Remarks_Kasir: remarksKasir,
        Waktu_Remarks_Kasir: waktuRemarksKasir,
        Status_Verifikasi_SPV: statusSpv,
        SPV_Verifikator_ID: spvId,
        SPV_Verifikator_Nama: spvName,
        Catatan_SPV: catatanSpv,
        Paraf_TTD_Digital_SPV: parafSpv,
        Waktu_Verifikasi_SPV: waktuSpv
    };
}

async function callGasApi(payload) {
    if (isSimulationMode()) {
        return { ok: true, simulated: true, data: null };
    }
    const url = getGasUrl();
    if (!url) {
        return { ok: false, error: "URL Web App belum dikonfigurasi." };
    }

    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), 45000);

    try {
        const response = await fetch(url, {
            method: "POST",
            redirect: "follow",
            headers: {
                "Content-Type": "text/plain;charset=utf-8"
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        const rawText = await response.text();
        let json;
        try {
            json = JSON.parse(rawText);
        } catch (_) {
            const errMsg = "Respon server bukan JSON valid (cek akses Web App: Anyone & versi deploy).";
            showConnectionError(errMsg);
            return { ok: false, error: errMsg };
        }

        if (!response.ok || (json && (json.ok === false || json.status === "error"))) {
            const msg = (json && (json.error || json.message)) || `HTTP ${response.status}`;
            showConnectionError(`Server Apps Script mengembalikan error: ${msg}`);
            return { ok: false, error: msg };
        }

        hideConnectionError();
        updateConnectionBadge("Terhubung Google Sheets", "emerald");
        return { ok: true, data: json.data !== undefined ? json.data : json };
    } catch (err) {
        console.error("GAS API Error:", err);
        const msg = err.name === "AbortError"
            ? "Permintaan ke Apps Script melebihi batas waktu (timeout 45 detik)."
            : "Tidak dapat menjangkau server Apps Script. Pastikan URL /exec benar dan deploy diakses oleh Anyone.";
        showConnectionError(msg);
        return { ok: false, error: err.message || msg };
    } finally {
        clearTimeout(timerId);
    }
}

async function refreshAllData(showLoading = true) {
    if (showLoading) {
        updateSyncTimeBadge("Sync: Memuat...");
    }
    if (!isSimulationMode() && getGasUrl()) {
        const res = await callGasApi({ action: "getAllData" });
        if (res.ok && res.data) {
            if (res.data.sheets) {
                TRANSACTION_SHEETS.forEach(sheetName => {
                    const list = Array.isArray(res.data.sheets[sheetName]) ? res.data.sheets[sheetName] : [];
                    db.sheets[sheetName] = list.map((row, idx) => normalizeServerRow(sheetName, row, idx));
                });
            }
            const extractedUsers = extractUsersArray(res.data);
            if (extractedUsers.length) {
                db.users = mergeUsers(extractedUsers);
            } else {
                await syncMasterUsersFromServer();
            }
            saveDb();
            updateSyncTimeBadge();
        } else {
            updateSyncTimeBadge("Sync: Gagal");
        }
    } else {
        updateSyncTimeBadge(isSimulationMode() ? "Mode Simulasi" : "Sync: Lokal");
    }

    updateLatestDataDateBadge();
    if (currentUser) {
        renderTabs();
        renderSheetView();
    }
}

function updateLatestDataDateBadge() {
    const el = document.getElementById("latest-date-badge");
    if (!el) return;
    const canSee = Boolean(currentUser && isAnyAdminViewUser(currentUser));
    el.classList.toggle("hidden", !canSee);
    if (!canSee) return;

    let maxDate = "";
    TRANSACTION_SHEETS.forEach(s => {
        (db.sheets[s] || []).forEach(r => {
            const d = normalizeDateIso(r.TrxDate);
            if (d && (!maxDate || d > maxDate)) maxDate = d;
        });
    });
    el.textContent = `Data terakhir: ${maxDate || "-"}`;
}

async function handleLogin(e) {
    e.preventDefault();
    const uidInput = normalizeIdToken(document.getElementById("login-userid").value).toLowerCase();
    const pinInput = normalizeIdToken(document.getElementById("login-pin").value);
    const errEl = document.getElementById("login-error");
    const submitBtn = e.target.querySelector("button[type='submit']");

    if (!uidInput || !pinInput) {
        errEl.textContent = "User ID dan PIN wajib diisi.";
        errEl.classList.remove("hidden");
        return;
    }

    const findById = (list) => list.find(u => normalizeIdToken(u.User_ID).toLowerCase() === uidInput);
    const isUserActive = (u) => {
        const st = String(u.Status_Aktif || "AKTIF").trim().toUpperCase();
        return st !== "NONAKTIF" && st !== "INACTIVE" && st !== "0" && st !== "FALSE";
    };
    const matchUser = (list) => {
        const u = findById(list);
        if (!u) return null;
        return isUserActive(u) && normalizeIdToken(u.PIN_Password) === pinInput ? u : null;
    };

    let found = matchUser(db.users);
    let lastRefreshError = "";

    if (!found && !isSimulationMode() && getGasUrl()) {
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = "Menghubungkan ke MASTER_USER...";
        }
        const syncRes = await syncMasterUsersFromServer();
        if (syncRes.ok) {
            updateSyncTimeBadge();
            updateLatestDataDateBadge();
        } else {
            lastRefreshError = syncRes.error || "Gagal mengambil data MASTER_USER dari server.";
        }
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Masuk Aplikasi";
        }
        found = matchUser(db.users);
    }

    if (!found) {
        const existingUser = findById(db.users);
        if (existingUser && !isUserActive(existingUser)) {
            errEl.textContent = "Akun ditemukan tetapi statusnya NONAKTIF.";
        } else if (existingUser) {
            errEl.textContent = "PIN tidak sesuai dengan data di MASTER_USER.";
        } else if (lastRefreshError) {
            errEl.textContent = `ID belum terdaftar / gagal sync MASTER_USER (${lastRefreshError}).`;
        } else {
            errEl.textContent = "User ID atau PIN tidak valid atau akun tidak aktif.";
        }
        errEl.classList.remove("hidden");
        return;
    }

    errEl.classList.add("hidden");
    currentUser = found;
    localStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
    applyRoleView();
    renderTabs();
    renderSheetView();
}

function logoutUser() {
    currentUser = null;
    localStorage.removeItem(SESSION_KEY);
    document.documentElement.classList.remove("has-session");
    const infoBox = document.getElementById("user-info-box");
    const appView = document.getElementById("app-view");
    const loginView = document.getElementById("login-view");
    const settingsBtn = document.getElementById("btn-settings");
    if (infoBox) {
        infoBox.classList.add("hidden");
        infoBox.classList.remove("flex");
    }
    if (settingsBtn) {
        settingsBtn.classList.add("hidden");
    }
    const latestBadge = document.getElementById("latest-date-badge");
    if (latestBadge) {
        latestBadge.classList.add("hidden");
    }
    if (appView) appView.classList.add("hidden");
    if (loginView) loginView.classList.remove("hidden");

    const pathName = (window.location.pathname || "").toLowerCase();
    const isIndexPage = pathName.endsWith("/") || pathName.endsWith("/index.html") || pathName === "index.html";
    if (!isIndexPage) {
        window.location.href = "index.html";
    }
}

function applyRoleView() {
    if (!currentUser) return;
    document.documentElement.classList.add("has-session");
    document.getElementById("login-view").classList.add("hidden");
    document.getElementById("app-view").classList.remove("hidden");
    document.getElementById("user-info-box").classList.remove("hidden");
    document.getElementById("user-info-box").classList.add("flex");

    const roleLabel = normalizeRoleName(currentUser.Role) || "STORE - CASHIER";
    document.getElementById("user-name-label").textContent = currentUser.Nama_Lengkap || currentUser.User_ID;
    document.getElementById("user-id-label").textContent = `ID: ${currentUser.User_ID}`;
    document.getElementById("user-role-badge").textContent = roleLabel;

    const isFullAdmin = isFullAdminUser(currentUser);
    const isReadOnlyAdmin = isReadOnlyAdminUser(currentUser);
    const isAnyAdmin = isFullAdmin || isReadOnlyAdmin;
    const isSpv = !isAnyAdmin && isSpvVerifierRole(roleLabel);
    const isSelfScoped = !isAnyAdmin && !isSpv && isSelfScopedRole(roleLabel);

    const adminBtns = document.getElementById("admin-action-buttons");
    if (adminBtns) adminBtns.classList.toggle("hidden", !isFullAdmin);
    const settingsBtn = document.getElementById("btn-settings");
    if (settingsBtn) settingsBtn.classList.toggle("hidden", !isFullAdmin);
    updateLatestDataDateBadge();

    if (activeTab === "MASTER_USER" && !isAnyAdmin) {
        window.location.href = "index.html";
        return;
    }

    if (isReadOnlyAdmin) {
        document.getElementById("role-banner-title").textContent = `Mode ADMIN AUDITOR (Hanya Lihat): Memantau seluruh aktivitas & data 8 sheet transaksi serta Master User.`;
        document.getElementById("role-banner-desc").textContent = "Mode khusus pemantauan (read-only): Anda dapat melihat seluruh data dan aktivitas, tanpa akses ubah/hapus/upload/verifikasi/pengaturan.";
    } else if (isFullAdmin) {
        document.getElementById("role-banner-title").textContent = `Mode ${roleLabel} (ID ${currentUser.User_ID}): Akses penuh ke seluruh 8 sheet transaksi, upload Excel harian, download laporan, dan kelola Master User.`;
        document.getElementById("role-banner-desc").textContent = "Anda dapat memantau remarks, melakukan verifikasi SPV, mengunggah file Excel, mengekspor data, serta menghapus data per rentang tanggal.";
    } else if (isSpv) {
        document.getElementById("role-banner-title").textContent = `Mode ${roleLabel}: Data yang tampil hanya transaksi dengan AuthID sesuai ID Anda (${currentUser.User_ID}).`;
        document.getElementById("role-banner-desc").textContent = "Anda hanya melihat dan memverifikasi transaksi yang AuthID-nya cocok dengan ID Anda sendiri.";
    } else if (isSelfScoped) {
        document.getElementById("role-banner-title").textContent = `Mode ${roleLabel}: Isi remarks/keterangan pada transaksi yang terkait ID Anda.`;
        document.getElementById("role-banner-desc").textContent = "Hanya transaksi yang cocok dengan CashNum / AuthID Anda yang ditampilkan.";
    } else {
        document.getElementById("role-banner-title").textContent = `Mode ${roleLabel}: Data yang tampil hanya transaksi sesuai ID Anda (${currentUser.User_ID}).`;
        document.getElementById("role-banner-desc").textContent = "Hanya transaksi yang cocok dengan CashNum / AuthID Anda yang ditampilkan untuk diisi remarks/keterangan.";
    }
}

function getAccessibleRowsForSheet(sheetName) {
    const rows = db.sheets[sheetName] || [];
    if (!currentUser) return [];
    if (isFullAdminUser(currentUser) || isReadOnlyAdminUser(currentUser)) return rows;

    const role = normalizeRoleName(currentUser.Role);
    const myId = normalizeIdToken(currentUser.User_ID).toLowerCase();
    if (!myId) return [];

    if (isSpvVerifierRole(role)) {
        return rows.filter(r => {
            const aId = normalizeIdToken(r.AuthID).toLowerCase();
            return Boolean(aId) && aId === myId;
        });
    }

    return rows.filter(r => {
        const cId = normalizeIdToken(r.CashNum).toLowerCase();
        const aId = normalizeIdToken(r.AuthID).toLowerCase();
        return (Boolean(cId) && cId === myId) || (Boolean(aId) && aId === myId);
    });
}

function getRowAuditCategory(row, sheetName = activeTab) {
    const st = String(row.Status_Verifikasi_SPV || "PENDING").toUpperCase();
    if (st === "APPROVED") return "APPROVED";
    if (st === "REJECTED") return "REJECTED";
    const hasRemarks = Boolean(String(row.Remarks_Kasir || "").trim());
    if (isDiscManualSelfAuthorized(row, sheetName)) {
        return hasRemarks ? "NO_SPV_NEEDED" : "PENDING_REMARKS";
    }
    return hasRemarks ? "READY_SPV" : "PENDING_REMARKS";
}

function updateKpiCards() {
    const showMasterUser = isAnyAdminViewUser(currentUser) && activeTab === "MASTER_USER";
    if (showMasterUser) {
        document.getElementById("kpi-total").textContent = db.users.length;
        document.getElementById("kpi-pending-remarks").textContent = 0;
        document.getElementById("kpi-ready-spv").textContent = 0;
        document.getElementById("kpi-done-spv").textContent = 0;
        return;
    }

    const rows = getAccessibleRowsForSheet(activeTab);
    let pendingRemarks = 0, readySpv = 0, doneSpv = 0;
    rows.forEach(r => {
        const cat = getRowAuditCategory(r, activeTab);
        if (cat === "PENDING_REMARKS") pendingRemarks++;
        else if (cat === "READY_SPV") readySpv++;
        else doneSpv++;
    });

    document.getElementById("kpi-total").textContent = rows.length;
    document.getElementById("kpi-pending-remarks").textContent = pendingRemarks;
    document.getElementById("kpi-ready-spv").textContent = readySpv;
    document.getElementById("kpi-done-spv").textContent = doneSpv;
}

function renderTabs() {
    const container = document.getElementById("sheet-tabs");
    if (!container) return;
    const isAnyAdmin = isAnyAdminViewUser(currentUser);

    let html = TRANSACTION_SHEETS.map(sheetName => {
        const count = getAccessibleRowsForSheet(sheetName).length;
        const active = activeTab === sheetName;
        const href = SHEET_PAGE_MAP[sheetName] || "index.html";
        return `
            <a href="${href}"
                class="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition ${active ? "bg-rose-50 text-rose-700 border border-rose-200" : "bg-white hover:bg-slate-50 text-slate-700 border border-transparent"}">
                <span class="truncate flex items-center gap-2">${getSidebarItemIcon(sheetName)}<span>${sheetName}</span></span>
                <span class="shrink-0 min-w-[22px] text-center px-1.5 py-0.5 rounded-full text-[10px] font-bold ${count > 0 ? (active ? "bg-rose-600 text-white" : "bg-rose-100 text-rose-700") : "bg-slate-100 text-slate-400"}">${count}</span>
            </a>
        `;
    }).join("");

    const activeAnalitik = activeTab === "REKAP_AKTIVITAS";
    html += `
        <div class="pt-2 mt-2 border-t border-slate-200/80 space-y-1.5">
        <a href="rekap-aktivitas.html"
            class="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition ${activeAnalitik ? "bg-rose-600 text-white shadow-sm" : "bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"}">
            <span class="truncate">Grafik &amp; Ranking SPV/Kasir</span>
        </a>
    `;

    if (isAnyAdmin) {
        const active = activeTab === "MASTER_USER";
        html += `
            <a href="${SHEET_PAGE_MAP.MASTER_USER}"
                class="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition ${active ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-50 hover:bg-slate-100 text-slate-700"}">
                <span class="truncate">Master User</span>
                <span class="shrink-0 px-2 py-0.5 rounded-full text-[11px] ${active ? "bg-indigo-500 text-white" : "bg-slate-200 text-slate-700"}">${db.users.length}</span>
            </a>
        `;
    }

    html += `</div>`;

    container.innerHTML = html;
}

function resetFilters() {
    document.getElementById("filter-search").value = "";
    document.getElementById("filter-status").value = "ALL";
    document.getElementById("filter-id").value = "";
    currentPageNum = 1;
    renderSheetView();
}

function changePage(delta) {
    currentPageNum = Math.max(1, currentPageNum + delta);
    renderSheetView(false);
}

function renderSheetView(resetPage = true) {
    if (resetPage) currentPageNum = 1;
    updateKpiCards();

    if (activeTab === "MASTER_USER") {
        renderMasterUserTable();
        return;
    }

    const q = (document.getElementById("filter-search")?.value || "").trim().toLowerCase();
    const statusFilter = document.getElementById("filter-status")?.value || "ALL";
    const idFilter = (document.getElementById("filter-id")?.value || "").trim().toLowerCase();

    const baseRows = getAccessibleRowsForSheet(activeTab);
    const filtered = baseRows.filter(r => {
        const cat = getRowAuditCategory(r);
        if (statusFilter !== "ALL" && cat !== statusFilter) return false;

        if (idFilter) {
            const cId = String(r.CashNum || "").toLowerCase();
            const aId = String(r.AuthID || "").toLowerCase();
            if (!cId.includes(idFilter) && !aId.includes(idFilter)) return false;
        }

        if (q) {
            const hay = [
                r.TRXNUM, r.SKU, r.Description, r.Remarks_Kasir,
                r.CashNum, r.CashName, r.AuthID, r.AuthName, r.TrxDate
            ].join(" ").toLowerCase();
            if (!hay.includes(q)) return false;
        }

        return true;
    });

    const groupedEntries = groupRowsForDisplay(activeTab, filtered);
    const totalPages = Math.max(1, Math.ceil(groupedEntries.length / PAGE_SIZE));
    if (currentPageNum > totalPages) currentPageNum = totalPages;
    const startIdx = (currentPageNum - 1) * PAGE_SIZE;
    const pageGroups = groupedEntries.slice(startIdx, startIdx + PAGE_SIZE);

    updateBulkSpvToolbar(filtered);
    renderPaginationBar(groupedEntries.length, totalPages);
    renderDesktopTable(pageGroups, startIdx);
    renderMobileCards(pageGroups, startIdx);
}

function renderPaginationBar(totalFiltered, totalPages) {
    const bar = document.getElementById("pagination-bar");
    if (!bar) return;
    if (totalFiltered <= PAGE_SIZE) {
        bar.classList.add("hidden");
        return;
    }
    bar.classList.remove("hidden");
    const startItem = (currentPageNum - 1) * PAGE_SIZE + 1;
    const endItem = Math.min(currentPageNum * PAGE_SIZE, totalFiltered);
    bar.innerHTML = `
        <span class="text-xs text-slate-600 font-semibold">Menampilkan ${startItem}-${endItem} dari ${totalFiltered} transaksi</span>
        <div class="flex items-center gap-2">
            <button onclick="changePage(-1)" ${currentPageNum <= 1 ? "disabled" : ""}
                class="px-3 py-1 rounded-lg text-xs font-bold border border-slate-300 bg-white disabled:opacity-40">
                ← Sebelumnya
            </button>
            <span class="text-xs font-bold text-slate-700">Hal ${currentPageNum} / ${totalPages}</span>
            <button onclick="changePage(1)" ${currentPageNum >= totalPages ? "disabled" : ""}
                class="px-3 py-1 rounded-lg text-xs font-bold border border-slate-300 bg-white disabled:opacity-40">
                Berikutnya →
            </button>
        </div>
    `;
}

function buildPriceBlockHtml(grp) {
    const price = toNum(grp.totalPrice);
    const amount = toNum(grp.totalAmount) || price;
    const disc = toNum(grp.totalDisc);
    const net = toNum(grp.totalNet);
    const discPrc = grp.items.length === 1 ? String(grp.DiscPrc || "").trim() : "";
    const discText = disc > 0
        ? `Disc: <span class="font-bold text-rose-600">-${formatRupiah(disc)}</span>${discPrc ? ` <span class="text-[11px] text-rose-500">(${discPrc}%)</span>` : ""}`
        : `Disc: <span class="font-semibold text-slate-500">${formatRupiah(0)}</span>`;

    return `
        <div class="text-right leading-relaxed space-y-0.5">
            <div class="text-slate-600">Price: <span class="font-semibold text-slate-800">${formatRupiah(price)}</span></div>
            <div class="text-slate-600">Amount: <span class="font-semibold text-slate-800">${formatRupiah(amount)}</span></div>
            <div class="text-slate-600">${discText}</div>
            <div class="text-slate-900 font-extrabold border-t border-slate-100 pt-0.5">Net: ${formatRupiah(net)}</div>
        </div>
    `;
}

function buildItemBoxHtml(grp) {
    const headerLabel = grp.TRXNUM || "-";
    const itemCount = grp.items.length;
    const itemsHtml = grp.items.map((item, i) => {
        const sku = item.SKU || "-";
        const desc = item.Description || `Item ${sku}`;
        const qty = toNum(item.QTY) || 1;
        const price = toNum(item.Price);
        const amount = toNum(item.Amount) || price;
        const disc = getRowDiscValue(item);
        const net = toNum(item.NetAmount !== undefined ? item.NetAmount : (Math.max(0, amount - disc)));

        return `
            <div class="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-0.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-indigo-700">${i + 1}. ${sku}</span>
                    <span class="font-extrabold text-slate-900">${formatRupiah(net)}</span>
                </div>
                <div class="text-[11px] text-slate-700">${desc}</div>
                <div class="text-[11px] text-slate-500">
                    Qty: ${qty} • Price: ${formatRupiah(price)} • Amt: ${formatRupiah(amount)} • Disc: ${formatRupiah(disc)}
                </div>
            </div>
        `;
    }).join("");

    return `
        <div class="space-y-1.5">
            <div class="flex items-center gap-2">
                <span class="font-extrabold text-slate-900">${headerLabel}</span>
                <span class="px-2 py-0.5 rounded ${itemCount > 1 ? "bg-indigo-100 text-indigo-800" : "bg-slate-100 text-slate-700"} font-bold text-[11px]">${itemCount} SKU</span>
            </div>
            <div class="space-y-1.5 max-h-56 overflow-y-auto scrollbar-thin pr-0.5">
                ${itemsHtml}
            </div>
        </div>
    `;
}

function buildActionButtonsHtml(grp) {
    if (isReadOnlyAdminUser(currentUser)) {
        return `<span class="text-[11px] text-slate-400 italic">Hanya Lihat</span>`;
    }
    const isFullAdmin = isFullAdminUser(currentUser);
    const role = normalizeRoleName(currentUser && currentUser.Role);
    const isSpv = !isFullAdmin && isSpvVerifierRole(role);
    const authId = getGroupAuthId(grp);
    const noSpvNeeded = isDiscManualSelfAuthorized(grp, activeTab);
    const canRemark = isFullAdmin || (!isSpv) || !authId || noSpvNeeded;
    const canVerify = canUserVerifyGroup(grp);
    const hasRemarks = Boolean(String(grp.Remarks_Kasir || "").trim());
    const rowIndicesCsv = grp.rowIndexes.join(",");

    const btns = [];
    if (canRemark) {
        btns.push(`
            <button onclick="openRemarksModal('${activeTab.replace(/'/g, "\\'")}', '${rowIndicesCsv}')"
                class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition">
                ${hasRemarks ? "Edit Remarks" : "Isi Remarks"}
            </button>
        `);
    }
    if (canVerify) {
        const spvStatus = String(grp.Status_Verifikasi_SPV || "PENDING").toUpperCase();
        const isDoneSpv = spvStatus === "APPROVED" || spvStatus === "REJECTED";
        if (isDoneSpv) {
            btns.push(`
                <span class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200 select-none">
                    ✓ Selesai
                </span>
                <button onclick="openSpvModal('${activeTab.replace(/'/g, "\\'")}', '${rowIndicesCsv}', true)"
                    class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-300 transition">
                    ✎ Update
                </button>
            `);
        } else {
            btns.push(`
                <button onclick="openSpvModal('${activeTab.replace(/'/g, "\\'")}', '${rowIndicesCsv}', false)"
                    class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition">
                    Verifikasi SPV
                </button>
            `);
        }
    }
    if (!btns.length && !authId) {
        return `<span class="text-[11px] text-slate-400 italic">Tanpa AuthID (Remarks saja)</span>`;
    }
    return btns.join(" ") || `<span class="text-[11px] text-slate-400">-</span>`;
}

function renderDesktopTable(groups) {
    const tbody = document.getElementById("desktop-tbody");
    if (!tbody) return;
    if (!groups.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400 font-semibold">Tidak ada data transaksi pada filter ini.</td></tr>`;
        return;
    }

    tbody.innerHTML = groups.map(grp => {
        const cat = getRowAuditCategory(grp);
        const noSpvNeeded = isDiscManualSelfAuthorized(grp, activeTab);
        const statusBadge = cat === "APPROVED"
            ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">APPROVED</span>`
            : cat === "REJECTED"
                ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">REJECTED</span>`
                : cat === "NO_SPV_NEEDED"
                    ? `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">Selesai (Tanpa Verifikasi SPV)</span>`
                    : cat === "READY_SPV"
                        ? `<span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">Siap Verifikasi</span>`
                        : `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">Pending Remarks</span>`;

        return `
            <tr class="hover:bg-slate-50/70 align-top">
                <td class="py-3 px-3 whitespace-nowrap">
                    <div class="font-bold text-slate-900">${grp.TrxDate || "-"}</div>
                    <div class="text-[11px] text-slate-500">${grp.TrxTime || "-"} • <span class="text-indigo-600 font-semibold">${grp.RegNum || "-"}</span></div>
                </td>
                <td class="py-3 px-3 max-w-xs">${buildItemBoxHtml(grp)}</td>
                <td class="py-3 px-3 whitespace-nowrap">${buildPriceBlockHtml(grp)}</td>
                <td class="py-3 px-3">
                    <div class="text-[11px] text-slate-500">CashNum: <span class="font-bold text-slate-800">${grp.CashNum || "-"}</span></div>
                    <div class="text-[11px] text-indigo-700 font-semibold">${grp.CashName || ""}</div>
                    <div class="text-[11px] text-slate-500 mt-1">AuthID: <span class="font-bold text-slate-800">${grp.AuthID || "-"}</span></div>
                    <div class="text-[11px] text-indigo-700 font-semibold">${grp.AuthName || ""}</div>
                </td>
                <td class="py-3 px-3 max-w-[200px]">
                    ${grp.Remarks_Kasir
                        ? `<div class="text-slate-800 font-medium">${grp.Remarks_Kasir}</div><div class="text-[10px] text-slate-400 mt-0.5">${grp.Waktu_Remarks_Kasir || ""}</div>`
                        : `<span class="italic text-amber-600">Belum diisi kasir</span>`
                    }
                </td>
                <td class="py-3 px-3 space-y-1">
                    <div>${statusBadge}</div>
                    ${noSpvNeeded
                        ? `<div class="text-[11px] text-slate-500">CashNum = AuthID (Tidak perlu verifikasi SPV)</div>`
                        : `
                            ${grp.Catatan_SPV ? `<div class="text-[11px] text-slate-700">Catatan: ${grp.Catatan_SPV}</div>` : ""}
                            ${grp.SPV_Verifikator_Nama ? `<div class="text-[10px] text-slate-500">Oleh: ${grp.SPV_Verifikator_Nama}</div>` : ""}
                            <div class="text-[11px] text-slate-400">${grp.Paraf_TTD_Digital_SPV ? "Paraf tersimpan" : "Belum ada paraf"}</div>
                        `
                    }
                </td>
                <td class="py-3 px-3 text-right whitespace-nowrap">${buildActionButtonsHtml(grp)}</td>
            </tr>
        `;
    }).join("");
}

function renderMobileCards(groups) {
    const container = document.getElementById("mobile-cards");
    if (!container) return;
    if (!groups.length) {
        container.innerHTML = `<div class="py-8 text-center text-xs text-slate-400 font-semibold">Tidak ada data transaksi pada filter ini.</div>`;
        return;
    }

    container.innerHTML = groups.map(grp => {
        const authId = getGroupAuthId(grp) || grp.AuthID || "";
        const authName = grp.AuthName || (Array.isArray(grp.items) ? (grp.items.find(it => it && it.AuthName)?.AuthName || "") : "");
        const noSpvNeeded = isDiscManualSelfAuthorized(grp, activeTab);
        const spvStatus = noSpvNeeded && String(grp.Status_Verifikasi_SPV || "PENDING").toUpperCase() === "PENDING"
            ? "TANPA VERIFIKASI SPV (CashNum = AuthID)"
            : String(grp.Status_Verifikasi_SPV || "PENDING").toUpperCase();
        const spvNote = grp.Catatan_SPV || "";
        const hasSig = Boolean(grp.Paraf_TTD_Digital_SPV);

        return `
        <div class="border border-slate-200 rounded-xl p-3 space-y-2.5 bg-white min-w-0">
            <div class="flex items-center justify-between text-xs gap-2">
                <span class="font-bold text-slate-900">${grp.TrxDate || "-"} • ${grp.TrxTime || "-"}</span>
                <span class="font-bold text-indigo-600 shrink-0">POS ${grp.RegNum || "-"}</span>
            </div>
            ${buildItemBoxHtml(grp)}
            ${buildPriceBlockHtml(grp)}
            <div class="text-[11px] text-slate-600 pt-1.5 border-t border-slate-100 space-y-1 break-words">
                <div>CashNum: <strong class="text-slate-900">${grp.CashNum || "-"}</strong> ${grp.CashName ? `<span class="font-semibold text-indigo-700">${grp.CashName}</span>` : ""}</div>
                ${(authId || authName) ? `
                <div>AuthID: <strong class="text-slate-900">${authId || "-"}</strong> ${authName ? `<span class="font-semibold text-indigo-700">${authName}</span>` : ""}</div>
                ` : `<div class="text-slate-400">AuthID: -</div>`}
                <div>Remarks: <strong class="text-slate-900">${grp.Remarks_Kasir || "Belum diisi kasir"}</strong></div>
                <div>Status SPV: <strong class="text-slate-900">${spvStatus}</strong>${noSpvNeeded ? "" : `${spvNote ? ` • <span>${spvNote}</span>` : ""} • <span class="text-slate-500">${hasSig ? "Paraf tersimpan" : "Belum ada paraf"}</span>`}</div>
            </div>
            <div class="flex flex-wrap justify-end gap-1.5 pt-1">${buildActionButtonsHtml(grp)}</div>
        </div>
    `;
    }).join("");
}

function renderMasterUserTable() {
    const tbody = document.getElementById("master-user-tbody");
    if (!tbody) return;
    const ro = isReadOnlyAdminUser(currentUser);
    tbody.innerHTML = db.users.map((u, idx) => `
        <tr>
            <td class="py-2.5 px-3 font-bold text-slate-900">${u.User_ID}</td>
            <td class="py-2.5 px-3">${u.Nama_Lengkap}</td>
            <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">${u.Role}</span></td>
            <td class="py-2.5 px-3 font-mono">${ro ? "••••••" : u.PIN_Password}</td>
            <td class="py-2.5 px-3">${u.Status_Aktif}</td>
            <td class="py-2.5 px-3 text-right">
                ${ro
                    ? `<span class="text-[11px] text-slate-400 italic">Hanya Lihat</span>`
                    : `<button onclick="openUserModal(${idx})" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold">Edit</button>`
                }
            </td>
        </tr>
    `).join("");
}

function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("hidden");
}

function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
}

function openUploadModal() {
    document.getElementById("excel-file-input").value = "";
    document.getElementById("upload-progress-text").classList.add("hidden");
    document.getElementById("upload-input-area").classList.remove("hidden");
    document.getElementById("upload-result-area").classList.add("hidden");
    openModal("upload-modal");
}

function detectExcelHeaderRow(rowsMatrix) {
    const known = [
        "trxdate", "date", "counterdate", "trxnum", "parkedinvoicenumber",
        "sku", "cashnum", "cashiernameandid", "price", "amount", "discmanual", "payment"
    ];
    let bestRow = 0;
    let bestScore = -1;
    const limit = Math.min(rowsMatrix.length, 15);
    for (let r = 0; r < limit; r++) {
        const cells = rowsMatrix[r].map(c => String(c || "").toLowerCase().replace(/[^a-z0-9]/g, ""));
        const score = cells.filter(c => known.includes(c)).length;
        if (score > bestScore) {
            bestScore = score;
            bestRow = r;
        }
    }
    return bestScore > 0 ? bestRow : 0;
}

function parseExcelSheetRows(sheetName, ws) {
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    if (!matrix || matrix.length <= 1) return [];
    const headerIdx = detectExcelHeaderRow(matrix);
    const headers = matrix[headerIdx].map(h => String(h || "").trim());
    let currentGroupDate = "";
    const out = [];

    for (let r = headerIdx + 1; r < matrix.length; r++) {
        const rowVals = matrix[r];
        if (!rowVals.some(v => String(v || "").trim() !== "")) continue;

        const joined = rowVals.join(" ");
        const dateMatch = joined.match(/Date\s*:\s*(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}|\d{4}[\/-]\d{1,2}[\/-]\d{1,2})/i);
        const totalForDateMatch = joined.match(/Total\s+For\s+(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}|\d{4}[\/-]\d{1,2}[\/-]\d{1,2})/i);
        if (dateMatch) {
            currentGroupDate = normalizeDateIso(dateMatch[1]);
        } else if (totalForDateMatch) {
            currentGroupDate = normalizeDateIso(totalForDateMatch[1]);
        }

        const lowerJoined = joined.toLowerCase();
        if (
            lowerJoined.includes("total for") ||
            lowerJoined.includes("grand total") ||
            /^page\s+\d+\s+of\s+\d+/i.test(lowerJoined.trim()) ||
            lowerJoined.includes("storecode-counter no") ||
            /^date\s*:/i.test(lowerJoined.trim())
        ) {
            continue;
        }

        const obj = {};
        headers.forEach((h, c) => {
            if (h) obj[h] = rowVals[c];
        });

        if (!normalizeDateIso(pickField(obj, ["TrxDate", "Date", "CounterDate"])) && currentGroupDate) {
            obj.TrxDate = currentGroupDate;
        }

        out.push(normalizeServerRow(sheetName, obj, r));
    }
    return out;
}

async function submitExcelUpload() {
    const fileInput = document.getElementById("excel-file-input");
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
        alert("Pilih file Excel (.xlsx) terlebih dahulu.");
        return;
    }

    const progressEl = document.getElementById("upload-progress-text");
    const submitBtn = document.getElementById("btn-submit-upload");
    progressEl.textContent = "Membaca file Excel...";
    progressEl.classList.remove("hidden");
    submitBtn.disabled = true;

    try {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array", cellDates: false });
        const sheetsPayload = {};
        let localAdded = 0;

        TRANSACTION_SHEETS.forEach(sName => {
            const ws = wb.Sheets[sName];
            if (!ws) return;
            const parsedRows = parseExcelSheetRows(sName, ws);
            if (parsedRows.length > 0) {
                sheetsPayload[sName] = parsedRows;
                db.sheets[sName] = (db.sheets[sName] || []).concat(parsedRows);
                localAdded += parsedRows.length;
            }
        });

        saveDb();
        updateLatestDataDateBadge();

        let finalAdded = localAdded;
        let finalRejected = 0;
        let uploadSuccess = true;
        let popupMessage = `File <strong>${file.name}</strong> selesai diproses ke Google Sheets.`;
        const perSheetSummary = {};

        Object.keys(sheetsPayload).forEach(sName => {
            perSheetSummary[sName] = { added: sheetsPayload[sName].length, rejectedDuplicate: 0 };
        });

        const gasUrl = getGasUrl();
        if (!isSimulationMode() && gasUrl) {
            finalAdded = 0;
            finalRejected = 0;
            const BATCH_SIZE = 150;

            for (const [sName, rowsList] of Object.entries(sheetsPayload)) {
                perSheetSummary[sName] = { added: 0, rejectedDuplicate: 0 };
                for (let start = 0; start < rowsList.length; start += BATCH_SIZE) {
                    const end = Math.min(start + BATCH_SIZE, rowsList.length);
                    progressEl.textContent = `Mengirim ${sName} (${end}/${rowsList.length} baris)...`;
                    const chunk = rowsList.slice(start, end);
                    const res = await callGasApi({
                        action: "uploadDailyExcel",
                        sheets: { [sName]: chunk }
                    });
                    if (!res.ok) {
                        uploadSuccess = false;
                        popupMessage = `Upload file <strong>${file.name}</strong> gagal pada sheet <strong>${sName}</strong> (${res.error || "Terjadi kesalahan koneksi"}).`;
                        break;
                    }
                    if (res.data && res.data.perSheet && res.data.perSheet[sName]) {
                        const a = Number(res.data.perSheet[sName].added || 0);
                        const rj = Number(res.data.perSheet[sName].rejectedDuplicate || 0);
                        perSheetSummary[sName].added += a;
                        perSheetSummary[sName].rejectedDuplicate += rj;
                        finalAdded += a;
                        finalRejected += rj;
                    }
                }
                if (!uploadSuccess) break;
            }

            if (uploadSuccess) {
                await refreshAllData(false);
            }
        } else {
            popupMessage = `File <strong>${file.name}</strong> selesai diproses (Mode Simulasi Lokal).`;
            renderTabs();
            renderSheetView();
        }

        const listHtml = Object.entries(perSheetSummary).map(([sName, info]) => `
            <div class="p-3 flex flex-wrap items-center justify-between gap-2">
                <span class="font-bold text-slate-800">${sName}</span>
                <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">Added: ${info.added}</span>
                    <span class="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">Rejected Duplicate: ${info.rejectedDuplicate}</span>
                </div>
            </div>
        `).join("");

        document.getElementById("upload-summary-msg").innerHTML = popupMessage;
        document.getElementById("upload-totals-banner").innerHTML = `
            <span>Total Masuk: +${finalAdded} baris</span>
            <span>Total Duplikat Ditolak: ${finalRejected} baris</span>
        `;
        document.getElementById("upload-per-sheet-list").innerHTML = listHtml || `<div class="p-3 text-slate-500">Tidak ada baris baru pada sheet yang dipilih.</div>`;
        document.getElementById("upload-input-area").classList.add("hidden");
        document.getElementById("upload-result-area").classList.remove("hidden");
    } catch (err) {
        alert("Gagal membaca file Excel: " + (err.message || err));
    } finally {
        submitBtn.disabled = false;
        progressEl.classList.add("hidden");
    }
}

function onRemarksTemplateChange() {
    const sel = document.getElementById("remarks-template-select");
    const textarea = document.getElementById("remarks-input");
    if (!sel || !textarea) return;
    const val = sel.value;
    if (val === "__MANUAL__") {
        textarea.focus();
        return;
    }
    if (val) {
        textarea.value = val;
        textarea.focus();
    }
}

function clearRemarksText() {
    const sel = document.getElementById("remarks-template-select");
    const textarea = document.getElementById("remarks-input");
    if (sel) sel.value = "__MANUAL__";
    if (textarea) {
        textarea.value = "";
        textarea.focus();
    }
}

function parseRowIndices(rowIndexOrCsv) {
    return String(rowIndexOrCsv || "")
        .split(",")
        .map(s => Number(s.trim()))
        .filter(n => n > 0);
}

function openRemarksModal(sheetName, rowIndexOrCsv) {
    const indices = parseRowIndices(rowIndexOrCsv);
    const rows = (db.sheets[sheetName] || []).filter(r => indices.includes(Number(r._rowIndex)));
    if (!rows.length) return;
    const primary = rows[0];
    const totalGroupNet = rows.reduce((acc, item) => acc + toNum(item.NetAmount), 0);
    activeRemarksCtx = { sheetName, rows };

    const skuSummary = rows.length > 1 ? `${rows.length} SKU (${rows.map(x => x.SKU || "-").join(", ")})` : (primary.SKU || "-");
    document.getElementById("remarks-trx-info").innerHTML = `
        <div><strong>Sheet:</strong> ${sheetName} • <strong>No Trx / Jam:</strong> ${primary.TRXNUM || primary.TrxTime || "-"}</div>
        <div><strong>SKU:</strong> ${skuSummary} • <strong>Total Net:</strong> ${formatRupiah(totalGroupNet)}</div>
    `;

    const existingRemarks = String(primary.Remarks_Kasir || "").trim();
    const templates = REMARKS_TEMPLATES[sheetName] || [];
    const sel = document.getElementById("remarks-template-select");
    if (sel) {
        let optsHtml = `<option value="__MANUAL__">-- Tulis Manual / Bebas --</option>`;
        optsHtml += templates.map(t => `<option value="${t.replace(/"/g, "&quot;")}">${t}</option>`).join("");
        sel.innerHTML = optsHtml;
        if (existingRemarks && templates.includes(existingRemarks)) {
            sel.value = existingRemarks;
        } else {
            sel.value = "__MANUAL__";
        }
    }

    const textarea = document.getElementById("remarks-input");
    if (textarea) {
        textarea.value = existingRemarks;
    }
    openModal("remarks-modal");
}

async function submitRemarks() {
    if (isReadOnlyAdminUser(currentUser)) return;
    if (!activeRemarksCtx) return;
    const { sheetName, rows } = activeRemarksCtx;
    const remarks = document.getElementById("remarks-input").value.trim();
    const nowStr = new Date().toISOString().replace("T", " ").slice(0, 19);

    rows.forEach(r => {
        r.Remarks_Kasir = remarks;
        r.Waktu_Remarks_Kasir = nowStr;
    });
    saveDb();
    renderSheetView(false);
    closeModal("remarks-modal");

    for (const r of rows) {
        await callGasApi({
            action: "saveRemarks",
            sheetName,
            rowIndex: r._rowIndex,
            remarks
        });
    }
}

function openSpvModal(sheetName, rowIndexOrCsv, isUpdateMode = false) {
    const indices = parseRowIndices(rowIndexOrCsv);
    const rows = (db.sheets[sheetName] || []).filter(r => indices.includes(Number(r._rowIndex)));
    if (!rows.length) return;
    const primary = rows[0];
    const currentStatus = String(primary.Status_Verifikasi_SPV || "PENDING").toUpperCase();
    const isUpdate = Boolean(isUpdateMode) || currentStatus === "APPROVED" || currentStatus === "REJECTED";
    const existingSig = String(primary.Paraf_TTD_Digital_SPV || "").trim();

    activeSpvCtx = { sheetName, rows, isUpdate, existingSig };

    const titleEl = document.getElementById("spv-modal-title");
    if (titleEl) {
        titleEl.textContent = isUpdate ? "Update Verifikasi & Paraf SPV" : "Verifikasi & Paraf Digital SPV";
    }
    const submitBtn = document.getElementById("btn-submit-spv");
    if (submitBtn) {
        submitBtn.textContent = isUpdate ? "Update Verifikasi" : "Simpan Verifikasi";
    }
    const sigLabel = document.getElementById("spv-sig-label");
    if (sigLabel) {
        sigLabel.textContent = isUpdate && existingSig ? "Paraf TTD Baru (Opsional)" : "Paraf TTD Digital";
    }

    const sigWrap = document.getElementById("spv-existing-sig-wrap");
    const sigImg = document.getElementById("spv-existing-sig-img");
    if (sigWrap && sigImg) {
        if (isUpdate && existingSig && (existingSig.startsWith("data:image") || existingSig.startsWith("http"))) {
            sigImg.src = existingSig;
            sigWrap.classList.remove("hidden");
        } else {
            sigImg.src = "";
            sigWrap.classList.add("hidden");
        }
    }

    document.getElementById("spv-trx-info").innerHTML = `
        <div><strong>Sheet:</strong> ${sheetName} • <strong>No Trx / Jam:</strong> ${primary.TRXNUM || primary.TrxTime || "-"} (${rows.length} SKU)</div>
        <div><strong>Remarks Kasir:</strong> ${primary.Remarks_Kasir || "-"}</div>
        ${isUpdate && primary.SPV_Verifikator_Nama ? `<div><strong>Verifikasi Sebelumnya:</strong> ${currentStatus} oleh ${primary.SPV_Verifikator_Nama} (${primary.Waktu_Verifikasi_SPV || "-"})</div>` : ""}
    `;
    document.getElementById("spv-status-select").value = currentStatus === "REJECTED" ? "REJECTED" : "APPROVED";
    document.getElementById("spv-note-input").value = primary.Catatan_SPV || "";
    clearSignatureCanvas();
    const initialSig = (isUpdate && existingSig && existingSig.startsWith("data:image"))
        ? existingSig
        : getSavedSpvSignature();
    if (initialSig) {
        drawSignatureToCanvas(document.getElementById("signature-canvas"), initialSig);
    }
    openModal("spv-modal");
}


function getSpvSavedSignatureKey() {
    const uid = currentUser ? normalizeIdToken(currentUser.User_ID || currentUser.AuthID || currentUser.Nama_Lengkap) : "";
    return uid ? `mds312_spv_saved_paraf_${uid}` : "";
}

function getSavedSpvSignature() {
    const key = getSpvSavedSignatureKey();
    if (key) {
        try {
            const localSig = localStorage.getItem(key);
            if (localSig && localSig.startsWith("data:image")) return localSig;
        } catch (_) {}
    }
    // Fallback: cari paraf terakhir dari riwayat verifikasi SPV ini di data sheets (lintas perangkat)
    if (currentUser && db && db.sheets) {
        const myId = normalizeIdToken(currentUser.User_ID).toLowerCase();
        const myName = String(currentUser.Nama_Lengkap || "").trim().toLowerCase();
        let latestSig = "";
        let latestTime = "";
        Object.keys(db.sheets).forEach(sName => {
            const rows = db.sheets[sName];
            if (!Array.isArray(rows)) return;
            rows.forEach(r => {
                const sig = String(r.Paraf_TTD_Digital_SPV || "").trim();
                if (!sig.startsWith("data:image")) return;
                const rId = normalizeIdToken(r.SPV_Verifikator_ID).toLowerCase();
                const rName = String(r.SPV_Verifikator_Nama || "").trim().toLowerCase();
                const isMatch = (myId && rId === myId) || (myName && rName === myName);
                if (isMatch) {
                    const t = String(r.Waktu_Verifikasi_SPV || "");
                    if (!latestSig || t >= latestTime) {
                        latestSig = sig;
                        latestTime = t;
                    }
                }
            });
        });
        if (latestSig) {
            if (key) {
                try { localStorage.setItem(key, latestSig); } catch (_) {}
            }
            return latestSig;
        }
    }
    return "";
}

function saveSavedSpvSignature(dataUrl) {
    if (!dataUrl || !String(dataUrl).startsWith("data:image")) return;
    const key = getSpvSavedSignatureKey();
    if (key) {
        try { localStorage.setItem(key, dataUrl); } catch (_) {}
    }
}

function drawSignatureToCanvas(canvas, dataUrl) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!dataUrl || !String(dataUrl).startsWith("data:image")) return;
    const img = new Image();
    img.onload = function () {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = dataUrl;
}

function clearSignatureCanvas() {
    const canvas = document.getElementById("signature-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function initSignatureEvents() {
    const canvas = document.getElementById("signature-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0f172a";

    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const src = e.touches ? e.touches[0] : e;
        return {
            x: (src.clientX - rect.left) * (canvas.width / rect.width),
            y: (src.clientY - rect.top) * (canvas.height / rect.height)
        };
    };

    const start = (e) => {
        isDrawingSig = true;
        const p = getPos(e);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
    };
    const move = (e) => {
        if (!isDrawingSig) return;
        e.preventDefault();
        const p = getPos(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    };
    const end = () => {
        isDrawingSig = false;
    };

    canvas.addEventListener("mousedown", start);
    canvas.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    canvas.addEventListener("touchstart", start, { passive: false });
    canvas.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", end);
}

async function submitVerification() {
    if (isReadOnlyAdminUser(currentUser)) return;
    if (!activeSpvCtx) return;
    const { sheetName, rows, isUpdate, existingSig } = activeSpvCtx;
    const status = document.getElementById("spv-status-select").value;
    const catatanSpv = document.getElementById("spv-note-input").value.trim();
    const canvas = document.getElementById("signature-canvas");
    const blankCanvas = isCanvasBlank(canvas);

    if (blankCanvas && !(isUpdate && existingSig)) {
        alert("Silakan bubuhkan paraf tanda tangan digital SPV terlebih dahulu sebelum menyimpan.");
        return;
    }

    const signatureBase64 = blankCanvas ? existingSig : canvas.toDataURL("image/png");
    if (signatureBase64 && signatureBase64.startsWith("data:image")) {
        saveSavedSpvSignature(signatureBase64);
    }
    const nowStr = new Date().toISOString().replace("T", " ").slice(0, 19);

    rows.forEach(r => {
        r.Status_Verifikasi_SPV = status;
        r.Catatan_SPV = catatanSpv;
        r.SPV_Verifikator_ID = currentUser.User_ID;
        r.SPV_Verifikator_Nama = currentUser.Nama_Lengkap;
        r.Paraf_TTD_Digital_SPV = signatureBase64;
        r.Waktu_Verifikasi_SPV = nowStr;
    });

    saveDb();
    renderSheetView(false);
    closeModal("spv-modal");

    for (const r of rows) {
        await callGasApi({
            action: "saveVerification",
            sheetName,
            rowIndex: r._rowIndex,
            status,
            catatanSpv,
            spvId: currentUser.User_ID,
            spvName: currentUser.Nama_Lengkap,
            signatureBase64
        });
    }
}

function toggleAllDeleteSheets(checked) {
    document.querySelectorAll(".del-sheet-cb").forEach(cb => {
        cb.checked = Boolean(checked);
    });
}

function openDeleteRangeModal() {
    const box = document.getElementById("delete-sheet-checkboxes");
    box.innerHTML = TRANSACTION_SHEETS.map(s => `
        <label class="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" class="del-sheet-cb" value="${s}" checked />
            <span class="truncate">${s}</span>
        </label>
    `).join("");
    const prog = document.getElementById("delete-progress-text");
    if (prog) {
        prog.textContent = "";
        prog.classList.add("hidden");
    }
    const inputArea = document.getElementById("delete-input-area");
    const resultArea = document.getElementById("delete-result-area");
    if (inputArea) inputArea.classList.remove("hidden");
    if (resultArea) resultArea.classList.add("hidden");
    const submitBtn = document.getElementById("btn-submit-delete");
    const cancelBtn = document.getElementById("btn-cancel-delete");
    if (submitBtn) submitBtn.disabled = false;
    if (cancelBtn) cancelBtn.disabled = false;
    openModal("delete-range-modal");
}

async function submitDeleteByDateRange() {
    if (isReadOnlyAdminUser(currentUser)) return;
    const startDate = document.getElementById("delete-start-date").value;
    const endDate = document.getElementById("delete-end-date").value;
    const sheets = Array.from(document.querySelectorAll(".del-sheet-cb:checked")).map(cb => cb.value);

    if (!startDate || !endDate || !sheets.length) {
        alert("Pilih rentang tanggal dan minimal satu sheet.");
        return;
    }
    if (startDate > endDate) {
        alert("Tanggal Mulai tidak boleh lebih besar dari Tanggal Akhir.");
        return;
    }

    const prog = document.getElementById("delete-progress-text");
    const submitBtn = document.getElementById("btn-submit-delete");
    const cancelBtn = document.getElementById("btn-cancel-delete");
    if (submitBtn) submitBtn.disabled = true;
    if (cancelBtn) cancelBtn.disabled = true;

    let totalDeleted = 0;
    const perSheet = {};
    let deleteOk = true;
    let errorDetail = "";

    const gasUrl = getGasUrl();
    if (!isSimulationMode() && gasUrl) {
        for (let i = 0; i < sheets.length; i++) {
            const sName = sheets[i];
            if (prog) {
                prog.textContent = `Menghapus data pada ${sName} (${i + 1}/${sheets.length})...`;
                prog.classList.remove("hidden");
            }
            const res = await callGasApi({
                action: "deleteByDateRange",
                sheets: [sName],
                startDate,
                endDate
            });
            if (!res.ok) {
                deleteOk = false;
                errorDetail = `Gagal pada sheet ${sName}: ${res.error || "Terjadi kesalahan koneksi"}`;
                break;
            }
            const deletedCount = Number((res.data && res.data.perSheet && res.data.perSheet[sName]) || (res.data && res.data.totalDeleted) || 0);
            perSheet[sName] = deletedCount;
            totalDeleted += deletedCount;
        }

        if (prog) {
            prog.textContent = "Menyegarkan data terbaru dari Google Sheets...";
        }
        await refreshAllData(false);
    } else {
        sheets.forEach(sName => {
            const before = (db.sheets[sName] || []).length;
            db.sheets[sName] = (db.sheets[sName] || []).filter(r => {
                const d = normalizeDateIso(r.TrxDate);
                return !(d && d >= startDate && d <= endDate);
            });
            const deletedCount = before - db.sheets[sName].length;
            perSheet[sName] = deletedCount;
            totalDeleted += deletedCount;
        });
        saveDb();
        updateLatestDataDateBadge();
        renderTabs();
        renderSheetView();
    }

    if (submitBtn) submitBtn.disabled = false;
    if (cancelBtn) cancelBtn.disabled = false;
    if (prog) prog.classList.add("hidden");

    const summaryMsg = document.getElementById("delete-summary-msg");
    const totalsBanner = document.getElementById("delete-totals-banner");
    const listEl = document.getElementById("delete-per-sheet-list");

    if (summaryMsg) {
        summaryMsg.innerHTML = deleteOk
            ? `Penghapusan data rentang <strong>${startDate}</strong> s/d <strong>${endDate}</strong> selesai diproses.`
            : `<span class="text-rose-700">Proses penghapusan terhenti. ${errorDetail}</span>`;
    }
    if (totalsBanner) {
        totalsBanner.innerHTML = `
            <span>Status: ${deleteOk ? "Berhasil" : "Gagal / Sebagian"}</span>
            <span class="text-rose-700">Total Dihapus: ${totalDeleted} baris</span>
        `;
    }
    if (listEl) {
        listEl.innerHTML = Object.entries(perSheet).map(([sName, cnt]) => `
            <div class="p-2.5 flex items-center justify-between">
                <span class="font-bold text-slate-800">${sName}</span>
                <span class="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">Terhapus: ${cnt}</span>
            </div>
        `).join("") || `<div class="p-3 text-slate-500">Belum ada sheet yang diproses.</div>`;
    }

    const inputArea = document.getElementById("delete-input-area");
    const resultArea = document.getElementById("delete-result-area");
    if (inputArea) inputArea.classList.add("hidden");
    if (resultArea) resultArea.classList.remove("hidden");
}

function openUserModal(idx = -1) {
    const u = idx >= 0 ? db.users[idx] : null;
    document.getElementById("mu-userid").value = u ? u.User_ID : "";
    document.getElementById("mu-nama").value = u ? u.Nama_Lengkap : "";
    populateRoleSelect(u ? u.Role : "STORE - CASHIER");
    document.getElementById("mu-pin").value = u ? u.PIN_Password : "123456";
    document.getElementById("mu-status").value = u ? u.Status_Aktif : "AKTIF";
    openModal("user-modal");
}

async function submitSaveUser() {
    if (isReadOnlyAdminUser(currentUser)) return;
    const userId = normalizeIdToken(document.getElementById("mu-userid").value);
    const nama = document.getElementById("mu-nama").value.trim();
    const role = normalizeRoleName(document.getElementById("mu-role").value);
    const pin = normalizeIdToken(document.getElementById("mu-pin").value) || "123456";
    const status = document.getElementById("mu-status").value;

    if (!userId || !nama) {
        alert("User ID dan Nama Lengkap wajib diisi.");
        return;
    }

    const existingIdx = db.users.findIndex(u => normalizeIdToken(u.User_ID).toLowerCase() === userId.toLowerCase());
    const record = { User_ID: userId, Nama_Lengkap: nama, Role: role, PIN_Password: pin, Status_Aktif: status };
    if (existingIdx >= 0) db.users[existingIdx] = record;
    else db.users.push(record);

    saveDb();
    renderTabs();
    renderMasterUserTable();
    closeModal("user-modal");

    await callGasApi({
        action: "saveUser",
        userId,
        nama,
        role,
        pin,
        status
    });
}

function openChangePinModal() {
    document.getElementById("new-pin-input").value = "";
    openModal("change-pin-modal");
}

async function submitChangePin() {
    const newPin = normalizeIdToken(document.getElementById("new-pin-input").value);
    if (!newPin || !currentUser) return;
    currentUser.PIN_Password = newPin;
    localStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
    const target = db.users.find(u => normalizeIdToken(u.User_ID).toLowerCase() === normalizeIdToken(currentUser.User_ID).toLowerCase());
    if (target) target.PIN_Password = newPin;
    saveDb();
    closeModal("change-pin-modal");

    await callGasApi({
        action: "saveUser",
        userId: currentUser.User_ID,
        nama: currentUser.Nama_Lengkap,
        role: currentUser.Role,
        pin: newPin,
        status: currentUser.Status_Aktif || "AKTIF"
    });
}

function openSettingsModal() {
    document.getElementById("settings-gas-url").value = getGasUrl();
    document.getElementById("settings-sim-mode").checked = isSimulationMode();
    openModal("settings-modal");
}

async function saveSettings() {
    const url = document.getElementById("settings-gas-url").value.trim();
    const sim = document.getElementById("settings-sim-mode").checked;
    localStorage.setItem(GAS_URL_KEY, url);
    localStorage.setItem(SIM_MODE_KEY, sim ? "1" : "0");
    closeModal("settings-modal");
    await refreshAllData(true);
}

function exportAllToExcel() {
    const wb = XLSX.utils.book_new();
    TRANSACTION_SHEETS.forEach(sName => {
        const rows = db.sheets[sName] || [];
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, sName.slice(0, 31));
    });
    XLSX.writeFile(wb, "Audit_Kasir_MDS_312_Export.xlsx");
}

window.addEventListener("DOMContentLoaded", async () => {
    try {
        if (!document.querySelector("link[rel~='icon']")) {
            const link = document.createElement("link");
            link.rel = "icon";
            link.type = "image/png";
            link.href = "./icon-192.png";
            document.head.appendChild(link);
        }
    } catch (_) {}
    loadDbFromStorage();
    initSignatureEvents();
    initBulkSignatureEvents();
    if (isSimulationMode()) {
        updateConnectionBadge("Simulasi Lokal", "amber");
    }
    const settingsBtnInit = document.getElementById("btn-settings");
    if (settingsBtnInit) settingsBtnInit.classList.add("hidden");
    const savedSession = localStorage.getItem(SESSION_KEY);
    if (savedSession) {
        try {
            currentUser = JSON.parse(savedSession);
            applyRoleView();
            renderTabs();
            renderSheetView();
        } catch (_) {}
    }
    await refreshAllData(true);
});

// =====================================================
// PWA INSTALL & SERVICE WORKER REGISTRATION
// =====================================================
let deferredPwaPrompt = null;

window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredPwaPrompt = e;
    const btn = document.getElementById("btn-install-pwa");
    if (btn) btn.classList.remove("hidden");
});

window.addEventListener("appinstalled", () => {
    deferredPwaPrompt = null;
    const btn = document.getElementById("btn-install-pwa");
    if (btn) btn.classList.add("hidden");
});

async function installPwaApp() {
    if (!deferredPwaPrompt) {
        alert("Gunakan menu browser (⋮ / Bagikan) lalu pilih 'Tambahkan ke Layar Utama' atau 'Install App'.");
        return;
    }
    deferredPwaPrompt.prompt();
    await deferredPwaPrompt.userChoice;
    deferredPwaPrompt = null;
    const btn = document.getElementById("btn-install-pwa");
    if (btn) btn.classList.add("hidden");
}

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
}

// =====================================================
// NOTIFIKASI APLIKASI (BROWSER / OS + IN-APP ALERT)
// =====================================================
const NOTIF_PREF_KEY = "MDS_312_NOTIF_ENABLED_V1";
const NOTIF_SEEN_KEY = "MDS_312_NOTIF_LAST_SIG_V1";

function isNotificationEnabled() {
    try {
        return localStorage.getItem(NOTIF_PREF_KEY) === "1";
    } catch (_) {
        return false;
    }
}

function setNotificationEnabled(val) {
    try {
        localStorage.setItem(NOTIF_PREF_KEY, val ? "1" : "0");
    } catch (_) {}
    updateNotifButtonLabel();
}

function updateNotifButtonLabel() {
    const btn = document.getElementById("btn-notif-pwa");
    if (!btn) return;
    if (!("Notification" in window)) {
        btn.textContent = "Notif: In-App";
        return;
    }
    if (Notification.permission === "granted" && isNotificationEnabled()) {
        btn.textContent = "Notif: Aktif";
        btn.className = "px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition";
    } else if (Notification.permission === "denied") {
        btn.textContent = "Notif: Diblokir";
        btn.className = "px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition";
    } else {
        btn.textContent = "Notif: Aktifkan";
        btn.className = "px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition";
    }
}

function showInAppToast(title, message) {
    let toast = document.getElementById("mds-inapp-toast");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "mds-inapp-toast";
        toast.className = "fixed bottom-4 right-4 z-50 max-w-sm w-full bg-slate-900 text-white rounded-2xl shadow-xl border border-slate-700 p-4 space-y-1 transition";
        document.body.appendChild(toast);
    }
    toast.innerHTML = `
        <div class="flex items-start justify-between gap-2">
            <div class="text-xs font-extrabold text-amber-300">${title}</div>
            <button onclick="document.getElementById('mds-inapp-toast')?.remove()" class="text-slate-400 hover:text-white text-xs font-bold">✕</button>
        </div>
        <div class="text-xs text-slate-100 leading-relaxed">${message}</div>
    `;
    toast.classList.remove("hidden");
    clearTimeout(window.__mdsToastTimer);
    window.__mdsToastTimer = setTimeout(() => {
        const el = document.getElementById("mds-inapp-toast");
        if (el) el.classList.add("hidden");
    }, 7000);
}

function computeUserNotificationSummary() {
    if (!currentUser) return null;
    const role = normalizeRoleName(currentUser.Role);
    const isFullAdmin = isFullAdminUser(currentUser);
    const isReadOnlyAdmin = isReadOnlyAdminUser(currentUser);
    const isSpv = !isFullAdmin && !isReadOnlyAdmin && isSpvVerifierRole(role);

    let pendingRemarksCount = 0;
    let readySpvCount = 0;
    let totalRows = 0;

    TRANSACTION_SHEETS.forEach(sheet => {
        const rows = getAccessibleRowsForSheet(sheet);
        totalRows += rows.length;
        rows.forEach(r => {
            const cat = getRowAuditCategory(r);
            if (cat === "PENDING_REMARKS") pendingRemarksCount++;
            else if (cat === "READY_SPV") readySpvCount++;
        });
    });

    if (isSpv) {
        return {
            title: "Audit Kasir MDS 312 • Verifikasi SPV",
            body: readySpvCount > 0
                ? `Ada ${readySpvCount} transaksi (AuthID Anda) siap diverifikasi/diparaf.`
                : `Tidak ada transaksi baru yang siap diverifikasi untuk ID ${currentUser.User_ID}.`,
            sig: `SPV|${currentUser.User_ID}|${readySpvCount}|${pendingRemarksCount}`
        };
    }

    if (isFullAdmin || isReadOnlyAdmin) {
        return {
            title: "Audit Kasir MDS 312 • Ringkasan Audit",
            body: `Pending Remarks: ${pendingRemarksCount} • Siap Verifikasi SPV: ${readySpvCount} (Total data: ${totalRows}).`,
            sig: `ADMIN|${currentUser.User_ID}|${pendingRemarksCount}|${readySpvCount}|${totalRows}`
        };
    }

    return {
        title: "Audit Kasir MDS 312 • Pengingat Remarks",
        body: pendingRemarksCount > 0
            ? `Ada ${pendingRemarksCount} transaksi terkait ID Anda yang belum diisi remarks.`
            : `Semua transaksi terkait ID Anda sudah memiliki remarks.`,
        sig: `USER|${currentUser.User_ID}|${pendingRemarksCount}|${readySpvCount}`
    };
}

async function sendSystemOrInAppNotification(summary, forceAlert = false) {
    if (!summary) return;
    updateNotifButtonLabel();

    let prevSig = "";
    try {
        prevSig = localStorage.getItem(NOTIF_SEEN_KEY) || "";
    } catch (_) {}

    const changed = summary.sig !== prevSig;
    try {
        localStorage.setItem(NOTIF_SEEN_KEY, summary.sig);
    } catch (_) {}

    if (!forceAlert && !changed) return;

    showInAppToast(summary.title, summary.body);

    if ("Notification" in window && Notification.permission === "granted" && isNotificationEnabled()) {
        try {
            if (navigator.serviceWorker && navigator.serviceWorker.ready) {
                const reg = await navigator.serviceWorker.ready;
                if (reg && typeof reg.showNotification === "function") {
                    await reg.showNotification(summary.title, {
                        body: summary.body,
                        icon: "./icon-192.png",
                        badge: "./icon-192.png",
                        tag: "mds-312-audit-notif"
                    });
                    return;
                }
            }
            new Notification(summary.title, {
                body: summary.body,
                icon: "./icon-192.png"
            });
        } catch (_) {}
    }
}

async function toggleOrTriggerNotifications() {
    if (!currentUser) {
        showInAppToast("Info Notifikasi", "Silakan login terlebih dahulu untuk mengecek notifikasi tugas Anda.");
        return;
    }

    if (!("Notification" in window)) {
        const summary = computeUserNotificationSummary();
        await sendSystemOrInAppNotification(summary, true);
        return;
    }

    if (Notification.permission === "default") {
        const perm = await Notification.requestPermission();
        if (perm === "granted") {
            setNotificationEnabled(true);
            const summary = computeUserNotificationSummary();
            await sendSystemOrInAppNotification(summary, true);
            return;
        }
    }

    if (Notification.permission === "granted") {
        const nextState = !isNotificationEnabled();
        setNotificationEnabled(nextState);
        const summary = computeUserNotificationSummary();
        if (nextState) {
            await sendSystemOrInAppNotification(summary, true);
        } else {
            showInAppToast("Notifikasi Perangkat Dinonaktifkan", "Notifikasi pop-up di dalam aplikasi tetap tampil saat ada pembaruan.");
        }
        return;
    }

    const summary = computeUserNotificationSummary();
    await sendSystemOrInAppNotification(summary, true);
}

window.addEventListener("load", () => {
    updateNotifButtonLabel();
    setTimeout(() => {
        if (currentUser) {
            const summary = computeUserNotificationSummary();
            sendSystemOrInAppNotification(summary, false);
        }
    }, 1200);
});


// ============================================================
// VERIFIKASI MASSAL SPV (KHUSUS READY_SPV / SUDAH ISI REMARKS)
// ============================================================
let activeBulkSpvGroups = [];
let isDrawingBulkSig = false;

function getEligibleReadySpvGroups(sourceRows = null) {
    if (!currentUser || isReadOnlyAdminUser(currentUser)) return [];
    if (activeTab === "MASTER_USER" || activeTab === "REKAP_AKTIVITAS") return [];
    const isFullAdmin = isFullAdminUser(currentUser);
    const role = normalizeRoleName(currentUser.Role);
    const isSpv = !isFullAdmin && isSpvVerifierRole(role);
    if (!isFullAdmin && !isSpv) return [];

    const rows = Array.isArray(sourceRows) ? sourceRows : getAccessibleRowsForSheet(activeTab);
    const readyRows = rows.filter(r => getRowAuditCategory(r, activeTab) === "READY_SPV");
    const groups = groupRowsForDisplay(activeTab, readyRows);

    return groups.filter(grp => {
        if (!canUserVerifyGroup(grp)) return false;
        if (getRowAuditCategory(grp, activeTab) !== "READY_SPV") return false;
        return Boolean(String(grp.Remarks_Kasir || "").trim());
    });
}

function updateBulkSpvToolbar(filteredRows = null) {
    const bar = document.getElementById("spv-bulk-bar");
    const countEl = document.getElementById("spv-bulk-ready-count");
    const btnEl = document.getElementById("btn-open-bulk-spv");
    if (!bar || !countEl) return;

    if (!currentUser || isReadOnlyAdminUser(currentUser)) {
        bar.classList.add("hidden");
        return;
    }
    const isFullAdmin = isFullAdminUser(currentUser);
    const isSpv = !isFullAdmin && isSpvVerifierRole(normalizeRoleName(currentUser.Role));
    if (!isFullAdmin && !isSpv) {
        bar.classList.add("hidden");
        return;
    }

    const eligibleGroups = getEligibleReadySpvGroups(filteredRows);
    if (!eligibleGroups.length) {
        bar.classList.add("hidden");
        return;
    }

    const totalSku = eligibleGroups.reduce((acc, g) => acc + (Array.isArray(g.items) ? g.items.length : 1), 0);
    countEl.textContent = `${eligibleGroups.length} transaksi (${totalSku} SKU)`;
    if (btnEl) {
        btnEl.textContent = `Verifikasi All (${eligibleGroups.length} Siap Verifikasi)`;
    }
    bar.classList.remove("hidden");
}

function escapeHtmlSafe(val) {
    return String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function openBulkSpvModal() {
    if (isReadOnlyAdminUser(currentUser)) return;
    const eligibleGroups = getEligibleReadySpvGroups();
    if (!eligibleGroups.length) {
        showInAppToast("Tidak Ada Transaksi Siap Verifikasi", "Belum ada transaksi berstatus READY_SPV (sudah diisi Remarks Kasir) untuk diverifikasi.");
        return;
    }

    activeBulkSpvGroups = eligibleGroups;
    const listEl = document.getElementById("bulk-spv-preview-list");
    const selectAllEl = document.getElementById("bulk-spv-select-all");
    const statusSel = document.getElementById("bulk-spv-status-select");
    const noteInp = document.getElementById("bulk-spv-note-input");
    const progEl = document.getElementById("bulk-spv-progress");

    if (selectAllEl) selectAllEl.checked = true;
    if (statusSel) statusSel.value = "APPROVED";
    if (noteInp) noteInp.value = "";
    if (progEl) {
        progEl.textContent = "";
        progEl.classList.add("hidden");
    }

    if (listEl) {
        listEl.innerHTML = eligibleGroups.map((grp, idx) => {
            const trxLabel = grp.TRXNUM || grp.TrxTime || "-";
            const dateLabel = `${grp.TrxDate || "-"} ${grp.TrxTime || ""}`.trim();
            const skuCount = Array.isArray(grp.items) ? grp.items.length : 1;
            const cashInfo = [grp.CashNum, grp.CashName].filter(Boolean).join(" - ") || "-";
            const authInfo = [getGroupAuthId(grp), grp.AuthName].filter(Boolean).join(" - ") || "-";
            const netVal = toNum(grp.totalNet || grp.totalAmount || grp.totalPrice);
            const netFormatted = netVal ? `Rp ${netVal.toLocaleString("id-ID")}` : "-";
            const remarks = escapeHtmlSafe(grp.Remarks_Kasir || "-");

            return `
                <label class="flex items-start gap-3 p-3 hover:bg-slate-50 cursor-pointer">
                    <input type="checkbox" checked data-bulk-idx="${idx}" onchange="updateBulkSpvSelectedInfo()"
                        class="bulk-spv-item-cb mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
                    <div class="flex-1 min-w-0 space-y-1">
                        <div class="flex flex-wrap items-center justify-between gap-1">
                            <span class="font-extrabold text-slate-900">${escapeHtmlSafe(trxLabel)} <span class="font-semibold text-slate-500">(${skuCount} SKU • ${escapeHtmlSafe(dateLabel)})</span></span>
                            <span class="font-bold text-indigo-700">${escapeHtmlSafe(netFormatted)}</span>
                        </div>
                        <div class="text-[11px] text-slate-500">
                            Kasir: <strong class="text-slate-700">${escapeHtmlSafe(cashInfo)}</strong> • AuthID: <strong class="text-slate-700">${escapeHtmlSafe(authInfo)}</strong>
                        </div>
                        <div class="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-slate-800">
                            <span class="text-[10px] font-extrabold uppercase text-amber-800 block">Remarks / Alasan Kasir:</span>
                            <span class="font-semibold">${remarks}</span>
                        </div>
                    </div>
                </label>
            `;
        }).join("");
    }

    updateBulkSpvSelectedInfo();
    clearBulkSignatureCanvas();
    const savedBulkSig = getSavedSpvSignature();
    if (savedBulkSig) {
        drawSignatureToCanvas(document.getElementById("bulk-signature-canvas"), savedBulkSig);
    }
    openModal("bulk-spv-modal");
}

function toggleAllBulkSpvItems(checked) {
    document.querySelectorAll(".bulk-spv-item-cb").forEach(cb => {
        cb.checked = Boolean(checked);
    });
    updateBulkSpvSelectedInfo();
}

function updateBulkSpvSelectedInfo() {
    const cbs = Array.from(document.querySelectorAll(".bulk-spv-item-cb"));
    const selected = cbs.filter(cb => cb.checked).map(cb => activeBulkSpvGroups[Number(cb.dataset.bulkIdx)]).filter(Boolean);
    const totalSku = selected.reduce((acc, g) => acc + (Array.isArray(g.items) ? g.items.length : 1), 0);

    const infoEl = document.getElementById("bulk-spv-selected-info");
    if (infoEl) {
        infoEl.textContent = `${selected.length} transaksi dipilih (${totalSku} SKU)`;
    }
    const selectAllEl = document.getElementById("bulk-spv-select-all");
    if (selectAllEl) {
        selectAllEl.checked = cbs.length > 0 && selected.length === cbs.length;
    }
    const submitBtn = document.getElementById("btn-submit-bulk-spv");
    if (submitBtn) {
        submitBtn.disabled = selected.length === 0;
        submitBtn.classList.toggle("opacity-50", selected.length === 0);
    }
}

function clearBulkSignatureCanvas() {
    const canvas = document.getElementById("bulk-signature-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function isCanvasBlank(canvas) {
    if (!canvas) return true;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] !== 0) return false;
    }
    return true;
}

function initBulkSignatureEvents() {
    const canvas = document.getElementById("bulk-signature-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0f172a";

    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const src = e.touches ? e.touches[0] : e;
        return {
            x: (src.clientX - rect.left) * (canvas.width / rect.width),
            y: (src.clientY - rect.top) * (canvas.height / rect.height)
        };
    };

    const start = (e) => {
        isDrawingBulkSig = true;
        const p = getPos(e);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
    };
    const move = (e) => {
        if (!isDrawingBulkSig) return;
        e.preventDefault();
        const p = getPos(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    };
    const end = () => {
        isDrawingBulkSig = false;
    };

    canvas.addEventListener("mousedown", start);
    canvas.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    canvas.addEventListener("touchstart", start, { passive: false });
    canvas.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", end);
}

async function submitBulkVerification() {
    if (isReadOnlyAdminUser(currentUser)) return;
    const selectedGroups = Array.from(document.querySelectorAll(".bulk-spv-item-cb:checked"))
        .map(cb => activeBulkSpvGroups[Number(cb.dataset.bulkIdx)])
        .filter(Boolean);

    if (!selectedGroups.length) {
        alert("Pilih minimal 1 transaksi siap verifikasi terlebih dahulu.");
        return;
    }

    const canvas = document.getElementById("bulk-signature-canvas");
    if (isCanvasBlank(canvas)) {
        alert("Silakan bubuhkan paraf tanda tangan digital SPV terlebih dahulu sebelum konfirmasi.");
        return;
    }

    const status = document.getElementById("bulk-spv-status-select").value;
    const catatanSpv = document.getElementById("bulk-spv-note-input").value.trim();
    const signatureBase64 = canvas.toDataURL("image/png");
    saveSavedSpvSignature(signatureBase64);
    const nowStr = new Date().toISOString().replace("T", " ").slice(0, 19);
    const sheetName = activeTab;

    const targetRows = [];
    selectedGroups.forEach(grp => {
        (grp.items || []).forEach(r => {
            if (r && String(r.Remarks_Kasir || "").trim()) {
                r.Status_Verifikasi_SPV = status;
                r.Catatan_SPV = catatanSpv;
                r.SPV_Verifikator_ID = currentUser.User_ID;
                r.SPV_Verifikator_Nama = currentUser.Nama_Lengkap;
                r.Paraf_TTD_Digital_SPV = signatureBase64;
                r.Waktu_Verifikasi_SPV = nowStr;
                targetRows.push(r);
            }
        });
    });

    saveDb();
    renderSheetView(false);

    const submitBtn = document.getElementById("btn-submit-bulk-spv");
    const cancelBtn = document.getElementById("btn-cancel-bulk-spv");
    const progEl = document.getElementById("bulk-spv-progress");
    if (submitBtn) submitBtn.disabled = true;
    if (cancelBtn) cancelBtn.disabled = true;
    if (progEl) {
        progEl.classList.remove("hidden");
        progEl.textContent = `Menyinkronkan ${targetRows.length} baris ke server...`;
    }

    try {
        for (let i = 0; i < targetRows.length; i++) {
            const r = targetRows[i];
            if (progEl) {
                progEl.textContent = `Menyinkronkan baris ${i + 1} dari ${targetRows.length} (${r.TRXNUM || r.SKU || "Item"})...`;
            }
            await callGasApi({
                action: "saveVerification",
                sheetName,
                rowIndex: r._rowIndex,
                status,
                catatanSpv,
                spvId: currentUser.User_ID,
                spvName: currentUser.Nama_Lengkap,
                signatureBase64
            });
        }
        closeModal("bulk-spv-modal");
        showInAppToast(
            "Verifikasi Massal SPV Berhasil",
            `${selectedGroups.length} transaksi (${targetRows.length} baris SKU) telah diperbarui menjadi ${status}.`
        );
    } catch (err) {
        console.error("Bulk verification sync error:", err);
        closeModal("bulk-spv-modal");
        showInAppToast(
            "Tersimpan Lokal (Cek Koneksi Server)",
            `Data lokal sudah di-update, namun sinkronisasi ke Google Apps Script mengalami gangguan: ${err.message || err}`
        );
    } finally {
        if (submitBtn) submitBtn.disabled = false;
        if (cancelBtn) cancelBtn.disabled = false;
    }
}


// ============================================================
// SIDEBAR NAVIGASI KIRI (TAMPIL / HIDE) - DESKTOP & MOBILE
// ============================================================
const SIDEBAR_STORAGE_KEY = "MDS_312_SIDEBAR_OPEN";
let _sidebarInitialized = false;

function getSavedSidebarDesktopState() {
    try {
        const val = localStorage.getItem(SIDEBAR_STORAGE_KEY);
        if (val === "false") return false;
        return true;
    } catch (_) {
        return true;
    }
}

function saveSidebarDesktopState(isOpen) {
    try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, isOpen ? "true" : "false");
    } catch (_) {}
}

function isDesktopViewport() {
    return window.innerWidth >= 1024;
}

function setSidebarOpen(isOpen, persist = true) {
    const sidebar = document.getElementById("app-sidebar");
    const overlay = document.getElementById("sidebar-overlay");
    const appView = document.getElementById("app-view");
    const toggleBtn = document.getElementById("sidebar-toggle-btn");
    if (!sidebar) return;

    const appVisible = appView && !appView.classList.contains("hidden");
    if (!appVisible) {
        sidebar.classList.remove("sidebar-open");
        if (overlay) overlay.classList.add("hidden");
        document.body.classList.remove("sidebar-desktop-open");
        if (toggleBtn) toggleBtn.classList.add("hidden");
        return;
    }

    if (toggleBtn) toggleBtn.classList.remove("hidden");

    if (isDesktopViewport()) {
        if (isOpen) {
            sidebar.classList.add("sidebar-open");
            document.body.classList.add("sidebar-desktop-open");
        } else {
            sidebar.classList.remove("sidebar-open");
            document.body.classList.remove("sidebar-desktop-open");
        }
        if (overlay) overlay.classList.add("hidden");
        if (persist) saveSidebarDesktopState(isOpen);
    } else {
        document.body.classList.remove("sidebar-desktop-open");
        if (isOpen) {
            sidebar.classList.add("sidebar-open");
            if (overlay) overlay.classList.remove("hidden");
        } else {
            sidebar.classList.remove("sidebar-open");
            if (overlay) overlay.classList.add("hidden");
        }
    }

    if (toggleBtn) {
        toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
        toggleBtn.title = isOpen ? "Sembunyikan menu" : "Tampilkan menu";
    }
}

function toggleSidebar() {
    const sidebar = document.getElementById("app-sidebar");
    if (!sidebar) return;
    const currentlyOpen = sidebar.classList.contains("sidebar-open");
    setSidebarOpen(!currentlyOpen, isDesktopViewport());
}

function injectSidebarStyles() {
    if (document.getElementById("sidebar-nav-styles")) return;
    const style = document.createElement("style");
    style.id = "sidebar-nav-styles";
    style.textContent = `
        #app-sidebar {
            position: fixed;
            top: 0;
            left: 0;
            bottom: 0;
            width: 260px;
            max-width: 85vw;
            background: #ffffff;
            border-right: 1px solid #e2e8f0;
            z-index: 50;
            display: flex;
            flex-direction: column;
            transform: translateX(-100%);
            transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
            box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.08);
        }
        #app-sidebar.sidebar-open {
            transform: translateX(0);
        }
        @media (min-width: 1024px) {
            #app-sidebar {
                top: var(--mds-header-h, 65px);
                box-shadow: none;
                z-index: 25;
            }
            body.sidebar-desktop-open #app-view {
                padding-left: calc(260px + 1.25rem) !important;
                max-width: 100% !important;
            }
            #app-view {
                transition: padding-left 0.25s cubic-bezier(0.4, 0, 0.2, 1);
            }
        }
        #sidebar-overlay {
            position: fixed;
            inset: 0;
            background: rgba(15, 23, 42, 0.45);
            z-index: 40;
            backdrop-filter: blur(2px);
        }
        #app-sidebar #sheet-tabs {
            display: flex !important;
            flex-direction: column !important;
            align-items: stretch !important;
            overflow-x: visible !important;
            overflow-y: auto !important;
            gap: 0.375rem !important;
            padding-bottom: 0.5rem !important;
        }
    `;
    document.head.appendChild(style);
}

function updateSidebarHeaderOffset() {
    const header = document.querySelector("header");
    if (header) {
        const h = header.getBoundingClientRect().height;
        if (h > 0) {
            document.documentElement.style.setProperty("--mds-header-h", Math.ceil(h) + "px");
        }
    }
}

function initSidebarNavigation() {
    if (_sidebarInitialized) return;
    const sheetTabs = document.getElementById("sheet-tabs");
    const appView = document.getElementById("app-view");
    if (!sheetTabs || !appView) return;
    _sidebarInitialized = true;

    injectSidebarStyles();

    // Buat backdrop overlay untuk mobile
    const overlay = document.createElement("div");
    overlay.id = "sidebar-overlay";
    overlay.className = "hidden";
    overlay.addEventListener("click", () => setSidebarOpen(false, false));
    document.body.appendChild(overlay);

    // Pindahkan #sheet-tabs ke dalam sidebar kiri
    const oldSection = sheetTabs.closest("section");
    const sidebar = document.createElement("aside");
    sidebar.id = "app-sidebar";
    sidebar.setAttribute("aria-label", "Menu Navigasi Audit");

    const sidebarHeader = document.createElement("div");
    sidebarHeader.className = "px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0";
    sidebarHeader.innerHTML = `
        <span class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Menu Audit</span>
        <button type="button" id="sidebar-close-btn"
            class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
            title="Sembunyikan menu" aria-label="Sembunyikan menu">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
        </button>
    `;

    const sidebarBody = document.createElement("div");
    sidebarBody.className = "flex-1 overflow-y-auto scrollbar-thin p-3";
    sidebarBody.appendChild(sheetTabs);

    sidebar.appendChild(sidebarHeader);
    sidebar.appendChild(sidebarBody);
    document.body.appendChild(sidebar);

    if (oldSection && oldSection.children.length === 0) {
        oldSection.remove();
    }

    const closeBtn = document.getElementById("sidebar-close-btn");
    if (closeBtn) closeBtn.addEventListener("click", () => setSidebarOpen(false, isDesktopViewport()));

    // Tambahkan tombol toggle (tampil/hide) di header sebelah kiri logo
    const headerLeft = document.querySelector("header > div > div.flex.items-center.gap-3") || document.querySelector("header > div > div:first-child");
    if (headerLeft && !document.getElementById("sidebar-toggle-btn")) {
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.id = "sidebar-toggle-btn";
        toggleBtn.className = "p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition shrink-0 flex items-center justify-center";
        toggleBtn.title = "Tampilkan / Sembunyikan menu";
        toggleBtn.setAttribute("aria-label", "Tampilkan atau sembunyikan menu");
        toggleBtn.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
        `;
        toggleBtn.addEventListener("click", toggleSidebar);
        headerLeft.insertBefore(toggleBtn, headerLeft.firstChild);
    }

    const syncState = () => {
        updateSidebarHeaderOffset();
        const isVisible = !appView.classList.contains("hidden");
        if (!isVisible) {
            setSidebarOpen(false, false);
        } else if (isDesktopViewport()) {
            setSidebarOpen(getSavedSidebarDesktopState(), false);
        } else {
            setSidebarOpen(false, false);
        }
    };

    syncState();

    // Pantau perubahan hidden/show pada #app-view (login -> dashboard)
    const observer = new MutationObserver(() => syncState());
    observer.observe(appView, { attributes: true, attributeFilter: ["class"] });

    // Pantau resize layar (desktop <-> mobile)
    let _wasDesktop = isDesktopViewport();
    window.addEventListener("resize", () => {
        updateSidebarHeaderOffset();
        const nowDesktop = isDesktopViewport();
        if (nowDesktop !== _wasDesktop) {
            _wasDesktop = nowDesktop;
            syncState();
        }
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSidebarNavigation);
} else {
    initSidebarNavigation();
}



// =========================================================================
// MOBILE REDESIGN (AUDIT MDS 312 — CLEAN SIDEBAR + 4-KPI + BOTTOM SHEET)
// =========================================================================
function getSidebarItemIcon(sheetName) {
    const cls = "w-4 h-4 shrink-0 opacity-80";
    const s = String(sheetName || "").toLowerCase();
    if (s.includes("unmatch")) return `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/></svg>`;
    if (s.includes("void")) return `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>`;
    if (s.includes("return")) return `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"/></svg>`;
    if (s.includes("disc")) return `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M7 7h.01M17 17h.01M7 17L17 7M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`;
    if (s.includes("price")) return `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>`;
    if (s.includes("item")) return `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>`;
    if (s.includes("parked")) return `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>`;
    if (s.includes("print")) return `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>`;
    return `<svg class="${cls}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>`;
}

function injectMobileRedesignStyles() {
    if (document.getElementById("mds-mobile-redesign-styles")) return;
    const style = document.createElement("style");
    style.id = "mds-mobile-redesign-styles";
    style.textContent = `
        /* Crisp desktop header alignment */
        @media (min-width: 1024px) {
            header > div {
                max-width: 100% !important;
                padding-left: 1.25rem !important;
                padding-right: 1.25rem !important;
                justify-content: space-between !important;
                align-items: center !important;
            }
            header > div > div:first-child {
                flex-shrink: 0;
            }
            header > div > div:last-child {
                justify-content: flex-end;
            }
        }
        /* Crisp numeric alignment */
        #kpi-cards-section .text-2xl,
        #kpi-total, #kpi-pending, #kpi-ready, #kpi-done {
            font-variant-numeric: tabular-nums;
        }
        /* Mobile-first compact layout matching Audit MDS 312 redesign */
        @media (max-width: 639px) {
            header > div {
                padding: 0.5rem 0.75rem !important;
                gap: 0.5rem !important;
                flex-wrap: nowrap !important;
            }
            header p,
            #sync-time-badge,
            #latest-date-badge,
            header a[href="rekap-aktivitas.html"],
            #btn-notif-pwa,
            #btn-install-pwa,
            #btn-settings,
            #user-info-box {
                display: none !important;
            }
            #connection-badge {
                width: 10px !important;
                height: 10px !important;
                padding: 0 !important;
                font-size: 0 !important;
                border-radius: 9999px !important;
                background-color: #10b981 !important;
                display: inline-block !important;
                flex-shrink: 0 !important;
            }
            #btn-refresh {
                padding: 0.45rem 0.6rem !important;
                font-size: 0.7rem !important;
                border-radius: 0.75rem !important;
                white-space: nowrap !important;
            }
            header h1 {
                font-size: 0.95rem !important;
                line-height: 1.2 !important;
                white-space: nowrap !important;
            }
            #app-view {
                padding: 0.75rem !important;
                padding-bottom: 5.5rem !important;
            }
            #app-view > section {
                margin-bottom: 0 !important;
            }
            /* Compact 4-column KPI row on mobile */
            #kpi-cards-section {
                display: grid !important;
                grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
                gap: 0.4rem !important;
            }
            #kpi-cards-section > div {
                padding: 0.6rem 0.35rem !important;
                border-radius: 0.85rem !important;
                text-align: center !important;
                cursor: pointer;
                transition: transform 0.12s ease, border-color 0.15s ease;
            }
            #kpi-cards-section > div:active {
                transform: scale(0.96);
            }
            #kpi-cards-section > div > div:first-child {
                font-size: 0.62rem !important;
                line-height: 1.1 !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
            }
            #kpi-cards-section > div > div:last-child,
            #kpi-total, #kpi-pending, #kpi-ready, #kpi-done {
                font-size: 1.15rem !important;
                line-height: 1.25 !important;
                margin-top: 0.15rem !important;
            }
            /* Sticky bottom Verifikasi All bar on mobile */
            #spv-bulk-bar:not(.hidden) {
                position: fixed !important;
                left: 0.75rem !important;
                right: 0.75rem !important;
                bottom: 0.75rem !important;
                z-index: 35 !important;
                border-radius: 1rem !important;
                box-shadow: 0 12px 28px -6px rgba(79, 70, 229, 0.35) !important;
                margin: 0 !important;
            }
            /* Bottom Sheet modal polish on mobile */
            .mds-modal-sheet {
                width: 100% !important;
                max-width: 100% !important;
                max-height: 92dvh !important;
                overflow-y: auto !important;
                position: relative;
                padding-top: 0.5rem;
            }
            .mds-modal-sheet::before {
                content: "";
                display: block;
                width: 38px;
                height: 4px;
                border-radius: 9999px;
                background: #cbd5e1;
                margin: 0.35rem auto 0.25rem auto;
            }
        }
    `;
    document.head.appendChild(style);
}

function enhanceSidebarFooter() {
    const sidebar = document.getElementById("app-sidebar");
    if (!sidebar || document.getElementById("mds-sidebar-footer")) return;
    const footer = document.createElement("div");
    footer.id = "mds-sidebar-footer";
    footer.className = "p-3 border-t border-slate-200 bg-slate-50/70 space-y-2 shrink-0";
    footer.innerHTML = `
        <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="setSidebarOpen(false,false); if(typeof openChangePinModal==='function') openChangePinModal();"
                class="px-2.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                Ubah PIN
            </button>
            <button type="button" onclick="setSidebarOpen(false,false); if(typeof logoutUser==='function') logoutUser();"
                class="px-2.5 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
                Keluar
            </button>
        </div>
    `;
    sidebar.appendChild(footer);
}

function wireTappableKpiCards() {
    const sec = document.getElementById("kpi-cards-section");
    const statusSel = document.getElementById("filter-status");
    if (!sec || !statusSel || sec.dataset.wired === "1") return;
    sec.dataset.wired = "1";
    const cards = sec.querySelectorAll(":scope > div");
    const map = ["ALL", "PENDING", "READY_SPV", "DONE"];
    cards.forEach((card, idx) => {
        if (!map[idx]) return;
        card.setAttribute("role", "button");
        card.setAttribute("tabindex", "0");
        card.title = "Ketuk untuk filter status";
        card.addEventListener("click", () => {
            const targetVal = map[idx];
            // Check if option exists in select
            const hasOpt = Array.from(statusSel.options).some(o => o.value === targetVal);
            if (hasOpt) {
                statusSel.value = targetVal;
            } else if (targetVal === "DONE" && Array.from(statusSel.options).some(o => o.value === "DONE_SPV")) {
                statusSel.value = "DONE_SPV";
            } else if (targetVal === "PENDING" && Array.from(statusSel.options).some(o => o.value === "PENDING_REMARKS")) {
                statusSel.value = "PENDING_REMARKS";
            }
            statusSel.dispatchEvent(new Event("change"));
            if (typeof renderSheetView === "function") renderSheetView(true);
        });
    });
}

function initMobileRedesign() {
    injectMobileRedesignStyles();
    enhanceSidebarFooter();
    wireTappableKpiCards();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(initMobileRedesign, 60));
} else {
    setTimeout(initMobileRedesign, 60);
}
