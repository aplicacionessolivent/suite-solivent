// --- MÓDULO DE PARTES DE TRABAJO (ARBORSYSTEMS Y MAQUINARIA INTERNA) ---
        // =========================================================================

        const DEFAULT_ARBOR_PIECES = [
            'Portle 0,50"',
            'Portle 0,75"',
            'Portle 1,50"',
            'Portle 8"',
            'PASW202 ( Junta exterior acoplador CR)',
            'PASW13 ( Aro del piston)',
            'PASW203 ( Junta interior acoplador CR)',
            'PASW204 ( Válvula retención)',
            'PASW217 ( Acoplador CR frontal)',
            'PAWP74 (acoplador martillo)',
            'PASW248-3 ( Check valve)',
            'PASW28 ( Tuerca palanca)',
            'PAWP71 ( Aguja perforador sacabocados antiguo)',
            'PAWP75-5 ( Punta del sacabocados nuevo)',
            'PASW243 Cuerpo principal -Main Body',
            'PASW66 Empuñaduras traseras',
            'PASW23 Muelle émbolo',
            'PASW218 Tapones',
            'PASW248 Acoplador CR superior de la pistola',
            'PASW209 Pivotes Palanca',
            'PASW226 Barrra enganche piston',
            'PASW242 Palanca',
            'PASW244 Pistón y cabeza sobresaliente',
            'PASKW203 Kit de mantenimiento'
        ];

        // --- Almacenamiento de archivos binarios (PDFs/Escaneos) en IndexedDB ---
        function openPartesDB() {
            return new Promise((resolve, reject) => {
                const req = indexedDB.open('SoliventPartesFilesDB', 1);
                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains('files')) {
                        db.createObjectStore('files', { keyPath: 'key' });
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
        }

        async function idbSaveFile(key, fileDataObj) {
            try {
                const db = await openPartesDB();
                return new Promise((resolve, reject) => {
                    const tx = db.transaction('files', 'readwrite');
                    tx.objectStore('files').put({ key, ...fileDataObj });
                    tx.oncomplete = () => resolve(true);
                    tx.onerror = () => reject(tx.error);
                });
            } catch (e) {
                console.warn('Error guardando archivo en IndexedDB:', e);
            }
        }

        async function idbGetFile(key) {
            try {
                const db = await openPartesDB();
                return new Promise((resolve, reject) => {
                    const tx = db.transaction('files', 'readonly');
                    const req = tx.objectStore('files').get(key);
                    req.onsuccess = () => resolve(req.result || null);
                    req.onerror = () => reject(req.error);
                });
            } catch (e) {
                return null;
            }
        }

        async function idbDeleteFile(key) {
            try {
                const db = await openPartesDB();
                const tx = db.transaction('files', 'readwrite');
                tx.objectStore('files').delete(key);
            } catch (e) {}
        }

        // --- Catálogos editables (Piezas ArborSystems y Maquinaria Interna) ---
        function getArborPiecesCatalog() {
            try {
                const stored = localStorage.getItem('solivent_arbor_pieces');
                if (!stored) {
                    localStorage.setItem('solivent_arbor_pieces', JSON.stringify(DEFAULT_ARBOR_PIECES));
                    return [...DEFAULT_ARBOR_PIECES];
                }
                const parsed = JSON.parse(stored);
                if (!Array.isArray(parsed) || parsed.length === 0) {
                    localStorage.setItem('solivent_arbor_pieces', JSON.stringify(DEFAULT_ARBOR_PIECES));
                    return [...DEFAULT_ARBOR_PIECES];
                }
                return parsed;
            } catch (e) {
                localStorage.setItem('solivent_arbor_pieces', JSON.stringify(DEFAULT_ARBOR_PIECES));
                return [...DEFAULT_ARBOR_PIECES];
            }
        }

        function saveArborPiecesCatalog(list) {
            localStorage.setItem('solivent_arbor_pieces', JSON.stringify(list));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_arbor_pieces', list);
            renderArborPiecesCatalog();
        }

        function resetArborPiecesDefault() {
            if (confirm('¿Restaurar el listado original de 24 piezas del Excel de ArborSystems?')) {
                saveArborPiecesCatalog([...DEFAULT_ARBOR_PIECES]);
                showToast('Listado de piezas restaurado');
            }
        }

        function addArborPieceCatalog(e) {
            e.preventDefault();
            const inp = document.getElementById('newArborPieceInput');
            const val = inp.value.trim();
            if (!val) return;
            const list = getArborPiecesCatalog();
            list.push(val);
            saveArborPiecesCatalog(list);
            inp.value = '';
            showToast('Pieza añadida al catálogo');
        }

        function editArborPieceCatalog(idx) {
            const list = getArborPiecesCatalog();
            const current = list[idx];
            if (!current) return;
            const updated = prompt('Editar nombre/código de pieza:', current);
            if (updated !== null && updated.trim()) {
                list[idx] = updated.trim();
                saveArborPiecesCatalog(list);
                showToast('Pieza actualizada');
            }
        }

        function deleteArborPieceCatalog(idx) {
            const list = getArborPiecesCatalog();
            if (confirm(`¿Eliminar "${list[idx]}" del listado de piezas?`)) {
                list.splice(idx, 1);
                saveArborPiecesCatalog(list);
                showToast('Pieza eliminada');
            }
        }

        function renderArborPiecesCatalog() {
            const container = document.getElementById('arborPiecesCatalogList');
            const footerEl = document.getElementById('arborPiecesPaginationFooter');
            if (!container) return;
            const list = getArborPiecesCatalog();
            if (list.length === 0) {
                if (footerEl) footerEl.innerHTML = '';
                container.innerHTML = '<div class="p-6 text-center text-xs text-gray-400">No hay piezas registradas en el catálogo.</div>';
                return;
            }
            const pageInfo = paginateSuiteList('arborPieces', list);
            if (footerEl) footerEl.innerHTML = buildSuitePaginationFooterHtml('arborPieces', pageInfo, 'piezas');

            container.innerHTML = pageInfo.visibleItems.map((piece, localIdx) => {
                const realIdx = pageInfo.startIndex + localIdx;
                return `
                    <div class="flex items-center justify-between p-3 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700/40 text-xs">
                        <div class="flex items-center gap-3 min-w-0">
                            <span class="font-mono font-bold text-gray-400 w-6 text-right">${realIdx + 1}.</span>
                            <span class="font-semibold text-gray-800 dark:text-gray-200 truncate">${escapeHtml(piece)}</span>
                        </div>
                        <div class="flex items-center gap-1.5 flex-shrink-0">
                            <button type="button" onclick="editArborPieceCatalog(${realIdx})" class="p-1.5 text-gray-400 hover:text-brand-600 transition" title="Editar"><i class="fa-solid fa-pen"></i></button>
                            <button type="button" onclick="deleteArborPieceCatalog(${realIdx})" class="p-1.5 text-gray-400 hover:text-red-500 transition" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        function getMaqCatalog() {
            try {
                const stored = localStorage.getItem('solivent_maquinaria_cat');
                if (!stored) return [];
                const parsed = JSON.parse(stored);
                return Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                return [];
            }
        }

        function saveMaqCatalog(list) {
            localStorage.setItem('solivent_maquinaria_cat', JSON.stringify(list));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_maquinaria_cat', list);
            renderMaqCatalog();
            renderHomeAlerts();
            if (typeof updateCalendarEvents === 'function') updateCalendarEvents();
        }

        function renewMaqExpiryPlusOneYear(machineId, fieldKey, labelName) {
            const list = getMaqCatalog();
            const item = list.find(m => m.id === machineId);
            if (!item || !item[fieldKey]) return;
            const parts = item[fieldKey].split('-').map(Number);
            if (parts.length !== 3) return;
            const nextDate = new Date(parts[0] + 1, parts[1] - 1, parts[2]);
            const yyyy = nextDate.getFullYear();
            const mm = String(nextDate.getMonth() + 1).padStart(2, '0');
            const dd = String(nextDate.getDate()).padStart(2, '0');
            item[fieldKey] = `${yyyy}-${mm}-${dd}`;
            saveMaqCatalog(list);
            showToast(`${labelName} de ${item.code} renovada hasta ${dd}/${mm}/${yyyy}`);
        }

        function getExpiryStatusInfo(dateStr, label) {
            if (!dateStr) return null;
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const parts = dateStr.split('-').map(Number);
            if (parts.length !== 3) return null;
            const target = new Date(parts[0], parts[1] - 1, parts[2]);
            const diffDays = Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
            const formattedDate = `${String(parts[2]).padStart(2, '0')}/${String(parts[1]).padStart(2, '0')}/${parts[0]}`;

            if (diffDays < 0) {
                return {
                    status: 'expired',
                    diffDays,
                    label,
                    formattedDate,
                    text: `${label}: VENCIDO (${formattedDate})`,
                    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200 border border-red-300 dark:border-red-700',
                    icon: 'fa-circle-exclamation text-red-600'
                };
            } else if (diffDays <= 30) {
                return {
                    status: 'warning',
                    diffDays,
                    label,
                    formattedDate,
                    text: `${label}: en ${diffDays === 0 ? 'HOY' : diffDays + 'd'} (${formattedDate})`,
                    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 border border-amber-300 dark:border-amber-700',
                    icon: 'fa-triangle-exclamation text-amber-600'
                };
            } else {
                return {
                    status: 'ok',
                    diffDays,
                    label,
                    formattedDate,
                    text: `${label}: ${formattedDate}`,
                    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800',
                    icon: 'fa-circle-check text-emerald-600'
                };
            }
        }

        function getUpcomingMaqExpiries() {
            const alerts = [];
            getMaqCatalog().forEach(m => {
                [
                    getExpiryStatusInfo(m.itvDate, 'ITV'),
                    getExpiryStatusInfo(m.insuranceDate, 'Seguro'),
                    getExpiryStatusInfo(m.maintDate, 'Revisión')
                ].forEach(info => {
                    if (info && (info.status === 'expired' || info.status === 'warning')) {
                        alerts.push({ machine: m, info });
                    }
                });
            });
            return alerts.sort((a, b) => a.info.diffDays - b.info.diffDays);
        }

        function addMaqCatalogItem(e) {
            e.preventDefault();
            const code = document.getElementById('newMaqCode').value.trim();
            const name = document.getElementById('newMaqName').value.trim();
            const notes = document.getElementById('newMaqNotes').value.trim();
            const itvDate = document.getElementById('newMaqItvDate')?.value || '';
            const insuranceDate = document.getElementById('newMaqInsuranceDate')?.value || '';
            const maintDate = document.getElementById('newMaqMaintDate')?.value || '';
            if (!code || !name) return;

            const list = getMaqCatalog();
            list.push({
                id: Math.random().toString(36).substr(2, 9),
                code,
                name,
                notes,
                itvDate,
                insuranceDate,
                maintDate
            });
            saveMaqCatalog(list);

            document.getElementById('newMaqCode').value = '';
            document.getElementById('newMaqName').value = '';
            document.getElementById('newMaqNotes').value = '';
            if (document.getElementById('newMaqItvDate')) document.getElementById('newMaqItvDate').value = '';
            if (document.getElementById('newMaqInsuranceDate')) document.getElementById('newMaqInsuranceDate').value = '';
            if (document.getElementById('newMaqMaintDate')) document.getElementById('newMaqMaintDate').value = '';
            showToast('Máquina añadida al inventario');
        }

        function editMaqCatalogItem(id) {
            const list = getMaqCatalog();
            const item = list.find(m => m.id === id);
            if (!item) return;
            document.getElementById('editMaqCatId').value = item.id;
            document.getElementById('editMaqCatCode').value = item.code || '';
            document.getElementById('editMaqCatName').value = item.name || '';
            document.getElementById('editMaqCatNotes').value = item.notes || '';
            document.getElementById('editMaqCatItv').value = item.itvDate || '';
            document.getElementById('editMaqCatInsurance').value = item.insuranceDate || '';
            document.getElementById('editMaqCatMaint').value = item.maintDate || '';
            document.getElementById('editMaqCatalogModal').classList.remove('hidden');
        }

        function closeEditMaqCatalogModal() {
            document.getElementById('editMaqCatalogModal').classList.add('hidden');
        }

        function saveEditedMaqCatalogItem(e) {
            e.preventDefault();
            const id = document.getElementById('editMaqCatId').value;
            const list = getMaqCatalog();
            const item = list.find(m => m.id === id);
            if (!item) return;

            item.code = document.getElementById('editMaqCatCode').value.trim();
            item.name = document.getElementById('editMaqCatName').value.trim();
            item.notes = document.getElementById('editMaqCatNotes').value.trim();
            item.itvDate = document.getElementById('editMaqCatItv').value;
            item.insuranceDate = document.getElementById('editMaqCatInsurance').value;
            item.maintDate = document.getElementById('editMaqCatMaint').value;

            saveMaqCatalog(list);
            closeEditMaqCatalogModal();
            showToast('Máquina y vencimientos actualizados');
        }

        function deleteMaqCatalogItem(id) {
            if (confirm('¿Eliminar esta máquina del inventario?')) {
                const list = getMaqCatalog().filter(m => m.id !== id);
                saveMaqCatalog(list);
                showToast('Máquina eliminada');
            }
        }

        function renderMaqCatalog() {
            const container = document.getElementById('maqCatalogList');
            const summaryBox = document.getElementById('maqExpirySummaryBadges');
            if (!container) return;
            const list = getMaqCatalog();

            let expiredCount = 0;
            let warningCount = 0;
            list.forEach(m => {
                [getExpiryStatusInfo(m.itvDate, 'ITV'), getExpiryStatusInfo(m.insuranceDate, 'Seguro'), getExpiryStatusInfo(m.maintDate, 'Revisión')].forEach(inf => {
                    if (inf?.status === 'expired') expiredCount++;
                    else if (inf?.status === 'warning') warningCount++;
                });
            });

            if (summaryBox) {
                summaryBox.innerHTML = `
                    <span class="px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">Total: ${list.length}</span>
                    ${expiredCount > 0 ? `<span class="px-2.5 py-1 rounded-full bg-red-100 text-red-800 border border-red-300"><i class="fa-solid fa-circle-exclamation mr-1"></i>${expiredCount} Vencido(s)</span>` : ''}
                    ${warningCount > 0 ? `<span class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300"><i class="fa-solid fa-triangle-exclamation mr-1"></i>${warningCount} Próximo(s) (&le;30d)</span>` : ''}
                `;
            }

            const footerEl = document.getElementById('maqCatalogPaginationFooter');
            if (list.length === 0) {
                if (footerEl) footerEl.innerHTML = '';
                container.innerHTML = '<div class="p-6 text-center text-xs text-gray-400">No hay máquinas dadas de alta todavía. Añade arriba el Nº interno/serie y modelo de vuestras máquinas.</div>';
                return;
            }
            const pageInfo = paginateSuiteList('maqCatalog', list);
            if (footerEl) footerEl.innerHTML = buildSuitePaginationFooterHtml('maqCatalog', pageInfo, 'máquinas / vehículos');

            container.innerHTML = pageInfo.visibleItems.map(m => {
                const badges = [
                    getExpiryStatusInfo(m.itvDate, 'ITV'),
                    getExpiryStatusInfo(m.insuranceDate, 'Seguro'),
                    getExpiryStatusInfo(m.maintDate, 'Revisión')
                ].filter(Boolean);

                return `
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700/40 text-xs">
                        <div class="space-y-1.5 min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2">
                                <span class="px-2 py-0.5 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-mono font-bold rounded">${escapeHtml(m.code)}</span>
                                <span class="font-bold text-gray-800 dark:text-gray-200">${escapeHtml(m.name)}</span>
                                ${m.notes ? `<span class="text-gray-400 italic">(${escapeHtml(m.notes)})</span>` : ''}
                            </div>
                            ${badges.length > 0 ? `
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${badges.map(b => `<span class="px-2 py-0.5 rounded-md text-[11px] font-semibold flex items-center gap-1 ${b.badgeClass}"><i class="fa-solid ${b.icon}"></i>${escapeHtml(b.text)}</span>`).join('')}
                                </div>
                            ` : '<div class="text-[11px] text-gray-400 italic">Sin fechas de vencimiento configuradas</div>'}
                        </div>
                        <div class="flex flex-wrap items-center gap-1.5 self-end sm:self-center flex-shrink-0">
                            ${m.itvDate ? `<button type="button" onclick="renewMaqExpiryPlusOneYear('${m.id}', 'itvDate', 'ITV')" class="px-2 py-1.5 bg-purple-50 hover:bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-700 rounded-lg font-bold transition flex items-center gap-1" title="Renovar fecha de ITV +1 año"><i class="fa-solid fa-rotate"></i> ITV +1a</button>` : ''}
                            ${m.insuranceDate ? `<button type="button" onclick="renewMaqExpiryPlusOneYear('${m.id}', 'insuranceDate', 'Seguro')" class="px-2 py-1.5 bg-orange-50 hover:bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-700 rounded-lg font-bold transition flex items-center gap-1" title="Renovar fecha de Seguro +1 año"><i class="fa-solid fa-rotate"></i> Seguro +1a</button>` : ''}
                            ${m.maintDate ? `<button type="button" onclick="renewMaqExpiryPlusOneYear('${m.id}', 'maintDate', 'Revisión')" class="px-2 py-1.5 bg-teal-50 hover:bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-700 rounded-lg font-bold transition flex items-center gap-1" title="Renovar fecha de Revisión +1 año"><i class="fa-solid fa-rotate"></i> Rev. +1a</button>` : ''}
                            <button type="button" onclick="editMaqCatalogItem('${m.id}')" class="px-2.5 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-brand-50 text-gray-700 dark:text-gray-200 hover:text-brand-600 rounded-lg font-semibold transition flex items-center gap-1" title="Editar máquina y fechas">
                                <i class="fa-solid fa-pen"></i> Editar
                            </button>
                            <button type="button" onclick="deleteMaqCatalogItem('${m.id}')" class="p-1.5 text-gray-400 hover:text-red-500"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        // --- Navegación interna de Reparaciones de ArborSystems ---
        function switchArborSubTool(subKey) {
            const targetKey = (subKey === 'cat_arbor') ? 'cat_arbor' : 'arbor';
            const keys = ['arbor', 'cat_arbor'];
            keys.forEach(k => {
                const btn = document.getElementById(`arborSubBtn_${k}`);
                const view = document.getElementById(`partesView_${k}`);
                if (btn) {
                    btn.className = (k === targetKey)
                        ? 'arbor-subtool-btn px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 bg-brand-600 text-white shadow-sm whitespace-nowrap'
                        : 'arbor-subtool-btn px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 whitespace-nowrap';
                }
                if (view) {
                    if (k === targetKey) view.classList.remove('hidden');
                    else view.classList.add('hidden');
                }
            });
            try { updateGeminiStatusIndicator(); } catch (e) {}
            try { if (typeof refreshExportGeminiBadge === 'function') refreshExportGeminiBadge(); } catch (e) {}
            if (targetKey === 'arbor') {
                initArborDropZone();
                renderArborPartes();
            } else if (targetKey === 'cat_arbor') {
                renderArborPiecesCatalog();
            }
        }

        // --- Navegación interna de Maquinaria y Vehículos ---
        function switchMaqSubTool(subKey) {
            const keys = ['maq', 'cat_maq'];
            keys.forEach(k => {
                const btn = document.getElementById(`maqSubBtn_${k}`);
                const view = document.getElementById(`partesView_${k}`);
                if (btn && view) {
                    if (k === subKey) {
                        btn.className = 'maq-subtool-btn px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 bg-brand-600 text-white shadow-sm whitespace-nowrap';
                        view.classList.remove('hidden');
                    } else {
                        btn.className = 'maq-subtool-btn px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 whitespace-nowrap';
                        view.classList.add('hidden');
                    }
                }
            });
            updateGeminiStatusIndicator();
            if (typeof refreshExportGeminiBadge === 'function') refreshExportGeminiBadge();
            if (subKey === 'maq') renderMaqPartes();
            if (subKey === 'cat_maq') renderMaqCatalog();
        }

        function switchPartesSubTool(subKey) {
            if (subKey === 'arbor' || subKey === 'cat_arbor') {
                switchTab('arbor');
                switchArborSubTool(subKey);
            } else {
                switchTab('maquinaria');
                switchMaqSubTool(subKey);
            }
        }

        function populatePartesDatalists() {
            const contacts = getContacts();
            const staffList = document.getElementById('staffDatalist');
            const provList = document.getElementById('providersDatalist');
            if (staffList) {
                staffList.innerHTML = contacts
                    .filter(c => c.category === 'Equipo / Personal')
                    .map(c => `<option value="${escapeHtml(c.name)}">`).join('');
            }
            if (provList) {
                provList.innerHTML = contacts
                    .filter(c => c.category === 'Proveedores' || c.category === 'Subcontratas')
                    .map(c => `<option value="${escapeHtml(c.company || c.name)}">`).join('');
            }
        }

        // --- Configuración API Key Gemini ---
        function updateGeminiStatusIndicator() {
            const key = localStorage.getItem('solivent_gemini_api_key');
            ['geminiKeyStatusDot', 'geminiKeyStatusDotMaq'].forEach(dotId => {
                const dot = document.getElementById(dotId);
                if (dot) {
                    dot.className = key ? 'w-2 h-2 rounded-full bg-green-500' : 'w-2 h-2 rounded-full bg-gray-400';
                }
            });
        }

        function openGeminiConfigModal() {
            document.getElementById('geminiApiKeyInput').value = localStorage.getItem('solivent_gemini_api_key') || '';
            document.getElementById('geminiConfigModal').classList.remove('hidden');
        }

        function closeGeminiConfigModal() {
            document.getElementById('geminiConfigModal').classList.add('hidden');
        }

        async function testGeminiApiKey() {
            const val = document.getElementById('geminiApiKeyInput').value.trim();
            const resBox = document.getElementById('geminiTestResult');
            resBox.classList.remove('hidden', 'bg-red-100', 'text-red-700', 'bg-green-100', 'text-green-700');
            if (!val) {
                resBox.classList.add('bg-red-100', 'text-red-700');
                resBox.innerText = 'Introduce primero una clave para probarla.';
                return;
            }

            const btn = document.getElementById('btnTestGeminiKey');
            btn.disabled = true;
            btn.innerText = 'Probando...';
            try {
                const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-goog-api-key': val
                    },
                    body: JSON.stringify({ contents: [{ parts: [{ text: 'Responde solo OK' }] }] })
                });
                if (resp.ok) {
                    resBox.classList.add('bg-green-100', 'text-green-700');
                    resBox.innerText = '¡Conexión correcta! La clave funciona perfectamente.';
                } else {
                    const err = await resp.json().catch(() => ({}));
                    resBox.classList.add('bg-red-100', 'text-red-700');
                    resBox.innerText = 'Clave rechazada por Google: ' + (err.error?.message || resp.status);
                }
            } catch (e) {
                resBox.classList.add('bg-red-100', 'text-red-700');
                resBox.innerText = 'Error de red: el servidor/firewall bloquea la salida a generativelanguage.googleapis.com.';
            } finally {
                btn.disabled = false;
                btn.innerText = 'Probar Clave';
            }
        }

        function syncInlineGeminiKey(val) {
            const clean = (val || '').trim();
            if (clean) {
                localStorage.setItem('solivent_gemini_api_key', clean);
            } else {
                localStorage.removeItem('solivent_gemini_api_key');
            }
            const a = document.getElementById('arborInlineApiKey');
            const m = document.getElementById('maqInlineApiKey');
            const g = document.getElementById('geminiApiKeyInput');
            if (a && a.value !== clean) a.value = clean;
            if (m && m.value !== clean) m.value = clean;
            if (g && g.value !== clean) g.value = clean;
            updateGeminiStatusIndicator(); if (typeof refreshExportGeminiBadge === 'function') refreshExportGeminiBadge();
        }

        function saveGeminiApiKey() {
            const val = document.getElementById('geminiApiKeyInput').value.trim();
            syncInlineGeminiKey(val);
            showToast(val ? 'API Key de Gemini guardada' : 'API Key eliminada');
            closeGeminiConfigModal();
        }

        // =========================================================================
        // --- SUBMÓDULO A: PARTES DE REPARACIÓN ARBORSYSTEMS ---
        // =========================================================================
        function getArborPartes() {
            try {
                const stored = localStorage.getItem('solivent_partes_arbor');
                if (!stored) return [];
                const parsed = JSON.parse(stored);
                return Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                return [];
            }
        }

        function saveArborPartes(list) {
            localStorage.setItem('solivent_partes_arbor', JSON.stringify(list));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_partes_arbor', list);
            if (typeof triggerSilentFolderMirrorBackup === 'function') triggerSilentFolderMirrorBackup();
            renderArborPartes();
        }

        function initArborDropZone() {
            const arborDropZone = document.getElementById('arborDropZone');
            const arborPresupInput = document.getElementById('arborPresupInput');
            if (!arborDropZone || !arborPresupInput) return;

            if (!arborDropZone.dataset.arborBound) {
                arborDropZone.dataset.arborBound = '1';
                ['dragenter', 'dragover'].forEach(name => {
                    arborDropZone.addEventListener(name, (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        arborDropZone.classList.add('drag-over');
                    });
                });
                ['dragleave', 'drop'].forEach(name => {
                    arborDropZone.addEventListener(name, (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        arborDropZone.classList.remove('drag-over');
                    });
                });
                arborDropZone.addEventListener('drop', (e) => {
                    const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []).filter(
                        f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
                    );
                    if (files.length > 0) {
                        handleArborPresupUpload(files);
                    } else {
                        showToast('Suelta un archivo PDF válido');
                    }
                });
            }

            if (!arborPresupInput.dataset.arborBound) {
                arborPresupInput.dataset.arborBound = '1';
                arborPresupInput.addEventListener('change', (e) => {
                    const files = Array.from((e.target && e.target.files) || []).filter(
                        f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
                    );
                    if (files.length > 0) handleArborPresupUpload(files);
                    arborPresupInput.value = '';
                });
            }
        }

        initArborDropZone();
        document.addEventListener('DOMContentLoaded', initArborDropZone);

        async function handleArborPresupUpload(files) {
            let lastCreatedId = null;
            for (const file of files) {
                try {
                    const arrayBuffer = await file.arrayBuffer();
                    const meta = await extractDocMeta(arrayBuffer);
                    const lines = await extractLinesFromPdf(arrayBuffer);

                    // Intentar detectar referencia del equipo del PDF
                    let equipoStr = '';
                    try {
                        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
                        const page = await pdf.getPage(1);
                        const tc = await page.getTextContent();
                        const fullTxt = tc.items.map(s => s.str).join(' ');
                        const mEq = fullTxt.match(/Reparaci[oó]n\s+Equipo\s+([^\s]+(?:\s+[^\s]+)?)/i);
                        if (mEq) equipoStr = mEq[1].trim();
                    } catch (e) {}

                    const id = 'arb_' + Math.random().toString(36).substr(2, 9);
                    const rawClientLines = Array.isArray(meta.clientRawLines) && meta.clientRawLines.length > 0
                        ? meta.clientRawLines
                        : (meta.client || '').split('\n').map(l => l.trim()).filter(Boolean);
                    const clientCompanyLine = (rawClientLines[1] && rawClientLines[1].trim())
                        ? rawClientLines[1].trim()
                        : (rawClientLines[0] || file.name.replace(/\.[^/.]+$/, ""));
                    const docNum = meta.docNum || String(Date.now()).slice(-4);

                    // Por defecto no se marca ninguna pieza automáticamente
                    const usedPieces = {};

                    await idbSaveFile(`arbor_orig_${id}`, {
                        name: file.name,
                        type: 'application/pdf',
                        buffer: arrayBuffer
                    });

                    const newParte = {
                        id,
                        numParte: docNum,
                        originalFileName: file.name,
                        cliente: clientCompanyLine,
                        clienteFull: meta.client || '',
                        equipo: equipoStr,
                        extractedLines: lines || [],
                        tecnico: '',
                        fechaRep: '',
                        descRep: '',
                        usedPieces,
                        observaciones: '',
                        reparado: false,
                        hasScan: false,
                        scanName: '',
                        createdAt: new Date().toISOString()
                    };

                    const list = getArborPartes();
                    list.unshift(newParte);
                    saveArborPartes(list);
                    lastCreatedId = id;
                } catch (err) {
                    console.error(err);
                    showToast(`Error al procesar ${file.name}`);
                }
            }

            if (lastCreatedId) {
                showToast('Presupuesto convertido a Parte de Trabajo');
                openArborParteModal(lastCreatedId);
            }
        }

        function renderArborPartes() {
            const container = document.getElementById('arborPartesList');
            if (!container) return;
            const search = (document.getElementById('arborParteSearch')?.value || '').toLowerCase().trim();
            const textFiltered = getArborPartes().filter(p =>
                (p.numParte && p.numParte.toLowerCase().includes(search)) ||
                (p.cliente && p.cliente.toLowerCase().includes(search)) ||
                (p.equipo && p.equipo.toLowerCase().includes(search)) ||
                (p.tecnico && p.tecnico.toLowerCase().includes(search))
            );
            const list = applySuiteDateFilterAndSort('arborPartes', textFiltered, p => p.fechaRep || p.createdAt || '');

            const footerEl = document.getElementById('arborPartesPaginationFooter');
            if (list.length === 0) {
                if (footerEl) footerEl.innerHTML = '';
                container.innerHTML = `
                    <div class="text-center py-10 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 text-xs text-gray-400">
                        <i class="fa-solid fa-folder-open text-3xl mb-2 text-gray-300 dark:text-gray-600"></i>
                        <p>No hay partes de reparación ArborSystems registrados.</p>
                    </div>
                `;
                return;
            }

            const pageInfo = paginateSuiteList('arborPartes', list);
            if (footerEl) footerEl.innerHTML = buildSuitePaginationFooterHtml('arborPartes', pageInfo, 'partes');

            container.innerHTML = pageInfo.visibleItems.map(p => {
                const isCompleted = Boolean(p.tecnico || p.fechaRep || p.descRep);
                const piecesCount = Object.keys(p.usedPieces || {}).filter(k => p.usedPieces[k]).length;
                return `
                    <div class="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div class="space-y-1 min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2">
                                <span class="px-2.5 py-0.5 bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 font-mono font-bold text-xs rounded-lg">Parte Nº ${escapeHtml(p.numParte)}</span>
                                ${p.equipo ? `<span class="px-2 py-0.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-semibold text-xs rounded-lg">Equipo: ${escapeHtml(p.equipo)}</span>` : ''}
                                ${p.reparado ? '<span class="px-2.5 py-0.5 bg-emerald-600 text-white text-[11px] font-extrabold rounded-full shadow-xs"><i class="fa-solid fa-circle-check mr-1"></i>REPARADO</span>' : ''}
                                ${isCompleted
                                    ? '<span class="px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-[11px] font-bold rounded-full">Cumplimentado</span>'
                                    : '<span class="px-2 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[11px] font-bold rounded-full">Pendiente taller</span>'}
                                ${p.hasScan ? '<span class="px-2 py-0.5 bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 text-[11px] font-bold rounded-full"><i class="fa-solid fa-paperclip mr-1"></i>Escaneo adjunto</span>' : ''}
                            </div>
                            <div class="font-bold text-sm text-gray-900 dark:text-white truncate">${escapeHtml(p.cliente)}</div>
                            <div class="text-xs text-gray-500 dark:text-gray-400 flex flex-wrap gap-x-4 gap-y-1">
                                <span><i class="fa-solid fa-user-gear mr-1 text-gray-400"></i>Técnico: <strong>${escapeHtml(p.tecnico || 'Sin asignar')}</strong></span>
                                <span><i class="fa-regular fa-calendar mr-1 text-gray-400"></i>Fecha rep.: <strong>${escapeHtml(p.fechaRep || 'Sin fecha')}</strong></span>
                                <span><i class="fa-solid fa-gears mr-1 text-gray-400"></i>Piezas marcadas: <strong>${piecesCount}</strong></span>
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
                            <button type="button" onclick="sendArborParteByMailWithPdf('${p.id}')" class="px-2.5 py-2 bg-brand-50 dark:bg-brand-900/30 hover:bg-brand-100 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700 text-xs font-bold rounded-lg transition flex items-center gap-1" title="Generar PDF del parte y abrir redacción de correo con el PDF ya adjunto">
                                <i class="fa-solid fa-paper-plane"></i> Email + PDF
                            </button>
                            <button type="button" onclick="openQuickMessageFromArbor('${p.id}')" class="p-2 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700 text-xs font-bold rounded-lg transition flex items-center gap-1" title="Copiar aviso rápido por Email o WhatsApp para este cliente">
                                <i class="fa-solid fa-comment-dots"></i> Avisar
                            </button>
                            <button type="button" onclick="sendArborParteToExpedition('${p.id}')" class="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg transition shadow-xs flex items-center gap-1.5" title="Enviar este equipo reparado al módulo de Albaranes / Expediciones para preparar su Checklist y etiqueta">
                                <i class="fa-solid fa-truck-fast"></i> Preparar Envío / Checklist
                            </button>
                            <button type="button" onclick="openArborParteModal('${p.id}')" class="px-3 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 text-xs font-bold rounded-lg transition flex items-center gap-1.5">
                                <i class="fa-solid fa-pen-to-square text-brand-600"></i> Editar / Taller
                            </button>
                            <button type="button" onclick="generateArborPartePdf('${p.id}', false)" class="px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg transition shadow-xs flex items-center gap-1.5" title="Guardar el parte completo como archivo PDF">
                                <i class="fa-solid fa-file-pdf"></i> Guardar como PDF
                            </button>
                            <button type="button" onclick="generateArborPartePdf('${p.id}', true)" class="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition shadow-xs flex items-center gap-1.5" title="Imprimir directamente el parte completo">
                                <i class="fa-solid fa-print"></i> Imprimir
                            </button>
                            <button type="button" onclick="deleteArborParte('${p.id}')" class="p-2 text-gray-400 hover:text-red-500 transition" title="Eliminar parte">
                                <i class="fa-solid fa-trash-can"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        let currentArborModalPiecesState = {};

        async function openArborParteModal(id) {
            populatePartesDatalists();
            const parte = getArborPartes().find(p => p.id === id);
            if (!parte) return;

            document.getElementById('arborEditId').value = parte.id;
            document.getElementById('arborNumParte').value = parte.numParte || '';
            document.getElementById('arborEquipo').value = parte.equipo || '';
            document.getElementById('arborCliente').value = parte.cliente || '';
            document.getElementById('arborTecnico').value = parte.tecnico || '';
            document.getElementById('arborFechaRep').value = parte.fechaRep || '';
            document.getElementById('arborDescRep').value = parte.descRep || '';
            document.getElementById('arborObservaciones').value = parte.observaciones || '';
            const repChk = document.getElementById('arborReparado');
            if (repChk) {
                repChk.checked = Boolean(parte.reparado);
                updateArborReparadoBoxStyle(Boolean(parte.reparado));
            }
            document.getElementById('arborPieceFilterInput').value = '';

            currentArborModalPiecesState = JSON.parse(JSON.stringify(parte.usedPieces || {}));
            renderArborModalPieces();

            const scanStatus = document.getElementById('arborScanStatus');
            if (parte.hasScan) {
                scanStatus.innerHTML = `
                    <span class="font-semibold text-emerald-700 dark:text-emerald-300"><i class="fa-solid fa-circle-check mr-1"></i> Archivo adjunto: ${escapeHtml(parte.scanName || 'Parte_escaneado')}</span>
                    <button type="button" onclick="downloadSavedScan('arbor_scan_${parte.id}', '${escapeJs(parte.scanName || 'parte_escaneado')}')" class="text-brand-600 font-bold hover:underline">Ver / Descargar escaneo</button>
                `;
            } else {
                scanStatus.innerHTML = '<span>Ningún documento escaneado adjunto todavía.</span>';
            }

            const inlineArbKey = document.getElementById('arborInlineApiKey');
            if (inlineArbKey) inlineArbKey.value = localStorage.getItem('solivent_gemini_api_key') || '';
            document.getElementById('arborParteModal').classList.remove('hidden');
        }

        function closeArborParteModal() {
            document.getElementById('arborParteModal').classList.add('hidden');
        }

        function renderArborModalPieces() {
            const container = document.getElementById('arborModalPiecesContainer');
            const filter = (document.getElementById('arborPieceFilterInput')?.value || '').toLowerCase().trim();
            const catalog = getArborPiecesCatalog();
            const masterChk = document.getElementById('chkToggleAllArborPieces');
            if (masterChk) {
                masterChk.checked = catalog.length > 0 && catalog.every(p => Object.prototype.hasOwnProperty.call(currentArborModalPiecesState, p));
            }

            const filtered = catalog.filter(p => p.toLowerCase().includes(filter));
            container.innerHTML = filtered.map((piece, i) => {
                const isChecked = Object.prototype.hasOwnProperty.call(currentArborModalPiecesState, piece);
                const qtyVal = isChecked ? currentArborModalPiecesState[piece] : '';
                const safeId = `arb_piece_${i}`;
                return `
                    <div class="flex items-center justify-between gap-2 p-2 hover:bg-gray-50 dark:hover:bg-gray-700/40 text-xs border-b border-r border-gray-100 dark:border-gray-700">
                        <label class="inline-flex items-center gap-2 cursor-pointer min-w-0 flex-1 select-none">
                            <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="toggleArborModalPiece('${escapeJs(piece)}', this.checked)" class="w-4 h-4 text-brand-600 rounded border-gray-300 flex-shrink-0">
                            <span class="truncate text-gray-800 dark:text-gray-200 font-medium" title="${escapeHtml(piece)}">${escapeHtml(piece)}</span>
                        </label>
                        <input type="text" value="${escapeHtml(qtyVal)}" placeholder="Cant." oninput="updateArborModalPieceQty('${escapeJs(piece)}', this.value)" class="w-14 px-1.5 py-1 border border-gray-300 dark:border-gray-600 rounded bg-gray-50 dark:bg-gray-700 text-center font-bold text-xs text-brand-600 focus:outline-none">
                    </div>
                `;
            }).join('');
        }

        function filterArborModalPieces() {
            renderArborModalPieces();
        }

        function toggleAllArborModalPieces(checked) {
            const catalog = getArborPiecesCatalog();
            if (checked) {
                catalog.forEach(piece => {
                    if (!currentArborModalPiecesState[piece]) {
                        currentArborModalPiecesState[piece] = '1';
                    }
                });
            } else {
                currentArborModalPiecesState = {};
            }
            renderArborModalPieces();
        }

        function toggleArborModalPiece(pieceName, checked) {
            if (checked) {
                if (!currentArborModalPiecesState[pieceName]) currentArborModalPiecesState[pieceName] = '1';
            } else {
                delete currentArborModalPiecesState[pieceName];
            }
            renderArborModalPieces();
        }

        function updateArborModalPieceQty(pieceName, val) {
            if (val.trim() !== '') {
                currentArborModalPiecesState[pieceName] = val.trim();
            } else {
                delete currentArborModalPiecesState[pieceName];
            }
        }

        function updateArborReparadoBoxStyle(isReparado) {
            const box = document.getElementById('arborReparadoBox');
            if (!box) return;
            if (isReparado) {
                box.className = 'p-3.5 rounded-xl border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 transition-colors flex items-center justify-between gap-3';
            } else {
                box.className = 'p-3.5 rounded-xl border-2 border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/40 transition-colors flex items-center justify-between gap-3';
            }
        }

        function onToggleArborReparado(checked) {
            updateArborReparadoBoxStyle(checked);
            if (checked) {
                const fechaInp = document.getElementById('arborFechaRep');
                if (fechaInp && !fechaInp.value) {
                    const now = new Date();
                    const yyyy = now.getFullYear();
                    const mm = String(now.getMonth() + 1).padStart(2, '0');
                    const dd = String(now.getDate()).padStart(2, '0');
                    fechaInp.value = `${yyyy}-${mm}-${dd}`;
                }
            }
        }

        function collectArborParteFormData() {
            const id = document.getElementById('arborEditId').value;
            const list = getArborPartes();
            const idx = list.findIndex(p => p.id === id);
            if (idx === -1) return null;

            list[idx].numParte = document.getElementById('arborNumParte').value.trim() || list[idx].numParte;
            list[idx].equipo = document.getElementById('arborEquipo').value.trim();
            list[idx].cliente = document.getElementById('arborCliente').value.trim();
            list[idx].tecnico = document.getElementById('arborTecnico').value.trim();
            list[idx].fechaRep = document.getElementById('arborFechaRep').value;
            list[idx].descRep = document.getElementById('arborDescRep').value.trim();
            list[idx].usedPieces = JSON.parse(JSON.stringify(currentArborModalPiecesState));
            list[idx].observaciones = document.getElementById('arborObservaciones').value.trim();
            list[idx].reparado = Boolean(document.getElementById('arborReparado')?.checked);

            saveArborPartes(list);
            return list[idx];
        }

        function saveArborParteOnly() {
            const saved = collectArborParteFormData();
            if (saved) {
                showToast('Parte de reparación guardado');
                closeArborParteModal();
            }
        }

        async function saveAndPrintArborParte(directPrint = false) {
            const saved = collectArborParteFormData();
            if (saved) {
                await generateArborPartePdf(saved.id, directPrint);
                closeArborParteModal();
            }
        }

        async function deleteArborParte(id) {
            if (confirm('¿Eliminar este parte de reparación de ArborSystems?')) {
                const list = getArborPartes().filter(p => p.id !== id);
                saveArborPartes(list);
                await idbDeleteFile(`arbor_orig_${id}`);
                await idbDeleteFile(`arbor_scan_${id}`);
                showToast('Parte eliminado');
            }
        }

        function saveAndSendArborModalToExpedition() {
            const saved = collectArborParteFormData();
            if (saved) {
                closeArborParteModal();
                sendArborParteToExpedition(saved.id);
            }
        }

        async function sendArborParteToExpedition(id) {
            const parte = getArborPartes().find(p => p.id === id);
            if (!parte) return;

            const docRef = `PARTE-${parte.numParte || 'ARBOR'}`;
            const clientFull = (parte.clienteFull && parte.clienteFull.trim())
                ? parte.clienteFull.trim()
                : (parte.cliente || 'Cliente ArborSystems');

            // Construir líneas de picking para el Checklist: equipo reparado + piezas/conceptos
            const checklistLines = [];
            const equipoLabel = parte.equipo
                ? `Equipo ArborSystems reparado (Ref/Serie: ${parte.equipo}) — Parte Nº ${parte.numParte}`
                : `Equipo ArborSystems reparado — Parte Nº ${parte.numParte}`;
            checklistLines.push({ qty: '1', desc: equipoLabel });

            if (Array.isArray(parte.extractedLines) && parte.extractedLines.length > 0) {
                parte.extractedLines.forEach(l => {
                    if (l.desc && !/n[uú]mero\s+pedido/i.test(l.desc)) {
                        checklistLines.push({ qty: l.qty || '1', desc: l.desc });
                    }
                });
            }

            // Si existe el PDF original en IndexedDB, convertirlo también a albarán limpio para permitir imprimir el pack completo
            let blob = null;
            let url = null;
            let pdfBytes = null;
            let rawBuffer = null;

            try {
                const origFile = await idbGetFile(`arbor_orig_${id}`);
                if (origFile && origFile.buffer) {
                    rawBuffer = origFile.buffer.slice(0);
                    const pdfDoc = await PDFLib.PDFDocument.load(rawBuffer.slice(0));
                    const font = await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
                    const fontBold = await pdfDoc.embedFont(PDFLib.StandardFonts.HelveticaBold);
                    const pages = pdfDoc.getPages();
                    const incluirEntregado = document.getElementById('chkIncluirEntregado') ? document.getElementById('chkIncluirEntregado').checked : true;

                    for (let index = 0; index < pages.length; index++) {
                        const page = pages[index];
                        if (index === 0) {
                            page.drawRectangle({ x: 315.0, y: 710.0, width: 160.0, height: 16.0, color: PDFLib.rgb(1, 1, 1) });
                            page.drawRectangle({ x: 50.0, y: 92.0, width: 285.0, height: 118.0, color: PDFLib.rgb(1, 1, 1) });
                            if (incluirEntregado) {
                                page.drawText('Entregado:', { x: 96.38, y: 185.0, size: 11.0, font: fontBold, color: PDFLib.rgb(0, 0, 0) });
                            }
                        }
                        page.drawRectangle({ x: 483.0, y: 772.2, width: 54.0, height: 11.8, color: PDFLib.rgb(1, 1, 1) });
                        const texto = 'Nº Albarán';
                        const textWidth = font.widthOfTextAtSize(texto, 8.0);
                        page.drawText(texto, { x: 481.89 + (56.69 - textWidth) / 2, y: 775.11, size: 8.0, font: font, color: PDFLib.rgb(0, 0, 0) });
                        if (index === 1) {
                            page.drawRectangle({ x: 450, y: 10, width: 76, height: 16, color: PDFLib.rgb(1, 1, 1) });
                        }
                    }

                    pdfBytes = await pdfDoc.save();
                    blob = new Blob([pdfBytes], { type: 'application/pdf' });
                    url = URL.createObjectURL(blob);
                }
            } catch (e) {
                console.warn('No se pudo adjuntar el PDF base desde el parte, se abrirá el checklist con los datos extraídos:', e);
            }

            // Buscar si ya está cargado en albaranesList para no duplicarlo
            let targetItem = albaranesList.find(a => a.sourceArborId === id);
            if (!targetItem) {
                targetItem = {
                    id: 'alb_arb_' + Math.random().toString(36).substr(2, 9),
                    sourceArborId: id,
                    originalName: parte.originalFileName || `${docRef}.pdf`,
                    outName: `${docRef}_${(parte.cliente || 'Cliente').replace(/[^a-zA-Z0-9_-]/g, '_')}_ALBARAN.pdf`,
                    url,
                    blob,
                    pdfBytes,
                    rawBuffer,
                    extractedDocNum: docRef,
                    extractedClient: clientFull,
                    extractedLines: checklistLines,
                    savedObservaciones: parte.observaciones || '',
                    savedTransport: 'SEUR',
                    savedTransportCustom: '',
                    savedBultos: '1 bulto',
                    error: false
                };
                albaranesList.unshift(targetItem);
            } else {
                targetItem.extractedDocNum = docRef;
                targetItem.extractedClient = clientFull;
                targetItem.extractedLines = checklistLines;
                if (parte.observaciones) targetItem.savedObservaciones = parte.observaciones;
            }

            // Cambiar al módulo de Albaranes / Expediciones y abrir directamente el Checklist listo para usar
            switchTab('convert');
            renderAlbaranList();
            showToast(`Datos del Parte Nº ${parte.numParte} transferidos a Expediciones`);
            await openChecklistModal(targetItem.id);
        }

        // --- Generación del PDF Completo de Parte ArborSystems ---
        // Página 1(+2): Presupuesto convertido a Parte ("Nº de Parte", sin "PRESUPUESTO A:", sin condiciones oferta/IBAN y SIN "Entregado:")
        // Página final añadida: Hoja de Reparación / Taller con técnico, fecha, descripción, tabla de piezas con checks + cantidades, y observaciones
        async function buildArborPartePdfBytes(id) {
            const parte = getArborPartes().find(p => p.id === id);
            if (!parte) return null;
                const { PDFDocument, rgb, StandardFonts } = PDFLib;
                let pdfDoc;
                const origFile = await idbGetFile(`arbor_orig_${id}`);

                if (origFile && origFile.buffer) {
                    pdfDoc = await PDFDocument.load(origFile.buffer.slice(0));
                    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
                    const pages = pdfDoc.getPages();

                    for (let index = 0; index < pages.length; index++) {
                        const page = pages[index];
                        if (index === 0) {
                            // 1. Ocultar "PRESUPUESTO A:"
                            page.drawRectangle({
                                x: 315.0,
                                y: 710.0,
                                width: 160.0,
                                height: 16.0,
                                color: rgb(1, 1, 1),
                            });

                            // 2. Eliminar condiciones de oferta, IBAN y solicitud de pedido firmada (sin escribir "Entregado:")
                            page.drawRectangle({
                                x: 50.0,
                                y: 92.0,
                                width: 285.0,
                                height: 118.0,
                                color: rgb(1, 1, 1),
                            });
                        }

                        // 3. Sustituir "Nº Presup" por "Nº de Parte"
                        page.drawRectangle({
                            x: 483.0,
                            y: 772.2,
                            width: 54.0,
                            height: 11.8,
                            color: rgb(1, 1, 1),
                        });
                        const texto = 'Nº de Parte';
                        const fontSize = 8.0;
                        const textWidth = font.widthOfTextAtSize(texto, fontSize);
                        const textX = 481.89 + (56.69 - textWidth) / 2;

                        page.drawText(texto, {
                            x: textX,
                            y: 775.11,
                            size: fontSize,
                            font: font,
                            color: rgb(0, 0, 0),
                        });

                        if (index === 1) {
                            page.drawRectangle({
                                x: 450,
                                y: 10,
                                width: 76,
                                height: 16,
                                color: rgb(1, 1, 1),
                            });
                        }
                    }
                } else {
                    pdfDoc = await PDFDocument.create();
                }

                // --- PÁGINA AÑADIDA: HOJA DE TALLER Y REPARACIÓN ARBORSYSTEMS ---
                const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
                const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
                const pageW = 595.28;
                const pageH = 841.89;
                const margin = 34;
                const techPage = pdfDoc.addPage([pageW, pageH]);

                // Cabecera corporativa
                techPage.drawRectangle({
                    x: margin,
                    y: pageH - 46,
                    width: pageW - margin * 2,
                    height: 28,
                    color: rgb(0.14, 0.38, 0.92)
                });

                techPage.drawText('SOL I VENT PAISAJES S.L.  ·  PARTE DE REPARACIÓN ARBORSYSTEMS', {
                    x: margin + 12,
                    y: pageH - 36,
                    size: 9.5,
                    font: fontBold,
                    color: rgb(1, 1, 1)
                });

                const arbNumLabel = `Nº DE PARTE: ${parte.numParte || ''}`;
                const arbNumWidth = fontBold.widthOfTextAtSize(arbNumLabel, 9.5);
                techPage.drawText(arbNumLabel, {
                    x: pageW - margin - 12 - arbNumWidth,
                    y: pageH - 36,
                    size: 9.5,
                    font: fontBold,
                    color: rgb(1, 1, 1)
                });

                let curY = pageH - 56;

                // Bloque 1: Datos de identificación (Cliente, Equipo, Técnico, Fecha)
                const box1H = 74;
                curY -= box1H;
                techPage.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: box1H,
                    color: rgb(0.97, 0.98, 1.0),
                    borderColor: rgb(0.8, 0.85, 0.92),
                    borderWidth: 1
                });

                // Fila superior dentro del cuadro: Cliente y Equipo
                techPage.drawText('CLIENTE:', { x: margin + 10, y: curY + box1H - 16, size: 8, font: fontBold, color: rgb(0.4, 0.45, 0.5) });
                techPage.drawText((parte.cliente || '').substring(0, 48), { x: margin + 55, y: curY + box1H - 16, size: 9, font: fontBold, color: rgb(0.1, 0.15, 0.25) });

                techPage.drawText('EQUIPO:', { x: margin + 315, y: curY + box1H - 16, size: 8, font: fontBold, color: rgb(0.4, 0.45, 0.5) });
                techPage.drawText((parte.equipo || '________________________').substring(0, 32), { x: margin + 358, y: curY + box1H - 16, size: 9, font: fontBold, color: rgb(0.14, 0.38, 0.92) });

                // Línea divisoria horizontal interna
                techPage.drawLine({
                    start: { x: margin + 8, y: curY + box1H - 26 },
                    end: { x: pageW - margin - 8, y: curY + box1H - 26 },
                    thickness: 0.6,
                    color: rgb(0.85, 0.88, 0.93)
                });

                // Fila inferior dentro del cuadro: Técnico y Fecha de reparación
                techPage.drawText('TÉCNICO QUE REALIZA LA REPARACIÓN:', { x: margin + 10, y: curY + 26, size: 8, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
                if (parte.tecnico) {
                    techPage.drawText(parte.tecnico, { x: margin + 10, y: curY + 11, size: 10, font: fontBold, color: rgb(0.1, 0.15, 0.25) });
                } else {
                    techPage.drawLine({ start: { x: margin + 10, y: curY + 10 }, end: { x: margin + 290, y: curY + 10 }, thickness: 0.8, color: rgb(0.5, 0.55, 0.6) });
                }

                techPage.drawText('FECHA DE REPARACIÓN:', { x: margin + 315, y: curY + 26, size: 8, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
                if (parte.fechaRep) {
                    const fParts = parte.fechaRep.split('-');
                    const fFormatted = fParts.length === 3 ? `${fParts[2]}-${fParts[1]}-${fParts[0]}` : parte.fechaRep;
                    techPage.drawText(fFormatted, { x: margin + 315, y: curY + 11, size: 10, font: fontBold, color: rgb(0.1, 0.15, 0.25) });
                } else {
                    techPage.drawText('____ / ____ / 202__', { x: margin + 315, y: curY + 11, size: 10, font: fontRegular, color: rgb(0.4, 0.45, 0.5) });
                }

                // Bloque 2: Descripción de la reparación realizada
                curY -= 10;
                const descBoxH = 108;
                curY -= descBoxH;
                techPage.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: descBoxH,
                    color: rgb(1, 1, 1),
                    borderColor: rgb(0.75, 0.8, 0.88),
                    borderWidth: 1
                });

                techPage.drawRectangle({
                    x: margin,
                    y: curY + descBoxH - 18,
                    width: pageW - margin * 2,
                    height: 18,
                    color: rgb(0.93, 0.95, 0.98)
                });
                techPage.drawText('DESCRIPCIÓN DE LA REPARACIÓN REALIZADA:', {
                    x: margin + 10,
                    y: curY + descBoxH - 13,
                    size: 8.5,
                    font: fontBold,
                    color: rgb(0.15, 0.25, 0.45)
                });

                if (parte.descRep) {
                    const wrappedDesc = wrapPdfText(parte.descRep, fontRegular, 9, pageW - margin * 2 - 20);
                    let dy = curY + descBoxH - 32;
                    wrappedDesc.slice(0, 5).forEach(line => {
                        techPage.drawText(line, { x: margin + 10, y: dy, size: 9, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });
                        dy -= 15;
                    });
                } else {
                    // Dibujar 4 líneas pautadas para escribir a mano
                    for (let l = 0; l < 4; l++) {
                        const ly = curY + descBoxH - 36 - (l * 19);
                        techPage.drawLine({
                            start: { x: margin + 10, y: ly },
                            end: { x: pageW - margin - 10, y: ly },
                            thickness: 0.5,
                            color: rgb(0.8, 0.83, 0.88)
                        });
                    }
                }

                // Bloque 3: Listado de Piezas / Recambios ArborSystems (2 columnas)
                curY -= 12;
                techPage.drawRectangle({
                    x: margin,
                    y: curY - 18,
                    width: pageW - margin * 2,
                    height: 18,
                    color: rgb(0.2, 0.25, 0.35)
                });
                techPage.drawText('PIEZAS / RECAMBIOS UTILIZADOS (MARCAR Y ANOTAR CANTIDAD)', {
                    x: margin + 10,
                    y: curY - 13,
                    size: 8,
                    font: fontBold,
                    color: rgb(1, 1, 1)
                });
                curY -= 18;

                const catalog = getArborPiecesCatalog();
                const half = Math.ceil(catalog.length / 2);
                const colW = (pageW - margin * 2) / 2;
                const rowH = 22;

                for (let r = 0; r < half; r++) {
                    const rowY = curY - (r + 1) * rowH;
                    const bg = r % 2 === 0 ? rgb(1, 1, 1) : rgb(0.97, 0.98, 0.99);

                    // Columna izquierda
                    drawArborPieceCell(techPage, margin, rowY, colW, rowH, catalog[r], parte.usedPieces, bg, fontRegular, fontBold, rgb);

                    // Columna derecha
                    if (r + half < catalog.length) {
                        drawArborPieceCell(techPage, margin + colW, rowY, colW, rowH, catalog[r + half], parte.usedPieces, bg, fontRegular, fontBold, rgb);
                    } else {
                        techPage.drawRectangle({
                            x: margin + colW,
                            y: rowY,
                            width: colW,
                            height: rowH,
                            color: bg,
                            borderColor: rgb(0.85, 0.88, 0.92),
                            borderWidth: 0.5
                        });
                    }
                }

                curY -= half * rowH;

                // Bloque 4: Observaciones al final de la página
                curY -= 12;
                const obsH = Math.max(58, curY - margin - 64);
                curY -= obsH;

                techPage.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: obsH,
                    color: rgb(1, 1, 1),
                    borderColor: rgb(0.75, 0.8, 0.88),
                    borderWidth: 1
                });

                techPage.drawRectangle({
                    x: margin,
                    y: curY + obsH - 18,
                    width: pageW - margin * 2,
                    height: 18,
                    color: rgb(0.93, 0.95, 0.98)
                });
                techPage.drawText('OBSERVACIONES:', {
                    x: margin + 10,
                    y: curY + obsH - 13,
                    size: 8.5,
                    font: fontBold,
                    color: rgb(0.15, 0.25, 0.45)
                });

                if (parte.observaciones) {
                    const wrappedObs = wrapPdfText(parte.observaciones, fontRegular, 9, pageW - margin * 2 - 20);
                    let oy = curY + obsH - 32;
                    wrappedObs.slice(0, 4).forEach(line => {
                        techPage.drawText(line, { x: margin + 10, y: oy, size: 9, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });
                        oy -= 15;
                    });
                } else {
                    const numLines = Math.min(3, Math.floor((obsH - 24) / 18));
                    for (let l = 0; l < numLines; l++) {
                        const ly = curY + obsH - 36 - (l * 18);
                        techPage.drawLine({
                            start: { x: margin + 10, y: ly },
                            end: { x: pageW - margin - 10, y: ly },
                            thickness: 0.5,
                            color: rgb(0.8, 0.83, 0.88)
                        });
                    }
                }

                // Casilla grande REPARADO para marcar con bolígrafo (o marcada si ya está reparado)
                const repBoxY = margin + 8;
                const repChkSize = 18;
                techPage.drawRectangle({
                    x: margin,
                    y: repBoxY,
                    width: 150,
                    height: 28,
                    color: parte.reparado ? rgb(0.92, 0.99, 0.95) : rgb(0.98, 0.99, 1.0),
                    borderColor: parte.reparado ? rgb(0.06, 0.65, 0.42) : rgb(0.45, 0.5, 0.58),
                    borderWidth: 1.2
                });
                techPage.drawRectangle({
                    x: margin + 10,
                    y: repBoxY + 5,
                    width: repChkSize,
                    height: repChkSize,
                    color: rgb(1, 1, 1),
                    borderColor: rgb(0.15, 0.2, 0.25),
                    borderWidth: 1.5
                });
                if (parte.reparado) {
                    techPage.drawText('X', {
                        x: margin + 14.5,
                        y: repBoxY + 9,
                        size: 13,
                        font: fontBold,
                        color: rgb(0.06, 0.65, 0.42)
                    });
                }
                techPage.drawText('REPARADO', {
                    x: margin + 36,
                    y: repBoxY + 9.5,
                    size: 12.5,
                    font: fontBold,
                    color: rgb(0.1, 0.15, 0.22)
                });

                // Pie de firma del técnico
                techPage.drawText('Firma del Técnico:', { x: pageW - margin - 170, y: margin + 18, size: 8, font: fontBold, color: rgb(0.35, 0.4, 0.45) });
                techPage.drawLine({
                    start: { x: pageW - margin - 95, y: margin + 16 },
                    end: { x: pageW - margin, y: margin + 16 },
                    thickness: 0.8,
                    color: rgb(0.4, 0.45, 0.5)
                });

            const pdfBytes = await pdfDoc.save();
            const safeName = `PARTE_${(parte.numParte || 'ARBOR').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
            return { pdfBytes, fileName: safeName, parte };
        }

        async function printEmptyArborParte() {
            try {
                const { PDFDocument, rgb, StandardFonts } = PDFLib;
                const pdfDoc = await PDFDocument.create();
                const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
                const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

                const pageW = 595.28;
                const pageH = 841.89;
                const margin = 34;
                const techPage = pdfDoc.addPage([pageW, pageH]);

                // Cabecera corporativa
                techPage.drawRectangle({
                    x: margin,
                    y: pageH - 46,
                    width: pageW - margin * 2,
                    height: 28,
                    color: rgb(0.14, 0.38, 0.92)
                });

                techPage.drawText('SOL I VENT PAISAJES S.L.  ·  PARTE DE REPARACIÓN ARBORSYSTEMS', {
                    x: margin + 12,
                    y: pageH - 36,
                    size: 9.5,
                    font: fontBold,
                    color: rgb(1, 1, 1)
                });

                const arbNumLabel = 'Nº DE PARTE: ________________';
                const arbNumWidth = fontBold.widthOfTextAtSize(arbNumLabel, 9.5);
                techPage.drawText(arbNumLabel, {
                    x: pageW - margin - 12 - arbNumWidth,
                    y: pageH - 36,
                    size: 9.5,
                    font: fontBold,
                    color: rgb(1, 1, 1)
                });

                let curY = pageH - 56;

                // Bloque 1: Datos de identificación en blanco
                const box1H = 74;
                curY -= box1H;
                techPage.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: box1H,
                    color: rgb(0.97, 0.98, 1.0),
                    borderColor: rgb(0.8, 0.85, 0.92),
                    borderWidth: 1
                });

                techPage.drawText('CLIENTE:', { x: margin + 10, y: curY + box1H - 16, size: 8, font: fontBold, color: rgb(0.4, 0.45, 0.5) });
                techPage.drawLine({ start: { x: margin + 52, y: curY + box1H - 17 }, end: { x: margin + 305, y: curY + box1H - 17 }, thickness: 0.7, color: rgb(0.55, 0.6, 0.65) });

                techPage.drawText('EQUIPO / Nº SERIE:', { x: margin + 315, y: curY + box1H - 16, size: 8, font: fontBold, color: rgb(0.4, 0.45, 0.5) });
                techPage.drawLine({ start: { x: margin + 402, y: curY + box1H - 17 }, end: { x: pageW - margin - 10, y: curY + box1H - 17 }, thickness: 0.7, color: rgb(0.55, 0.6, 0.65) });

                techPage.drawLine({
                    start: { x: margin + 8, y: curY + box1H - 26 },
                    end: { x: pageW - margin - 8, y: curY + box1H - 26 },
                    thickness: 0.6,
                    color: rgb(0.85, 0.88, 0.93)
                });

                techPage.drawText('TÉCNICO QUE REALIZA LA REPARACIÓN:', { x: margin + 10, y: curY + 26, size: 8, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
                techPage.drawLine({ start: { x: margin + 10, y: curY + 10 }, end: { x: margin + 290, y: curY + 10 }, thickness: 0.8, color: rgb(0.5, 0.55, 0.6) });

                techPage.drawText('FECHA DE REPARACIÓN:', { x: margin + 315, y: curY + 26, size: 8, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
                techPage.drawText('____ / ____ / 202__', { x: margin + 315, y: curY + 11, size: 10, font: fontRegular, color: rgb(0.4, 0.45, 0.5) });

                // Bloque 2: Descripción de la reparación realizada
                curY -= 10;
                const descBoxH = 108;
                curY -= descBoxH;
                techPage.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: descBoxH,
                    color: rgb(1, 1, 1),
                    borderColor: rgb(0.75, 0.8, 0.88),
                    borderWidth: 1
                });
                techPage.drawRectangle({
                    x: margin,
                    y: curY + descBoxH - 18,
                    width: pageW - margin * 2,
                    height: 18,
                    color: rgb(0.93, 0.95, 0.98)
                });
                techPage.drawText('DESCRIPCIÓN DE LA REPARACIÓN REALIZADA / AVERÍA DETECTADA:', {
                    x: margin + 10,
                    y: curY + descBoxH - 13,
                    size: 8.5,
                    font: fontBold,
                    color: rgb(0.15, 0.25, 0.45)
                });
                for (let l = 0; l < 4; l++) {
                    const ly = curY + descBoxH - 36 - (l * 19);
                    techPage.drawLine({
                        start: { x: margin + 10, y: ly },
                        end: { x: pageW - margin - 10, y: ly },
                        thickness: 0.5,
                        color: rgb(0.8, 0.83, 0.88)
                    });
                }

                // Bloque 3: Listado de Piezas / Recambios ArborSystems (2 columnas)
                curY -= 12;
                techPage.drawRectangle({
                    x: margin,
                    y: curY - 18,
                    width: pageW - margin * 2,
                    height: 18,
                    color: rgb(0.2, 0.25, 0.35)
                });
                techPage.drawText('PIEZAS / RECAMBIOS UTILIZADOS (MARCAR Y ANOTAR CANTIDAD)', {
                    x: margin + 10,
                    y: curY - 13,
                    size: 8,
                    font: fontBold,
                    color: rgb(1, 1, 1)
                });
                curY -= 18;

                const catalog = getArborPiecesCatalog();
                const half = Math.ceil(catalog.length / 2);
                const colW = (pageW - margin * 2) / 2;
                const rowH = 22;

                for (let r = 0; r < half; r++) {
                    const rowY = curY - (r + 1) * rowH;
                    const bg = r % 2 === 0 ? rgb(1, 1, 1) : rgb(0.97, 0.98, 0.99);
                    drawArborPieceCell(techPage, margin, rowY, colW, rowH, catalog[r], {}, bg, fontRegular, fontBold, rgb);
                    if (r + half < catalog.length) {
                        drawArborPieceCell(techPage, margin + colW, rowY, colW, rowH, catalog[r + half], {}, bg, fontRegular, fontBold, rgb);
                    } else {
                        techPage.drawRectangle({
                            x: margin + colW,
                            y: rowY,
                            width: colW,
                            height: rowH,
                            color: bg,
                            borderColor: rgb(0.85, 0.88, 0.92),
                            borderWidth: 0.5
                        });
                    }
                }

                curY -= half * rowH;

                // Bloque 4: Observaciones
                curY -= 12;
                const obsH = Math.max(58, curY - margin - 64);
                curY -= obsH;
                techPage.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: obsH,
                    color: rgb(1, 1, 1),
                    borderColor: rgb(0.75, 0.8, 0.88),
                    borderWidth: 1
                });
                techPage.drawRectangle({
                    x: margin,
                    y: curY + obsH - 18,
                    width: pageW - margin * 2,
                    height: 18,
                    color: rgb(0.93, 0.95, 0.98)
                });
                techPage.drawText('OBSERVACIONES:', {
                    x: margin + 10,
                    y: curY + obsH - 13,
                    size: 8.5,
                    font: fontBold,
                    color: rgb(0.15, 0.25, 0.45)
                });
                const numLines = Math.min(3, Math.floor((obsH - 24) / 18));
                for (let l = 0; l < numLines; l++) {
                    const ly = curY + obsH - 36 - (l * 18);
                    techPage.drawLine({
                        start: { x: margin + 10, y: ly },
                        end: { x: pageW - margin - 10, y: ly },
                        thickness: 0.5,
                        color: rgb(0.8, 0.83, 0.88)
                    });
                }

                // Casilla grande REPARADO para marcar con bolígrafo
                const repBoxY = margin + 8;
                const repChkSize = 18;
                techPage.drawRectangle({
                    x: margin,
                    y: repBoxY,
                    width: 150,
                    height: 28,
                    color: rgb(0.98, 0.99, 1.0),
                    borderColor: rgb(0.45, 0.5, 0.58),
                    borderWidth: 1.2
                });
                techPage.drawRectangle({
                    x: margin + 10,
                    y: repBoxY + 5,
                    width: repChkSize,
                    height: repChkSize,
                    color: rgb(1, 1, 1),
                    borderColor: rgb(0.15, 0.2, 0.25),
                    borderWidth: 1.5
                });
                techPage.drawText('REPARADO', {
                    x: margin + 36,
                    y: repBoxY + 9.5,
                    size: 12.5,
                    font: fontBold,
                    color: rgb(0.1, 0.15, 0.22)
                });

                // Pie de firma del técnico
                techPage.drawText('Firma del Técnico:', { x: pageW - margin - 170, y: margin + 18, size: 8, font: fontBold, color: rgb(0.35, 0.4, 0.45) });
                techPage.drawLine({
                    start: { x: pageW - margin - 95, y: margin + 16 },
                    end: { x: pageW - margin, y: margin + 16 },
                    thickness: 0.8,
                    color: rgb(0.4, 0.45, 0.5)
                });

                const pdfBytes = await pdfDoc.save();
                printPdfBytesDirectly(pdfBytes, 'PARTE_ARBORSYSTEMS_VACIO.pdf');
                showToast('Abriendo impresión del parte vacío ArborSystems...');
            } catch (err) {
                console.error(err);
                showToast('Error al generar el parte vacío ArborSystems');
            }
        }

        async function generateArborPartePdf(id, directPrint = false) {
            try {
                const built = await buildArborPartePdfBytes(id);
                if (!built) return;
                if (directPrint) {
                    printPdfBytesDirectly(built.pdfBytes, built.fileName);
                    showToast('Abriendo impresión directa del parte ArborSystems...');
                    return;
                }
                const blob = new Blob([built.pdfBytes], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);

                const a = document.createElement('a');
                a.href = url;
                a.download = built.fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 4000);
                showToast('Parte de trabajo ArborSystems guardado en Descargas');
            } catch (err) {
                console.error(err);
                showToast('Error al generar el PDF del parte');
            }
        }

        function drawArborPieceCell(page, x, y, w, h, pieceName, usedPieces, bg, fontReg, fontBold, rgb) {
            page.drawRectangle({
                x, y, width: w, height: h,
                color: bg,
                borderColor: rgb(0.85, 0.88, 0.92),
                borderWidth: 0.5
            });

            const qty = usedPieces && usedPieces[pieceName] ? String(usedPieces[pieceName]) : '';
            const isChecked = qty !== '';

            // Casilla Check
            const chkX = x + 6;
            const chkY = y + 6;
            page.drawRectangle({
                x: chkX, y: chkY, width: 10, height: 10,
                borderColor: rgb(0.3, 0.35, 0.45),
                borderWidth: 0.9,
                color: rgb(1, 1, 1)
            });

            if (isChecked) {
                page.drawText('X', { x: chkX + 2, y: chkY + 1.5, size: 8, font: fontBold, color: rgb(0.14, 0.38, 0.92) });
            }

            // Nombre de la pieza
            const maxTextW = w - 72;
            let label = pieceName;
            while (label.length > 5 && fontReg.widthOfTextAtSize(label, 7.2) > maxTextW) {
                label = label.slice(0, -1);
            }
            page.drawText(label, {
                x: x + 20,
                y: y + 8,
                size: 7.2,
                font: isChecked ? fontBold : fontReg,
                color: rgb(0.15, 0.2, 0.25)
            });

            // Cantidad a la derecha
            const cantX = x + w - 48;
            page.drawText('Cant:', { x: cantX, y: y + 8, size: 6.8, font: fontReg, color: rgb(0.45, 0.5, 0.55) });
            if (qty) {
                page.drawText(qty, { x: cantX + 21, y: y + 8, size: 8, font: fontBold, color: rgb(0.14, 0.38, 0.92) });
            } else {
                page.drawLine({
                    start: { x: cantX + 20, y: y + 6 },
                    end: { x: x + w - 5, y: y + 6 },
                    thickness: 0.6,
                    color: rgb(0.55, 0.6, 0.65)
                });
            }
        }

        function wrapPdfText(text, font, fontSize, maxWidth) {
            const lines = [];
            String(text || '').split('\n').forEach(raw => {
                const words = raw.trim().split(/\s+/);
                let cur = '';
                words.forEach(w => {
                    const test = cur ? `${cur} ${w}` : w;
                    if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
                        cur = test;
                    } else {
                        if (cur) lines.push(cur);
                        cur = w;
                    }
                });
                if (cur) lines.push(cur);
            });
            return lines;
        }

        // =========================================================================
        // --- SUBMÓDULO B: PARTES DE REPARACIÓN DE MAQUINARIA INTERNA ---
        // =========================================================================
        function getMaqPartes() {
            try {
                const stored = localStorage.getItem('solivent_partes_maq');
                if (!stored) return [];
                const parsed = JSON.parse(stored);
                return Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                return [];
            }
        }

        function saveMaqPartes(list) {
            localStorage.setItem('solivent_partes_maq', JSON.stringify(list));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_partes_maq', list);
            if (typeof triggerSilentFolderMirrorBackup === 'function') triggerSilentFolderMirrorBackup();
            renderMaqPartes();
        }

        function getNextMaqParteNumber() {
            const year = new Date().getFullYear();
            const prefix = `MAQ-${year}-`;
            const list = getMaqPartes();
            let maxNum = 0;
            list.forEach(p => {
                if (p.numParte && p.numParte.startsWith(prefix)) {
                    const n = parseInt(p.numParte.replace(prefix, ''), 10);
                    if (!isNaN(n) && n > maxNum) maxNum = n;
                }
            });
            return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
        }

        function renderMaqPartes() {
            const container = document.getElementById('maqPartesList');
            if (!container) return;
            const search = (document.getElementById('maqParteSearch')?.value || '').toLowerCase().trim();
            const statusFilter = document.getElementById('maqParteStatusFilter')?.value || 'ALL';

            const textFiltered = getMaqPartes().filter(p => {
                const status = p.reparada ? 'Reparada' : (p.noReparada ? 'No reparada' : 'Pendiente');
                const matchStatus = statusFilter === 'ALL' || status === statusFilter;
                const matchSearch = (p.numParte && p.numParte.toLowerCase().includes(search)) ||
                                    (p.maquina && p.maquina.toLowerCase().includes(search)) ||
                                    (p.personaCom && p.personaCom.toLowerCase().includes(search)) ||
                                    (p.incidencia && p.incidencia.toLowerCase().includes(search)) ||
                                    (p.lugarRep && p.lugarRep.toLowerCase().includes(search));
                return matchStatus && matchSearch;
            });
            const list = applySuiteDateFilterAndSort('maqPartes', textFiltered, p => p.fechaCom || p.createdAt || '');

            const footerEl = document.getElementById('maqPartesPaginationFooter');
            if (list.length === 0) {
                if (footerEl) footerEl.innerHTML = '';
                container.innerHTML = `
                    <div class="text-center py-10 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 text-xs text-gray-400">
                        <i class="fa-solid fa-tractor text-3xl mb-2 text-gray-300 dark:text-gray-600"></i>
                        <p>No se encontraron partes de maquinaria interna.</p>
                        <button type="button" onclick="openMaqParteModal()" class="mt-3 px-4 py-2 bg-brand-600 text-white rounded-lg font-bold">
                            <i class="fa-solid fa-plus mr-1"></i> Crear Primer Parte
                        </button>
                    </div>
                `;
                return;
            }

            const pageInfo = paginateSuiteList('maqPartes', list);
            if (footerEl) footerEl.innerHTML = buildSuitePaginationFooterHtml('maqPartes', pageInfo, 'partes');

            container.innerHTML = pageInfo.visibleItems.map(p => {
                let statusBadge = '<span class="px-2.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[11px] font-bold rounded-full">Pendiente / En taller</span>';
                if (p.reparada) {
                    statusBadge = '<span class="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-[11px] font-bold rounded-full"><i class="fa-solid fa-check mr-1"></i>Reparada</span>';
                } else if (p.noReparada) {
                    const dest = p.aDesguace ? ' · A desguace' : (p.paraPiezas ? ' · Para piezas' : '');
                    statusBadge = `<span class="px-2.5 py-0.5 bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 text-[11px] font-bold rounded-full"><i class="fa-solid fa-xmark mr-1"></i>No reparada${dest}</span>`;
                }

                return `
                    <div class="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div class="space-y-1 min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2">
                                <span class="px-2.5 py-0.5 bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 font-mono font-bold text-xs rounded-lg">${escapeHtml(p.numParte)}</span>
                                ${statusBadge}
                                ${p.hasScan ? '<span class="px-2 py-0.5 bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 text-[11px] font-bold rounded-full"><i class="fa-solid fa-paperclip mr-1"></i>Escaneo adjunto</span>' : ''}
                            </div>
                            <div class="font-bold text-sm text-gray-900 dark:text-white truncate">${escapeHtml(p.maquina || 'Máquina sin especificar')}</div>
                            <p class="text-xs text-gray-600 dark:text-gray-300 truncate">${escapeHtml(p.incidencia || 'Sin descripción')}</p>
                            <div class="text-[11px] text-gray-400 flex flex-wrap gap-x-4 gap-y-1 pt-0.5">
                                <span><i class="fa-regular fa-calendar mr-1"></i>Fecha: <strong>${escapeHtml(p.fechaCom || 'Sin fecha')}</strong></span>
                                <span><i class="fa-solid fa-user mr-1"></i>Comunica: <strong>${escapeHtml(p.personaCom || '---')}</strong></span>
                                <span><i class="fa-solid fa-warehouse mr-1"></i>Taller/Lugar: <strong>${escapeHtml(p.lugarRep || '---')}</strong></span>
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
                            <button type="button" onclick="duplicateMaqParte('${p.id}')" class="px-2.5 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-brand-50 text-gray-700 dark:text-gray-200 hover:text-brand-600 text-xs font-bold rounded-lg transition flex items-center gap-1" title="Duplicar incidencia con fecha de hoy">
                                <i class="fa-regular fa-clone"></i> Duplicar
                            </button>
                            <button type="button" onclick="openMaqParteModal('${p.id}')" class="px-3 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 text-xs font-bold rounded-lg transition flex items-center gap-1.5">
                                <i class="fa-solid fa-pen-to-square text-brand-600"></i> Editar
                            </button>
                            <button type="button" onclick="generateMaqPartePdf('${p.id}', false)" class="px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg transition shadow-xs flex items-center gap-1.5" title="Guardar el parte como archivo PDF">
                                <i class="fa-solid fa-file-pdf"></i> Guardar como PDF
                            </button>
                            <button type="button" onclick="generateMaqPartePdf('${p.id}', true)" class="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition shadow-xs flex items-center gap-1.5" title="Imprimir directamente el parte">
                                <i class="fa-solid fa-print"></i> Imprimir
                            </button>
                            <button type="button" onclick="deleteMaqParte('${p.id}')" class="p-2 text-gray-400 hover:text-red-500 transition" title="Eliminar">
                                <i class="fa-solid fa-trash-can"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        function openMaqParteModal(editId = null) {
            populatePartesDatalists();
            const catSelect = document.getElementById('maqCatalogSelect');
            const machines = getMaqCatalog();
            catSelect.innerHTML = '<option value="">-- Seleccionar máquina del inventario (o escribir abajo) --</option>' +
                machines.map(m => {
                    const label = `${m.code} - ${m.name}`;
                    return `<option value="${escapeHtml(label)}">${escapeHtml(label)}</option>`;
                }).join('');

            const scanStatus = document.getElementById('maqScanStatus');

            if (editId) {
                const p = getMaqPartes().find(item => item.id === editId);
                if (!p) return;
                document.getElementById('maqModalTitle').innerText = `Editar Parte ${p.numParte}`;
                document.getElementById('maqEditId').value = p.id;
                document.getElementById('maqNumParte').value = p.numParte || '';
                document.getElementById('maqMachineInput').value = p.maquina || '';
                document.getElementById('maqFechaCom').value = p.fechaCom || '';
                document.getElementById('maqPersonaCom').value = p.personaCom || '';
                document.getElementById('maqIncidencia').value = p.incidencia || '';
                document.getElementById('maqLugarRep').value = p.lugarRep || '';
                document.getElementById('chkMaqReparada').checked = Boolean(p.reparada);
                document.getElementById('maqResultadoRep').value = p.resultadoRep || '';
                document.getElementById('chkMaqNoReparada').checked = Boolean(p.noReparada);
                document.getElementById('maqMotivoNoRep').value = p.motivoNoRep || '';
                document.getElementById('chkMaqDesguace').checked = Boolean(p.aDesguace);
                document.getElementById('chkMaqParaPiezas').checked = Boolean(p.paraPiezas);

                if (p.hasScan) {
                    scanStatus.innerHTML = `
                        <span class="font-semibold text-emerald-700 dark:text-emerald-300"><i class="fa-solid fa-circle-check mr-1"></i> Archivo adjunto: ${escapeHtml(p.scanName || 'Parte_escaneado')}</span>
                        <button type="button" onclick="downloadSavedScan('maq_scan_${p.id}', '${escapeJs(p.scanName || 'parte_maquinaria')}')" class="text-brand-600 font-bold hover:underline">Ver / Descargar escaneo</button>
                    `;
                } else {
                    scanStatus.innerHTML = '<span>Ningún documento escaneado adjunto todavía.</span>';
                }
            } else {
                const newId = 'maq_' + Math.random().toString(36).substr(2, 9);
                document.getElementById('maqModalTitle').innerText = 'Nuevo Parte de Incidencia / Reparación de Maquinaria';
                document.getElementById('maqEditId').value = newId;
                document.getElementById('maqNumParte').value = getNextMaqParteNumber();
                document.getElementById('maqMachineInput').value = '';
                document.getElementById('maqFechaCom').value = new Date().toISOString().slice(0, 10);
                document.getElementById('maqPersonaCom').value = '';
                document.getElementById('maqIncidencia').value = '';
                document.getElementById('maqLugarRep').value = '';
                document.getElementById('chkMaqReparada').checked = false;
                document.getElementById('maqResultadoRep').value = '';
                document.getElementById('chkMaqNoReparada').checked = false;
                document.getElementById('maqMotivoNoRep').value = '';
                document.getElementById('chkMaqDesguace').checked = false;
                document.getElementById('chkMaqParaPiezas').checked = false;
                scanStatus.innerHTML = '<span>Ningún documento escaneado adjunto todavía.</span>';
            }

            const inlineMaqKey = document.getElementById('maqInlineApiKey');
            if (inlineMaqKey) inlineMaqKey.value = localStorage.getItem('solivent_gemini_api_key') || '';
            document.getElementById('maqParteModal').classList.remove('hidden');
        }

        function closeMaqParteModal() {
            document.getElementById('maqParteModal').classList.add('hidden');
        }

        function onSelectMaqFromCatalog() {
            const val = document.getElementById('maqCatalogSelect').value;
            if (val) {
                document.getElementById('maqMachineInput').value = val;
            }
        }

        function toggleMaqResolutionChecks(which) {
            if (which === 'reparada' && document.getElementById('chkMaqReparada').checked) {
                document.getElementById('chkMaqNoReparada').checked = false;
                document.getElementById('chkMaqDesguace').checked = false;
                document.getElementById('chkMaqParaPiezas').checked = false;
            } else if (which === 'noreparada' && document.getElementById('chkMaqNoReparada').checked) {
                document.getElementById('chkMaqReparada').checked = false;
            }
        }

        function collectMaqParteFormData() {
            const id = document.getElementById('maqEditId').value;
            const numParte = document.getElementById('maqNumParte').value.trim() || getNextMaqParteNumber();
            const maquina = document.getElementById('maqMachineInput').value.trim();
            const fechaCom = document.getElementById('maqFechaCom').value;
            const personaCom = document.getElementById('maqPersonaCom').value.trim();
            const incidencia = document.getElementById('maqIncidencia').value.trim();
            const lugarRep = document.getElementById('maqLugarRep').value.trim();
            const reparada = document.getElementById('chkMaqReparada').checked;
            const resultadoRep = document.getElementById('maqResultadoRep').value.trim();
            const noReparada = document.getElementById('chkMaqNoReparada').checked;
            const motivoNoRep = document.getElementById('maqMotivoNoRep').value.trim();
            const aDesguace = document.getElementById('chkMaqDesguace').checked;
            const paraPiezas = document.getElementById('chkMaqParaPiezas').checked;

            const list = getMaqPartes();
            const idx = list.findIndex(p => p.id === id);

            const record = {
                id,
                numParte,
                maquina,
                fechaCom,
                personaCom,
                incidencia,
                lugarRep,
                reparada,
                resultadoRep,
                noReparada,
                motivoNoRep,
                aDesguace,
                paraPiezas,
                hasScan: idx !== -1 ? list[idx].hasScan : Boolean(window._pendingMaqScan),
                scanName: idx !== -1 ? list[idx].scanName : (window._pendingMaqScanName || ''),
                createdAt: idx !== -1 ? list[idx].createdAt : new Date().toISOString()
            };

            if (idx !== -1) list[idx] = record;
            else list.unshift(record);

            window._pendingMaqScan = false;
            window._pendingMaqScanName = '';
            saveMaqPartes(list);
            return record;
        }

        function saveMaqParteOnly() {
            collectMaqParteFormData();
            showToast('Parte de maquinaria guardado');
            closeMaqParteModal();
        }

        async function saveAndPrintMaqParte(directPrint = false) {
            const saved = collectMaqParteFormData();
            if (saved) {
                await generateMaqPartePdf(saved.id, directPrint);
                closeMaqParteModal();
            }
        }

        async function deleteMaqParte(id) {
            if (confirm('¿Eliminar este parte de maquinaria?')) {
                const list = getMaqPartes().filter(p => p.id !== id);
                saveMaqPartes(list);
                await idbDeleteFile(`maq_scan_${id}`);
                showToast('Parte eliminado');
            }
        }

        // --- Generación PDF Imprimible A4 para Maquinaria Interna ---
        async function buildMaqPartePdfBytes(p) {
            const { PDFDocument, rgb, StandardFonts } = PDFLib;
            const pdfDoc = await PDFDocument.create();
            const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
            const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

            const pageW = 595.28;
            const pageH = 841.89;
            const margin = 36;
            const page = pdfDoc.addPage([pageW, pageH]);

            // Encabezado corporativo
            page.drawRectangle({
                x: margin,
                y: pageH - 48,
                width: pageW - margin * 2,
                height: 30,
                color: rgb(0.14, 0.38, 0.92)
            });

            page.drawText('SOL I VENT PAISAJES S.L. · PARTE INCIDENCIA / REPARACIÓN MAQUINARIA', {
                x: margin + 10,
                y: pageH - 37,
                size: 8.5,
                font: fontBold,
                color: rgb(1, 1, 1)
            });

            const maqNumLabel = p.numParte ? `Nº PARTE: ${p.numParte}` : 'Nº PARTE: _______________';
            const maqNumWidth = fontBold.widthOfTextAtSize(maqNumLabel, 9);
            page.drawText(maqNumLabel, {
                x: pageW - margin - 10 - maqNumWidth,
                y: pageH - 37,
                size: 9,
                font: fontBold,
                color: rgb(1, 1, 1)
            });

            let curY = pageH - 60;

            // Bloque 1: Máquina, Fecha de comunicación y Persona que comunica
            const b1H = 92;
            curY -= b1H;
            page.drawRectangle({
                x: margin,
                y: curY,
                width: pageW - margin * 2,
                height: b1H,
                color: rgb(0.97, 0.98, 1.0),
                borderColor: rgb(0.8, 0.85, 0.92),
                borderWidth: 1
            });

            page.drawText('Nº INTERNO / MÁQUINA / VEHÍCULO:', { x: margin + 12, y: curY + b1H - 18, size: 8.5, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
            if (p.maquina) {
                page.drawText(p.maquina.substring(0, 62), { x: margin + 12, y: curY + b1H - 34, size: 11, font: fontBold, color: rgb(0.1, 0.15, 0.25) });
            } else {
                page.drawLine({ start: { x: margin + 12, y: curY + b1H - 36 }, end: { x: pageW - margin - 12, y: curY + b1H - 36 }, thickness: 0.8, color: rgb(0.5, 0.55, 0.6) });
            }

            page.drawLine({ start: { x: margin + 10, y: curY + 44 }, end: { x: pageW - margin - 10, y: curY + 44 }, thickness: 0.6, color: rgb(0.85, 0.88, 0.93) });

            page.drawText('FECHA DE COMUNICACIÓN:', { x: margin + 12, y: curY + 28, size: 8, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
            if (p.fechaCom) {
                const fp = p.fechaCom.split('-');
                const fStr = fp.length === 3 ? `${fp[2]}-${fp[1]}-${fp[0]}` : p.fechaCom;
                page.drawText(fStr, { x: margin + 12, y: curY + 12, size: 10, font: fontBold, color: rgb(0.1, 0.15, 0.25) });
            } else {
                page.drawText('____ / ____ / 202__', { x: margin + 12, y: curY + 12, size: 10, font: fontRegular, color: rgb(0.4, 0.45, 0.5) });
            }

            page.drawText('PERSONA QUE COMUNICA LA INCIDENCIA:', { x: margin + 210, y: curY + 28, size: 8, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
            if (p.personaCom) {
                page.drawText(p.personaCom.substring(0, 42), { x: margin + 210, y: curY + 12, size: 10, font: fontBold, color: rgb(0.1, 0.15, 0.25) });
            } else {
                page.drawLine({ start: { x: margin + 210, y: curY + 11 }, end: { x: pageW - margin - 12, y: curY + 11 }, thickness: 0.8, color: rgb(0.5, 0.55, 0.6) });
            }

            // Bloque 2: Explicación de la incidencia
            curY -= 14;
            const b2H = 145;
            curY -= b2H;
            page.drawRectangle({
                x: margin,
                y: curY,
                width: pageW - margin * 2,
                height: b2H,
                color: rgb(1, 1, 1),
                borderColor: rgb(0.75, 0.8, 0.88),
                borderWidth: 1
            });
            page.drawRectangle({
                x: margin,
                y: curY + b2H - 20,
                width: pageW - margin * 2,
                height: 20,
                color: rgb(0.93, 0.95, 0.98)
            });
            page.drawText('EXPLICACIÓN DE LA INCIDENCIA / PROBLEMA SUFRIDO O CAUSADO:', {
                x: margin + 12,
                y: curY + b2H - 14,
                size: 8.5,
                font: fontBold,
                color: rgb(0.15, 0.25, 0.45)
            });

            if (p.incidencia) {
                const lines = wrapPdfText(p.incidencia, fontRegular, 9.5, pageW - margin * 2 - 24);
                let iy = curY + b2H - 36;
                lines.slice(0, 6).forEach(line => {
                    page.drawText(line, { x: margin + 12, y: iy, size: 9.5, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });
                    iy -= 17;
                });
            } else {
                for (let l = 0; l < 5; l++) {
                    const ly = curY + b2H - 40 - (l * 21);
                    page.drawLine({ start: { x: margin + 12, y: ly }, end: { x: pageW - margin - 12, y: ly }, thickness: 0.5, color: rgb(0.8, 0.83, 0.88) });
                }
            }

            // Bloque 3: Lugar donde se lleva a reparar
            curY -= 14;
            const b3H = 54;
            curY -= b3H;
            page.drawRectangle({
                x: margin,
                y: curY,
                width: pageW - margin * 2,
                height: b3H,
                color: rgb(0.98, 0.99, 1.0),
                borderColor: rgb(0.75, 0.8, 0.88),
                borderWidth: 1
            });
            page.drawText('LUGAR / TALLER DONDE SE LLEVA A REPARAR:', {
                x: margin + 12,
                y: curY + b3H - 16,
                size: 8.5,
                font: fontBold,
                color: rgb(0.25, 0.3, 0.4)
            });
            if (p.lugarRep) {
                page.drawText(p.lugarRep.substring(0, 68), { x: margin + 12, y: curY + 14, size: 10, font: fontBold, color: rgb(0.14, 0.38, 0.92) });
            } else {
                page.drawLine({ start: { x: margin + 12, y: curY + 13 }, end: { x: pageW - margin - 12, y: curY + 13 }, thickness: 0.8, color: rgb(0.5, 0.55, 0.6) });
            }

            // Bloque 4: Resolución (Reparada vs No Reparada + A desguace / Para piezas)
            curY -= 16;
            page.drawRectangle({
                x: margin,
                y: curY - 20,
                width: pageW - margin * 2,
                height: 20,
                color: rgb(0.2, 0.25, 0.35)
            });
            page.drawText('RESOLUCIÓN / DIAGNÓSTICO DE REPARACIÓN', {
                x: margin + 12,
                y: curY - 14,
                size: 8.5,
                font: fontBold,
                color: rgb(1, 1, 1)
            });
            curY -= 20;

            // Sub-bloque A: REPARADA
            const repH = 128;
            curY -= repH;
            page.drawRectangle({
                x: margin,
                y: curY,
                width: pageW - margin * 2,
                height: repH,
                color: rgb(1, 1, 1),
                borderColor: rgb(0.75, 0.8, 0.88),
                borderWidth: 1
            });

            page.drawRectangle({
                x: margin + 12,
                y: curY + repH - 22,
                width: 13,
                height: 13,
                borderColor: rgb(0.1, 0.5, 0.3),
                borderWidth: 1.2,
                color: rgb(1, 1, 1)
            });
            if (p.reparada) {
                page.drawText('X', { x: margin + 14.5, y: curY + repH - 20, size: 10, font: fontBold, color: rgb(0.1, 0.5, 0.3) });
            }
            page.drawText('REPARADA  (Información del resultado de la reparación):', {
                x: margin + 32,
                y: curY + repH - 19,
                size: 9,
                font: fontBold,
                color: rgb(0.1, 0.45, 0.28)
            });

            if (p.resultadoRep) {
                const resLines = wrapPdfText(p.resultadoRep, fontRegular, 9.5, pageW - margin * 2 - 24);
                let ry = curY + repH - 38;
                resLines.slice(0, 4).forEach(line => {
                    page.drawText(line, { x: margin + 12, y: ry, size: 9.5, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });
                    ry -= 17;
                });
            } else {
                for (let l = 0; l < 4; l++) {
                    const ly = curY + repH - 42 - (l * 21);
                    page.drawLine({ start: { x: margin + 12, y: ly }, end: { x: pageW - margin - 12, y: ly }, thickness: 0.5, color: rgb(0.8, 0.83, 0.88) });
                }
            }

            // Sub-bloque B: NO REPARADA
            curY -= 12;
            const noRepH = 135;
            curY -= noRepH;
            page.drawRectangle({
                x: margin,
                y: curY,
                width: pageW - margin * 2,
                height: noRepH,
                color: rgb(1, 1, 1),
                borderColor: rgb(0.75, 0.8, 0.88),
                borderWidth: 1
            });

            page.drawRectangle({
                x: margin + 12,
                y: curY + noRepH - 22,
                width: 13,
                height: 13,
                borderColor: rgb(0.75, 0.15, 0.15),
                borderWidth: 1.2,
                color: rgb(1, 1, 1)
            });
            if (p.noReparada) {
                page.drawText('X', { x: margin + 14.5, y: curY + noRepH - 20, size: 10, font: fontBold, color: rgb(0.75, 0.15, 0.15) });
            }
            page.drawText('NO REPARADA  (Indicar el porqué):', {
                x: margin + 32,
                y: curY + noRepH - 19,
                size: 9,
                font: fontBold,
                color: rgb(0.75, 0.15, 0.15)
            });

            // Checks A desguace / Para piezas
            const desgX = pageW - margin - 210;
            page.drawRectangle({ x: desgX, y: curY + noRepH - 22, width: 12, height: 12, borderColor: rgb(0.3, 0.35, 0.4), borderWidth: 1, color: rgb(1, 1, 1) });
            if (p.aDesguace) page.drawText('X', { x: desgX + 2.5, y: curY + noRepH - 20, size: 9, font: fontBold, color: rgb(0.75, 0.15, 0.15) });
            page.drawText('A desguace', { x: desgX + 17, y: curY + noRepH - 19, size: 8.5, font: fontBold, color: rgb(0.2, 0.25, 0.3) });

            const piezX = pageW - margin - 105;
            page.drawRectangle({ x: piezX, y: curY + noRepH - 22, width: 12, height: 12, borderColor: rgb(0.3, 0.35, 0.4), borderWidth: 1, color: rgb(1, 1, 1) });
            if (p.paraPiezas) page.drawText('X', { x: piezX + 2.5, y: curY + noRepH - 20, size: 9, font: fontBold, color: rgb(0.75, 0.15, 0.15) });
            page.drawText('Para piezas', { x: piezX + 17, y: curY + noRepH - 19, size: 8.5, font: fontBold, color: rgb(0.2, 0.25, 0.3) });

            if (p.motivoNoRep) {
                const noLines = wrapPdfText(p.motivoNoRep, fontRegular, 9.5, pageW - margin * 2 - 24);
                let ny = curY + noRepH - 38;
                noLines.slice(0, 4).forEach(line => {
                    page.drawText(line, { x: margin + 12, y: ny, size: 9.5, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });
                    ny -= 17;
                });
            } else {
                for (let l = 0; l < 4; l++) {
                    const ly = curY + noRepH - 42 - (l * 21);
                    page.drawLine({ start: { x: margin + 12, y: ly }, end: { x: pageW - margin - 12, y: ly }, thickness: 0.5, color: rgb(0.8, 0.83, 0.88) });
                }
            }

            // Pie de firmas
            const sigY = margin + 22;
            page.drawText('Firma Operario / Comunicante:', { x: margin, y: sigY + 22, size: 8, font: fontBold, color: rgb(0.35, 0.4, 0.45) });
            page.drawLine({ start: { x: margin, y: sigY }, end: { x: margin + 210, y: sigY }, thickness: 0.8, color: rgb(0.4, 0.45, 0.5) });

            page.drawText('Firma Responsable / Taller:', { x: pageW - margin - 210, y: sigY + 22, size: 8, font: fontBold, color: rgb(0.35, 0.4, 0.45) });
            page.drawLine({ start: { x: pageW - margin - 210, y: sigY }, end: { x: pageW - margin, y: sigY }, thickness: 0.8, color: rgb(0.4, 0.45, 0.5) });

            return await pdfDoc.save();
        }

        async function printEmptyMaqParte() {
            try {
                const pdfBytes = await buildMaqPartePdfBytes({});
                printPdfBytesDirectly(pdfBytes, 'PARTE_MAQUINARIA_VACIO.pdf');
                showToast('Abriendo impresión del parte vacío de maquinaria...');
            } catch (err) {
                console.error(err);
                showToast('Error al generar el parte vacío de maquinaria');
            }
        }

        async function generateMaqPartePdf(id, directPrint = false) {
            const p = getMaqPartes().find(item => item.id === id);
            if (!p) return;

            try {
                const { PDFDocument, rgb, StandardFonts } = PDFLib;
                const pdfDoc = await PDFDocument.create();
                const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
                const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

                const pageW = 595.28;
                const pageH = 841.89;
                const margin = 36;
                const page = pdfDoc.addPage([pageW, pageH]);

                // Encabezado corporativo
                page.drawRectangle({
                    x: margin,
                    y: pageH - 48,
                    width: pageW - margin * 2,
                    height: 30,
                    color: rgb(0.14, 0.38, 0.92)
                });

                page.drawText('SOL I VENT PAISAJES S.L. · PARTE INCIDENCIA / REPARACIÓN MAQUINARIA', {
                    x: margin + 10,
                    y: pageH - 37,
                    size: 8.5,
                    font: fontBold,
                    color: rgb(1, 1, 1)
                });

                const maqNumLabel = `Nº PARTE: ${p.numParte || ''}`;
                const maqNumWidth = fontBold.widthOfTextAtSize(maqNumLabel, 9);
                page.drawText(maqNumLabel, {
                    x: pageW - margin - 10 - maqNumWidth,
                    y: pageH - 37,
                    size: 9,
                    font: fontBold,
                    color: rgb(1, 1, 1)
                });

                let curY = pageH - 60;

                // Bloque 1: Máquina, Fecha de comunicación y Persona que comunica
                const b1H = 92;
                curY -= b1H;
                page.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: b1H,
                    color: rgb(0.97, 0.98, 1.0),
                    borderColor: rgb(0.8, 0.85, 0.92),
                    borderWidth: 1
                });

                page.drawText('Nº INTERNO / MÁQUINA:', { x: margin + 12, y: curY + b1H - 18, size: 8.5, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
                if (p.maquina) {
                    page.drawText(p.maquina.substring(0, 62), { x: margin + 12, y: curY + b1H - 34, size: 11, font: fontBold, color: rgb(0.1, 0.15, 0.25) });
                } else {
                    page.drawLine({ start: { x: margin + 12, y: curY + b1H - 36 }, end: { x: pageW - margin - 12, y: curY + b1H - 36 }, thickness: 0.8, color: rgb(0.5, 0.55, 0.6) });
                }

                page.drawLine({ start: { x: margin + 10, y: curY + 44 }, end: { x: pageW - margin - 10, y: curY + 44 }, thickness: 0.6, color: rgb(0.85, 0.88, 0.93) });

                page.drawText('FECHA DE COMUNICACIÓN:', { x: margin + 12, y: curY + 28, size: 8, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
                if (p.fechaCom) {
                    const fp = p.fechaCom.split('-');
                    const fStr = fp.length === 3 ? `${fp[2]}-${fp[1]}-${fp[0]}` : p.fechaCom;
                    page.drawText(fStr, { x: margin + 12, y: curY + 12, size: 10, font: fontBold, color: rgb(0.1, 0.15, 0.25) });
                } else {
                    page.drawText('____ / ____ / 202__', { x: margin + 12, y: curY + 12, size: 10, font: fontRegular, color: rgb(0.4, 0.45, 0.5) });
                }

                page.drawText('PERSONA QUE COMUNICA LA INCIDENCIA:', { x: margin + 210, y: curY + 28, size: 8, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
                if (p.personaCom) {
                    page.drawText(p.personaCom.substring(0, 42), { x: margin + 210, y: curY + 12, size: 10, font: fontBold, color: rgb(0.1, 0.15, 0.25) });
                } else {
                    page.drawLine({ start: { x: margin + 210, y: curY + 11 }, end: { x: pageW - margin - 12, y: curY + 11 }, thickness: 0.8, color: rgb(0.5, 0.55, 0.6) });
                }

                // Bloque 2: Explicación de la incidencia
                curY -= 14;
                const b2H = 145;
                curY -= b2H;
                page.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: b2H,
                    color: rgb(1, 1, 1),
                    borderColor: rgb(0.75, 0.8, 0.88),
                    borderWidth: 1
                });
                page.drawRectangle({
                    x: margin,
                    y: curY + b2H - 20,
                    width: pageW - margin * 2,
                    height: 20,
                    color: rgb(0.93, 0.95, 0.98)
                });
                page.drawText('EXPLICACIÓN DE LA INCIDENCIA / PROBLEMA SUFRIDO O CAUSADO:', {
                    x: margin + 12,
                    y: curY + b2H - 14,
                    size: 8.5,
                    font: fontBold,
                    color: rgb(0.15, 0.25, 0.45)
                });

                if (p.incidencia) {
                    const lines = wrapPdfText(p.incidencia, fontRegular, 9.5, pageW - margin * 2 - 24);
                    let iy = curY + b2H - 36;
                    lines.slice(0, 6).forEach(line => {
                        page.drawText(line, { x: margin + 12, y: iy, size: 9.5, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });
                        iy -= 17;
                    });
                } else {
                    for (let l = 0; l < 5; l++) {
                        const ly = curY + b2H - 40 - (l * 21);
                        page.drawLine({ start: { x: margin + 12, y: ly }, end: { x: pageW - margin - 12, y: ly }, thickness: 0.5, color: rgb(0.8, 0.83, 0.88) });
                    }
                }

                // Bloque 3: Lugar donde se lleva a reparar
                curY -= 14;
                const b3H = 54;
                curY -= b3H;
                page.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: b3H,
                    color: rgb(0.98, 0.99, 1.0),
                    borderColor: rgb(0.75, 0.8, 0.88),
                    borderWidth: 1
                });
                page.drawText('LUGAR / TALLER DONDE SE LLEVA A REPARAR:', {
                    x: margin + 12,
                    y: curY + b3H - 16,
                    size: 8.5,
                    font: fontBold,
                    color: rgb(0.25, 0.3, 0.4)
                });
                if (p.lugarRep) {
                    page.drawText(p.lugarRep.substring(0, 68), { x: margin + 12, y: curY + 14, size: 10, font: fontBold, color: rgb(0.14, 0.38, 0.92) });
                } else {
                    page.drawLine({ start: { x: margin + 12, y: curY + 13 }, end: { x: pageW - margin - 12, y: curY + 13 }, thickness: 0.8, color: rgb(0.5, 0.55, 0.6) });
                }

                // Bloque 4: Resolución (Reparada vs No Reparada + A desguace / Para piezas)
                curY -= 16;
                page.drawRectangle({
                    x: margin,
                    y: curY - 20,
                    width: pageW - margin * 2,
                    height: 20,
                    color: rgb(0.2, 0.25, 0.35)
                });
                page.drawText('RESOLUCIÓN / DIAGNÓSTICO DE REPARACIÓN', {
                    x: margin + 12,
                    y: curY - 14,
                    size: 8.5,
                    font: fontBold,
                    color: rgb(1, 1, 1)
                });
                curY -= 20;

                // Sub-bloque A: REPARADA
                const repH = 128;
                curY -= repH;
                page.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: repH,
                    color: rgb(1, 1, 1),
                    borderColor: rgb(0.75, 0.8, 0.88),
                    borderWidth: 1
                });

                // Checkbox Reparada
                page.drawRectangle({
                    x: margin + 12,
                    y: curY + repH - 22,
                    width: 13,
                    height: 13,
                    borderColor: rgb(0.1, 0.5, 0.3),
                    borderWidth: 1.2,
                    color: rgb(1, 1, 1)
                });
                if (p.reparada) {
                    page.drawText('X', { x: margin + 15, y: curY + repH - 20, size: 10, font: fontBold, color: rgb(0.1, 0.5, 0.3) });
                }
                page.drawText('REPARADA  (Información del resultado de la reparación):', {
                    x: margin + 32,
                    y: curY + repH - 19,
                    size: 9,
                    font: fontBold,
                    color: rgb(0.1, 0.45, 0.28)
                });

                if (p.resultadoRep) {
                    const lines = wrapPdfText(p.resultadoRep, fontRegular, 9.5, pageW - margin * 2 - 24);
                    let ry = curY + repH - 38;
                    lines.slice(0, 5).forEach(line => {
                        page.drawText(line, { x: margin + 12, y: ry, size: 9.5, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });
                        ry -= 17;
                    });
                } else {
                    for (let l = 0; l < 4; l++) {
                        const ly = curY + repH - 42 - (l * 21);
                        page.drawLine({ start: { x: margin + 12, y: ly }, end: { x: pageW - margin - 12, y: ly }, thickness: 0.5, color: rgb(0.8, 0.83, 0.88) });
                    }
                }

                // Sub-bloque B: NO REPARADA + A desguace / Para piezas
                curY -= 12;
                const noRepH = 148;
                curY -= noRepH;
                page.drawRectangle({
                    x: margin,
                    y: curY,
                    width: pageW - margin * 2,
                    height: noRepH,
                    color: rgb(1, 1, 1),
                    borderColor: rgb(0.75, 0.8, 0.88),
                    borderWidth: 1
                });

                // Checkbox No Reparada
                page.drawRectangle({
                    x: margin + 12,
                    y: curY + noRepH - 22,
                    width: 13,
                    height: 13,
                    borderColor: rgb(0.75, 0.15, 0.15),
                    borderWidth: 1.2,
                    color: rgb(1, 1, 1)
                });
                if (p.noReparada) {
                    page.drawText('X', { x: margin + 15, y: curY + noRepH - 20, size: 10, font: fontBold, color: rgb(0.75, 0.15, 0.15) });
                }
                page.drawText('NO REPARADA  (Indicar el porqué):', {
                    x: margin + 32,
                    y: curY + noRepH - 19,
                    size: 9,
                    font: fontBold,
                    color: rgb(0.75, 0.15, 0.15)
                });

                // Sub-checks asociados: A desguace / Para piezas
                const chkDesgX = pageW - margin - 210;
                page.drawRectangle({
                    x: chkDesgX,
                    y: curY + noRepH - 22,
                    width: 12,
                    height: 12,
                    borderColor: rgb(0.3, 0.35, 0.4),
                    borderWidth: 1,
                    color: rgb(1, 1, 1)
                });
                if (p.aDesguace) {
                    page.drawText('X', { x: chkDesgX + 2.5, y: curY + noRepH - 20, size: 9, font: fontBold, color: rgb(0.75, 0.15, 0.15) });
                }
                page.drawText('A desguace', { x: chkDesgX + 17, y: curY + noRepH - 19, size: 8.5, font: fontBold, color: rgb(0.2, 0.25, 0.3) });

                const chkPiezasX = pageW - margin - 105;
                page.drawRectangle({
                    x: chkPiezasX,
                    y: curY + noRepH - 22,
                    width: 12,
                    height: 12,
                    borderColor: rgb(0.3, 0.35, 0.4),
                    borderWidth: 1,
                    color: rgb(1, 1, 1)
                });
                if (p.paraPiezas) {
                    page.drawText('X', { x: chkPiezasX + 2.5, y: curY + noRepH - 20, size: 9, font: fontBold, color: rgb(0.75, 0.15, 0.15) });
                }
                page.drawText('Para piezas', { x: chkPiezasX + 17, y: curY + noRepH - 19, size: 8.5, font: fontBold, color: rgb(0.2, 0.25, 0.3) });

                if (p.motivoNoRep) {
                    const lines = wrapPdfText(p.motivoNoRep, fontRegular, 9.5, pageW - margin * 2 - 24);
                    let my = curY + noRepH - 40;
                    lines.slice(0, 5).forEach(line => {
                        page.drawText(line, { x: margin + 12, y: my, size: 9.5, font: fontRegular, color: rgb(0.1, 0.1, 0.1) });
                        my -= 17;
                    });
                } else {
                    for (let l = 0; l < 4; l++) {
                        const ly = curY + noRepH - 44 - (l * 21);
                        page.drawLine({ start: { x: margin + 12, y: ly }, end: { x: pageW - margin - 12, y: ly }, thickness: 0.5, color: rgb(0.8, 0.83, 0.88) });
                    }
                }

                // Pie de firmas
                const sigY = margin + 22;
                page.drawText('Firma Operario / Comunicante:', { x: margin, y: sigY + 22, size: 8, font: fontBold, color: rgb(0.35, 0.4, 0.45) });
                page.drawLine({ start: { x: margin, y: sigY }, end: { x: margin + 210, y: sigY }, thickness: 0.8, color: rgb(0.4, 0.45, 0.5) });

                page.drawText('Firma Responsable / Taller:', { x: pageW - margin - 210, y: sigY + 22, size: 8, font: fontBold, color: rgb(0.35, 0.4, 0.45) });
                page.drawLine({ start: { x: pageW - margin - 210, y: sigY }, end: { x: pageW - margin, y: sigY }, thickness: 0.8, color: rgb(0.4, 0.45, 0.5) });

                const pdfBytes = await pdfDoc.save();
                const fileName = `PARTE_${(p.numParte || 'MAQUINARIA').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
                if (directPrint) {
                    printPdfBytesDirectly(pdfBytes, fileName);
                    showToast('Abriendo impresión directa del parte de maquinaria...');
                    return;
                }
                const blob = new Blob([pdfBytes], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);

                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 4000);
                showToast('Parte de maquinaria guardado en Descargas');
            } catch (err) {
                console.error(err);
                showToast('Error al generar el PDF');
            }
        }

        // =========================================================================
        // --- ADJUNTAR ESCANEOS Y RECONOCIMIENTO MANUSCRITO CON IA (GEMINI) ---
        // =========================================================================
        async function handleArborScanUpload(e) {
            const file = e.target.files[0];
            if (!file) return;
            const id = document.getElementById('arborEditId').value;
            const buffer = await file.arrayBuffer();

            await idbSaveFile(`arbor_scan_${id}`, {
                name: file.name,
                type: file.type || 'application/pdf',
                buffer
            });

            const list = getArborPartes();
            const idx = list.findIndex(p => p.id === id);
            if (idx !== -1) {
                list[idx].hasScan = true;
                list[idx].scanName = file.name;
                saveArborPartes(list);
            }

            document.getElementById('arborScanStatus').innerHTML = `
                <span class="font-semibold text-emerald-700 dark:text-emerald-300"><i class="fa-solid fa-circle-check mr-1"></i> Adjuntado: ${escapeHtml(file.name)}</span>
                <button type="button" onclick="downloadSavedScan('arbor_scan_${id}', '${escapeJs(file.name)}')" class="text-brand-600 font-bold hover:underline">Ver / Descargar escaneo</button>
            `;
            showToast('Documento escaneado adjuntado');
            e.target.value = '';
        }

        async function handleMaqScanUpload(e) {
            const file = e.target.files[0];
            if (!file) return;
            const id = document.getElementById('maqEditId').value;
            const buffer = await file.arrayBuffer();

            await idbSaveFile(`maq_scan_${id}`, {
                name: file.name,
                type: file.type || 'application/pdf',
                buffer
            });

            const list = getMaqPartes();
            const idx = list.findIndex(p => p.id === id);
            if (idx !== -1) {
                list[idx].hasScan = true;
                list[idx].scanName = file.name;
                saveMaqPartes(list);
            } else {
                window._pendingMaqScan = true;
                window._pendingMaqScanName = file.name;
            }

            document.getElementById('maqScanStatus').innerHTML = `
                <span class="font-semibold text-emerald-700 dark:text-emerald-300"><i class="fa-solid fa-circle-check mr-1"></i> Adjuntado: ${escapeHtml(file.name)}</span>
                <button type="button" onclick="downloadSavedScan('maq_scan_${id}', '${escapeJs(file.name)}')" class="text-brand-600 font-bold hover:underline">Ver / Descargar escaneo</button>
            `;
            showToast('Documento escaneado adjuntado');
            e.target.value = '';
        }

        async function downloadSavedScan(key, fileName) {
            const stored = await idbGetFile(key);
            if (!stored || !stored.buffer) {
                showToast('No se encontró el archivo adjunto');
                return;
            }
            const blob = new Blob([stored.buffer], { type: stored.type || 'application/pdf' });
            const url = URL.createObjectURL(blob);
            window.open(url, '_blank');
        }

        async function fileRecordToBase64Images(fileRecord) {
            const images = [];
            if (fileRecord.type === 'application/pdf' || (fileRecord.name && fileRecord.name.toLowerCase().endsWith('.pdf'))) {
                const pdf = await pdfjsLib.getDocument({ data: fileRecord.buffer.slice(0) }).promise;
                // Renderizar hasta las últimas 2 páginas (donde suele estar la hoja rellenada a mano)
                const startPage = Math.max(1, pdf.numPages - 1);
                for (let p = startPage; p <= pdf.numPages; p++) {
                    const page = await pdf.getPage(p);
                    const viewport = page.getViewport({ scale: 1.8 });
                    const canvas = document.createElement('canvas');
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
                    images.push({ mimeType: 'image/jpeg', data: dataUrl.split(',')[1] });
                }
            } else {
                const blob = new Blob([fileRecord.buffer], { type: fileRecord.type || 'image/jpeg' });
                const dataUrl = await new Promise((res) => {
                    const r = new FileReader();
                    r.onload = () => res(r.result);
                    r.readAsDataURL(blob);
                });
                images.push({ mimeType: fileRecord.type || 'image/jpeg', data: dataUrl.split(',')[1] });
            }
            return images;
        }

        function waitAbortableMs(ms, abortSignal = null) {
            return new Promise((resolve, reject) => {
                if ((typeof exportAbortFlag !== 'undefined' && exportAbortFlag) || (abortSignal && abortSignal.aborted)) {
                    reject(new Error('EXPORT_CANCELLED'));
                    return;
                }
                let checkInterval = null;
                const onAbort = () => {
                    clearTimeout(timer);
                    if (checkInterval) clearInterval(checkInterval);
                    reject(new Error('EXPORT_CANCELLED'));
                };
                const timer = setTimeout(() => {
                    if (checkInterval) clearInterval(checkInterval);
                    if (abortSignal) abortSignal.removeEventListener('abort', onAbort);
                    resolve();
                }, ms);
                if (abortSignal) {
                    abortSignal.addEventListener('abort', onAbort, { once: true });
                }
                checkInterval = setInterval(() => {
                    if (typeof exportAbortFlag !== 'undefined' && exportAbortFlag) {
                        clearTimeout(timer);
                        clearInterval(checkInterval);
                        if (abortSignal) abortSignal.removeEventListener('abort', onAbort);
                        reject(new Error('EXPORT_CANCELLED'));
                    }
                }, 250);
            });
        }

        async function callGeminiVisionJSON(promptText, base64Images, abortSignal = null, onRetryStatus = null) {
            const apiKey = (localStorage.getItem('solivent_gemini_api_key') || '').trim();
            if (!apiKey) {
                openGeminiConfigModal();
                throw new Error('Falta configurar la API Key de Gemini.');
            }

            const parts = [{ text: promptText }];
            base64Images.forEach(img => {
                parts.push({ inline_data: { mime_type: img.mimeType, data: img.data } });
            });

            const maxAttempts = 4; // 1 intento inicial + hasta 3 reintentos con espera progresiva
            const retryDelaysSec = [4, 8, 15];
            let lastError = null;

            for (let attempt = 1; attempt <= maxAttempts; attempt++) {
                if ((typeof exportAbortFlag !== 'undefined' && exportAbortFlag) || (abortSignal && abortSignal.aborted)) {
                    throw new Error('EXPORT_CANCELLED');
                }

                let response;
                try {
                    const fetchOpts = {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-goog-api-key': apiKey
                        },
                        body: JSON.stringify({
                            contents: [{ parts }],
                            generationConfig: { response_mime_type: 'application/json' }
                        })
                    };
                    if (abortSignal) fetchOpts.signal = abortSignal;
                    response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', fetchOpts);
                } catch (netErr) {
                    if ((netErr && netErr.name === 'AbortError') || (typeof exportAbortFlag !== 'undefined' && exportAbortFlag)) {
                        throw new Error((typeof exportAbortFlag !== 'undefined' && exportAbortFlag) ? 'EXPORT_CANCELLED' : 'La conexión con Gemini fue interrumpida.');
                    }
                    throw new Error('No se pudo conectar con Google Gemini desde este navegador (posible bloqueo de firewall/proxy en Terminal Server o falta de internet).');
                }

                if (response.ok) {
                    const json = await response.json();
                    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
                    const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
                    return JSON.parse(cleanJson);
                }

                let detail = '';
                try {
                    const errJson = await response.json();
                    detail = errJson.error?.message || JSON.stringify(errJson);
                } catch (e) {
                    detail = await response.text();
                }

                const isTransientOverload = response.status === 503 || response.status === 429 || /high demand|overloaded|unavailable|quota|rate limit/i.test(detail);
                lastError = new Error(`Error de Google Gemini (${response.status}): ${detail}`);

                if (!isTransientOverload || attempt === maxAttempts) {
                    throw lastError;
                }

                const waitSec = retryDelaysSec[attempt - 1] || 10;
                for (let remaining = waitSec; remaining > 0; remaining--) {
                    if ((typeof exportAbortFlag !== 'undefined' && exportAbortFlag) || (abortSignal && abortSignal.aborted)) {
                        throw new Error('EXPORT_CANCELLED');
                    }
                    const statusMsg = `Alta demanda en Google. Reintento automático ${attempt}/${maxAttempts - 1} en ${remaining}s... (pulsa "Detener proceso" para cancelar)`;
                    if (typeof onRetryStatus === 'function') {
                        onRetryStatus(statusMsg);
                    } else if (typeof updateExportProgress === 'function' && document.getElementById('exportProgressBox') && !document.getElementById('exportProgressBox').classList.contains('hidden')) {
                        const lbl = document.getElementById('exportProgressText');
                        if (lbl) lbl.innerText = statusMsg;
                    }
                    await waitAbortableMs(1000, abortSignal);
                }
            }

            throw lastError || new Error('No se recibió respuesta de Google Gemini.');
        }

        async function runArborHandwritingOCR() {
            const id = document.getElementById('arborEditId').value;
            const stored = await idbGetFile(`arbor_scan_${id}`);
            if (!stored || !stored.buffer) {
                showToast('Primero adjunta el PDF o foto escaneada del parte');
                return;
            }

            const btn = document.getElementById('btnRunArborAI');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Leyendo escritura...';

            try {
                const imgs = await fileRecordToBase64Images(stored);
                const catalog = getArborPiecesCatalog();
                const prompt = `Eres un asistente administrativo de taller. Lee este parte de reparación de equipos ArborSystems rellenado a mano y devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "tecnico": "nombre del técnico escrito a mano o cadena vacía",
  "fechaRep": "fecha en formato YYYY-MM-DD si aparece, o cadena vacía",
  "descRep": "transcripción del texto escrito a mano en la descripción de la reparación",
  "observaciones": "transcripción del texto escrito a mano en observaciones",
  "piezas": [
    { "nombre": "nombre exacto del catálogo más parecido", "cantidad": "cantidad escrita al lado (ej: 1, 2)" }
  ]
}
Catálogo oficial de piezas para hacer coincidir los nombres:
${JSON.stringify(catalog)}`;

                const result = await callGeminiVisionJSON(prompt, imgs);

                if (result.tecnico) document.getElementById('arborTecnico').value = result.tecnico;
                if (result.fechaRep) document.getElementById('arborFechaRep').value = result.fechaRep;
                if (result.descRep) document.getElementById('arborDescRep').value = result.descRep;
                if (result.observaciones) document.getElementById('arborObservaciones').value = result.observaciones;

                if (Array.isArray(result.piezas)) {
                    result.piezas.forEach(p => {
                        if (p.nombre && catalog.includes(p.nombre)) {
                            currentArborModalPiecesState[p.nombre] = String(p.cantidad || '1');
                        }
                    });
                    renderArborModalPieces();
                }

                document.getElementById('arborScanStatus').innerHTML = `<span class="font-bold text-emerald-700 dark:text-emerald-300"><i class="fa-solid fa-circle-check mr-1"></i> ¡Lectura completada! Revisa los campos rellenados arriba.</span>`;
                showToast('¡Campos rellenados automáticamente desde el escaneo!');
            } catch (err) {
                console.error(err);
                document.getElementById('arborScanStatus').innerHTML = `<span class="font-bold text-red-600 dark:text-red-400"><i class="fa-solid fa-triangle-exclamation mr-1"></i> ${escapeHtml(err.message || 'Error al leer el documento')}</span>`;
                suiteAlert('Aviso Lectura IA:\n\n' + (err.message || 'No se pudo leer el documento con IA'));
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }

        async function runMaqHandwritingOCR() {
            const id = document.getElementById('maqEditId').value;
            const stored = await idbGetFile(`maq_scan_${id}`);
            if (!stored || !stored.buffer) {
                showToast('Primero adjunta el PDF o foto escaneada del parte');
                return;
            }

            const btn = document.getElementById('btnRunMaqAI');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Leyendo escritura...';

            try {
                const imgs = await fileRecordToBase64Images(stored);
                const prompt = `Eres un asistente administrativo de taller de jardinería. Lee este parte de incidencia/reparación de maquinaria rellenado a mano y devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "maquina": "nº interno o modelo de máquina escrito a mano",
  "fechaCom": "fecha en formato YYYY-MM-DD si aparece, o cadena vacía",
  "personaCom": "nombre de la persona que comunica la incidencia",
  "incidencia": "texto escrito en la explicación de la incidencia",
  "lugarRep": "lugar o taller donde se lleva a reparar",
  "reparada": true o false según si está marcada la casilla REPARADA,
  "resultadoRep": "texto escrito en el apartado de resultado de la reparación",
  "noReparada": true o false según si está marcada la casilla NO REPARADA,
  "motivoNoRep": "texto escrito en el porqué no se ha reparado",
  "aDesguace": true o false según si está marcada la casilla A desguace,
  "paraPiezas": true o false según si está marcada la casilla Para piezas
}`;

                const result = await callGeminiVisionJSON(prompt, imgs);

                if (result.maquina) document.getElementById('maqMachineInput').value = result.maquina;
                if (result.fechaCom) document.getElementById('maqFechaCom').value = result.fechaCom;
                if (result.personaCom) document.getElementById('maqPersonaCom').value = result.personaCom;
                if (result.incidencia) document.getElementById('maqIncidencia').value = result.incidencia;
                if (result.lugarRep) document.getElementById('maqLugarRep').value = result.lugarRep;

                document.getElementById('chkMaqReparada').checked = Boolean(result.reparada);
                if (result.resultadoRep) document.getElementById('maqResultadoRep').value = result.resultadoRep;

                document.getElementById('chkMaqNoReparada').checked = Boolean(result.noReparada);
                if (result.motivoNoRep) document.getElementById('maqMotivoNoRep').value = result.motivoNoRep;
                document.getElementById('chkMaqDesguace').checked = Boolean(result.aDesguace);
                document.getElementById('chkMaqParaPiezas').checked = Boolean(result.paraPiezas);

                document.getElementById('maqScanStatus').innerHTML = `<span class="font-bold text-emerald-700 dark:text-emerald-300"><i class="fa-solid fa-circle-check mr-1"></i> ¡Lectura completada! Revisa los campos rellenados arriba.</span>`;
                showToast('¡Campos rellenados automáticamente desde el escaneo!');
            } catch (err) {
                console.error(err);
                document.getElementById('maqScanStatus').innerHTML = `<span class="font-bold text-red-600 dark:text-red-400"><i class="fa-solid fa-triangle-exclamation mr-1"></i> ${escapeHtml(err.message || 'Error al leer el documento')}</span>`;
                suiteAlert('Aviso Lectura IA:\n\n' + (err.message || 'No se pudo leer el documento con IA'));
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }

        // --- Respaldo y Restauración Global de Partes y Catálogos ---
        function exportAllPartesJSON() {
            const payload = {
                version: 'v09_partes',
                exportedAt: new Date().toISOString(),
                partesArbor: getArborPartes(),
                partesMaq: getMaqPartes(),
                catalogoPiezasArbor: getArborPiecesCatalog(),
                catalogoMaquinaria: getMaqCatalog()
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `respaldo_partes_solivent_${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Copia de seguridad de partes descargada');
        }

        function mergeRecordsById(existingArr, incomingArr) {
            const map = new Map();
            (Array.isArray(existingArr) ? existingArr : []).forEach(item => {
                if (item && item.id) map.set(item.id, item);
            });
            (Array.isArray(incomingArr) ? incomingArr : []).forEach(item => {
                if (item && item.id) map.set(item.id, item);
            });
            return Array.from(map.values());
        }

        function importAllPartesJSON(e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (evt) => {
                try {
                    const raw = JSON.parse(evt.target.result);
                    const data = (raw && raw.data && typeof raw.data === 'object') ? raw.data : raw;
                    if (typeof saveEmergencySnapshotToIDB === 'function') {
                        await saveEmergencySnapshotToIDB('antes_importar_partes');
                    }
                    const incArbor = data.partesArbor || data.arborPartes;
                    const incMaq = data.partesMaq || data.maqPartes;
                    const incPieces = data.catalogoPiezasArbor || data.arborPiecesCatalog;
                    const incMaqCat = data.catalogoMaquinaria || data.maqCatalog;

                    if (Array.isArray(incArbor) && incArbor.length > 0) {
                        saveArborPartes(mergeRecordsById(getArborPartes(), incArbor));
                    }
                    if (Array.isArray(incMaq) && incMaq.length > 0) {
                        saveMaqPartes(mergeRecordsById(getMaqPartes(), incMaq));
                    }
                    if (Array.isArray(incPieces) && incPieces.length > 0) {
                        saveArborPiecesCatalog(incPieces);
                    }
                    if (Array.isArray(incMaqCat) && incMaqCat.length > 0) {
                        saveMaqCatalog(mergeRecordsById(getMaqCatalog(), incMaqCat));
                    }
                    showToast('Partes y catálogos fusionados sin borrar registros previos');
                } catch (err) {
                    showToast('Error al leer el archivo de respaldo');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        }

    
        // Sincronizar sesión de correo entre pestañas abiertas en tiempo real
        window.addEventListener('storage', (e) => {
            if (e.key === 'solivent_gmail_token' || e.key === 'solivent_gmail_token_exp') {
                const shared = loadStoredGmailToken();
                if (shared.token && Date.now() < shared.expiresAt) {
                    gmailAccessToken = shared.token;
                    gmailTokenExpiresAt = shared.expiresAt;
                    scheduleGmailSilentRefresh();
                    updateMailConnectionUI(true, currentConnectedMailAddress);
                    refreshHomeMailBadge();
                    if (activeTabKey === 'mail' && currentMailThreads.length === 0) {
                        loadMailThreads(false);
                    }
                } else {
                    gmailAccessToken = null;
                    gmailTokenExpiresAt = 0;
                    updateMailConnectionUI(false);
                }
            }
        });

        async function triggerBackgroundMailAutoSync(forceThreadCheck = false) {
            if (window.location.protocol === 'file:') return;
            if (!gmailAccessToken || Date.now() >= (gmailTokenExpiresAt - 4 * 60 * 1000)) {
                if (localStorage.getItem('solivent_gmail_was_connected') === '1') {
                    try {
                        await silentRefreshGmailToken();
                    } catch (e) {
                        if (!gmailAccessToken || Date.now() >= gmailTokenExpiresAt) {
                            updateMailConnectionUI(false);
                            return;
                        }
                    }
                } else {
                    updateMailConnectionUI(false);
                    return;
                }
            }

            try {
                await refreshHomeMailBadge(forceThreadCheck);
            } catch (e) {}
        }

        let lastFocusMailAutoSyncAt = 0;
        const MAIL_AUTOSYNC_FOCUS_COOLDOWN_MS = 15 * 1000;

        function triggerFocusMailAutoSync() {
            const now = Date.now();
            if (now - lastFocusMailAutoSyncAt < MAIL_AUTOSYNC_FOCUS_COOLDOWN_MS) return;
            lastFocusMailAutoSyncAt = now;
            triggerBackgroundMailAutoSync(true);
        }

        // Sincronización automática periódica cada 60 segundos (solo con sesión activa, sin popups)
        setInterval(() => {
            triggerBackgroundMailAutoSync(false);
        }, 60 * 1000);

        // Sincronización inmediata al volver a la pestaña o ventana si hay sesión activa (con cooldown de 15 s)
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && gmailAccessToken && Date.now() < gmailTokenExpiresAt) {
                triggerFocusMailAutoSync();
            }
        });

        window.addEventListener('focus', () => {
            if (gmailAccessToken && Date.now() < gmailTokenExpiresAt) {
                triggerFocusMailAutoSync();
            }
        });

        window.addEventListener('load', () => {
            if (window.location.protocol !== 'file:' && gmailAccessToken && Date.now() < gmailTokenExpiresAt) {
                setTimeout(() => {
                    scheduleGmailSilentRefresh();
                    refreshHomeMailBadge();
                }, 1200);
            }
        });

        // =========================================================================
