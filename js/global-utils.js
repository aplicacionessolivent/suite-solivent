// BUSCADOR GLOBAL INSTANTÁNEO (CTRL + K)
        // =========================================================================
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                openGlobalSearchModal();
            } else if (e.key === 'Escape') {
                const gs = document.getElementById('globalSearchModal');
                if (gs && !gs.classList.contains('hidden')) closeGlobalSearchModal();
            }
        });

        let globalSearchModuleFilter = 'ALL';

        function setGlobalSearchModuleFilter(modKey) {
            globalSearchModuleFilter = modKey || 'ALL';
            document.querySelectorAll('.gs-filter-pill').forEach(btn => {
                const isActive = btn.getAttribute('data-gs-filter') === globalSearchModuleFilter;
                btn.className = isActive
                    ? 'gs-filter-pill px-2.5 py-1 rounded-full font-bold bg-brand-600 text-white transition'
                    : 'gs-filter-pill px-2.5 py-1 rounded-full font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 transition';
            });
            runGlobalSuiteSearch();
            document.getElementById('globalSearchInput')?.focus();
        }

        function buildSearchSnippetPreview(text, queryLower, maxLen = 115) {
            const raw = String(text || '').replace(/\s+/g, ' ').trim();
            if (!raw) return '';
            const idx = raw.toLowerCase().indexOf(queryLower);
            if (idx === -1) return escapeHtml(raw.slice(0, maxLen)) + (raw.length > maxLen ? '…' : '');
            const start = Math.max(0, idx - 32);
            const end = Math.min(raw.length, idx + queryLower.length + 65);
            const prefix = start > 0 ? '…' : '';
            const suffix = end < raw.length ? '…' : '';
            const before = escapeHtml(raw.slice(start, idx));
            const match = escapeHtml(raw.slice(idx, idx + queryLower.length));
            const after = escapeHtml(raw.slice(idx + queryLower.length, end));
            return `${prefix}${before}<mark class="bg-amber-200/90 dark:bg-amber-700/70 text-gray-900 dark:text-white px-0.5 rounded">${match}</mark>${after}${suffix}`;
        }

        function openGlobalSearchModal() {
            const modal = document.getElementById('globalSearchModal');
            const inp = document.getElementById('globalSearchInput');
            if (!modal || !inp) return;
            modal.classList.remove('hidden');
            inp.value = '';
            setGlobalSearchModuleFilter('ALL');
            setTimeout(() => inp.focus(), 40);
        }

        function closeGlobalSearchModal() {
            const modal = document.getElementById('globalSearchModal');
            if (modal) modal.classList.add('hidden');
        }

        function navigateFromGlobalSearch(tabKey, subAction = null, payload = '') {
            closeGlobalSearchModal();
            switchTab(tabKey);
            setTimeout(() => {
                if (subAction === 'contact_search') {
                    const el = document.getElementById('contactSearch');
                    if (el) { el.value = payload; resetSuiteListPage('contacts'); renderContacts(); }
                } else if (subAction === 'platform_search') {
                    const el = document.getElementById('platformSearch');
                    if (el) { el.value = payload; renderPlatforms(); }
                } else if (subAction === 'platform_edit') {
                    const el = document.getElementById('platformSearch');
                    if (el) { el.value = ''; renderPlatforms(); }
                    if (typeof editPlatform === 'function') editPlatform(payload);
                } else if (subAction === 'expedition_search') {
                    const el = document.getElementById('expeditionSearchInput');
                    if (el) { el.value = payload; onExpeditionSearchInput(); }
                } else if (subAction === 'note_edit') {
                    if (typeof editNote === 'function') editNote(payload);
                } else if (subAction === 'arbor_edit') {
                    if (typeof openArborParteModal === 'function') openArborParteModal(payload);
                } else if (subAction === 'maq_cat') {
                    switchMaqSubTool('cat_maq');
                    if (payload && typeof editMaqCatalogItem === 'function') editMaqCatalogItem(payload);
                } else if (subAction === 'mnt_contract') {
                    mntSwitchClient(payload);
                } else if (subAction === 'project_detail') {
                    if (typeof openProjectDetailModal === 'function') {
                        if (typeof getCurrentPrjSession === 'function' && getCurrentPrjSession()) {
                            openProjectDetailModal(payload);
                        } else {
                            showToast('Inicia sesión en Proyectos para abrir el expediente');
                        }
                    }
                } else if (subAction === 'factura_compra_view') {
                    if (typeof openFacturaPdfViewer === 'function') {
                        openFacturaPdfViewer(payload);
                    }
                }
            }, 60);
        }

        function runGlobalSuiteSearch() {
            const q = (document.getElementById('globalSearchInput')?.value || '').toLowerCase().trim();
            const container = document.getElementById('globalSearchResults');
            if (!container) return;

            if (!q) {
                container.innerHTML = `
                    <div class="text-center py-8 text-gray-400">
                        Escribe cualquier término para buscar simultáneamente en <strong>Facturas de Compra, Proyectos (e Histórico), Plataformas (y Notas/Operativa), Contactos, Expediciones, Notas, ArborSystems, Maquinaria y Mantenimiento</strong>.
                    </div>
                `;
                return;
            }

            const modFilter = globalSearchModuleFilter || 'ALL';
            const canSeeMod = (mk) => (typeof isModuleAllowedForActiveUser === 'function') ? isModuleAllowedForActiveUser(mk) : true;
            const sections = [];

            // 1. Gestión de Proyectos e Histórico
            if (canSeeMod('proyectos') && (modFilter === 'ALL' || modFilter === 'proyectos')) {
                const allProjects = typeof getProjectsList === 'function' ? getProjectsList() : [];
                const prjMatches = [];
                allProjects.forEach(p => {
                    const parcelsText = Array.isArray(p.parcels) ? p.parcels.map(pa => `${pa.label || ''} ${pa.address || ''}`).join(' ') : '';
                    const baseHit = [p.code, p.title, p.client, p.type, p.status, p.lead, p.participants, p.description, parcelsText]
                        .some(v => v && String(v).toLowerCase().includes(q));
                    const matchedNote = Array.isArray(p.timeline)
                        ? p.timeline.find(ev => [ev.text, ev.kind, ev.author, ev.milestoneLabel].some(v => v && String(v).toLowerCase().includes(q)))
                        : null;
                    const matchedDoc = Array.isArray(p.documents)
                        ? p.documents.find(d => [d.name, d.author].some(v => v && String(v).toLowerCase().includes(q)))
                        : null;
                    if (baseHit || matchedNote || matchedDoc) {
                        prjMatches.push({ p, matchedNote, matchedDoc });
                    }
                });

                if (prjMatches.length > 0) {
                    const shown = prjMatches.slice(0, 6);
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-blue-600 dark:text-blue-400 flex items-center gap-1.5"><i class="fa-solid fa-diagram-project"></i> Proyectos, Histórico y Documentos (${prjMatches.length})</div>
                            ${shown.map(({ p, matchedNote, matchedDoc }) => `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0 flex-1">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">
                                            <span class="font-mono text-brand-600 dark:text-brand-400">[${escapeHtml(p.code)}]</span> ${escapeHtml(p.title)}
                                            <span class="ml-1.5 px-1.5 py-0.5 rounded bg-gray-200/80 dark:bg-gray-600 text-[10px] font-semibold text-gray-700 dark:text-gray-200">${escapeHtml(p.status || '')}</span>
                                        </div>
                                        <div class="text-[11px] text-gray-500 truncate">${p.client ? escapeHtml(p.client) + ' · ' : ''}${escapeHtml(p.type || '')}</div>
                                        ${matchedDoc ? `<div class="mt-1 text-[11px] text-amber-900 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-900/30 px-2 py-1 rounded border border-amber-200 dark:border-amber-700 truncate"><i class="fa-solid fa-file-lines text-amber-600 mr-1"></i>Archivo: ${buildSearchSnippetPreview(matchedDoc.name, q)}</div>` : ''}
                                        ${matchedNote ? `<div class="mt-1 text-[11px] text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-800/80 px-2 py-1 rounded border border-gray-200/80 dark:border-gray-600/80 truncate"><i class="fa-solid fa-clock-rotate-left text-brand-500 mr-1"></i>${buildSearchSnippetPreview(matchedNote.text, q)}</div>` : (!matchedDoc && p.description && p.description.toLowerCase().includes(q) ? `<div class="mt-1 text-[11px] text-gray-600 dark:text-gray-300 truncate">${buildSearchSnippetPreview(p.description, q)}</div>` : '')}
                                    </div>
                                    <button type="button" onclick="navigateFromGlobalSearch('proyectos', 'project_detail', '${escapeJs(p.id)}')" class="px-2.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold text-[10px] flex-shrink-0">Abrir Proyecto</button>
                                </div>
                            `).join('')}
                        </div>
                    `);
                }
            }

            // 2. Plataformas y Notas/Operativa
            if (canSeeMod('platforms') && (modFilter === 'ALL' || modFilter === 'platforms')) {
                const allPlatforms = typeof getPlatforms === 'function' ? getPlatforms() : [];
                const platforms = allPlatforms.filter(p =>
                    [p.name, p.user, p.group, p.notes, p.url].some(v => v && String(v).toLowerCase().includes(q))
                );
                if (platforms.length > 0) {
                    const shown = platforms.slice(0, 6);
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5"><i class="fa-solid fa-key"></i> Plataformas y Operativa (${platforms.length})</div>
                            ${shown.map(p => {
                                const noteHit = p.notes && p.notes.toLowerCase().includes(q);
                                return `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0 flex-1">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">${escapeHtml(p.name)} <span class="text-[10px] text-gray-400">(${escapeHtml(p.group || 'General')})</span></div>
                                        <div class="text-[11px] text-gray-500 font-mono truncate">${escapeHtml(p.user || p.url || '')}</div>
                                        ${p.notes ? `<div class="mt-1 text-[11px] ${noteHit ? 'text-amber-900 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-900/30 border-amber-200 dark:border-amber-700' : 'text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-800/80 border-gray-200/80 dark:border-gray-600/80'} px-2 py-1 rounded border truncate"><i class="fa-regular fa-note-sticky text-amber-500 mr-1"></i>${buildSearchSnippetPreview(p.notes, q)}</div>` : ''}
                                    </div>
                                    <div class="flex items-center gap-1.5 flex-shrink-0">
                                        ${p.pass ? `<button type="button" onclick="copyPlatformPassById('${escapeJs(p.id)}')" class="px-2 py-1 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg font-bold text-[10px]" title="Copiar contraseña">Clave</button>` : ''}
                                        <button type="button" onclick="navigateFromGlobalSearch('platforms', 'platform_edit', '${escapeJs(p.id)}')" class="px-2 py-1 bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 rounded-lg font-bold text-[10px]" title="Abrir ficha completa">Ficha</button>
                                        <button type="button" onclick="navigateFromGlobalSearch('platforms', 'platform_search', '${escapeJs(p.name)}')" class="px-2.5 py-1 bg-brand-600 text-white rounded-lg font-bold text-[10px]">Ir</button>
                                    </div>
                                </div>
                            `;}).join('')}
                        </div>
                    `);
                }
            }

            // 3. Contactos
            if (canSeeMod('contacts') && (modFilter === 'ALL' || modFilter === 'contacts')) {
                const contacts = (typeof getContacts === 'function' ? getContacts() : []).filter(c =>
                    [c.name, c.company, c.phone, c.phone2, c.email, c.address, c.notes].some(v => v && String(v).toLowerCase().includes(q))
                );
                if (contacts.length > 0) {
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-brand-600 flex items-center gap-1.5"><i class="fa-solid fa-address-book"></i> Agenda de Contactos (${contacts.length})</div>
                            ${contacts.slice(0, 5).map(c => `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">${escapeHtml(c.name)} ${c.company ? `<span class="text-gray-400 font-normal">· ${escapeHtml(c.company)}</span>` : ''}</div>
                                        <div class="text-[11px] text-gray-500">${escapeHtml(c.phone || '')} ${c.email ? '· ' + escapeHtml(c.email) : ''}</div>
                                    </div>
                                    <div class="flex items-center gap-1.5 flex-shrink-0">
                                        ${c.phone ? `<button type="button" onclick="copyText('${escapeJs(c.phone)}', 'Teléfono copiado')" class="px-2 py-1 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg font-bold text-[10px]">Copiar Tlf</button>` : ''}
                                        <button type="button" onclick="navigateFromGlobalSearch('contacts', 'contact_search', '${escapeJs(c.name)}')" class="px-2.5 py-1 bg-brand-600 text-white rounded-lg font-bold text-[10px]">Abrir</button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    `);
                }
            }

            // 4. Expediciones
            if (canSeeMod('convert') && (modFilter === 'ALL' || modFilter === 'convert')) {
                const exps = (typeof getExpeditionHistory === 'function' ? getExpeditionHistory() : []).filter(e =>
                    [e.docNum, e.clientName, e.transport, e.bultos, e.observaciones].some(v => v && String(v).toLowerCase().includes(q))
                );
                if (exps.length > 0) {
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-amber-600 flex items-center gap-1.5"><i class="fa-solid fa-truck-fast"></i> Expediciones y Albaranes (${exps.length})</div>
                            ${exps.slice(0, 5).map(e => `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">Alb. ${escapeHtml(e.docNum)} · ${escapeHtml(e.clientName)}</div>
                                        <div class="text-[11px] text-gray-500">${escapeHtml(e.date)} · ${escapeHtml(e.transport)} (${escapeHtml(e.bultos || '')})</div>
                                    </div>
                                    <button type="button" onclick="navigateFromGlobalSearch('convert', 'expedition_search', '${escapeJs(e.docNum)}')" class="px-2.5 py-1 bg-brand-600 text-white rounded-lg font-bold text-[10px] flex-shrink-0">Ver</button>
                                </div>
                            `).join('')}
                        </div>
                    `);
                }
            }

            // 5. Partes ArborSystems
            if (canSeeMod('arbor') && (modFilter === 'ALL' || modFilter === 'arbor')) {
                const arbors = (typeof getArborPartes === 'function' ? getArborPartes() : []).filter(p =>
                    [p.numParte, p.cliente, p.equipo, p.tecnico, p.descRep].some(v => v && String(v).toLowerCase().includes(q))
                );
                if (arbors.length > 0) {
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-emerald-600 flex items-center gap-1.5"><i class="fa-solid fa-syringe"></i> Reparaciones ArborSystems (${arbors.length})</div>
                            ${arbors.slice(0, 5).map(p => `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">Parte ${escapeHtml(p.numParte)} · ${escapeHtml(p.cliente)}</div>
                                        <div class="text-[11px] text-gray-500 truncate">${escapeHtml(p.equipo || '')}</div>
                                    </div>
                                    <button type="button" onclick="navigateFromGlobalSearch('arbor', 'arbor_edit', '${escapeJs(p.id)}')" class="px-2.5 py-1 bg-brand-600 text-white rounded-lg font-bold text-[10px] flex-shrink-0">Abrir Parte</button>
                                </div>
                            `).join('')}
                        </div>
                    `);
                }
            }

            // 6. Maquinaria y Vehículos
            if (canSeeMod('maquinaria') && (modFilter === 'ALL' || modFilter === 'maquinaria')) {
                const maqs = (typeof getMaqCatalog === 'function' ? getMaqCatalog() : []).filter(m =>
                    [m.code, m.name, m.notes].some(v => v && String(v).toLowerCase().includes(q))
                );
                if (maqs.length > 0) {
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-orange-600 flex items-center gap-1.5"><i class="fa-solid fa-tractor"></i> Maquinaria y Vehículos (${maqs.length})</div>
                            ${maqs.slice(0, 5).map(m => `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">[${escapeHtml(m.code)}] ${escapeHtml(m.name)}</div>
                                        <div class="text-[11px] text-gray-500 truncate">${m.itvDate ? 'ITV: ' + m.itvDate + ' ' : ''}${m.insuranceDate ? '· Seguro: ' + m.insuranceDate : ''}</div>
                                    </div>
                                    <button type="button" onclick="navigateFromGlobalSearch('maquinaria', 'maq_cat', '${escapeJs(m.id)}')" class="px-2.5 py-1 bg-brand-600 text-white rounded-lg font-bold text-[10px] flex-shrink-0">Ver Ficha</button>
                                </div>
                            `).join('')}
                        </div>
                    `);
                }
            }

            // 7. Control de Horas de Mantenimiento
            if (canSeeMod('mantenimiento') && (modFilter === 'ALL' || modFilter === 'mantenimiento')) {
                const mntState = typeof mntLoadState === 'function' ? mntLoadState() : { clients: [] };
                const mntMatches = [];
                (mntState.clients || []).forEach(c => {
                    if (c.name && c.name.toLowerCase().includes(q)) {
                        mntMatches.push({ clientId: c.id, title: c.name, sub: `Contrato · Presupuesto: ${mntFormatCurrency(c.initialBudget)}` });
                    }
                    (c.entries || []).forEach(e => {
                        if ([e.concept, e.workerNames, e.date].some(v => v && String(v).toLowerCase().includes(q))) {
                            mntMatches.push({ clientId: c.id, title: `${c.name} (${e.date})`, sub: e.concept });
                        }
                    });
                });
                if (mntMatches.length > 0) {
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-emerald-700 flex items-center gap-1.5"><i class="fa-solid fa-tree"></i> Horas de Mantenimiento (${mntMatches.length})</div>
                            ${mntMatches.slice(0, 5).map(item => `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">${escapeHtml(item.title)}</div>
                                        <div class="text-[11px] text-gray-500 truncate">${escapeHtml(item.sub)}</div>
                                    </div>
                                    <button type="button" onclick="navigateFromGlobalSearch('mantenimiento', 'mnt_contract', '${escapeJs(item.clientId)}')" class="px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-bold text-[10px] flex-shrink-0">Abrir Bolsa</button>
                                </div>
                            `).join('')}
                        </div>
                    `);
                }
            }

            // 7B. Facturas de Compra
            if (canSeeMod('facturas_compra') && (modFilter === 'ALL' || modFilter === 'facturas_compra')) {
                const fcs = (typeof getFacturasCompraList === 'function' ? getFacturasCompraList() : []).filter(inv =>
                    [inv.title, inv.pdfFileName, inv.notes, inv.uploadDate].some(v => v && String(v).toLowerCase().includes(q))
                );
                if (fcs.length > 0) {
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-rose-600 dark:text-rose-400 flex items-center gap-1.5"><i class="fa-solid fa-file-invoice-dollar"></i> Facturas de Compra (${fcs.length})</div>
                            ${fcs.slice(0, 5).map(inv => `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">${escapeHtml(inv.title || inv.pdfFileName || 'Factura PDF')}</div>
                                        <div class="text-[11px] text-gray-500 truncate">${escapeHtml(inv.pdfFileName || '')} · ${escapeHtml(inv.uploadDate || '')}</div>
                                    </div>
                                    <button type="button" onclick="navigateFromGlobalSearch('facturas_compra', 'factura_compra_view', '${escapeJs(inv.id)}')" class="px-2.5 py-1 bg-brand-600 text-white rounded-lg font-bold text-[10px] flex-shrink-0">Ver PDF</button>
                                </div>
                            `).join('')}
                        </div>
                    `);
                }
            }

            // 8. Notas y Avisos
            if (canSeeMod('notes') && (modFilter === 'ALL' || modFilter === 'notes')) {
                const notes = (typeof getNotes === 'function' ? getNotes() : []).filter(n =>
                    [n.title, n.content].some(v => v && String(v).toLowerCase().includes(q))
                );
                if (notes.length > 0) {
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-purple-600 flex items-center gap-1.5"><i class="fa-solid fa-calendar-check"></i> Notas y Recordatorios (${notes.length})</div>
                            ${notes.slice(0, 5).map(n => `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">${escapeHtml(n.title)}</div>
                                        <div class="text-[11px] text-gray-500 truncate">${escapeHtml(n.content || '')}</div>
                                    </div>
                                    <button type="button" onclick="navigateFromGlobalSearch('notes', 'note_edit', '${escapeJs(n.id)}')" class="px-2.5 py-1 bg-brand-600 text-white rounded-lg font-bold text-[10px] flex-shrink-0">Editar Nota</button>
                                </div>
                            `).join('')}
                        </div>
                    `);
                }
            }

            // 9. Accesos directos y Carpetas contenedoras personalizadas (v48)
            if (typeof flattenAllHomeCustomItems === 'function' && (modFilter === 'ALL' || modFilter === 'home_custom')) {
                const customMatches = flattenAllHomeCustomItems().filter(({ item, folderPath }) =>
                    [item.label, item.sub, item.url, folderPath].some(v => v && String(v).toLowerCase().includes(q))
                );
                if (customMatches.length > 0) {
                    sections.push(`
                        <div class="space-y-1.5">
                            <div class="text-[11px] font-bold uppercase text-amber-600 dark:text-amber-400 flex items-center gap-1.5"><i class="fa-solid fa-link"></i> Accesos Directos y Carpetas (${customMatches.length})</div>
                            ${customMatches.slice(0, 6).map(({ item, folderPath }) => {
                                const isFolder = item.type === 'folder';
                                const isWeb = !isFolder && typeof isWebUrl === 'function' && isWebUrl(item.url);
                                const actionJs = isFolder
                                    ? `closeGlobalSearchModal(); goToHome(); openHomeFolderViewerModal('${escapeJs(item.key)}');`
                                    : `closeGlobalSearchModal(); triggerCustomTargetAction('${escapeJs(item.url)}', '${escapeJs(item.label)}');`;
                                return `
                                <div class="flex items-center justify-between gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600">
                                    <div class="min-w-0 flex-1">
                                        <div class="font-bold text-gray-900 dark:text-white truncate">${escapeHtml(item.label)} ${folderPath ? `<span class="text-[10px] font-normal text-gray-400">· en ${escapeHtml(folderPath)}</span>` : ''}</div>
                                        <div class="text-[11px] text-gray-500 font-mono truncate">${escapeHtml(isFolder ? 'Carpeta contenedora' : (item.url || item.sub || ''))}</div>
                                    </div>
                                    <button type="button" onclick="${actionJs}" class="px-2.5 py-1 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold text-[10px] flex-shrink-0">${isFolder ? 'Abrir carpeta' : (isWeb ? 'Abrir web' : 'Copiar ruta')}</button>
                                </div>`;
                            }).join('')}
                        </div>
                    `);
                }
            }

            container.innerHTML = sections.length > 0
                ? sections.join('')
                : `<div class="text-center py-8 text-gray-400">No se han encontrado coincidencias para <strong>"${escapeHtml(q)}"</strong>${modFilter !== 'ALL' ? ' en este filtro de módulo' : ' en ningún módulo'}.</div>`;
        }

        // =========================================================================
        // PUENTES DIRECTOS DESDE CORREO CORPORATIVO A MÓDULOS DE GESTIÓN
        // =========================================================================
        async function fetchGmailAttachmentAsFile(msgId, attachmentId, fileName, mimeType) {
            const data = await gmailApiFetch(`/messages/${msgId}/attachments/${encodeURIComponent(attachmentId)}`);
            let b64 = (data.data || '').replace(/-/g, '+').replace(/_/g, '/');
            while (b64.length % 4) b64 += '=';
            const byteChars = atob(b64);
            const byteArr = new Uint8Array(byteChars.length);
            for (let i = 0; i < byteChars.length; i++) byteArr[i] = byteChars.charCodeAt(i);
            return new File([byteArr], fileName || 'documento.pdf', { type: mimeType || 'application/pdf' });
        }

        const ALBARAN_BRIDGE_CHANNEL_NAME = 'solivent_albaran_bridge_v1';
        let _albaranBridgeChannel = null;
        try {
            if (typeof BroadcastChannel !== 'undefined') {
                _albaranBridgeChannel = new BroadcastChannel(ALBARAN_BRIDGE_CHANNEL_NAME);
            }
        } catch (e) {}

        async function saveIncomingAlbaranBridgeBatchToIDB(batchId, serializedFiles) {
            const db = await openPartesDB();
            return new Promise((resolve, reject) => {
                const tx = db.transaction('files', 'readwrite');
                tx.objectStore('files').put({
                    key: 'incoming_albaran_batch_' + batchId,
                    files: serializedFiles,
                    createdAt: Date.now()
                });
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => reject(tx.error);
            });
        }

        async function consumeIncomingAlbaranBridgeBatchFromIDB(batchId) {
            try {
                const db = await openPartesDB();
                const record = await new Promise(resolve => {
                    const tx = db.transaction('files', 'readonly');
                    const req = tx.objectStore('files').get('incoming_albaran_batch_' + batchId);
                    req.onsuccess = () => resolve(req.result || null);
                    req.onerror = () => resolve(null);
                });
                if (!record || !Array.isArray(record.files) || record.files.length === 0) return false;

                const delTx = db.transaction('files', 'readwrite');
                delTx.objectStore('files').delete('incoming_albaran_batch_' + batchId);

                const reconstructedFiles = record.files.map(item => new File([item.buffer], item.name || 'presupuesto.pdf', { type: item.type || 'application/pdf' }));
                if (activeTabKey !== 'convert') switchTab('convert');
                if (typeof procesarAlbaranes === 'function') {
                    await procesarAlbaranes(reconstructedFiles);
                    showToast(`${reconstructedFiles.length} presupuesto(s) recibidos desde Correo`);
                }
                return true;
            } catch (err) {
                console.error('Error leyendo lote entrante de albaranes:', err);
                return false;
            }
        }

        if (_albaranBridgeChannel) {
            _albaranBridgeChannel.onmessage = async (ev) => {
                if (ev && ev.data && ev.data.type === 'NEW_ALBARAN_BATCH' && ev.data.batchId && activeTabKey === 'convert') {
                    await consumeIncomingAlbaranBridgeBatchFromIDB(ev.data.batchId);
                }
            };
        }

        async function dispatchPdfFilesToNewAlbaranTab(filesArray) {
            if (!filesArray || filesArray.length === 0) return;
            const serialized = [];
            for (const f of filesArray) {
                const buf = await f.arrayBuffer();
                serialized.push({ name: f.name, type: f.type || 'application/pdf', buffer: buf });
            }
            const batchId = 'alb_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
            await saveIncomingAlbaranBridgeBatchToIDB(batchId, serialized);

            // Si ya hay una pestaña de Convertir a Albarán abierta, le notificamos; además abrimos/reutilizamos pestaña sin robar el foco del correo
            if (_albaranBridgeChannel) {
                _albaranBridgeChannel.postMessage({ type: 'NEW_ALBARAN_BATCH', batchId });
            }

            const targetUrl = new URL(window.location.href);
            targetUrl.searchParams.set('tab', 'convert');
            targetUrl.searchParams.set('albaranBatch', batchId);
            const popup = window.open(targetUrl.toString(), 'solivent_convert_albaran_tab');
            try { window.focus(); } catch (e) {}
            if (!popup) {
                suiteAlert('Tu navegador ha bloqueado la apertura de la pestaña nueva. Permite las ventanas emergentes para esta página.');
            } else {
                showToast(`${filesArray.length} PDF(s) enviados a "Convertir a Albarán" en otra pestaña`);
            }
        }

        async function routeAllMessagePdfsToAlbaran(msgId) {
            if (!activeMailThreadData || !Array.isArray(activeMailThreadData.messages)) return;
            const msg = activeMailThreadData.messages.find(m => m.id === msgId);
            if (!msg || !Array.isArray(msg.attachments)) return;

            const pdfAtts = msg.attachments.filter(a => (a.mimeType && a.mimeType.toLowerCase().includes('pdf')) || (a.name && a.name.toLowerCase().endsWith('.pdf')));
            if (pdfAtts.length === 0) return;

            showToast(`Descargando ${pdfAtts.length} PDF(s) del correo para Albarán...`);
            try {
                const files = [];
                for (const att of pdfAtts) {
                    const f = await fetchGmailAttachmentAsFile(msg.id, att.attachmentId, att.name, 'application/pdf');
                    files.push(f);
                }
                await dispatchPdfFilesToNewAlbaranTab(files);
            } catch (err) {
                console.error(err);
                showToast('Error al transferir los PDFs: ' + err.message);
            }
        }

        async function routeMailPdfAttachment(msgId, attachmentId, fileName, targetModule) {
            showToast(`Cargando "${fileName}"...`);
            try {
                const file = await fetchGmailAttachmentAsFile(msgId, attachmentId, fileName, 'application/pdf');
                if (targetModule === 'albaran') {
                    await dispatchPdfFilesToNewAlbaranTab([file]);
                } else if (targetModule === 'arbor') {
                    switchTab('arbor');
                    switchArborSubTool('arbor');
                    if (typeof handleArborPresupUpload === 'function') await handleArborPresupUpload([file]);
                } else if (targetModule === 'editpdf') {
                    switchTab('merge');
                    switchPdfSubTool('edit');
                    if (typeof handleEditPdfFileSelected === 'function') await handleEditPdfFileSelected(file);
                }
            } catch (err) {
                console.error(err);
                showToast('Error al transferir el adjunto: ' + err.message);
            }
        }

        function saveMailSenderToContacts(msgId) {
            if (!activeMailThreadData || !Array.isArray(activeMailThreadData.messages)) return;
            const msg = activeMailThreadData.messages.find(m => m.id === msgId) || activeMailThreadData.messages[0];
            if (!msg) return;

            const fromRaw = msg.from || '';
            const emailMatch = fromRaw.match(/<([^>]+)>/);
            const email = emailMatch ? emailMatch[1].trim() : fromRaw.trim();
            const name = emailMatch ? fromRaw.replace(/<[^>]+>/, '').replace(/"/g, '').trim() : email.split('@')[0];
            const phoneMatch = (msg.bodyPlain || '').match(/(?:\+34[\s.-]?)?[6789]\d{2}[\s.-]?\d{2,3}[\s.-]?\d{2,3}/);

            openMailQuickContactSaveModal({
                email: email || '',
                name: name || '',
                phone: phoneMatch ? phoneMatch[0].trim() : ''
            });
        }

        function createNoteFromMailMessage(msgId) {
            if (!activeMailThreadData || !Array.isArray(activeMailThreadData.messages)) return;
            const msg = activeMailThreadData.messages.find(m => m.id === msgId) || activeMailThreadData.messages[0];
            if (!msg) return;

            switchTab('notes');
            openNoteModal();
            setTimeout(() => {
                document.getElementById('noteTitle').value = `Correo: ${msg.subject || '(Sin asunto)'}`;
                const snippet = (msg.bodyPlain || '').trim().slice(0, 350);
                document.getElementById('noteContent').value = `De: ${msg.from}

${snippet}`;
                const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
                tomorrow.setHours(9, 0, 0, 0);
                const localIso = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                document.getElementById('noteDateTime').value = localIso;
            }, 60);
        }

        // =========================================================================
        // RESUMEN Y ESTADÍSTICAS DEL MES EN PANEL DIARIO
        // =========================================================================
        function toggleHomeMonthlyStats() {
            const body = document.getElementById('homeMonthlyStatsBody');
            const chev = document.getElementById('homeMonthlyStatsChevron');
            const picker = document.getElementById('homeStatsMonthPicker');
            if (!body) return;
            const willShow = body.classList.contains('hidden');
            body.classList.toggle('hidden', !willShow);
            if (chev) chev.classList.toggle('rotate-180', willShow);
            if (willShow) {
                if (picker && !picker.value) {
                    const now = new Date();
                    picker.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                }
                renderHomeMonthlyStats();
            }
        }

        function renderHomeMonthlyStats() {
            const grid = document.getElementById('homeMonthlyStatsGrid');
            const picker = document.getElementById('homeStatsMonthPicker');
            const badge = document.getElementById('homeMonthlyStatsPeriodBadge');
            if (!grid) return;

            const now = new Date();
            const ym = (picker && picker.value) ? picker.value : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            const [yearStr, monthStr] = ym.split('-');
            const targetYear = parseInt(yearStr, 10);
            const targetMonth = parseInt(monthStr, 10); // 1..12

            if (badge) badge.textContent = `${monthStr}/${yearStr}`;

            // 1. Expediciones del mes (formato fecha DD/MM/YYYY)
            const exps = (typeof getExpeditionHistory === 'function' ? getExpeditionHistory() : []).filter(e => {
                if (!e.date) return false;
                const p = e.date.split('/');
                return p.length === 3 && parseInt(p[1], 10) === targetMonth && parseInt(p[2], 10) === targetYear;
            });
            const byAgency = {};
            exps.forEach(e => {
                const ag = e.transport || 'Otros';
                byAgency[ag] = (byAgency[ag] || 0) + 1;
            });
            const agencyLines = Object.keys(byAgency).length > 0
                ? Object.entries(byAgency).map(([k, v]) => `<span class="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-brand-700 dark:text-brand-300 font-bold text-[11px]">${escapeHtml(k)}: ${v}</span>`).join(' ')
                : '<span class="text-gray-400 text-[11px]">Sin expediciones este mes</span>';

            // 2. Reparaciones ArborSystems (Global abiertas vs cerradas)
            const arbors = typeof getArborPartes === 'function' ? getArborPartes() : [];
            const arborClosed = arbors.filter(p => Boolean(p.tecnico || p.fechaRep || p.descRep)).length;
            const arborOpen = arbors.length - arborClosed;

            // 3. Horas e importe de mantenimiento imputados en el mes (formato fecha YYYY-MM-DD)
            const mntState = typeof mntLoadState === 'function' ? mntLoadState() : { clients: [] };
            let mntTotalMonthEur = 0;
            let mntTotalMonthH = 0;
            const mntPerContract = [];
            (mntState.clients || []).forEach(c => {
                mntNormalizeClient(c);
                let cEur = 0;
                let cH = 0;
                (c.entries || []).forEach(e => {
                    if (e.date && e.date.startsWith(ym)) {
                        cEur += mntComputeEntryCost(c, e);
                        const hMap = mntGetEntryHoursMap(e);
                        cH += Object.values(hMap).reduce((s, v) => s + (parseFloat(v) || 0), 0);
                    }
                });
                mntTotalMonthEur += cEur;
                mntTotalMonthH += cH;
                if (cH > 0 || cEur > 0) {
                    mntPerContract.push(`<div class="flex justify-between text-[11px]"><span class="truncate pr-2 text-gray-600 dark:text-gray-300">${escapeHtml(c.name)}</span><span class="font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">${cH} h · ${mntFormatCurrency(cEur)}</span></div>`);
                }
            });

            grid.innerHTML = `
                <div class="p-4 rounded-xl bg-gray-50 dark:bg-gray-700/40 border border-gray-200 dark:border-gray-600 space-y-2">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-gray-600 dark:text-gray-300 uppercase">Expediciones del Mes</span>
                        <span class="text-xl font-black text-brand-600 dark:text-brand-400">${exps.length}</span>
                    </div>
                    <div class="flex flex-wrap gap-1 pt-1">${agencyLines}</div>
                </div>

                <div class="p-4 rounded-xl bg-gray-50 dark:bg-gray-700/40 border border-gray-200 dark:border-gray-600 space-y-2">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-gray-600 dark:text-gray-300 uppercase">Taller ArborSystems</span>
                        <span class="text-xl font-black text-gray-900 dark:text-white">${arbors.length}</span>
                    </div>
                    <div class="flex flex-wrap gap-2 pt-1 text-[11px] font-bold">
                        <span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800">Pendientes: ${arborOpen}</span>
                        <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Reparados: ${arborClosed}</span>
                    </div>
                </div>

                <div class="p-4 rounded-xl bg-gray-50 dark:bg-gray-700/40 border border-gray-200 dark:border-gray-600 space-y-2">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-gray-600 dark:text-gray-300 uppercase">Mantenimiento (${monthStr}/${yearStr})</span>
                        <span class="text-base font-black text-emerald-700 dark:text-emerald-400">${mntTotalMonthH} h · ${mntFormatCurrency(mntTotalMonthEur)}</span>
                    </div>
                    <div class="space-y-1 pt-1">
                        ${mntPerContract.length > 0 ? mntPerContract.join('') : '<span class="text-gray-400 text-[11px]">Sin horas registradas en este mes</span>'}
                    </div>
                </div>
            `;
        }


        // =========================================================================
        // MOTOR UNIFICADO DE ORDENACIÓN Y FILTRADO POR INTERVALO DE FECHAS
        // =========================================================================
        const suiteDateFilterState = {
            expeditions: { sortOrder: 'desc', preset: 'all', dateFrom: '', dateTo: '' },
            notes: { sortOrder: 'desc', preset: 'all', dateFrom: '', dateTo: '' },
            arborPartes: { sortOrder: 'desc', preset: 'all', dateFrom: '', dateTo: '' },
            maqPartes: { sortOrder: 'desc', preset: 'all', dateFrom: '', dateTo: '' },
            mantenimientoEntries: { sortOrder: 'desc', preset: 'all', dateFrom: '', dateTo: '' }
        };

        function normalizeSuiteDateToYMD(rawVal) {
            if (!rawVal) return '';
            const str = String(rawVal).trim();
            if (!str) return '';
            // YYYY-MM-DD or YYYY-MM-DDTHH:mm...
            const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (isoMatch) {
                return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
            }
            // DD/MM/YYYY
            const esMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
            if (esMatch) {
                return `${esMatch[3]}-${esMatch[2].padStart(2, '0')}-${esMatch[1].padStart(2, '0')}`;
            }
            const parsed = new Date(str);
            if (!isNaN(parsed.getTime())) {
                const y = parsed.getFullYear();
                const m = String(parsed.getMonth() + 1).padStart(2, '0');
                const d = String(parsed.getDate()).padStart(2, '0');
                return `${y}-${m}-${d}`;
            }
            return '';
        }

        function hasActiveSuiteDateFilter(listKey) {
            const st = suiteDateFilterState[listKey];
            return Boolean(st && (st.dateFrom || st.dateTo));
        }

        function triggerSuiteListRerender(listKey) {
            if (typeof resetSuiteListPage === 'function') resetSuiteListPage(listKey);
            if (listKey === 'expeditions' && typeof renderExpeditionHistory === 'function') renderExpeditionHistory();
            else if (listKey === 'notes' && typeof renderNotes === 'function') renderNotes();
            else if (listKey === 'arborPartes' && typeof renderArborPartes === 'function') renderArborPartes();
            else if (listKey === 'maqPartes' && typeof renderMaqPartes === 'function') renderMaqPartes();
            else if (listKey === 'mantenimientoEntries' && typeof mntRenderTable === 'function') mntRenderTable();
        }

        function setSuiteDateSortOrder(listKey, order) {
            if (!suiteDateFilterState[listKey]) return;
            suiteDateFilterState[listKey].sortOrder = order === 'asc' ? 'asc' : 'desc';
            renderAllSuiteDateFilterBars();
            triggerSuiteListRerender(listKey);
        }

        function applySuiteDatePreset(listKey, preset) {
            const st = suiteDateFilterState[listKey];
            if (!st) return;
            st.preset = preset;
            const now = new Date();
            const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

            if (preset === 'this_month') {
                const first = new Date(now.getFullYear(), now.getMonth(), 1);
                const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                st.dateFrom = fmt(first);
                st.dateTo = fmt(last);
            } else if (preset === 'last_month') {
                const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                const last = new Date(now.getFullYear(), now.getMonth(), 0);
                st.dateFrom = fmt(first);
                st.dateTo = fmt(last);
            } else if (preset === 'last_30') {
                const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
                st.dateFrom = fmt(from);
                st.dateTo = fmt(now);
            } else if (preset === 'this_year') {
                st.dateFrom = `${now.getFullYear()}-01-01`;
                st.dateTo = `${now.getFullYear()}-12-31`;
            } else {
                st.dateFrom = '';
                st.dateTo = '';
            }
            renderAllSuiteDateFilterBars();
            triggerSuiteListRerender(listKey);
        }

        function setSuiteDateRangeBound(listKey, boundKey, val) {
            const st = suiteDateFilterState[listKey];
            if (!st) return;
            st[boundKey] = val || '';
            st.preset = (st.dateFrom || st.dateTo) ? 'custom' : 'all';
            renderAllSuiteDateFilterBars();
            triggerSuiteListRerender(listKey);
        }

        function clearSuiteDateFilter(listKey) {
            const st = suiteDateFilterState[listKey];
            if (!st) return;
            st.preset = 'all';
            st.dateFrom = '';
            st.dateTo = '';
            renderAllSuiteDateFilterBars();
            triggerSuiteListRerender(listKey);
        }

        function renderSuiteDateFilterBar(listKey) {
            const container = document.getElementById(`dateFilterBar_${listKey}`);
            const st = suiteDateFilterState[listKey];
            if (!container || !st) return;

            const hasRange = Boolean(st.dateFrom || st.dateTo);
            container.innerHTML = `
                <div class="flex items-center gap-1.5">
                    <span class="text-[11px] font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                        <i class="fa-solid fa-arrow-down-wide-short text-brand-600"></i> Orden:
                    </span>
                    <select onchange="setSuiteDateSortOrder('${listKey}', this.value)" class="py-1 px-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white font-bold text-[11px] focus:ring-1 focus:ring-brand-500 focus:outline-none cursor-pointer">
                        <option value="desc" ${st.sortOrder === 'desc' ? 'selected' : ''}>Más reciente → Más antigua</option>
                        <option value="asc" ${st.sortOrder === 'asc' ? 'selected' : ''}>Más antigua → Más reciente</option>
                    </select>
                </div>
                <span class="text-gray-300 dark:text-gray-600 hidden sm:inline">|</span>
                <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-[11px] font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                        <i class="fa-regular fa-calendar text-brand-600"></i> Período:
                    </span>
                    <select onchange="applySuiteDatePreset('${listKey}', this.value)" class="py-1 px-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white font-semibold text-[11px] focus:ring-1 focus:ring-brand-500 focus:outline-none cursor-pointer">
                        <option value="all" ${st.preset === 'all' ? 'selected' : ''}>Todas las fechas</option>
                        <option value="this_month" ${st.preset === 'this_month' ? 'selected' : ''}>Este mes</option>
                        <option value="last_month" ${st.preset === 'last_month' ? 'selected' : ''}>Mes pasado</option>
                        <option value="last_30" ${st.preset === 'last_30' ? 'selected' : ''}>Últimos 30 días</option>
                        <option value="this_year" ${st.preset === 'this_year' ? 'selected' : ''}>Este año</option>
                        ${st.preset === 'custom' ? '<option value="custom" selected>Intervalo personalizado</option>' : ''}
                    </select>
                    <label class="inline-flex items-center gap-1 text-[11px] text-gray-600 dark:text-gray-300 font-semibold">
                        <span>Desde:</span>
                        <input type="date" value="${escapeHtml(st.dateFrom)}" onchange="setSuiteDateRangeBound('${listKey}', 'dateFrom', this.value)" class="py-0.5 px-1.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-[11px] focus:ring-1 focus:ring-brand-500 focus:outline-none">
                    </label>
                    <label class="inline-flex items-center gap-1 text-[11px] text-gray-600 dark:text-gray-300 font-semibold">
                        <span>Hasta:</span>
                        <input type="date" value="${escapeHtml(st.dateTo)}" onchange="setSuiteDateRangeBound('${listKey}', 'dateTo', this.value)" class="py-0.5 px-1.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-[11px] focus:ring-1 focus:ring-brand-500 focus:outline-none">
                    </label>
                    ${hasRange ? `
                    <button type="button" onclick="clearSuiteDateFilter('${listKey}')" class="px-2 py-0.5 bg-red-50 hover:bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-lg text-[11px] font-bold transition flex items-center gap-1" title="Limpiar filtro de fechas">
                        <i class="fa-solid fa-xmark"></i> Limpiar
                    </button>
                    ` : ''}
                </div>
            `;
        }

        function renderAllSuiteDateFilterBars() {
            Object.keys(suiteDateFilterState).forEach(renderSuiteDateFilterBar);
        }

        function applySuiteDateFilterAndSort(listKey, items, dateExtractor) {
            const st = suiteDateFilterState[listKey] || { sortOrder: 'desc', dateFrom: '', dateTo: '' };
            const fromYmd = st.dateFrom || '';
            const toYmd = st.dateTo || '';

            const decorated = (items || []).map((item, idx) => {
                const rawDate = dateExtractor(item);
                const ymd = normalizeSuiteDateToYMD(rawDate);
                return { item, idx, ymd };
            });

            const filtered = decorated.filter(entry => {
                if (!fromYmd && !toYmd) return true;
                if (!entry.ymd) return false;
                if (fromYmd && entry.ymd < fromYmd) return false;
                if (toYmd && entry.ymd > toYmd) return false;
                return true;
            });

            filtered.sort((a, b) => {
                // Los registros sin fecha siempre van al final para no estorbar
                if (!a.ymd && !b.ymd) return a.idx - b.idx;
                if (!a.ymd) return 1;
                if (!b.ymd) return -1;
                if (a.ymd !== b.ymd) {
                    return st.sortOrder === 'asc'
                        ? a.ymd.localeCompare(b.ymd)
                        : b.ymd.localeCompare(a.ymd);
                }
                return a.idx - b.idx;
            });

            return filtered.map(entry => entry.item);
        }

        function mntGetFilteredSortedEntries(client) {
            const search = (document.getElementById('mnt-table-search')?.value || '').toLowerCase();
            const entries = (client && client.entries) || [];
            const textFiltered = entries.filter(e =>
                (e.concept && e.concept.toLowerCase().includes(search)) ||
                (e.workerNames && e.workerNames.toLowerCase().includes(search)) ||
                (e.date && e.date.includes(search))
            );
            return applySuiteDateFilterAndSort('mantenimientoEntries', textFiltered, e => e.date || '');
        }

        renderAllSuiteDateFilterBars();


        // =========================================================================
        // TÍTULO E ICONO (FAVICON) DINÁMICOS POR PESTAÑA + EDICIÓN DE TARJETAS
        // =========================================================================
        let latestMailUnreadCount = 0;

        const SUITE_FAVICONS_SVG = {
            // Caja de herramientas azul corporativo para la Suite general
            suite: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%232563eb'/%3E%3Cpath d='M22 18h20v6h8a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V28a4 4 0 0 1 4-4h8v-6zm4 4v2h12v-2H26zm-12 12v4h10v-3h16v3h10v-4H14z' fill='%23ffffff'/%3E%3C/svg%3E",
            // Sobre rojo/coral con solapa blanca para la pestaña de Correo
            mail: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%23dc2626'/%3E%3Cpath d='M12 20a4 4 0 0 1 4-4h32a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V20zm5 2l15 11 15-11H17zm31 22V26L33.2 36.8a2 2 0 0 1-2.4 0L16 26v18h32z' fill='%23ffffff'/%3E%3C/svg%3E",
            // Verde esmeralda para Mantenimiento
            mantenimiento: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%23059669'/%3E%3Cpath d='M32 12L18 32h8l-6 12h10v8h4v-8h10l-6-12h8L32 12z' fill='%23ffffff'/%3E%3C/svg%3E",
            // Ámbar/Naranja para Maquinaria y ArborSystems
            taller: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%23d97706'/%3E%3Cpath d='M45.7 18.3a10 10 0 0 0-13.2 1.1L20 31.9a6 6 0 1 0 8.5 8.5l12.5-12.5a10 10 0 0 0 4.7-9.6z' fill='%23ffffff'/%3E%3C/svg%3E"
        };

        function getCustomAppTitle() {
            return (localStorage.getItem('solivent_custom_app_title') || '').trim() || 'Suite de herramientas';
        }

        function getCustomMailTitle() {
            return (localStorage.getItem('solivent_custom_mail_title') || '').trim() || 'Correo';
        }

        function updateBrowserTabAppearance(tabKey = activeTabKey) {
            const appTitle = getCustomAppTitle();
            const mailTitle = getCustomMailTitle();
            const h1El = document.getElementById('suiteMainHeaderTitle');
            if (h1El) h1El.innerText = appTitle;

            let targetTitle = appTitle;
            let targetIconHref = SUITE_FAVICONS_SVG.suite;

            if (tabKey === 'mail') {
                targetTitle = latestMailUnreadCount > 0 ? `(${latestMailUnreadCount}) ${mailTitle}` : mailTitle;
                targetIconHref = SUITE_FAVICONS_SVG.mail;
            } else if (tabKey && tabKey !== 'home') {
                const customTexts = getHomeModuleCustomTexts();
                const modDef = HOME_MODULES_DEFAULT.find(m => m.key === tabKey);
                const modLabel = (customTexts[tabKey] && customTexts[tabKey].label) || (modDef && modDef.label) || '';
                if (modLabel) targetTitle = `${modLabel} · ${appTitle}`;
                if (tabKey === 'mantenimiento') targetIconHref = SUITE_FAVICONS_SVG.mantenimiento;
                else if (tabKey === 'arbor' || tabKey === 'maquinaria') targetIconHref = SUITE_FAVICONS_SVG.taller;
            }

            document.title = targetTitle;

            let linkEl = document.getElementById('dynamicFavicon');
            if (!linkEl) {
                linkEl = document.createElement('link');
                linkEl.id = 'dynamicFavicon';
                linkEl.rel = 'icon';
                document.head.appendChild(linkEl);
            }
            linkEl.type = 'image/svg+xml';
            linkEl.href = targetIconHref;
        }

        function openCustomAppTitleModal() {
            document.getElementById('customAppTitleInput').value = getCustomAppTitle();
            document.getElementById('customMailTitleInput').value = getCustomMailTitle();
            document.getElementById('customAppTitleModal').classList.remove('hidden');
            setTimeout(() => document.getElementById('customAppTitleInput').focus(), 40);
        }

        function closeCustomAppTitleModal() {
            document.getElementById('customAppTitleModal').classList.add('hidden');
        }

        function saveCustomAppTitleModal(e) {
            e.preventDefault();
            const appVal = document.getElementById('customAppTitleInput').value.trim() || 'Suite de herramientas';
            const mailVal = document.getElementById('customMailTitleInput').value.trim() || 'Correo';
            localStorage.setItem('solivent_custom_app_title', appVal);
            localStorage.setItem('solivent_custom_mail_title', mailVal);
            updateBrowserTabAppearance(activeTabKey);
            closeCustomAppTitleModal();
            showToast('Nombres de pestañas actualizados');
        }

        function renderHomeModuleColorSwatches(selectedColor) {
            const container = document.getElementById('editHomeModColorSwatches');
            if (!container) return;
            const active = selectedColor || 'default';
            document.getElementById('editHomeModColor').value = active;

            container.innerHTML = Object.entries(HOME_CARD_COLOR_THEMES).map(([key, cfg]) => {
                const isSelected = key === active;
                return `
                    <button type="button" onclick="renderHomeModuleColorSwatches('${key}')"
                        class="flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition ${isSelected ? 'border-brand-600 ring-2 ring-brand-500/40 bg-brand-50/40 dark:bg-gray-700 font-bold' : 'border-gray-200 dark:border-gray-600 hover:border-gray-400 bg-white dark:bg-gray-800'}"
                        title="${escapeHtml(cfg.label)}">
                        <span class="w-4 h-4 rounded-full border ${cfg.swatch} flex-shrink-0 flex items-center justify-center">
                            ${isSelected ? '<i class="fa-solid fa-check text-[9px] text-gray-800 dark:text-white"></i>' : ''}
                        </span>
                        <span class="text-[11px] text-gray-700 dark:text-gray-200 truncate">${escapeHtml(cfg.label.split(' ')[0])}</span>
                    </button>
                `;
            }).join('');
        }

        function openEditHomeModuleModal(modKey) {
            const defMod = HOME_MODULES_DEFAULT.find(m => m.key === modKey);
            if (!defMod) return;
            const customTexts = getHomeModuleCustomTexts();
            const current = customTexts[modKey] || {};

            document.getElementById('editHomeModKey').value = modKey;
            document.getElementById('editHomeModLabel').value = current.label || defMod.label;
            document.getElementById('editHomeModSub').value = current.sub !== undefined ? current.sub : defMod.sub;
            renderHomeModuleColorSwatches(current.color || 'default');
            document.getElementById('editHomeModuleModal').classList.remove('hidden');
            setTimeout(() => {
                const inp = document.getElementById('editHomeModLabel');
                inp.focus();
                inp.select();
            }, 40);
        }

        function closeEditHomeModuleModal() {
            document.getElementById('editHomeModuleModal').classList.add('hidden');
        }

        function saveEditHomeModuleModal(e) {
            e.preventDefault();
            const key = document.getElementById('editHomeModKey').value;
            const label = document.getElementById('editHomeModLabel').value.trim();
            const sub = document.getElementById('editHomeModSub').value.trim();
            const color = document.getElementById('editHomeModColor').value || 'default';
            if (!key || !label) return;

            const customTexts = getHomeModuleCustomTexts();
            customTexts[key] = { label, sub, color };
            saveHomeModuleCustomTexts(customTexts);
            renderHomeModules();
            closeEditHomeModuleModal();
            showToast('Tarjeta actualizada');
        }

        function resetSingleHomeModuleText() {
            const key = document.getElementById('editHomeModKey').value;
            if (!key) return;
            const customTexts = getHomeModuleCustomTexts();
            delete customTexts[key];
            saveHomeModuleCustomTexts(customTexts);
            renderHomeModules();
            closeEditHomeModuleModal();
            showToast('Estilo y texto original restaurados');
        }

        // Aplicar título e icono nada más cargar el script (incluso antes de window.onload)
        (function() {
            const initialTab = new URLSearchParams(window.location.search).get('tab') || 'home';
            updateBrowserTabAppearance(initialTab);
        })();


        // =========================================================================
        // HIPERVÍNCULOS CLICABLES EN EL LECTOR DE CORREO CORPORATIVO
        // =========================================================================
        function linkifyPlainTextEscaped(rawText) {
            const escaped = escapeHtml(rawText || '');
            return escaped.replace(/(https?:\/\/[^\s<>"'()]+|www\.[^\s<>"'()]+)/gi, (match) => {
                const href = match.toLowerCase().startsWith('http') ? match : ('https://' + match);
                const safeHref = escapeHtml(sanitizeUrl(href));
                return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="text-brand-600 dark:text-brand-400 underline font-semibold hover:text-brand-800 break-all">${match}</a>`;
            });
        }

        function autoResizeMailIframe(iframe) {
            try {
                if (!iframe || !iframe.contentWindow || !iframe.contentWindow.document) return;
                const doc = iframe.contentWindow.document;
                const h = Math.max(
                    80,
                    doc.body ? doc.body.scrollHeight : 0,
                    doc.documentElement ? doc.documentElement.scrollHeight : 0
                );
                iframe.style.height = Math.min(h + 24, 900) + 'px';
            } catch (e) {}
        }

        function foldQuotedHistoryInMailHtml(rawHtml) {
            const htmlStr = String(rawHtml || '');
            if (!htmlStr.trim()) return htmlStr;

            try {
                const parser = new DOMParser();
                const doc = parser.parseFromString(htmlStr, 'text/html');
                const body = doc.body;
                if (!body) return htmlStr;

                const wrapNodeInQuotedDetails = (targetNode) => {
                    if (!targetNode || !targetNode.parentNode) return false;
                    if (targetNode.closest && targetNode.closest('details.solivent-quoted-history')) return false;
                    const details = doc.createElement('details');
                    details.className = 'solivent-quoted-history';
                    const summary = doc.createElement('summary');
                    summary.textContent = 'Ver mensajes anteriores citados';
                    details.appendChild(summary);
                    targetNode.parentNode.insertBefore(details, targetNode);
                    details.appendChild(targetNode);
                    return true;
                };

                let folded = false;

                // 1. Contenedores estándar de cita HTML (.gmail_quote, .yahoo_quoted, #divRplyFwdMsg, etc.)
                const quoteSelectors = [
                    '.gmail_quote',
                    '.gmail_quote_container',
                    '.yahoo_quoted',
                    '#divRplyFwdMsg',
                    '#appendonsend',
                    '.moz-cite-prefix'
                ];
                for (const sel of quoteSelectors) {
                    const el = body.querySelector(sel);
                    if (el) {
                        // Si es un divisor de Outlook (#divRplyFwdMsg / #appendonsend) o .moz-cite-prefix, agrupar desde él hasta el final de su contenedor
                        if (sel === '#divRplyFwdMsg' || sel === '#appendonsend' || sel === '.moz-cite-prefix') {
                            const parent = el.parentNode;
                            if (parent && !(el.closest && el.closest('details.solivent-quoted-history'))) {
                                const details = doc.createElement('details');
                                details.className = 'solivent-quoted-history';
                                const summary = doc.createElement('summary');
                                summary.textContent = 'Ver mensajes anteriores citados';
                                details.appendChild(summary);
                                parent.insertBefore(details, el);
                                let cur = el;
                                while (cur) {
                                    const next = cur.nextSibling;
                                    details.appendChild(cur);
                                    cur = next;
                                }
                                folded = true;
                            }
                        } else if (wrapNodeInQuotedDetails(el)) {
                            folded = true;
                        }
                    }
                }

                // 2. Primer <blockquote> de nivel superior no envuelto aún (si precede inmediatamente una cabecera "El ... escribió:", incluirla también)
                if (!folded) {
                    const topBlockquotes = Array.from(body.querySelectorAll('blockquote')).filter(bq => !bq.parentElement || !bq.parentElement.closest('blockquote'));
                    if (topBlockquotes.length > 0) {
                        const firstBq = topBlockquotes[0];
                        if (firstBq.parentNode && !(firstBq.closest && firstBq.closest('details.solivent-quoted-history'))) {
                            const details = doc.createElement('details');
                            details.className = 'solivent-quoted-history';
                            const summary = doc.createElement('summary');
                            summary.textContent = 'Ver mensajes anteriores citados';
                            details.appendChild(summary);

                            const prevEl = firstBq.previousElementSibling;
                            const prevTxt = prevEl ? (prevEl.textContent || '').trim() : '';
                            const isAttributionPrev = prevEl && prevTxt.length <= 260 && (
                                /el\s+.+\s+escribi[oó]\s*:/i.test(prevTxt) ||
                                /on\s+.+\s+wrote\s*:/i.test(prevTxt) ||
                                /-{3,}\s*(mensaje original|original message|forwarded message|mensaje reenviado)/i.test(prevTxt)
                            );

                            const anchor = isAttributionPrev ? prevEl : firstBq;
                            anchor.parentNode.insertBefore(details, anchor);
                            if (isAttributionPrev) details.appendChild(prevEl);
                            details.appendChild(firstBq);
                            folded = true;
                        }
                    }
                }

                // 3. Marcadores textuales de histórico citado en bloques/párrafos o líneas ("--- Mensaje original ---", "El ... escribió:", "On ... wrote:", "De: ... Enviado el:")
                if (!folded) {
                    const markerRegex = /(?:^|\n)\s*(?:-{2,}\s*(?:mensaje original|original message|mensaje reenviado|forwarded message)\s*-{0,}|el\s+[^\n]{6,180}\s+escribi[oó]\s*:|on\s+[^\n]{6,180}\s+wrote\s*:|de:\s*[^\n]+\s+enviado(?:\s+el)?:\s*[^\n]+)/i;
                    const blocks = Array.from(body.querySelectorAll('div, p, blockquote, pre, span, font'));
                    for (const blk of blocks) {
                        if (blk.closest && blk.closest('details.solivent-quoted-history')) continue;
                        const txt = (blk.textContent || '').trim();
                        if (!txt || txt.length > 350) continue;
                        if (markerRegex.test(txt)) {
                            const parent = blk.parentNode;
                            if (parent) {
                                const details = doc.createElement('details');
                                details.className = 'solivent-quoted-history';
                                const summary = doc.createElement('summary');
                                summary.textContent = 'Ver mensajes anteriores citados';
                                details.appendChild(summary);
                                parent.insertBefore(details, blk);
                                let cur = blk;
                                while (cur) {
                                    const next = cur.nextSibling;
                                    details.appendChild(cur);
                                    cur = next;
                                }
                                folded = true;
                                break;
                            }
                        }
                    }
                }

                // 4. Fallback si el histórico citado está separado solo por <br> / nodos de texto en body
                if (!folded) {
                    const rawBodyInner = body.innerHTML;
                    const splitPattern = /((?:<br\s*\/?>|\r?\n|\s)*)(-{2,}\s*(?:Mensaje original|Original Message|Mensaje reenviado|Forwarded message)\s*-{0,}|El\s+[^<\r\n]{6,180}\s+escribi[oó]\s*:|On\s+[^<\r\n]{6,180}\s+wrote\s*:)/i;
                    const match = rawBodyInner.match(splitPattern);
                    if (match && typeof match.index === 'number' && match.index > 0) {
                        const beforePart = rawBodyInner.slice(0, match.index);
                        const quotedPart = rawBodyInner.slice(match.index + match[1].length);
                        if (beforePart.replace(/<[^>]*>/g, '').trim().length > 0 && quotedPart.trim().length > 0) {
                            return `${beforePart}<details class="solivent-quoted-history"><summary>Ver mensajes anteriores citados</summary><div>${quotedPart}</div></details>`;
                        }
                    }
                }

                return body.innerHTML;
            } catch (e) {
                return htmlStr;
            }
        }

        function buildSandboxedMailSrcdoc(rawHtml) {
            let cleaned = String(rawHtml || '');
            // Eliminar etiquetas <script> y manejadores inline por defensa en profundidad adicional al sandbox
            cleaned = cleaned.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
            cleaned = foldQuotedHistoryInMailHtml(cleaned);
            const baseHead = `<!DOCTYPE html><html><head><meta charset="UTF-8"><base target="_blank" rel="noopener noreferrer"><style>
                body {
                    margin: 0;
                    padding: 8px 4px;
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
                    font-size: 13px;
                    line-height: 1.5;
                    color: #1f2937;
                    background: #ffffff;
                    word-wrap: break-word;
                    overflow-wrap: break-word;
                }
                img { max-width: 100%; height: auto; }
                table { max-width: 100% !important; border-collapse: collapse; }
                a { color: #2563eb; text-decoration: underline; }
                blockquote { border-left: 3px solid #cbd5e1; margin: 8px 0; padding-left: 10px; color: #475569; }
                details.solivent-quoted-history {
                    margin-top: 10px;
                    border: 1px solid #e2e8f0;
                    border-radius: 8px;
                    background: #f8fafc;
                    padding: 4px 8px;
                }
                details.solivent-quoted-history > summary {
                    cursor: pointer;
                    user-select: none;
                    font-size: 11px;
                    font-weight: 600;
                    color: #475569;
                    padding: 3px 4px;
                    list-style: none;
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                }
                details.solivent-quoted-history > summary::-webkit-details-marker { display: none; }
                details.solivent-quoted-history > summary::before {
                    content: "▸";
                    font-size: 10px;
                    color: #2563eb;
                    transition: transform 0.15s ease;
                }
                details.solivent-quoted-history[open] > summary::before {
                    transform: rotate(90deg);
                }
                details.solivent-quoted-history > summary:hover {
                    color: #1d4ed8;
                }
                details.solivent-quoted-history[open] {
                    padding-bottom: 8px;
                }
            </style></head><body>`;
            const autoResizeScript = `<scr` + `ipt>
                document.addEventListener('toggle', function(ev) {
                    if (ev.target && ev.target.classList && ev.target.classList.contains('solivent-quoted-history')) {
                        try {
                            if (window.frameElement) {
                                var h = Math.max(80, document.body ? document.body.scrollHeight : 0, document.documentElement ? document.documentElement.scrollHeight : 0);
                                window.frameElement.style.height = Math.min(h + 24, 900) + 'px';
                            }
                        } catch (e) {}
                    }
                }, true);
            <\/script>`;
            return baseHead + cleaned + autoResizeScript + '</body></html>';
        }

        function splitPlainMailQuotedHistory(plainText) {
            const text = String(plainText || '');
            if (!text.trim()) return { fresh: text, quoted: '' };

            const lines = text.split(/\r?\n/);
            const markerLineRegex = /^\s*(?:-{2,}\s*(?:mensaje original|original message|mensaje reenviado|forwarded message)\s*-{0,}|el\s+.{6,180}\s+escribi[oó]\s*:|on\s+.{6,180}\s+wrote\s*:|de:\s*.+|from:\s*.+)\s*$/i;

            for (let i = 1; i < lines.length; i++) {
                const line = lines[i];
                if (markerLineRegex.test(line)) {
                    const fresh = lines.slice(0, i).join('\n').trimEnd();
                    const quoted = lines.slice(i).join('\n').trim();
                    if (fresh.trim().length > 0 && quoted.length > 0) {
                        return { fresh, quoted };
                    }
                }
                if (/^\s*>/.test(line)) {
                    // Verificar si hay al menos una línea previa no citada con contenido real
                    const fresh = lines.slice(0, i).join('\n').trimEnd();
                    const quoted = lines.slice(i).join('\n').trim();
                    if (fresh.trim().length > 0 && quoted.length > 0) {
                        return { fresh, quoted };
                    }
                }
            }
            return { fresh: text, quoted: '' };
        }

        function renderSandboxedMailBody(msg) {
            if (!msg) return '';
            if (msg.bodyHtml && String(msg.bodyHtml).trim()) {
                const srcdocEscaped = escapeHtml(buildSandboxedMailSrcdoc(msg.bodyHtml));
                return `
                    <div class="rounded-lg border border-gray-200 dark:border-gray-600 bg-white overflow-hidden">
                        <iframe
                            sandbox="allow-popups allow-popups-to-escape-sandbox"
                            referrerpolicy="no-referrer"
                            srcdoc="${srcdocEscaped}"
                            onload="autoResizeMailIframe(this)"
                            class="w-full border-0 block bg-white"
                            style="height: 220px;"
                            title="Contenido aislado del correo electrónico">
                        </iframe>
                    </div>
                `;
            }
            const { fresh, quoted } = splitPlainMailQuotedHistory(msg.bodyPlain || '');
            if (quoted) {
                return `
                    <div class="text-xs text-gray-800 dark:text-gray-200 whitespace-pre-wrap leading-relaxed break-words overflow-x-auto">${linkifyPlainTextEscaped(fresh)}</div>
                    <details class="mt-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 px-2.5 py-1.5">
                        <summary class="cursor-pointer select-none text-[11px] font-semibold text-gray-600 dark:text-gray-300 hover:text-brand-600">Ver mensajes anteriores citados</summary>
                        <div class="mt-2 pt-2 border-t border-gray-200/70 dark:border-gray-700/70 text-xs text-gray-600 dark:text-gray-400 whitespace-pre-wrap leading-relaxed break-words overflow-x-auto">${linkifyPlainTextEscaped(quoted)}</div>
                    </details>
                `;
            }
            return `<div class="text-xs text-gray-800 dark:text-gray-200 whitespace-pre-wrap leading-relaxed break-words overflow-x-auto">${linkifyPlainTextEscaped(msg.bodyPlain || '')}</div>`;
        }

        function formatMailBodyWithLinks(msg) {
            if (!msg) return '';
            if (msg.bodyHtml) {
                try {
                    const doc = new DOMParser().parseFromString(String(msg.bodyHtml), 'text/html');
                    if (doc && doc.body) {
                        doc.querySelectorAll('style, script, head, meta, link').forEach(el => el.remove());
                        const anchors = Array.from(doc.body.querySelectorAll('a[href]'));
                        const extractedLinks = [];

                        anchors.forEach(a => {
                            const rawHref = (a.getAttribute('href') || '').trim();
                            const safeHref = sanitizeUrl(rawHref);
                            if (safeHref && safeHref !== '#' && !rawHref.toLowerCase().startsWith('mailto:')) {
                                const label = (a.textContent || '').replace(/\s+/g, ' ').trim();
                                extractedLinks.push({ label: label || safeHref, href: safeHref });
                                const marker = `[[LINK_${extractedLinks.length - 1}]]`;
                                a.replaceWith(doc.createTextNode(label ? `${label} (${marker})` : marker));
                            }
                        });

                        doc.body.querySelectorAll('br').forEach(br => br.replaceWith(doc.createTextNode('\n')));
                        doc.body.querySelectorAll('p, div, tr, li, h1, h2, h3, h4').forEach(el => {
                            el.appendChild(doc.createTextNode('\n'));
                        });

                        const rawText = (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
                        let rendered = linkifyPlainTextEscaped(rawText);

                        extractedLinks.forEach((item, idx) => {
                            const token = `[[LINK_${idx}]]`;
                            const linkHtml = `<a href="${escapeHtml(item.href)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 underline font-bold hover:text-brand-800 break-all">${escapeHtml(item.href)} <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i></a>`;
                            rendered = rendered.split(token).join(linkHtml);
                        });

                        return rendered;
                    }
                } catch (e) {
                    console.warn('Error parseando enlaces HTML del correo:', e);
                }
            }
            return linkifyPlainTextEscaped(msg.bodyPlain || '');
        }

        // =========================================================================
        // NOTIFICACIONES DE ESCRITORIO NATIVAS (WINDOWS / CHROME)
        // =========================================================================
        const desktopNotifiedNoteIds = new Set();

        function updateDesktopNotificationButtonUI() {
            const lbl = document.getElementById('desktopNotifyStatusLabel');
            const btn = document.getElementById('btnDesktopNotifyToggle');
            if (!lbl || !btn) return;
            if (!('Notification' in window)) {
                lbl.innerText = 'Sin soporte escritorio';
                return;
            }
            if (Notification.permission === 'granted') {
                lbl.innerText = 'Avisos Escritorio: Activos';
                btn.className = 'px-3 py-2 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 text-xs font-bold rounded-lg transition border border-emerald-300 dark:border-emerald-700 flex items-center gap-1.5';
            } else if (Notification.permission === 'denied') {
                lbl.innerText = 'Avisos Bloqueados';
            } else {
                lbl.innerText = 'Activar Avisos Escritorio';
            }
        }

        async function toggleDesktopNotifications() {
            if (!('Notification' in window)) {
                showToast('Tu navegador no admite notificaciones de escritorio');
                return;
            }
            if (Notification.permission === 'granted') {
                new Notification('Sol i Vent · Suite de Herramientas', {
                    body: 'Las notificaciones de escritorio ya están activadas correctamente.'
                });
                showToast('Notificaciones de escritorio activas');
                return;
            }
            if (Notification.permission === 'denied') {
                suiteAlert('Las notificaciones están bloqueadas en la configuración de este sitio en tu navegador. Haz clic en el icono de candado/ajustes junto a la barra de direcciones para permitirlas.');
                return;
            }
            const perm = await Notification.requestPermission();
            updateDesktopNotificationButtonUI();
            if (perm === 'granted') {
                new Notification('Sol i Vent · Avisos Activados', {
                    body: 'Recibirás avisos en Windows cuando venza un recordatorio de tu agenda.'
                });
                showToast('Notificaciones de escritorio activadas');
            }
        }

        function triggerDesktopNotificationForNote(note) {
            if (!note || desktopNotifiedNoteIds.has(note.id)) return;
            if (!('Notification' in window) || Notification.permission !== 'granted') return;
            desktopNotifiedNoteIds.add(note.id);
            try {
                const n = new Notification(`Recordatorio: ${note.title}`, {
                    body: note.content || 'Tienes un aviso activo en tu agenda de Sol i Vent.'
                });
                n.onclick = () => {
                    window.focus();
                    switchTab('notes');
                    n.close();
                };
            } catch (e) {}
        }

        // =========================================================================
        // ENVÍO POR CORREO CON PDF ADJUNTO DESDE ARBORSYSTEMS
        // =========================================================================
        async function sendArborParteByMailWithPdf(parteId) {
            try {
                showToast('Preparando parte PDF para adjuntar...');
                const built = await buildArborPartePdfBytes(parteId);
                if (!built) return;
                const { fileName, pdfBytes, parte } = built;
                const parsed = parseClientShippingFields(parte.clienteFull || parte.cliente, '');
                const isCompleted = Boolean(parte.tecnico || parte.fechaRep || parte.descRep);

                const body = isCompleted
                    ? `Hola ${parsed.contactName || parsed.name || ''},\n\nTe adjuntamos el parte de trabajo y reparación finalizado correspondiente al equipo ArborSystems ${parte.equipo || ''} (Parte nº ${parte.numParte}).\n\nUn saludo,\nSol i Vent Paisajes S.L.`
                    : `Hola ${parsed.contactName || parsed.name || ''},\n\nTe adjuntamos la hoja del parte de reparación nº ${parte.numParte} correspondiente a ${parte.cliente}.\n\nUn saludo,\nSol i Vent Paisajes S.L.`;

                openSuiteMailCompose({
                    to: parsed.email || '',
                    subject: `Parte de reparación ArborSystems ${parte.numParte} - ${parte.cliente}`,
                    body,
                    attachments: [{
                        name: fileName,
                        mimeType: 'application/pdf',
                        base64: arrayBufferToBase64(pdfBytes.buffer)
                    }]
                });
            } catch (err) {
                console.error(err);
                showToast('No se pudo generar el PDF adjunto');
            }
        }

        // =========================================================================
        // DUPLICAR / CLONAR PARTES RECURRENTES (MANTENIMIENTO Y MAQUINARIA)
        // =========================================================================
        function mntDuplicateEntry(id) {
            const client = mntGetCurrentClient();
            const entry = (client.entries || []).find(it => it.id === id);
            if (!entry) return;

            document.getElementById('mnt-entry-id').value = '';
            document.getElementById('mnt-form-date').value = new Date().toISOString().slice(0, 10);
            document.getElementById('mnt-form-concept').value = entry.concept || '';
            document.getElementById('mnt-form-workers').value = entry.workers || 1;
            document.getElementById('mnt-form-worker-names').value = entry.workerNames || '';

            const hMap = mntGetEntryHoursMap(entry);
            mntRenderFormRateInputs(hMap);

            document.getElementById('mnt-btn-save').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Guardar Parte Duplicado';
            mntUpdateLiveFormTotal();
            document.getElementById('mnt-work-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            showToast('Parte duplicado con fecha de hoy: ajusta las horas y guarda');
        }

        function duplicateMaqParte(id) {
            const orig = getMaqPartes().find(p => p.id === id);
            if (!orig) return;

            openMaqParteModal();
            setTimeout(() => {
                document.getElementById('maqEditId').value = '';
                document.getElementById('maqNumParte').value = getNextMaqParteNumber();
                document.getElementById('maqMachineInput').value = orig.maquina || '';
                document.getElementById('maqFechaCom').value = new Date().toISOString().slice(0, 10);
                document.getElementById('maqPersonaCom').value = orig.personaCom || '';
                document.getElementById('maqIncidencia').value = orig.incidencia || '';
                document.getElementById('maqLugarRep').value = orig.lugarRep || '';
                showToast('Incidencia duplicada con nuevo nº de parte y fecha de hoy');
            }, 40);
        }

        updateDesktopNotificationButtonUI();


        // =========================================================================
