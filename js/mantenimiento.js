// MÓDULO INTEGRADO: CONTROL DE BOLSA Y HORAS DE MANTENIMIENTO (TARIFAS DINÁMICAS)
        // =========================================================================
        const MNT_DEFAULT_RATES_LIST = [
            { id: 'p1', code: 'P1', name: 'Escarda manual, poda y recorte de frutales/cítricos', detail: 'Labores de poda y recorte de frutales/cítricos, escarda manual, recogida y carga de restos a vertedero.', price: 25, contractedHours: 298 },
            { id: 'p2', code: 'P2', name: 'Reparación de tuberías de riego hasta 63mm', detail: 'Reparación de conducciones, tuberías de riego hasta diámetros 63 mm, piezas y accesorios.', price: 31, contractedHours: 38 },
            { id: 'p3', code: 'P3', name: 'Tratamientos fitosanitarios y herbicidas manuales', detail: 'Aplicación fitosanitaria y herbicidas manuales con mochila o tanque de 100 litros.', price: 40, contractedHours: 90 },
            { id: 'p4', code: 'P4', name: 'Laboreo de terreno con maquinaria ligera', detail: 'Laboreo del terreno, pase de mula mecánica / rotovator, desbrozadora mecánica de disco o hilo.', price: 45, contractedHours: 60 }
        ];

        const MNT_INITIAL_DATA = {
            clients: [
                {
                    id: 'ivia_moncada_2026',
                    name: 'IVIA MONCADA - Mantenimiento 2026',
                    initialBudget: 14950,
                    ratesList: JSON.parse(JSON.stringify(MNT_DEFAULT_RATES_LIST)),
                    entries: [
                        { id: '1', date: '2026-09-14', concept: 'PARCELA EL FRENTON, DESBROCE COMPLETO. FALTA PASAR LA MULA.', workers: 2, workerNames: 'Narcis y Pasquale', hoursByRate: { p1: 16 }, total: 400 },
                        { id: '2', date: '2026-09-17', concept: 'CAMBIO DE TUBERIA PARCELA 10 Y DESBROCE.', workers: 2, workerNames: 'Javi y Pasquale', hoursByRate: { p1: 8, p2: 8 }, total: 448 },
                        { id: '3', date: '2026-09-21', concept: 'MULA ROTATORIA PARCELA, EL FRENTON Y DESBROCE PARCELA 10.', workers: 2, workerNames: 'Narcis y Pasquale', hoursByRate: { p1: 6, p4: 10 }, total: 600 },
                        { id: '4', date: '2026-09-22', concept: 'DESBROCE CON DESBROZADORA Y TRITURADORA EN LA PARCELA 11.', workers: 1, workerNames: 'Pasquale', hoursByRate: { p1: 1, p4: 7 }, total: 340 },
                        { id: '5', date: '2026-09-23', concept: 'DESBOZAR PARCELA.', workers: 1, workerNames: 'Pasquale', hoursByRate: { p1: 1, p4: 7 }, total: 340 },
                        { id: '6', date: '2026-10-01', concept: 'PASAR LA MULA A LA PARCELA EL FRENTON, RETIRAR MANGUERA Y TRITURAR P.11.', workers: 2, workerNames: '2 Personas', hoursByRate: { p1: 8, p4: 8 }, total: 560 },
                        { id: '7', date: '2026-10-07', concept: 'ELIMINAR MALA HIERBA EN MACETEROS Y APLICACIÓN DE HERBICIDA.', workers: 1, workerNames: 'Pasquale', hoursByRate: { p1: 3, p3: 5 }, total: 275 },
                        { id: '8', date: '2026-10-16', concept: 'PODAR Y SANAR CAQUIS Y TRANSPORTE DE RESTOS A VERTEDERO.', workers: 1, workerNames: 'Pasquale', hoursByRate: { p1: 8 }, total: 200 },
                        { id: '9', date: '2026-10-21', concept: 'RECOGER PODA CLEMENTINAS, PODAR CAQUI Y APLICACIÓN HERBICIDA.', workers: 1, workerNames: 'Pasquale', hoursByRate: { p1: 4, p3: 4 }, total: 260 },
                        { id: '10', date: '2026-10-23', concept: 'HERBICIDA EN EL FRENTON, CARGAR MANGUERA Y RECOGIDA CAQUIS.', workers: 2, workerNames: '2 Personas', hoursByRate: { p1: 6, p3: 10 }, total: 550 },
                        { id: '11', date: '2026-10-26', concept: 'DESBROZAR, PASAR LA MULA Y SEMBRAR PARCELA EL FRENTON.', workers: 2, workerNames: 'Narcis y Pasquale', hoursByRate: { p1: 8, p4: 8 }, total: 560 },
                        { id: '12', date: '2026-11-02', concept: 'DESBROZAR Y PASAR LA MULA EN EL FRENTON Y P.14, ABONO.', workers: 2, workerNames: '2 Personas', hoursByRate: { p1: 6, p4: 10 }, total: 600 }
                    ]
                }
            ],
            currentClientId: 'ivia_moncada_2026'
        };

        let mntAppState = null;
        let mntInitialized = false;
        let mntModalRatesDraft = [];

        function mntNormalizeClient(client) {
            if (!client) return client;
            // Migrar objeto antiguo { p1, p2, p3, p4 } a array dinámico ratesList si aún no existe
            if (!Array.isArray(client.ratesList) || client.ratesList.length === 0) {
                if (client.rates && typeof client.rates === 'object') {
                    const keys = Object.keys(client.rates);
                    client.ratesList = keys.map((k, idx) => {
                        const r = client.rates[k] || {};
                        const defMatch = MNT_DEFAULT_RATES_LIST.find(d => d.id === k);
                        return {
                            id: k,
                            code: (r.code || k.toUpperCase()).trim(),
                            name: r.name || (defMatch ? defMatch.name : `Tarifa ${idx + 1}`),
                            detail: r.detail || (defMatch ? defMatch.detail : ''),
                            price: parseFloat(r.price) || 0,
                            contractedHours: parseFloat(r.contractedHours) || 0
                        };
                    });
                } else {
                    client.ratesList = JSON.parse(JSON.stringify(MNT_DEFAULT_RATES_LIST));
                }
            }
            // Migrar entradas antiguas h1..h4 a hoursByRate
            if (!Array.isArray(client.entries)) client.entries = [];
            client.entries.forEach(e => {
                if (!e.hoursByRate || typeof e.hoursByRate !== 'object') {
                    e.hoursByRate = {};
                    if (parseFloat(e.h1)) e.hoursByRate.p1 = parseFloat(e.h1);
                    if (parseFloat(e.h2)) e.hoursByRate.p2 = parseFloat(e.h2);
                    if (parseFloat(e.h3)) e.hoursByRate.p3 = parseFloat(e.h3);
                    if (parseFloat(e.h4)) e.hoursByRate.p4 = parseFloat(e.h4);
                }
            });
            return client;
        }

        function mntGetEntryHoursMap(entry) {
            if (entry && entry.hoursByRate && typeof entry.hoursByRate === 'object') {
                return entry.hoursByRate;
            }
            const map = {};
            if (entry) {
                if (parseFloat(entry.h1)) map.p1 = parseFloat(entry.h1);
                if (parseFloat(entry.h2)) map.p2 = parseFloat(entry.h2);
                if (parseFloat(entry.h3)) map.p3 = parseFloat(entry.h3);
                if (parseFloat(entry.h4)) map.p4 = parseFloat(entry.h4);
            }
            return map;
        }

        function mntComputeEntryCost(client, entry) {
            if (entry && entry.total !== undefined && entry.total !== null) {
                return parseFloat(entry.total) || 0;
            }
            const hMap = mntGetEntryHoursMap(entry);
            let sum = 0;
            (client.ratesList || []).forEach(r => {
                const h = parseFloat(hMap[r.id]) || 0;
                sum += h * (parseFloat(r.price) || 0);
            });
            return sum;
        }

        function mntLoadState() {
            const stored = localStorage.getItem('gardening_app_state_v2');
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    if (parsed && Array.isArray(parsed.clients) && parsed.clients.length > 0) {
                        parsed.clients.forEach(mntNormalizeClient);
                        return parsed;
                    }
                } catch (e) {
                    console.error(e);
                }
            }
            return JSON.parse(JSON.stringify(MNT_INITIAL_DATA));
        }

        function mntSaveState() {
            localStorage.setItem('gardening_app_state_v2', JSON.stringify(mntAppState));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('gardening_app_state_v2', mntAppState);
            if (typeof triggerSilentFolderMirrorBackup === 'function') triggerSilentFolderMirrorBackup();
        }

        function mntGetCurrentClient() {
            if (!mntAppState || !Array.isArray(mntAppState.clients) || mntAppState.clients.length === 0) {
                mntAppState = mntLoadState();
            }
            const client = mntAppState.clients.find(c => c.id === mntAppState.currentClientId) || mntAppState.clients[0];
            return mntNormalizeClient(client);
        }

        function mntFormatCurrency(num) {
            return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(num || 0);
        }

        function initMantenimientoModule() {
            mntAppState = mntLoadState();
            const dateInput = document.getElementById('mnt-form-date');
            if (dateInput && !dateInput.value) {
                dateInput.value = new Date().toISOString().split('T')[0];
            }
            if (typeof refreshStaffAndProviderDatalists === 'function') {
                refreshStaffAndProviderDatalists();
            }
            mntInitialized = true;
            mntUpdateApp();
        }

        function mntRenderFormRateInputs(preserveValues = null) {
            const client = mntGetCurrentClient();
            const grid = document.getElementById('mnt-form-rates-grid');
            if (!client || !grid) return;

            const currentVals = preserveValues || {};
            if (!preserveValues) {
                grid.querySelectorAll('input[data-rate-id]').forEach(inp => {
                    currentVals[inp.getAttribute('data-rate-id')] = inp.value;
                });
            }

            grid.innerHTML = (client.ratesList || []).map(r => {
                const val = currentVals[r.id] !== undefined && currentVals[r.id] !== '' ? currentVals[r.id] : '';
                return `
                    <div class="bg-gray-50 dark:bg-gray-700/50 p-2 rounded-xl border border-gray-200 dark:border-gray-600">
                        <span class="text-[11px] font-bold text-gray-800 dark:text-gray-100 block">${escapeHtml(r.code)} (${r.price} €/h)</span>
                        <span class="text-[10px] text-gray-500 dark:text-gray-400 truncate block" title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</span>
                        <input type="number" step="0.5" min="0" data-rate-id="${escapeHtml(r.id)}" value="${escapeHtml(val)}" oninput="mntUpdateLiveFormTotal()" placeholder="0" class="mt-1 w-full text-sm font-bold border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1 text-right bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-1 focus:ring-emerald-500">
                    </div>
                `;
            }).join('');

            mntUpdateLiveFormTotal();
        }

        function mntUpdateApp() {
            const client = mntGetCurrentClient();
            if (!client) return;

            const rates = client.ratesList || [];
            let totalUsed = 0;
            let totalHours = 0;
            const hSummary = {};
            rates.forEach(r => { hSummary[r.id] = 0; });

            mntGetFilteredSortedEntries(client).forEach(e => {
                const hMap = mntGetEntryHoursMap(e);
                Object.keys(hMap).forEach(rId => {
                    const h = parseFloat(hMap[rId]) || 0;
                    if (hSummary[rId] === undefined) hSummary[rId] = 0;
                    hSummary[rId] += h;
                    totalHours += h;
                });
                totalUsed += mntComputeEntryCost(client, e);
            });

            const remainingBudget = client.initialBudget - totalUsed;
            const pctUsed = client.initialBudget > 0 ? (totalUsed / client.initialBudget) * 100 : 0;
            const pctRemaining = Math.max(0, 100 - pctUsed);

            document.getElementById('mnt-kpi-initial').innerText = mntFormatCurrency(client.initialBudget);
            document.getElementById('mnt-kpi-used').innerText = mntFormatCurrency(totalUsed);
            document.getElementById('mnt-kpi-used-pct').innerText = `${pctUsed.toFixed(1)}% utilizado`;

            const remEl = document.getElementById('mnt-kpi-remaining');
            remEl.innerText = mntFormatCurrency(remainingBudget);
            if (remainingBudget < 0) {
                remEl.className = 'text-2xl font-bold text-red-600 dark:text-red-400 mt-1';
            } else if (remainingBudget < (client.initialBudget * 0.15)) {
                remEl.className = 'text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1';
            } else {
                remEl.className = 'text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1';
            }

            const bar = document.getElementById('mnt-kpi-bar');
            bar.style.width = `${Math.min(100, Math.max(0, pctRemaining))}%`;
            bar.className = remainingBudget < 0
                ? 'bg-red-500 h-1.5 rounded-full transition-all'
                : (remainingBudget < (client.initialBudget * 0.15) ? 'bg-amber-500 h-1.5 rounded-full transition-all' : 'bg-emerald-500 h-1.5 rounded-full transition-all');

            document.getElementById('mnt-kpi-hours').innerText = `${totalHours} h`;
            const totalContractedHours = rates.reduce((acc, r) => acc + (parseFloat(r.contractedHours) || 0), 0);
            const remainingContractedHours = totalContractedHours - totalHours;
            document.getElementById('mnt-kpi-hours-remaining').innerText = totalContractedHours > 0
                ? `Restantes: ${remainingContractedHours} h de ${totalContractedHours} h`
                : `Total horas: ${totalHours} h`;

            // Renderizar cajas dinámicas de tarifas en formulario
            mntRenderFormRateInputs();

            // Tabla de desglose de tarifas
            const ratesTbody = document.getElementById('mnt-rates-table-body');
            ratesTbody.innerHTML = '';
            rates.forEach(r => {
                const usedH = hSummary[r.id] || 0;
                const contracted = parseFloat(r.contractedHours) || 0;
                const remH = contracted - usedH;
                const cost = usedH * (parseFloat(r.price) || 0);

                const tr = document.createElement('tr');
                tr.className = 'hover:bg-gray-50 dark:hover:bg-gray-700/40 transition';
                tr.innerHTML = `
                    <td class="px-4 py-3 font-bold text-gray-800 dark:text-gray-100 uppercase">${escapeHtml(r.code)}</td>
                    <td class="px-4 py-3 text-gray-700 dark:text-gray-300">${escapeHtml(r.name)}</td>
                    <td class="px-4 py-3 text-right font-semibold text-gray-800 dark:text-gray-100">${r.price} €/h</td>
                    <td class="px-4 py-3 text-right text-gray-600 dark:text-gray-400">${contracted ? contracted + ' h' : '-'}</td>
                    <td class="px-4 py-3 text-right font-bold text-gray-800 dark:text-gray-100">${usedH} h</td>
                    <td class="px-4 py-3 text-right font-bold ${contracted && remH < 10 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}">${contracted ? remH + ' h' : '-'}</td>
                    <td class="px-4 py-3 text-right font-bold text-gray-900 dark:text-white">${mntFormatCurrency(cost)}</td>
                `;
                ratesTbody.appendChild(tr);
            });

            mntRenderClientsDropdown();
            mntRenderTable();
        }

        function mntRenderClientsDropdown() {
            const select = document.getElementById('mnt-client-selector');
            if (!select) return;
            select.innerHTML = '';
            mntAppState.clients.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.id;
                opt.innerText = c.name;
                opt.selected = (c.id === mntAppState.currentClientId);
                select.appendChild(opt);
            });
        }

        function mntSwitchClient(clientId) {
            mntAppState.currentClientId = clientId;
            resetSuiteListPage('mantenimientoEntries');
            mntSaveState();
            mntResetForm();
            mntUpdateApp();
        }

        function mntPromptNewClient() {
            document.getElementById('mntNewClientName').value = '';
            document.getElementById('mntNewClientBudget').value = '10000';
            document.getElementById('mntNewClientRatesMode').value = 'blank';
            document.getElementById('mntNewClientModal').classList.remove('hidden');
            setTimeout(() => document.getElementById('mntNewClientName').focus(), 50);
        }

        function closeMntNewClientModal() {
            document.getElementById('mntNewClientModal').classList.add('hidden');
        }

        function saveMntNewClientModal(e) {
            e.preventDefault();
            const name = (document.getElementById('mntNewClientName').value || '').trim();
            if (!name) return;
            const budget = parseFloat(document.getElementById('mntNewClientBudget').value) || 0;
            const mode = document.getElementById('mntNewClientRatesMode').value;

            let initialRatesList = [];
            if (mode === 'copy_current') {
                const curr = mntGetCurrentClient();
                initialRatesList = JSON.parse(JSON.stringify(curr.ratesList || MNT_DEFAULT_RATES_LIST));
                initialRatesList.forEach(r => { r.contractedHours = 0; });
            } else if (mode === 'standard_4') {
                initialRatesList = JSON.parse(JSON.stringify(MNT_DEFAULT_RATES_LIST));
                initialRatesList.forEach(r => { r.contractedHours = 0; });
            } else {
                initialRatesList = [
                    { id: 'rate_' + Date.now(), code: 'P1', name: 'Mantenimiento general / Mano de obra', detail: '', price: 25, contractedHours: 0 }
                ];
            }

            const newId = 'client_' + Date.now();
            mntAppState.clients.push({
                id: newId,
                name: name,
                initialBudget: budget,
                ratesList: initialRatesList,
                entries: []
            });
            mntAppState.currentClientId = newId;
            resetSuiteListPage('mantenimientoEntries');
            mntSaveState();
            closeMntNewClientModal();
            mntResetForm();
            mntUpdateApp();
            if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
            showToast('Contrato creado');
            // Abrir directamente el configurador de tarifas para ajustarlas cómodamente
            mntEditContractRates();
        }

        function mntRenameCurrentClient() {
            const client = mntGetCurrentClient();
            if (!client) return;

            const newName = prompt(`Nuevo nombre para el contrato "${client.name}":`, client.name);
            if (newName && newName.trim() && newName.trim() !== client.name) {
                client.name = newName.trim();
                mntSaveState();
                mntUpdateApp();
                if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
                showToast('Contrato renombrado');
            }
        }

        function mntDeleteCurrentClient() {
            const client = mntGetCurrentClient();
            if (!client) return;

            if (mntAppState.clients.length <= 1) {
                suiteAlert('Debe haber al menos un contrato activo en el sistema. Crea uno nuevo antes de borrar este.');
                return;
            }

            const confirmDelete = confirm('¿Estás seguro de que deseas eliminar permanentemente el contrato "' + client.name + '" y todos sus partes asociados?\n\nEsta acción no se puede deshacer.');
            if (!confirmDelete) return;

            mntAppState.clients = mntAppState.clients.filter(c => c.id !== client.id);
            mntAppState.currentClientId = mntAppState.clients[0].id;
            mntSaveState();
            mntUpdateApp();
            if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
            showToast('Contrato eliminado');
        }

        function mntEditInitialBudget() {
            const client = mntGetCurrentClient();
            const newBudget = prompt(`Modificar presupuesto inicial para "${client.name}" (€):`, client.initialBudget);
            if (newBudget !== null && !isNaN(parseFloat(newBudget))) {
                client.initialBudget = parseFloat(newBudget);
                mntSaveState();
                mntUpdateApp();
                if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
                showToast('Presupuesto actualizado');
            }
        }

        function mntRateHasRecordedHours(client, rateId) {
            return (client.entries || []).some(e => {
                const hMap = mntGetEntryHoursMap(e);
                return (parseFloat(hMap[rateId]) || 0) > 0;
            });
        }

        function mntSyncModalDraftFromInputs() {
            const tbody = document.getElementById('mntRatesModalBody');
            if (!tbody) return;
            mntModalRatesDraft.forEach((r, idx) => {
                const codeInp = document.getElementById(`mntRateCode_${idx}`);
                const nameInp = document.getElementById(`mntRateName_${idx}`);
                const priceInp = document.getElementById(`mntRatePrice_${idx}`);
                const hoursInp = document.getElementById(`mntRateHours_${idx}`);
                if (codeInp) r.code = codeInp.value;
                if (nameInp) r.name = nameInp.value;
                if (priceInp) r.price = parseFloat(priceInp.value) || 0;
                if (hoursInp) r.contractedHours = parseFloat(hoursInp.value) || 0;
            });
        }

        function mntRenderRatesModalRows() {
            const client = mntGetCurrentClient();
            const tbody = document.getElementById('mntRatesModalBody');
            if (!tbody || !client) return;

            tbody.innerHTML = mntModalRatesDraft.map((r, idx) => {
                const inUse = mntRateHasRecordedHours(client, r.id);
                const canDelete = mntModalRatesDraft.length > 1 && !inUse;
                return `
                    <tr class="border-b border-gray-100 dark:border-gray-700">
                        <td class="py-2 px-2">
                            <input type="text" id="mntRateCode_${idx}" value="${escapeHtml(r.code || '')}" required placeholder="Ej: P${idx + 1}" class="w-full px-2 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700 text-emerald-700 dark:text-emerald-400 font-black uppercase text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none">
                        </td>
                        <td class="py-2 px-2">
                            <input type="text" id="mntRateName_${idx}" value="${escapeHtml(r.name || '')}" required placeholder="Descripción de la tarifa..." class="w-full px-2.5 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none">
                        </td>
                        <td class="py-2 px-2">
                            <input type="number" step="0.01" min="0" id="mntRatePrice_${idx}" value="${r.price || 0}" required class="w-full px-2.5 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs font-bold text-right focus:ring-1 focus:ring-emerald-500 focus:outline-none">
                        </td>
                        <td class="py-2 px-2">
                            <input type="number" step="0.5" min="0" id="mntRateHours_${idx}" value="${r.contractedHours || 0}" class="w-full px-2.5 py-1.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white text-xs font-bold text-right focus:ring-1 focus:ring-emerald-500 focus:outline-none">
                        </td>
                        <td class="py-2 px-2 text-center">
                            ${canDelete
                                ? `<button type="button" onclick="mntRemoveRateRowInModal(${idx})" class="text-red-500 hover:text-red-700 p-1" title="Eliminar esta tarifa"><i class="fa-solid fa-trash-can"></i></button>`
                                : `<span class="text-gray-300 dark:text-gray-600 p-1 cursor-not-allowed" title="${inUse ? 'No se puede eliminar porque ya tiene horas imputadas en partes' : 'Debe existir al menos 1 tarifa'}"><i class="fa-solid fa-lock text-[11px]"></i></span>`
                            }
                        </td>
                    </tr>
                `;
            }).join('');
        }

        function mntAddRateRowInModal() {
            mntSyncModalDraftFromInputs();
            const nextNum = mntModalRatesDraft.length + 1;
            let candidateCode = 'P' + nextNum;
            const existingCodes = new Set(mntModalRatesDraft.map(r => (r.code || '').toUpperCase()));
            let counter = nextNum;
            while (existingCodes.has(candidateCode.toUpperCase())) {
                counter++;
                candidateCode = 'P' + counter;
            }
            mntModalRatesDraft.push({
                id: 'rate_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                code: candidateCode,
                name: '',
                detail: '',
                price: 30,
                contractedHours: 0
            });
            mntRenderRatesModalRows();
            const lastIdx = mntModalRatesDraft.length - 1;
            setTimeout(() => document.getElementById(`mntRateName_${lastIdx}`)?.focus(), 40);
        }

        function mntRemoveRateRowInModal(idx) {
            mntSyncModalDraftFromInputs();
            if (mntModalRatesDraft.length <= 1) return;
            const r = mntModalRatesDraft[idx];
            if (!confirm(`¿Eliminar la tarifa "${r ? (r.code || r.name) : ''}"?`)) return;
            mntModalRatesDraft.splice(idx, 1);
            mntRenderRatesModalRows();
        }

        function mntEditContractRates() {
            const client = mntGetCurrentClient();
            if (!client) return;
            const titleEl = document.getElementById('mntRatesModalContractName');
            if (titleEl) titleEl.textContent = client.name;
            mntModalRatesDraft = JSON.parse(JSON.stringify(client.ratesList || []));
            mntRenderRatesModalRows();
            document.getElementById('mntRatesModal').classList.remove('hidden');
        }

        function closeMntRatesModal() {
            document.getElementById('mntRatesModal').classList.add('hidden');
        }

        function saveMntRatesModal(e) {
            e.preventDefault();
            const client = mntGetCurrentClient();
            if (!client) return;
            mntSyncModalDraftFromInputs();

            const cleaned = mntModalRatesDraft
                .filter(r => (r.code || '').trim() && (r.name || '').trim())
                .map(r => ({
                    id: r.id,
                    code: r.code.trim().toUpperCase(),
                    name: r.name.trim(),
                    detail: r.detail || '',
                    price: Math.max(0, parseFloat(r.price) || 0),
                    contractedHours: Math.max(0, parseFloat(r.contractedHours) || 0)
                }));

            if (cleaned.length === 0) {
                suiteAlert('Debe haber al menos una tarifa válida con código y descripción.');
                return;
            }

            client.ratesList = cleaned;
            mntSaveState();
            closeMntRatesModal();
            mntUpdateApp();
            if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
            showToast('Tarifas del contrato actualizadas');
        }

        function mntUpdateLiveFormTotal() {
            const client = mntGetCurrentClient();
            const totalEl = document.getElementById('mnt-live-total');
            const hoursEl = document.getElementById('mnt-live-hours');
            const grid = document.getElementById('mnt-form-rates-grid');
            if (!client || !totalEl || !hoursEl || !grid) return;

            let sumH = 0;
            let sumEur = 0;
            const rateMap = new Map((client.ratesList || []).map(r => [r.id, r]));

            grid.querySelectorAll('input[data-rate-id]').forEach(inp => {
                const rId = inp.getAttribute('data-rate-id');
                const h = parseFloat(inp.value) || 0;
                const rateObj = rateMap.get(rId);
                const price = rateObj ? (parseFloat(rateObj.price) || 0) : 0;
                sumH += h;
                sumEur += h * price;
            });

            hoursEl.textContent = sumH;
            totalEl.textContent = mntFormatCurrency(sumEur);
        }

        function mntGetContractAlerts() {
            const state = mntLoadState();
            const alerts = [];
            (state.clients || []).forEach(c => {
                mntNormalizeClient(c);
                let totalUsed = 0;
                const hSum = {};
                (c.ratesList || []).forEach(r => { hSum[r.id] = 0; });

                (c.entries || []).forEach(e => {
                    const hMap = mntGetEntryHoursMap(e);
                    Object.keys(hMap).forEach(rId => {
                        const h = parseFloat(hMap[rId]) || 0;
                        if (hSum[rId] === undefined) hSum[rId] = 0;
                        hSum[rId] += h;
                    });
                    totalUsed += mntComputeEntryCost(c, e);
                });

                const initB = parseFloat(c.initialBudget) || 0;
                const remB = initB - totalUsed;
                if (initB > 0) {
                    const pctRem = (remB / initB) * 100;
                    if (remB < 0) {
                        alerts.push({
                            contractId: c.id,
                            contractName: c.name,
                            severity: 'critical',
                            text: `Presupuesto excedido en ${mntFormatCurrency(Math.abs(remB))} (Consumido: ${mntFormatCurrency(totalUsed)} de ${mntFormatCurrency(initB)})`
                        });
                    } else if (pctRem <= 20) {
                        const pctUsed = (100 - pctRem).toFixed(1);
                        alerts.push({
                            contractId: c.id,
                            contractName: c.name,
                            severity: 'warning',
                            text: `Consumo al ${pctUsed}% (Queda ${pctRem.toFixed(1)}% de bolsa: ${mntFormatCurrency(remB)})`
                        });
                    }
                }

                (c.ratesList || []).forEach(r => {
                    const contracted = parseFloat(r.contractedHours) || 0;
                    const used = hSum[r.id] || 0;
                    if (contracted > 0 && used > contracted) {
                        alerts.push({
                            contractId: c.id,
                            contractName: c.name,
                            severity: 'critical',
                            text: `Tarifa ${r.code} (${r.name}) ha superado las horas contratadas (${used} h de ${contracted} h)`
                        });
                    }
                });
            });
            return alerts;
        }

        function mntOpenContractFromAlert(contractId) {
            mntAppState = mntLoadState();
            mntAppState.currentClientId = contractId;
            mntSaveState();
            switchTab('mantenimiento');
        }

        function mntFormatEntryHoursBadges(client, entry) {
            const hMap = mntGetEntryHoursMap(entry);
            const parts = [];
            const knownIds = new Set();
            (client.ratesList || []).forEach(r => {
                knownIds.add(r.id);
                const h = parseFloat(hMap[r.id]) || 0;
                if (h > 0) {
                    parts.push(`<span class="inline-block px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-700 font-bold text-[10px]">${escapeHtml(r.code)}: ${h}h</span>`);
                }
            });
            // Por si algún parte conserva horas de una tarifa antigua
            Object.keys(hMap).forEach(k => {
                if (!knownIds.has(k) && (parseFloat(hMap[k]) || 0) > 0) {
                    parts.push(`<span class="inline-block px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 font-bold text-[10px]">${escapeHtml(k.toUpperCase())}: ${hMap[k]}h</span>`);
                }
            });
            return parts.length > 0 ? `<div class="flex flex-wrap gap-1">${parts.join('')}</div>` : '<span class="text-gray-400">-</span>';
        }

        function mntFormatEntryHoursPlain(client, entry) {
            const hMap = mntGetEntryHoursMap(entry);
            const parts = [];
            const knownIds = new Set();
            (client.ratesList || []).forEach(r => {
                knownIds.add(r.id);
                const h = parseFloat(hMap[r.id]) || 0;
                if (h > 0) parts.push(`${r.code}: ${h}h`);
            });
            Object.keys(hMap).forEach(k => {
                if (!knownIds.has(k) && (parseFloat(hMap[k]) || 0) > 0) {
                    parts.push(`${k.toUpperCase()}: ${hMap[k]}h`);
                }
            });
            return parts.length > 0 ? parts.join(' · ') : '-';
        }

        function mntPrintSummaryReport() {
            const client = mntGetCurrentClient();
            if (!client) return;
            const rates = client.ratesList || [];
            const entries = client.entries || [];
            const search = (document.getElementById('mnt-table-search')?.value || '').toLowerCase();
            const filtered = mntGetFilteredSortedEntries(client);
            const dfSt = suiteDateFilterState.mantenimientoEntries || {};
            const dateRangeLabel = (dfSt.dateFrom || dfSt.dateTo) ? `${dfSt.dateFrom || 'inicio'} a ${dfSt.dateTo || 'hoy'}` : '';

            let totalUsedAll = 0;
            const hSummaryAll = {};
            rates.forEach(r => { hSummaryAll[r.id] = 0; });
            entries.forEach(e => {
                const hMap = mntGetEntryHoursMap(e);
                Object.keys(hMap).forEach(rId => {
                    if (hSummaryAll[rId] === undefined) hSummaryAll[rId] = 0;
                    hSummaryAll[rId] += (parseFloat(hMap[rId]) || 0);
                });
                totalUsedAll += mntComputeEntryCost(client, e);
            });
            const remainingBudget = client.initialBudget - totalUsedAll;

            const ratesRowsHtml = rates.map(r => {
                const usedH = hSummaryAll[r.id] || 0;
                const contracted = parseFloat(r.contractedHours) || 0;
                const remH = contracted - usedH;
                const cost = usedH * (parseFloat(r.price) || 0);
                return `
                    <tr>
                        <td class="border border-slate-400 px-2 py-1 font-bold uppercase">${escapeHtml(r.code)}</td>
                        <td class="border border-slate-400 px-2 py-1">${escapeHtml(r.name)}</td>
                        <td class="border border-slate-400 px-2 py-1 text-right">${r.price} €/h</td>
                        <td class="border border-slate-400 px-2 py-1 text-right">${contracted ? contracted + ' h' : '-'}</td>
                        <td class="border border-slate-400 px-2 py-1 text-right font-bold">${usedH} h</td>
                        <td class="border border-slate-400 px-2 py-1 text-right">${contracted ? remH + ' h' : '-'}</td>
                        <td class="border border-slate-400 px-2 py-1 text-right font-bold">${mntFormatCurrency(cost)}</td>
                    </tr>
                `;
            }).join('');

            let filteredSumEur = 0;
            const entriesRowsHtml = filtered.map(e => {
                const rowTotal = mntComputeEntryCost(client, e);
                filteredSumEur += rowTotal;
                return `
                    <tr>
                        <td class="border border-slate-300 px-2 py-1 whitespace-nowrap">${escapeHtml(e.date)}</td>
                        <td class="border border-slate-300 px-2 py-1">
                            <div class="font-semibold">${escapeHtml(e.concept)}</div>
                            ${e.workerNames ? `<div class="text-[9px] text-slate-600">${e.workers ? e.workers + ' pers. · ' : ''}${escapeHtml(e.workerNames)}</div>` : ''}
                        </td>
                        <td class="border border-slate-300 px-2 py-1 whitespace-nowrap font-semibold">${escapeHtml(mntFormatEntryHoursPlain(client, e))}</td>
                        <td class="border border-slate-300 px-2 py-1 text-right font-bold whitespace-nowrap">${mntFormatCurrency(rowTotal)}</td>
                    </tr>
                `;
            }).join('');

            const reportEl = document.getElementById('mnt-printable-report');
            if (!reportEl) return;
            const todayStr = new Date().toLocaleDateString('es-ES');
            reportEl.innerHTML = `
                <div class="border-b-2 border-slate-900 pb-2 mb-3 flex justify-between items-end">
                    <div>
                        <div class="text-[10px] font-bold uppercase text-emerald-800 tracking-wider">Sol i Vent Paisajes S.L.</div>
                        <h1 class="text-base font-black uppercase text-slate-900">Informe de Estado y Trabajos de Mantenimiento</h1>
                        <div class="text-xs font-bold text-slate-700 mt-0.5">${escapeHtml(client.name)}</div>
                    </div>
                    <div class="text-right text-[10px] text-slate-600">
                        <div>Fecha emisión: <strong>${todayStr}</strong></div>
                        ${search ? `<div>Filtro texto: <strong>"${escapeHtml(search)}"</strong></div>` : ''}
                        ${dateRangeLabel ? `<div>Intervalo fechas: <strong>${escapeHtml(dateRangeLabel)}</strong></div>` : ''}
                    </div>
                </div>

                <div class="grid grid-cols-3 gap-2 mb-3 text-xs">
                    <div class="border border-slate-400 p-2 rounded">
                        <span class="text-[9px] uppercase font-bold text-slate-500 block">Presupuesto Inicial</span>
                        <span class="text-sm font-black text-slate-900">${mntFormatCurrency(client.initialBudget)}</span>
                    </div>
                    <div class="border border-slate-400 p-2 rounded">
                        <span class="text-[9px] uppercase font-bold text-slate-500 block">Total Consumido</span>
                        <span class="text-sm font-black text-amber-700">${mntFormatCurrency(totalUsedAll)}</span>
                    </div>
                    <div class="border border-slate-400 p-2 rounded">
                        <span class="text-[9px] uppercase font-bold text-slate-500 block">Presupuesto Restante</span>
                        <span class="text-sm font-black ${remainingBudget < 0 ? 'text-red-700' : 'text-emerald-800'}">${mntFormatCurrency(remainingBudget)}</span>
                    </div>
                </div>

                <div class="mb-3">
                    <h3 class="text-[10px] font-bold uppercase text-slate-800 mb-1">Desglose por Tarifas (Global del Contrato):</h3>
                    <table class="w-full border-collapse border border-slate-400 text-[10px]">
                        <thead>
                            <tr class="bg-slate-100">
                                <th class="border border-slate-400 px-2 py-1 text-left">Tarifa</th>
                                <th class="border border-slate-400 px-2 py-1 text-left">Concepto</th>
                                <th class="border border-slate-400 px-2 py-1 text-right">Precio</th>
                                <th class="border border-slate-400 px-2 py-1 text-right">Contratadas</th>
                                <th class="border border-slate-400 px-2 py-1 text-right">Utilizadas</th>
                                <th class="border border-slate-400 px-2 py-1 text-right">Restantes</th>
                                <th class="border border-slate-400 px-2 py-1 text-right">Importe</th>
                            </tr>
                        </thead>
                        <tbody>${ratesRowsHtml}</tbody>
                    </table>
                </div>

                <div>
                    <h3 class="text-[10px] font-bold uppercase text-slate-800 mb-1">Histórico de Trabajos Realizados (${filtered.length} partes):</h3>
                    <table class="w-full border-collapse border border-slate-300 text-[10px]">
                        <thead>
                            <tr class="bg-slate-100">
                                <th class="border border-slate-300 px-2 py-1 text-left">Fecha</th>
                                <th class="border border-slate-300 px-2 py-1 text-left">Concepto / Operarios</th>
                                <th class="border border-slate-300 px-2 py-1 text-left">Desglose Horas</th>
                                <th class="border border-slate-300 px-2 py-1 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${entriesRowsHtml || '<tr><td colspan="4" class="border border-slate-300 px-2 py-3 text-center text-slate-400">Sin registros</td></tr>'}
                            <tr class="bg-slate-100 font-bold">
                                <td colspan="3" class="border border-slate-300 px-2 py-1 text-right uppercase">Total listado (${filtered.length} partes):</td>
                                <td class="border border-slate-300 px-2 py-1 text-right">${mntFormatCurrency(filteredSumEur)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            `;

            document.body.classList.add('printing-maint-report');
            const cleanup = () => {
                document.body.classList.remove('printing-maint-report');
                window.removeEventListener('afterprint', cleanup);
            };
            window.addEventListener('afterprint', cleanup);
            setTimeout(() => {
                window.print();
                setTimeout(cleanup, 1000);
            }, 80);
        }

        function mntRenderTable() {
            const client = mntGetCurrentClient();
            const tbody = document.getElementById('mnt-entries-table-body');
            const footerEl = document.getElementById('mnt-entries-pagination-footer');
            const countBadge = document.getElementById('mnt-entries-count-badge');
            if (!tbody) return;
            tbody.innerHTML = '';
            const filtered = mntGetFilteredSortedEntries(client);

            if (countBadge) countBadge.textContent = filtered.length;

            if (filtered.length === 0) {
                if (footerEl) footerEl.innerHTML = '';
                tbody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-gray-400">No hay partes registrados con ese criterio</td></tr>`;
                return;
            }

            const pageInfo = paginateSuiteList('mantenimientoEntries', filtered);
            if (footerEl) {
                footerEl.innerHTML = buildSuitePaginationFooterHtml('mantenimientoEntries', pageInfo, 'partes');
            }

            pageInfo.visibleItems.forEach((e) => {
                const tr = document.createElement('tr');
                tr.className = 'hover:bg-gray-50 dark:hover:bg-gray-700/40 transition border-b border-gray-100 dark:border-gray-700';
                const rowCost = mntComputeEntryCost(client, e);
                tr.innerHTML = `
                    <td class="px-3 py-2 text-gray-700 dark:text-gray-300 whitespace-nowrap font-medium">${escapeHtml(typeof formatDateES === "function" ? formatDateES(e.date) : e.date)}</td>
                    <td class="px-3 py-2 text-gray-800 dark:text-gray-100">
                        <p class="font-medium line-clamp-2" title="${escapeHtml(e.concept)}">${escapeHtml(e.concept)}</p>
                        <p class="text-[10px] text-gray-500 dark:text-gray-400">${e.workers ? e.workers + ' pers. - ' : ''}${escapeHtml(e.workerNames || '')}</p>
                    </td>
                    <td class="px-3 py-2">${mntFormatEntryHoursBadges(client, e)}</td>
                    <td class="px-3 py-2 text-right font-bold text-gray-900 dark:text-white whitespace-nowrap">${mntFormatCurrency(rowCost)}</td>
                    <td class="px-2 py-2 text-center whitespace-nowrap">
                        <button type="button" onclick="mntDuplicateEntry('${escapeJs(e.id)}')" class="text-gray-500 hover:text-brand-600 p-1" title="Duplicar parte con fecha de hoy"><i class="fa-regular fa-clone"></i></button>
                        <button type="button" onclick="mntEditEntry('${escapeJs(e.id)}')" class="text-gray-500 hover:text-emerald-600 p-1 ml-1" title="Editar"><i class="fa-solid fa-pen"></i></button>
                        <button type="button" onclick="mntDeleteEntry('${escapeJs(e.id)}')" class="text-gray-500 hover:text-red-600 p-1 ml-1" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
                    </td>
                `;
                tbody.appendChild(tr);
            });
        }

        function mntSaveEntry(e) {
            e.preventDefault();
            const client = mntGetCurrentClient();
            const id = document.getElementById('mnt-entry-id').value;
            const date = document.getElementById('mnt-form-date').value;
            const concept = document.getElementById('mnt-form-concept').value;
            const workers = parseInt(document.getElementById('mnt-form-workers').value, 10) || 1;
            const workerNames = document.getElementById('mnt-form-worker-names').value;

            const hoursByRate = {};
            let total = 0;
            const rateMap = new Map((client.ratesList || []).map(r => [r.id, r]));
            const grid = document.getElementById('mnt-form-rates-grid');
            if (grid) {
                grid.querySelectorAll('input[data-rate-id]').forEach(inp => {
                    const rId = inp.getAttribute('data-rate-id');
                    const h = parseFloat(inp.value) || 0;
                    if (h > 0) {
                        hoursByRate[rId] = h;
                        const rObj = rateMap.get(rId);
                        total += h * (rObj ? (parseFloat(rObj.price) || 0) : 0);
                    }
                });
            }

            if (!client.entries) client.entries = [];

            if (id) {
                const index = client.entries.findIndex(it => it.id === id);
                if (index !== -1) {
                    client.entries[index] = { id, date, concept, workers, workerNames, hoursByRate, total };
                }
            } else {
                client.entries.unshift({
                    id: 'ent_' + Date.now(),
                    date,
                    concept,
                    workers,
                    workerNames,
                    hoursByRate,
                    total
                });
            }

            mntSaveState();
            mntResetForm();
            mntUpdateApp();
            if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
            if (typeof renderHomeModules === 'function') renderHomeModules();
            const postUsed = (client.entries || []).reduce((acc, item) => acc + mntComputeEntryCost(client, item), 0);
            const postInit = parseFloat(client.initialBudget) || 0;
            const postPct = postInit > 0 ? (postUsed / postInit) * 100 : 0;
            if (postPct >= 95) {
                showToast(`⚠️ ${client.name} al ${postPct.toFixed(0)}% de bolsa (${mntFormatCurrency(postInit - postUsed)} disp.)`);
            } else if (postPct >= 80) {
                showToast(`Aviso: ${client.name} supera el 80% de bolsa (${postPct.toFixed(0)}%)`);
            } else {
                showToast(id ? 'Parte actualizado' : 'Parte registrado');
            }
        }

        function mntEditEntry(id) {
            const client = mntGetCurrentClient();
            const entry = (client.entries || []).find(it => it.id === id);
            if (!entry) return;

            document.getElementById('mnt-entry-id').value = entry.id;
            document.getElementById('mnt-form-date').value = entry.date;
            document.getElementById('mnt-form-concept').value = entry.concept;
            document.getElementById('mnt-form-workers').value = entry.workers || 1;
            document.getElementById('mnt-form-worker-names').value = entry.workerNames || '';

            const hMap = mntGetEntryHoursMap(entry);
            mntRenderFormRateInputs(hMap);

            document.getElementById('mnt-btn-save').innerHTML = '<i class="fa-solid fa-check"></i> Actualizar Parte';
            mntUpdateLiveFormTotal();
        }

        function mntDeleteEntry(id) {
            if (!confirm('¿Deseas eliminar este registro de parte?')) return;
            const client = mntGetCurrentClient();
            client.entries = (client.entries || []).filter(it => it.id !== id);
            mntSaveState();
            mntUpdateApp();
            if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
            showToast('Parte eliminado');
        }

        function mntResetForm() {
            document.getElementById('mnt-work-form').reset();
            document.getElementById('mnt-entry-id').value = '';
            document.getElementById('mnt-form-date').value = new Date().toISOString().split('T')[0];
            document.getElementById('mnt-btn-save').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Guardar Parte';
            mntRenderFormRateInputs({});
        }

        function mntExportBackupJSON() {
            const dataStr = JSON.stringify(mntAppState, null, 2);
            const blob = new Blob([dataStr], { type: 'application/json;charset=utf-8;' });
            const now = new Date().toISOString().split('T')[0];
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `Copia_Seguridad_Mantenimiento_${now}.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(link.href);
            showToast('Respaldo de mantenimiento descargado');
        }

        function mntTriggerImportJSON() {
            const inp = document.getElementById('mnt-import-file-input');
            inp.value = '';
            inp.click();
        }

        function mntHandleFileImport(event) {
            const file = event.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = function(e) {
                try {
                    const importedData = JSON.parse(e.target.result);
                    if (!importedData.clients || !Array.isArray(importedData.clients) || importedData.clients.length === 0) {
                        suiteAlert('El archivo seleccionado no tiene el formato válido de copia de seguridad.');
                        return;
                    }

                    const mode = confirm(
                        '¿Deseas REEMPLAZAR todos tus datos actuales de mantenimiento por los del archivo?\n\n' +
                        '• Pulsa ACEPTAR para sobreescribir completamente con el archivo.\n' +
                        '• Pulsa CANCELAR para combinar (añadir los contratos del archivo sin borrar los tuyos).'
                    );

                    if (mode) {
                        mntAppState = importedData;
                    } else {
                        importedData.clients.forEach(importedClient => {
                            const existingIndex = mntAppState.clients.findIndex(c => c.id === importedClient.id);
                            if (existingIndex !== -1) {
                                mntAppState.clients[existingIndex] = importedClient;
                            } else {
                                mntAppState.clients.push(importedClient);
                            }
                        });
                        if (importedData.currentClientId) {
                            mntAppState.currentClientId = importedData.currentClientId;
                        }
                    }

                    mntAppState.clients.forEach(mntNormalizeClient);
                    mntSaveState();
                    mntUpdateApp();
                    if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
                    showToast('Datos de mantenimiento importados con éxito');
                } catch (err) {
                    console.error(err);
                    suiteAlert('Error al leer el archivo JSON: ' + err.message);
                }
            };
            reader.readAsText(file);
        }

        function mntExportCSV() {
            const client = mntGetCurrentClient();
            const rates = client.ratesList || [];
            const rateHeaders = rates.map(r => `${r.code}(h)`).join(';');
            let csv = `﻿Fecha;Concepto;Trabajadores;Operarios;${rateHeaders};Total(Euros)
`;
            (client.entries || []).forEach(e => {
                const hMap = mntGetEntryHoursMap(e);
                const rateVals = rates.map(r => parseFloat(hMap[r.id]) || 0).join(';');
                const rowCost = mntComputeEntryCost(client, e);
                csv += `"${e.date}";"${(e.concept || '').replace(/"/g, '""')}";"${e.workers || 1}";"${(e.workerNames || '').replace(/"/g, '""')}";${rateVals};${rowCost}
`;
            });
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `Partes_${client.name.replace(/\s+/g, '_')}.csv`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(link.href);
            showToast('CSV exportado');
        }

        async function buildMntSummaryPdfAttachment(client, filteredEntries, totalUsedAll, remainingBudget, totalHoursAll) {
            if (typeof PDFLib === 'undefined') return null;
            const { PDFDocument, rgb, StandardFonts } = PDFLib;
            const pdfDoc = await PDFDocument.create();
            const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
            const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

            const toWinAnsi = (str) => String(str || '').replace(/€/g, 'EUR').replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
            const rates = client.ratesList || [];
            const allEntries = client.entries || [];
            const search = (document.getElementById('mnt-table-search')?.value || '').trim();
            const dfSt = suiteDateFilterState.mantenimientoEntries || {};
            const dateRangeLabel = (dfSt.dateFrom || dfSt.dateTo) ? `${dfSt.dateFrom || 'inicio'} a ${dfSt.dateTo || 'hoy'}` : '';

            const hSummaryAll = {};
            rates.forEach(r => { hSummaryAll[r.id] = 0; });
            allEntries.forEach(e => {
                const hMap = mntGetEntryHoursMap(e);
                Object.keys(hMap).forEach(rId => {
                    if (hSummaryAll[rId] === undefined) hSummaryAll[rId] = 0;
                    hSummaryAll[rId] += (parseFloat(hMap[rId]) || 0);
                });
            });

            let page = pdfDoc.addPage([595.28, 841.89]);
            const margin = 40;
            let y = 795;

            page.drawRectangle({ x: margin, y: y - 8, width: 515, height: 34, color: rgb(0.02, 0.37, 0.27) });
            page.drawText(toWinAnsi('SOL I VENT PAISAJES S.L. · INFORME BOLSA DE MANTENIMIENTO'), { x: margin + 12, y: y + 6, size: 11, font: fontBold, color: rgb(1, 1, 1) });
            y -= 28;

            page.drawText(toWinAnsi(`Contrato / Cliente: ${client.name}`), { x: margin, y, size: 11, font: fontBold, color: rgb(0.1, 0.15, 0.2) });
            y -= 15;
            const metaParts = [
                `Fecha emisión: ${new Date().toLocaleDateString('es-ES')}`,
                `Partes listados: ${filteredEntries.length}`
            ];
            if (search) metaParts.push(`Filtro: "${search}"`);
            if (dateRangeLabel) metaParts.push(`Intervalo: ${dateRangeLabel}`);
            page.drawText(toWinAnsi(metaParts.join('   |   ')), { x: margin, y, size: 8, font: fontReg, color: rgb(0.4, 0.45, 0.5) });
            y -= 18;

            page.drawRectangle({ x: margin, y: y - 32, width: 515, height: 38, color: rgb(0.95, 0.98, 0.96), borderColor: rgb(0.7, 0.85, 0.78), borderWidth: 0.8 });
            page.drawText(toWinAnsi(`Presupuesto Inicial: ${mntFormatCurrency(client.initialBudget)}`), { x: margin + 10, y: y - 10, size: 8.8, font: fontBold, color: rgb(0.1, 0.15, 0.2) });
            page.drawText(toWinAnsi(`Consumido: ${mntFormatCurrency(totalUsedAll)} (${totalHoursAll} h)`), { x: margin + 185, y: y - 10, size: 8.8, font: fontBold, color: rgb(0.7, 0.35, 0.05) });
            page.drawText(toWinAnsi(`Restante: ${mntFormatCurrency(remainingBudget)}`), { x: margin + 375, y: y - 10, size: 8.8, font: fontBold, color: remainingBudget < 0 ? rgb(0.75, 0.1, 0.1) : rgb(0.02, 0.45, 0.32) });
            y -= 48;

            if (rates.length > 0) {
                page.drawText(toWinAnsi('DESGLOSE POR TARIFAS (GLOBAL DEL CONTRATO):'), { x: margin, y, size: 8, font: fontBold, color: rgb(0.2, 0.25, 0.3) });
                y -= 13;
                page.drawRectangle({ x: margin, y: y - 4, width: 515, height: 16, color: rgb(0.9, 0.93, 0.95) });
                page.drawText('Tarifa', { x: margin + 6, y: y + 1, size: 7.5, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                page.drawText('Concepto', { x: margin + 62, y: y + 1, size: 7.5, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                page.drawText('Precio', { x: margin + 255, y: y + 1, size: 7.5, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                page.drawText('Contrat.', { x: margin + 315, y: y + 1, size: 7.5, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                page.drawText('Utiliz.', { x: margin + 368, y: y + 1, size: 7.5, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                page.drawText('Restant.', { x: margin + 415, y: y + 1, size: 7.5, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                page.drawText('Importe', { x: margin + 462, y: y + 1, size: 7.5, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                y -= 16;

                rates.forEach((r, idx) => {
                    if (y < 70) {
                        page = pdfDoc.addPage([595.28, 841.89]);
                        y = 795;
                    }
                    if (idx % 2 === 1) {
                        page.drawRectangle({ x: margin, y: y - 4, width: 515, height: 15, color: rgb(0.98, 0.98, 0.99) });
                    }
                    const usedH = hSummaryAll[r.id] || 0;
                    const contracted = parseFloat(r.contractedHours) || 0;
                    const remH = contracted - usedH;
                    const cost = usedH * (parseFloat(r.price) || 0);
                    page.drawText(toWinAnsi(String(r.code || '').toUpperCase().slice(0, 10)), { x: margin + 6, y: y, size: 7.5, font: fontBold, color: rgb(0.1, 0.15, 0.2) });
                    page.drawText(toWinAnsi(String(r.name || '').slice(0, 38)), { x: margin + 62, y: y, size: 7.5, font: fontReg, color: rgb(0.1, 0.1, 0.1) });
                    page.drawText(toWinAnsi(`${r.price} EUR/h`), { x: margin + 255, y: y, size: 7.5, font: fontReg, color: rgb(0.2, 0.2, 0.2) });
                    page.drawText(toWinAnsi(contracted ? `${contracted} h` : '-'), { x: margin + 315, y: y, size: 7.5, font: fontReg, color: rgb(0.2, 0.2, 0.2) });
                    page.drawText(toWinAnsi(`${usedH} h`), { x: margin + 368, y: y, size: 7.5, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
                    page.drawText(toWinAnsi(contracted ? `${remH} h` : '-'), { x: margin + 415, y: y, size: 7.5, font: fontReg, color: rgb(0.2, 0.2, 0.2) });
                    page.drawText(toWinAnsi(mntFormatCurrency(cost)), { x: margin + 462, y: y, size: 7.5, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
                    y -= 15;
                });
                y -= 10;
            }

            if (y < 90) {
                page = pdfDoc.addPage([595.28, 841.89]);
                y = 795;
            }

            page.drawText(toWinAnsi(`HISTÓRICO DE TRABAJOS REALIZADOS (${filteredEntries.length} PARTES):`), { x: margin, y, size: 8, font: fontBold, color: rgb(0.2, 0.25, 0.3) });
            y -= 13;

            const drawEntriesHeader = () => {
                page.drawRectangle({ x: margin, y: y - 4, width: 515, height: 17, color: rgb(0.9, 0.93, 0.95) });
                page.drawText('Fecha', { x: margin + 6, y: y + 1, size: 7.8, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                page.drawText('Concepto / Operarios', { x: margin + 68, y: y + 1, size: 7.8, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                page.drawText('Desglose Horas', { x: margin + 335, y: y + 1, size: 7.8, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                page.drawText('Total', { x: margin + 462, y: y + 1, size: 7.8, font: fontBold, color: rgb(0.15, 0.2, 0.25) });
                y -= 17;
            };
            drawEntriesHeader();

            let filteredSumEur = 0;
            filteredEntries.forEach((e, idx) => {
                const cost = mntComputeEntryCost(client, e);
                filteredSumEur += cost;
                const fullDesc = toWinAnsi(`${e.concept || ''}${e.workerNames ? ' (' + (e.workers ? e.workers + ' pers. · ' : '') + e.workerNames + ')' : ''}`);
                const descLines = wrapPdfTextLines(fullDesc, fontReg, 7.5, 258);
                const hrsText = toWinAnsi(mntFormatEntryHoursPlain(client, e));
                const hrsLines = wrapPdfTextLines(hrsText, fontReg, 7.5, 118);
                const lineCount = Math.max(1, descLines.length, hrsLines.length);
                const rowH = Math.max(16, lineCount * 10 + 6);

                if (y - rowH < 52) {
                    page = pdfDoc.addPage([595.28, 841.89]);
                    y = 795;
                    drawEntriesHeader();
                }
                if (idx % 2 === 1) {
                    page.drawRectangle({ x: margin, y: y - rowH + 12, width: 515, height: rowH, color: rgb(0.98, 0.98, 0.99) });
                }

                page.drawText(toWinAnsi(e.date || ''), { x: margin + 6, y: y + 1, size: 7.5, font: fontReg, color: rgb(0.2, 0.2, 0.2) });
                descLines.forEach((ln, lIdx) => {
                    page.drawText(ln, { x: margin + 68, y: y + 1 - (lIdx * 10), size: 7.5, font: lIdx === 0 ? fontBold : fontReg, color: rgb(0.1, 0.1, 0.1) });
                });
                hrsLines.forEach((ln, lIdx) => {
                    page.drawText(ln, { x: margin + 335, y: y + 1 - (lIdx * 10), size: 7.5, font: fontReg, color: rgb(0.2, 0.2, 0.2) });
                });
                page.drawText(toWinAnsi(mntFormatCurrency(cost)), { x: margin + 462, y: y + 1, size: 7.5, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
                y -= rowH;
            });

            if (y < 60) {
                page = pdfDoc.addPage([595.28, 841.89]);
                y = 795;
            }
            page.drawRectangle({ x: margin, y: y - 5, width: 515, height: 18, color: rgb(0.92, 0.95, 0.93) });
            page.drawText(toWinAnsi(`TOTAL LISTADO (${filteredEntries.length} PARTES):`), { x: margin + 275, y: y + 1, size: 8, font: fontBold, color: rgb(0.1, 0.15, 0.2) });
            page.drawText(toWinAnsi(mntFormatCurrency(filteredSumEur)), { x: margin + 462, y: y + 1, size: 8, font: fontBold, color: rgb(0.02, 0.37, 0.27) });

            const bytes = await pdfDoc.save();
            const safeClient = (client.name || 'Contrato').replace(/[^a-zA-Z0-9_-]/g, '_');
            return {
                name: `Informe_Mantenimiento_${safeClient}_${new Date().toISOString().slice(0, 10)}.pdf`,
                mimeType: 'application/pdf',
                bytes,
                base64: arrayBufferToBase64(bytes.buffer)
            };
        }

        async function mntSaveSummaryReportPdf() {
            const client = mntGetCurrentClient();
            if (!client) return;
            try {
                const entries = client.entries || [];
                const totalUsed = entries.reduce((acc, e) => acc + mntComputeEntryCost(client, e), 0);
                const remaining = client.initialBudget - totalUsed;
                const totalHours = entries.reduce((acc, e) => {
                    const hMap = mntGetEntryHoursMap(e);
                    return acc + Object.values(hMap).reduce((s, v) => s + (parseFloat(v) || 0), 0);
                }, 0);
                const filtered = mntGetFilteredSortedEntries(client);
                const pdfData = await buildMntSummaryPdfAttachment(client, filtered, totalUsed, remaining, totalHours);
                if (!pdfData || !pdfData.bytes) {
                    showToast('No se pudo generar el archivo PDF');
                    return;
                }
                const blob = new Blob([pdfData.bytes], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = pdfData.name;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 4000);
                showToast('Informe PDF guardado en Descargas');
            } catch (err) {
                console.error(err);
                showToast('Error al guardar el informe en PDF');
            }
        }

        async function mntSendSummaryByMail() {
            const client = mntGetCurrentClient();
            if (!client) return;
            const totalUsed = (client.entries || []).reduce((acc, e) => acc + mntComputeEntryCost(client, e), 0);
            const remaining = client.initialBudget - totalUsed;
            const totalHours = (client.entries || []).reduce((acc, e) => {
                const hMap = mntGetEntryHoursMap(e);
                return acc + Object.values(hMap).reduce((s, v) => s + (parseFloat(v) || 0), 0);
            }, 0);
            const filtered = mntGetFilteredSortedEntries(client);
            const body = 'Hola,\n\n' +
                'Te adjunto el informe PDF actualizado y te resumo el estado del contrato "' + client.name + '":\n\n' +
                '• Presupuesto inicial: ' + mntFormatCurrency(client.initialBudget) + '\n' +
                '• Total consumido: ' + mntFormatCurrency(totalUsed) + ' (' + totalHours + ' horas registradas)\n' +
                '• Presupuesto restante: ' + mntFormatCurrency(remaining) + '\n\n' +
                'Un saludo,\nSol i Vent Paisajes S.L.';

            if (typeof openSuiteMailCompose === 'function') {
                const attachments = [];
                try {
                    const pdfAtt = await buildMntSummaryPdfAttachment(client, filtered, totalUsed, remaining, totalHours);
                    if (pdfAtt) attachments.push(pdfAtt);
                } catch (err) {
                    console.warn('No se pudo adjuntar el PDF automático:', err);
                }
                openSuiteMailCompose({
                    subject: `Estado bolsa de horas - ${client.name}`,
                    body,
                    attachments
                });
            } else {
                window.location.href = `mailto:?subject=${encodeURIComponent('Estado bolsa de horas - ' + client.name)}&body=${encodeURIComponent(body)}`;
            }
        }

        function mntPrintControlSheet() {
            const client = mntGetCurrentClient();
            const sheetEl = document.getElementById('mnt-printable-sheet');
            if (!client || !sheetEl) return;

            const rates = client.ratesList || [];
            const compactMode = rates.length > 5;
            const rowPadClass = compactMode ? 'py-1' : 'py-2';
            const obsHeightClass = rates.length > 6 ? 'h-24' : (rates.length > 4 ? 'h-32' : 'h-44');

            const rowsHtml = rates.map(r => `
                <tr>
                    <td class="border border-slate-800 px-2 ${rowPadClass} text-center font-bold text-xs uppercase">${escapeHtml(r.code)}</td>
                    <td class="border border-slate-800 px-3 ${rowPadClass}">
                        <span class="font-bold block text-xs">${escapeHtml(r.name)}</span>
                        ${r.detail ? `<span class="text-slate-600 text-[10px] block leading-tight">${escapeHtml(r.detail)}</span>` : ''}
                    </td>
                    <td class="border border-slate-800 px-2 ${rowPadClass} text-center text-sm font-bold"></td>
                </tr>
            `).join('');

            sheetEl.innerHTML = `
                <div class="border-b-2 border-slate-900 pb-2 mb-3">
                    <div class="flex justify-between items-start gap-2">
                        <div class="flex-1">
                            <h1 class="text-base font-black uppercase tracking-tight text-slate-900 leading-tight">
                                HOJA DE CONTROL INTERNO DE HORAS<br>POR TIPO DE TRABAJO REALIZADO
                            </h1>
                            <p class="text-[10px] text-slate-600 italic mt-0.5">Anexo interno para grapar al albarán original del cliente</p>
                        </div>
                        <div class="text-right">
                            <span class="inline-block border-2 border-slate-900 px-2.5 py-1 font-bold text-xs uppercase">
                                ${escapeHtml(client.name)}
                            </span>
                        </div>
                    </div>
                </div>

                <div class="border border-slate-400 p-2 mb-3 text-xs grid grid-cols-3 gap-3">
                    <div>
                        <span class="font-bold text-[10px] uppercase text-slate-700 block">FECHA:</span>
                        <div class="mt-1 text-slate-900 font-semibold border-b border-slate-300 h-5"></div>
                    </div>
                    <div>
                        <span class="font-bold text-[10px] uppercase text-slate-700 block">Nº TRABAJADORES:</span>
                        <div class="mt-1 text-slate-900 font-semibold border-b border-slate-300 h-5"></div>
                    </div>
                    <div>
                        <span class="font-bold text-[10px] uppercase text-slate-700 block">OPERARIOS PARTICIPANTES:</span>
                        <div class="mt-1 text-slate-900 font-semibold border-b border-slate-300 h-5"></div>
                    </div>
                </div>

                <div class="mb-3">
                    <h3 class="text-[11px] font-bold uppercase tracking-wider text-slate-800 mb-1">Desglose de horas según trabajo realizado:</h3>
                    <table class="w-full border-collapse border border-slate-800 text-[11px]">
                        <thead>
                            <tr class="bg-slate-100 border-b border-slate-800">
                                <th class="border border-slate-800 px-2 py-1.5 text-center w-16 font-bold uppercase">CÓDIGO</th>
                                <th class="border border-slate-800 px-3 py-1.5 text-left font-bold uppercase">TIPO DE TRABAJO / ACTIVIDAD</th>
                                <th class="border border-slate-800 px-2 py-1.5 text-center w-32 font-bold uppercase">HORAS TRABAJADAS</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml}
                            <tr class="bg-slate-50 border-t-2 border-slate-900 font-bold">
                                <td colspan="2" class="border border-slate-800 px-3 py-1 text-right text-[11px] uppercase tracking-wide">
                                    Total horas registradas:
                                </td>
                                <td class="border border-slate-800 px-2 py-1 text-center text-sm"></td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div class="mb-3">
                    <span class="font-bold text-[10px] uppercase tracking-wider text-slate-800 block mb-0.5">Observaciones:</span>
                    <div class="border border-slate-400 ${obsHeightClass} w-full rounded p-2"></div>
                </div>

                <div class="flex justify-end pt-2">
                    <div class="text-center w-60">
                        <div class="border-b border-slate-800 h-12 mb-1"></div>
                        <p class="text-[10px] font-bold uppercase text-slate-800 tracking-wider">Firma Operario / Cuadrilla</p>
                    </div>
                </div>
            `;

            document.body.classList.add('printing-maint-sheet');
            const cleanup = () => {
                document.body.classList.remove('printing-maint-sheet');
                window.removeEventListener('afterprint', cleanup);
            };
            window.addEventListener('afterprint', cleanup);
            setTimeout(() => {
                window.print();
                setTimeout(cleanup, 1000);
            }, 80);
        }


        // =========================================================================
