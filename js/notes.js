// --- LÓGICA MÓDULO NOTAS, AVISOS Y CALENDARIO ---
        let notesList = [];
        let calendarInstance = null;
        let draggedNoteId = null;
        let alertSupervisorTimer = null;
        let activePopupNoteId = null;

        const NOTE_RECURRENCE_LABELS = {
            none: 'No se repite',
            daily: 'Todos los días',
            weekly: 'Todas las semanas',
            monthly: 'Todos los meses',
            yearly: 'Todos los años'
        };

        function toggleNoteRecurrenceEnd() {
            const rec = document.getElementById('noteRecurrence')?.value || 'none';
            const endEl = document.getElementById('noteRecurrenceEnd');
            const wrap = document.getElementById('noteRecurrenceEndWrapper');
            const enabled = rec !== 'none';
            if (endEl) {
                endEl.disabled = !enabled;
                if (!enabled) endEl.value = '';
            }
            if (wrap) wrap.classList.toggle('opacity-50', !enabled);
        }

        function advanceDateByRecurrence(dateStr, recurrence) {
            if (!dateStr || !recurrence || recurrence === 'none') return dateStr;
            const hasTime = String(dateStr).includes('T');
            const dPart = hasTime ? dateStr.split('T')[0] : dateStr;
            const tPart = hasTime ? dateStr.split('T')[1] : '';
            const d = new Date(dPart + 'T00:00:00');
            if (isNaN(d.getTime())) return dateStr;
            if (recurrence === 'daily') d.setDate(d.getDate() + 1);
            else if (recurrence === 'weekly') d.setDate(d.getDate() + 7);
            else if (recurrence === 'monthly') d.setMonth(d.getMonth() + 1);
            else if (recurrence === 'yearly') d.setFullYear(d.getFullYear() + 1);
            const nextDate = formatDateLocalISO(d);
            return hasTime ? `${nextDate}T${tPart}` : nextDate;
        }

        function expandRecurringNoteEvents(n, colorHex) {
            const baseStart = n.datetime || n.date;
            if (!baseStart) return [];
            const isAllDay = Boolean(n.allDay) || !String(baseStart).includes('T');
            const rec = n.recurrence || 'none';
            const baseEvent = {
                id: n.id,
                title: rec !== 'none' ? `↻ ${n.title}` : n.title,
                start: baseStart,
                allDay: isAllDay,
                backgroundColor: colorHex,
                borderColor: colorHex,
                extendedProps: { source: 'note', recurrence: rec }
            };
            if (rec === 'none') return [baseEvent];

            const events = [];
            const hasEnd = Boolean(n.recurrenceEnd);
            const endLimit = hasEnd ? n.recurrenceEnd : null;
            // Generar hasta 2 años hacia adelante para mantener el calendario ágil
            const horizon = new Date();
            horizon.setFullYear(horizon.getFullYear() + 2);
            const horizonIso = formatDateLocalISO(horizon);
            const maxIso = (endLimit && endLimit < horizonIso) ? endLimit : horizonIso;
            const maxOccurrences = rec === 'daily' ? 180 : 104;

            let cur = baseStart;
            for (let i = 0; i < maxOccurrences; i++) {
                const curDateOnly = String(cur).includes('T') ? String(cur).split('T')[0] : String(cur);
                if (curDateOnly > maxIso) break;
                events.push({
                    ...baseEvent,
                    id: n.id,
                    start: cur
                });
                const next = advanceDateByRecurrence(cur, rec);
                if (next === cur) break;
                cur = next;
            }
            return events.length ? events : [baseEvent];
        }

        function formatDateLocalISO(d) {
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        }

        function toggleNoteAllDay(isAllDay) {
            const timeEl = document.getElementById('noteTime');
            const wrap = document.getElementById('noteTimeWrapper');
            if (timeEl) {
                timeEl.disabled = Boolean(isAllDay);
                if (isAllDay) timeEl.value = '';
            }
            if (wrap) {
                wrap.classList.toggle('opacity-50', Boolean(isAllDay));
            }
            document.querySelectorAll('.note-quick-time').forEach(btn => {
                btn.disabled = Boolean(isAllDay);
                btn.classList.toggle('opacity-40', Boolean(isAllDay));
                btn.classList.toggle('pointer-events-none', Boolean(isAllDay));
            });
            updateNoteDateTimePreview();
        }

        function setQuickNoteDate(offsetDays) {
            const d = new Date();
            d.setDate(d.getDate() + offsetDays);
            const dateEl = document.getElementById('noteDate');
            if (dateEl) dateEl.value = formatDateLocalISO(d);
            updateNoteDateTimePreview();
        }

        function setQuickNoteNextMonday() {
            const d = new Date();
            const dow = d.getDay(); // 0=Dom, 1=Lun
            const daysUntil = dow === 1 ? 7 : ((8 - dow) % 7);
            d.setDate(d.getDate() + daysUntil);
            const dateEl = document.getElementById('noteDate');
            if (dateEl) dateEl.value = formatDateLocalISO(d);
            updateNoteDateTimePreview();
        }

        function setQuickNoteTime(hhmm) {
            const allDayEl = document.getElementById('noteAllDay');
            if (allDayEl && allDayEl.checked) {
                allDayEl.checked = false;
                toggleNoteAllDay(false);
                document.getElementById('noteRecurrence').value = 'none';
                document.getElementById('noteRecurrenceEnd').value = '';
                toggleNoteRecurrenceEnd();
            }
            const timeEl = document.getElementById('noteTime');
            if (timeEl) timeEl.value = hhmm;
            updateNoteDateTimePreview();
        }

        function clearNoteDateTime() {
            const dateEl = document.getElementById('noteDate');
            const timeEl = document.getElementById('noteTime');
            const allDayEl = document.getElementById('noteAllDay');
            if (dateEl) dateEl.value = '';
            if (timeEl) timeEl.value = '';
            if (allDayEl) {
                allDayEl.checked = false;
                toggleNoteAllDay(false);
            }
            updateNoteDateTimePreview();
        }

        function updateNoteDateTimePreview() {
            const dateVal = document.getElementById('noteDate')?.value || '';
            const timeVal = document.getElementById('noteTime')?.value || '';
            const allDay = Boolean(document.getElementById('noteAllDay')?.checked);
            const recurrence = document.getElementById('noteRecurrence')?.value || 'none';
            const recurrenceEnd = recurrence !== 'none' ? (document.getElementById('noteRecurrenceEnd')?.value || '') : '';
            const hiddenDt = document.getElementById('noteDateTime');
            const preview = document.getElementById('noteDateTimePreview');

            if (!dateVal) {
                if (hiddenDt) hiddenDt.value = '';
                if (preview) preview.textContent = 'Sin fecha ni aviso programado';
                return;
            }
            if (allDay) {
                if (hiddenDt) hiddenDt.value = dateVal;
                const d = new Date(dateVal + 'T00:00:00');
                const str = isNaN(d) ? dateVal : d.toLocaleDateString('es-ES', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
                if (preview) preview.textContent = `Aviso programado: ${str} (Todo el día)`;
                return;
            }
            const combined = timeVal ? `${dateVal}T${timeVal}` : dateVal;
            if (hiddenDt) hiddenDt.value = combined;
            const d = new Date(dateVal + 'T00:00:00');
            const str = isNaN(d) ? dateVal : d.toLocaleDateString('es-ES', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
            if (preview) preview.textContent = timeVal ? `Aviso programado: ${str} a las ${timeVal}` : `Aviso programado: ${str} (sin hora específica)`;
        }

        function confirmDateTimeSelection() {
            const dtInput = document.getElementById('noteDateTime');
            if (dtInput) {
                dtInput.blur(); // Cierra el selector emergente del navegador
                if (dtInput.value) {
                    showToast('Fecha y hora fijadas');
                }
            }
        }

        function getNotes() {
            const stored = localStorage.getItem('solivent_notes');
            if (!stored) return [];
            return JSON.parse(stored);
        }

        function saveNotesData(data) {
            localStorage.setItem('solivent_notes', JSON.stringify(data));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_notes', data);
            notesList = data;
            renderNotes();
            updateCalendarEvents();
            renderHomeAlerts();
            startAlertSupervisor();
        }

        function initCalendar() {
            const calendarEl = document.getElementById('calendarContainer');
            if (!calendarEl || calendarInstance) return;

            calendarInstance = new FullCalendar.Calendar(calendarEl, {
                firstDay: 1,
                initialView: 'dayGridMonth',
                locale: 'es',
                headerToolbar: {
                    left: 'prev,next today',
                    center: 'title',
                    right: 'dayGridMonth,timeGridWeek'
                },
                buttonText: { today: 'Hoy', month: 'Mes', week: 'Semana' },
                editable: true,
                events: getCalendarEvents(),
                eventClick: function(info) {
                    const ext = info.event.extendedProps || {};
                    if (ext.source === 'maquinaria' && ext.machineId) {
                        switchTab('maquinaria');
                        switchMaqSubTool('cat_maq');
                        if (typeof editMaqCatalogItem === 'function') {
                            setTimeout(() => editMaqCatalogItem(ext.machineId), 80);
                        }
                        return;
                    }
                    editNote(info.event.id);
                }
            });
            calendarInstance.render();
        }

        let activeCalendarColorFilter = 'ALL';

        function setCalendarColorFilter(filterVal) {
            activeCalendarColorFilter = filterVal || 'ALL';
            document.querySelectorAll('.cal-filter-btn').forEach(btn => {
                const f = btn.getAttribute('data-cal-filter');
                if (f === activeCalendarColorFilter) {
                    btn.classList.add('ring-2', 'ring-brand-500', 'shadow-xs');
                    if (f === 'ALL') btn.className = 'cal-filter-btn px-2.5 py-1 rounded-lg font-bold text-[11px] bg-brand-600 text-white transition ring-2 ring-brand-400';
                } else {
                    btn.classList.remove('ring-2', 'ring-brand-500', 'ring-brand-400', 'shadow-xs');
                    if (f === 'ALL') btn.className = 'cal-filter-btn px-2.5 py-1 rounded-lg font-bold text-[11px] bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 transition';
                }
            });
            updateCalendarEvents();
        }

        function getCalendarEvents() {
            const noteEvents = (activeCalendarColorFilter === 'maquinaria')
                ? []
                : notesList
                    .filter(n => (n.datetime || n.date) && (activeCalendarColorFilter === 'ALL' || (n.color || 'blue') === activeCalendarColorFilter))
                    .flatMap(n => expandRecurringNoteEvents(n, getColorHex(n.color)));

            const maqEvents = [];
            if ((activeCalendarColorFilter === 'ALL' || activeCalendarColorFilter === 'maquinaria') && typeof getMaqCatalog === 'function') {
                (getMaqCatalog() || []).forEach(m => {
                    const entries = [
                        { date: m.itvDate, label: 'ITV', color: '#8b5cf6' },
                        { date: m.insuranceDate, label: 'Seguro', color: '#ea580c' },
                        { date: m.maintDate, label: 'Revisión', color: '#0d9488' }
                    ];
                    entries.forEach(item => {
                        if (item.date) {
                            maqEvents.push({
                                id: `maq_${m.id}_${item.label}`,
                                title: `🚜 ${item.label}: [${m.code}] ${m.name}`,
                                start: item.date,
                                allDay: true,
                                editable: false,
                                backgroundColor: item.color,
                                borderColor: item.color,
                                extendedProps: { source: 'maquinaria', machineId: m.id }
                            });
                        }
                    });
                });
            }

            return [...noteEvents, ...maqEvents];
        }

        function updateCalendarEvents() {
            if (!calendarInstance) return;
            calendarInstance.removeAllEvents();
            calendarInstance.addEventSource(getCalendarEvents());
        }

        function getColorHex(color) {
            switch (color) {
                case 'red': return '#ef4444';
                case 'amber': return '#f59e0b';
                case 'green': return '#10b981';
                case 'blue': default: return '#3b82f6';
            }
        }

        function getColorClasses(color) {
            switch (color) {
                case 'red': return 'border-l-4 border-l-red-500 bg-red-50/50 dark:bg-red-900/10';
                case 'amber': return 'border-l-4 border-l-amber-500 bg-amber-50/50 dark:bg-amber-900/10';
                case 'green': return 'border-l-4 border-l-green-500 bg-green-50/50 dark:bg-green-900/10';
                case 'blue': default: return 'border-l-4 border-l-blue-500 bg-blue-50/50 dark:bg-blue-900/10';
            }
        }

        function getAntelacionMs(val, unit) {
            const n = Math.max(0, parseInt(val, 10) || 0);
            switch (unit) {
                case 'minutes': return n * 60 * 1000;
                case 'hours': return n * 60 * 60 * 1000;
                case 'days': return n * 24 * 60 * 60 * 1000;
                case 'weeks': return n * 7 * 24 * 60 * 60 * 1000;
                case 'months': return n * 30 * 24 * 60 * 60 * 1000;
                default: return 0;
            }
        }

        function renderNotes() {
            const board = document.getElementById('notesBoard');
            const badge = document.getElementById('notesCountBadge');
            const searchInput = document.getElementById('noteSearch');
            const search = searchInput ? searchInput.value.toLowerCase().trim() : '';

            const allNotes = getNotes();
            const textFilteredNotes = allNotes.filter(n => 
                n.title.toLowerCase().includes(search) || 
                (n.content && n.content.toLowerCase().includes(search))
            );
            const filteredNotes = applySuiteDateFilterAndSort('notes', textFilteredNotes, n => n.datetime || n.date || '');

            badge.textContent = filteredNotes.length;
            const footerEl = document.getElementById('notesPaginationFooter');

            if (filteredNotes.length === 0) {
                if (footerEl) footerEl.innerHTML = '';
                board.innerHTML = `
                    <div class="text-center py-10 text-gray-400 dark:text-gray-500">
                        <i class="fa-regular fa-note-sticky text-3xl mb-2"></i>
                        <p class="text-xs">${(search || hasActiveSuiteDateFilter('notes')) ? 'No hay coincidencia con el filtro aplicado' : 'Sin notas registradas'}</p>
                    </div>
                `;
                return;
            }

            const isSearching = search.length > 0 || hasActiveSuiteDateFilter('notes') || (suiteDateFilterState.notes && suiteDateFilterState.notes.sortOrder !== 'desc');
            const pageInfo = paginateSuiteList('notes', filteredNotes);
            if (footerEl) footerEl.innerHTML = buildSuitePaginationFooterHtml('notes', pageInfo, 'anotaciones');

            board.innerHTML = pageInfo.visibleItems.map(n => {
                const dateText = (typeof formatDateES === 'function') ? formatDateES(n.datetime || n.date || '') : (n.datetime ? n.datetime.replace('T', ' a las ') : (n.date || ''));
                return `
                    <div draggable="${!isSearching}" data-id="${n.id}" class="note-card ${getColorClasses(n.color)} bg-white dark:bg-gray-800 p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm ${!isSearching ? 'cursor-grab active:cursor-grabbing' : ''} hover:shadow-md transition group">
                        <div class="flex justify-between items-start gap-2">
                            <div class="flex items-center space-x-2 min-w-0">
                                ${!isSearching ? `<i class="fa-solid fa-grip-vertical text-gray-300 dark:text-gray-600 group-hover:text-gray-500 text-xs flex-shrink-0"></i>` : ''}
                                <h4 class="font-bold text-gray-900 dark:text-white text-sm truncate">${escapeHtml(n.title)}</h4>
                            </div>
                            <div class="flex items-center space-x-1 flex-shrink-0">
                                <button onclick="editNote('${n.id}')" class="p-1 text-gray-400 hover:text-brand-600 rounded text-xs" title="Editar"><i class="fa-solid fa-pen"></i></button>
                                <button onclick="deleteNote('${n.id}')" class="p-1 text-gray-400 hover:text-red-500 rounded text-xs" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
                            </div>
                        </div>
                        ${n.content ? `<p class="text-xs text-gray-600 dark:text-gray-300 mt-2 whitespace-pre-line">${escapeHtml(n.content)}</p>` : ''}
                        ${n.projectId ? `<div class="mt-2">
                            <button type="button" onclick="openLinkedProjectFromNote('${escapeJs(n.projectId)}')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold transition" title="Abrir ficha de este proyecto">
                                <i class="fa-solid fa-folder-open text-[10px]"></i> ${escapeHtml(n.projectCode || 'Ver Proyecto')}
                            </button>
                        </div>` : ''}
                        ${dateText ? `<div class="mt-2.5 pt-2 border-t border-gray-100 dark:border-gray-700/50 flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 font-medium">
                            <span><i class="fa-regular fa-clock mr-1 text-brand-600"></i> ${dateText}</span>
                            <span class="flex items-center gap-1">
                                ${(n.recurrence && n.recurrence !== 'none') ? `<span class="text-[10px] bg-purple-50 text-purple-700 dark:bg-purple-900/40 dark:text-purple-200 px-1.5 py-0.5 rounded border border-purple-200 dark:border-purple-700"><i class="fa-solid fa-repeat mr-0.5"></i>${NOTE_RECURRENCE_LABELS[n.recurrence] || n.recurrence}</span>` : ''}
                                ${n.alertVal > 0 ? `<span class="text-[10px] bg-brand-50 text-brand-700 px-1.5 py-0.5 rounded border border-brand-200"><i class="fa-solid fa-bell mr-1"></i>-${n.alertVal} ${n.alertUnit}</span>` : ''}
                            </span>
                        </div>` : ''}
                    </div>
                `;
            }).join('');

            if (!isSearching) initNotesDragAndDrop();
        }

        function initNotesDragAndDrop() {
            const cards = document.querySelectorAll('.note-card');
            cards.forEach(card => {
                card.addEventListener('dragstart', (e) => {
                    draggedNoteId = card.getAttribute('data-id');
                    card.classList.add('opacity-40');
                    e.dataTransfer.effectAllowed = 'move';
                });
                card.addEventListener('dragend', () => {
                    card.classList.remove('opacity-40');
                    cards.forEach(c => c.classList.remove('border-brand-500'));
                    draggedNoteId = null;
                });
                card.addEventListener('dragover', (e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                });
                card.addEventListener('drop', (e) => {
                    e.preventDefault();
                    const targetId = card.getAttribute('data-id');
                    if (draggedNoteId && targetId && draggedNoteId !== targetId) {
                        reorderNotes(draggedNoteId, targetId);
                    }
                });
            });
        }

        function reorderNotes(fromId, toId) {
            let notes = getNotes();
            const fromIndex = notes.findIndex(p => p.id === fromId);
            const toIndex = notes.findIndex(p => p.id === toId);
            if (fromIndex !== -1 && toIndex !== -1) {
                const [moved] = notes.splice(fromIndex, 1);
                notes.splice(toIndex, 0, moved);
                saveNotesData(notes);
            }
        }

        function openNoteModal(editId = null) {
            const modal = document.getElementById('noteModal');
            document.getElementById('noteForm').reset();
            document.getElementById('noteId').value = '';
            document.getElementById('noteModalTitle').innerText = editId ? 'Editar Anotación' : 'Nueva Anotación';

            if (editId) {
                const notes = getNotes();
                const n = notes.find(item => item.id === editId);
                if (n) {
                    document.getElementById('noteId').value = n.id;
                    document.getElementById('noteTitle').value = n.title;
                    document.getElementById('noteContent').value = n.content || '';
                    const rawDt = n.datetime || n.date || '';
                    const isAllDayNote = Boolean(n.allDay) || (rawDt && !rawDt.includes('T'));
                    const datePart = rawDt.includes('T') ? rawDt.split('T')[0] : rawDt;
                    const timePart = (!isAllDayNote && rawDt.includes('T')) ? rawDt.split('T')[1].slice(0, 5) : '';
                    document.getElementById('noteDate').value = datePart || '';
                    document.getElementById('noteTime').value = timePart || '';
                    document.getElementById('noteAllDay').checked = Boolean(isAllDayNote);
                    toggleNoteAllDay(Boolean(isAllDayNote));
                    document.getElementById('noteRecurrence').value = n.recurrence || 'none';
                    document.getElementById('noteRecurrenceEnd').value = n.recurrenceEnd || '';
                    toggleNoteRecurrenceEnd();
                    document.getElementById('noteColor').value = n.color || 'blue';
                    document.getElementById('noteAlertValue').value = n.alertVal !== undefined ? n.alertVal : 0;
                    document.getElementById('noteAlertUnit').value = n.alertUnit || 'exact';
                }
            } else {
                document.getElementById('noteAlertValue').value = 0;
                document.getElementById('noteAlertUnit').value = 'exact';
                document.getElementById('noteDate').value = '';
                document.getElementById('noteTime').value = '';
                document.getElementById('noteAllDay').checked = false;
                toggleNoteAllDay(false);
            }
            modal.classList.remove('hidden');
        }

        function closeNoteModal() {
            document.getElementById('noteModal').classList.add('hidden');
            window._pendingCalendarProjectId = null;
        }

        function saveNote(e) {
            e.preventDefault();
            const id = document.getElementById('noteId').value;
            const title = document.getElementById('noteTitle').value.trim();
            const content = document.getElementById('noteContent').value.trim();
            const dateVal = document.getElementById('noteDate')?.value || '';
            const timeVal = document.getElementById('noteTime')?.value || '';
            const allDay = Boolean(document.getElementById('noteAllDay')?.checked);
            const datetime = dateVal ? (allDay || !timeVal ? dateVal : `${dateVal}T${timeVal}`) : '';
            const color = document.getElementById('noteColor').value;
            const alertVal = document.getElementById('noteAlertValue').value;
            const alertUnit = document.getElementById('noteAlertUnit').value;

            let alertTimestamp = null;
            if (datetime) {
                const eventMs = new Date(datetime).getTime();
                alertTimestamp = eventMs - getAntelacionMs(alertVal, alertUnit);
            }

            let pendingPrjCode = '';
            if (window._pendingCalendarProjectId && typeof getProjectsList === 'function') {
                const linkedPrj = getProjectsList().find(p => p.id === window._pendingCalendarProjectId);
                if (linkedPrj) pendingPrjCode = linkedPrj.code || '';
            }

            let notes = getNotes();
            if (id) {
                notes = notes.map(n => n.id === id ? {
                    ...n,
                    id, title, content, datetime, allDay, recurrence, recurrenceEnd, color,
                    alertVal, alertUnit, alertTimestamp,
                    dismissed: false
                } : n);
            } else {
                notes.push({
                    id: Math.random().toString(36).substr(2, 9),
                    title, content, datetime, allDay, recurrence, recurrenceEnd, color,
                    alertVal, alertUnit, alertTimestamp,
                    dismissed: false,
                    ...(window._pendingCalendarProjectId ? {
                        projectId: window._pendingCalendarProjectId,
                        projectCode: pendingPrjCode
                    } : {})
                });
            }

            saveNotesData(notes);
            closeNoteModal();
            if (typeof handleProjectNoteSavedCallback === 'function' && window._pendingCalendarProjectId) {
                handleProjectNoteSavedCallback(window._pendingCalendarProjectId, title, datetime);
            } else {
                showToast('Anotación guardada');
            }
        }

        function openLinkedProjectFromNote(prjId) {
            if (!prjId) return;
            const exists = typeof getProjectsList === 'function' && getProjectsList().some(p => p.id === prjId);
            if (!exists) {
                showToast('El proyecto asociado ya no existe');
                return;
            }
            switchTab('proyectos');
            setTimeout(() => {
                if (typeof getCurrentPrjSession === 'function' && !getCurrentPrjSession()) {
                    showToast('Inicia sesión con tu usuario de Proyectos para abrir la ficha');
                    return;
                }
                if (typeof openProjectDetailModal === 'function') openProjectDetailModal(prjId);
            }, 80);
        }

        function removeNotesLinkedToProject(prj) {
            if (!prj) return 0;
            const notes = getNotes();
            const remaining = notes.filter(n => {
                const byId = n.projectId && n.projectId === prj.id;
                const byCode = prj.code && (
                    (n.title && n.title.includes(`[${prj.code}]`)) ||
                    (n.projectCode && n.projectCode === prj.code)
                );
                return !byId && !byCode;
            });
            const removedCount = notes.length - remaining.length;
            if (removedCount > 0) {
                saveNotesData(remaining);
                if (typeof renderHomeAlerts === 'function') renderHomeAlerts();
            }
            return removedCount;
        }

        function editNote(id) {
            openNoteModal(id);
        }

        function deleteNote(id) {
            if (confirm('¿Eliminar esta anotación?')) {
                let notes = getNotes().filter(n => n.id !== id);
                saveNotesData(notes);
                showToast('Nota eliminada');
            }
        }

        function exportNotes() {
            const notes = getNotes();
            if (notes.length === 0) {
                showToast('No hay notas para exportar');
                return;
            }
            const blob = new Blob([JSON.stringify(notes, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `backup_notas_solivent_${new Date().toISOString().slice(0,10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Copia de seguridad descargada');
        }

        function importNotes(e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (evt) => {
                try {
                    const imported = JSON.parse(evt.target.result);
                    if (Array.isArray(imported)) {
                        saveNotesData(imported);
                        showToast('Notas restauradas');
                    } else {
                        showToast('El archivo no contiene un formato válido');
                    }
                } catch (err) {
                    showToast('Error al procesar el archivo');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        }

        // --- SUPERVISOR DINÁMICO DE ALERTAS (ADAPTA SU FRECUENCIA) ---
        function startAlertSupervisor() {
            if (alertSupervisorTimer) clearInterval(alertSupervisorTimer);
            checkPendingAlerts();

            const notes = getNotes().filter(n => !n.dismissed && n.alertTimestamp);
            let interval = 24 * 60 * 60 * 1000;

            if (notes.some(n => n.alertUnit === 'minutes' || n.alertUnit === 'exact')) {
                interval = 60 * 1000;
            } else if (notes.some(n => n.alertUnit === 'hours')) {
                interval = 60 * 60 * 1000;
            }

            alertSupervisorTimer = setInterval(checkPendingAlerts, interval);
        }

        function checkPendingAlerts() {
            const now = Date.now();
            const notes = getNotes();
            const pending = notes.find(n => !n.dismissed && n.alertTimestamp && now >= n.alertTimestamp);

            if (pending) {
                activePopupNoteId = pending.id;
                document.getElementById('alertPopupTitle').innerText = pending.title;
                document.getElementById('alertPopupContent').innerText = pending.content || '(Sin detalles adicionales)';
                document.getElementById('alertPopupTime').innerText = 'Fecha/Hora del evento: ' + (pending.datetime ? pending.datetime.replace('T', ' a las ') : '');
                document.getElementById('alertPopupModal').classList.remove('hidden');
                if (typeof triggerDesktopNotificationForNote === 'function') {
                    triggerDesktopNotificationForNote(pending);
                }
            }
            renderHomeAlerts();
        }

        function dismissAlertPopup() {
            if (activePopupNoteId) {
                let notes = getNotes();
                notes = notes.map(n => {
                    if (n.id !== activePopupNoteId) return n;
                    const rec = n.recurrence || 'none';
                    if (rec !== 'none' && (n.datetime || n.date)) {
                        const nextDt = advanceDateByRecurrence(n.datetime || n.date, rec);
                        const nextDateOnly = String(nextDt).includes('T') ? String(nextDt).split('T')[0] : String(nextDt);
                        if (!n.recurrenceEnd || nextDateOnly <= n.recurrenceEnd) {
                            const nextAlertTs = new Date(nextDt).getTime() - getAntelacionMs(n.alertVal, n.alertUnit);
                            return { ...n, datetime: nextDt, alertTimestamp: nextAlertTs, dismissed: false };
                        }
                    }
                    return { ...n, dismissed: true };
                });
                saveNotesData(notes);
            }
            document.getElementById('alertPopupModal').classList.add('hidden');
            activePopupNoteId = null;
            renderHomeAlerts();
        }

        function getUpcomingProjectDeadlines() {
            if (typeof getProjectsList !== 'function') return [];
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const results = [];
            getProjectsList().forEach(p => {
                if (!p || !p.deadline || p.status === 'Finalizado') return;
                const d = new Date(p.deadline + 'T00:00:00');
                if (isNaN(d.getTime())) return;
                const diffDays = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                if (diffDays <= 7) {
                    results.push({
                        project: p,
                        diffDays,
                        severity: diffDays < 0 ? 'expired' : (diffDays <= 2 ? 'urgent' : 'warning'),
                        label: diffDays < 0
                            ? `Fecha límite vencida hace ${Math.abs(diffDays)} día(s) (${p.deadline})`
                            : diffDays === 0
                                ? `¡Entrega HOY! (${p.deadline})`
                                : `Entrega en ${diffDays} día(s) (${p.deadline})`
                    });
                }
            });
            return results.sort((a, b) => a.diffDays - b.diffDays);
        }

        function openProjectFromHomeAlert(prjId) {
            switchTab('proyectos');
            setTimeout(() => {
                if (typeof getCurrentPrjSession === 'function' && getCurrentPrjSession()) {
                    openProjectDetailModal(prjId);
                }
            }, 80);
        }

        function getTodayPendingLabelExpeditions() {
            if (typeof getExpeditionHistory !== 'function') return [];
            const todayStr = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
            return getExpeditionHistory().filter(e =>
                e && e.date === todayStr && !e.labeled && e.transport !== 'Recogida'
            );
        }

        function renderHomeAlerts() {
            const now = Date.now();
            const notes = getNotes();
            const active = notes.filter(n => !n.dismissed && n.alertTimestamp && now >= n.alertTimestamp);
            const maqAlerts = typeof getUpcomingMaqExpiries === 'function' ? getUpcomingMaqExpiries() : [];
            const mntAlerts = typeof mntGetContractAlerts === 'function' ? mntGetContractAlerts() : [];
            const prjAlerts = getUpcomingProjectDeadlines();
            const pendingLabelsToday = getTodayPendingLabelExpeditions();
            
            const badge = document.getElementById('homeAlertsBadge');
            if (badge) {
                badge.innerText = active.length;
                badge.classList.toggle('hidden', active.length === 0);
            }

            const container = document.getElementById('homeAlertsList');
            if (container) {
                if (active.length === 0 && maqAlerts.length === 0 && mntAlerts.length === 0 && prjAlerts.length === 0 && pendingLabelsToday.length === 0) {
                    container.innerHTML = '<span class="text-gray-400">Sin avisos urgentes ni vencidos en este momento.</span>';
                } else {
                    const expLabelHtml = pendingLabelsToday.length > 0 ? `
                        <div class="flex flex-wrap justify-between items-center gap-2 bg-amber-50/90 dark:bg-amber-900/25 border border-amber-300 dark:border-amber-700 p-2.5 rounded-lg">
                            <div class="flex items-center gap-2 min-w-0">
                                <i class="fa-solid fa-tags text-amber-600 dark:text-amber-400"></i>
                                <div class="min-w-0">
                                    <strong class="text-gray-900 dark:text-white">${pendingLabelsToday.length} expedición(es) de hoy pendientes de etiqueta</strong>
                                    <div class="text-[11px] font-semibold text-amber-800 dark:text-amber-300 truncate">
                                        ${pendingLabelsToday.slice(0, 4).map(e => `Alb. ${escapeHtml(e.docNum)} (${escapeHtml(e.clientName)} · ${escapeHtml(e.transport)})`).join(' · ')}${pendingLabelsToday.length > 4 ? ' ...' : ''}
                                    </div>
                                </div>
                            </div>
                            <button type="button" onclick="bridgePendingExpeditionsToLabels()" class="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold transition shadow-2xs flex-shrink-0">
                                Ir a Etiquetas A4
                            </button>
                        </div>
                    ` : '';
                    const notesHtml = active.map(n => `
                        <div class="flex justify-between items-center bg-gray-50 dark:bg-gray-700/50 p-2.5 rounded-lg border border-gray-200 dark:border-gray-600">
                            <div>
                                <strong class="text-gray-800 dark:text-gray-200">${escapeHtml(n.title)}</strong>
                                <div class="text-[11px] text-gray-500">${n.datetime ? n.datetime.replace('T', ' a las ') : ''}</div>
                            </div>
                            <button onclick="switchTab('notes')" class="text-brand-600 hover:underline text-xs font-semibold">Ver nota</button>
                        </div>
                    `).join('');

                    const maqHtml = maqAlerts.map(item => `
                        <div class="flex justify-between items-center ${item.info.status === 'expired' ? 'bg-red-50/80 dark:bg-red-900/20 border-red-200 dark:border-red-800' : 'bg-amber-50/80 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800'} p-2.5 rounded-lg border">
                            <div class="flex items-center gap-2">
                                <i class="fa-solid ${item.info.icon}"></i>
                                <div>
                                    <strong class="text-gray-900 dark:text-white">[${escapeHtml(item.machine.code)}] ${escapeHtml(item.machine.name)}</strong>
                                    <div class="text-[11px] font-semibold ${item.info.status === 'expired' ? 'text-red-700 dark:text-red-300' : 'text-amber-800 dark:text-amber-300'}">${escapeHtml(item.info.text)}</div>
                                </div>
                            </div>
                            <button onclick="switchTab('maquinaria'); switchMaqSubTool('cat_maq');" class="text-brand-600 dark:text-brand-400 hover:underline text-xs font-semibold">Ver inventario</button>
                        </div>
                    `).join('');

                    const mntHtml = mntAlerts.map(al => `
                        <div class="flex justify-between items-center ${al.severity === 'critical' ? 'bg-red-50/80 dark:bg-red-900/20 border-red-200 dark:border-red-800' : 'bg-amber-50/80 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800'} p-2.5 rounded-lg border">
                            <div class="flex items-center gap-2">
                                <i class="fa-solid fa-tree ${al.severity === 'critical' ? 'text-red-600' : 'text-amber-600'}"></i>
                                <div>
                                    <strong class="text-gray-900 dark:text-white">${escapeHtml(al.contractName)}</strong>
                                    <div class="text-[11px] font-semibold ${al.severity === 'critical' ? 'text-red-700 dark:text-red-300' : 'text-amber-800 dark:text-amber-300'}">${escapeHtml(al.text)}</div>
                                </div>
                            </div>
                            <button type="button" onclick="mntOpenContractFromAlert('${escapeJs(al.contractId)}')" class="text-brand-600 dark:text-brand-400 hover:underline text-xs font-semibold">Abrir bolsa</button>
                        </div>
                    `).join('');

                    const prjHtml = prjAlerts.map(item => `
                        <div class="flex justify-between items-center ${item.severity === 'expired' ? 'bg-red-50/80 dark:bg-red-900/20 border-red-200 dark:border-red-800' : 'bg-indigo-50/80 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800'} p-2.5 rounded-lg border">
                            <div class="flex items-center gap-2 min-w-0">
                                <i class="fa-solid fa-diagram-project ${item.severity === 'expired' ? 'text-red-600' : 'text-indigo-600'}"></i>
                                <div class="min-w-0">
                                    <strong class="text-gray-900 dark:text-white truncate block">[${escapeHtml(item.project.code)}] ${escapeHtml(item.project.title)}</strong>
                                    <div class="text-[11px] font-semibold ${item.severity === 'expired' ? 'text-red-700 dark:text-red-300' : 'text-indigo-800 dark:text-indigo-300'}">${escapeHtml(item.label)}${item.project.client ? ' · ' + escapeHtml(item.project.client) : ''}</div>
                                </div>
                            </div>
                            <button type="button" onclick="openProjectFromHomeAlert('${escapeJs(item.project.id)}')" class="text-brand-600 dark:text-brand-400 hover:underline text-xs font-semibold flex-shrink-0 ml-2">Abrir proyecto</button>
                        </div>
                    `).join('');

                    container.innerHTML = expLabelHtml + prjHtml + mntHtml + maqHtml + notesHtml;
                }
            }
        }


        // =========================================================================
