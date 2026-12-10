// MÓDULO: FACTURAS DE COMPRA (CARPETA COMPARTIDA EN SERVIDOR + VISOR PDF PARA REVISORES)
// =========================================================================
const FC_STORAGE_KEY = 'solivent_facturas_compra_v1';
const FC_DELETED_KEY = 'solivent_facturas_compra_deleted_v1';
const FC_MASTER_FILENAME = 'facturas_compra_maestro.json';
const FC_DOCS_SUBFOLDER = 'PDFs';

let fcRootDirHandle = null;
let fcCurrentPage = 1;
let fcPageSize = 15;
let fcSortDesc = true;
let activeFcViewInvoiceId = null;
let activeFcViewPdfUrl = null;

function getFacturasCompraList() {
    try {
        const raw = localStorage.getItem(FC_STORAGE_KEY);
        const delSet = new Set(getDeletedFacturasCompraIds());
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.filter(x => x && !delSet.has(x.id)) : [];
    } catch (e) {
        return [];
    }
}

function saveFacturasCompraLocal(list) {
    const delSet = new Set(getDeletedFacturasCompraIds());
    const clean = (list || []).filter(x => x && !delSet.has(x.id));
    localStorage.setItem(FC_STORAGE_KEY, JSON.stringify(clean));
    if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB(FC_STORAGE_KEY, clean);
    if (typeof triggerSilentFolderMirrorBackup === 'function') triggerSilentFolderMirrorBackup();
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

// --- CONEXIÓN CARPETA COMPARTIDA EN SERVIDOR (File System Access API) ---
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
        if (banner) {
            banner.className = 'bg-white dark:bg-gray-800 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3';
        }
        iconBox.className = 'w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-lg flex-shrink-0';
        badge.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
        badge.innerText = `Conectada (${folderName || 'Facturas Compra'})`;
        if (linkBtn) {
            linkBtn.className = 'px-3.5 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 rounded-xl text-xs font-bold transition flex items-center gap-1.5';
        }
        if (btnText) btnText.innerText = 'Cambiar Carpeta';
        if (syncBtn) syncBtn.classList.remove('hidden');
        if (scanBtn) scanBtn.classList.remove('hidden');
    } else {
        if (banner) {
            banner.className = 'bg-amber-50/80 dark:bg-amber-950/25 p-4 rounded-2xl border border-amber-300 dark:border-amber-800 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3';
        }
        iconBox.className = 'w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-400 flex items-center justify-center text-lg flex-shrink-0';
        badge.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-600 text-white';
        badge.innerText = fcRootDirHandle ? 'Reconectar carpeta servidor' : 'Sin carpeta servidor vinculada';
        if (linkBtn) {
            linkBtn.className = 'px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center gap-2';
        }
        if (btnText) btnText.innerText = fcRootDirHandle ? 'Reconectar Carpeta' : 'Vincular Carpeta Servidor';
        if (syncBtn) syncBtn.classList.add('hidden');
        if (scanBtn) scanBtn.classList.add('hidden');
    }
}

async function ensureFcFolderPermission(requestInteractive = false) {
    if (!fcRootDirHandle) {
        fcRootDirHandle = await loadFcDirHandleFromIDB();
    }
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

async function connectFacturasCompraFolder() {
    if (!window.showDirectoryPicker) {
        alert('Tu navegador no admite acceso directo a carpetas locales o de red. Usa Google Chrome o Microsoft Edge.');
        return;
    }
    try {
        if (fcRootDirHandle) {
            const perm = await fcRootDirHandle.requestPermission({ mode: 'readwrite' });
            if (perm === 'granted') {
                updateFcServerStatusUI(true, fcRootDirHandle.name);
                await syncFacturasCompraWithServer(true);
                return;
            }
        }
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
        if (handle) {
            fcRootDirHandle = handle;
            await saveFcDirHandleToIDB(handle);
            updateFcServerStatusUI(true, handle.name);
            await syncFacturasCompraWithServer(true);
        }
    } catch (e) {
        if (e.name !== 'AbortError') console.warn(e);
    }
}

function sanitizeFcFileName(rawName) {
    return String(rawName || 'factura.pdf')
        .replace(/[<>:"/\\|?*]+/g, '_')
        .replace(/\s+/g, ' ')
        .trim();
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

async function storePdfInFcServerFolder(invId, uploadDate, fileBlob, origFileName) {
    const yearFolder = getFcYearFolderName(uploadDate);
    const safeBase = sanitizeFcFileName(origFileName || `${invId}.pdf`);
    const storedFileName = safeBase.toLowerCase().endsWith('.pdf') ? safeBase : `${safeBase}.pdf`;
    const relativePath = `${FC_DOCS_SUBFOLDER}/${yearFolder}/${storedFileName}`;

    await saveFcPdfFallbackIDB(invId, storedFileName, fileBlob);

    if (await ensureFcFolderPermission(false)) {
        try {
            const docsDir = await fcRootDirHandle.getDirectoryHandle(FC_DOCS_SUBFOLDER, { create: true });
            const yearDir = await docsDir.getDirectoryHandle(yearFolder, { create: true });
            const fh = await yearDir.getFileHandle(storedFileName, { create: true });
            const w = await fh.createWritable();
            await w.write(fileBlob);
            await w.close();
            return { storedFileName, relativePath, yearFolder, savedInServer: true };
        } catch (err) {
            console.warn('No se pudo guardar el PDF en la carpeta de red:', err);
        }
    }
    return { storedFileName, relativePath, yearFolder, savedInServer: false };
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
    if (cached && cached.blob) return cached.blob;

    return null;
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
        if (r && r.id && !deletedSet.has(r.id)) map.set(r.id, r);
    });
    (localList || []).forEach(l => {
        if (!l || !l.id || deletedSet.has(l.id)) return;
        if (!map.has(l.id)) {
            map.set(l.id, l);
        } else {
            const r = map.get(l.id);
            map.set(l.id, (l.updatedAt || 0) >= (r.updatedAt || 0) ? { ...l } : { ...r });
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
        try {
            const fh = await fcRootDirHandle.getFileHandle(FC_MASTER_FILENAME, { create: false });
            const file = await fh.getFile();
            const parsed = JSON.parse(await file.text());
            if (Array.isArray(parsed.facturas)) remoteList = parsed.facturas;
            if (Array.isArray(parsed.deletedIds)) remoteDeletedIds = parsed.deletedIds;
        } catch (notFoundErr) {}

        const mergedDeleted = Array.from(new Set([...getDeletedFacturasCompraIds(), ...remoteDeletedIds]));
        saveDeletedFacturasCompraIds(mergedDeleted);
        const deletedSet = new Set(mergedDeleted);

        const mergedList = mergeFacturasCompraArrays(getFacturasCompraList(), remoteList, deletedSet);
        saveFacturasCompraLocal(mergedList);

        const masterHandle = await fcRootDirHandle.getFileHandle(FC_MASTER_FILENAME, { create: true });
        const writable = await masterHandle.createWritable();
        await writable.write(JSON.stringify({
            app: 'Solivent_Facturas_Compra_Maestro',
            updatedAt: new Date().toISOString(),
            deletedIds: mergedDeleted,
            facturas: mergedList
        }, null, 2));
        await writable.close();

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
        const now = Date.now();

        const docsDir = await fcRootDirHandle.getDirectoryHandle(FC_DOCS_SUBFOLDER, { create: true });
        for await (const [yrName, yrHandle] of docsDir.entries()) {
            if (yrHandle.kind !== 'directory') continue;
            for await (const [fName, fHandle] of yrHandle.entries()) {
                if (fHandle.kind !== 'file' || !fName.toLowerCase().endsWith('.pdf')) continue;
                const key = `${yrName}/${fName.toLowerCase()}`;
                if (existingKeys.has(key)) continue;

                const file = await fHandle.getFile();
                const ts = file.lastModified || now;
                const ymd = new Date(ts).toISOString().slice(0, 10);
                const id = 'fc_' + ts + '_' + Math.random().toString(36).substr(2, 6);
                await saveFcPdfFallbackIDB(id, fName, file);

                added.push({
                    id,
                    title: fName.replace(/\.pdf$/i, ''),
                    pdfFileName: fName,
                    pdfRelativePath: `${FC_DOCS_SUBFOLDER}/${yrName}/${fName}`,
                    pdfYearFolder: yrName,
                    sizeStr: formatFcBytesSize(file.size),
                    uploadDate: ymd,
                    notes: '',
                    savedInServer: true,
                    createdAt: ts,
                    updatedAt: ts
                });
            }
        }

        if (added.length === 0) {
            if (notify) showToast('No se encontraron PDFs nuevos sin registrar en la carpeta');
            return;
        }

        saveFacturasCompraLocal([...added, ...list]);
        renderFacturasCompra();
        await syncFacturasCompraWithServer(false);
        if (notify) showToast(`${added.length} PDF(s) detectados e incorporados`);
    } catch (err) {
        console.error(err);
        if (notify) showToast('No se pudo explorar la carpeta del servidor');
    }
}

// --- INICIALIZACIÓN Y SUBIDA DE PDFs ---
async function initFacturasCompraModule() {
    setupFcDropZone();
    const connected = await ensureFcFolderPermission(false);
    if (connected) {
        await syncFacturasCompraWithServer(false);
    }
    renderFacturasCompra();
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
            if (files.length > 0) {
                await handleFacturasPdfUpload(files);
            } else {
                showToast('Suelta archivos PDF válidos');
            }
        });
    }
    if (inp && !inp.dataset.bound) {
        inp.dataset.bound = '1';
        inp.addEventListener('change', async e => {
            const files = Array.from(e.target?.files || []).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
            if (files.length > 0) {
                await handleFacturasPdfUpload(files);
            }
            inp.value = '';
        });
    }
}

async function handleFacturasPdfUpload(filesList) {
    if (!filesList || !filesList.length) return;

    const todayYmd = new Date().toISOString().slice(0, 10);
    const list = getFacturasCompraList();
    const addedRecords = [];

    for (const file of filesList) {
        const now = Date.now();
        const id = 'fc_' + now + '_' + Math.random().toString(36).substr(2, 6);
        const stored = await storePdfInFcServerFolder(id, todayYmd, file, file.name);

        addedRecords.push({
            id,
            title: file.name.replace(/\.pdf$/i, ''),
            pdfFileName: stored.storedFileName,
            pdfRelativePath: stored.relativePath,
            pdfYearFolder: stored.yearFolder,
            sizeStr: formatFcBytesSize(file.size),
            uploadDate: todayYmd,
            notes: '',
            savedInServer: stored.savedInServer,
            createdAt: now,
            updatedAt: now
        });
    }

    saveFacturasCompraLocal([...addedRecords, ...list]);
    fcCurrentPage = 1;
    renderFacturasCompra();

    if (await ensureFcFolderPermission(false)) {
        await syncFacturasCompraWithServer(false);
    }

    const savedInServerCount = addedRecords.filter(r => r.savedInServer).length;
    if (savedInServerCount > 0) {
        showToast(`${addedRecords.length} factura(s) PDF guardada(s) en la carpeta del servidor`);
    } else {
        showToast(`${addedRecords.length} PDF(s) añadidos (vincula la carpeta del servidor para guardarlos en red)`);
    }
}

function editFacturaCompraNote(fcId) {
    const list = getFacturasCompraList();
    const inv = list.find(x => x.id === fcId);
    if (!inv) return;

    const newTitle = prompt('Nombre / referencia visible de la factura:', inv.title || inv.pdfFileName || '');
    if (newTitle === null) return;
    const newNote = prompt('Nota breve para los revisores (opcional):', inv.notes || '');
    if (newNote === null) return;

    inv.title = newTitle.trim() || inv.pdfFileName || 'Factura PDF';
    inv.notes = newNote.trim();
    inv.updatedAt = Date.now();

    saveFacturasCompraLocal(list);
    renderFacturasCompra();
    syncFacturasCompraWithServer(false);
    showToast('Datos de revisión actualizados');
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

// --- VISOR INTEGRADO DE PDF PARA REVISORES ---
async function openFacturaPdfViewer(fcId) {
    const inv = getFacturasCompraList().find(x => x.id === fcId);
    if (!inv) return;

    activeFcViewInvoiceId = fcId;
    document.getElementById('fcViewerTitle').innerText = inv.title || inv.pdfFileName || 'Factura de Compra';
    document.getElementById('fcViewerSubtitle').innerText = `Archivo: ${inv.pdfFileName || '-'} · Incorporado: ${inv.uploadDate || '-'}${inv.notes ? ' · Nota: ' + inv.notes : ''}`;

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

        if (activeFcViewPdfUrl) {
            URL.revokeObjectURL(activeFcViewPdfUrl);
        }
        activeFcViewPdfUrl = URL.createObjectURL(blob);
        dlLink.href = activeFcViewPdfUrl;
        dlLink.download = inv.pdfFileName || `Factura_${inv.id}.pdf`;

        const arrayBuf = await blob.arrayBuffer();
        const pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuf) }).promise;
        const totalPages = pdfDoc.numPages;

        for (let pNum = 1; pNum <= totalPages; pNum++) {
            const page = await pdfDoc.getPage(pNum);
            const viewport = page.getViewport({ scale: 1.6 });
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

// --- FILTRADO Y LISTADO SIMPLE DE DOCUMENTOS PDF ---
function getFilteredFacturasCompra() {
    const q = (document.getElementById('fcSearchInput')?.value || '').toLowerCase().trim();
    const yearFilter = document.getElementById('fcYearFilter')?.value || 'ALL';

    let list = getFacturasCompraList().filter(inv => {
        const yr = inv.pdfYearFolder || getFcYearFolderName(inv.uploadDate);
        if (yearFilter !== 'ALL' && yr !== yearFilter) return false;
        if (q) {
            const hay = `${inv.title || ''} ${inv.pdfFileName || ''} ${inv.notes || ''} ${inv.uploadDate || ''}`.toLowerCase();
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
        listContainer.innerHTML = `
            <div class="py-10 text-center text-xs text-gray-400">
                No hay facturas PDF disponibles con los filtros actuales.
            </div>
        `;
        if (footerEl) footerEl.innerHTML = '';
        return;
    }

    const totalItems = filtered.length;
    const totalPages = fcPageSize > 0 ? Math.max(1, Math.ceil(totalItems / fcPageSize)) : 1;
    if (fcCurrentPage > totalPages) fcCurrentPage = totalPages;
    const startIdx = fcPageSize > 0 ? (fcCurrentPage - 1) * fcPageSize : 0;
    const visible = fcPageSize > 0 ? filtered.slice(startIdx, startIdx + fcPageSize) : filtered;

    listContainer.innerHTML = visible.map(inv => `
        <div onclick="openFacturaPdfViewer('${escapeJs(inv.id)}')" class="cursor-pointer p-3.5 bg-white dark:bg-gray-800 hover:bg-blue-50/60 dark:hover:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition shadow-2xs">
            <div class="flex items-center gap-3 min-w-0 flex-1">
                <div class="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center text-lg flex-shrink-0">
                    <i class="fa-solid fa-file-pdf"></i>
                </div>
                <div class="min-w-0 flex-1">
                    <div class="font-bold text-sm text-gray-900 dark:text-white truncate" title="${escapeHtml(inv.title || inv.pdfFileName || '')}">
                        ${escapeHtml(inv.title || inv.pdfFileName || 'Factura PDF')}
                    </div>
                    <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                        <span class="font-mono">${escapeHtml(inv.pdfFileName || '')}</span>
                        ${inv.sizeStr ? `<span>· ${escapeHtml(inv.sizeStr)}</span>` : ''}
                        <span>· Subido: ${escapeHtml(inv.uploadDate || '-')}</span>
                        <span class="px-1.5 py-0.2 rounded bg-gray-100 dark:bg-gray-700 font-semibold">Carpeta ${escapeHtml(inv.pdfYearFolder || getFcYearFolderName(inv.uploadDate))}</span>
                    </div>
                    ${inv.notes ? `<div class="text-xs text-amber-700 dark:text-amber-300 mt-1"><i class="fa-solid fa-comment-dots mr-1"></i>${escapeHtml(inv.notes)}</div>` : ''}
                </div>
            </div>

            <div class="flex items-center gap-1.5 flex-shrink-0 self-end sm:self-center" onclick="event.stopPropagation()">
                <button type="button" onclick="openFacturaPdfViewer('${escapeJs(inv.id)}')" class="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-xs font-bold transition shadow-2xs flex items-center gap-1.5">
                    <i class="fa-solid fa-eye"></i> <span>Ver PDF</span>
                </button>
                <button type="button" onclick="editFacturaCompraNote('${escapeJs(inv.id)}')" class="p-2 text-gray-500 hover:text-brand-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition" title="Editar nombre o nota para revisores">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button type="button" onclick="deleteFacturaCompra('${escapeJs(inv.id)}')" class="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-gray-700 rounded-lg transition" title="Eliminar factura">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        </div>
    `).join('');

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
