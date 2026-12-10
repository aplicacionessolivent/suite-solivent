// --- MÓDULO AGENDA DE CONTACTOS ---
        const DEFAULT_CONTACTS = [
            {
                id: 'contact_solivent_central',
                name: 'Oficina Central Sol i Vent',
                company: 'Sol i Vent Paisajes S.L.',
                category: 'Equipo / Personal',
                role: 'Centralita / Administración',
                phone: '+34 960 000 000',
                phone2: '+34 600 000 000',
                email: 'asesor@solivent.eu',
                address: 'Valencia, España',
                notes: 'Contacto principal interno'
            }
        ];

        function getContacts() {
            const stored = localStorage.getItem('solivent_contacts');
            if (!stored) {
                localStorage.setItem('solivent_contacts', JSON.stringify(DEFAULT_CONTACTS));
                return DEFAULT_CONTACTS;
            }
            return JSON.parse(stored);
        }

        function saveContactsData(data) {
            localStorage.setItem('solivent_contacts', JSON.stringify(data));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_contacts', data);
            if (typeof triggerSilentFolderMirrorBackup === 'function') triggerSilentFolderMirrorBackup();
            renderContacts();
        }

        function getCategoryBadge(cat) {
            switch(cat) {
                case 'Clientes':
                    return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">Cliente</span>';
                case 'Proveedores':
                    return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">Proveedor</span>';
                case 'Transportistas':
                    return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">Transportista</span>';
                case 'Subcontratas':
                    return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800">Subcontrata</span>';
                case 'Equipo / Personal':
                    return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">Equipo</span>';
                default:
                    return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-600">Contacto</span>';
            }
        }

        let contactsViewMode = localStorage.getItem('solivent_contacts_view') || 'list';

        function setContactsViewMode(mode) {
            contactsViewMode = mode === 'cards' ? 'cards' : 'list';
            localStorage.setItem('solivent_contacts_view', contactsViewMode);
            renderContacts();
        }

        function importContactsFromSpreadsheet(e) {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function(evt) {
                try {
                    const data = new Uint8Array(evt.target.result);
                    const wb = XLSX.read(data, { type: 'array' });
                    const firstSheet = wb.Sheets[wb.SheetNames[0]];
                    const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
                    if (!rows.length) {
                        showToast('El archivo está vacío');
                        return;
                    }
                    const existing = getContacts();
                    let added = 0;
                    rows.forEach(r => {
                        const norm = {};
                        Object.keys(r).forEach(k => { norm[k.toLowerCase().trim()] = String(r[k] ?? '').trim(); });
                        const name = norm['nombre'] || norm['name'] || norm['contacto'] || norm['cliente'] || '';
                        const company = norm['empresa'] || norm['company'] || norm['razon social'] || norm['razón social'] || '';
                        const phone = norm['telefono'] || norm['teléfono'] || norm['phone'] || norm['movil'] || norm['móvil'] || '';
                        const phone2 = norm['telefono 2'] || norm['teléfono 2'] || norm['phone2'] || '';
                        const email = norm['email'] || norm['correo'] || norm['e-mail'] || '';
                        const category = norm['categoria'] || norm['categoría'] || norm['category'] || 'Clientes';
                        const role = norm['cargo'] || norm['role'] || norm['puesto'] || '';
                        const address = norm['direccion'] || norm['dirección'] || norm['address'] || '';
                        const notes = norm['notas'] || norm['observaciones'] || norm['notes'] || '';
                        if (!name && !company) return;
                        const finalName = name || company;
                        const already = existing.some(c =>
                            c.name.toLowerCase() === finalName.toLowerCase() &&
                            ((phone && c.phone === phone) || (email && c.email && c.email.toLowerCase() === email.toLowerCase()))
                        );
                        if (!already) {
                            existing.push({
                                id: 'cnt_' + Math.random().toString(36).substr(2, 9),
                                name: finalName,
                                company,
                                category: ['Clientes', 'Proveedores', 'Transportistas', 'Subcontratas', 'Equipo / Personal', 'Otros'].includes(category) ? category : 'Clientes',
                                role,
                                phone: phone || '-',
                                phone2,
                                email,
                                address,
                                notes
                            });
                            added++;
                        }
                    });
                    if (added > 0) {
                        saveContactsData(existing);
                        showToast(`${added} contacto(s) importado(s) correctamente`);
                    } else {
                        showToast('No se encontraron contactos nuevos para importar');
                    }
                } catch (err) {
                    console.error(err);
                    showToast('Error al leer el archivo Excel/CSV');
                } finally {
                    e.target.value = '';
                }
            };
            reader.readAsArrayBuffer(file);
        }

        function renderContacts() {
            const container = document.getElementById('contactsContainer');
            const search = document.getElementById('contactSearch').value.toLowerCase().trim();
            const categoryFilter = document.getElementById('contactCategoryFilter').value;
            const countLabel = document.getElementById('contactsCount');

            const btnList = document.getElementById('btnContactsViewList');
            const btnCards = document.getElementById('btnContactsViewCards');
            if (btnList && btnCards) {
                if (contactsViewMode === 'list') {
                    btnList.className = 'px-2.5 py-1 rounded-md font-bold text-[11px] bg-brand-600 text-white transition flex items-center gap-1';
                    btnCards.className = 'px-2.5 py-1 rounded-md font-bold text-[11px] text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex items-center gap-1';
                    container.className = 'bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-x-auto';
                } else {
                    btnCards.className = 'px-2.5 py-1 rounded-md font-bold text-[11px] bg-brand-600 text-white transition flex items-center gap-1';
                    btnList.className = 'px-2.5 py-1 rounded-md font-bold text-[11px] text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex items-center gap-1';
                    container.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4';
                }
            }

            const contacts = getContacts();
            const filtered = contacts.filter(c => {
                const matchSearch = (c.name && c.name.toLowerCase().includes(search)) ||
                                    (c.company && c.company.toLowerCase().includes(search)) ||
                                    (c.phone && c.phone.toLowerCase().includes(search)) ||
                                    (c.phone2 && c.phone2.toLowerCase().includes(search)) ||
                                    (c.email && c.email.toLowerCase().includes(search)) ||
                                    (c.role && c.role.toLowerCase().includes(search)) ||
                                    (c.address && c.address.toLowerCase().includes(search)) ||
                                    (c.notes && c.notes.toLowerCase().includes(search));
                const matchCat = categoryFilter === 'ALL' || c.category === categoryFilter;
                return matchSearch && matchCat;
            });

            const sortOrder = document.getElementById('contactSortOrder')?.value || 'name_asc';
            if (sortOrder === 'recent') {
                filtered.reverse();
            } else {
                filtered.sort((a, b) => {
                    if (sortOrder === 'company_asc') {
                        const compA = (a.company || a.name || '').trim();
                        const compB = (b.company || b.name || '').trim();
                        const cmp = compA.localeCompare(compB, 'es', { sensitivity: 'base' });
                        return cmp !== 0 ? cmp : (a.name || '').trim().localeCompare((b.name || '').trim(), 'es', { sensitivity: 'base' });
                    }
                    const cmp = (a.name || '').trim().localeCompare((b.name || '').trim(), 'es', { sensitivity: 'base' });
                    return sortOrder === 'name_desc' ? -cmp : cmp;
                });
            }

            countLabel.textContent = filtered.length;
            const footerEl = document.getElementById('contactsPaginationFooter');

            if (filtered.length === 0) {
                if (footerEl) footerEl.innerHTML = '';
                container.innerHTML = `
                    <div class="col-span-full text-center py-12 bg-white dark:bg-gray-800 rounded-2xl">
                        <i class="fa-solid fa-address-book text-gray-300 dark:text-gray-600 text-4xl mb-3"></i>
                        <p class="text-gray-500 dark:text-gray-400 text-sm font-medium">No se encontraron contactos</p>
                        <button type="button" onclick="openContactModal()" class="mt-3 px-4 py-2 bg-brand-600 text-white rounded-lg text-xs font-semibold">
                            <i class="fa-solid fa-plus mr-1"></i> Añadir Contacto
                        </button>
                    </div>
                `;
                return;
            }

            const pageInfo = paginateSuiteList('contacts', filtered);
            if (footerEl) footerEl.innerHTML = buildSuitePaginationFooterHtml('contacts', pageInfo, 'contactos');

            if (contactsViewMode === 'list') {
                container.innerHTML = `
                    <table class="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr class="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/40 text-[11px] uppercase text-gray-500 dark:text-gray-400">
                                <th class="py-2.5 px-3">Nombre / Empresa</th>
                                <th class="py-2.5 px-2">Categoría</th>
                                <th class="py-2.5 px-2">Teléfono(s)</th>
                                <th class="py-2.5 px-2">Correo Electrónico</th>
                                <th class="py-2.5 px-2 hidden lg:table-cell">Dirección / Notas</th>
                                <th class="py-2.5 px-3 text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-100 dark:divide-gray-700/60">
                            ${pageInfo.visibleItems.map(c => {
                                const cleanWa = (c.phone || '').replace(/[^0-9]/g, '').replace(/^(\d{9})$/, '34$1');
                                const extraInfo = [c.address, c.notes].filter(Boolean).join(' · ');
                                return `
                                    <tr class="hover:bg-blue-50/50 dark:hover:bg-gray-700/40 transition">
                                        <td class="py-2 px-3">
                                            <div class="flex items-center gap-2.5">
                                                <div class="w-7 h-7 rounded-lg bg-brand-50 dark:bg-gray-700 text-brand-600 dark:text-brand-400 font-bold text-xs flex items-center justify-center flex-shrink-0">
                                                    ${escapeHtml(c.name.charAt(0).toUpperCase())}
                                                </div>
                                                <div class="min-w-0">
                                                    <div class="font-bold text-gray-900 dark:text-white truncate max-w-[220px]" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</div>
                                                    ${(c.company || c.role) ? `<div class="text-[11px] text-gray-500 dark:text-gray-400 truncate max-w-[220px]" title="${escapeHtml([c.company, c.role].filter(Boolean).join(' · '))}">${escapeHtml([c.company, c.role].filter(Boolean).join(' · '))}</div>` : ''}
                                                </div>
                                            </div>
                                        </td>
                                        <td class="py-2 px-2 whitespace-nowrap">${getCategoryBadge(c.category)}</td>
                                        <td class="py-2 px-2 whitespace-nowrap font-mono">
                                            ${c.phone && c.phone !== '-' ? `
                                                <div class="inline-flex items-center gap-1">
                                                    <a href="tel:${escapeHtml(c.phone)}" class="font-semibold text-gray-800 dark:text-gray-200 hover:text-brand-600">${escapeHtml(c.phone)}</a>
                                                    <button type="button" onclick="copyText('${escapeJs(c.phone)}', 'Teléfono copiado')" class="text-gray-400 hover:text-brand-600 p-0.5" title="Copiar teléfono"><i class="fa-regular fa-copy text-[11px]"></i></button>
                                                </div>
                                            ` : '<span class="text-gray-400">-</span>'}
                                            ${c.phone2 ? `<div class="text-[10px] text-gray-400">${escapeHtml(c.phone2)}</div>` : ''}
                                        </td>
                                        <td class="py-2 px-2 max-w-[210px] truncate">
                                            ${c.email ? `
                                                <div class="inline-flex items-center gap-1 max-w-full">
                                                    <button type="button" onclick="openSuiteMailCompose({ to: '${escapeJs(c.email)}' })" class="font-semibold text-brand-600 dark:text-brand-400 hover:underline truncate" title="Redactar correo a ${escapeHtml(c.email)}">${escapeHtml(c.email)}</button>
                                                    <button type="button" onclick="copyText('${escapeJs(c.email)}', 'Email copiado')" class="text-gray-400 hover:text-brand-600 p-0.5 flex-shrink-0" title="Copiar email"><i class="fa-regular fa-copy text-[11px]"></i></button>
                                                </div>
                                            ` : '<span class="text-gray-400">-</span>'}
                                        </td>
                                        <td class="py-2 px-2 hidden lg:table-cell max-w-[220px] truncate text-gray-500 dark:text-gray-400" title="${escapeHtml(extraInfo)}">
                                            ${escapeHtml(extraInfo || '-')}
                                        </td>
                                        <td class="py-2 px-3 text-right whitespace-nowrap">
                                            <div class="inline-flex items-center gap-1">
                                                ${cleanWa.length >= 9 ? `<a href="https://wa.me/${cleanWa}" target="_blank" rel="noopener noreferrer" class="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-gray-700 rounded-lg transition" title="Abrir WhatsApp"><i class="fa-brands fa-whatsapp"></i></a>` : ''}
                                                <button type="button" onclick="openQuickMessageModal({ cliente: '${escapeJs(c.company || c.name)}', contacto: '${escapeJs(c.name)}', email: '${escapeJs(c.email || '')}', phone: '${escapeJs(c.phone || '')}' })" class="p-1.5 text-sky-600 hover:bg-sky-50 dark:hover:bg-gray-700 rounded-lg transition" title="Enviar mensaje rápido"><i class="fa-solid fa-comment-dots"></i></button>
                                                <button type="button" onclick="editContact('${escapeJs(c.id)}')" class="p-1.5 text-gray-500 hover:text-brand-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition" title="Editar"><i class="fa-solid fa-pen"></i></button>
                                                <button type="button" onclick="deleteContact('${escapeJs(c.id)}')" class="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-gray-700 rounded-lg transition" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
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

            container.innerHTML = pageInfo.visibleItems.map(c => `
                <div class="contact-card bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm hover:border-brand-300 dark:hover:border-brand-600 hover:shadow-md transition flex flex-col justify-between space-y-3">
                    <div>
                        <div class="flex justify-between items-start gap-2">
                            <div class="flex items-start space-x-2.5 min-w-0 flex-1">
                                <div class="w-9 h-9 bg-brand-50 dark:bg-gray-700 text-brand-600 dark:text-brand-400 rounded-xl flex items-center justify-center font-bold text-sm shadow-inner flex-shrink-0">
                                    ${escapeHtml(c.name.charAt(0).toUpperCase())}
                                </div>
                                <div class="min-w-0 flex-1">
                                    <h4 class="font-bold text-gray-900 dark:text-white text-sm leading-snug truncate" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</h4>
                                    ${c.company ? `<p class="text-xs text-gray-500 dark:text-gray-400 font-medium truncate" title="${escapeHtml(c.company)}"><i class="fa-solid fa-building mr-1 text-gray-400"></i> ${escapeHtml(c.company)}</p>` : ''}
                                    ${c.role ? `<p class="text-[11px] text-gray-400 italic truncate">${escapeHtml(c.role)}</p>` : ''}
                                </div>
                            </div>
                            <div class="flex flex-col items-end gap-1 flex-shrink-0">
                                ${getCategoryBadge(c.category)}
                                <div class="flex items-center space-x-1">
                                    <button type="button" onclick="editContact('${escapeJs(c.id)}')" class="p-1 text-gray-400 hover:text-brand-600 transition" title="Editar"><i class="fa-solid fa-pen text-xs"></i></button>
                                    <button type="button" onclick="deleteContact('${escapeJs(c.id)}')" class="p-1 text-gray-400 hover:text-red-500 transition" title="Eliminar"><i class="fa-solid fa-trash-can text-xs"></i></button>
                                </div>
                            </div>
                        </div>

                        <div class="mt-3 space-y-1.5 text-xs">
                            <div class="flex items-center justify-between bg-gray-50 dark:bg-gray-700/40 px-2.5 py-1.5 rounded-lg border border-gray-100 dark:border-gray-700">
                                <span class="text-gray-500 dark:text-gray-400 font-medium"><i class="fa-solid fa-phone text-brand-600 mr-1"></i> Tel:</span>
                                <div class="flex items-center space-x-1.5 min-w-0">
                                    <a href="tel:${escapeHtml(c.phone)}" class="font-mono font-semibold text-gray-800 dark:text-gray-200 hover:text-brand-600 truncate">${escapeHtml(c.phone)}</a>
                                    <button type="button" onclick="copyText('${escapeJs(c.phone)}', 'Teléfono copiado')" class="p-0.5 text-gray-400 hover:text-brand-600" title="Copiar"><i class="fa-regular fa-copy"></i></button>
                                </div>
                            </div>
                            ${c.email ? `
                            <div class="flex items-center justify-between bg-gray-50 dark:bg-gray-700/40 px-2.5 py-1.5 rounded-lg border border-gray-100 dark:border-gray-700">
                                <span class="text-gray-500 dark:text-gray-400 font-medium"><i class="fa-solid fa-envelope text-brand-600 mr-1"></i> Email:</span>
                                <div class="flex items-center space-x-1.5 min-w-0">
                                    <button type="button" onclick="openSuiteMailCompose({ to: '${escapeJs(c.email)}' })" class="font-semibold text-brand-600 dark:text-brand-400 hover:underline truncate max-w-[150px]" title="${escapeHtml(c.email)}">${escapeHtml(c.email)}</button>
                                    <button type="button" onclick="copyText('${escapeJs(c.email)}', 'Email copiado')" class="p-0.5 text-gray-400 hover:text-brand-600" title="Copiar"><i class="fa-regular fa-copy"></i></button>
                                </div>
                            </div>` : ''}
                            ${c.address ? `<div class="text-[11px] text-gray-500 dark:text-gray-400 truncate px-1" title="${escapeHtml(c.address)}"><i class="fa-solid fa-location-dot text-brand-600 mr-1"></i>${escapeHtml(c.address)}</div>` : ''}
                            ${c.notes ? `<div class="text-[11px] text-gray-500 dark:text-gray-400 italic truncate px-1" title="${escapeHtml(c.notes)}"><i class="fa-regular fa-comment-dots mr-1"></i>${escapeHtml(c.notes)}</div>` : ''}
                        </div>
                    </div>

                    <div class="pt-2 border-t border-gray-100 dark:border-gray-700 flex gap-2">
                        <a href="tel:${escapeHtml(c.phone)}" class="flex-1 py-1.5 px-2.5 bg-brand-50 hover:bg-brand-100 dark:bg-gray-700 text-brand-700 dark:text-brand-300 font-semibold rounded-xl text-xs transition border border-brand-200 dark:border-gray-600 flex items-center justify-center gap-1">
                            <i class="fa-solid fa-phone"></i> <span>Llamar</span>
                        </a>
                        ${c.email ? `
                        <button type="button" onclick="openSuiteMailCompose({ to: '${escapeJs(c.email)}' })" class="flex-1 py-1.5 px-2.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-xl text-xs transition shadow flex items-center justify-center gap-1">
                            <i class="fa-solid fa-paper-plane"></i> <span>Correo Suite</span>
                        </button>` : ''}
                    </div>
                </div>
            `).join('');
        }

        function openContactModal(editId = null) {
            const modal = document.getElementById('contactModal');
            document.getElementById('contactForm').reset();
            document.getElementById('contactId').value = '';
            document.getElementById('contactModalTitle').innerText = editId ? 'Editar Contacto' : 'Añadir Contacto';

            if (editId) {
                const contacts = getContacts();
                const c = contacts.find(item => item.id === editId);
                if (c) {
                    document.getElementById('contactId').value = c.id;
                    document.getElementById('contactName').value = c.name || '';
                    document.getElementById('contactCompany').value = c.company || '';
                    document.getElementById('contactCategory').value = c.category || 'Clientes';
                    document.getElementById('contactRole').value = c.role || '';
                    document.getElementById('contactPhone').value = c.phone || '';
                    document.getElementById('contactPhone2').value = c.phone2 || '';
                    document.getElementById('contactEmail').value = c.email || '';
                    document.getElementById('contactAddress').value = c.address || '';
                    document.getElementById('contactNotes').value = c.notes || '';
                }
            }
            modal.classList.remove('hidden');
        }

        function closeContactModal() {
            document.getElementById('contactModal').classList.add('hidden');
        }

        function editContact(id) {
            openContactModal(id);
        }

        function deleteContact(id) {
            if (confirm('¿Deseas eliminar este contacto de tu agenda?')) {
                let contacts = getContacts().filter(c => c.id !== id);
                saveContactsData(contacts);
                showToast('Contacto eliminado');
            }
        }

        function saveContact(e) {
            e.preventDefault();
            const id = document.getElementById('contactId').value;
            const name = document.getElementById('contactName').value.trim();
            const company = document.getElementById('contactCompany').value.trim();
            const category = document.getElementById('contactCategory').value;
            const role = document.getElementById('contactRole').value.trim();
            const phone = document.getElementById('contactPhone').value.trim();
            const phone2 = document.getElementById('contactPhone2').value.trim();
            const email = document.getElementById('contactEmail').value.trim();
            const address = document.getElementById('contactAddress').value.trim();
            const notes = document.getElementById('contactNotes').value.trim();

            let contacts = getContacts();
            const normPhone = phone.replace(/\s+/g, '');
            const normEmail = email.toLowerCase();
            const duplicate = contacts.find(c => c.id !== id && (
                (normPhone && normPhone !== '-' && (c.phone || '').replace(/\s+/g, '') === normPhone) ||
                (normEmail && (c.email || '').toLowerCase() === normEmail)
            ));
            if (duplicate) {
                const okDup = confirm(`Ya existe un contacto similar en la agenda ("${duplicate.name}").\n\n¿Deseas guardar este contacto igualmente?`);
                if (!okDup) return;
            }
            if (id) {
                contacts = contacts.map(c => c.id === id ? {
                    id, name, company, category, role, phone, phone2, email, address, notes
                } : c);
            } else {
                contacts.push({
                    id: Math.random().toString(36).substr(2, 9),
                    name, company, category, role, phone, phone2, email, address, notes
                });
            }

            saveContactsData(contacts);
            closeContactModal();
            showToast('Contacto guardado');
        }

        function exportContactsJSON() {
            const contacts = getContacts();
            const blob = new Blob([JSON.stringify(contacts, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `agenda_contactos_solivent_${new Date().toISOString().slice(0,10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Copia de contactos descargada');
        }

        function exportContactsCSV() {
            const contacts = getContacts();
            if (contacts.length === 0) {
                showToast('No hay contactos para exportar');
                return;
            }

            const safeCsvCell = (val) => {
                let s = String(val || '');
                if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
                return `"${s.replace(/"/g, '""')}"`;
            };
            const headers = ['Nombre', 'Empresa', 'Categoria', 'Cargo', 'Telefono', 'Telefono2', 'Email', 'Direccion', 'Notas'];
            const rows = contacts.map(c => [
                safeCsvCell(c.name),
                safeCsvCell(c.company),
                safeCsvCell(c.category),
                safeCsvCell(c.role),
                safeCsvCell(c.phone),
                safeCsvCell(c.phone2),
                safeCsvCell(c.email),
                safeCsvCell(c.address),
                safeCsvCell(c.notes)
            ]);

            const csvContent = '﻿' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\r\n');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `agenda_contactos_solivent_${new Date().toISOString().slice(0,10)}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Contactos exportados en CSV');
        }

        function importContacts(e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (evt) => {
                try {
                    const imported = JSON.parse(evt.target.result);
                    if (Array.isArray(imported)) {
                        saveContactsData(imported);
                        showToast('Contactos restaurados correctamente');
                    } else {
                        showToast('El archivo no tiene el formato JSON de contactos válido');
                    }
                } catch (err) {
                    showToast('Error al leer el archivo JSON');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        }
