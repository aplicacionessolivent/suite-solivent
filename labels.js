// --- LÓGICA POSICIONADOR DE ETIQUETAS MULTI-HOJA CON SEPARACIÓN AUTOMÁTICA POR AGENCIA ---
        let currentLabelMode = 3;
        let labelItems = [];
        let draggedLabelItemId = null;
        let currentPreviewSheet = 0;
        let manualSheetCounts = { 3: 1, 4: 1 };

        const labelDropZone = document.getElementById('labelDropZone');
        const labelFileInput = document.getElementById('labelFileInput');

        ['dragenter', 'dragover'].forEach(name => {
            labelDropZone.addEventListener(name, (e) => { e.preventDefault(); labelDropZone.classList.add('drag-over'); });
        });
        ['dragleave', 'drop'].forEach(name => {
            labelDropZone.addEventListener(name, (e) => { e.preventDefault(); labelDropZone.classList.remove('drag-over'); });
        });
        labelDropZone.addEventListener('drop', (e) => {
            const files = Array.from(e.dataTransfer.files).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
            if (files.length > 0) handleLabelFiles(files);
        });
        labelFileInput.addEventListener('change', (e) => {
            const files = Array.from(e.target.files).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
            if (files.length > 0) handleLabelFiles(files);
            labelFileInput.value = '';
        });

        function getModeItems(mode = currentLabelMode) {
            return labelItems.filter(it => (it.carrierMode || 3) === mode);
        }

        function getTotalSheetCount(mode = currentLabelMode) {
            const items = getModeItems(mode);
            let maxPage = (manualSheetCounts[mode] || 1) - 1;
            items.forEach(it => {
                if ((it.targetPage || 0) > maxPage) maxPage = it.targetPage;
            });
            return Math.max(1, maxPage + 1);
        }

        function findNextFreeSlot(mode = currentLabelMode) {
            const items = getModeItems(mode);
            let p = 0;
            while (true) {
                for (let s = 0; s < mode; s++) {
                    const occupied = items.some(it => (it.targetPage || 0) === p && it.targetSlot === s);
                    if (!occupied) {
                        return { page: p, slot: s };
                    }
                }
                p++;
            }
        }

        function classifyLabelCarrierMode(textStr, origW, origH, fileName = '') {
            const t = String(textStr || '');
            const fn = String(fileName || '');

            // 1. Detección inequívoca por texto interno o nombre de archivo: SEUR (1/3 Horizontal)
            if (/\bSEUR\b/i.test(t) || /INT-BAR/i.test(t) || /Bultos:\s*\d+\s*\/\s*\d+/i.test(t) || /SEUR\s*24|SEUR\s*10|SEUR\s*13:30/i.test(t) || /\bSEUR\b/i.test(fn)) {
                return 3;
            }

            // 2. Detección inequívoca por texto interno o nombre de archivo: GLS / MRW (1/4 Cuadrícula)
            if (/\bGLS\b/i.test(t) || /General\s+Logistics/i.test(t) || /\bMRW\b/i.test(t) || /EuroBusinessParcel|BusinessParcel/i.test(t) || /\b(GLS|MRW)\b/i.test(fn)) {
                return 4;
            }

            // 3. Fallback por dimensiones físicas del PDF:
            // Las etiquetas térmicas individuales de GLS/MRW suelen ser ~105x150 mm (~297x425 pt), mucho más pequeñas que un A4 (595x842 pt)
            const isA4FullPage = Math.abs(origH - 841.89) < 35 && Math.abs(origW - 595.27) < 35;
            if (!isA4FullPage && origW > 0 && origW < 450 && origH < 550) {
                return 4;
            }

            return currentLabelMode;
        }

        async function handleLabelFiles(files) {
            let addedSeur = 0;
            let addedGlsMrw = 0;

            for (const file of files) {
                const buffer = await file.arrayBuffer();
                const bytes = new Uint8Array(buffer);

                let textStr = '';
                let origW = 595.27;
                let origH = 841.89;

                try {
                    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
                    const page = await pdf.getPage(1);
                    const vp = page.getViewport({ scale: 1.0 });
                    origW = vp.width;
                    origH = vp.height;
                    const textContent = await page.getTextContent();
                    textStr = textContent.items.map(s => s.str).join(' ');
                } catch (e) {
                    console.warn('No se pudo analizar el PDF:', e);
                }

                const targetMode = classifyLabelCarrierMode(textStr, origW, origH, file.name);

                if (targetMode === 3) {
                    const matchBultos = textStr.match(/Bultos:\s*(\d+)\s*\/\s*(\d+)/i);
                    const countIntBar = (textStr.match(/INT-BAR/g) || []).length;
                    const countRecogida = (textStr.match(/RECOGIDA/g) || []).length;
                    const isMultiBultoSeur = (matchBultos && parseInt(matchBultos[2], 10) >= 2) || countIntBar >= 2 || countRecogida >= 2;

                    if (isMultiBultoSeur) {
                        const thumbUrl1 = await generateCroppedThumbnail(bytes, 0, 3);
                        const thumbUrl2 = await generateCroppedThumbnail(bytes, 1, 3);

                        const pos1 = findNextFreeSlot(3);
                        labelItems.push({
                            id: Math.random().toString(36).substr(2, 9),
                            file: file,
                            rawBytes: bytes,
                            previewUrl: thumbUrl1,
                            carrierMode: 3,
                            targetPage: pos1.page,
                            targetSlot: pos1.slot,
                            sourceSubIndex: 0,
                            displayName: `${file.name} (Bulto 1)`
                        });

                        const pos2 = findNextFreeSlot(3);
                        labelItems.push({
                            id: Math.random().toString(36).substr(2, 9),
                            file: file,
                            rawBytes: bytes,
                            previewUrl: thumbUrl2,
                            carrierMode: 3,
                            targetPage: pos2.page,
                            targetSlot: pos2.slot,
                            sourceSubIndex: 1,
                            displayName: `${file.name} (Bulto 2)`
                        });
                        addedSeur += 2;
                        continue;
                    }
                }

                const thumbUrl = await generateLabelThumbnail(bytes, targetMode);
                const pos = findNextFreeSlot(targetMode);
                labelItems.push({
                    id: Math.random().toString(36).substr(2, 9),
                    file: file,
                    rawBytes: bytes,
                    previewUrl: thumbUrl,
                    carrierMode: targetMode,
                    targetPage: pos.page,
                    targetSlot: pos.slot,
                    sourceSubIndex: null,
                    displayName: file.name
                });

                if (targetMode === 3) addedSeur++;
                else addedGlsMrw++;
            }

            // Si todas las etiquetas subidas pertenecen a una sola agencia, cambiar automáticamente a esa pestaña
            if (addedSeur > 0 && addedGlsMrw === 0 && currentLabelMode !== 3) {
                changeLabelMode(3, false);
            } else if (addedGlsMrw > 0 && addedSeur === 0 && currentLabelMode !== 4) {
                changeLabelMode(4, false);
            } else {
                updateLabelsUI();
            }

            if (addedSeur > 0 && addedGlsMrw > 0) {
                showToast(`Clasificadas: ${addedSeur} en SEUR (1/3) y ${addedGlsMrw} en GLS/MRW (1/4)`);
            } else if (addedGlsMrw > 0) {
                showToast(`${addedGlsMrw} etiqueta(s) colocadas en GLS / MRW (1/4)`);
            } else if (addedSeur > 0) {
                showToast(`${addedSeur} etiqueta(s) colocadas en SEUR (1/3)`);
            }
        }

        async function generateCroppedThumbnail(bytes, subIndex, totalParts) {
            try {
                const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
                const page = await pdf.getPage(1);
                const viewport = page.getViewport({ scale: 1.0 });

                const fullCanvas = document.createElement('canvas');
                fullCanvas.width = viewport.width;
                fullCanvas.height = viewport.height;
                const fullCtx = fullCanvas.getContext('2d');
                await page.render({ canvasContext: fullCtx, viewport: viewport }).promise;

                const partHeight = viewport.height / totalParts;
                const cropCanvas = document.createElement('canvas');
                cropCanvas.width = viewport.width;
                cropCanvas.height = partHeight;
                const cropCtx = cropCanvas.getContext('2d');

                cropCtx.drawImage(
                    fullCanvas,
                    0, subIndex * partHeight, viewport.width, partHeight,
                    0, 0, viewport.width, partHeight
                );

                return cropCanvas.toDataURL();
            } catch (err) {
                return '';
            }
        }

        async function generateLabelThumbnail(bytes, mode = currentLabelMode) {
            try {
                const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
                const page = await pdf.getPage(1);
                const viewport = page.getViewport({ scale: 1.0 });

                if (mode === 3 && viewport.height > viewport.width * 1.3) {
                    return await generateCroppedThumbnail(bytes, 0, 3);
                }

                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;
                return canvas.toDataURL();
            } catch (err) {
                return '';
            }
        }

        function getSlotNames(mode = currentLabelMode) {
            return mode === 3
                ? ["Tercio Sup. (Hueco 1)", "Tercio Central (Hueco 2)", "Tercio Inf. (Hueco 3)"]
                : ["Sup. Izq. (Hueco 1)", "Sup. Der. (Hueco 2)", "Inf. Izq. (Hueco 3)", "Inf. Der. (Hueco 4)"];
        }

        function changeLabelMode(mode) {
            currentLabelMode = mode;
            const btnSeur = document.getElementById('btnModeSeur');
            const btnGls = document.getElementById('btnModeGls');
            const seurCount = getModeItems(3).length;
            const glsCount = getModeItems(4).length;

            if (mode === 3) {
                btnSeur.className = 'py-2.5 px-4 rounded-xl border font-bold text-xs md:text-sm flex items-center justify-center gap-2 transition-all bg-brand-600 text-white border-brand-600 shadow-sm';
                btnGls.className = 'py-2.5 px-4 rounded-xl border font-bold text-xs md:text-sm flex items-center justify-center gap-2 transition-all bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:border-brand-500';
            } else {
                btnGls.className = 'py-2.5 px-4 rounded-xl border font-bold text-xs md:text-sm flex items-center justify-center gap-2 transition-all bg-brand-600 text-white border-brand-600 shadow-sm';
                btnSeur.className = 'py-2.5 px-4 rounded-xl border font-bold text-xs md:text-sm flex items-center justify-center gap-2 transition-all bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:border-brand-500';
            }

            btnSeur.innerHTML = `<i class="fa-solid fa-box"></i> <span>SEUR (1/3 Horizontal)</span>${seurCount > 0 ? `<span class="ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-black ${mode === 3 ? 'bg-white/25 text-white' : 'bg-brand-100 text-brand-700'}">${seurCount}</span>` : ''}`;
            btnGls.innerHTML = `<i class="fa-solid fa-truck"></i> <span>GLS / MRW (1/4 Cuadrícula)</span>${glsCount > 0 ? `<span class="ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-black ${mode === 4 ? 'bg-white/25 text-white' : 'bg-brand-100 text-brand-700'}">${glsCount}</span>` : ''}`;

            currentPreviewSheet = 0;
            updateLabelsUI();
        }

        async function moveLabelToOtherCarrierMode(id) {
            const item = labelItems.find(it => it.id === id);
            if (!item) return;
            const newMode = (item.carrierMode || 3) === 3 ? 4 : 3;
            const newPos = findNextFreeSlot(newMode);
            item.carrierMode = newMode;
            item.sourceSubIndex = null;
            item.targetPage = newPos.page;
            item.targetSlot = newPos.slot;
            item.previewUrl = await generateLabelThumbnail(item.rawBytes, newMode);
            updateLabelsUI();
            showToast(newMode === 3 ? 'Movida a SEUR (1/3)' : 'Movida a GLS / MRW (1/4)');
        }

        function addNewSheet() {
            manualSheetCounts[currentLabelMode] = getTotalSheetCount(currentLabelMode) + 1;
            currentPreviewSheet = manualSheetCounts[currentLabelMode] - 1;
            updateLabelsUI();
            showToast(`Añadida Hoja ${manualSheetCounts[currentLabelMode]}`);
        }

        function selectPreviewSheet(sheetIdx) {
            currentPreviewSheet = sheetIdx;
            updateLabelsUI();
        }

        function removeLabelItem(id) {
            const item = labelItems.find(it => it.id === id);
            if (!item) return;
            const labelName = item.displayName || (item.file && item.file.name) || 'seleccionada';
            if (!confirm(`¿Eliminar la etiqueta "${labelName}"?`)) return;
            labelItems = labelItems.filter(it => it.id !== id);
            updateLabelsUI();
        }

        function setLabelItemSheetAndSlot(id, value) {
            if (value === '__NEW__') {
                const newSheet = getTotalSheetCount(currentLabelMode);
                manualSheetCounts[currentLabelMode] = newSheet + 1;
                const item = labelItems.find(it => it.id === id);
                if (item) {
                    item.targetPage = newSheet;
                    item.targetSlot = 0;
                    currentPreviewSheet = newSheet;
                }
            } else {
                const parts = value.split('_');
                const p = parseInt(parts[0], 10);
                const s = parseInt(parts[1], 10);
                const item = labelItems.find(it => it.id === id);
                if (item) {
                    item.targetPage = p;
                    item.targetSlot = s;
                }
            }
            updateLabelsUI();
        }

        function resetAllLabels() {
            const activeCount = getModeItems(currentLabelMode).length;
            if (activeCount === 0) return;
            if (!confirm(`¿Limpiar las ${activeCount} etiqueta(s) de este formato?`)) return;
            labelItems = labelItems.filter(it => (it.carrierMode || 3) !== currentLabelMode);
            currentPreviewSheet = 0;
            manualSheetCounts[currentLabelMode] = 1;
            labelFileInput.value = '';
            updateLabelsUI();
        }

        function handleLabelDragStart(e, id) {
            draggedLabelItemId = id;
            e.dataTransfer.effectAllowed = 'move';
            const targetEl = e.currentTarget;
            if (e.dataTransfer.setDragImage) {
                const rect = targetEl.getBoundingClientRect();
                e.dataTransfer.setDragImage(targetEl, rect.width / 2, rect.height / 2);
            }
        }

        function handleDropOnLabelSlot(targetSlotIndex) {
            if (!draggedLabelItemId) return;
            const activeItems = getModeItems(currentLabelMode);
            const sourceItem = activeItems.find(it => it.id === draggedLabelItemId);
            if (!sourceItem) return;

            const destItem = activeItems.find(it => (it.targetPage || 0) === currentPreviewSheet && it.targetSlot === targetSlotIndex);
            if (destItem && destItem.id !== sourceItem.id) {
                destItem.targetPage = sourceItem.targetPage || 0;
                destItem.targetSlot = sourceItem.targetSlot;
            }
            sourceItem.targetPage = currentPreviewSheet;
            sourceItem.targetSlot = targetSlotIndex;
            draggedLabelItemId = null;
            updateLabelsUI();
        }

        function updateLabelsUI() {
            const btnSeur = document.getElementById('btnModeSeur');
            const btnGls = document.getElementById('btnModeGls');
            const seurCount = getModeItems(3).length;
            const glsCount = getModeItems(4).length;

            if (btnSeur && btnGls) {
                if (currentLabelMode === 3) {
                    btnSeur.className = 'py-2.5 px-4 rounded-xl border font-bold text-xs md:text-sm flex items-center justify-center gap-2 transition-all bg-brand-600 text-white border-brand-600 shadow-sm';
                    btnGls.className = 'py-2.5 px-4 rounded-xl border font-bold text-xs md:text-sm flex items-center justify-center gap-2 transition-all bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:border-brand-500';
                } else {
                    btnGls.className = 'py-2.5 px-4 rounded-xl border font-bold text-xs md:text-sm flex items-center justify-center gap-2 transition-all bg-brand-600 text-white border-brand-600 shadow-sm';
                    btnSeur.className = 'py-2.5 px-4 rounded-xl border font-bold text-xs md:text-sm flex items-center justify-center gap-2 transition-all bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:border-brand-500';
                }
                btnSeur.innerHTML = `<i class="fa-solid fa-box"></i> <span>SEUR (1/3 Horizontal)</span>${seurCount > 0 ? `<span class="ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-black ${currentLabelMode === 3 ? 'bg-white/25 text-white' : 'bg-brand-100 text-brand-700'}">${seurCount}</span>` : ''}`;
                btnGls.innerHTML = `<i class="fa-solid fa-truck"></i> <span>GLS / MRW (1/4 Cuadrícula)</span>${glsCount > 0 ? `<span class="ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-black ${currentLabelMode === 4 ? 'bg-white/25 text-white' : 'bg-brand-100 text-brand-700'}">${glsCount}</span>` : ''}`;
            }

            const slotNames = getSlotNames(currentLabelMode);
            const listContainer = document.getElementById('labelsListContainer');
            const conflictNotice = document.getElementById('labelConflictNotice');
            const countText = document.getElementById('labelsCountText');
            const activeItems = getModeItems(currentLabelMode);
            const totalSheets = getTotalSheetCount(currentLabelMode);

            if (currentPreviewSheet >= totalSheets) {
                currentPreviewSheet = totalSheets - 1;
            }

            countText.textContent = `${activeItems.length} en este formato (${labelItems.length} total)`;

            const slotCounts = {};
            activeItems.forEach(it => {
                const key = `${it.targetPage || 0}_${it.targetSlot}`;
                slotCounts[key] = (slotCounts[key] || 0) + 1;
            });
            const hasConflict = Object.values(slotCounts).some(count => count > 1);

            if (hasConflict) conflictNotice.classList.remove('hidden');
            else conflictNotice.classList.add('hidden');

            // Renderizar lista lateral de etiquetas del formato activo
            if (activeItems.length === 0) {
                const otherCount = currentLabelMode === 3 ? glsCount : seurCount;
                const otherLabel = currentLabelMode === 3 ? 'GLS / MRW (1/4)' : 'SEUR (1/3)';
                listContainer.innerHTML = `<div class="text-xs text-gray-400 dark:text-gray-500 text-center py-8 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl">No hay etiquetas asignadas en este formato.${otherCount > 0 ? `<br><span class="text-brand-600 dark:text-brand-400 font-semibold">Tienes ${otherCount} etiqueta(s) esperando en ${otherLabel}.</span>` : ''}</div>`;
            } else {
                listContainer.innerHTML = '';
                activeItems.forEach((item, index) => {
                    const card = document.createElement('div');
                    const itemPage = item.targetPage || 0;
                    const isDuplicated = slotCounts[`${itemPage}_${item.targetSlot}`] > 1;
                    card.className = `label-card flex items-center gap-3 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl border ${isDuplicated ? 'border-red-400 bg-red-50/40 dark:bg-red-900/20' : 'border-gray-200 dark:border-gray-600'} cursor-grab active:cursor-grabbing text-xs transition`;
                    card.draggable = true;
                    card.ondragstart = (e) => handleLabelDragStart(e, item.id);

                    let optionsHtml = '';
                    for (let p = 0; p < totalSheets; p++) {
                        optionsHtml += `<optgroup label="Hoja ${p + 1}">`;
                        slotNames.forEach((name, sIdx) => {
                            const val = `${p}_${sIdx}`;
                            const isSelected = itemPage === p && item.targetSlot === sIdx;
                            optionsHtml += `<option value="${val}" ${isSelected ? 'selected' : ''}>Hoja ${p + 1} - ${name}</option>`;
                        });
                        optionsHtml += `</optgroup>`;
                    }
                    optionsHtml += `<option value="__NEW__">+ Mover a nueva Hoja ${totalSheets + 1}...</option>`;

                    const labelTitle = item.displayName || item.file.name;
                    const moveTargetName = currentLabelMode === 3 ? 'GLS/MRW' : 'SEUR';

                    card.innerHTML = `
                        <div class="w-12 h-14 overflow-hidden border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 flex-shrink-0 relative flex items-center justify-center p-0.5">
                            <img class="crop-img-3" src="${item.previewUrl || ''}" alt="miniatura">
                        </div>
                        <div class="flex-1 min-w-0">
                            <div class="font-bold text-gray-900 dark:text-white truncate" title="${escapeHtml(labelTitle)}">
                                ${index + 1}. ${escapeHtml(labelTitle)}
                            </div>
                            <select class="mt-1 w-full py-1 px-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 text-[11px] focus:ring-1 focus:ring-brand-500 focus:outline-none" onchange="setLabelItemSheetAndSlot('${item.id}', this.value)">
                                ${optionsHtml}
                            </select>
                        </div>
                        <button type="button" class="px-2 py-1 text-[10px] font-bold bg-gray-200/80 dark:bg-gray-600 hover:bg-brand-100 text-gray-700 dark:text-gray-200 rounded transition whitespace-nowrap" title="Mover esta etiqueta a la plantilla de ${moveTargetName}" onclick="moveLabelToOtherCarrierMode('${item.id}')">
                            → ${moveTargetName}
                        </button>
                        <button class="p-1.5 text-red-500 hover:text-red-700 dark:hover:text-red-400 rounded transition" title="Eliminar etiqueta" onclick="removeLabelItem('${item.id}')">
                            <i class="fa-solid fa-xmark text-sm"></i>
                        </button>
                    `;
                    listContainer.appendChild(card);
                });
            }

            // Renderizar pestañas de selección de Hoja
            const tabsContainer = document.getElementById('sheetTabsContainer');
            if (tabsContainer) {
                tabsContainer.innerHTML = '';
                for (let p = 0; p < totalSheets; p++) {
                    const countOnSheet = activeItems.filter(it => (it.targetPage || 0) === p).length;
                    const isActive = p === currentPreviewSheet;
                    const tabBtn = document.createElement('button');
                    tabBtn.type = 'button';
                    tabBtn.className = `px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${isActive ? 'bg-brand-600 text-white shadow-xs' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 border border-gray-200 dark:border-gray-600'}`;
                    tabBtn.innerHTML = `<span>Hoja ${p + 1}</span> <span class="text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-500'}">${countOnSheet}</span>`;
                    tabBtn.onclick = () => selectPreviewSheet(p);
                    tabsContainer.appendChild(tabBtn);
                }
            }

            // Renderizar la Hoja A4 activa
            const previewGrid = document.getElementById('a4PreviewContainer');
            previewGrid.innerHTML = '';
            previewGrid.className = currentLabelMode === 3 ? "a4-sheet grid-3 bg-white border-2 border-gray-800 dark:border-gray-300" : "a4-sheet grid-4 bg-white border-2 border-gray-800 dark:border-gray-300";

            for (let i = 0; i < currentLabelMode; i++) {
                const slotBox = document.createElement('div');
                const itemsInSlot = activeItems.filter(it => (it.targetPage || 0) === currentPreviewSheet && it.targetSlot === i);
                const isOccupied = itemsInSlot.length > 0;
                slotBox.className = `label-slot ${isOccupied ? 'occupied' : ''} bg-gray-50/70 hover:bg-gray-100/70`;

                slotBox.ondragover = e => { e.preventDefault(); slotBox.classList.add('drag-over'); };
                slotBox.ondragleave = () => slotBox.classList.remove('drag-over');
                slotBox.ondrop = e => {
                    e.preventDefault();
                    slotBox.classList.remove('drag-over');
                    handleDropOnLabelSlot(i);
                };

                if (isOccupied) {
                    const item = itemsInSlot[itemsInSlot.length - 1];
                    slotBox.draggable = true;
                    slotBox.ondragstart = (e) => handleLabelDragStart(e, item.id);
                    slotBox.innerHTML = `
                        <span class="absolute top-1 left-1 bg-brand-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow z-10 pointer-events-none">Hueco ${i + 1}</span>
                        <div class="crop-wrapper">
                            <img class="crop-img-3" src="${item.previewUrl}" alt="">
                        </div>
                        ${itemsInSlot.length > 1 ? `<span class="absolute bottom-1 right-1 bg-red-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow z-10 pointer-events-none">+${itemsInSlot.length} solapadas</span>` : ''}
                    `;
                } else {
                    slotBox.innerHTML = `<span class="text-gray-400 font-semibold text-[11px]">Hueco ${i + 1}<br><small class="text-gray-400 text-[9px]">(Arrastra aquí)</small></span>`;
                }
                previewGrid.appendChild(slotBox);
            }

            const statusText = document.getElementById('sheetStatusText');
            if (statusText) {
                const labelsOnSheet = activeItems.filter(it => (it.targetPage || 0) === currentPreviewSheet).length;
                const modeLabel = currentLabelMode === 3 ? 'SEUR 1/3' : 'GLS / MRW 1/4';
                statusText.innerHTML = `Viendo <strong>${modeLabel} · Hoja ${currentPreviewSheet + 1} de ${totalSheets}</strong> (${labelsOnSheet} etiqueta(s))`;
            }

            const btnPrintText = document.getElementById('btnPrintLabelText');
            if (btnPrintText) {
                btnPrintText.textContent = totalSheets > 1 ? `Imprimir (${totalSheets} Hojas)` : 'Imprimir';
            }

            const btnText = document.getElementById('btnPdfText');
            if (btnText) {
                btnText.textContent = totalSheets > 1 ? `Guardar como PDF (${totalSheets} Hojas)` : 'Guardar como PDF';
            }

            const btnPrintDirect = document.getElementById('btnPrintLabelDirect');
            if (btnPrintDirect) btnPrintDirect.disabled = activeItems.length === 0;
            document.getElementById('btnGenerateLabelPdf').disabled = activeItems.length === 0;
            document.getElementById('btnDownloadZipPdf').disabled = activeItems.length === 0;
            document.getElementById('btnClearLabels').disabled = activeItems.length === 0;
        }

        async function buildAndDownloadLabelPdf(mode = false) {
            const isPrint = mode === 'print';
            const asZip = mode === true;
            const activeItems = getModeItems(currentLabelMode);
            if (activeItems.length === 0) return;
            const btn = isPrint
                ? document.getElementById('btnPrintLabelDirect')
                : (asZip ? document.getElementById('btnDownloadZipPdf') : document.getElementById('btnGenerateLabelPdf'));
            const origText = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = isPrint
                ? '<i class="fa-solid fa-spinner fa-spin"></i> Preparando impresión...'
                : '<i class="fa-solid fa-spinner fa-spin"></i> Generando...';

            try {
                const totalSheets = getTotalSheetCount(currentLabelMode);
                const a4W = 595.27, a4H = 841.89;
                const tagName = currentLabelMode === 3 ? 'SEUR' : 'GLS_MRW';

                if (!asZip) {
                    const outputDoc = await PDFLib.PDFDocument.create();

                    for (let p = 0; p < totalSheets; p++) {
                        const targetPage = outputDoc.addPage([a4W, a4H]);
                        const itemsOnPage = activeItems.filter(it => (it.targetPage || 0) === p);

                        for (const item of itemsOnPage) {
                            await drawItemOnPage(outputDoc, targetPage, item, a4W, a4H);
                        }
                    }

                    const finalBytes = await outputDoc.save();
                    const fileName = `etiquetas_${tagName}_${totalSheets}_hojas_${Date.now()}.pdf`;
                    if (isPrint) {
                        printPdfBytesDirectly(finalBytes, fileName);
                        showToast(`Abriendo impresión directa (${totalSheets} hoja(s) ${tagName})...`);
                    } else {
                        const a = document.createElement('a');
                        a.href = URL.createObjectURL(new Blob([finalBytes], { type: "application/pdf" }));
                        a.download = fileName;
                        a.click();
                        showToast(`¡PDF ${tagName} de ${totalSheets} hoja(s) generado con éxito!`);
                    }
                } else {
                    const zip = new JSZip();

                    for (let p = 0; p < totalSheets; p++) {
                        const singleDoc = await PDFLib.PDFDocument.create();
                        const targetPage = singleDoc.addPage([a4W, a4H]);
                        const itemsOnPage = activeItems.filter(it => (it.targetPage || 0) === p);

                        for (const item of itemsOnPage) {
                            await drawItemOnPage(singleDoc, targetPage, item, a4W, a4H);
                        }

                        const pageBytes = await singleDoc.save();
                        zip.file(`Hoja_${p + 1}_${tagName}_etiquetas.pdf`, pageBytes);
                    }

                    const zipBlob = await zip.generateAsync({ type: 'blob' });
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(zipBlob);
                    a.download = `etiquetas_${tagName}_separadas_${Date.now()}.zip`;
                    a.click();
                    showToast(`¡Archivo ZIP ${tagName} descargado!`);
                }
            } catch (err) {
                console.error(err);
                showToast('Error al componer las etiquetas');
            } finally {
                btn.disabled = false;
                btn.innerHTML = origText;
            }
        }

        async function drawItemOnPage(doc, targetPage, item, a4W, a4H) {
            const freshBuffer = await item.file.arrayBuffer();
            const sourceDoc = await PDFLib.PDFDocument.load(freshBuffer);
            const srcPage = sourceDoc.getPages()[0];
            const { width: origW, height: origH } = srcPage.getSize();
            const [embeddedPage] = await doc.embedPages([srcPage]);

            if (currentLabelMode === 3) {
                const slotW = a4W;
                const slotH = a4H / 3;
                const slotY = a4H - (item.targetSlot + 1) * slotH;

                if (item.sourceSubIndex !== null && item.sourceSubIndex !== undefined) {
                    const origSlotY = a4H - (item.sourceSubIndex + 1) * slotH;
                    const offsetY = slotY - origSlotY;
                    targetPage.pushOperators(
                        PDFLib.pushGraphicsState(),
                        PDFLib.rectangle(0, slotY, slotW, slotH),
                        PDFLib.clip(),
                        PDFLib.endPath()
                    );
                    targetPage.drawPage(embeddedPage, { x: 0, y: offsetY, width: a4W, height: a4H });
                    targetPage.pushOperators(PDFLib.popGraphicsState());
                } else if (Math.abs(origH - a4H) < 30 && Math.abs(origW - a4W) < 30) {
                    const moveY = item.targetSlot === 1 ? -slotH : (item.targetSlot === 2 ? -slotH * 2 : 0);
                    targetPage.drawPage(embeddedPage, { x: 0, y: moveY, width: a4W, height: a4H });
                } else {
                    const scale = Math.min(slotW / origW, slotH / origH) * 0.95;
                    const finalW = origW * scale;
                    const finalH = origH * scale;
                    const posX = (slotW - finalW) / 2;
                    const posY = slotY + (slotH - finalH) / 2;
                    targetPage.drawPage(embeddedPage, { x: posX, y: posY, width: finalW, height: finalH });
                }
            } else {
                const slotW = a4W / 2;
                const slotH = a4H / 2;
                const col = item.targetSlot % 2;
                const row = Math.floor(item.targetSlot / 2);
                const slotX = col * slotW;
                const slotY = a4H - (row + 1) * slotH;

                targetPage.pushOperators(
                    PDFLib.pushGraphicsState(),
                    PDFLib.rectangle(slotX, slotY, slotW, slotH),
                    PDFLib.clip(),
                    PDFLib.endPath()
                );

                if (Math.abs(origH - a4H) < 30 && Math.abs(origW - a4W) < 30) {
                    const moveX = col * slotW;
                    const moveY = row === 1 ? -slotH : 0;
                    targetPage.drawPage(embeddedPage, { x: moveX, y: moveY, width: a4W, height: a4H });
                } else {
                    const scale = Math.min(slotW / origW, slotH / origH) * 0.96;
                    const finalW = origW * scale;
                    const finalH = origH * scale;
                    const posX = slotX + (slotW - finalW) / 2;
                    const posY = slotY + (slotH - finalH) / 2;
                    targetPage.drawPage(embeddedPage, { x: posX, y: posY, width: finalW, height: finalH });
                }

                targetPage.pushOperators(PDFLib.popGraphicsState());
            }
        }
