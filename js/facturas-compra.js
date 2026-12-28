// =========================================================================
// MÓDULO: FACTURAS DE COMPRA (CIRCUITO SECUENCIAL DE REVISIÓN + VISOR PDF)
// =========================================================================
const FC_STORAGE_KEY = 'solivent_facturas_compra_v1';
const FC_DELETED_KEY = 'solivent_facturas_compra_deleted_v1';
const FC_USERS_KEY = 'solivent_fc_users_v1';
const FC_DEFAULT_ROUTE_KEY = 'solivent_fc_default_route_v1';
const FC_ACTIVE_USER_KEY = 'solivent_fc_active_user_v1';
const FC_CONFIG_TS_KEY = 'solivent_fc_config_updated_at_v1';
const FC_MASTER_FILENAME = 'facturas_compra_maestro.json';
const FC_DOCS_SUBFOLDER = 'PDFs';

const FC_INITIAL_USERS = [
    { id: 'fc_u_eva', name: 'Eva', role: 'revisor' },
    { id: 'fc_u_jesus', name: 'Jesús', role: 'revisor' },
    { id: 'fc_u_jaume', name: 'Jaume', role: 'revisor' },
    { id: 'fc_u_toni', name: 'Toni', role: 'revisor' },
    { id: 'fc_u_salud', name: 'Salud', role: 'finalizador' }
];

const FC_INITIAL_ROUTE_IDS = ['fc_u_eva', 'fc_u_jesus', 'fc_u_jaume', 'fc_u_toni', 'fc_u_salud'];

let fcRootDirHandle = null;
let fcCurrentPage = 1;
let fcPageSize = 15;
let fcSortDesc = true;
let activeFcViewInvoiceId = null;
let activeFcViewPdfUrl = null;
let fcRouteEditorTargetInvoiceId = null;
let fcRouteEditorTempIds = [];

// Caché en memoria y marca de edición local para evitar que el archivo maestro del servidor pise cambios recién guardados
let fcUsersMemoryCache = null;
let fcDefaultRouteMemoryCache = null;
let fcLocalConfigDirty = false;

function getFcLocalConfigTimestamp() {
    return Number(localStorage.getItem(FC_CONFIG_TS_KEY) || 0);
}

function touchFcLocalConfigTimestamp(ts = Date.now()) {
    try {
        localStorage.setItem(FC_CONFIG_TS_KEY, String(ts));
    } catch (e) {}
    return ts;
}

// --- USUARIOS, ROLES Y RUTA POR DEFECTO ---
function getFcUsersList() {
    if (Array.isArray(fcUsersMemoryCache) && fcUsersMemoryCache.length > 0) {
        return fcUsersMemoryCache.map(u => ({ ...u }));
    }
    try {
        const raw = localStorage.getItem(FC_USERS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                fcUsersMemoryCache = parsed.map(u => ({ ...u }));
                return parsed.map(u => ({ ...u }));
            }
        }
    } catch (e) {}
    fcUsersMemoryCache = FC_INITIAL_USERS.map(u => ({ ...u }));
    try {
        localStorage.setItem(FC_USERS_KEY, JSON.stringify(fcUsersMemoryCache));
    } catch (e) {}
    return fcUsersMemoryCache.map(u => ({ ...u }));
}

function saveFcUsersList(users, markDirty = true) {
    const clean = (users || [])
        .filter(u => u && u.id && String(u.name || '').trim())
        .map(u => ({
            id: String(u.id),
            name: String(u.name).trim(),
            role: u.role === 'finalizador' ? 'finalizador' : 'revisor'
        }));
    if (clean.length === 0) return;

    fcUsersMemoryCache = clean.map(u => ({ ...u }));
    try {
        localStorage.setItem(FC_USERS_KEY, JSON.stringify(clean));
    } catch (e) {}
    if (markDirty) {
        fcLocalConfigDirty = true;
        touchFcLocalConfigTimestamp();
    }
    if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB(FC_USERS_KEY, clean);
}

function getFcDefaultRouteIds() {
    const users = getFcUsersList();
    const validIds = new Set(users.map(u => u.id));

    if (Array.isArray(fcDefaultRouteMemoryCache) && fcDefaultRouteMemoryCache.length > 0) {
        const filteredMem = fcDefaultRouteMemoryCache.filter(id => validIds.has(id));
        if (filteredMem.length > 0) return [...filteredMem];
    }

    try {
        const raw = localStorage.getItem(FC_DEFAULT_ROUTE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                const filtered = parsed.filter(id => validIds.has(id));
                if (filtered.length > 0) {
                    fcDefaultRouteMemoryCache = [...filtered];
                    return [...filtered];
                }
            }
        }
    } catch (e) {}

    const fallback = FC_INITIAL_ROUTE_IDS.filter(id => validIds.has(id));
    const resolved = fallback.length ? fallback : users.map(u => u.id);
    fcDefaultRouteMemoryCache = [...resolved];
    return [...resolved];
}

function saveFcDefaultRouteIds(routeIds, markDirty = true) {
    const users = getFcUsersList();
    const validIds = new Set(users.map(u => u.id));
    const cleanRoute = (routeIds || []).filter(id => validIds.has(id));
    if (cleanRoute.length === 0) return;

    fcDefaultRouteMemoryCache = [...cleanRoute];
    try {
        localStorage.setItem(FC_DEFAULT_ROUTE_KEY, JSON.stringify(cleanRoute));
    } catch (e) {}
    if (markDirty) {
        fcLocalConfigDirty = true;
        touchFcLocalConfigTimestamp();
    }
    if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB(FC_DEFAULT_ROUTE_KEY, cleanRoute);
}

// Recupera usuarios y ruta guardados en IndexedDB si localStorage se vació
async function hydrateFcConfigFromIDB() {
    try {
        const db = await openPartesDB();
        const readKey = (k) => new Promise(resolve => {
            const tx = db.transaction('files', 'readonly');
            const req = tx.objectStore('files').get('idb_mirror_' + k);
            req.onsuccess = () => resolve(req.result ? req.result.data : null);
            req.onerror = () => resolve(null);
        });

        const storedUsers = await readKey(FC_USERS_KEY);
        if (Array.isArray(storedUsers) && storedUsers.length > 0 && !localStorage.getItem(FC_USERS_KEY)) {
            saveFcUsersList(storedUsers, false);
        }

        const storedRoute = await readKey(FC_DEFAULT_ROUTE_KEY);
        if (Array.isArray(storedRoute) && storedRoute.length > 0 && !localStorage.getItem(FC_DEFAULT_ROUTE_KEY)) {
            saveFcDefaultRouteIds(storedRoute, false);
        }
    } catch (e) {}
}

function getFcActiveUserId() {
    const users = getFcUsersList();
    const saved = localStorage.getItem(FC_ACTIVE_USER_KEY);
    if (saved && users.some(u => u.id === saved)) return saved;
    const firstId = users[0] ? users[0].id : 'fc_u_eva';
    try {
        localStorage.setItem(FC_ACTIVE_USER_KEY, firstId);
    } catch (e) {}
    return firstId;
}

function setFcActiveUser(userId) {
    try {
        localStorage.setItem(FC_ACTIVE_USER_KEY, userId);
    } catch (e) {}
    renderFcActiveUserSelector();
    renderFacturasCompra();
    updateHomePendingFacturasBanner();
    if (activeFcViewInvoiceId && !document.getElementById('fcPdfViewerModal')?.classList.contains('hidden')) {
        renderFcViewerWorkflowPanel(activeFcViewInvoiceId);
    }
}

function getFcUserById(userId) {
    return getFcUsersList().find(u => u.id === userId) || null;
}

function renderFcActiveUserSelector() {
    const sel = document.getElementById('fcActiveUserSelect');
    const badge = document.getElementById('fcActiveUserRoleBadge');
    if (!sel) return;
    const users = getFcUsersList();
    const activeId = getFcActiveUserId();
    sel.innerHTML = users.map(u => `<option value="${escapeHtml(u.id)}" ${u.id === activeId ? 'selected' : ''}>${escapeHtml(u.name)}</option>`).join('');
    const current = users.find(u => u.id === activeId);
    if (badge && current) {
        if (current.role === 'finalizador') {
            badge.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300';
            badge.innerText = 'Finalizador (Contabilidad)';
        } else {
            badge.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300';
            badge.innerText = 'Revisor en cadena';
        }
    }
}

// --- NORMALIZACIÓN DEL CIRCUITO EN CADA FACTURA ---
function normalizeInvoiceWorkflow(inv) {
    if (!inv) return inv;
    if (!Array.isArray(inv.routeUserIds) || inv.routeUserIds.length === 0) {
        inv.routeUserIds = [...getFcDefaultRouteIds()];
    }
    if (typeof inv.currentStepIndex !== 'number') {
        inv.currentStepIndex = 0;
    }
    if (!inv.workflowStatus) {
        inv.workflowStatus = inv.currentStepIndex >= inv.routeUserIds.length ? 'cerrada' : 'en_revision';
    }
    if (!Array.isArray(inv.history)) {
        inv.history = [];
    }
    return inv;
}

function getInvoiceActiveUserId(inv) {
    normalizeInvoiceWorkflow(inv);
    if (inv.workflowStatus === 'cerrada') return null;
    if (inv.currentStepIndex < 0 || inv.currentStepIndex >= inv.routeUserIds.length) return null;
    return inv.routeUserIds[inv.currentStepIndex];
}

function hasInvoiceIncidents(inv) {
    if (!Array.isArray(inv.history)) return false;
    const userLastStatus = new Map();
    inv.history.forEach(h => {
        if (h && h.userId && (h.action === 'validado' || h.action === 'incidencia')) {
            userLastStatus.set(h.userId, h.action);
        }
    });
    for (const st of userLastStatus.values()) {
        if (st === 'incidencia') return true;
    }
    return false;
}

function canUserRectifyToIncident(inv, userId) {
    normalizeInvoiceWorkflow(inv);
    if (!userId || inv.workflowStatus === 'cerrada') return false;
    if (getInvoiceActiveUserId(inv) === userId) return false;

    const userEvents = (inv.history || []).filter(h => h.userId === userId && (h.action === 'validado' || h.action === 'incidencia'));
    if (userEvents.length === 0) return false;
    const lastEvent = userEvents[userEvents.length - 1];
    return lastEvent.action === 'validado';
}

// --- AVISO EN INICIO (SOLO PARA EL USUARIO CON TURNO ACTIVO) ---
function getPendingFacturasForUser(userId) {
    if (!userId) return [];
    return getFacturasCompraList().filter(inv => getInvoiceActiveUserId(inv) === userId);
}

function updateHomePendingFacturasBanner() {
    const banner = document.getElementById('homePendingFacturasBanner');
    const titleEl = document.getElementById('homePendingFacturasTitle');
    const chipEl = document.getElementById('homePendingFacturasUserChip');
    const gridBadge = document.getElementById('homeFacturasPendingBadge');

    const activeUserId = getFcActiveUserId();
    const activeUser = getFcUserById(activeUserId);
    const pending = getPendingFacturasForUser(activeUserId);
    const count = pending.length;

    if (banner) {
        if (count > 0 && activeUser) {
            banner.classList.remove('hidden');
            if (titleEl) titleEl.innerText = `Facturas pendientes de validar (${count})`;
            if (chipEl) chipEl.innerText = `Turno de ${activeUser.name}`;
        } else {
            banner.classList.add('hidden');
        }
    }
    if (gridBadge) {
        if (count > 0) {
            gridBadge.innerText = String(count);
            gridBadge.classList.remove('hidden');
        } else {
            gridBadge.classList.add('hidden');
        }
    }
}

// --- ALMACENAMIENTO LOCAL E INDEXEDDB ---
function getFacturasCompraList() {
    try {
        const raw = localStorage.getItem(FC_STORAGE_KEY);
        const delSet = new Set(getDeletedFacturasCompraIds());
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.filter(x => x && !delSet.has(x.id)).map(normalizeInvoiceWorkflow) : [];
    } catch (e) {
        return [];
    }
}

function saveFacturasCompraLocal(list) {
    const delSet = new Set(getDeletedFacturasCompraIds());
    const clean = (list || []).filter(x => x && !delSet.has(x.id)).map(normalizeInvoiceWorkflow);
    localStorage.setItem(FC_STORAGE_KEY, JSON.stringify(clean));
    if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB(FC_STORAGE_KEY, clean);
    if (typeof triggerSilentFolderMirrorBackup === 'function') triggerSilentFolderMirrorBackup();
    updateHomePendingFacturasBanner();
}

function getDeletedFacturasCompraIds() {
    try {
        const raw = localStorage.getItem(FC_DELETED_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        return [];
    }
}

function saveDeletedFacturasCompraIds(ids) {
    const unique = Array.from(new Set(ids || []));
    localStorage.setItem(FC_DELETED_KEY, JSON.stringify(unique));
    if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB(FC_DELETED_KEY, unique);
}

async function saveFcDirHandleToIDB(handle) {
    try {
        const db = await openPartesDB();
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put({ key: 'facturas_compra_dir_handle', handle });
    } catch (e) {}
}

async function loadFcDirHandleFromIDB() {
    try {
        const db = await openPartesDB();
        return new Promise(resolve => {
            const tx = db.transaction('files', 'readonly');
            const req = tx.objectStore('files').get('facturas_compra_dir_handle');
            req.onsuccess = () => resolve(req.result ? req.result.handle : null);
            req.onerror = () => resolve(null);
        });
    } catch (e) {
        return null;
    }
}

async function saveFcPdfFallbackIDB(fcId, fileName, fileBlob) {
    try {
        const db = await openPartesDB();
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put({
            key: `fc_pdf_${fcId}`,
            blob: fileBlob,
            name: fileName,
            updatedAt: Date.now()
        });
    } catch (e) {}
}

async function getFcPdfFallbackIDB(fcId) {
    try {
        const db = await openPartesDB();
        return new Promise(resolve => {
            const tx = db.transaction('files', 'readonly');
            const req = tx.objectStore('files').get(`fc_pdf_${fcId}`);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        });
    } catch (e) {
        return null;
    }
}

async function deleteFcPdfFallbackIDB(fcId) {
    try {
        const db = await openPartesDB();
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').delete(`fc_pdf_${fcId}`);
    } catch (e) {}
}

// --- CARPETA SERVIDOR Y SINCRONIZACIÓN ---
function updateFcServerStatusUI(connected, folderName = '') {
    const banner = document.getElementById('fcServerBanner');
    const iconBox = document.getElementById('fcServerStatusIcon');
    const badge = document.getElementById('fcServerBadge');
    const linkBtn = document.getElementById('btnLinkFcFolder');
    const btnText = document.getElementById('btnLinkFcText');
    const syncBtn = document.getElementById('btnSyncFcNow');
    const scanBtn = document.getElementById('btnScanFcFolder');
    if (!iconBox || !badge) return;

    if (connected) {
        if (banner) banner.className = 'bg-white dark:bg-gray-800 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3';
        iconBox.className = 'w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-lg flex-shrink-0';
        badge.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
        badge.innerText = `Conectada (${folderName || 'Facturas Compra'})`;
        if (linkBtn) linkBtn.className = 'px-3.5 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 rounded-xl text-xs font-bold transition flex items-center gap-1.5';
        if (btnText) btnText.innerText = 'Cambiar Carpeta';
        if (syncBtn) syncBtn.classList.remove('hidden');
        if (scanBtn) scanBtn.classList.remove('hidden');
    } else {
        if (banner) banner.className = 'bg-amber-50/80 dark:bg-amber-950/25 p-4 rounded-2xl border border-amber-300 dark:border-amber-800 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3';
        iconBox.className = 'w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-400 flex items-center justify-center text-lg flex-shrink-0';
        badge.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-600 text-white';
        badge.innerText = fcRootDirHandle ? 'Reconectar carpeta servidor' : 'Sin carpeta servidor vinculada';
        if (linkBtn) linkBtn.className = 'px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center gap-2';
        if (btnText) btnText.innerText = fcRootDirHandle ? 'Reconectar Carpeta' : 'Vincular Carpeta Servidor';
        if (syncBtn) syncBtn.classList.add('hidden');
        if (scanBtn) scanBtn.classList.add('hidden');
    }
}

async function ensureFcFolderPermission(requestInteractive = false) {
    if (!fcRootDirHandle) fcRootDirHandle = await loadFcDirHandleFromIDB();
    if (!fcRootDirHandle) {
        updateFcServerStatusUI(false);
        return false;
    }
    try {
        let perm = await fcRootDirHandle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted' && requestInteractive) {
            perm = await fcRootDirHandle.requestPermission({ mode: 'readwrite' });
        }
        const ok = perm === 'granted';
        updateFcServerStatusUI(ok, fcRootDirHandle.name);
        return ok;
    } catch (e) {
        updateFcServerStatusUI(false);
        return false;
    }
}

async function connectFacturasCompraFolder(forceChange = false) {
    if (!window.showDirectoryPicker) {
        suiteAlert('Tu navegador no admite acceso directo a carpetas locales o de red. Usa Google Chrome o Microsoft Edge.');
        return;
    }
    try {
        // Solo reutilizar la carpeta actual si estaba pendiente de reconectar; si ya estaba conectada ("Cambiar Carpeta"), abrir selector siempre
        if (!forceChange && fcRootDirHandle) {
            const currentPerm = await fcRootDirHandle.queryPermission({ mode: 'readwrite' });
            if (currentPerm !== 'granted') {
                const perm = await fcRootDirHandle.requestPermission({ mode: 'readwrite' });
                if (perm === 'granted') {
                    updateFcServerStatusUI(true, fcRootDirHandle.name);
                    await syncFacturasCompraWithServer(true);
                    return;
                }
            }
        }
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
        if (handle) {
            fcRootDirHandle = handle;
            await saveFcDirHandleToIDB(handle);
            updateFcServerStatusUI(true, handle.name);
            await syncFacturasCompraWithServer(true);
            showToast(`Carpeta vinculada: ${handle.name}`);
        }
    } catch (e) {
        if (e.name !== 'AbortError') {
            console.warn(e);
            suiteAlert('No se pudo vincular la carpeta seleccionada: ' + (e.message || e));
        }
    }
}

function sanitizeFcFileName(rawName) {
    return String(rawName || 'factura.pdf').replace(/[<>:"/\\|?*]+/g, '_').replace(/\s+/g, ' ').trim();
}

function formatFcBytesSize(bytes) {
    const b = Number(bytes) || 0;
    if (!b) return '';
    if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function getFcYearFolderName(dateStr) {
    const m = String(dateStr || '').match(/^(\d{4})-/);
    return m ? m[1] : String(new Date().getFullYear());
}

function formatFcTimestamp(dateObj = new Date()) {
    const pad = n => String(n).padStart(2, '0');
    return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())} ${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}:${pad(dateObj.getSeconds())}`;
}

async function storePdfInFcServerFolder(invId, uploadDate, fileBlob, origFileName) {
    const yearFolder = getFcYearFolderName(uploadDate);
    const safeBase = sanitizeFcFileName(origFileName || `${invId}.pdf`);
    const storedFileName = safeBase.toLowerCase().endsWith('.pdf') ? safeBase : `${safeBase}.pdf`;
    const relativePath = `${FC_DOCS_SUBFOLDER}/${yearFolder}/${storedFileName}`;

    await saveFcPdfFallbackIDB(invId, storedFileName, fileBlob);

    // Intentar asegurar permiso (interactivo si hace falta al subir archivo)
    if (await ensureFcFolderPermission(true)) {
        try {
            const docsDir = await fcRootDirHandle.getDirectoryHandle(FC_DOCS_SUBFOLDER, { create: true });
            const yearDir = await docsDir.getDirectoryHandle(yearFolder, { create: true });
            const fh = await yearDir.getFileHandle(storedFileName, { create: true });
            const w = await fh.createWritable();
            await w.write(fileBlob);
            await w.close();
            return { storedFileName, relativePath, yearFolder, savedInServer: true, serverError: '' };
        } catch (err) {
            console.warn('No se pudo guardar el PDF en PDFs/Año, probando en raíz de carpeta:', err);
            // Respaldo: intentar guardar directamente en la raíz de la carpeta vinculada por si el servidor restringe subcarpetas
            try {
                const fhRoot = await fcRootDirHandle.getFileHandle(storedFileName, { create: true });
                const wRoot = await fhRoot.createWritable();
                await wRoot.write(fileBlob);
                await wRoot.close();
                return { storedFileName, relativePath: storedFileName, yearFolder: '', savedInServer: true, serverError: '' };
            } catch (errRoot) {
                return { storedFileName, relativePath, yearFolder, savedInServer: false, serverError: err.message || 'Sin permisos de escritura en carpeta de red' };
            }
        }
    }
    return { storedFileName, relativePath, yearFolder, savedInServer: false, serverError: 'Carpeta de servidor no vinculada o sin permiso' };
}

async function loadPdfBlobForInvoice(invObj) {
    if (!invObj) return null;
    if (invObj.pdfFileName && await ensureFcFolderPermission(false)) {
        const yearFolder = invObj.pdfYearFolder || getFcYearFolderName(invObj.uploadDate);
        try {
            const docsDir = await fcRootDirHandle.getDirectoryHandle(FC_DOCS_SUBFOLDER, { create: false });
            const yearDir = await docsDir.getDirectoryHandle(yearFolder, { create: false });
            const fh = await yearDir.getFileHandle(invObj.pdfFileName, { create: false });
            const file = await fh.getFile();
            if (file) {
                await saveFcPdfFallbackIDB(invObj.id, invObj.pdfFileName, file);
                return file;
            }
        } catch (e) {
            try {
                const fhRoot = await fcRootDirHandle.getFileHandle(invObj.pdfFileName, { create: false });
                const fileRoot = await fhRoot.getFile();
                if (fileRoot) return fileRoot;
            } catch (e2) {}
        }
    }
    const cached = await getFcPdfFallbackIDB(invObj.id);
    return (cached && cached.blob) ? cached.blob : null;
}

async function removePdfFromFcServerFolder(invObj) {
    if (!invObj) return;
    await deleteFcPdfFallbackIDB(invObj.id);
    if (!invObj.pdfFileName) return;
    if (await ensureFcFolderPermission(false)) {
        const yearFolder = invObj.pdfYearFolder || getFcYearFolderName(invObj.uploadDate);
        try {
            const docsDir = await fcRootDirHandle.getDirectoryHandle(FC_DOCS_SUBFOLDER, { create: false });
            const yearDir = await docsDir.getDirectoryHandle(yearFolder, { create: false });
            await yearDir.removeEntry(invObj.pdfFileName);
        } catch (e) {}
    }
}

function mergeFacturasCompraArrays(localList, remoteList, deletedSet) {
    const map = new Map();
    (remoteList || []).forEach(r => {
        if (r && r.id && !deletedSet.has(r.id)) map.set(r.id, normalizeInvoiceWorkflow(r));
    });
    (localList || []).forEach(l => {
        if (!l || !l.id || deletedSet.has(l.id)) return;
        if (!map.has(l.id)) {
            map.set(l.id, normalizeInvoiceWorkflow(l));
        } else {
            const r = map.get(l.id);
            map.set(l.id, normalizeInvoiceWorkflow((l.updatedAt || 0) >= (r.updatedAt || 0) ? { ...l } : { ...r }));
        }
    });
    return Array.from(map.values()).sort((a, b) => ((b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)));
}

async function syncFacturasCompraWithServer(notify = false) {
    const hasAccess = await ensureFcFolderPermission(false);
    if (!hasAccess) return false;

    try {
        let remoteList = [];
        let remoteDeletedIds = [];
        let remoteUsers = null;
        let remoteDefaultRouteIds = null;
        let remoteConfigTs = 0;

        try {
            const fh = await fcRootDirHandle.getFileHandle(FC_MASTER_FILENAME, { create: false });
            const file = await fh.getFile();
            const parsed = JSON.parse(await file.text());
            if (Array.isArray(parsed.facturas)) remoteList = parsed.facturas;
            if (Array.isArray(parsed.deletedIds)) remoteDeletedIds = parsed.deletedIds;
            if (Array.isArray(parsed.users) && parsed.users.length) remoteUsers = parsed.users;
            if (Array.isArray(parsed.defaultRouteIds) && parsed.defaultRouteIds.length) remoteDefaultRouteIds = parsed.defaultRouteIds;
            remoteConfigTs = Number(parsed.configUpdatedAt || (parsed.updatedAt ? Date.parse(parsed.updatedAt) : 0) || 0);
        } catch (notFoundErr) {}

        const localConfigTs = getFcLocalConfigTimestamp();

        // Solo adoptar usuarios/ruta del servidor si NO hay cambios locales pendientes y la configuración remota es más reciente
        if (!fcLocalConfigDirty && remoteConfigTs > localConfigTs) {
            if (remoteUsers) saveFcUsersList(remoteUsers, false);
            if (remoteDefaultRouteIds) saveFcDefaultRouteIds(remoteDefaultRouteIds, false);
            touchFcLocalConfigTimestamp(remoteConfigTs);
        }

        const mergedDeleted = Array.from(new Set([...getDeletedFacturasCompraIds(), ...remoteDeletedIds]));
        saveDeletedFacturasCompraIds(mergedDeleted);
        const deletedSet = new Set(mergedDeleted);

        const mergedList = mergeFacturasCompraArrays(getFacturasCompraList(), remoteList, deletedSet);
        saveFacturasCompraLocal(mergedList);

        const newConfigTs = Math.max(getFcLocalConfigTimestamp(), remoteConfigTs, Date.now());
        touchFcLocalConfigTimestamp(newConfigTs);

        const masterHandle = await fcRootDirHandle.getFileHandle(FC_MASTER_FILENAME, { create: true });
        const writable = await masterHandle.createWritable();
        await writable.write(JSON.stringify({
            app: 'Solivent_Facturas_Compra_Maestro',
            updatedAt: new Date().toISOString(),
            configUpdatedAt: newConfigTs,
            users: getFcUsersList(),
            defaultRouteIds: getFcDefaultRouteIds(),
            deletedIds: mergedDeleted,
            facturas: mergedList
        }, null, 2));
        await writable.close();

        fcLocalConfigDirty = false;
        renderFcActiveUserSelector();
        renderFacturasCompra();
        if (notify) showToast('Facturas de Compra sincronizadas con la carpeta del servidor');
        return true;
    } catch (err) {
        console.error('Error sincronizando facturas de compra:', err);
        if (notify) showToast('No se pudo sincronizar con la carpeta del servidor');
        return false;
    }
}

async function scanFcServerPhysicalPdfs(notify = true) {
    if (!(await ensureFcFolderPermission(true))) return;
    try {
        const list = getFacturasCompraList();
        const existingKeys = new Set(list.map(x => `${x.pdfYearFolder || ''}/${(x.pdfFileName || '').toLowerCase()}`));
        const added = [];
        const defaultRoute = getFcDefaultRouteIds();

        const docsDir = await fcRootDirHandle.getDirectoryHandle(FC_DOCS_SUBFOLDER, { create: true });
        for await (const [yrName, yrHandle] of docsDir.entries()) {
            if (yrHandle.kind !== 'directory') continue;
            for await (const [fName, fHandle] of yrHandle.entries()) {
                if (fHandle.kind !== 'file' || !fName.toLowerCase().endsWith('.pdf')) continue;
                const key = `${yrName}/${fName.toLowerCase()}`;
                if (existingKeys.has(key)) continue;

                const file = await fHandle.getFile();
                const ts = file.lastModified || Date.now();
                const dObj = new Date(ts);
                const ymd = dObj.toISOString().slice(0, 10);
                const fullStamp = formatFcTimestamp(dObj);
                const id = 'fc_' + ts + '_' + Math.random().toString(36).substr(2, 6);
                await saveFcPdfFallbackIDB(id, fName, file);

                added.push(normalizeInvoiceWorkflow({
                    id,
                    title: fName.replace(/\.pdf$/i, ''),
                    pdfFileName: fName,
                    pdfRelativePath: `${FC_DOCS_SUBFOLDER}/${yrName}/${fName}`,
                    pdfYearFolder: yrName,
                    sizeStr: formatFcBytesSize(file.size),
                    uploadDate: ymd,
                    uploadedAtStr: fullStamp,
                    routeUserIds: [...defaultRoute],
                    currentStepIndex: 0,
                    workflowStatus: 'en_revision',
                    history: [{
                        at: fullStamp,
                        userId: getFcActiveUserId(),
                        userName: getFcUserById(getFcActiveUserId())?.name || 'Sistema',
                        action: 'alta',
                        comment: 'PDF detectado e incorporado desde carpeta del servidor'
                    }],
                    savedInServer: true,
                    createdAt: ts,
                    updatedAt: ts
                }));
            }
        }

        if (added.length === 0) {
            if (notify) showToast('No se encontraron PDFs nuevos sin registrar');
            return;
        }

        saveFacturasCompraLocal([...added, ...list]);
        renderFacturasCompra();
        await syncFacturasCompraWithServer(false);
        if (notify) showToast(`${added.length} PDF(s) incorporados al circuito`);
    } catch (err) {
        console.error(err);
        if (notify) showToast('No se pudo explorar la carpeta del servidor');
    }
}

// --- INICIALIZACIÓN Y ALTA RÁPIDA EN PDF ---
async function initFacturasCompraModule() {
    await hydrateFcConfigFromIDB();
    renderFcActiveUserSelector();
    setupFcDropZone();
    const connected = await ensureFcFolderPermission(false);
    if (connected) {
        await syncFacturasCompraWithServer(false);
    }
    renderFacturasCompra();
    updateHomePendingFacturasBanner();
}

function setupFcDropZone() {
    const dz = document.getElementById('fcMainDropZone');
    const inp = document.getElementById('fcQuickPdfInput');
    if (dz && !dz.dataset.bound) {
        dz.dataset.bound = '1';
        ['dragenter', 'dragover'].forEach(evName => {
            dz.addEventListener(evName, e => {
                e.preventDefault();
                e.stopPropagation();
                dz.classList.add('drag-over');
            });
        });
        ['dragleave', 'drop'].forEach(evName => {
            dz.addEventListener(evName, e => {
                e.preventDefault();
                e.stopPropagation();
                dz.classList.remove('drag-over');
            });
        });
        dz.addEventListener('drop', async e => {
            const files = Array.from(e.dataTransfer?.files || []).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
            if (files.length > 0) await handleFacturasPdfUpload(files);
            else showToast('Suelta archivos PDF válidos');
        });
    }
    if (inp && !inp.dataset.bound) {
        inp.dataset.bound = '1';
        inp.addEventListener('change', async e => {
            const files = Array.from(e.target?.files || []).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
            if (files.length > 0) await handleFacturasPdfUpload(files);
            inp.value = '';
        });
    }
}

async function handleFacturasPdfUpload(filesList) {
    if (!filesList || !filesList.length) return;

    const list = getFacturasCompraList();
    const addedRecords = [];
    const defaultRoute = getFcDefaultRouteIds();
    const uploader = getFcUserById(getFcActiveUserId());

    for (const file of filesList) {
        const nowObj = new Date();
        const now = nowObj.getTime();
        const todayYmd = nowObj.toISOString().slice(0, 10);
        const fullStamp = formatFcTimestamp(nowObj);
        const id = 'fc_' + now + '_' + Math.random().toString(36).substr(2, 6);
        const stored = await storePdfInFcServerFolder(id, todayYmd, file, file.name);

        addedRecords.push(normalizeInvoiceWorkflow({
            id,
            title: file.name.replace(/\.pdf$/i, ''),
            pdfFileName: stored.storedFileName,
            pdfRelativePath: stored.relativePath,
            pdfYearFolder: stored.yearFolder,
            sizeStr: formatFcBytesSize(file.size),
            uploadDate: todayYmd,
            uploadedAtStr: fullStamp,
            routeUserIds: [...defaultRoute],
            currentStepIndex: 0,
            workflowStatus: 'en_revision',
            history: [{
                at: fullStamp,
                userId: uploader ? uploader.id : '',
                userName: uploader ? uploader.name : 'Usuario',
                action: 'alta',
                comment: 'Alta rápida en PDF · Circuito iniciado'
            }],
            savedInServer: stored.savedInServer,
            createdAt: now,
            updatedAt: now
        }));
    }

    saveFacturasCompraLocal([...addedRecords, ...list]);
    fcCurrentPage = 1;
    renderFacturasCompra();

    const savedServerCount = addedRecords.filter(r => r.savedInServer).length;
    if (await ensureFcFolderPermission(false)) {
        await syncFacturasCompraWithServer(false);
    }
    if (savedServerCount === addedRecords.length && savedServerCount > 0) {
        showToast(`${addedRecords.length} PDF(s) guardados en la carpeta "${fcRootDirHandle?.name || 'Servidor'}" ✓`);
    } else if (fcRootDirHandle) {
        suiteAlert(`Aviso: El registro se ha creado, pero Windows/Chrome no permitió escribir el archivo PDF físico en "${fcRootDirHandle.name}". Comprueba que tienes permisos de escritura en esa carpeta compartida.`);
    } else {
        showToast(`${addedRecords.length} factura(s) guardadas solo en local (vincula una carpeta servidor)`);
    }
}

async function deleteFacturaCompra(fcId) {
    const list = getFacturasCompraList();
    const inv = list.find(x => x.id === fcId);
    if (!inv) return;
    if (!confirm(`¿Eliminar el documento "${inv.pdfFileName || inv.title || 'Factura'}"?`)) return;

    await removePdfFromFcServerFolder(inv);
    saveDeletedFacturasCompraIds([...getDeletedFacturasCompraIds(), fcId]);
    saveFacturasCompraLocal(list.filter(x => x.id !== fcId));
    renderFacturasCompra();

    if (await ensureFcFolderPermission(false)) {
        await syncFacturasCompraWithServer(false);
    }
    showToast('Factura eliminada');
}

// --- ACCIONES DE VALIDACIÓN EN EL VISOR PDF (INCLUYE RECTIFICACIÓN A INCIDENCIA) ---
function submitFcStepDecision(fcId, decisionType) {
    const list = getFacturasCompraList();
    const inv = list.find(x => x.id === fcId);
    if (!inv) return;

    const activeUserId = getFcActiveUserId();
    const activeUser = getFcUserById(activeUserId);
    const turnUserId = getInvoiceActiveUserId(inv);

    if (!activeUser) return;

    if (decisionType === 'rectificar_incidencia') {
        if (!canUserRectifyToIncident(inv, activeUserId)) {
            suiteAlert('No tienes una validación previa rectificable en esta factura.');
            return;
        }
        const rectCommentInput = document.getElementById('fcViewerRectifyComment');
        const rectComment = (rectCommentInput ? rectCommentInput.value : '').trim();
        if (!rectComment) {
            suiteAlert('Introduce un comentario explicando la incidencia detectada.');
            if (rectCommentInput) rectCommentInput.focus();
            return;
        }
        const stamp = formatFcTimestamp(new Date());
        inv.history.push({
            at: stamp,
            userId: activeUser.id,
            userName: activeUser.name,
            action: 'incidencia',
            comment: `[Modificado tras validar] ${rectComment}`
        });
        inv.updatedAt = Date.now();
        saveFacturasCompraLocal(list);
        renderFacturasCompra();
        renderFcViewerWorkflowPanel(fcId);
        syncFacturasCompraWithServer(false);
        showToast(`Estado modificado a Con incidencia por ${activeUser.name}`);
        return;
    }

    if (turnUserId !== activeUserId) {
        suiteAlert('No es tu turno activo en esta factura.');
        return;
    }

    const commentInput = document.getElementById('fcViewerDecisionComment');
    const comment = (commentInput ? commentInput.value : '').trim();
    const stamp = formatFcTimestamp(new Date());

    if (decisionType === 'validado') {
        inv.history.push({
            at: stamp,
            userId: activeUser.id,
            userName: activeUser.name,
            action: 'validado',
            comment: comment || 'Validado conforme'
        });
        inv.currentStepIndex += 1;
        if (inv.currentStepIndex >= inv.routeUserIds.length) {
            inv.workflowStatus = 'cerrada';
        }
        showToast(`Validado por ${activeUser.name}`);
    } else if (decisionType === 'incidencia') {
        if (!comment) {
            suiteAlert('Introduce un comentario describiendo la incidencia antes de continuar.');
            if (commentInput) commentInput.focus();
            return;
        }
        inv.history.push({
            at: stamp,
            userId: activeUser.id,
            userName: activeUser.name,
            action: 'incidencia',
            comment
        });
        inv.currentStepIndex += 1;
        if (inv.currentStepIndex >= inv.routeUserIds.length) {
            inv.workflowStatus = 'cerrada';
        }
        showToast(`Marcada con incidencia por ${activeUser.name} · Avanza al siguiente`);
    } else if (decisionType === 'cerrado') {
        if (activeUser.role !== 'finalizador') {
            suiteAlert('Solo un usuario con rol Finalizador (Contabilidad) puede cerrar la factura.');
            return;
        }
        inv.history.push({
            at: stamp,
            userId: activeUser.id,
            userName: activeUser.name,
            action: 'cerrado',
            comment: comment || 'Cerrado / Aceptado por Contabilidad'
        });
        inv.currentStepIndex = inv.routeUserIds.length;
        inv.workflowStatus = 'cerrada';
        showToast('Factura cerrada y aceptada');
    } else if (decisionType === 'devolver') {
        if (activeUser.role !== 'finalizador') {
            suiteAlert('Solo el Finalizador puede devolver la factura a revisión.');
            return;
        }
        if (!comment) {
            suiteAlert('Indica el motivo de devolución en el comentario.');
            if (commentInput) commentInput.focus();
            return;
        }
        const returnStepSel = document.getElementById('fcViewerReturnStepSelect');
        const targetIdx = returnStepSel ? Math.max(0, parseInt(returnStepSel.value, 10) || 0) : 0;
        const targetUser = getFcUserById(inv.routeUserIds[targetIdx]);
        inv.history.push({
            at: stamp,
            userId: activeUser.id,
            userName: activeUser.name,
            action: 'devuelto',
            comment: `Devuelto a ${targetUser ? targetUser.name : 'revisión'}: ${comment}`
        });
        inv.currentStepIndex = targetIdx;
        inv.workflowStatus = 'en_revision';
        showToast(`Factura devuelta a ${targetUser ? targetUser.name : 'revisión'}`);
    }

    inv.updatedAt = Date.now();
    saveFacturasCompraLocal(list);
    renderFacturasCompra();
    renderFcViewerWorkflowPanel(fcId);
    syncFacturasCompraWithServer(false);
}

// --- VISOR INTEGRADO DE PDF + CIRCUITO E HISTORIAL ---
async function openFacturaPdfViewer(fcId) {
    const inv = getFacturasCompraList().find(x => x.id === fcId);
    if (!inv) return;

    activeFcViewInvoiceId = fcId;
    document.getElementById('fcViewerTitle').innerText = inv.title || inv.pdfFileName || 'Factura de Compra';
    document.getElementById('fcViewerSubtitle').innerText = `Archivo: ${inv.pdfFileName || '-'} · Subido: ${inv.uploadedAtStr || inv.uploadDate || '-'}`;

    renderFcViewerWorkflowPanel(fcId);

    const modal = document.getElementById('fcPdfViewerModal');
    const loadingBox = document.getElementById('fcViewerLoading');
    const emptyBox = document.getElementById('fcViewerNoPdf');
    const pagesContainer = document.getElementById('fcViewerPagesContainer');
    const dlLink = document.getElementById('fcViewerDownloadBtn');

    modal.classList.remove('hidden');
    loadingBox.classList.remove('hidden');
    emptyBox.classList.add('hidden');
    pagesContainer.classList.add('hidden');
    pagesContainer.innerHTML = '';

    try {
        const blob = await loadPdfBlobForInvoice(inv);
        if (!blob) {
            loadingBox.classList.add('hidden');
            emptyBox.classList.remove('hidden');
            return;
        }

        if (activeFcViewPdfUrl) URL.revokeObjectURL(activeFcViewPdfUrl);
        activeFcViewPdfUrl = URL.createObjectURL(blob);
        dlLink.href = activeFcViewPdfUrl;
        dlLink.download = inv.pdfFileName || `Factura_${inv.id}.pdf`;

        const arrayBuf = await blob.arrayBuffer();
        const pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuf) }).promise;
        const totalPages = pdfDoc.numPages;

        for (let pNum = 1; pNum <= totalPages; pNum++) {
            const page = await pdfDoc.getPage(pNum);
            const viewport = page.getViewport({ scale: 1.5 });
            const wrapper = document.createElement('div');
            wrapper.className = 'bg-white shadow-xl rounded-lg overflow-hidden border border-gray-300 dark:border-gray-600 flex flex-col items-center';

            const headerBar = document.createElement('div');
            headerBar.className = 'w-full bg-gray-100 dark:bg-gray-800 px-3 py-1 text-[11px] font-bold text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700 flex justify-between';
            headerBar.innerHTML = `<span>Página ${pNum} de ${totalPages}</span><span>${escapeHtml(inv.pdfFileName || 'Documento PDF')}</span>`;

            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            canvas.className = 'max-w-full h-auto block';

            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            wrapper.appendChild(headerBar);
            wrapper.appendChild(canvas);
            pagesContainer.appendChild(wrapper);
        }

        loadingBox.classList.add('hidden');
        pagesContainer.classList.remove('hidden');
    } catch (err) {
        console.error(err);
        loadingBox.classList.add('hidden');
        emptyBox.classList.remove('hidden');
        showToast('Error al renderizar el PDF de la factura');
    }
}

function renderFcViewerWorkflowPanel(fcId) {
    const inv = getFacturasCompraList().find(x => x.id === fcId);
    if (!inv) return;

    const statusPill = document.getElementById('fcViewerStatusPill');
    const stepsBox = document.getElementById('fcViewerRouteSteps');
    const actionBox = document.getElementById('fcViewerActionBox');
    const historyBox = document.getElementById('fcViewerHistoryList');

    const activeUserId = getFcActiveUserId();
    const activeUser = getFcUserById(activeUserId);
    const turnUserId = getInvoiceActiveUserId(inv);
    const isClosed = inv.workflowStatus === 'cerrada';
    const hasInc = hasInvoiceIncidents(inv);

    if (statusPill) {
        if (isClosed) {
            statusPill.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
            statusPill.innerText = 'Cerrada / Aceptada';
        } else if (hasInc) {
            statusPill.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
            statusPill.innerText = 'En revisión · Con incidencia';
        } else {
            statusPill.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300';
            statusPill.innerText = 'En revisión';
        }
    }

    if (stepsBox) {
        stepsBox.innerHTML = inv.routeUserIds.map((uid, idx) => {
            const u = getFcUserById(uid) || { name: uid, role: 'revisor' };
            const isCurrent = !isClosed && idx === inv.currentStepIndex;
            const lastUserEvent = [...inv.history].reverse().find(h => h.userId === uid && (h.action === 'validado' || h.action === 'incidencia' || h.action === 'cerrado'));
            const isDone = isClosed || idx < inv.currentStepIndex || Boolean(lastUserEvent);

            let iconHtml = `<span class="w-5 h-5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-500 text-[10px] font-bold flex items-center justify-center">${idx + 1}</span>`;
            let rowClass = 'bg-gray-50 dark:bg-gray-900/40 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300';

            if (isCurrent) {
                iconHtml = `<span class="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center"><i class="fa-solid fa-clock"></i></span>`;
                rowClass = 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-100 font-bold';
            } else if (isDone) {
                if (lastUserEvent && lastUserEvent.action === 'incidencia') {
                    iconHtml = `<span class="w-5 h-5 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center">⚠</span>`;
                    rowClass = 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800 text-gray-800 dark:text-gray-200';
                } else {
                    iconHtml = `<span class="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center">✓</span>`;
                    rowClass = 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-gray-800 dark:text-gray-200';
                }
            }

            return `
                <div class="px-2.5 py-1.5 rounded-xl border ${rowClass} flex items-center justify-between gap-2 text-xs">
                    <div class="flex items-center gap-2 min-w-0">
                        ${iconHtml}
                        <span class="truncate">${escapeHtml(u.name)}</span>
                        ${u.role === 'finalizador' ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-200 font-bold">Contabilidad</span>' : ''}
                    </div>
                    <span class="text-[10px] font-bold flex-shrink-0">
                        ${isCurrent ? 'Turno actual' : (isDone ? (lastUserEvent?.action === 'incidencia' ? '⚠ Incidencia' : '✓ Validado') : 'Pendiente')}
                    </span>
                </div>
            `;
        }).join('');
    }

    if (actionBox) {
        if (isClosed) {
            actionBox.innerHTML = `
                <div class="text-xs text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-2">
                    <i class="fa-solid fa-circle-check text-base"></i>
                    <span>Esta factura ya está cerrada y aceptada por Contabilidad.</span>
                </div>
            `;
        } else if (turnUserId === activeUserId && activeUser) {
            if (activeUser.role === 'finalizador') {
                const previousSteps = inv.routeUserIds
                    .map((uid, i) => ({ uid, i, u: getFcUserById(uid) }))
                    .filter(item => item.i < inv.currentStepIndex);
                const returnOptions = (previousSteps.length ? previousSteps : [{ uid: inv.routeUserIds[0], i: 0, u: getFcUserById(inv.routeUserIds[0]) }])
                    .map(item => `<option value="${item.i}">Paso ${item.i + 1}: ${escapeHtml(item.u ? item.u.name : item.uid)}</option>`)
                    .join('');

                actionBox.innerHTML = `
                    <div class="text-xs font-black text-purple-800 dark:text-purple-200 flex items-center gap-1.5">
                        <i class="fa-solid fa-stamp"></i>
                        <span>Cierre Contable (${escapeHtml(activeUser.name)})</span>
                    </div>
                    <textarea id="fcViewerDecisionComment" rows="2" placeholder="Comentario de cierre o motivo si se devuelve a revisión..." class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-xs focus:ring-2 focus:ring-brand-500 focus:outline-none"></textarea>
                    <div class="flex items-center gap-2 text-xs">
                        <label class="text-[11px] font-bold text-gray-500 whitespace-nowrap">Si devuelves, enviar a:</label>
                        <select id="fcViewerReturnStepSelect" class="flex-1 px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-xs font-bold">${returnOptions}</select>
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                        <button type="button" onclick="submitFcStepDecision('${escapeJs(fcId)}', 'cerrado')" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs">
                            ✓ Cerrado / Aceptado
                        </button>
                        <button type="button" onclick="submitFcStepDecision('${escapeJs(fcId)}', 'devolver')" class="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-xs">
                            ↩ Devolver a revisión
                        </button>
                    </div>
                `;
            } else {
                actionBox.innerHTML = `
                    <div class="text-xs font-black text-brand-700 dark:text-brand-300 flex items-center gap-1.5">
                        <i class="fa-solid fa-pen-to-square"></i>
                        <span>Tu turno de revisión (${escapeHtml(activeUser.name)})</span>
                    </div>
                    <textarea id="fcViewerDecisionComment" rows="2" placeholder="Observaciones (obligatorio si marcas con incidencia)..." class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-xs focus:ring-2 focus:ring-brand-500 focus:outline-none"></textarea>
                    <div class="grid grid-cols-2 gap-2">
                        <button type="button" onclick="submitFcStepDecision('${escapeJs(fcId)}', 'validado')" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs">
                            ✓ Validado
                        </button>
                        <button type="button" onclick="submitFcStepDecision('${escapeJs(fcId)}', 'incidencia')" class="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-xs">
                            ⚠ Con incidencia
                        </button>
                    </div>
                `;
            }
        } else {
            const turnUser = getFcUserById(turnUserId);
            const canRectify = activeUser && canUserRectifyToIncident(inv, activeUserId);

            actionBox.innerHTML = `
                <div class="text-xs text-gray-600 dark:text-gray-300">
                    Turno actual asignado a <strong>${escapeHtml(turnUser ? turnUser.name : 'siguiente revisor')}</strong>. Cambia el usuario activo en la cabecera del módulo si vas a validar en su nombre.
                </div>
                ${canRectify ? `
                <div class="pt-2.5 mt-2.5 border-t border-gray-200 dark:border-gray-700 space-y-2">
                    <div class="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <i class="fa-solid fa-triangle-exclamation"></i>
                        <span>Ya validaste esta factura. ¿Necesitas cambiar tu estado a incidencia?</span>
                    </div>
                    <textarea id="fcViewerRectifyComment" rows="2" placeholder="Describe la incidencia detectada..." class="w-full px-3 py-2 border border-amber-300 dark:border-amber-700 rounded-xl bg-white dark:bg-gray-800 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"></textarea>
                    <button type="button" onclick="submitFcStepDecision('${escapeJs(fcId)}', 'rectificar_incidencia')" class="w-full px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-xs">
                        ⚠ Cambiar mi validación a Con incidencia
                    </button>
                </div>
                ` : ''}
            `;
        }
    }

    if (historyBox) {
        const items = [...(inv.history || [])].reverse();
        if (!items.length) {
            historyBox.innerHTML = `<div class="text-xs text-gray-400">Sin movimientos registrados aún.</div>`;
        } else {
            historyBox.innerHTML = items.map(h => {
                const badgeMap = {
                    alta: { label: 'Subida PDF', cls: 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200' },
                    validado: { label: '✓ Validado', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300' },
                    incidencia: { label: '⚠ Con incidencia', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300' },
                    cerrado: { label: '✓ Cerrado / Aceptado', cls: 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300' },
                    devuelto: { label: '↩ Devuelto', cls: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300' },
                    ruta: { label: 'Cadena editada', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300' }
                };
                const st = badgeMap[h.action] || badgeMap.alta;
                return `
                    <div class="p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/30 text-xs space-y-1">
                        <div class="flex items-center justify-between gap-2">
                            <span class="font-bold text-gray-900 dark:text-white">${escapeHtml(h.userName || 'Usuario')}</span>
                            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${st.cls}">${st.label}</span>
                        </div>
                        ${h.comment ? `<p class="text-gray-700 dark:text-gray-300 leading-snug">${escapeHtml(h.comment)}</p>` : ''}
                        <div class="text-[10px] text-gray-400 font-mono">${escapeHtml(h.at || '')}</div>
                    </div>
                `;
            }).join('');
        }
    }
}

function closeFacturaPdfViewer() {
    document.getElementById('fcPdfViewerModal').classList.add('hidden');
    const pagesContainer = document.getElementById('fcViewerPagesContainer');
    if (pagesContainer) pagesContainer.innerHTML = '';
}

function printFacturaFromViewer() {
    const canvases = document.querySelectorAll('#fcViewerPagesContainer canvas');
    if (!canvases.length) {
        showToast('No hay páginas PDF cargadas para imprimir');
        return;
    }
    let iframe = document.getElementById('fcHiddenPrintFrame');
    if (iframe) iframe.remove();
    iframe = document.createElement('iframe');
    iframe.id = 'fcHiddenPrintFrame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const imgsHtml = Array.from(canvases).map((c, idx) =>
        `<div style="${idx < canvases.length - 1 ? 'page-break-after: always;' : ''} text-align: center;"><img src="${c.toDataURL('image/png')}" style="width:100%; max-width:210mm; height:auto; display:block; margin:0 auto;" /></div>`
    ).join('');

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><title>Imprimir Factura de Compra</title><style>@page{size:auto;margin:0;}html,body{margin:0;padding:0;background:#fff;}</style></head><body>${imgsHtml}</body></html>`);
    doc.close();

    setTimeout(() => {
        try {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
        } catch (e) {
            showToast('No se pudo abrir el cuadro de impresión');
        }
    }, 150);
}

// --- EDITOR DE SECUENCIA (POR DEFECTO Y PUNTUAL POR FACTURA) ---
function openFcDefaultRouteModal() {
    fcRouteEditorTargetInvoiceId = null;
    fcRouteEditorTempIds = [...getFcDefaultRouteIds()];
    document.getElementById('fcRouteModalTitle').innerText = 'Ruta Secuencial por Defecto';
    document.getElementById('fcRouteModalSubtitle').innerText = 'Orden aplicado automáticamente a las nuevas facturas subidas.';
    renderFcRouteEditor();
    document.getElementById('fcRouteModal').classList.remove('hidden');
}

function openFcInvoiceRouteModal(fcId) {
    const inv = getFacturasCompraList().find(x => x.id === fcId);
    if (!inv) return;
    fcRouteEditorTargetInvoiceId = fcId;
    fcRouteEditorTempIds = [...inv.routeUserIds];
    document.getElementById('fcRouteModalTitle').innerText = `Editar Cadena · ${inv.title || inv.pdfFileName}`;
    document.getElementById('fcRouteModalSubtitle').innerText = 'Modifica los revisores puntuales solo para esta factura.';
    renderFcRouteEditor();
    document.getElementById('fcRouteModal').classList.remove('hidden');
}

function closeFcRouteModal() {
    document.getElementById('fcRouteModal').classList.add('hidden');
}

function renderFcRouteEditor() {
    const listBox = document.getElementById('fcRouteStepsEditorList');
    const addSel = document.getElementById('fcRouteAddUserSelect');
    const users = getFcUsersList();

    if (addSel) {
        addSel.innerHTML = users.map(u => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)} (${u.role === 'finalizador' ? 'Finalizador' : 'Revisor'})</option>`).join('');
    }
    if (!listBox) return;

    if (!fcRouteEditorTempIds.length) {
        listBox.innerHTML = `<div class="text-xs text-center text-gray-400 py-4">Añade al menos un usuario a la secuencia.</div>`;
        return;
    }

    listBox.innerHTML = fcRouteEditorTempIds.map((uid, idx) => {
        const u = getFcUserById(uid) || { name: uid, role: 'revisor' };
        return `
            <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 text-xs">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="w-5 h-5 rounded-full bg-brand-600 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">${idx + 1}</span>
                    <span class="font-bold text-gray-900 dark:text-white truncate">${escapeHtml(u.name)}</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-full ${u.role === 'finalizador' ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-200' : 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200'} font-bold">
                        ${u.role === 'finalizador' ? 'Finalizador' : 'Revisor'}
                    </span>
                </div>
                <div class="flex items-center gap-1 flex-shrink-0">
                    <button type="button" ${idx === 0 ? 'disabled' : ''} onclick="moveFcRouteStep(${idx}, -1)" class="p-1 text-gray-500 hover:text-brand-600 disabled:opacity-30" title="Subir"><i class="fa-solid fa-arrow-up"></i></button>
                    <button type="button" ${idx === fcRouteEditorTempIds.length - 1 ? 'disabled' : ''} onclick="moveFcRouteStep(${idx}, 1)" class="p-1 text-gray-500 hover:text-brand-600 disabled:opacity-30" title="Bajar"><i class="fa-solid fa-arrow-down"></i></button>
                    <button type="button" onclick="removeFcRouteStep(${idx})" class="p-1 text-gray-400 hover:text-red-500" title="Quitar"><i class="fa-solid fa-trash-can"></i></button>
                </div>
            </div>
        `;
    }).join('');
}

function addStepToFcRouteEditor() {
    const sel = document.getElementById('fcRouteAddUserSelect');
    if (!sel || !sel.value) return;
    fcRouteEditorTempIds.push(sel.value);
    renderFcRouteEditor();
}

function moveFcRouteStep(idx, delta) {
    const target = idx + delta;
    if (target < 0 || target >= fcRouteEditorTempIds.length) return;
    const [item] = fcRouteEditorTempIds.splice(idx, 1);
    fcRouteEditorTempIds.splice(target, 0, item);
    renderFcRouteEditor();
}

function removeFcRouteStep(idx) {
    const uid = fcRouteEditorTempIds[idx];
    const u = typeof getFcUserById === 'function' ? getFcUserById(uid) : null;
    if (!confirm(`¿Quitar a "${u ? u.name : 'este revisor'}" de la ruta?`)) return;
    fcRouteEditorTempIds.splice(idx, 1);
    renderFcRouteEditor();
}

async function saveFcRouteEditor() {
    if (!fcRouteEditorTempIds.length) {
        suiteAlert('La ruta debe tener al menos un revisor.');
        return;
    }
    if (!fcRouteEditorTargetInvoiceId) {
        saveFcDefaultRouteIds(fcRouteEditorTempIds, true);
        closeFcRouteModal();
        await syncFacturasCompraWithServer(false);
        showToast('Ruta secuencial por defecto actualizada');
        return;
    }

    const list = getFacturasCompraList();
    const inv = list.find(x => x.id === fcRouteEditorTargetInvoiceId);
    if (inv) {
        inv.routeUserIds = [...fcRouteEditorTempIds];
        if (inv.workflowStatus !== 'cerrada' && inv.currentStepIndex >= inv.routeUserIds.length) {
            inv.currentStepIndex = Math.max(0, inv.routeUserIds.length - 1);
        }
        const activeUser = getFcUserById(getFcActiveUserId());
        inv.history.push({
            at: formatFcTimestamp(new Date()),
            userId: activeUser ? activeUser.id : '',
            userName: activeUser ? activeUser.name : 'Usuario',
            action: 'ruta',
            comment: 'Secuencia de revisión modificada puntualmente: ' + inv.routeUserIds.map(id => getFcUserById(id)?.name || id).join(' → ')
        });
        inv.updatedAt = Date.now();
        saveFacturasCompraLocal(list);
        renderFacturasCompra();
        if (activeFcViewInvoiceId === inv.id) renderFcViewerWorkflowPanel(inv.id);
        await syncFacturasCompraWithServer(false);
    }
    closeFcRouteModal();
    showToast('Cadena de revisión actualizada para esta factura');
}

// --- GESTIÓN DE USUARIOS Y ROLES ---
function openFcUsersRolesModal() {
    document.getElementById('fcEditUserId').value = '';
    document.getElementById('fcEditUserName').value = '';
    document.getElementById('fcEditUserRole').value = 'revisor';
    renderFcUsersRolesList();
    document.getElementById('fcUsersRolesModal').classList.remove('hidden');
}

function closeFcUsersRolesModal() {
    document.getElementById('fcUsersRolesModal').classList.add('hidden');
}

function renderFcUsersRolesList() {
    const container = document.getElementById('fcUsersRolesListContainer');
    if (!container) return;
    const users = getFcUsersList();
    container.innerHTML = users.map(u => `
        <div class="flex items-center justify-between px-3 py-2.5 bg-white dark:bg-gray-800 text-xs">
            <div class="flex items-center gap-2">
                <span class="font-bold text-gray-900 dark:text-white">${escapeHtml(u.name)}</span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${u.role === 'finalizador' ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-200' : 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200'}">
                    ${u.role === 'finalizador' ? 'Finalizador (Contabilidad)' : 'Revisor en cadena'}
                </span>
            </div>
            <div class="flex items-center gap-1.5">
                <button type="button" onclick="editFcUserRoleRow('${escapeJs(u.id)}')" class="p-1.5 text-gray-500 hover:text-brand-600" title="Editar"><i class="fa-solid fa-pen"></i></button>
                ${users.length > 1 ? `<button type="button" onclick="deleteFcUserRoleRow('${escapeJs(u.id)}')" class="p-1.5 text-gray-400 hover:text-red-500" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>` : ''}
            </div>
        </div>
    `).join('');
}

function editFcUserRoleRow(userId) {
    const u = getFcUserById(userId);
    if (!u) return;
    document.getElementById('fcEditUserId').value = u.id;
    document.getElementById('fcEditUserName').value = u.name;
    document.getElementById('fcEditUserRole').value = u.role || 'revisor';
}

async function saveFcUserRoleForm(e) {
    e.preventDefault();
    const editId = document.getElementById('fcEditUserId').value.trim();
    const name = document.getElementById('fcEditUserName').value.trim();
    const role = document.getElementById('fcEditUserRole').value;
    if (!name) return;

    const users = getFcUsersList();
    if (editId) {
        const idx = users.findIndex(u => u.id === editId);
        if (idx !== -1) users[idx] = { ...users[idx], name, role };
    } else {
        users.push({
            id: 'fc_u_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4),
            name,
            role
        });
    }

    saveFcUsersList(users, true);
    document.getElementById('fcEditUserId').value = '';
    document.getElementById('fcEditUserName').value = '';
    document.getElementById('fcEditUserRole').value = 'revisor';
    renderFcUsersRolesList();
    renderFcActiveUserSelector();
    renderFacturasCompra();
    updateHomePendingFacturasBanner();
    await syncFacturasCompraWithServer(false);
    showToast(`Usuario "${name}" guardado`);
}

async function deleteFcUserRoleRow(userId) {
    const users = getFcUsersList();
    if (users.length <= 1) return;
    const target = getFcUserById(userId);
    if (!confirm(`¿Eliminar el usuario "${target ? target.name : ''}"?`)) return;

    const remaining = users.filter(u => u.id !== userId);
    saveFcUsersList(remaining, true);
    saveFcDefaultRouteIds(getFcDefaultRouteIds().filter(id => id !== userId), true);
    renderFcUsersRolesList();
    renderFcActiveUserSelector();
    renderFacturasCompra();
    updateHomePendingFacturasBanner();
    await syncFacturasCompraWithServer(false);
    showToast('Usuario eliminado');
}

// --- FILTRADO Y LISTADO PRINCIPAL DE FACTURAS ---
function getFilteredFacturasCompra() {
    const q = (document.getElementById('fcSearchInput')?.value || '').toLowerCase().trim();
    const yearFilter = document.getElementById('fcYearFilter')?.value || 'ALL';
    const wfFilter = document.getElementById('fcWorkflowFilter')?.value || 'ALL';
    const activeUserId = getFcActiveUserId();

    let list = getFacturasCompraList().filter(inv => {
        const yr = inv.pdfYearFolder || getFcYearFolderName(inv.uploadDate);
        if (yearFilter !== 'ALL' && yr !== yearFilter) return false;

        if (wfFilter === 'MY_TURN' && getInvoiceActiveUserId(inv) !== activeUserId) return false;
        if (wfFilter === 'IN_REVIEW' && inv.workflowStatus === 'cerrada') return false;
        if (wfFilter === 'WITH_INCIDENTS' && !hasInvoiceIncidents(inv)) return false;
        if (wfFilter === 'CLOSED' && inv.workflowStatus !== 'cerrada') return false;

        if (q) {
            const routeNames = inv.routeUserIds.map(id => getFcUserById(id)?.name || '').join(' ');
            const comments = (inv.history || []).map(h => `${h.userName || ''} ${h.comment || ''}`).join(' ');
            const hay = `${inv.title || ''} ${inv.pdfFileName || ''} ${inv.uploadedAtStr || inv.uploadDate || ''} ${routeNames} ${comments}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    list.sort((a, b) => {
        const cmp = ((a.updatedAt || a.createdAt || 0) - (b.updatedAt || b.createdAt || 0));
        return fcSortDesc ? -cmp : cmp;
    });
    return list;
}

function toggleFcSortOrder() {
    fcSortDesc = !fcSortDesc;
    const lbl = document.getElementById('fcSortOrderLabel');
    if (lbl) lbl.innerText = fcSortDesc ? 'Más recientes primero' : 'Más antiguos primero';
    fcCurrentPage = 1;
    renderFacturasCompra();
}

function changeFcPageSize(val) {
    fcPageSize = parseInt(val, 10) || 0;
    fcCurrentPage = 1;
    renderFacturasCompra();
}

function goToFcPage(p) {
    fcCurrentPage = Math.max(1, p);
    renderFacturasCompra();
}

function renderFacturasCompra() {
    const listContainer = document.getElementById('fcDocumentsListContainer');
    const countBadge = document.getElementById('fcFilteredCountBadge');
    const footerEl = document.getElementById('fcPaginationFooter');
    const yearSel = document.getElementById('fcYearFilter');
    if (!listContainer) return;

    const allItems = getFacturasCompraList();
    if (yearSel) {
        const prevYr = yearSel.value || 'ALL';
        const years = Array.from(new Set(allItems.map(x => x.pdfYearFolder || getFcYearFolderName(x.uploadDate)))).sort().reverse();
        yearSel.innerHTML = `<option value="ALL">Todos los años (${allItems.length})</option>` +
            years.map(y => `<option value="${escapeHtml(y)}">Año ${escapeHtml(y)}</option>`).join('');
        if (Array.from(yearSel.options).some(o => o.value === prevYr)) yearSel.value = prevYr;
    }

    const filtered = getFilteredFacturasCompra();
    if (countBadge) countBadge.innerText = filtered.length;

    if (filtered.length === 0) {
        listContainer.innerHTML = `<div class="py-10 text-center text-xs text-gray-400">No hay facturas PDF disponibles con los filtros actuales.</div>`;
        if (footerEl) footerEl.innerHTML = '';
        return;
    }

    const totalItems = filtered.length;
    const totalPages = fcPageSize > 0 ? Math.max(1, Math.ceil(totalItems / fcPageSize)) : 1;
    if (fcCurrentPage > totalPages) fcCurrentPage = totalPages;
    const startIdx = fcPageSize > 0 ? (fcCurrentPage - 1) * fcPageSize : 0;
    const visible = fcPageSize > 0 ? filtered.slice(startIdx, startIdx + fcPageSize) : filtered;
    const activeUserId = getFcActiveUserId();

    listContainer.innerHTML = visible.map(inv => {
        const turnUserId = getInvoiceActiveUserId(inv);
        const turnUser = turnUserId ? getFcUserById(turnUserId) : null;
        const isMyTurn = turnUserId === activeUserId;
        const isClosed = inv.workflowStatus === 'cerrada';
        const hasInc = hasInvoiceIncidents(inv);

        const chainHtml = inv.routeUserIds.map((uid, idx) => {
            const u = getFcUserById(uid) || { name: uid };
            const lastEv = [...(inv.history || [])].reverse().find(h => h.userId === uid && (h.action === 'validado' || h.action === 'incidencia' || h.action === 'cerrado'));
            if (isClosed || idx < inv.currentStepIndex) {
                if (lastEv && lastEv.action === 'incidencia') {
                    return `<span class="text-amber-700 dark:text-amber-300 font-bold">⚠ ${escapeHtml(u.name)}</span>`;
                }
                return `<span class="text-emerald-700 dark:text-emerald-300 font-bold">✓ ${escapeHtml(u.name)}</span>`;
            }
            if (idx === inv.currentStepIndex) {
                return `<span class="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-black">● ${escapeHtml(u.name)}</span>`;
            }
            return `<span class="text-gray-400">${escapeHtml(u.name)}</span>`;
        }).join(' <span class="text-gray-300">→</span> ');

        let statusBadge = `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">Turno: ${escapeHtml(turnUser ? turnUser.name : '-')}</span>`;
        if (isClosed) {
            statusBadge = `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">✓ Cerrada / Aceptada</span>`;
        } else if (isMyTurn) {
            statusBadge = `<span class="px-2 py-0.5 rounded-full text-[11px] font-black bg-amber-500 text-white animate-pulse">Tu turno de validar</span>`;
        }

        return `
        <div onclick="openFacturaPdfViewer('${escapeJs(inv.id)}')" class="cursor-pointer p-3.5 bg-white dark:bg-gray-800 hover:bg-blue-50/60 dark:hover:bg-gray-700/40 rounded-xl border ${isMyTurn ? 'border-amber-400 dark:border-amber-600 ring-1 ring-amber-300/60' : 'border-gray-200 dark:border-gray-700'} flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition shadow-2xs">
            <div class="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                <div class="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center text-lg flex-shrink-0">
                    <i class="fa-solid fa-file-pdf"></i>
                </div>
                <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="font-bold text-sm text-gray-900 dark:text-white truncate">${escapeHtml(inv.title || inv.pdfFileName || 'Factura PDF')}</span>
                        ${statusBadge}
                        ${hasInc ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">⚠ Con incidencia</span>' : ''}
                    </div>
                    <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                        <span class="font-mono">${escapeHtml(inv.pdfFileName || '')}</span>
                        ${inv.sizeStr ? `<span>· ${escapeHtml(inv.sizeStr)}</span>` : ''}
                        <span>· Subido: <strong>${escapeHtml(inv.uploadedAtStr || inv.uploadDate || '-')}</strong></span>
                    </div>
                    <div class="text-[11px] flex flex-wrap items-center gap-1 pt-0.5">
                        ${chainHtml}
                    </div>
                </div>
            </div>

            <div class="flex items-center gap-1.5 flex-shrink-0 self-end lg:self-center" onclick="event.stopPropagation()">
                <button type="button" onclick="openFacturaPdfViewer('${escapeJs(inv.id)}')" class="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-xs font-bold transition shadow-2xs flex items-center gap-1.5">
                    <i class="fa-solid fa-eye"></i> <span>${isMyTurn ? 'Revisar PDF' : 'Ver PDF'}</span>
                </button>
                <button type="button" onclick="openFcInvoiceRouteModal('${escapeJs(inv.id)}')" class="p-2 text-gray-500 hover:text-indigo-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition" title="Editar cadena puntual de esta factura">
                    <i class="fa-solid fa-route"></i>
                </button>
                <button type="button" onclick="deleteFacturaCompra('${escapeJs(inv.id)}')" class="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-gray-700 rounded-lg transition" title="Eliminar factura">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        </div>
        `;
    }).join('');

    if (footerEl) {
        if (fcPageSize === 0 || totalPages <= 1) {
            footerEl.innerHTML = `<div class="text-[11px] text-gray-400 text-right pt-2">Mostrando ${totalItems} documento(s)</div>`;
        } else {
            footerEl.innerHTML = `
                <div class="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-gray-100 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300">
                    <div>Mostrando <strong>${startIdx + 1}–${Math.min(startIdx + fcPageSize, totalItems)}</strong> de <strong>${totalItems}</strong> facturas</div>
                    <div class="flex items-center gap-1.5">
                        <button type="button" ${fcCurrentPage <= 1 ? 'disabled' : ''} onclick="goToFcPage(${fcCurrentPage - 1})" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 disabled:opacity-40 font-bold">Anterior</button>
                        <span class="px-2 font-bold">Página ${fcCurrentPage} de ${totalPages}</span>
                        <button type="button" ${fcCurrentPage >= totalPages ? 'disabled' : ''} onclick="goToFcPage(${fcCurrentPage + 1})" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 disabled:opacity-40 font-bold">Siguiente</button>
                    </div>
                </div>
            `;
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    setTimeout(async () => {
        await hydrateFcConfigFromIDB();
        if (typeof updateHomePendingFacturasBanner === 'function') {
            updateHomePendingFacturasBanner();
        }
    }, 100);
});
