
        const PLATFORMS_VIEW_MODE_KEY = 'solivent_platforms_view_mode_v1';

        function getPlatformsViewMode() {
            const saved = localStorage.getItem(PLATFORMS_VIEW_MODE_KEY);
            return (saved === 'list' || saved === 'cards') ? saved : 'cards';
        }

        function setPlatformsViewMode(mode) {
            const next = (mode === 'list') ? 'list' : 'cards';
            localStorage.setItem(PLATFORMS_VIEW_MODE_KEY, next);
            updatePlatformsViewModeButtons();
            renderPlatforms();
        }

        function updatePlatformsViewModeButtons() {
            const mode = getPlatformsViewMode();
            const btnCards = document.getElementById('btnPlatformsViewCards');
            const btnList = document.getElementById('btnPlatformsViewList');
            const activeCls = 'px-2.5 py-1 rounded-md font-bold text-[11px] bg-brand-600 text-white transition flex items-center gap-1';
            const idleCls = 'px-2.5 py-1 rounded-md font-bold text-[11px] text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex items-center gap-1';
            if (btnCards) btnCards.className = (mode === 'cards') ? activeCls : idleCls;
            if (btnList) btnList.className = (mode === 'list') ? activeCls : idleCls;
        }

        function togglePlatformCardNote(id) {
            const el = document.getElementById('pnote_' + id);
            if (el) el.classList.toggle('hidden');
        }

// --- MÓDULO ACCESO A PLATAFORMAS ---
        const DEFAULT_PLATFORMS = [
            {
                id: 'solivent_email_default',
                name: 'Correo Corporativo Sol i Vent (Gmail)',
                url: 'http://correu.solivent.eu/',
                user: 'asesor@solivent.eu',
                pass: '',
                notes: 'Acceso directo al correo corporativo Sol i Vent',
                group: 'General'
            }
        ];
        const DEFAULT_GROUPS = ['General', 'Transportes', 'Administración', 'Proveedores'];
        let draggedPlatformId = null;

        function getGroups() {
            const stored = localStorage.getItem('solivent_platform_groups');
            let groups = stored ? JSON.parse(stored) : [...DEFAULT_GROUPS];
            const platforms = getPlatforms();
            platforms.forEach(p => {
                const g = p.group || 'General';
                if (!groups.includes(g)) groups.push(g);
            });
            return groups;
        }

        function saveGroups(groups) {
            localStorage.setItem('solivent_platform_groups', JSON.stringify(groups));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_platform_groups', groups);
            renderPlatforms();
        }

        function getPlatforms() {
            const stored = localStorage.getItem('solivent_platforms');
            if (!stored) {
                localStorage.setItem('solivent_platforms', JSON.stringify(DEFAULT_PLATFORMS));
                return DEFAULT_PLATFORMS;
            }
            const parsed = JSON.parse(stored);
            return parsed.map(p => ({ ...p, group: p.group || 'General' }));
        }

        function savePlatformsData(data) {
            localStorage.setItem('solivent_platforms', JSON.stringify(data));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_platforms', data);
            renderPlatforms();
        }

        function getCollapsedGroups() {
            const stored = localStorage.getItem('solivent_collapsed_groups');
            return stored ? JSON.parse(stored) : [];
        }

        function toggleGroupCollapse(groupName) {
            let collapsed = getCollapsedGroups();
            if (collapsed.includes(groupName)) {
                collapsed = collapsed.filter(g => g !== groupName);
            } else {
                collapsed.push(groupName);
            }
            localStorage.setItem('solivent_collapsed_groups', JSON.stringify(collapsed));
            renderPlatforms();
        }

        function openNewGroupModal() {
            document.getElementById('groupModalTitle').innerText = 'Nuevo Grupo / Categoría';
            document.getElementById('groupOldName').value = '';
            document.getElementById('groupNameInput').value = '';
            document.getElementById('groupModal').classList.remove('hidden');
            setTimeout(() => document.getElementById('groupNameInput').focus(), 50);
        }

        function renameGroup(oldName, e) {
            if (e) e.stopPropagation();
            document.getElementById('groupModalTitle').innerText = `Renombrar "${oldName}"`;
            document.getElementById('groupOldName').value = oldName;
            document.getElementById('groupNameInput').value = oldName;
            document.getElementById('groupModal').classList.remove('hidden');
            setTimeout(() => {
                const inp = document.getElementById('groupNameInput');
                inp.focus();
                inp.select();
            }, 50);
        }

        function closeGroupModal() {
            document.getElementById('groupModal').classList.add('hidden');
        }

        function saveGroupModal(e) {
            e.preventDefault();
            const oldName = document.getElementById('groupOldName').value.trim();
            const newName = document.getElementById('groupNameInput').value.trim();
            if (!newName) return;

            let groups = getGroups();
            if (oldName) {
                if (oldName !== newName) {
                    if (groups.includes(newName)) {
                        showToast(`El grupo "${newName}" ya existe`);
                        return;
                    }
                    groups = groups.map(g => g === oldName ? newName : g);
                    saveGroups(groups);

                    let platforms = getPlatforms();
                    platforms = platforms.map(p => (p.group || 'General') === oldName ? { ...p, group: newName } : p);
                    savePlatformsData(platforms);
                    showToast('Grupo renombrado con éxito');
                }
            } else {
                if (groups.includes(newName)) {
                    showToast(`El grupo "${newName}" ya existe`);
                    return;
                }
                groups.push(newName);
                saveGroups(groups);
                showToast(`Grupo "${newName}" creado con éxito`);
            }

            closeGroupModal();
            renderPlatforms();
        }

        function deleteGroup(groupName, e) {
            if (e) e.stopPropagation();
            if (groupName === 'General') {
                showToast('El grupo principal "General" no se puede eliminar');
                return;
            }
            const platforms = getPlatforms();
            const count = platforms.filter(p => (p.group || 'General') === groupName).length;
            const confirmMsg = count > 0
                ? `¿Eliminar el grupo "${groupName}"?\n\nLas ${count} plataforma(s) que contiene se moverán al grupo "General".`
                : `¿Eliminar el grupo "${groupName}"?`;
            if (!confirm(confirmMsg)) return;
            let groups = getGroups().filter(g => g !== groupName);
            saveGroups(groups);

            if (count > 0) {
                const updatedPlatforms = platforms.map(p => (p.group || 'General') === groupName ? { ...p, group: 'General' } : p);
                savePlatformsData(updatedPlatforms);
            }
            showToast(`Grupo "${groupName}" eliminado`);
        }

        function renderPlatforms() {
            const container = document.getElementById('platformsContainer');
            const search = document.getElementById('platformSearch').value.toLowerCase().trim();
            const groupFilter = document.getElementById('platformGroupFilter') ? document.getElementById('platformGroupFilter').value : 'ALL';
            
            const platforms = getPlatforms();
            const groups = getGroups();
            const collapsedGroups = getCollapsedGroups();
            const viewMode = getPlatformsViewMode();
            updatePlatformsViewModeButtons();

            updateGroupFilterSelect(groups, groupFilter);

            const filtered = platforms.filter(p => {
                const matchesSearch = p.name.toLowerCase().includes(search) || 
                                      p.user.toLowerCase().includes(search) || 
                                      (p.notes && p.notes.toLowerCase().includes(search)) ||
                                      (p.group && p.group.toLowerCase().includes(search));
                const matchesGroup = groupFilter === 'ALL' || (p.group || 'General') === groupFilter;
                return matchesSearch && matchesGroup;
            });

            if (filtered.length === 0 && search === '' && groupFilter === 'ALL') {
                container.innerHTML = `
                    <div class="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
                        <i class="fa-solid fa-folder-open text-gray-300 dark:text-gray-600 text-4xl mb-3"></i>
                        <p class="text-gray-500 dark:text-gray-400 text-sm font-medium">No hay plataformas ni accesos guardados.</p>
                        <button type="button" onclick="openPlatformModal()" class="mt-3 px-4 py-2 bg-brand-600 text-white rounded-lg text-xs font-semibold">
                            <i class="fa-solid fa-plus mr-1"></i> Añadir Primera Plataforma
                        </button>
                    </div>
                `;
                return;
            }

            const isSearching = search.length > 0 || groupFilter !== 'ALL';
            const activeGroups = groupFilter !== 'ALL' ? [groupFilter] : groups;

            container.innerHTML = activeGroups.map(groupName => {
                const groupItems = filtered.filter(p => (p.group || 'General') === groupName);
                const isCollapsed = !isSearching && collapsedGroups.includes(groupName);

                return `
                    <div class="space-y-3 bg-white dark:bg-gray-800/90 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm">
                        <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-700/60 select-none">
                            <div class="flex items-center space-x-2.5 cursor-pointer" onclick="toggleGroupCollapse('${escapeJs(groupName)}')">
                                <i class="fa-solid fa-chevron-down text-xs text-gray-400 dark:text-gray-500 transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}"></i>
                                <div class="p-1.5 bg-brand-100 dark:bg-brand-900/40 text-brand-600 dark:text-brand-400 rounded-lg text-xs">
                                    <i class="fa-solid fa-folder"></i>
                                </div>
                                <h3 class="font-bold text-gray-800 dark:text-gray-100 text-base">${escapeHtml(groupName)}</h3>
                                <span class="text-xs bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 font-bold px-2 py-0.5 rounded-full border border-gray-200 dark:border-gray-600">${groupItems.length}</span>
                            </div>

                            <div class="flex items-center space-x-2" onclick="event.stopPropagation();">
                                <button type="button" onclick="renameGroup('${escapeJs(groupName)}', event)" class="px-2.5 py-1 text-gray-600 dark:text-gray-300 hover:text-brand-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition text-xs font-semibold flex items-center gap-1.5 border border-gray-200 dark:border-gray-600 shadow-xs">
                                    <i class="fa-solid fa-pen text-brand-600 dark:text-brand-400"></i> <span>Renombrar</span>
                                </button>
                                ${groupName !== 'General' ? `
                                <button type="button" onclick="deleteGroup('${escapeJs(groupName)}', event)" class="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-gray-700 rounded-lg transition text-xs" title="Eliminar este grupo">
                                    <i class="fa-solid fa-trash-can"></i>
                                </button>
                                ` : ''}
                                <button type="button" onclick="openPlatformModal(null, '${escapeJs(groupName)}', event)" class="px-3 py-1 bg-brand-50 dark:bg-gray-700 hover:bg-brand-100 dark:hover:bg-gray-600 text-brand-600 dark:text-brand-300 text-xs font-semibold rounded-lg transition border border-brand-200 dark:border-gray-600 flex items-center gap-1 shadow-xs">
                                    <i class="fa-solid fa-plus text-[10px]"></i> <span>Añadir</span>
                                </button>
                            </div>
                        </div>

                        <div class="${isCollapsed ? 'hidden' : (viewMode === 'list' ? 'overflow-x-auto pt-1' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pt-1')}">
                            ${groupItems.length > 0 ? (viewMode === 'list' ? renderPlatformsTable(groupItems) : groupItems.map(p => renderPlatformCard(p, isSearching)).join('')) : `
                                <div class="${viewMode === 'list' ? '' : 'col-span-full'} text-center py-4 text-gray-400 dark:text-gray-500 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl text-xs">
                                    Sin plataformas en este grupo.
                                </div>
                            `}
                        </div>
                    </div>
                `;
            }).join('');

            if (!isSearching && viewMode === 'cards') initCardDragAndDrop();
        }

        function updateGroupFilterSelect(groups, currentVal) {
            const select = document.getElementById('platformGroupFilter');
            if (!select) return;
            select.innerHTML = `<option value="ALL">Todos los Grupos</option>` + 
                groups.map(g => `<option value="${escapeHtml(g)}" ${g === currentVal ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('');
        }

        function renderPlatformCard(p, isSearching) {
            const safeId = escapeHtml(p.id);
            const safeJsId = escapeJs(p.id);
            const safeHref = escapeHtml(sanitizeUrl(p.url));
            const passMasked = p.pass ? '•'.repeat(Math.min(p.pass.length, 8)) : '—';
            return `
                <div draggable="${!isSearching}" data-id="${safeId}" class="platform-card bg-gray-50/70 dark:bg-gray-700/30 p-3 rounded-xl border border-gray-200 dark:border-gray-700 shadow-2xs flex flex-col justify-between gap-2 hover:border-brand-400 dark:hover:border-brand-500 transition ${!isSearching ? 'cursor-grab active:cursor-grabbing' : ''}">
                    <div class="flex items-start justify-between gap-1.5">
                        <div class="flex items-center gap-2 min-w-0 flex-1">
                            ${!isSearching ? `<i class="fa-solid fa-grip-vertical text-gray-300 dark:text-gray-600 text-[11px] flex-shrink-0" title="Arrastra para reordenar"></i>` : ''}
                            <div class="w-7 h-7 bg-brand-50 dark:bg-gray-700 text-brand-600 dark:text-brand-400 rounded-lg flex items-center justify-center text-xs flex-shrink-0">
                                <i class="fa-solid fa-globe"></i>
                            </div>
                            <div class="min-w-0 flex-1">
                                <h3 class="font-bold text-gray-900 dark:text-white text-xs leading-tight truncate" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</h3>
                                <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-brand-600 dark:text-brand-400 hover:underline truncate block max-w-full" title="${escapeHtml(p.url)}">
                                    ${escapeHtml(p.url.replace(/^https?:\/\//, ''))}
                                </a>
                            </div>
                        </div>
                        <div class="flex items-center gap-0.5 flex-shrink-0">
                            ${p.notes ? `<button type="button" onclick="togglePlatformCardNote('${safeJsId}')" class="p-1 text-amber-500 hover:text-amber-600 rounded transition" title="Ver/ocultar nota operativa"><i class="fa-regular fa-note-sticky text-[11px]"></i></button>` : ''}
                            <button type="button" onclick="editPlatform('${safeJsId}')" class="p-1 text-gray-400 hover:text-brand-600 rounded transition" title="Editar"><i class="fa-solid fa-pen text-[10px]"></i></button>
                            <button type="button" onclick="deletePlatform('${safeJsId}')" class="p-1 text-gray-400 hover:text-red-500 rounded transition" title="Eliminar"><i class="fa-solid fa-trash-can text-[10px]"></i></button>
                        </div>
                    </div>

                    ${p.notes ? `
                        <div id="pnote_${safeId}" class="hidden bg-amber-50/90 dark:bg-amber-900/25 px-2 py-1.5 rounded-lg border border-amber-200/80 dark:border-amber-800/50 text-[10px] text-gray-700 dark:text-gray-200 flex items-start justify-between gap-1.5">
                            <p class="whitespace-pre-line break-words leading-snug flex-1">${escapeHtml(p.notes)}</p>
                            <button type="button" onclick="editPlatformNoteInline('${safeJsId}')" class="text-gray-400 hover:text-brand-600 flex-shrink-0" title="Editar nota"><i class="fa-solid fa-pen text-[9px]"></i></button>
                        </div>
                    ` : ''}

                    <div class="space-y-1 text-[11px]">
                        <div class="flex items-center justify-between bg-white dark:bg-gray-800 px-2 py-1 rounded-md border border-gray-200 dark:border-gray-700 gap-1">
                            <span class="font-mono text-gray-700 dark:text-gray-200 truncate" title="${escapeHtml(p.user || '')}">${p.user ? escapeHtml(p.user) : '<span class="text-gray-400 italic">sin usuario</span>'}</span>
                            ${p.user ? `<button type="button" onclick="copyText('${escapeJs(p.user)}', 'Usuario copiado')" class="text-gray-400 hover:text-brand-600 flex-shrink-0 px-0.5" title="Copiar usuario"><i class="fa-regular fa-copy text-[11px]"></i></button>` : ''}
                        </div>
                        <div class="flex items-center justify-between bg-white dark:bg-gray-800 px-2 py-1 rounded-md border border-gray-200 dark:border-gray-700 gap-1">
                            <span id="pass_${safeId}" class="font-mono text-gray-700 dark:text-gray-200 truncate">${passMasked}</span>
                            ${p.pass ? `
                                <div class="flex items-center gap-1 flex-shrink-0">
                                    <button type="button" onclick="togglePlatformPassById('${safeJsId}')" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200" title="Mostrar/Ocultar"><i id="eye_${safeId}" class="fa-solid fa-eye text-[11px]"></i></button>
                                    <button type="button" onclick="copyPlatformPassById('${safeJsId}')" class="text-gray-400 hover:text-brand-600" title="Copiar contraseña (se limpia a los 30s)"><i class="fa-regular fa-copy text-[11px]"></i></button>
                                </div>
                            ` : ''}
                        </div>
                    </div>

                    <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="w-full py-1.5 px-2 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-lg text-[11px] transition flex items-center justify-center gap-1">
                        <i class="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                        <span>Abrir</span>
                    </a>
                </div>
            `;
        }

        function renderPlatformsTable(items) {
            return `
                <table class="w-full text-left border-collapse text-xs">
                    <thead class="bg-gray-50 dark:bg-gray-700/50 text-[10px] uppercase text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                        <tr>
                            <th class="py-2 px-2.5">Plataforma</th>
                            <th class="py-2 px-2">Usuario</th>
                            <th class="py-2 px-2">Contraseña</th>
                            <th class="py-2 px-2 text-center">Nota</th>
                            <th class="py-2 px-2 text-right">Acciones</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-gray-100 dark:divide-gray-700">
                        ${items.map(p => {
                            const safeId = escapeHtml(p.id);
                            const safeJsId = escapeJs(p.id);
                            const safeHref = escapeHtml(sanitizeUrl(p.url));
                            const passMasked = p.pass ? '•'.repeat(Math.min(p.pass.length, 8)) : '—';
                            return `
                                <tr class="hover:bg-gray-50/80 dark:hover:bg-gray-700/30">
                                    <td class="py-1.5 px-2.5">
                                        <div class="font-bold text-gray-900 dark:text-white leading-tight">${escapeHtml(p.name)}</div>
                                        <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-brand-600 dark:text-brand-400 hover:underline truncate block max-w-[200px]" title="${escapeHtml(p.url)}">${escapeHtml(p.url.replace(/^https?:\/\//, ''))}</a>
                                    </td>
                                    <td class="py-1.5 px-2">
                                        <div class="flex items-center gap-1.5">
                                            <span class="font-mono text-[11px] truncate max-w-[150px]" title="${escapeHtml(p.user || '')}">${p.user ? escapeHtml(p.user) : '—'}</span>
                                            ${p.user ? `<button type="button" onclick="copyText('${escapeJs(p.user)}', 'Usuario copiado')" class="text-gray-400 hover:text-brand-600" title="Copiar usuario"><i class="fa-regular fa-copy text-[11px]"></i></button>` : ''}
                                        </div>
                                    </td>
                                    <td class="py-1.5 px-2">
                                        <div class="flex items-center gap-1.5">
                                            <span id="pass_${safeId}" class="font-mono text-[11px]">${passMasked}</span>
                                            ${p.pass ? `
                                                <button type="button" onclick="togglePlatformPassById('${safeJsId}')" class="text-gray-400 hover:text-gray-600" title="Mostrar/Ocultar"><i id="eye_${safeId}" class="fa-solid fa-eye text-[11px]"></i></button>
                                                <button type="button" onclick="copyPlatformPassById('${safeJsId}')" class="text-gray-400 hover:text-brand-600" title="Copiar contraseña"><i class="fa-regular fa-copy text-[11px]"></i></button>
                                            ` : ''}
                                        </div>
                                    </td>
                                    <td class="py-1.5 px-2 text-center">
                                        ${p.notes
                                            ? `<button type="button" onclick="editPlatformNoteInline('${safeJsId}')" class="text-amber-500 hover:text-amber-600" title="${escapeHtml(p.notes)}"><i class="fa-regular fa-note-sticky"></i></button>`
                                            : `<button type="button" onclick="editPlatformNoteInline('${safeJsId}')" class="text-gray-300 hover:text-brand-600" title="Añadir nota"><i class="fa-solid fa-plus text-[10px]"></i></button>`}
                                    </td>
                                    <td class="py-1.5 px-2 text-right whitespace-nowrap">
                                        <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center px-2 py-1 bg-brand-600 hover:bg-brand-700 text-white rounded-md text-[10px] font-bold mr-1" title="Abrir web"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>
                                        <button type="button" onclick="editPlatform('${safeJsId}')" class="p-1 text-gray-400 hover:text-brand-600" title="Editar"><i class="fa-solid fa-pen text-[10px]"></i></button>
                                        <button type="button" onclick="deletePlatform('${safeJsId}')" class="p-1 text-gray-400 hover:text-red-500" title="Eliminar"><i class="fa-solid fa-trash-can text-[10px]"></i></button>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;
        }

        function openPlatformModal(editId = null, defaultGroup = null, e = null) {
            if (e) e.stopPropagation();
            const modal = document.getElementById('platformModal');
            const title = document.getElementById('modalTitle');
            document.getElementById('platformForm').reset();
            document.getElementById('platformId').value = '';

            const groupSelect = document.getElementById('platformGroup');
            const groups = getGroups();
            groupSelect.innerHTML = groups.map(g => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('') +
                                    `<option value="__NEW__">+ Crear nuevo grupo...</option>`;

            if (editId) {
                title.innerText = 'Editar Plataforma';
                const platforms = getPlatforms();
                const p = platforms.find(item => item.id === editId);
                if (p) {
                    document.getElementById('platformId').value = p.id;
                    document.getElementById('platformName').value = p.name;
                    document.getElementById('platformUrl').value = p.url;
                    document.getElementById('platformUser').value = p.user;
                    document.getElementById('platformPass').value = p.pass;
                    document.getElementById('platformNotes').value = p.notes || '';
                    document.getElementById('platformGroup').value = p.group || 'General';
                }
            } else {
                title.innerText = 'Añadir Plataforma';
                if (defaultGroup && groups.includes(defaultGroup)) {
                    document.getElementById('platformGroup').value = defaultGroup;
                }
            }
            modal.classList.remove('hidden');
        }

        function handleGroupSelectChange() {
            const select = document.getElementById('platformGroup');
            if (select.value === '__NEW__') {
                openNewGroupModal();
                select.value = 'General';
            }
        }

        function closePlatformModal() {
            document.getElementById('platformModal').classList.add('hidden');
        }

        function editPlatform(id) {
            openPlatformModal(id);
        }

        function editPlatformNoteInline(id) {
            openPlatformModal(id);
            setTimeout(() => {
                const notesEl = document.getElementById('platformNotes');
                if (notesEl) {
                    notesEl.focus();
                    notesEl.setSelectionRange(notesEl.value.length, notesEl.value.length);
                }
            }, 60);
        }

        function deletePlatform(id) {
            if (confirm('¿Estás seguro de que deseas eliminar esta plataforma?')) {
                let platforms = getPlatforms().filter(p => p.id !== id);
                savePlatformsData(platforms);
                showToast('Plataforma eliminada');
            }
        }

        function togglePlatformPassById(id) {
            const p = getPlatforms().find(item => item.id === id);
            if (!p) return;
            togglePassVisibility(id, p.pass || '');
        }

        function copyPlatformPassById(id) {
            const p = getPlatforms().find(item => item.id === id);
            if (!p || !p.pass) return;
            copyText(p.pass, 'Contraseña copiada (se limpiará del portapapeles en 30s)', true);
        }

        function togglePassVisibility(id, pass) {
            const el = document.getElementById(`pass_${id}`);
            const eye = document.getElementById(`eye_${id}`);
            if (!el) return;
            if (el.innerText.includes('•')) {
                el.innerText = pass;
                if (eye) eye.className = 'fa-solid fa-eye-slash text-xs';
            } else {
                el.innerText = '•'.repeat(Math.min(pass.length, 12));
                if (eye) eye.className = 'fa-solid fa-eye text-xs';
            }
        }

        function initCardDragAndDrop() {
            const cards = document.querySelectorAll('.platform-card');
            cards.forEach(card => {
                card.addEventListener('dragstart', (e) => {
                    draggedPlatformId = card.getAttribute('data-id');
                    card.classList.add('dragging');
                    e.dataTransfer.effectAllowed = 'move';
                });
                card.addEventListener('dragend', () => {
                    card.classList.remove('dragging');
                    cards.forEach(c => c.classList.remove('drag-target'));
                    draggedPlatformId = null;
                });
                card.addEventListener('dragover', (e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (card.getAttribute('data-id') !== draggedPlatformId) {
                        card.classList.add('drag-target');
                    }
                });
                card.addEventListener('dragleave', () => {
                    card.classList.remove('drag-target');
                });
                card.addEventListener('drop', (e) => {
                    e.preventDefault();
                    card.classList.remove('drag-target');
                    const targetId = card.getAttribute('data-id');
                    if (draggedPlatformId && targetId && draggedPlatformId !== targetId) {
                        reorderPlatforms(draggedPlatformId, targetId);
                    }
                });
            });
        }

        function reorderPlatforms(fromId, toId) {
            let platforms = getPlatforms();
            const fromIndex = platforms.findIndex(p => p.id === fromId);
            const toIndex = platforms.findIndex(p => p.id === toId);
            if (fromIndex !== -1 && toIndex !== -1) {
                const [movedItem] = platforms.splice(fromIndex, 1);
                platforms.splice(toIndex, 0, movedItem);
                savePlatformsData(platforms);
            }
        }

        let sensitiveClipboardTimer = null;
        function copyText(text, toastMsg, isSensitive = false) {
            const finishCopy = () => {
                showToast(toastMsg);
                if (isSensitive) {
                    if (sensitiveClipboardTimer) clearTimeout(sensitiveClipboardTimer);
                    sensitiveClipboardTimer = setTimeout(() => {
                        if (navigator.clipboard && navigator.clipboard.writeText) {
                            navigator.clipboard.writeText('').catch(() => {});
                        }
                    }, 30000);
                }
            };
            if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
                navigator.clipboard.writeText(text).then(finishCopy).catch(() => {
                    fallbackCopyText(text, finishCopy);
                });
            } else {
                fallbackCopyText(text, finishCopy);
            }
        }

        function fallbackCopyText(text, onDone) {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try {
                document.execCommand('copy');
                if (onDone) onDone();
            } catch (err) {
                console.error(err);
            }
            document.body.removeChild(ta);
        }

        function savePlatform(e) {
            e.preventDefault();
            const id = document.getElementById('platformId').value;
            const name = document.getElementById('platformName').value.trim();
            const url = document.getElementById('platformUrl').value.trim();
            const user = document.getElementById('platformUser').value.trim();
            const pass = document.getElementById('platformPass').value.trim();
            const notes = document.getElementById('platformNotes').value.trim();
            const group = document.getElementById('platformGroup').value;

            let platforms = getPlatforms();
            if (id) {
                platforms = platforms.map(p => p.id === id ? { id, name, url, user, pass, notes, group } : p);
            } else {
                platforms.push({
                    id: Math.random().toString(36).substr(2, 9),
                    name, url, user, pass, notes, group
                });
            }
            savePlatformsData(platforms);
            closePlatformModal();
            showToast('Plataforma guardada');
        }

        function exportPlatforms() {
            const platforms = getPlatforms();
            const blob = new Blob([JSON.stringify(platforms, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `backup_plataformas_solivent_${new Date().toISOString().slice(0,10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Respaldo descargado');
        }

        function mergePlatformsPreservingPasswords(incomingPlatforms) {
            const existing = getPlatforms();
            const byId = new Map(existing.map(p => [p.id, p]));
            const byNameUrl = new Map(existing.map(p => [`${(p.name || '').trim().toLowerCase()}||${(p.url || '').trim().toLowerCase()}`, p]));
            return incomingPlatforms.map(item => {
                const copy = { ...item };
                if (!copy.pass || String(copy.pass).trim() === '') {
                    const prev = (copy.id && byId.get(copy.id)) || byNameUrl.get(`${(copy.name || '').trim().toLowerCase()}||${(copy.url || '').trim().toLowerCase()}`);
                    if (prev && prev.pass) {
                        copy.pass = prev.pass;
                    }
                }
                return copy;
            });
        }

        function importPlatforms(e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (evt) => {
                try {
                    const imported = JSON.parse(evt.target.result);
                    if (Array.isArray(imported)) {
                        const mergedPlatforms = mergePlatformsPreservingPasswords(imported);
                        savePlatformsData(mergedPlatforms);
                        showToast('Plataformas restauradas (contraseñas existentes conservadas)');
                    } else {
                        showToast('El archivo no tiene el formato válido');
                    }
                } catch (err) {
                    showToast('Error al leer el archivo JSON');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        }

        function escapeHtml(str) {
            return String(str || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        function escapeJs(str) {
            return String(str || '')
                .replace(/\\/g, '\\\\')
                .replace(/'/g, "\\'")
                .replace(/"/g, '\\"')
                .replace(/\r/g, '\\r')
                .replace(/\n/g, '\\n')
                .replace(/</g, '\\u003c')
                .replace(/>/g, '\\u003e');
        }

        function sanitizeUrl(rawUrl) {
            const val = String(rawUrl || '').trim();
            if (!val || val.startsWith('//')) return '#';
            try {
                const parsed = new URL(val, 'https://example.invalid');
                if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.origin !== 'https://example.invalid') {
                    return parsed.href;
                }
            } catch (e) {}
            return '#';
        }

        function stripHtmlSafely(rawHtml) {
            try {
                const doc = new DOMParser().parseFromString(String(rawHtml || ''), 'text/html');
                return doc.body ? (doc.body.textContent || '') : '';
            } catch (e) {
                return String(rawHtml || '').replace(/<[^>]*>/g, ' ');
            }
        }
