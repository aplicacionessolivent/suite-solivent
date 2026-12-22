// MÓDULO: GESTIÓN DE PROYECTOS COLABORATIVA v5
        // Estructura en servidor: \\servidor\Compartida\CREACIÒ\App Proyectos\<Tipo>\<Código - Título>\
        // =========================================================================
        const PRJ_STORAGE_KEY = 'solivent_proyectos_v1';
        const PRJ_DELETED_KEY = 'solivent_proyectos_deleted_v1';
        const PRJ_SEQ_KEY = 'solivent_proyectos_seq_v1';
        const PRJ_USERS_KEY = 'solivent_proyectos_users_v1';
        const PRJ_DELETED_USERS_KEY = 'solivent_proyectos_deleted_users_v1';
        const PRJ_SESSION_KEY = 'solivent_proyectos_session_v1';
        const PRJ_CATALOGS_KEY = 'solivent_proyectos_catalogs_v1';
        const PRJ_MASTER_FILENAME = 'proyectos_maestro.json';
        const PRJ_DELETED_FOLDER_NAME = '_Eliminados';

        const DEFAULT_PRJ_STATUSES = [
            'En estudio',
            'Presentada / Presupuestada',
            'En curso / Adjudicada',
            'Pausado',
            'Finalizado'
        ];

        const DEFAULT_PRJ_NOTE_KINDS = [
            'Anotación general',
            'Visita / Trabajo en campo',
            'Llamada / Reunión cliente',
            'Incidencia / Aviso'
        ];

        const DEFAULT_PRJ_MILESTONES = [
            { id: 'ms_obra', label: 'Adjudicada · Pasa a Ejecución de Obra', color: 'emerald' },
            { id: 'ms_pres', label: 'Licitación / Oferta Presentada', color: 'blue' },
            { id: 'ms_aprob', label: 'Presupuesto / Modificado Aprobado', color: 'purple' },
            { id: 'ms_inc', label: 'Cambio de Alcance / Incidencia Relevante', color: 'amber' },
            { id: 'ms_fin', label: 'Recepción y Cierre de Expediente', color: 'teal' }
        ];

        const PRJ_COLOR_STYLES = {
            emerald: {
                name: 'Verde',
                dot: 'bg-emerald-500',
                card: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 border-l-4',
                badge: 'bg-emerald-600 text-white'
            },
            blue: {
                name: 'Azul',
                dot: 'bg-blue-500',
                card: 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-400 dark:border-blue-700 border-l-4',
                badge: 'bg-blue-600 text-white'
            },
            amber: {
                name: 'Ámbar',
                dot: 'bg-amber-500',
                card: 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700 border-l-4',
                badge: 'bg-amber-600 text-white'
            },
            purple: {
                name: 'Morado',
                dot: 'bg-purple-500',
                card: 'bg-purple-50/90 dark:bg-purple-950/40 border-purple-400 dark:border-purple-700 border-l-4',
                badge: 'bg-purple-600 text-white'
            },
            red: {
                name: 'Rojo',
                dot: 'bg-red-500',
                card: 'bg-red-50/90 dark:bg-red-950/40 border-red-400 dark:border-red-700 border-l-4',
                badge: 'bg-red-600 text-white'
            },
            teal: {
                name: 'Turquesa',
                dot: 'bg-teal-500',
                card: 'bg-teal-50/90 dark:bg-teal-950/40 border-teal-400 dark:border-teal-700 border-l-4',
                badge: 'bg-teal-600 text-white'
            }
        };

        let prjRootDirHandle = null;
        let currentDetailProjectId = null;
        let activePrjCatalogTab = 'statuses';
        let prjTimelinePage = 1;
        let prjTimelinePageSize = 10;
        let prjTimelineSortDesc = true;
        let prjDocsPage = 1;
        let prjDocsPageSize = 10;
        let prjDocsSortDesc = true;
        window._pendingCalendarProjectId = null;

        async function hashPrjPassword(plain, existingSaltHex = null) {
            const str = String(plain || '').trim();
            if (window.crypto && window.crypto.subtle) {
                const saltBytes = existingSaltHex
                    ? new Uint8Array(existingSaltHex.match(/.{1,2}/g).map(b => parseInt(b, 16)))
                    : crypto.getRandomValues(new Uint8Array(16));
                const saltHex = Array.from(saltBytes).map(b => b.toString(16).padStart(2, '0')).join('');
                const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(str), 'PBKDF2', false, ['deriveBits']);
                const derived = await crypto.subtle.deriveBits(
                    { name: 'PBKDF2', salt: saltBytes, iterations: 120000, hash: 'SHA-256' },
                    keyMat,
                    256
                );
                const hashHex = Array.from(new Uint8Array(derived)).map(b => b.toString(16).padStart(2, '0')).join('');
                return `pbkdf2$${saltHex}$${hashHex}`;
            }
            return 'plain_' + btoa(unescape(encodeURIComponent(str)));
        }

        async function verifyPrjPassword(plain, storedHash) {
            const str = String(plain || '').trim();
            const stored = String(storedHash || '');
            if (stored.startsWith('pbkdf2$')) {
                const parts = stored.split('$');
                if (parts.length !== 3) return false;
                const recomputed = await hashPrjPassword(str, parts[1]);
                return recomputed === stored;
            }
            // Compatibilidad con hashes SHA-256 anteriores
            if (window.crypto && window.crypto.subtle) {
                const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('solivent_prj_' + str));
                const legacyHash = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
                return legacyHash === stored;
            }
            return ('plain_' + btoa(unescape(encodeURIComponent(str)))) === stored;
        }

        function getDeletedPrjUserIds() {
            try {
                const raw = localStorage.getItem(PRJ_DELETED_USERS_KEY);
                return raw ? JSON.parse(raw) : [];
            } catch (e) {
                return [];
            }
        }

        function saveDeletedPrjUserIds(ids) {
            localStorage.setItem(PRJ_DELETED_USERS_KEY, JSON.stringify(Array.from(new Set(ids || []))));
        }

        function deduplicatePrjUsersList(users, deletedIdsSet = null) {
            const delSet = deletedIdsSet || new Set(getDeletedPrjUserIds());
            const byName = new Map();
            (users || []).forEach(u => {
                if (!u || !u.name || delSet.has(u.id)) return;
                const normName = String(u.name).trim().toLowerCase();
                if (!normName) return;
                if (!byName.has(normName)) {
                    byName.set(normName, { ...u, name: String(u.name).trim() });
                } else {
                    const prev = byName.get(normName);
                    const prevScore = (String(prev.passHash || '').startsWith('pbkdf2$') ? 2 : 0) + ((prev.updatedAt || prev.createdAt || 0) > (u.updatedAt || u.createdAt || 0) ? 1 : 0);
                    const curScore = (String(u.passHash || '').startsWith('pbkdf2$') ? 2 : 0) + ((u.updatedAt || u.createdAt || 0) >= (prev.updatedAt || prev.createdAt || 0) ? 1 : 0);
                    if (curScore >= prevScore) {
                        byName.set(normName, { ...u, name: String(u.name).trim() });
                    }
                }
            });
            return Array.from(byName.values());
        }

        function getPrjUsers() {
            try {
                const raw = localStorage.getItem(PRJ_USERS_KEY);
                const parsed = raw ? JSON.parse(raw) : [];
                return deduplicatePrjUsersList(parsed);
            } catch (e) {
                return [];
            }
        }

        function savePrjUsers(users) {
            const clean = deduplicatePrjUsersList(users);
            localStorage.setItem(PRJ_USERS_KEY, JSON.stringify(clean));
        }

        function getCurrentPrjSession() {
            try {
                const raw = sessionStorage.getItem(PRJ_SESSION_KEY) || localStorage.getItem(PRJ_SESSION_KEY);
                return raw ? JSON.parse(raw) : null;
            } catch (e) {
                return null;
            }
        }

        function setCurrentPrjSession(userObj) {
            if (!userObj) {
                sessionStorage.removeItem(PRJ_SESSION_KEY);
                localStorage.removeItem(PRJ_SESSION_KEY);
            } else {
                const s = JSON.stringify({ id: userObj.id, name: userObj.name, role: userObj.role });
                sessionStorage.setItem(PRJ_SESSION_KEY, s);
                localStorage.setItem(PRJ_SESSION_KEY, s);
            }
        }

        function getPrjActiveUser() {
            const sess = getCurrentPrjSession();
            return sess ? sess.name : '';
        }

        function getDeletedProjectIds() {
            try {
                const raw = localStorage.getItem(PRJ_DELETED_KEY);
                return raw ? JSON.parse(raw) : [];
            } catch (e) {
                return [];
            }
        }

        function saveDeletedProjectIds(ids) {
            localStorage.setItem(PRJ_DELETED_KEY, JSON.stringify(Array.from(new Set(ids))));
        }

        // --- CONTADOR CORRELATIVO PERSISTENTE POR AÑO (NUNCA RETROCEDE NI REUTILIZA CÓDIGOS) ---
        function getProjectSeqByYear() {
            try {
                const raw = localStorage.getItem(PRJ_SEQ_KEY);
                const parsed = raw ? JSON.parse(raw) : {};
                return (parsed && typeof parsed === 'object') ? parsed : {};
            } catch (e) {
                return {};
            }
        }

        function saveProjectSeqByYear(seqObj) {
            localStorage.setItem(PRJ_SEQ_KEY, JSON.stringify(seqObj || {}));
        }

        function extractPrjSeqNumberForYear(text, yearStr) {
            if (!text) return 0;
            const re = new RegExp('PRY-' + yearStr + '-([0-9]+)', 'gi');
            let maxFound = 0;
            let m;
            while ((m = re.exec(String(text))) !== null) {
                const n = parseInt(m[1], 10);
                if (!isNaN(n) && n > maxFound) maxFound = n;
            }
            return maxFound;
        }

        function computeHighestUsedSeqForYear(yearStr, extraMax = 0) {
            const seqMap = getProjectSeqByYear();
            let maxSeq = Math.max(parseInt(seqMap[yearStr] || '0', 10) || 0, extraMax || 0);

            // Revisar todos los proyectos activos en local
            getProjectsList().forEach(p => {
                const n = extractPrjSeqNumberForYear(p.code, yearStr);
                if (n > maxSeq) maxSeq = n;
                const nSub = extractPrjSeqNumberForYear(p.storedSubFolder, yearStr);
                if (nSub > maxSeq) maxSeq = nSub;
            });

            return maxSeq;
        }

        async function scanPhysicalFoldersMaxSeqForYear(yearStr) {
            let maxPhysical = 0;
            if (!prjRootDirHandle) return 0;
            try {
                const perm = await prjRootDirHandle.queryPermission({ mode: 'readwrite' });
                if (perm !== 'granted') return 0;
                for await (const [, typeHandle] of prjRootDirHandle.entries()) {
                    if (typeHandle.kind === 'directory') {
                        const nTop = extractPrjSeqNumberForYear(typeHandle.name, yearStr);
                        if (nTop > maxPhysical) maxPhysical = nTop;
                        try {
                            for await (const [subName] of typeHandle.entries()) {
                                const nSub = extractPrjSeqNumberForYear(subName, yearStr);
                                if (nSub > maxPhysical) maxPhysical = nSub;
                            }
                        } catch (subErr) {}
                    }
                }
            } catch (e) {}
            return maxPhysical;
        }

        async function allocateNextUniqueProjectCode(reserve = false) {
            const yearStr = String(new Date().getFullYear());
            const physicalMax = await scanPhysicalFoldersMaxSeqForYear(yearStr);
            const highest = computeHighestUsedSeqForYear(yearStr, physicalMax);
            const nextNum = highest + 1;

            if (reserve) {
                const seqMap = getProjectSeqByYear();
                seqMap[yearStr] = nextNum;
                saveProjectSeqByYear(seqMap);
            } else if (physicalMax > (getProjectSeqByYear()[yearStr] || 0)) {
                const seqMap = getProjectSeqByYear();
                seqMap[yearStr] = physicalMax;
                saveProjectSeqByYear(seqMap);
            }

            return `PRY-${yearStr}-${String(nextNum).padStart(3, '0')}`;
        }

        function getPrjCatalogs() {
            try {
                const raw = localStorage.getItem(PRJ_CATALOGS_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    return {
                        statuses: Array.isArray(parsed.statuses) && parsed.statuses.length ? parsed.statuses : [...DEFAULT_PRJ_STATUSES],
                        kinds: Array.isArray(parsed.kinds) && parsed.kinds.length ? parsed.kinds : [...DEFAULT_PRJ_NOTE_KINDS],
                        milestones: Array.isArray(parsed.milestones) && parsed.milestones.length ? parsed.milestones : DEFAULT_PRJ_MILESTONES.map(m => ({ ...m }))
                    };
                }
            } catch (e) {}
            return {
                statuses: [...DEFAULT_PRJ_STATUSES],
                kinds: [...DEFAULT_PRJ_NOTE_KINDS],
                milestones: DEFAULT_PRJ_MILESTONES.map(m => ({ ...m }))
            };
        }

        function savePrjCatalogs(catObj) {
            localStorage.setItem(PRJ_CATALOGS_KEY, JSON.stringify(catObj));
            populateProjectCatalogSelects();
        }

        function populateProjectCatalogSelects() {
            const cats = getPrjCatalogs();

            const filterSel = document.getElementById('prjStatusFilter');
            if (filterSel) {
                const cur = filterSel.value || 'ACTIVE';
                filterSel.innerHTML = `
                    <option value="ACTIVE">Activos (No finalizados)</option>
                    <option value="ALL">Todos los Estados</option>
                    ${cats.statuses.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
                `;
                if (Array.from(filterSel.options).some(o => o.value === cur)) filterSel.value = cur;
            }

            const formStatusSel = document.getElementById('prjStatus');
            if (formStatusSel) {
                const cur = formStatusSel.value;
                formStatusSel.innerHTML = cats.statuses.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
                if (cur && cats.statuses.includes(cur)) formStatusSel.value = cur;
            }

            const detailStatusSel = document.getElementById('prjDetailStatusSelect');
            if (detailStatusSel) {
                const cur = detailStatusSel.value;
                detailStatusSel.innerHTML = cats.statuses.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
                if (cur && cats.statuses.includes(cur)) detailStatusSel.value = cur;
            }

            const noteKindSel = document.getElementById('prjNoteKind');
            if (noteKindSel) {
                const cur = noteKindSel.value;
                noteKindSel.innerHTML = cats.kinds.map(k => `<option value="${escapeHtml(k)}">${escapeHtml(k)}</option>`).join('');
                if (cur && cats.kinds.includes(cur)) noteKindSel.value = cur;
            }

            const milestoneSel = document.getElementById('prjMilestoneSelect');
            if (milestoneSel) {
                const cur = milestoneSel.value;
                milestoneSel.innerHTML = cats.milestones.map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label)}</option>`).join('');
                if (cur && cats.milestones.some(m => m.id === cur)) milestoneSel.value = cur;
            }
        }

        function openPrjCatalogsModal(tab = 'statuses') {
            switchPrjCatalogTab(tab);
            document.getElementById('prjCatalogsModal').classList.remove('hidden');
        }

        function closePrjCatalogsModal() {
            document.getElementById('prjCatalogsModal').classList.add('hidden');
        }

        function switchPrjCatalogTab(tab) {
            activePrjCatalogTab = tab;
            const tabs = ['statuses', 'kinds', 'milestones'];
            tabs.forEach(t => {
                const btn = document.getElementById('prjCatTab_' + t);
                if (!btn) return;
                btn.className = t === tab
                    ? 'px-3 py-1.5 rounded-lg font-bold bg-brand-600 text-white'
                    : 'px-3 py-1.5 rounded-lg font-bold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200';
            });
            const colorWrap = document.getElementById('prjNewMilestoneColorWrap');
            if (colorWrap) {
                colorWrap.classList.toggle('hidden', tab !== 'milestones');
            }
            renderPrjCatalogItemsList();
        }

        function renderPrjCatalogItemsList() {
            const container = document.getElementById('prjCatalogItemsList');
            if (!container) return;
            const cats = getPrjCatalogs();

            if (activePrjCatalogTab === 'milestones') {
                const arr = cats.milestones;
                container.innerHTML = arr.map((item, idx) => {
                    const st = PRJ_COLOR_STYLES[item.color] || PRJ_COLOR_STYLES.emerald;
                    return `
                        <div class="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-gray-800">
                            <div class="flex items-center gap-2 min-w-0">
                                <span class="w-3.5 h-3.5 rounded-full flex-shrink-0 ${st.dot}"></span>
                                <span class="font-bold text-gray-800 dark:text-gray-100 truncate">${escapeHtml(item.label)}</span>
                            </div>
                            <div class="flex items-center gap-1.5 flex-shrink-0">
                                <select onchange="changePrjMilestoneColor(${idx}, this.value)" class="px-2 py-0.5 border border-gray-300 dark:border-gray-600 rounded bg-gray-50 dark:bg-gray-700 text-[11px] font-semibold">
                                    ${Object.entries(PRJ_COLOR_STYLES).map(([cKey, cVal]) => `<option value="${cKey}" ${item.color === cKey ? 'selected' : ''}>${cVal.name}</option>`).join('')}
                                </select>
                                <button type="button" onclick="renamePrjCatalogItem(${idx})" class="p-1 text-gray-400 hover:text-brand-600" title="Renombrar">
                                    <i class="fa-solid fa-pen"></i>
                                </button>
                                ${arr.length > 1 ? `
                                <button type="button" onclick="deletePrjCatalogItem(${idx})" class="p-1 text-gray-400 hover:text-red-500" title="Eliminar">
                                    <i class="fa-solid fa-trash-can"></i>
                                </button>` : ''}
                            </div>
                        </div>
                    `;
                }).join('');
                return;
            }

            const arr = activePrjCatalogTab === 'statuses' ? cats.statuses : cats.kinds;
            container.innerHTML = arr.map((item, idx) => `
                <div class="flex items-center justify-between px-3 py-2 bg-white dark:bg-gray-800">
                    <span class="font-semibold text-gray-800 dark:text-gray-100">${escapeHtml(item)}</span>
                    <div class="flex items-center gap-1.5">
                        <button type="button" onclick="renamePrjCatalogItem(${idx})" class="p-1 text-gray-400 hover:text-brand-600" title="Renombrar">
                            <i class="fa-solid fa-pen"></i>
                        </button>
                        ${arr.length > 1 ? `
                        <button type="button" onclick="deletePrjCatalogItem(${idx})" class="p-1 text-gray-400 hover:text-red-500" title="Eliminar">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>` : ''}
                    </div>
                </div>
            `).join('');
        }

        async function changePrjMilestoneColor(idx, newColor) {
            const cats = getPrjCatalogs();
            if (!cats.milestones[idx]) return;
            cats.milestones[idx].color = newColor;
            savePrjCatalogs(cats);
            renderPrjCatalogItemsList();
            if (currentDetailProjectId) renderCurrentProjectTimeline();
            await syncProjectsWithServer(false);
            showToast('Color actualizado');
        }

        async function addPrjCatalogItem(e) {
            e.preventDefault();
            const input = document.getElementById('prjNewCatalogItemInput');
            const val = input.value.trim();
            if (!val) return;
            const cats = getPrjCatalogs();

            if (activePrjCatalogTab === 'milestones') {
                const color = document.getElementById('prjNewMilestoneColor')?.value || 'emerald';
                if (cats.milestones.some(x => x.label.toLowerCase() === val.toLowerCase())) {
                    showToast('Ese hito ya existe');
                    return;
                }
                cats.milestones.push({
                    id: 'ms_' + Math.random().toString(36).substr(2, 7),
                    label: val,
                    color
                });
                savePrjCatalogs(cats);
                input.value = '';
                renderPrjCatalogItemsList();
                await syncProjectsWithServer(false);
                showToast('Hito añadido');
                return;
            }

            const arr = activePrjCatalogTab === 'statuses' ? cats.statuses : cats.kinds;
            if (arr.some(x => x.toLowerCase() === val.toLowerCase())) {
                showToast('Esa denominación ya existe');
                return;
            }
            arr.push(val);
            savePrjCatalogs(cats);
            input.value = '';
            renderPrjCatalogItemsList();
            await syncProjectsWithServer(false);
            showToast('Denominación añadida');
        }

        async function renamePrjCatalogItem(idx) {
            const cats = getPrjCatalogs();
            if (activePrjCatalogTab === 'milestones') {
                const item = cats.milestones[idx];
                if (!item) return;
                const newVal = prompt('Nueva denominación del hito:', item.label);
                if (!newVal || !newVal.trim() || newVal.trim() === item.label) return;
                item.label = newVal.trim();
                savePrjCatalogs(cats);
                renderPrjCatalogItemsList();
                await syncProjectsWithServer(false);
                showToast('Hito actualizado');
                return;
            }

            const arr = activePrjCatalogTab === 'statuses' ? cats.statuses : cats.kinds;
            const oldVal = arr[idx];
            if (!oldVal) return;
            const newVal = prompt('Nueva denominación:', oldVal);
            if (!newVal || !newVal.trim() || newVal.trim() === oldVal) return;
            const trimmed = newVal.trim();
            arr[idx] = trimmed;
            savePrjCatalogs(cats);

            let list = getProjectsList();
            if (activePrjCatalogTab === 'statuses') {
                list = list.map(p => p.status === oldVal ? { ...p, status: trimmed } : p);
            } else {
                list = list.map(p => ({
                    ...p,
                    timeline: (p.timeline || []).map(ev => ev.kind === oldVal ? { ...ev, kind: trimmed } : ev)
                }));
            }
            saveProjectsLocal(list);
            renderPrjCatalogItemsList();
            renderProjectsList();
            if (currentDetailProjectId) renderProjectDetailModal(currentDetailProjectId);
            await syncProjectsWithServer(false);
            showToast('Denominación actualizada');
        }

        async function deletePrjCatalogItem(idx) {
            const cats = getPrjCatalogs();
            if (activePrjCatalogTab === 'milestones') {
                if (cats.milestones.length <= 1) return;
                if (!confirm(`¿Eliminar el hito "${cats.milestones[idx].label}"?`)) return;
                cats.milestones.splice(idx, 1);
                savePrjCatalogs(cats);
                renderPrjCatalogItemsList();
                await syncProjectsWithServer(false);
                showToast('Hito eliminado');
                return;
            }

            const arr = activePrjCatalogTab === 'statuses' ? cats.statuses : cats.kinds;
            if (arr.length <= 1) return;
            if (!confirm(`¿Eliminar "${arr[idx]}" de la lista?`)) return;
            arr.splice(idx, 1);
            savePrjCatalogs(cats);
            renderPrjCatalogItemsList();
            await syncProjectsWithServer(false);
            showToast('Elemento eliminado');
        }

        // --- AUTENTICACIÓN Y GESTIÓN DE USUARIOS ---
        function renderPrjAuthState() {
            // Unificación con el usuario global de la suite (sin login individual en Proyectos)
            if (typeof getActiveSuiteUser === 'function') {
                const suiteUser = getActiveSuiteUser();
                if (suiteUser) {
                    const globalSess = {
                        id: 'suite_' + suiteUser.id,
                        name: suiteUser.name,
                        role: suiteUser.isAdmin ? 'Administrador' : 'Técnico'
                    };
                    setCurrentPrjSession(globalSess);
                    const gate = document.getElementById('prjAuthGateContainer');
                    const workspace = document.getElementById('prjWorkspaceContainer');
                    const pill = document.getElementById('prjLoggedUserPill');
                    if (gate) gate.classList.add('hidden');
                    if (workspace) workspace.classList.remove('hidden');
                    if (pill) pill.classList.remove('hidden');
                    const nEl = document.getElementById('prjLoggedUserName');
                    const rEl = document.getElementById('prjLoggedUserRole');
                    if (nEl) nEl.innerText = globalSess.name;
                    if (rEl) rEl.innerText = globalSess.role;
                    const lockedEl = document.getElementById('prjNoteAuthorLocked');
                    if (lockedEl) lockedEl.innerText = globalSess.name;
                    renderProjectsList();
                    return;
                }
            }
            const users = getPrjUsers();
            const session = getCurrentPrjSession();
            const gate = document.getElementById('prjAuthGateContainer');
            const workspace = document.getElementById('prjWorkspaceContainer');
            const pill = document.getElementById('prjLoggedUserPill');
            const loginForm = document.getElementById('prjLoginForm');
            const firstAdminForm = document.getElementById('prjFirstAdminForm');

            if (session && users.some(u => u.id === session.id)) {
                gate.classList.add('hidden');
                workspace.classList.remove('hidden');
                pill.classList.remove('hidden');
                document.getElementById('prjLoggedUserName').innerText = session.name;
                document.getElementById('prjLoggedUserRole').innerText = session.role || 'Técnico';
                const lockedEl = document.getElementById('prjNoteAuthorLocked');
                if (lockedEl) lockedEl.innerText = session.name;
                renderProjectsList();
                return;
            }

            setCurrentPrjSession(null);
            gate.classList.remove('hidden');
            workspace.classList.add('hidden');
            pill.classList.add('hidden');

            if (users.length === 0) {
                document.getElementById('prjAuthGateTitle').innerText = 'Configuración Inicial de Acceso';
                document.getElementById('prjAuthGateSubtitle').innerText = 'Crea el primer usuario Administrador para activar el control de firmas en Proyectos.';
                loginForm.classList.add('hidden');
                firstAdminForm.classList.remove('hidden');
            } else {
                document.getElementById('prjAuthGateTitle').innerText = 'Acceso al Módulo de Proyectos';
                document.getElementById('prjAuthGateSubtitle').innerText = 'Selecciona tu usuario e introduce tu contraseña para acceder.';
                firstAdminForm.classList.add('hidden');
                loginForm.classList.remove('hidden');
                const sel = document.getElementById('prjLoginUserSelect');
                sel.innerHTML = users.map(u => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)} (${escapeHtml(u.role || 'Técnico')})</option>`).join('');
            }
        }

        async function submitPrjFirstAdmin(e) {
            e.preventDefault();
            const name = document.getElementById('prjFirstAdminName').value.trim();
            const pass = document.getElementById('prjFirstAdminPass').value;
            if (!name || !pass) return;
            const hash = await hashPrjPassword(pass);
            const adminUser = {
                id: 'usr_' + Math.random().toString(36).substr(2, 9),
                name,
                role: 'Administrador',
                passHash: hash,
                createdAt: Date.now()
            };
            savePrjUsers([adminUser]);
            setCurrentPrjSession(adminUser);
            await syncProjectsWithServer(false);
            renderPrjAuthState();
            showToast(`Bienvenido/a, ${name}`);
        }

        async function submitPrjLogin(e) {
            e.preventDefault();
            const userId = document.getElementById('prjLoginUserSelect').value;
            const pass = document.getElementById('prjLoginPassInput').value;
            const users = getPrjUsers();
            const user = users.find(u => u.id === userId);
            if (!user) return;

            const isValidPass = await verifyPrjPassword(pass, user.passHash);
            if (!isValidPass) {
                if (typeof showToast === 'function') showToast('Contraseña incorrecta.');
                return;
            }
            // Migrar automáticamente hashes antiguos SHA-256 a PBKDF2 con sal aleatoria al iniciar sesión
            if (!String(user.passHash || '').startsWith('pbkdf2$')) {
                user.passHash = await hashPrjPassword(pass);
                savePrjUsers(users);
                syncProjectsWithServer(false).catch(() => {});
            }
            document.getElementById('prjLoginPassInput').value = '';
            setCurrentPrjSession(user);
            renderPrjAuthState();
            showToast(`Sesión iniciada como ${user.name}`);
            if (!(await ensurePrjFolderPermission(false)) && !prjLocalModeAckSession) {
                openPrjDisconnectedWarning('Carpeta Compartida No Conectada');
            }
        }

        function logoutProjectUser() {
            setCurrentPrjSession(null);
            closeProjectDetailModal();
            renderPrjAuthState();
            showToast('Sesión cerrada');
        }

        function openPrjUsersAdminModal() {
            renderPrjUsersAdminList();
            document.getElementById('prjUsersAdminModal').classList.remove('hidden');
        }

        function closePrjUsersAdminModal() {
            document.getElementById('prjUsersAdminModal').classList.add('hidden');
        }

        function renderPrjUsersAdminList() {
            const container = document.getElementById('prjUsersListContainer');
            if (!container) return;
            const users = getPrjUsers();
            container.innerHTML = users.map(u => `
                <div class="flex items-center justify-between px-3 py-2.5 bg-white dark:bg-gray-800">
                    <div>
                        <span class="font-bold text-gray-900 dark:text-white">${escapeHtml(u.name)}</span>
                        <span class="ml-1.5 text-[10px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 font-bold text-gray-600 dark:text-gray-300">${escapeHtml(u.role || 'Técnico')}</span>
                    </div>
                    ${users.length > 1 ? `
                    <button type="button" onclick="deletePrjUserAccount('${escapeJs(u.id)}')" class="text-red-500 hover:text-red-700 text-xs font-bold px-2 py-1" title="Eliminar usuario">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>` : '<span class="text-[10px] text-gray-400">Principal</span>'}
                </div>
            `).join('');
        }

        async function savePrjUserAccount(e) {
            e.preventDefault();
            const name = document.getElementById('prjNewUserName').value.trim();
            const role = document.getElementById('prjNewUserRole').value;
            const pass = document.getElementById('prjNewUserPass').value;
            if (!name || !pass) return;

            const hash = await hashPrjPassword(pass);
            let users = getPrjUsers();
            const now = Date.now();
            const existingIdx = users.findIndex(u => u.name.toLowerCase() === name.toLowerCase());
            if (existingIdx !== -1) {
                users[existingIdx] = { ...users[existingIdx], name, role, passHash: hash, updatedAt: now };
            } else {
                users.push({
                    id: 'usr_' + Math.random().toString(36).substr(2, 9),
                    name,
                    role,
                    passHash: hash,
                    createdAt: now,
                    updatedAt: now
                });
            }
            savePrjUsers(users);
            document.getElementById('prjNewUserName').value = '';
            document.getElementById('prjNewUserPass').value = '';
            renderPrjUsersAdminList();
            await syncProjectsWithServer(false);
            showToast(`Usuario "${name}" guardado`);
        }

        async function deletePrjUserAccount(userId) {
            let users = getPrjUsers();
            if (users.length <= 1) return;
            const targetUser = users.find(u => u.id === userId);
            if (!confirm(`¿Eliminar el usuario "${targetUser ? targetUser.name : ''}" del módulo Proyectos?`)) return;

            // Registrar también cualquier ID duplicado con el mismo nombre para que no vuelva desde el servidor
            const idsToTombstone = [userId];
            if (targetUser && targetUser.name) {
                const targetNorm = targetUser.name.trim().toLowerCase();
                try {
                    const rawAll = JSON.parse(localStorage.getItem(PRJ_USERS_KEY) || '[]');
                    rawAll.forEach(u => {
                        if (u && u.name && u.name.trim().toLowerCase() === targetNorm && u.id) {
                            idsToTombstone.push(u.id);
                        }
                    });
                } catch (e) {}
                users = users.filter(u => u.id !== userId && u.name.trim().toLowerCase() !== targetNorm);
            } else {
                users = users.filter(u => u.id !== userId);
            }

            saveDeletedPrjUserIds([...getDeletedPrjUserIds(), ...idsToTombstone]);
            savePrjUsers(users);
            renderPrjUsersAdminList();
            await syncProjectsWithServer(false);
            showToast('Usuario eliminado definitivamente');
        }

        // --- DATOS, JERARQUÍA DE CARPETAS POR TIPO Y TRASLADO ATÓMICO ---
        function getProjectsList() {
            try {
                const raw = localStorage.getItem(PRJ_STORAGE_KEY);
                const deletedSet = new Set(getDeletedProjectIds());
                const arr = raw ? JSON.parse(raw) : [];
                return arr.filter(p => p && !deletedSet.has(p.id));
            } catch (e) {
                return [];
            }
        }

        function saveProjectsLocal(list) {
            const deletedSet = new Set(getDeletedProjectIds());
            const clean = (list || []).filter(p => p && !deletedSet.has(p.id));
            localStorage.setItem(PRJ_STORAGE_KEY, JSON.stringify(clean));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB(PRJ_STORAGE_KEY, clean);
        }

        function sanitizeFolderName(str) {
            return String(str || 'Proyecto')
                .split('/').join(' - ')
                .split('\\').join('_')
                .replace(/[<>:"|?*]/g, '_')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 70);
        }

        function getProjectTypeFolderName(prj) {
            return sanitizeFolderName(prj.type || 'Otros');
        }

        function getProjectSubfolderName(prj) {
            const code = sanitizeFolderName(prj.code || prj.id);
            const title = sanitizeFolderName(prj.title || 'Sin_titulo');
            return `${code} - ${title}`;
        }

        async function getProjectPhysicalDirectory(prj, createIfMissing = true) {
            if (!prjRootDirHandle) return null;
            const typeFolder = prj.storedTypeFolder || getProjectTypeFolderName(prj);
            const subFolder = prj.storedSubFolder || getProjectSubfolderName(prj);
            const typeDir = await prjRootDirHandle.getDirectoryHandle(typeFolder, { create: createIfMissing });
            return await typeDir.getDirectoryHandle(subFolder, { create: createIfMissing });
        }

        async function moveProjectPhysicalDirectory(oldTypeFolder, oldSubFolder, newTypeFolder, newSubFolder) {
            if (!prjRootDirHandle) return;
            if (oldTypeFolder === newTypeFolder && oldSubFolder === newSubFolder) return;

            try {
                const oldTypeDir = await prjRootDirHandle.getDirectoryHandle(oldTypeFolder, { create: false });
                const oldSubDir = await oldTypeDir.getDirectoryHandle(oldSubFolder, { create: false });

                const newTypeDir = await prjRootDirHandle.getDirectoryHandle(newTypeFolder, { create: true });
                const newSubDir = await newTypeDir.getDirectoryHandle(newSubFolder, { create: true });

                for await (const [entryName, entryHandle] of oldSubDir.entries()) {
                    if (entryHandle.kind === 'file') {
                        const file = await entryHandle.getFile();
                        const destHandle = await newSubDir.getFileHandle(entryName, { create: true });
                        const writable = await destHandle.createWritable();
                        await writable.write(file);
                        await writable.close();
                    }
                }

                await oldTypeDir.removeEntry(oldSubFolder, { recursive: true });
            } catch (err) {
                console.warn('No había carpeta antigua que mover o no se pudo eliminar:', err);
            }
        }

        async function savePrjDirHandleToIDB(handle) {
            try {
                const db = await openPartesDB();
                const tx = db.transaction('files', 'readwrite');
                tx.objectStore('files').put({ key: 'proyectos_shared_dir_handle', handle });
            } catch (e) {}
        }

        async function loadPrjDirHandleFromIDB() {
            try {
                const db = await openPartesDB();
                return new Promise(resolve => {
                    const tx = db.transaction('files', 'readonly');
                    const req = tx.objectStore('files').get('proyectos_shared_dir_handle');
                    req.onsuccess = () => resolve(req.result ? req.result.handle : null);
                    req.onerror = () => resolve(null);
                });
            } catch (e) {
                return null;
            }
        }

        async function saveProjectBlobFallbackIDB(prjId, fileName, fileBlob) {
            try {
                const db = await openPartesDB();
                const tx = db.transaction('files', 'readwrite');
                tx.objectStore('files').put({
                    key: `prj_doc_${prjId}_${fileName}`,
                    blob: fileBlob,
                    name: fileName,
                    updatedAt: Date.now()
                });
            } catch (e) {}
        }

        async function getProjectBlobFallbackIDB(prjId, fileName) {
            try {
                const db = await openPartesDB();
                return new Promise(resolve => {
                    const tx = db.transaction('files', 'readonly');
                    const req = tx.objectStore('files').get(`prj_doc_${prjId}_${fileName}`);
                    req.onsuccess = () => resolve(req.result ? req.result.blob : null);
                    req.onerror = () => resolve(null);
                });
            } catch (e) {
                return null;
            }
        }

        async function deleteProjectBlobFallbackIDB(prjId, fileName) {
            try {
                const db = await openPartesDB();
                const tx = db.transaction('files', 'readwrite');
                tx.objectStore('files').delete(`prj_doc_${prjId}_${fileName}`);
            } catch (e) {}
        }

        let prjLocalModeAckSession = false;
        let _pendingAfterPrjConnectCallback = null;

        function openPrjDisconnectedWarning(customTitle = 'Carpeta Compartida No Conectada', onConnectedCb = null) {
            _pendingAfterPrjConnectCallback = typeof onConnectedCb === 'function' ? onConnectedCb : null;
            const titleEl = document.getElementById('prjWarnModalTitle');
            if (titleEl) titleEl.innerText = customTitle;
            const modal = document.getElementById('prjDisconnectedWarningModal');
            if (modal) modal.classList.remove('hidden');
        }

        function dismissPrjDisconnectedWarning() {
            prjLocalModeAckSession = true;
            const modal = document.getElementById('prjDisconnectedWarningModal');
            if (modal) modal.classList.add('hidden');
            const cb = _pendingAfterPrjConnectCallback;
            _pendingAfterPrjConnectCallback = null;
            if (cb) cb(false);
        }

        async function connectFromPrjWarningModal() {
            const modal = document.getElementById('prjDisconnectedWarningModal');
            if (modal) modal.classList.add('hidden');
            await connectProjectsSharedFolder();
            const connected = await ensurePrjFolderPermission(false);
            const cb = _pendingAfterPrjConnectCallback;
            _pendingAfterPrjConnectCallback = null;
            if (cb) cb(connected);
        }

        function updatePrjServerStatusUI(connected, folderName = '') {
            const banner = document.getElementById('prjServerBanner');
            const iconBox = document.getElementById('prjServerStatusIcon');
            const badge = document.getElementById('prjServerBadge');
            const linkBtn = document.getElementById('btnLinkProyectosFolder');
            const btnText = document.getElementById('btnLinkProyectosText');
            const syncBtn = document.getElementById('btnSyncProyectosNow');
            if (!iconBox || !badge) return;

            if (connected) {
                if (banner) {
                    banner.className = 'bg-white dark:bg-gray-800 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3';
                }
                iconBox.className = 'w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-lg flex-shrink-0';
                badge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
                badge.innerText = `Conectado (${folderName || 'App Proyectos'})`;
                if (linkBtn) {
                    linkBtn.className = 'px-3.5 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 rounded-xl text-xs font-bold transition flex items-center gap-1.5';
                }
                if (btnText) btnText.innerText = 'Cambiar Carpeta';
                if (syncBtn) {
                    syncBtn.className = 'px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-black transition shadow-md flex items-center gap-2';
                    syncBtn.classList.remove('hidden');
                }
            } else {
                if (banner) {
                    banner.className = 'bg-red-50/70 dark:bg-red-950/25 p-4 rounded-2xl border-2 border-red-300 dark:border-red-800 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3';
                }
                iconBox.className = 'w-10 h-10 rounded-xl bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400 flex items-center justify-center text-lg flex-shrink-0';
                badge.className = 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-red-600 text-white';
                badge.innerText = prjRootDirHandle ? 'DESCONECTADA · Pulsa el botón rojo' : 'NO VINCULADA · Sin conexión al servidor';
                if (linkBtn) {
                    linkBtn.className = 'px-5 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-black transition shadow-lg ring-2 ring-red-300 dark:ring-red-800 flex items-center gap-2';
                }
                if (btnText) btnText.innerText = prjRootDirHandle ? 'Conectar Carpeta Ahora' : 'Vincular Carpeta Servidor';
                if (syncBtn) syncBtn.classList.add('hidden');
            }
        }

        async function ensurePrjFolderPermission(requestInteractive = false) {
            if (!prjRootDirHandle) {
                prjRootDirHandle = await loadPrjDirHandleFromIDB();
            }
            if (!prjRootDirHandle) {
                updatePrjServerStatusUI(false);
                return false;
            }
            try {
                let perm = await prjRootDirHandle.queryPermission({ mode: 'readwrite' });
                if (perm !== 'granted' && requestInteractive) {
                    perm = await prjRootDirHandle.requestPermission({ mode: 'readwrite' });
                }
                const ok = perm === 'granted';
                updatePrjServerStatusUI(ok, prjRootDirHandle.name);
                return ok;
            } catch (e) {
                updatePrjServerStatusUI(false);
                return false;
            }
        }

        async function connectProjectsSharedFolder() {
            if (!window.showDirectoryPicker) {
                if (typeof showToast === 'function') showToast('Tu navegador no admite acceso directo a carpetas. Usa Google Chrome o Microsoft Edge.');
                return;
            }
            try {
                if (prjRootDirHandle) {
                    const perm = await prjRootDirHandle.requestPermission({ mode: 'readwrite' });
                    if (perm === 'granted') {
                        updatePrjServerStatusUI(true, prjRootDirHandle.name);
                        await syncProjectsWithServer(true);
                        return;
                    }
                }
                const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
                if (handle) {
                    prjRootDirHandle = handle;
                    await savePrjDirHandleToIDB(handle);
                    updatePrjServerStatusUI(true, handle.name);
                    await syncProjectsWithServer(true);
                }
            } catch (e) {
                if (e.name !== 'AbortError') console.warn(e);
            }
        }

        function mergeProjectsArrays(localList, remoteList, deletedProjectIdsSet) {
            const map = new Map();
            remoteList.forEach(r => {
                if (r && !deletedProjectIdsSet.has(r.id)) map.set(r.id, r);
            });

            localList.forEach(l => {
                if (!l || deletedProjectIdsSet.has(l.id)) return;
                if (!map.has(l.id)) {
                    map.set(l.id, l);
                } else {
                    const r = map.get(l.id);
                    const base = (l.updatedAt || 0) >= (r.updatedAt || 0) ? { ...l } : { ...r };

                    const timelineMap = new Map();
                    (r.timeline || []).forEach(ev => timelineMap.set(ev.id, ev));
                    (l.timeline || []).forEach(ev => timelineMap.set(ev.id, ev));
                    base.timeline = Array.from(timelineMap.values()).sort((a, b) => (b.ts || 0) - (a.ts || 0));

                    const deletedSet = new Set([...(r.deletedDocs || []), ...(l.deletedDocs || [])]);
                    base.deletedDocs = Array.from(deletedSet);

                    const docsMap = new Map();
                    (r.documents || []).forEach(d => { if (!deletedSet.has(d.name)) docsMap.set(d.name, d); });
                    (l.documents || []).forEach(d => { if (!deletedSet.has(d.name)) docsMap.set(d.name, d); });
                    base.documents = Array.from(docsMap.values());

                    map.set(l.id, base);
                }
            });

            return Array.from(map.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        }

        async function syncProjectsWithServer(notify = false) {
            const hasAccess = await ensurePrjFolderPermission(false);
            if (!hasAccess) return false;

            try {
                let remoteList = [];
                let remoteDeletedIds = [];
                let remoteDeletedUserIds = [];
                let remoteSeqByYear = {};
                let remoteUsers = [];
                let remoteCatalogs = null;
                try {
                    const fileHandle = await prjRootDirHandle.getFileHandle(PRJ_MASTER_FILENAME, { create: false });
                    const file = await fileHandle.getFile();
                    const text = await file.text();
                    const parsed = JSON.parse(text);
                    if (Array.isArray(parsed.projects)) remoteList = parsed.projects;
                    if (Array.isArray(parsed.deletedProjectIds)) remoteDeletedIds = parsed.deletedProjectIds;
                    if (Array.isArray(parsed.deletedUserIds)) remoteDeletedUserIds = parsed.deletedUserIds;
                    if (parsed.seqByYear && typeof parsed.seqByYear === 'object') remoteSeqByYear = parsed.seqByYear;
                    if (Array.isArray(parsed.users)) remoteUsers = parsed.users;
                    if (parsed.catalogs) remoteCatalogs = parsed.catalogs;
                } catch (notFoundErr) {}

                // Combinar lista de proyectos eliminados para que ningún proyecto borrado resucite
                const mergedDeletedIds = Array.from(new Set([...getDeletedProjectIds(), ...remoteDeletedIds]));
                saveDeletedProjectIds(mergedDeletedIds);
                const deletedProjectsSet = new Set(mergedDeletedIds);

                // Combinar contador correlativo por año (siempre prevalece el mayor)
                const localSeq = getProjectSeqByYear();
                const mergedSeq = { ...localSeq };
                Object.keys(remoteSeqByYear).forEach(yr => {
                    mergedSeq[yr] = Math.max(parseInt(mergedSeq[yr] || '0', 10) || 0, parseInt(remoteSeqByYear[yr] || '0', 10) || 0);
                });
                const curYr = String(new Date().getFullYear());
                const physicalYrMax = await scanPhysicalFoldersMaxSeqForYear(curYr);
                mergedSeq[curYr] = Math.max(parseInt(mergedSeq[curYr] || '0', 10) || 0, physicalYrMax);
                saveProjectSeqByYear(mergedSeq);

                const mergedDeletedUserIds = Array.from(new Set([...getDeletedPrjUserIds(), ...remoteDeletedUserIds]));
                saveDeletedPrjUserIds(mergedDeletedUserIds);
                const deletedUsersSet = new Set(mergedDeletedUserIds);

                const localUsers = getPrjUsers();
                const userMap = new Map();
                remoteUsers.forEach(u => {
                    if (u && !deletedUsersSet.has(u.id)) userMap.set(u.id, u);
                });
                localUsers.forEach(u => {
                    if (u && !deletedUsersSet.has(u.id)) userMap.set(u.id, u);
                });
                const mergedUsers = deduplicatePrjUsersList(Array.from(userMap.values()), deletedUsersSet);
                if (mergedUsers.length > 0) savePrjUsers(mergedUsers);

                const localCats = getPrjCatalogs();
                const milestoneMap = new Map();
                (remoteCatalogs?.milestones || []).forEach(m => milestoneMap.set(m.id, m));
                localCats.milestones.forEach(m => milestoneMap.set(m.id, m));
                const mergedCats = {
                    statuses: Array.from(new Set([...(remoteCatalogs?.statuses || []), ...localCats.statuses])),
                    kinds: Array.from(new Set([...(remoteCatalogs?.kinds || []), ...localCats.kinds])),
                    milestones: Array.from(milestoneMap.values())
                };
                savePrjCatalogs(mergedCats);

                const localList = getProjectsList();
                const merged = mergeProjectsArrays(localList, remoteList, deletedProjectsSet);
                saveProjectsLocal(merged);

                const masterHandle = await prjRootDirHandle.getFileHandle(PRJ_MASTER_FILENAME, { create: true });
                const writable = await masterHandle.createWritable();
                await writable.write(JSON.stringify({
                    app: 'Solivent_Proyectos_Maestro',
                    updatedAt: new Date().toISOString(),
                    seqByYear: mergedSeq,
                    users: mergedUsers,
                    deletedUserIds: mergedDeletedUserIds,
                    catalogs: mergedCats,
                    deletedProjectIds: mergedDeletedIds,
                    projects: merged
                }, null, 2));
                await writable.close();

                renderPrjAuthState();
                renderProjectsList();
                if (currentDetailProjectId && !deletedProjectsSet.has(currentDetailProjectId)) {
                    renderProjectDetailModal(currentDetailProjectId);
                }
                if (notify) showToast('Proyectos sincronizados con el servidor');
                return true;
            } catch (err) {
                console.error('Error sincronizando proyectos:', err);
                if (notify) showToast('No se pudo sincronizar con la carpeta de red');
                return false;
            }
        }

        async function initProjectsModule() {
            const dl = document.getElementById('prjClientsDatalist');
            if (dl && typeof getContacts === 'function') {
                const contacts = getContacts();
                dl.innerHTML = contacts.map(c => `<option value="${escapeHtml(c.company || c.name)}">${escapeHtml(c.name)}</option>`).join('');
            }

            populateProjectCatalogSelects();
            setupProjectDropZone();
            const connected = await ensurePrjFolderPermission(false);
            if (connected) {
                await syncProjectsWithServer(false);
            }
            renderPrjAuthState();
            if (!connected && getCurrentPrjSession() && !prjLocalModeAckSession) {
                openPrjDisconnectedWarning('Carpeta Compartida No Conectada');
            }
        }

        function getProjectStatusBadge(status) {
            if (status === 'En curso / Adjudicada') return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
            if (status === 'Presentada / Presupuestada') return 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 border-blue-200 dark:border-blue-800';
            if (status === 'Pausado') return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border-amber-200 dark:border-amber-800';
            if (status === 'Finalizado') return 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600';
            return 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 border-purple-200 dark:border-purple-800';
        }

        function getProjectParcels(p) {
            if (Array.isArray(p.parcels) && p.parcels.length > 0) {
                return p.parcels.filter(x => (x.address && x.address.trim()) || (x.mapsUrl && x.mapsUrl.trim()));
            }
            if (p.location && p.location.trim()) {
                return [{ address: p.location.trim(), mapsUrl: p.mapsUrl || '' }];
            }
            return [];
        }

        function buildGoogleMapsHref(parcel) {
            if (parcel.mapsUrl && parcel.mapsUrl.trim()) {
                return sanitizeUrl(parcel.mapsUrl.trim());
            }
            if (parcel.address && parcel.address.trim()) {
                return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parcel.address.trim())}`;
            }
            return '';
        }

        let projectsViewMode = localStorage.getItem('solivent_proyectos_view') || 'list';

        function setProjectsViewMode(mode) {
            projectsViewMode = mode === 'cards' ? 'cards' : 'list';
            localStorage.setItem('solivent_proyectos_view', projectsViewMode);
            renderProjectsList();
        }

        function printProjectById(prjId) {
            const prevId = currentDetailProjectId;
            currentDetailProjectId = prjId;
            try {
                printCurrentProjectReport();
            } finally {
                currentDetailProjectId = prevId;
            }
        }

        async function deleteProjectById(prjId) {
            const prevId = currentDetailProjectId;
            currentDetailProjectId = prjId;
            await deleteCurrentProject();
            if (currentDetailProjectId === prjId) {
                currentDetailProjectId = prevId;
            }
        }

        function renderProjectsList() {
            const container = document.getElementById('projectsGridContainer');
            if (!container) return;

            const btnList = document.getElementById('btnProjectsViewList');
            const btnCards = document.getElementById('btnProjectsViewCards');
            if (btnList && btnCards) {
                if (projectsViewMode === 'list') {
                    btnList.className = 'px-2.5 py-1 rounded-md font-bold text-[11px] bg-brand-600 text-white transition flex items-center gap-1';
                    btnCards.className = 'px-2.5 py-1 rounded-md font-bold text-[11px] text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex items-center gap-1';
                    container.className = 'bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-x-auto';
                } else {
                    btnCards.className = 'px-2.5 py-1 rounded-md font-bold text-[11px] bg-brand-600 text-white transition flex items-center gap-1';
                    btnList.className = 'px-2.5 py-1 rounded-md font-bold text-[11px] text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex items-center gap-1';
                    container.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4';
                }
            }

            const search = (document.getElementById('prjSearchInput')?.value || '').toLowerCase().trim();
            const typeFilter = document.getElementById('prjTypeFilter')?.value || 'ALL';
            const statusFilter = document.getElementById('prjStatusFilter')?.value || 'ACTIVE';
            const ownerFilterEl = document.getElementById('prjOwnerFilter');
            const ownerFilter = ownerFilterEl ? ownerFilterEl.value : 'ALL';
            const activeUserLow = (getPrjActiveUser() || '').toLowerCase().trim();

            const allProjects = getProjectsList();
            if (ownerFilterEl) {
                const prevOwner = ownerFilterEl.value;
                const leadNames = Array.from(new Set(allProjects.map(p => (p.lead || '').trim()).filter(Boolean))).sort();
                ownerFilterEl.innerHTML = `
                    <option value="ALL">Todos los Responsables</option>
                    <option value="MINE">Mis Proyectos (Resp. / Equipo)</option>
                    ${leadNames.map(n => `<option value="LEAD:${escapeHtml(n)}">Resp: ${escapeHtml(n)}</option>`).join('')}
                `;
                if (Array.from(ownerFilterEl.options).some(o => o.value === prevOwner)) {
                    ownerFilterEl.value = prevOwner;
                }
            }

            const list = allProjects.filter(p => {
                const parcelsStr = getProjectParcels(p).map(x => x.address).join(' ').toLowerCase();
                const matchSearch = !search ||
                    (p.code && p.code.toLowerCase().includes(search)) ||
                    (p.title && p.title.toLowerCase().includes(search)) ||
                    (p.client && p.client.toLowerCase().includes(search)) ||
                    parcelsStr.includes(search) ||
                    (p.lead && p.lead.toLowerCase().includes(search));
                const matchType = typeFilter === 'ALL' || p.type === typeFilter;
                const matchStatus = statusFilter === 'ALL'
                    ? true
                    : statusFilter === 'ACTIVE'
                        ? p.status !== 'Finalizado'
                        : p.status === statusFilter;
                let matchOwner = true;
                if (ownerFilter === 'MINE') {
                    const leadLow = (p.lead || '').toLowerCase();
                    const partLow = (p.participants || '').toLowerCase();
                    matchOwner = Boolean(activeUserLow) && (leadLow.includes(activeUserLow) || partLow.includes(activeUserLow));
                } else if (ownerFilter.startsWith('LEAD:')) {
                    const targetLead = ownerFilter.slice(5);
                    matchOwner = (p.lead || '').trim() === targetLead;
                }
                return matchSearch && matchType && matchStatus && matchOwner;
            });

            const countLabel = document.getElementById('projectsCount');
            if (countLabel) countLabel.textContent = list.length;

            if (list.length === 0) {
                container.innerHTML = `
                    <div class="col-span-full text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
                        <i class="fa-solid fa-folder-open text-gray-300 dark:text-gray-600 text-4xl mb-3"></i>
                        <p class="text-sm font-semibold text-gray-600 dark:text-gray-300">No hay proyectos que coincidan con el filtro</p>
                        <button type="button" onclick="openProjectFormModal()" class="mt-3 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold">
                            <i class="fa-solid fa-plus mr-1"></i> Crear Primer Proyecto
                        </button>
                    </div>
                `;
                return;
            }

            if (projectsViewMode === 'list') {
                container.innerHTML = `
                    <table class="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr class="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/40 text-[11px] uppercase text-gray-500 dark:text-gray-400">
                                <th class="py-2.5 px-3">Código</th>
                                <th class="py-2.5 px-2">Título / Tipo</th>
                                <th class="py-2.5 px-2">Cliente / Organismo</th>
                                <th class="py-2.5 px-2">Estado</th>
                                <th class="py-2.5 px-2 whitespace-nowrap">Fecha límite</th>
                                <th class="py-2.5 px-2 text-center">Docs</th>
                                <th class="py-2.5 px-3 text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-100 dark:divide-gray-700/60">
                            ${list.map(p => {
                                const docCount = (p.documents || []).length;
                                return `
                                    <tr class="hover:bg-blue-50/50 dark:hover:bg-gray-700/40 transition">
                                        <td class="py-2 px-3 whitespace-nowrap">
                                            <button type="button" onclick="openProjectDetailModal('${escapeJs(p.id)}')" class="font-mono font-bold text-xs px-2 py-0.5 rounded bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 hover:underline">
                                                ${escapeHtml(p.code || '-')}
                                            </button>
                                        </td>
                                        <td class="py-2 px-2">
                                            <div class="min-w-0">
                                                <button type="button" onclick="openProjectDetailModal('${escapeJs(p.id)}')" class="font-bold text-gray-900 dark:text-white hover:text-brand-600 dark:hover:text-brand-400 text-left truncate max-w-[260px] block" title="${escapeHtml(p.title)}">
                                                    ${escapeHtml(p.title || '-')}
                                                </button>
                                                <div class="text-[11px] text-gray-500 dark:text-gray-400 uppercase tracking-wide truncate max-w-[260px]">
                                                    ${escapeHtml(p.type || '-')}
                                                </div>
                                            </div>
                                        </td>
                                        <td class="py-2 px-2 max-w-[200px] truncate text-gray-700 dark:text-gray-200 font-medium" title="${escapeHtml(p.client || '')}">
                                            ${escapeHtml(p.client || '-')}
                                        </td>
                                        <td class="py-2 px-2 whitespace-nowrap">
                                            <span class="text-[11px] font-bold px-2 py-0.5 rounded-full border ${getProjectStatusBadge(p.status)}">${escapeHtml(p.status || '-')}</span>
                                        </td>
                                        <td class="py-2 px-2 whitespace-nowrap font-medium text-gray-700 dark:text-gray-200">
                                            ${p.deadline ? `<i class="fa-regular fa-calendar-check text-amber-500 mr-1"></i>${escapeHtml(p.deadline)}` : '<span class="text-gray-400">-</span>'}
                                        </td>
                                        <td class="py-2 px-2 text-center whitespace-nowrap">
                                            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 font-semibold text-[11px]">
                                                <i class="fa-solid fa-paperclip text-amber-500 text-[10px]"></i> ${docCount}
                                            </span>
                                        </td>
                                        <td class="py-2 px-3 text-right whitespace-nowrap">
                                            <div class="inline-flex items-center gap-1">
                                                <button type="button" onclick="openProjectDetailModal('${escapeJs(p.id)}')" class="p-1.5 text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-gray-700 rounded-lg transition" title="Abrir expediente">
                                                    <i class="fa-solid fa-folder-open"></i>
                                                </button>
                                                <button type="button" onclick="printProjectById('${escapeJs(p.id)}')" class="p-1.5 text-gray-500 hover:text-brand-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition" title="Imprimir informe">
                                                    <i class="fa-solid fa-print"></i>
                                                </button>
                                                <button type="button" onclick="deleteProjectById('${escapeJs(p.id)}')" class="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-gray-700 rounded-lg transition" title="Eliminar proyecto">
                                                    <i class="fa-solid fa-trash-can"></i>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                `;
                return;
            }

            container.innerHTML = list.map(p => {
                const sortedEvents = [...(p.timeline || [])].sort((a, b) => (b.ts || 0) - (a.ts || 0));
                const lastEvent = sortedEvents.length > 0 ? sortedEvents[0] : null;
                const docCount = (p.documents || []).length;
                const parcels = getProjectParcels(p);
                const locSummary = parcels.map(x => x.address).filter(Boolean).join(' · ');

                return `
                    <div onclick="openProjectDetailModal('${escapeJs(p.id)}')" class="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm hover:border-brand-500 hover:shadow-md transition cursor-pointer flex flex-col justify-between space-y-4">
                        <div class="space-y-2.5">
                            <div class="flex items-center justify-between gap-2">
                                <span class="font-mono font-bold text-xs px-2 py-0.5 rounded bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300">${escapeHtml(p.code)}</span>
                                <span class="text-[11px] font-bold px-2 py-0.5 rounded-full border ${getProjectStatusBadge(p.status)}">${escapeHtml(p.status)}</span>
                            </div>

                            <div>
                                <div class="text-[11px] font-semibold text-gray-400 uppercase tracking-wide">${escapeHtml(p.type)}</div>
                                <h4 class="font-bold text-base text-gray-900 dark:text-white leading-snug line-clamp-2">${escapeHtml(p.title)}</h4>
                            </div>

                            <div class="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                                ${p.client ? `<div class="truncate"><i class="fa-solid fa-building text-gray-400 w-4"></i> <strong>${escapeHtml(p.client)}</strong></div>` : ''}
                                ${locSummary ? `<div class="truncate"><i class="fa-solid fa-location-dot text-red-400 w-4"></i> ${escapeHtml(locSummary)}</div>` : ''}
                                ${p.lead ? `<div class="truncate"><i class="fa-solid fa-user-tie text-brand-500 w-4"></i> Resp: ${escapeHtml(p.lead)}</div>` : ''}
                                ${p.deadline ? `<div class="truncate"><i class="fa-regular fa-calendar-check text-amber-500 w-4"></i> Entrega: <strong>${escapeHtml(p.deadline)}</strong></div>` : ''}
                            </div>
                        </div>

                        <div class="pt-3 border-t border-gray-100 dark:border-gray-700 space-y-2">
                            ${lastEvent ? `
                                <p class="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                    <i class="fa-solid fa-clock-rotate-left text-brand-500 mr-1"></i>
                                    <strong>${escapeHtml(lastEvent.author)}:</strong> ${escapeHtml(lastEvent.text)}
                                </p>
                            ` : ''}
                            <div class="flex items-center justify-between text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                                <span><i class="fa-solid fa-paperclip text-amber-500 mr-1"></i> ${docCount} doc(s)</span>
                                <span class="text-brand-600 dark:text-brand-400 font-bold">Abrir expediente <i class="fa-solid fa-arrow-right ml-0.5"></i></span>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        }

        function addPrjParcelRow(address = '', mapsUrl = '') {
            const container = document.getElementById('prjParcelsFormList');
            if (!container) return;
            const row = document.createElement('div');
            row.className = 'prj-parcel-row grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white dark:bg-gray-800 p-2 rounded-lg border border-gray-200 dark:border-gray-700';
            row.innerHTML = `
                <div class="sm:col-span-6">
                    <input type="text" class="prj-parcel-addr w-full px-2.5 py-1.5 border border-gray-300 dark:border-gray-600 rounded bg-gray-50 dark:bg-gray-700 text-xs font-semibold" placeholder="Dirección / Parcela (ej: Parque Central, Paterna)" value="${escapeHtml(address)}">
                </div>
                <div class="sm:col-span-5">
                    <input type="url" class="prj-parcel-url w-full px-2.5 py-1.5 border border-gray-300 dark:border-gray-600 rounded bg-gray-50 dark:bg-gray-700 text-xs font-mono" placeholder="Enlace Google Maps (https://maps.app.goo.gl/...)" value="${escapeHtml(mapsUrl)}">
                </div>
                <div class="sm:col-span-1 text-right">
                    <button type="button" onclick="this.closest('.prj-parcel-row').remove()" class="p-1.5 text-gray-400 hover:text-red-500" title="Quitar parcela">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </div>
            `;
            container.appendChild(row);
        }

        function readPrjParcelsFromForm() {
            const rows = document.querySelectorAll('#prjParcelsFormList .prj-parcel-row');
            const parcels = [];
            rows.forEach(r => {
                const address = (r.querySelector('.prj-parcel-addr')?.value || '').trim();
                const mapsUrl = (r.querySelector('.prj-parcel-url')?.value || '').trim();
                if (address || mapsUrl) {
                    parcels.push({ address, mapsUrl });
                }
            });
            return parcels;
        }

        async function openProjectFormModal(editId = null) {
            if (!editId && !(await ensurePrjFolderPermission(false))) {
                openPrjDisconnectedWarning('Conecta la carpeta antes de crear un proyecto', async () => {
                    await _openProjectFormModalInternal(null);
                });
                return;
            }
            await _openProjectFormModalInternal(editId);
        }

        async function _openProjectFormModalInternal(editId = null) {
            populateProjectCatalogSelects();
            const modal = document.getElementById('projectFormModal');
            const parcelsBox = document.getElementById('prjParcelsFormList');
            const hintEl = document.getElementById('prjCodeAutoHint');
            parcelsBox.innerHTML = '';
            document.getElementById('prjEditId').value = '';
            document.getElementById('prjFormModalTitle').innerHTML = `<i class="fa-solid fa-folder-plus text-brand-600"></i> <span>${editId ? 'Editar Ficha de Proyecto' : 'Nuevo Proyecto'}</span>`;

            if (editId) {
                const p = getProjectsList().find(item => item.id === editId);
                if (!p) return;
                document.getElementById('prjEditId').value = p.id;
                document.getElementById('prjCode').value = p.code || '';
                if (hintEl) hintEl.innerText = 'Código fijo del expediente';
                document.getElementById('prjTitle').value = p.title || '';
                document.getElementById('prjType').value = p.type || 'Jardinería / Obra';
                const statusSel = document.getElementById('prjStatus');
                if (p.status && !Array.from(statusSel.options).some(o => o.value === p.status)) {
                    statusSel.innerHTML += `<option value="${escapeHtml(p.status)}">${escapeHtml(p.status)}</option>`;
                }
                statusSel.value = p.status || statusSel.options[0]?.value || 'En estudio';
                document.getElementById('prjDeadline').value = p.deadline || '';
                document.getElementById('prjClient').value = p.client || '';
                document.getElementById('prjLead').value = p.lead || '';
                document.getElementById('prjParticipants').value = p.participants || '';
                document.getElementById('prjDescription').value = p.description || '';

                const existingParcels = getProjectParcels(p);
                if (existingParcels.length > 0) {
                    existingParcels.forEach(par => addPrjParcelRow(par.address, par.mapsUrl));
                } else {
                    addPrjParcelRow();
                }
            } else {
                const previewCode = await allocateNextUniqueProjectCode(false);
                document.getElementById('prjCode').value = previewCode;
                if (hintEl) hintEl.innerText = 'Asignado automáticamente al guardar';
                document.getElementById('prjTitle').value = '';
                document.getElementById('prjType').value = 'Jardinería / Obra';
                document.getElementById('prjDeadline').value = '';
                document.getElementById('prjClient').value = '';
                document.getElementById('prjLead').value = getPrjActiveUser();
                document.getElementById('prjParticipants').value = '';
                document.getElementById('prjDescription').value = '';
                addPrjParcelRow();
            }
            modal.classList.remove('hidden');
        }

        function closeProjectFormModal() {
            document.getElementById('projectFormModal').classList.add('hidden');
            if (currentDetailProjectId) {
                renderProjectDetailModal(currentDetailProjectId);
            }
        }

        async function saveProjectForm(e) {
            e.preventDefault();
            const editId = document.getElementById('prjEditId').value;
            const now = Date.now();
            const author = getPrjActiveUser() || 'Equipo';
            const parcels = readPrjParcelsFromForm();
            const primaryLocation = parcels.map(x => x.address).filter(Boolean).join(' | ');
            const hasServer = await ensurePrjFolderPermission(false);

            // Sincronizar antes de asignar código atómico para evitar colisiones entre puestos en red
            if (!editId && hasServer) {
                await syncProjectsWithServer(false);
            }

            let finalCode = document.getElementById('prjCode').value.trim();
            if (editId) {
                const existing = getProjectsList().find(item => item.id === editId);
                if (existing && existing.code) finalCode = existing.code;
            } else {
                finalCode = await allocateNextUniqueProjectCode(true);
                document.getElementById('prjCode').value = finalCode;
            }

            const data = {
                code: finalCode,
                title: document.getElementById('prjTitle').value.trim(),
                type: document.getElementById('prjType').value,
                status: document.getElementById('prjStatus').value,
                deadline: document.getElementById('prjDeadline').value,
                client: document.getElementById('prjClient').value.trim(),
                location: primaryLocation,
                parcels,
                lead: document.getElementById('prjLead').value.trim(),
                participants: document.getElementById('prjParticipants').value.trim(),
                description: document.getElementById('prjDescription').value.trim(),
                updatedAt: now
            };

            const newTypeFolder = getProjectTypeFolderName(data);
            const newSubFolder = getProjectSubfolderName(data);

            let list = getProjectsList();
            let savedProject = null;
            let oldTypeFolder = null;
            let oldSubFolder = null;

            if (editId) {
                list = list.map(p => {
                    if (p.id !== editId) return p;
                    oldTypeFolder = p.storedTypeFolder || getProjectTypeFolderName(p);
                    oldSubFolder = p.storedSubFolder || getProjectSubfolderName(p);

                    const updated = {
                        ...p,
                        ...data,
                        storedTypeFolder: newTypeFolder,
                        storedSubFolder: newSubFolder
                    };
                    updated.timeline = [
                        { id: 'ev_' + now, ts: now, dateStr: new Date(now).toLocaleString('es-ES'), author, kind: 'Sistema', text: 'Ficha del proyecto actualizada.' },
                        ...(p.timeline || [])
                    ];
                    savedProject = updated;
                    return updated;
                });
            } else {
                savedProject = {
                    id: 'prj_' + Math.random().toString(36).substr(2, 9),
                    ...data,
                    storedTypeFolder: newTypeFolder,
                    storedSubFolder: newSubFolder,
                    createdAt: now,
                    documents: [],
                    deletedDocs: [],
                    timeline: [
                        { id: 'ev_' + now, ts: now, dateStr: new Date(now).toLocaleString('es-ES'), author, kind: 'Alta', text: `Proyecto creado (${finalCode} · ${data.type} · Estado: ${data.status}).` }
                    ]
                };
                list.unshift(savedProject);
            }

            saveProjectsLocal(list);

            if (savedProject && hasServer) {
                try {
                    if (editId && oldTypeFolder && oldSubFolder) {
                        await moveProjectPhysicalDirectory(oldTypeFolder, oldSubFolder, newTypeFolder, newSubFolder);
                    }
                    const subDir = await getProjectPhysicalDirectory(savedProject, true);
                    if (subDir) {
                        const infoHandle = await subDir.getFileHandle('_FICHA_PROYECTO.json', { create: true });
                        const w = await infoHandle.createWritable();
                        await w.write(JSON.stringify(savedProject, null, 2));
                        await w.close();
                    }
                } catch (dirErr) {
                    console.warn('Error gestionando carpeta física del proyecto:', dirErr);
                }
                await syncProjectsWithServer(false);
            }

            document.getElementById('projectFormModal').classList.add('hidden');
            renderProjectsList();
            if (editId && currentDetailProjectId === editId) {
                renderProjectDetailModal(editId);
                document.getElementById('projectDetailModal').classList.remove('hidden');
            }
            showToast(editId ? `Proyecto ${finalCode} actualizado` : `Proyecto ${finalCode} creado`);
        }

        function openProjectDetailModal(prjId) {
            currentDetailProjectId = prjId;
            prjTimelinePage = 1;
            prjDocsPage = 1;
            populateProjectCatalogSelects();
            renderProjectDetailModal(prjId);
            document.getElementById('projectDetailModal').classList.remove('hidden');
        }

        function closeProjectDetailModal() {
            currentDetailProjectId = null;
            document.getElementById('projectDetailModal').classList.add('hidden');
        }

        function editCurrentDetailProject() {
            if (!currentDetailProjectId) return;
            openProjectFormModal(currentDetailProjectId);
        }

        function renderProjectDetailModal(prjId) {
            const p = getProjectsList().find(item => item.id === prjId);
            if (!p) return;

            populateProjectCatalogSelects();
            document.getElementById('prjDetailCode').innerText = p.code;
            document.getElementById('prjDetailType').innerText = p.type;
            const statusSel = document.getElementById('prjDetailStatusSelect');
            if (p.status && !Array.from(statusSel.options).some(o => o.value === p.status)) {
                statusSel.innerHTML += `<option value="${escapeHtml(p.status)}">${escapeHtml(p.status)}</option>`;
            }
            statusSel.value = p.status;
            document.getElementById('prjDetailTitle').innerText = p.title;

            const typeFolder = p.storedTypeFolder || getProjectTypeFolderName(p);
            const subFolder = p.storedSubFolder || getProjectSubfolderName(p);
            document.getElementById('prjSubfolderPathHint').innerText = `Carpeta: ${typeFolder} / ${subFolder}/`;

            const lockedAuthorEl = document.getElementById('prjNoteAuthorLocked');
            if (lockedAuthorEl) lockedAuthorEl.innerText = getPrjActiveUser() || 'Usuario';

            const metaParts = [];
            if (p.client) metaParts.push(`<span><i class="fa-solid fa-building text-brand-500 mr-1"></i><strong>Cliente:</strong> ${escapeHtml(p.client)}</span>`);
            if (p.lead) metaParts.push(`<span><i class="fa-solid fa-user-tie text-emerald-600 mr-1"></i><strong>Resp:</strong> ${escapeHtml(p.lead)}</span>`);
            if (p.participants) metaParts.push(`<span><i class="fa-solid fa-users text-purple-500 mr-1"></i><strong>Equipo:</strong> ${escapeHtml(p.participants)}</span>`);
            if (p.deadline) metaParts.push(`<span><i class="fa-regular fa-calendar text-amber-500 mr-1"></i><strong>Entrega:</strong> ${escapeHtml(p.deadline)}</span>`);
            document.getElementById('prjDetailMeta').innerHTML = metaParts.join('');

            const parcelsHeaderEl = document.getElementById('prjDetailParcelsHeader');
            const parcels = getProjectParcels(p);
            if (parcelsHeaderEl) {
                if (parcels.length > 0) {
                    parcelsHeaderEl.classList.remove('hidden');
                    parcelsHeaderEl.innerHTML = parcels.map((par, i) => {
                        const href = buildGoogleMapsHref(par);
                        const label = par.address || `Parcela ${i + 1}`;
                        return `
                            <div class="inline-flex items-center gap-1.5 bg-red-50/80 dark:bg-red-900/25 border border-red-200 dark:border-red-800 px-2.5 py-1 rounded-lg text-xs">
                                <i class="fa-solid fa-location-dot text-red-500"></i>
                                <span class="font-semibold text-gray-800 dark:text-gray-100">${escapeHtml(label)}</span>
                                ${href ? `
                                <a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="ml-1 px-2 py-0.5 bg-brand-600 hover:bg-brand-700 text-white rounded text-[11px] font-bold inline-flex items-center gap-1 transition" title="Abrir ubicación en Google Maps">
                                    <i class="fa-solid fa-map-pin text-[10px]"></i> Google Maps
                                </a>` : ''}
                            </div>
                        `;
                    }).join('');
                } else {
                    parcelsHeaderEl.classList.add('hidden');
                    parcelsHeaderEl.innerHTML = '';
                }
            }

            const descBox = document.getElementById('prjDetailDescBox');
            if (p.description) {
                descBox.innerText = p.description;
                descBox.classList.remove('hidden');
            } else {
                descBox.classList.add('hidden');
            }

            renderCurrentProjectTimeline();
            renderCurrentProjectDocs();
        }

        // --- REGISTRO DE HITOS DESTACADOS CON COLOR EN EL HISTÓRICO ---
        async function registerProjectMilestone() {
            if (!currentDetailProjectId) return;
            const author = getPrjActiveUser();
            if (!author) {
                if (typeof showToast === 'function') showToast('Debes iniciar sesión con tu usuario para registrar hitos.');
                return;
            }
            const msId = document.getElementById('prjMilestoneSelect')?.value;
            const cats = getPrjCatalogs();
            const ms = cats.milestones.find(m => m.id === msId) || cats.milestones[0];
            if (!ms) return;

            const extraNote = (document.getElementById('prjNoteText')?.value || '').trim();
            const fullText = extraNote ? `${ms.label} — ${extraNote}` : ms.label;
            const now = Date.now();

            let list = getProjectsList().map(p => {
                if (p.id !== currentDetailProjectId) return p;
                return {
                    ...p,
                    updatedAt: now,
                    timeline: [
                        {
                            id: 'ev_' + now,
                            ts: now,
                            dateStr: new Date(now).toLocaleString('es-ES'),
                            author,
                            kind: 'Hito',
                            milestoneId: ms.id,
                            milestoneColor: ms.color || 'emerald',
                            text: fullText
                        },
                        ...(p.timeline || [])
                    ]
                };
            });

            saveProjectsLocal(list);
            if (extraNote) document.getElementById('prjNoteText').value = '';
            prjTimelinePage = 1;
            renderProjectDetailModal(currentDetailProjectId);
            renderProjectsList();
            await syncProjectsWithServer(false);
            showToast(`Hito "${ms.label}" añadido al histórico`);
        }

        // --- HISTÓRICO PAGINADO, FILTRADO POR FECHA Y ORDENABLE ---
        function resetPrjTimelinePage() {
            prjTimelinePage = 1;
        }

        function changePrjTimelinePageSize(val) {
            prjTimelinePageSize = parseInt(val, 10) || 0;
            prjTimelinePage = 1;
            renderCurrentProjectTimeline();
        }

        function goToPrjTimelinePage(pageNum) {
            prjTimelinePage = Math.max(1, pageNum);
            renderCurrentProjectTimeline();
        }

        function togglePrjTimelineSort() {
            prjTimelineSortDesc = !prjTimelineSortDesc;
            const lbl = document.getElementById('prjTimelineSortLabel');
            const btn = document.getElementById('btnPrjTimelineSort');
            if (lbl) lbl.innerText = prjTimelineSortDesc ? 'Más reciente primero' : 'Más antiguo primero';
            if (btn) {
                const icon = btn.querySelector('i');
                if (icon) icon.className = prjTimelineSortDesc ? 'fa-solid fa-arrow-down-wide-short text-brand-600' : 'fa-solid fa-arrow-up-short-wide text-brand-600';
            }
            prjTimelinePage = 1;
            renderCurrentProjectTimeline();
        }

        function clearPrjTimelineFilters() {
            const s = document.getElementById('prjTimelineSearchInput');
            const f = document.getElementById('prjTimelineDateFrom');
            const t = document.getElementById('prjTimelineDateTo');
            if (s) s.value = '';
            if (f) f.value = '';
            if (t) t.value = '';
            prjTimelinePage = 1;
            renderCurrentProjectTimeline();
        }

        function renderCurrentProjectTimeline() {
            const timelineEl = document.getElementById('prjTimelineContainer');
            const countEl = document.getElementById('prjTimelineFilteredCount');
            const footerEl = document.getElementById('prjTimelinePaginationFooter');
            if (!timelineEl || !currentDetailProjectId) return;

            const p = getProjectsList().find(item => item.id === currentDetailProjectId);
            if (!p) return;

            const cats = getPrjCatalogs();
            const milestoneById = new Map(cats.milestones.map(m => [m.id, m]));

            const search = (document.getElementById('prjTimelineSearchInput')?.value || '').toLowerCase().trim();
            const dateFrom = document.getElementById('prjTimelineDateFrom')?.value || '';
            const dateTo = document.getElementById('prjTimelineDateTo')?.value || '';

            const fromTs = dateFrom ? new Date(dateFrom + 'T00:00:00').getTime() : null;
            const toTs = dateTo ? new Date(dateTo + 'T23:59:59').getTime() : null;

            let events = [...(p.timeline || [])].filter(ev => {
                if (search) {
                    const hay = `${ev.author || ''} ${ev.kind || ''} ${ev.text || ''} ${ev.dateStr || ''}`.toLowerCase();
                    if (!hay.includes(search)) return false;
                }
                if (fromTs && (ev.ts || 0) < fromTs) return false;
                if (toTs && (ev.ts || 0) > toTs) return false;
                return true;
            });

            events.sort((a, b) => prjTimelineSortDesc ? ((b.ts || 0) - (a.ts || 0)) : ((a.ts || 0) - (b.ts || 0)));
            if (countEl) countEl.innerText = events.length;

            if (events.length === 0) {
                timelineEl.innerHTML = '<div class="text-xs text-gray-400 text-center py-4">No hay registros en el histórico con ese filtro.</div>';
                if (footerEl) footerEl.innerHTML = '';
                return;
            }

            const totalItems = events.length;
            const totalPages = prjTimelinePageSize > 0 ? Math.max(1, Math.ceil(totalItems / prjTimelinePageSize)) : 1;
            if (prjTimelinePage > totalPages) prjTimelinePage = totalPages;

            const startIdx = prjTimelinePageSize > 0 ? (prjTimelinePage - 1) * prjTimelinePageSize : 0;
            const visible = prjTimelinePageSize > 0 ? events.slice(startIdx, startIdx + prjTimelinePageSize) : events;

            const currSess = getCurrentPrjSession();
            const isAdminUser = currSess && currSess.role === 'Administrador';
            const currUserNameLow = currSess ? String(currSess.name || '').trim().toLowerCase() : '';

            timelineEl.innerHTML = visible.map(ev => {
                const liveMs = ev.milestoneId ? milestoneById.get(ev.milestoneId) : null;
                const msColor = liveMs ? liveMs.color : ev.milestoneColor;
                const cStyle = msColor ? (PRJ_COLOR_STYLES[msColor] || PRJ_COLOR_STYLES.emerald) : null;
                const isSystemLog = ['Sistema', 'Estado', 'Alta', 'Documentación'].includes(ev.kind);
                const isOwnNote = currUserNameLow && String(ev.author || '').trim().toLowerCase() === currUserNameLow;
                const canModify = !isSystemLog && (isAdminUser || isOwnNote);
                const editedBadge = ev.editedBy
                    ? `<span class="text-[10px] italic text-gray-500 dark:text-gray-400 ml-1" title="Editado por ${escapeHtml(ev.editedBy)} el ${escapeHtml(ev.editedAtStr || '')}">(editado)</span>`
                    : '';
                const actionBtns = canModify ? `
                    <span class="inline-flex items-center gap-1 ml-1.5">
                        <button type="button" onclick="editProjectTimelineNote('${escapeJs(ev.id)}')" class="p-1 text-gray-400 hover:text-brand-600 rounded transition" title="Editar anotación">
                            <i class="fa-solid fa-pen text-[10px]"></i>
                        </button>
                        <button type="button" onclick="deleteProjectTimelineNote('${escapeJs(ev.id)}')" class="p-1 text-gray-400 hover:text-red-500 rounded transition" title="Eliminar anotación">
                            <i class="fa-solid fa-trash-can text-[10px]"></i>
                        </button>
                    </span>
                ` : '';

                if (cStyle) {
                    return `
                        <div class="${cStyle.card} p-3 rounded-xl border space-y-1 text-xs shadow-2xs">
                            <div class="flex items-center justify-between gap-2">
                                <span class="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                                    <span class="px-2 py-0.5 rounded ${cStyle.badge} text-[10px] font-black uppercase tracking-wide flex items-center gap-1">
                                        <i class="fa-solid fa-star text-[9px]"></i> HITO
                                    </span>
                                    <span>${escapeHtml(ev.author || 'Equipo')}</span>
                                    ${editedBadge}
                                </span>
                                <div class="flex items-center">
                                    <span class="text-[11px] text-gray-500 dark:text-gray-300 font-mono font-semibold">${escapeHtml(ev.dateStr || '')}</span>
                                    ${actionBtns}
                                </div>
                            </div>
                            <p class="text-gray-900 dark:text-white font-bold whitespace-pre-line leading-relaxed">${escapeHtml(ev.text)}</p>
                        </div>
                    `;
                }

                return `
                    <div class="bg-white dark:bg-gray-800 p-3 rounded-xl border border-gray-200 dark:border-gray-700 space-y-1 text-xs">
                        <div class="flex items-center justify-between gap-2">
                            <span class="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                                <span class="px-1.5 py-0.5 rounded bg-brand-100 dark:bg-brand-900/50 text-brand-700 dark:text-brand-300 text-[10px]">${escapeHtml(ev.kind || 'Nota')}</span>
                                <span>${escapeHtml(ev.author || 'Equipo')}</span>
                                ${editedBadge}
                            </span>
                            <div class="flex items-center">
                                <span class="text-[11px] text-gray-400 font-mono">${escapeHtml(ev.dateStr || '')}</span>
                                ${actionBtns}
                            </div>
                        </div>
                        <p class="text-gray-700 dark:text-gray-200 whitespace-pre-line leading-relaxed">${escapeHtml(ev.text)}</p>
                    </div>
                `;
            }).join('');

            if (footerEl) {
                if (prjTimelinePageSize === 0 || totalPages <= 1) {
                    footerEl.innerHTML = `<div class="text-[11px] text-gray-400 text-right pt-1">Mostrando ${totalItems} registro(s)</div>`;
                } else {
                    footerEl.innerHTML = `
                        <div class="flex items-center justify-between pt-2 text-[11px] text-gray-600 dark:text-gray-300">
                            <span>Página <strong>${prjTimelinePage}</strong> de <strong>${totalPages}</strong> (${totalItems} reg.)</span>
                            <div class="flex items-center gap-1">
                                <button type="button" ${prjTimelinePage <= 1 ? 'disabled' : ''} onclick="goToPrjTimelinePage(${prjTimelinePage - 1})" class="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 disabled:opacity-40 font-bold">Anterior</button>
                                <button type="button" ${prjTimelinePage >= totalPages ? 'disabled' : ''} onclick="goToPrjTimelinePage(${prjTimelinePage + 1})" class="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 disabled:opacity-40 font-bold">Siguiente</button>
                            </div>
                        </div>
                    `;
                }
            }
        }

        // --- DOCUMENTACIÓN CON PAGINACIÓN, ORDEN, FECHAS, BORRADO FÍSICO Y ENVÍO EMAIL ---
        function resetPrjDocsPage() {
            prjDocsPage = 1;
        }

        function changePrjDocsPageSize(val) {
            prjDocsPageSize = parseInt(val, 10) || 0;
            prjDocsPage = 1;
            renderCurrentProjectDocs();
        }

        function goToPrjDocsPage(pageNum) {
            prjDocsPage = Math.max(1, pageNum);
            renderCurrentProjectDocs();
        }

        function togglePrjDocsSort() {
            prjDocsSortDesc = !prjDocsSortDesc;
            const lbl = document.getElementById('prjDocsSortLabel');
            const btn = document.getElementById('btnPrjDocsSort');
            if (lbl) lbl.innerText = prjDocsSortDesc ? 'Recientes' : 'Antiguos';
            if (btn) {
                const icon = btn.querySelector('i');
                if (icon) icon.className = prjDocsSortDesc ? 'fa-solid fa-arrow-down-wide-short text-brand-600' : 'fa-solid fa-arrow-up-short-wide text-brand-600';
            }
            prjDocsPage = 1;
            renderCurrentProjectDocs();
        }

        function clearPrjDocsFilters() {
            const s = document.getElementById('prjDocsSearchInput');
            const f = document.getElementById('prjDocsDateFrom');
            const t = document.getElementById('prjDocsDateTo');
            if (s) s.value = '';
            if (f) f.value = '';
            if (t) t.value = '';
            prjDocsPage = 1;
            renderCurrentProjectDocs();
        }

        function renderCurrentProjectDocs() {
            const docsListEl = document.getElementById('prjDocumentsList');
            const badgeEl = document.getElementById('prjDocsCountBadge');
            const footerEl = document.getElementById('prjDocsPaginationFooter');
            if (!docsListEl || !currentDetailProjectId) return;

            const p = getProjectsList().find(item => item.id === currentDetailProjectId);
            if (!p) return;

            const q = (document.getElementById('prjDocsSearchInput')?.value || '').toLowerCase().trim();
            const dateFrom = document.getElementById('prjDocsDateFrom')?.value || '';
            const dateTo = document.getElementById('prjDocsDateTo')?.value || '';
            const fromTs = dateFrom ? new Date(dateFrom + 'T00:00:00').getTime() : null;
            const toTs = dateTo ? new Date(dateTo + 'T23:59:59').getTime() : null;

            const allDocs = p.documents || [];
            if (badgeEl) badgeEl.innerText = allDocs.length;

            let docs = allDocs.filter(d => {
                if (q && !(d.name && d.name.toLowerCase().includes(q)) && !(d.author && d.author.toLowerCase().includes(q))) {
                    return false;
                }
                const docTs = d.ts || 0;
                if (fromTs && docTs && docTs < fromTs) return false;
                if (toTs && docTs && docTs > toTs) return false;
                return true;
            });

            docs.sort((a, b) => prjDocsSortDesc ? ((b.ts || 0) - (a.ts || 0)) : ((a.ts || 0) - (b.ts || 0)));

            if (docs.length === 0) {
                docsListEl.innerHTML = '<div class="text-center text-[11px] text-gray-400 py-4">Sin documentos que mostrar.</div>';
                if (footerEl) footerEl.innerHTML = '';
                return;
            }

            const totalItems = docs.length;
            const totalPages = prjDocsPageSize > 0 ? Math.max(1, Math.ceil(totalItems / prjDocsPageSize)) : 1;
            if (prjDocsPage > totalPages) prjDocsPage = totalPages;

            const startIdx = prjDocsPageSize > 0 ? (prjDocsPage - 1) * prjDocsPageSize : 0;
            const visibleDocs = prjDocsPageSize > 0 ? docs.slice(startIdx, startIdx + prjDocsPageSize) : docs;

            docsListEl.innerHTML = visibleDocs.map(d => {
                const icon = getFileIconClass(d.name);
                return `
                    <div class="bg-white dark:bg-gray-800 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2 text-xs">
                        <div class="flex items-center gap-2 min-w-0 flex-1">
                            <i class="${icon} text-base flex-shrink-0"></i>
                            <div class="min-w-0 flex-1">
                                <div class="font-bold text-gray-800 dark:text-gray-100 truncate" title="${escapeHtml(d.name)}">${escapeHtml(d.name)}</div>
                                <div class="text-[10px] text-gray-400">${escapeHtml(d.sizeStr || '')} · ${escapeHtml(d.author || '')} (${escapeHtml(d.dateStr || '')})</div>
                            </div>
                        </div>
                        <div class="flex items-center gap-1 flex-shrink-0">
                            <button type="button" onclick="openProjectDocument('${escapeJs(p.id)}', '${escapeJs(d.name)}')" class="px-2 py-1 bg-brand-50 hover:bg-brand-100 dark:bg-gray-700 text-brand-700 dark:text-brand-300 rounded-lg font-bold text-[11px]" title="Abrir o descargar archivo">
                                Abrir
                            </button>
                            <button type="button" onclick="sendProjectDocumentByMail('${escapeJs(p.id)}', '${escapeJs(d.name)}')" class="p-1 text-gray-400 hover:text-brand-600 rounded" title="Enviar este documento por Correo Corporativo">
                                <i class="fa-solid fa-paper-plane text-[11px]"></i>
                            </button>
                            <button type="button" onclick="removeProjectDocument('${escapeJs(p.id)}', '${escapeJs(d.name)}')" class="p-1 text-gray-400 hover:text-red-500 rounded" title="Eliminar archivo del proyecto y de la carpeta del servidor">
                                <i class="fa-solid fa-trash-can text-[11px]"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

            if (footerEl) {
                if (prjDocsPageSize === 0 || totalPages <= 1) {
                    footerEl.innerHTML = `<div class="text-[10px] text-gray-400 text-right pt-1">Mostrando ${totalItems} archivo(s)</div>`;
                } else {
                    footerEl.innerHTML = `
                        <div class="flex items-center justify-between pt-1.5 text-[11px] text-gray-600 dark:text-gray-300">
                            <span>Pág. <strong>${prjDocsPage}</strong>/<strong>${totalPages}</strong> (${totalItems})</span>
                            <div class="flex items-center gap-1">
                                <button type="button" ${prjDocsPage <= 1 ? 'disabled' : ''} onclick="goToPrjDocsPage(${prjDocsPage - 1})" class="px-2 py-0.5 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 disabled:opacity-40 font-bold">Ant.</button>
                                <button type="button" ${prjDocsPage >= totalPages ? 'disabled' : ''} onclick="goToPrjDocsPage(${prjDocsPage + 1})" class="px-2 py-0.5 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 disabled:opacity-40 font-bold">Sig.</button>
                            </div>
                        </div>
                    `;
                }
            }
        }

        async function removeProjectDocument(prjId, fileName) {
            if (!confirm(`¿Eliminar definitivamente "${fileName}" del proyecto y de la carpeta del servidor?`)) return;
            const p = getProjectsList().find(item => item.id === prjId);
            if (!p) return;

            const author = getPrjActiveUser() || 'Equipo';
            const now = Date.now();

            if (await ensurePrjFolderPermission(false)) {
                try {
                    const subDir = await getProjectPhysicalDirectory(p, false);
                    if (subDir) {
                        await subDir.removeEntry(fileName);
                    }
                } catch (err) {
                    console.warn('El archivo físico no existía o no se pudo borrar en el servidor:', err);
                }
            }

            await deleteProjectBlobFallbackIDB(prjId, fileName);

            let list = getProjectsList().map(item => {
                if (item.id !== prjId) return item;
                const updatedDeleted = Array.from(new Set([...(item.deletedDocs || []), fileName]));
                return {
                    ...item,
                    updatedAt: now,
                    deletedDocs: updatedDeleted,
                    documents: (item.documents || []).filter(d => d.name !== fileName),
                    timeline: [
                        { id: 'ev_' + now, ts: now, dateStr: new Date(now).toLocaleString('es-ES'), author, kind: 'Documentación', text: `Documento eliminado del proyecto y servidor: ${fileName}` },
                        ...(item.timeline || [])
                    ]
                };
            });

            saveProjectsLocal(list);
            renderProjectDetailModal(prjId);
            renderProjectsList();
            await syncProjectsWithServer(false);
            showToast('Documento eliminado correctamente');
        }

        async function scanProjectPhysicalSubfolder(notify = true) {
            if (!currentDetailProjectId) return;
            const p = getProjectsList().find(item => item.id === currentDetailProjectId);
            if (!p) return;

            if (!(await ensurePrjFolderPermission(true))) return;

            try {
                const subDir = await getProjectPhysicalDirectory(p, true);
                if (!subDir) return;

                const existingNames = new Set((p.documents || []).map(d => d.name));
                const newlyFound = [];
                const author = getPrjActiveUser() || 'Servidor';

                for await (const [entryName, entryHandle] of subDir.entries()) {
                    if (entryHandle.kind === 'file' && entryName !== '_FICHA_PROYECTO.json' && !existingNames.has(entryName)) {
                        const file = await entryHandle.getFile();
                        const sizeKb = file.size < 1024 * 1024
                            ? `${Math.max(1, Math.round(file.size / 1024))} KB`
                            : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
                        const ts = file.lastModified || Date.now();
                        newlyFound.push({
                            name: entryName,
                            sizeStr: sizeKb,
                            author,
                            ts,
                            dateStr: new Date(ts).toLocaleString('es-ES')
                        });
                        await saveProjectBlobFallbackIDB(p.id, entryName, file);
                    }
                }

                if (newlyFound.length === 0) {
                    if (notify) showToast('No hay archivos nuevos sin registrar en la carpeta');
                    return;
                }

                const now = Date.now();
                const foundSet = new Set(newlyFound.map(d => d.name));
                const list = getProjectsList().map(item => {
                    if (item.id !== p.id) return item;
                    return {
                        ...item,
                        updatedAt: now,
                        deletedDocs: (item.deletedDocs || []).filter(n => !foundSet.has(n)),
                        documents: [...newlyFound, ...(item.documents || [])],
                        timeline: [
                            {
                                id: 'ev_' + now,
                                ts: now,
                                dateStr: new Date(now).toLocaleString('es-ES'),
                                author,
                                kind: 'Documentación',
                                text: `Detectado(s) ${newlyFound.length} archivo(s) en carpeta de red: ${newlyFound.map(d => d.name).join(', ')}`
                            },
                            ...(item.timeline || [])
                        ]
                    };
                });

                saveProjectsLocal(list);
                renderProjectDetailModal(p.id);
                renderProjectsList();
                await syncProjectsWithServer(false);
                if (notify) showToast(`${newlyFound.length} archivo(s) nuevo(s) incorporados`);
            } catch (err) {
                console.error(err);
                if (notify) showToast('No se pudo leer la subcarpeta física');
            }
        }

        async function sendProjectDocumentByMail(prjId, fileName) {
            const p = getProjectsList().find(item => item.id === prjId);
            if (!p) return;

            let fileBlob = null;
            if (await ensurePrjFolderPermission(false)) {
                try {
                    const subDir = await getProjectPhysicalDirectory(p, false);
                    if (subDir) {
                        const fh = await subDir.getFileHandle(fileName, { create: false });
                        fileBlob = await fh.getFile();
                    }
                } catch (e) {}
            }
            if (!fileBlob) fileBlob = await getProjectBlobFallbackIDB(prjId, fileName);
            if (!fileBlob) {
                if (typeof showToast === 'function') showToast('No se pudo cargar el archivo para adjuntarlo.');
                return;
            }

            const buf = await fileBlob.arrayBuffer();
            const attObj = {
                name: fileName,
                mimeType: fileBlob.type || 'application/octet-stream',
                base64: arrayBufferToBase64(buf)
            };

            let clientEmail = '';
            if (p.client && typeof getContacts === 'function') {
                const match = getContacts().find(c =>
                    (c.company && c.company.toLowerCase() === p.client.toLowerCase()) ||
                    (c.name && c.name.toLowerCase() === p.client.toLowerCase())
                );
                if (match && match.email) clientEmail = match.email;
            }

            openSuiteMailCompose({
                to: clientEmail,
                subject: `[${p.code}] ${p.title} - ${fileName}`,
                body: `Hola,

Te remitimos el documento "${fileName}" correspondiente al proyecto ${p.code} (${p.title}).

Un saludo,
Sol i Vent Paisajes S.L.`,
                attachments: [attObj]
            });
        }

        function getFileIconClass(fileName) {
            const ext = (fileName.split('.').pop() || '').toLowerCase();
            if (ext === 'pdf') return 'fa-solid fa-file-pdf text-red-500';
            if (['doc', 'docx'].includes(ext)) return 'fa-solid fa-file-word text-blue-600';
            if (['xls', 'xlsx', 'csv'].includes(ext)) return 'fa-solid fa-file-excel text-emerald-600';
            if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return 'fa-solid fa-file-image text-purple-600';
            return 'fa-solid fa-file text-gray-500';
        }

        async function addProjectTimelineNote(e) {
            e.preventDefault();
            if (!currentDetailProjectId) return;
            const author = getPrjActiveUser();
            if (!author) {
                if (typeof showToast === 'function') showToast('Debes iniciar sesión con tu usuario para firmar anotaciones.');
                return;
            }
            const text = document.getElementById('prjNoteText').value.trim();
            const kind = document.getElementById('prjNoteKind').value;
            if (!text) return;

            const now = Date.now();
            let list = getProjectsList();
            list = list.map(p => {
                if (p.id !== currentDetailProjectId) return p;
                return {
                    ...p,
                    updatedAt: now,
                    timeline: [
                        { id: 'ev_' + now, ts: now, dateStr: new Date(now).toLocaleString('es-ES'), author, kind, text },
                        ...(p.timeline || [])
                    ]
                };
            });

            saveProjectsLocal(list);
            document.getElementById('prjNoteText').value = '';
            prjTimelinePage = 1;
            renderProjectDetailModal(currentDetailProjectId);
            renderProjectsList();
            await syncProjectsWithServer(false);
            showToast('Anotación registrada y firmada');
        }

        async function quickChangeProjectStatus(newStatus) {
            if (!currentDetailProjectId) return;
            const author = getPrjActiveUser() || 'Equipo';
            const now = Date.now();
            let list = getProjectsList();
            list = list.map(p => {
                if (p.id !== currentDetailProjectId || p.status === newStatus) return p;
                return {
                    ...p,
                    status: newStatus,
                    updatedAt: now,
                    timeline: [
                        { id: 'ev_' + now, ts: now, dateStr: new Date(now).toLocaleString('es-ES'), author, kind: 'Estado', text: `Cambio de estado a "${newStatus}".` },
                        ...(p.timeline || [])
                    ]
                };
            });
            saveProjectsLocal(list);
            if (/finaliz/i.test(String(newStatus || '')) && typeof getNotes === 'function') {
                const updatedPrj = list.find(item => item.id === currentDetailProjectId);
                const notesList = getNotes();
                let changedNotes = false;
                const nextNotes = notesList.map(n => {
                    const linked = (n.projectId && n.projectId === currentDetailProjectId) ||
                                   (updatedPrj && updatedPrj.code && n.title && n.title.includes(`[${updatedPrj.code}]`));
                    if (linked && !n.dismissed) {
                        changedNotes = true;
                        return { ...n, dismissed: true };
                    }
                    return n;
                });
                if (changedNotes) {
                    saveNotesData(nextNotes);
                    if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
                }
            }
            renderProjectDetailModal(currentDetailProjectId);
            renderProjectsList();
            await syncProjectsWithServer(false);
            showToast(`Estado actualizado a ${newStatus}`);
        }

        function setupProjectDropZone() {
            const dz = document.getElementById('prjDocDropZone');
            if (!dz || dz.dataset.bound) return;
            dz.dataset.bound = '1';
            dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drag-over'); });
            dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
            dz.addEventListener('drop', e => {
                e.preventDefault();
                dz.classList.remove('drag-over');
                if (e.dataTransfer?.files?.length) {
                    handleProjectFilesUpload(e.dataTransfer.files);
                }
            });
        }

        async function handleProjectFilesUpload(fileList) {
            if (!currentDetailProjectId || !fileList || fileList.length === 0) return;
            const p = getProjectsList().find(item => item.id === currentDetailProjectId);
            if (!p) return;

            const filesCopy = Array.from(fileList);
            if (!(await ensurePrjFolderPermission(false))) {
                openPrjDisconnectedWarning('Carpeta desconectada: los archivos no se subirán al servidor', async () => {
                    await _executeProjectFilesUpload(p, filesCopy);
                });
                return;
            }
            await _executeProjectFilesUpload(p, filesCopy);
        }

        async function _executeProjectFilesUpload(p, filesCopy) {
            const author = getPrjActiveUser() || 'Equipo';
            const hasServer = await ensurePrjFolderPermission(false);
            let subDir = null;

            if (hasServer) {
                try {
                    subDir = await getProjectPhysicalDirectory(p, true);
                } catch (e) {
                    console.warn(e);
                }
            }

            const now = Date.now();
            const dateStr = new Date(now).toLocaleString('es-ES');
            const addedDocs = [];

            for (const file of filesCopy) {
                const sizeKb = file.size < 1024 * 1024
                    ? `${Math.max(1, Math.round(file.size / 1024))} KB`
                    : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

                if (subDir) {
                    try {
                        const fh = await subDir.getFileHandle(file.name, { create: true });
                        const w = await fh.createWritable();
                        await w.write(file);
                        await w.close();
                    } catch (err) {
                        console.error('Error guardando archivo en servidor:', err);
                    }
                }
                await saveProjectBlobFallbackIDB(p.id, file.name, file);

                addedDocs.push({
                    name: file.name,
                    sizeStr: sizeKb,
                    author,
                    ts: now,
                    dateStr
                });
            }

            const addedNamesSet = new Set(addedDocs.map(d => d.name));
            let list = getProjectsList().map(item => {
                if (item.id !== p.id) return item;
                const existingDocs = (item.documents || []).filter(d => !addedNamesSet.has(d.name));
                return {
                    ...item,
                    updatedAt: now,
                    deletedDocs: (item.deletedDocs || []).filter(n => !addedNamesSet.has(n)),
                    documents: [...addedDocs, ...existingDocs],
                    timeline: [
                        {
                            id: 'ev_' + now,
                            ts: now,
                            dateStr,
                            author,
                            kind: 'Documentación',
                            text: `Adjuntado(s) ${addedDocs.length} archivo(s): ${addedDocs.map(d => d.name).join(', ')}`
                        },
                        ...(item.timeline || [])
                    ]
                };
            });

            saveProjectsLocal(list);
            prjDocsPage = 1;
            renderProjectDetailModal(p.id);
            renderProjectsList();
            if (hasServer) await syncProjectsWithServer(false);
            showToast(`${addedDocs.length} archivo(s) guardado(s) en ${getProjectTypeFolderName(p)}`);
        }

        async function openProjectDocument(prjId, fileName) {
            const p = getProjectsList().find(item => item.id === prjId);
            if (!p) return;

            let fileBlob = null;
            if (await ensurePrjFolderPermission(false)) {
                try {
                    const subDir = await getProjectPhysicalDirectory(p, false);
                    if (subDir) {
                        const fh = await subDir.getFileHandle(fileName, { create: false });
                        fileBlob = await fh.getFile();
                    }
                } catch (e) {}
            }

            if (!fileBlob) {
                fileBlob = await getProjectBlobFallbackIDB(prjId, fileName);
            }

            if (!fileBlob) {
                if (typeof showToast === 'function') showToast('No se encuentra el archivo. Verifica que estás conectado a la carpeta \\servidor\Compartida\CREACIÒ\App Proyectos\.');
                return;
            }

            const url = URL.createObjectURL(fileBlob);
            const ext = (fileName.split('.').pop() || '').toLowerCase();
            if (['pdf', 'jpg', 'jpeg', 'png', 'webp', 'txt'].includes(ext)) {
                window.open(url, '_blank', 'noopener');
            } else {
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            }
        }

        async function exportProjectZipBundle() {
            if (!currentDetailProjectId) return;
            const p = getProjectsList().find(item => item.id === currentDetailProjectId);
            if (!p) return;

            const zip = new JSZip();
            const folder = zip.folder(getProjectSubfolderName(p));
            folder.file('_FICHA_Y_HISTORICO.json', JSON.stringify(p, null, 2));

            const hasServer = await ensurePrjFolderPermission(false);
            let subDir = null;
            if (hasServer) {
                try {
                    subDir = await getProjectPhysicalDirectory(p, false);
                } catch (e) {}
            }

            for (const doc of (p.documents || [])) {
                let blob = null;
                if (subDir) {
                    try {
                        const fh = await subDir.getFileHandle(doc.name, { create: false });
                        blob = await fh.getFile();
                    } catch (e) {}
                }
                if (!blob) blob = await getProjectBlobFallbackIDB(p.id, doc.name);
                if (blob) folder.file(doc.name, blob);
            }

            const content = await zip.generateAsync({ type: 'blob' });
            const url = URL.createObjectURL(content);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${getProjectSubfolderName(p)}.zip`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Expediente completo descargado en .ZIP');
        }

        function createCalendarReminderFromProject() {
            if (!currentDetailProjectId) return;
            const p = getProjectsList().find(item => item.id === currentDetailProjectId);
            if (!p) return;

            const parcelsStr = getProjectParcels(p).map(x => x.address).filter(Boolean).join(' · ');
            window._pendingCalendarProjectId = p.id;
            openNoteModal();
            document.getElementById('noteTitle').value = `[${p.code}] ${p.title}`;
            document.getElementById('noteContent').value = `Cliente: ${p.client || '-'}\nLugar: ${parcelsStr || '-'}`;
            if (p.deadline) {
                document.getElementById('noteDateTime').value = `${p.deadline}T09:00`;
            }
        }

        async function handleProjectNoteSavedCallback(prjId, noteTitle, noteDateTime) {
            window._pendingCalendarProjectId = null;
            const author = getPrjActiveUser() || 'Equipo';
            const now = Date.now();
            const whenStr = noteDateTime ? noteDateTime.replace('T', ' ') : 'sin fecha fijada';

            let list = getProjectsList().map(p => {
                if (p.id !== prjId) return p;
                return {
                    ...p,
                    updatedAt: now,
                    timeline: [
                        {
                            id: 'ev_' + now,
                            ts: now,
                            dateStr: new Date(now).toLocaleString('es-ES'),
                            author,
                            kind: 'Calendario',
                            text: `Aviso añadido al calendario: "${noteTitle}" (${whenStr}).`
                        },
                        ...(p.timeline || [])
                    ]
                };
            });
            saveProjectsLocal(list);
            if (currentDetailProjectId === prjId) {
                renderProjectDetailModal(prjId);
            }
            renderProjectsList();
            await syncProjectsWithServer(false);
            showToast('Aviso creado en el calendario sin salir del proyecto');
        }

        function printCurrentProjectReport() {
            if (!currentDetailProjectId) return;
            const p = getProjectsList().find(item => item.id === currentDetailProjectId);
            if (!p) return;

            const printEl = document.getElementById('prj-printable-report');
            const events = [...(p.timeline || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0));
            const docs = p.documents || [];
            const parcels = getProjectParcels(p);
            const locText = parcels.map(x => x.address + (x.mapsUrl ? ` (${x.mapsUrl})` : '')).join(' · ') || '-';

            printEl.innerHTML = `
                <div style="font-family: Arial, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.45;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 2px solid #2563eb; padding-bottom: 10px; margin-bottom: 14px;">
                        <div>
                            <div style="font-size: 11px; font-weight: bold; color: #2563eb; text-transform: uppercase;">Sol i Vent Paisajes S.L. · Expediente de Proyecto</div>
                            <h1 style="font-size: 18px; font-weight: 900; margin: 4px 0;">${escapeHtml(p.code)} — ${escapeHtml(p.title)}</h1>
                        </div>
                        <div style="text-align:right; font-size: 11px;">
                            <div><strong>Tipo:</strong> ${escapeHtml(p.type)}</div>
                            <div><strong>Estado:</strong> ${escapeHtml(p.status)}</div>
                            <div><strong>Impreso:</strong> ${new Date().toLocaleDateString('es-ES')}</div>
                        </div>
                    </div>

                    <table style="width:100%; border-collapse: collapse; margin-bottom: 14px; font-size: 11px;">
                        <tr>
                            <td style="border:1px solid #cbd5e1; padding:6px; width:50%;"><strong>Cliente / Organismo:</strong> ${escapeHtml(p.client || '-')}</td>
                            <td style="border:1px solid #cbd5e1; padding:6px; width:50%;"><strong>Parcelas / Lugar:</strong> ${escapeHtml(locText)}</td>
                        </tr>
                        <tr>
                            <td style="border:1px solid #cbd5e1; padding:6px;"><strong>Responsable:</strong> ${escapeHtml(p.lead || '-')}</td>
                            <td style="border:1px solid #cbd5e1; padding:6px;"><strong>Equipo:</strong> ${escapeHtml(p.participants || '-')}</td>
                        </tr>
                        <tr>
                            <td style="border:1px solid #cbd5e1; padding:6px;"><strong>Fecha Límite:</strong> ${escapeHtml(p.deadline || '-')}</td>
                            <td style="border:1px solid #cbd5e1; padding:6px;"><strong>Documentos adjuntos:</strong> ${docs.length}</td>
                        </tr>
                    </table>

                    ${p.description ? `<div style="background:#f8fafc; border:1px solid #cbd5e1; padding:8px; border-radius:6px; margin-bottom:14px;"><strong>Descripción / Alcance:</strong><br>${escapeHtml(p.description)}</div>` : ''}

                    <h2 style="font-size: 13px; font-weight: bold; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 8px;">Histórico Cronológico de Actuaciones (${events.length})</h2>
                    <table style="width:100%; border-collapse: collapse; font-size: 11px; margin-bottom: 14px;">
                        <thead>
                            <tr style="background:#f1f5f9;">
                                <th style="border:1px solid #cbd5e1; padding:5px; text-align:left; width:130px;">Fecha / Hora</th>
                                <th style="border:1px solid #cbd5e1; padding:5px; text-align:left; width:110px;">Autor</th>
                                <th style="border:1px solid #cbd5e1; padding:5px; text-align:left; width:110px;">Tipo</th>
                                <th style="border:1px solid #cbd5e1; padding:5px; text-align:left;">Detalle</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${events.map(ev => `
                                <tr>
                                    <td style="border:1px solid #cbd5e1; padding:5px;">${escapeHtml(ev.dateStr || '')}</td>
                                    <td style="border:1px solid #cbd5e1; padding:5px; font-weight:bold;">${escapeHtml(ev.author || '')}</td>
                                    <td style="border:1px solid #cbd5e1; padding:5px;">${escapeHtml(ev.kind || '')}</td>
                                    <td style="border:1px solid #cbd5e1; padding:5px;">${escapeHtml(ev.text || '')}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>

                    ${docs.length > 0 ? `
                        <h2 style="font-size: 13px; font-weight: bold; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 6px;">Documentación Archivada en Subcarpeta</h2>
                        <ul style="margin:0; padding-left:18px; font-size:11px;">
                            ${docs.map(d => `<li><strong>${escapeHtml(d.name)}</strong> (${escapeHtml(d.sizeStr || '')} · Subido por ${escapeHtml(d.author || '')} el ${escapeHtml(d.dateStr || '')})</li>`).join('')}
                        </ul>
                    ` : ''}
                </div>
            `;

            document.body.classList.add('printing-project-report');
            setTimeout(() => {
                window.print();
                setTimeout(() => document.body.classList.remove('printing-project-report'), 300);
            }, 80);
        }

        // Borrado real del proyecto + traslado de su carpeta física a App Proyectos/_Eliminados/
        async function deleteCurrentProject() {
            if (!currentDetailProjectId) return;
            const targetId = currentDetailProjectId;
            const targetPrj = getProjectsList().find(p => p.id === targetId);
            if (!targetPrj) return;

            if (!confirm(`¿Eliminar definitivamente el proyecto "${targetPrj.code} - ${targetPrj.title}" del listado activo?

(Su código ${targetPrj.code} quedará reservado para no repetirse nunca y su carpeta se archivará en _Eliminados).`)) return;

            // Asegurar que su número correlativo queda bloqueado para siempre
            const yearStr = String(new Date().getFullYear());
            const codeSeq = extractPrjSeqNumberForYear(targetPrj.code, yearStr);
            if (codeSeq > 0) {
                const seqMap = getProjectSeqByYear();
                seqMap[yearStr] = Math.max(parseInt(seqMap[yearStr] || '0', 10) || 0, codeSeq);
                saveProjectSeqByYear(seqMap);
            }

            if (await ensurePrjFolderPermission(false)) {
                try {
                    const oldTypeFolder = targetPrj.storedTypeFolder || getProjectTypeFolderName(targetPrj);
                    const oldSubFolder = targetPrj.storedSubFolder || getProjectSubfolderName(targetPrj);
                    await moveProjectPhysicalDirectory(oldTypeFolder, oldSubFolder, PRJ_DELETED_FOLDER_NAME, oldSubFolder);
                } catch (moveErr) {
                    console.warn('No se pudo mover la carpeta a _Eliminados:', moveErr);
                }
            }

            const updatedDeletedIds = Array.from(new Set([...getDeletedProjectIds(), targetId]));
            saveDeletedProjectIds(updatedDeletedIds);

            const remaining = getProjectsList().filter(p => p.id !== targetId);
            saveProjectsLocal(remaining);

            const deletedNotesCount = typeof removeNotesLinkedToProject === 'function'
                ? removeNotesLinkedToProject(targetPrj)
                : 0;

            closeProjectDetailModal();
            renderProjectsList();
            await syncProjectsWithServer(false);
            showToast(deletedNotesCount > 0
                ? `Proyecto ${targetPrj.code} eliminado junto con ${deletedNotesCount} aviso(s) asociado(s)`
                : `Proyecto ${targetPrj.code} eliminado y archivado en _Eliminados`);
        }

        // =========================================================================
        // EDICIÓN Y BORRADO CONTROLADO DE ANOTACIONES EN HISTÓRICO DE PROYECTOS
        // =========================================================================
        async function editProjectTimelineNote(evId) {
            if (!currentDetailProjectId) return;
            const sess = getCurrentPrjSession();
            if (!sess) return;
            const list = getProjectsList();
            const prj = list.find(p => p.id === currentDetailProjectId);
            if (!prj) return;
            const ev = (prj.timeline || []).find(item => item.id === evId);
            if (!ev) return;

            const isAdmin = sess.role === 'Administrador';
            const isOwn = String(ev.author || '').trim().toLowerCase() === String(sess.name || '').trim().toLowerCase();
            if (!isAdmin && !isOwn) {
                if (typeof showToast === 'function') showToast('Solo el autor de la anotación o un Administrador puede editarla.');
                return;
            }

            const newText = prompt('Editar texto de la anotación:', ev.text || '');
            if (newText === null) return;
            const cleanText = newText.trim();
            if (!cleanText || cleanText === ev.text) return;

            const now = Date.now();
            const updatedList = list.map(p => {
                if (p.id !== currentDetailProjectId) return p;
                return {
                    ...p,
                    updatedAt: now,
                    timeline: (p.timeline || []).map(item => item.id === evId ? {
                        ...item,
                        text: cleanText,
                        editedBy: sess.name,
                        editedAtStr: new Date(now).toLocaleString('es-ES')
                    } : item)
                };
            });

            saveProjectsLocal(updatedList);
            renderCurrentProjectTimeline();
            renderProjectsList();
            await syncProjectsWithServer(false);
            showToast('Anotación actualizada');
        }

        async function deleteProjectTimelineNote(evId) {
            if (!currentDetailProjectId) return;
            const sess = getCurrentPrjSession();
            if (!sess) return;
            const list = getProjectsList();
            const prj = list.find(p => p.id === currentDetailProjectId);
            if (!prj) return;
            const ev = (prj.timeline || []).find(item => item.id === evId);
            if (!ev) return;

            const isAdmin = sess.role === 'Administrador';
            const isOwn = String(ev.author || '').trim().toLowerCase() === String(sess.name || '').trim().toLowerCase();
            if (!isAdmin && !isOwn) {
                if (typeof showToast === 'function') showToast('Solo el autor de la anotación o un Administrador puede eliminarla.');
                return;
            }

            if (!confirm('¿Eliminar esta anotación del histórico del proyecto?')) return;

            const now = Date.now();
            const updatedList = list.map(p => {
                if (p.id !== currentDetailProjectId) return p;
                const filtered = (p.timeline || []).filter(item => item.id !== evId);
                filtered.unshift({
                    id: 'ev_' + now,
                    ts: now,
                    dateStr: new Date(now).toLocaleString('es-ES'),
                    author: sess.name,
                    kind: 'Sistema',
                    text: `Anotación eliminada (${ev.author || 'Equipo'} · ${ev.dateStr || ''}).`
                });
                return { ...p, updatedAt: now, timeline: filtered };
            });

            saveProjectsLocal(updatedList);
            renderCurrentProjectTimeline();
            renderProjectsList();
            await syncProjectsWithServer(false);
            showToast('Anotación eliminada');
        }

        // =========================================================================
        // VINCULAR CORREO CORPORATIVO -> PROYECTO (BITÁCORA + ADJUNTOS)
        // =========================================================================
        function renderSaveMailToProjectOptions() {
            const sel = document.getElementById('smtpProjectSelect');
            if (!sel) return;
            const q = (document.getElementById('smtpProjectFilter')?.value || '').toLowerCase().trim();
            const projects = getProjectsList().filter(p => {
                if (!q) return true;
                return `${p.code || ''} ${p.title || ''} ${p.client || ''}`.toLowerCase().includes(q);
            });
            if (projects.length === 0) {
                sel.innerHTML = '<option value="">-- No hay proyectos que coincidan --</option>';
                return;
            }
            sel.innerHTML = projects.map(p =>
                `<option value="${escapeHtml(p.id)}">[${escapeHtml(p.code)}] ${escapeHtml(p.title)}${p.client ? ' — ' + escapeHtml(p.client) : ''}</option>`
            ).join('');
        }

        function openSaveMailToProjectModal(specificMsgId = '') {
            if (!activeMailThreadData || !Array.isArray(activeMailThreadData.messages) || activeMailThreadData.messages.length === 0) {
                showToast('Abre primero una conversación de correo');
                return;
            }
            const projects = getProjectsList();
            if (projects.length === 0) {
                if (typeof showToast === 'function') showToast('Aún no hay proyectos creados. Crea primero un proyecto en el módulo Gestión de Proyectos.');
                return;
            }

            document.getElementById('smtpMailMsgId').value = specificMsgId || '';
            document.getElementById('smtpProjectFilter').value = '';
            renderSaveMailToProjectOptions();

            const targetMsgs = specificMsgId
                ? activeMailThreadData.messages.filter(m => m.id === specificMsgId)
                : activeMailThreadData.messages;
            const lastMsg = targetMsgs[targetMsgs.length - 1] || activeMailThreadData.messages[0];
            const subj = activeMailThreadData.subject || lastMsg.subject || '(Sin asunto)';
            const snippet = (lastMsg.bodyPlain || '').replace(/\s+/g, ' ').trim().slice(0, 320);

            document.getElementById('smtpSummaryText').value =
                `Correo "${subj}" · De: ${lastMsg.from || ''} (${lastMsg.date || ''})` +
                (snippet ? `\nResumen: ${snippet}` : '');

            const allAtts = targetMsgs.flatMap(m => (m.attachments || []).map(a => ({ ...a, msgId: m.id })));
            const attWrap = document.getElementById('smtpIncludeAttachmentsWrap');
            const attChk = document.getElementById('smtpIncludeAttachments');
            const attLbl = document.getElementById('smtpIncludeAttachmentsLabel');
            if (allAtts.length > 0) {
                attWrap.classList.remove('hidden');
                attChk.checked = true;
                attLbl.innerText = `Guardar también los ${allAtts.length} archivo(s) adjunto(s) en la carpeta del proyecto`;
            } else {
                attWrap.classList.add('hidden');
                attChk.checked = false;
            }

            document.getElementById('saveMailToProjectModal').classList.remove('hidden');
        }

        function closeSaveMailToProjectModal() {
            document.getElementById('saveMailToProjectModal').classList.add('hidden');
        }

        async function submitSaveMailToProject(e) {
            e.preventDefault();
            const prjId = document.getElementById('smtpProjectSelect').value;
            const summaryText = document.getElementById('smtpSummaryText').value.trim();
            const specificMsgId = document.getElementById('smtpMailMsgId').value;
            const includeAtts = document.getElementById('smtpIncludeAttachments').checked;
            if (!prjId || !summaryText || !activeMailThreadData) return;

            const prj = getProjectsList().find(p => p.id === prjId);
            if (!prj) return;

            const btn = document.getElementById('btnSubmitMailToProject');
            if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Guardando...</span>'; }

            try {
                const author = getPrjActiveUser() || 'Correo';
                const now = Date.now();
                const dateStr = new Date(now).toLocaleString('es-ES');
                const addedDocs = [];

                const targetMsgs = specificMsgId
                    ? activeMailThreadData.messages.filter(m => m.id === specificMsgId)
                    : activeMailThreadData.messages;

                const hasServer = await ensurePrjFolderPermission(false);
                let subDir = null;
                if (hasServer) {
                    try { subDir = await ensureProjectSubdirHandle(prj, true); } catch (err) {}
                }

                if (includeAtts) {
                    for (const m of targetMsgs) {
                        for (const att of (m.attachments || [])) {
                            try {
                                const file = await fetchGmailAttachmentAsFile(m.id, att.attachmentId, att.name, att.mimeType);
                                const sizeStr = file.size < 1024 * 1024
                                    ? `${Math.max(1, Math.round(file.size / 1024))} KB`
                                    : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
                                if (subDir) {
                                    const fh = await subDir.getFileHandle(file.name, { create: true });
                                    const w = await fh.createWritable();
                                    await w.write(file);
                                    await w.close();
                                }
                                await saveProjectBlobFallbackIDB(prj.id, file.name, file);
                                addedDocs.push({ name: file.name, sizeStr, author, dateStr, ts: now });
                            } catch (attErr) {
                                console.warn('No se pudo adjuntar archivo del correo:', att.name, attErr);
                            }
                        }
                    }
                }

                const newEvents = [{ id: 'ev_' + now, ts: now, dateStr, author, kind: 'Correo', text: summaryText }];
                if (addedDocs.length > 0) {
                    newEvents.unshift({
                        id: 'ev_' + (now + 1),
                        ts: now + 1,
                        dateStr,
                        author,
                        kind: 'Documentación',
                        text: `Adjunto(s) desde correo: ${addedDocs.map(d => d.name).join(', ')}`
                    });
                }

                const updatedList = getProjectsList().map(item => {
                    if (item.id !== prj.id) return item;
                    const existingDocs = (item.documents || []).filter(d => !addedDocs.some(ad => ad.name === d.name));
                    return {
                        ...item,
                        updatedAt: now + 1,
                        documents: [...addedDocs, ...existingDocs],
                        timeline: [...newEvents, ...(item.timeline || [])]
                    };
                });

                saveProjectsLocal(updatedList);
                if (hasServer) await syncProjectsWithServer(false);
                if (typeof renderProjectsList === 'function') renderProjectsList();
                if (currentDetailProjectId === prj.id) renderProjectDetailModal(prj.id);

                closeSaveMailToProjectModal();
                showToast(`Guardado en proyecto ${prj.code}${addedDocs.length ? ` (+${addedDocs.length} adj.)` : ''}`);
            } finally {
                if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-check"></i> <span>Guardar en Proyecto</span>'; }
            }
        }

        // =========================================================================
        // ESPEJO AUTOMÁTICO INTEGRAL EN INDEXEDDB + INSTANTÁNEAS DE RESCATE
        // =========================================================================
        const IDB_MIRROR_KEYS = [
            'solivent_expeditions',
            'solivent_proyectos_v1',
            'solivent_proyectos_deleted_v1',
            'solivent_proyectos_seq_v1',
            'solivent_proyectos_users_v1',
            'solivent_proyectos_deleted_users_v1',
            'solivent_proyectos_catalogs_v1',
            'gardening_app_state_v2',
            'solivent_platforms',
            'solivent_platform_groups',
            'solivent_partes_arbor',
            'solivent_partes_maq',
            'solivent_arbor_pieces',
            'solivent_maquinaria_cat',
            'solivent_contacts',
            'solivent_notes',
            'solivent_quick_messages',
            'solivent_internal_recipients',
            'solivent_internal_notify_templates',
            'solivent_internal_batch_templates',
            'solivent_home_order',
            'solivent_home_module_texts',
            'solivent_facturas_compra_v1',
            'solivent_facturas_compra_deleted_v1',
            'solivent_fc_users_v1',
            'solivent_fc_users_meta_v1',
            'solivent_fc_default_route_v1',
            'solivent_fc_default_route_meta_v1'
        ];

        async function mirrorCollectionToIDB(storageKey, dataValue) {
            try {
                const db = await openPartesDB();
                const tx = db.transaction('files', 'readwrite');
                tx.objectStore('files').put({ key: 'idb_mirror_' + storageKey, data: dataValue, updatedAt: Date.now() });
            } catch (e) {}
        }

        async function saveEmergencySnapshotToIDB(reason = 'auto') {
            try {
                if (typeof buildFullSuitePayload !== 'function') return;
                const payload = buildFullSuitePayload(true);
                const db = await openPartesDB();
                const tx = db.transaction('files', 'readwrite');
                tx.objectStore('files').put({
                    key: 'solivent_emergency_snapshot_latest',
                    reason,
                    payload,
                    updatedAt: Date.now()
                });
            } catch (e) {}
        }

        async function restoreEmergencySnapshotFromIDB() {
            try {
                const db = await openPartesDB();
                const rec = await new Promise(resolve => {
                    const tx = db.transaction('files', 'readonly');
                    const req = tx.objectStore('files').get('solivent_emergency_snapshot_latest');
                    req.onsuccess = () => resolve(req.result || null);
                    req.onerror = () => resolve(null);
                });
                if (!rec || !rec.payload || !rec.payload.data) {
                    showToast('No hay ninguna instantánea de rescate previa en este navegador');
                    return;
                }
                const whenStr = rec.updatedAt ? new Date(rec.updatedAt).toLocaleString('es-ES') : 'reciente';
                if (!confirm(`Se ha encontrado una instantánea de seguridad guardada el ${whenStr} (${rec.reason || 'respaldo'}).\n\n¿Deseas restaurar el histórico desde esa instantánea?`)) {
                    return;
                }
                if (typeof applyFullSuiteDataObject === 'function') {
                    await applyFullSuiteDataObject(rec.payload.data, { skipSnapshot: true, replaceMode: true });
                    showToast('Histórico restaurado desde la instantánea de seguridad');
                }
            } catch (e) {
                showToast('Error al leer la instantánea de rescate');
            }
        }

        async function restoreMissingCollectionsFromIDB() {
            try {
                const db = await openPartesDB();
                let restoredAny = false;
                for (const k of IDB_MIRROR_KEYS) {
                    const localRaw = localStorage.getItem(k);
                    const isEmpty = !localRaw || localRaw === '[]' || localRaw === '{}' || localRaw === 'null';
                    if (isEmpty) {
                        const rec = await new Promise(resolve => {
                            const tx = db.transaction('files', 'readonly');
                            const req = tx.objectStore('files').get('idb_mirror_' + k);
                            req.onsuccess = () => resolve(req.result || null);
                            req.onerror = () => resolve(null);
                        });
                        if (rec && rec.data !== undefined && rec.data !== null) {
                            const hasItems = Array.isArray(rec.data)
                                ? rec.data.length > 0
                                : (typeof rec.data === 'object' ? Object.keys(rec.data).length > 0 : true);
                            if (hasItems) {
                                localStorage.setItem(k, JSON.stringify(rec.data));
                                restoredAny = true;
                            }
                        }
                    } else {
                        try { mirrorCollectionToIDB(k, JSON.parse(localRaw)); } catch (e) {}
                    }
                }
                if (restoredAny) {
                    if (typeof notesList !== 'undefined' && typeof getNotes === 'function') notesList = getNotes();
                    if (typeof mntAppState !== 'undefined' && typeof mntLoadState === 'function') mntAppState = mntLoadState();
                    if (typeof renderHomeModules === 'function') renderHomeModules();
                    if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
                    if (typeof updateCalendarEvents === 'function') updateCalendarEvents();
                    if (typeof showToast === 'function') showToast('Histórico recuperado automáticamente desde respaldo interno');
                }
            } catch (e) {}
        }

        setTimeout(() => { restoreMissingCollectionsFromIDB(); }, 250);
