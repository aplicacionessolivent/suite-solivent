// --- LÓGICA MÓDULO PDF (UNIR, OPTIMIZAR, EXPORTAR) ---
        function switchPdfSubTool(toolKey) {
            const keys = ['merge', 'compress', 'export', 'split', 'edit'];
            keys.forEach(k => {
                const btn = document.getElementById(`subToolBtn_${k}`);
                const view = document.getElementById(`subView_${k}`);
                if (btn && view) {
                    if (k === toolKey) {
                        btn.className = 'pdf-subtool-btn px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 bg-brand-600 text-white shadow-sm whitespace-nowrap';
                        view.classList.remove('hidden');
                    } else {
                        btn.className = 'pdf-subtool-btn px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 whitespace-nowrap';
                        view.classList.add('hidden');
                    }
                }
            });
        }

        // 1. UNIR PDFS (LÓGICA ORIGINAL EXACTA QUE FUNCIONA GENIAL)
        let filesList = [];
        const mergeDropZone = document.getElementById('mergeDropZone');
        const miniDropZone = document.getElementById('miniDropZone');
        const mergeFileInput = document.getElementById('mergeFileInput');
        const fileListSection = document.getElementById('fileListSection');
        const fileListContainer = document.getElementById('fileList');

        [mergeDropZone, miniDropZone].forEach(zone => {
            if (!zone) return;
            ['dragenter', 'dragover'].forEach(e => zone.addEventListener(e, (ev) => { ev.preventDefault(); zone.classList.add('drag-over'); }));
            ['dragleave', 'drop'].forEach(e => zone.addEventListener(e, (ev) => { ev.preventDefault(); zone.classList.remove('drag-over'); }));
            zone.addEventListener('drop', (e) => {
                const dropped = Array.from(e.dataTransfer.files).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
                if (dropped.length > 0) handleMergeFiles(dropped);
            });
        });

        if (mergeDropZone) mergeDropZone.addEventListener('click', () => mergeFileInput.click());
        if (miniDropZone) miniDropZone.addEventListener('click', () => mergeFileInput.click());
        if (mergeFileInput) {
            mergeFileInput.addEventListener('change', (e) => {
                const selected = Array.from(e.target.files);
                if (selected.length > 0) handleMergeFiles(selected);
                mergeFileInput.value = '';
            });
        }

        async function handleMergeFiles(newFiles) {
            for (const file of newFiles) {
                const fileObj = {
                    id: Math.random().toString(36).substr(2, 9),
                    file: file,
                    name: file.name,
                    size: formatFileSize(file.size),
                    pageCountNum: 0,
                    pageCountStr: 'Cargando...',
                    arrayBuffer: await file.arrayBuffer()
                };

                filesList.push(fileObj);
                renderFileList();
                
                try {
                    const pdf = await pdfjsLib.getDocument({ data: fileObj.arrayBuffer.slice(0) }).promise;
                    fileObj.pageCountNum = pdf.numPages;
                    fileObj.pageCountStr = `${pdf.numPages} pág.`;
                } catch (err) {
                    fileObj.pageCountStr = '1 pág.';
                }
                renderFileList();
            }
        }

        function formatFileSize(bytes) {
            if (bytes === 0) return '0 Bytes';
            const k = 1024, sizes = ['Bytes', 'KB', 'MB', 'GB'];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
        }

        function renderFileList() {
            if (filesList.length === 0) {
                fileListSection.classList.add('hidden');
                mergeDropZone.classList.remove('hidden');
                return;
            }

            mergeDropZone.classList.add('hidden');
            fileListSection.classList.remove('hidden');
            document.getElementById('fileCount').textContent = filesList.length;

            const totalPages = filesList.reduce((acc, curr) => acc + (curr.pageCountNum || 0), 0);
            document.getElementById('totalPageBadge').textContent = totalPages > 0 ? `Total: ${totalPages} págs.` : 'Total: calculando...';

            fileListContainer.innerHTML = '';
            filesList.forEach((item, index) => {
                const el = document.createElement('div');
                el.className = 'flex items-center justify-between p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm text-sm';
                el.innerHTML = `
                    <div class="flex items-center space-x-3 truncate mr-2">
                        <span class="text-xs font-mono font-bold text-gray-400 w-5 text-right">${index + 1}.</span>
                        <i class="fa-solid fa-file-pdf text-red-500 text-lg flex-shrink-0"></i>
                        <div class="truncate">
                            <p class="font-medium text-gray-800 dark:text-gray-200 truncate" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</p>
                            <p class="text-xs text-gray-400">${item.size} • <span class="text-brand-600 dark:text-brand-400 font-medium">${item.pageCountStr}</span></p>
                        </div>
                    </div>
                    <div class="flex items-center space-x-1 flex-shrink-0">
                        <button onclick="moveItem(${index}, -1)" ${index === 0 ? 'disabled' : ''} class="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30"><i class="fa-solid fa-chevron-up"></i></button>
                        <button onclick="moveItem(${index}, 1)" ${index === filesList.length - 1 ? 'disabled' : ''} class="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30"><i class="fa-solid fa-chevron-down"></i></button>
                        <button onclick="removeItem('${item.id}')" class="p-1.5 text-red-400 hover:text-red-600 dark:hover:text-red-300 ml-1"><i class="fa-solid fa-trash-can"></i></button>
                    </div>
                `;
                fileListContainer.appendChild(el);
            });
        }

        window.moveItem = function(index, dir) {
            const newIndex = index + dir;
            if (newIndex >= 0 && newIndex < filesList.length) {
                const temp = filesList[index];
                filesList[index] = filesList[newIndex];
                filesList[newIndex] = temp;
                renderFileList();
            }
        };

        window.removeItem = function(id) {
            const item = filesList.find(i => i.id === id);
            if (!item) return;
            if (!confirm(`¿Quitar el archivo "${item.name || 'PDF'}" de la lista?`)) return;
            filesList = filesList.filter(i => i.id !== id);
            renderFileList();
        };

        const clearMergeBtn = document.getElementById('clearAllBtn');
        if (clearMergeBtn) {
            clearMergeBtn.addEventListener('click', () => {
                filesList = [];
                renderFileList();
            });
        }

        const runMergeBtn = document.getElementById('mergeBtn');
        if (runMergeBtn) {
            runMergeBtn.addEventListener('click', async () => {
                if (filesList.length === 0) return;

                try {
                    const progressContainer = document.getElementById('progressContainer');
                    runMergeBtn.disabled = true;
                    runMergeBtn.classList.add('opacity-50');
                    progressContainer.classList.remove('hidden');

                    const { PDFDocument } = window.PDFLib;
                    const mergedPdf = await PDFDocument.create();

                    for (let i = 0; i < filesList.length; i++) {
                        const item = filesList[i];
                        updateProgress(Math.round((i / filesList.length) * 100), `Procesando: ${item.name}`);
                        const pdfToCopy = await PDFDocument.load(item.arrayBuffer.slice(0), { ignoreEncryption: true });
                        const copiedPages = await mergedPdf.copyPages(pdfToCopy, pdfToCopy.getPageIndices());
                        copiedPages.forEach((page) => mergedPdf.addPage(page));
                    }

                    updateProgress(90, 'Generando archivo final...');
                    const mergedPdfBytes = await mergedPdf.save();
                    const blob = new Blob([mergedPdfBytes], { type: 'application/pdf' });
                    const url = URL.createObjectURL(blob);
                    
                    let fileName = document.getElementById('outputFileName').value.trim() || 'documento_combinado';
                    if (!fileName.toLowerCase().endsWith('.pdf')) fileName += '.pdf';

                    const a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);

                    updateProgress(100, '¡Combinado con éxito!');
                    setTimeout(() => progressContainer.classList.add('hidden'), 3000);
                    showToast('PDFs combinados y descargados');

                } catch (error) {
                    console.error(error);
                    showToast('Error al combinar los PDFs');
                } finally {
                    runMergeBtn.disabled = false;
                    runMergeBtn.classList.remove('opacity-50');
                }
            });
        }

        function updateProgress(percent, text) {
            const pb = document.getElementById('progressBar');
            const pp = document.getElementById('progressPercent');
            const pt = document.getElementById('progressText');
            if (pb) pb.style.width = `${percent}%`;
            if (pp) pp.textContent = `${percent}%`;
            if (pt) pt.textContent = text;
        }

        // Helper para inicializar dropzones secundarias con el mismo método probado
        function setupToolDropZone(zoneId, inputId, onFile) {
            const zone = document.getElementById(zoneId);
            const input = document.getElementById(inputId);
            if (!zone || !input) return;

            ['dragenter', 'dragover'].forEach(e => zone.addEventListener(e, (ev) => { ev.preventDefault(); zone.classList.add('drag-over'); }));
            ['dragleave', 'drop'].forEach(e => zone.addEventListener(e, (ev) => { ev.preventDefault(); zone.classList.remove('drag-over'); }));
            zone.addEventListener('drop', (e) => {
                const dropped = Array.from(e.dataTransfer.files).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
                if (dropped.length > 0) onFile(dropped[0]);
            });
            zone.addEventListener('click', () => input.click());
            input.addEventListener('change', (e) => {
                const selected = Array.from(e.target.files).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
                if (selected.length > 0) onFile(selected[0]);
                input.value = '';
            });
        }

        // 2. OPTIMIZAR / COMPRIMIR PDF
        let activeCompressFile = null;
        let activeCompressBuffer = null;
        let activeCompressPages = 0;

        setupToolDropZone('compressDropZone', 'compressFileInput', handleCompressFileSelected);

        async function handleCompressFileSelected(file) {
            if (!file) return;
            activeCompressFile = file;
            activeCompressBuffer = await file.arrayBuffer();

            try {
                const pdf = await pdfjsLib.getDocument({ data: activeCompressBuffer.slice(0) }).promise;
                activeCompressPages = pdf.numPages;
            } catch (err) {
                activeCompressPages = 1;
            }

            document.getElementById('compressFileName').innerText = file.name;
            document.getElementById('compressFileMeta').innerText = `Tamaño actual: ${formatFileSize(file.size)} | Páginas: ${activeCompressPages}`;
            document.getElementById('compressDropZone').classList.add('hidden');
            document.getElementById('compressOptionsCard').classList.remove('hidden');
            document.getElementById('compressResultBox').classList.add('hidden');
            showToast('PDF cargado para optimizar');
        }

        function clearCompressFile() {
            activeCompressFile = null;
            activeCompressBuffer = null;
            activeCompressPages = 0;
            document.getElementById('compressFileInput').value = '';
            document.getElementById('compressOptionsCard').classList.add('hidden');
            document.getElementById('compressResultBox').classList.add('hidden');
            document.getElementById('compressDropZone').classList.remove('hidden');
            showToast('Archivo descartado');
        }

        async function executePdfCompression() {
            if (!activeCompressFile || !activeCompressBuffer) return;
            const btn = document.getElementById('btnRunCompress');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Optimizando documento...';

            const progressBox = document.getElementById('compressProgressBox');
            const progressBar = document.getElementById('compressProgressBar');
            const progressPercent = document.getElementById('compressProgressPercent');
            const progressText = document.getElementById('compressProgressText');
            progressBox.classList.remove('hidden');

            try {
                let targetDpi = parseInt(document.getElementById('compressDpiSelect').value, 10) || 150;
                let quality = parseFloat(document.getElementById('compressQualitySelect').value) || 0.8;
                const sizeLimitMb = parseFloat(document.getElementById('compressLimitSelect').value) || 0;

                let compressedBlob = null;
                let attempt = 0;
                const maxAttempts = sizeLimitMb > 0 ? 3 : 1;

                while (attempt < maxAttempts) {
                    attempt++;
                    const scale = targetDpi / 72.0;
                    const pdf = await pdfjsLib.getDocument({ data: activeCompressBuffer.slice(0) }).promise;
                    const newDoc = await PDFLib.PDFDocument.create();

                    for (let i = 1; i <= pdf.numPages; i++) {
                        const pct = Math.round((i / pdf.numPages) * 100);
                        progressBar.style.width = `${pct}%`;
                        progressPercent.innerText = `${pct}%`;
                        progressText.innerText = `Optimizando página ${i} de ${pdf.numPages}...`;

                        const page = await pdf.getPage(i);
                        const viewport = page.getViewport({ scale: scale });
                        const canvas = document.createElement('canvas');
                        canvas.width = viewport.width;
                        canvas.height = viewport.height;
                        const ctx = canvas.getContext('2d');
                        await page.render({ canvasContext: ctx, viewport: viewport }).promise;

                        const imgDataUrl = canvas.toDataURL('image/jpeg', quality);
                        const jpgImage = await newDoc.embedJpg(imgDataUrl);
                        const origViewport = page.getViewport({ scale: 1.0 });
                        const newPage = newDoc.addPage([origViewport.width, origViewport.height]);
                        newPage.drawImage(jpgImage, {
                            x: 0,
                            y: 0,
                            width: origViewport.width,
                            height: origViewport.height
                        });
                    }

                    const finalBytes = await newDoc.save();
                    compressedBlob = new Blob([finalBytes], { type: 'application/pdf' });

                    if (sizeLimitMb > 0 && (compressedBlob.size / (1024 * 1024)) > sizeLimitMb && attempt < maxAttempts) {
                        targetDpi = Math.max(72, Math.round(targetDpi * 0.75));
                        quality = Math.max(0.4, quality * 0.75);
                        progressText.innerText = `Ajustando tamaño al límite de ${sizeLimitMb} MB (pase ${attempt + 1})...`;
                    } else {
                        break;
                    }
                }

                const url = URL.createObjectURL(compressedBlob);
                const outName = activeCompressFile.name.replace(/\.[^/.]+$/, "") + '_optimizado.pdf';
                const link = document.getElementById('compressDownloadLink');
                link.href = url;
                link.download = outName;

                document.getElementById('resOrigSize').innerText = formatFileSize(activeCompressFile.size);
                document.getElementById('resOptSize').innerText = formatFileSize(compressedBlob.size);
                const diffPct = Math.round((1 - (compressedBlob.size / activeCompressFile.size)) * 100);
                document.getElementById('resPercent').innerText = diffPct > 0 ? `-${diffPct}% peso` : 'Optimizado';

                document.getElementById('compressResultBox').classList.remove('hidden');
                link.click();
                showToast('¡PDF optimizado y descargado!');
            } catch (err) {
                console.error(err);
                showToast('Error al optimizar el PDF');
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
                setTimeout(() => progressBox.classList.add('hidden'), 2500);
            }
        }

        // 3. EXPORTAR PDF
        let activeExportFile = null;
        let activeExportBuffer = null;
        let activeExportPages = 0;
        let exportAbortFlag = false;
        let activeExportAbortController = null;

        function resetAllExportButtons() {
            const wBtn = document.getElementById('btnExportWord');
            const eBtn = document.getElementById('btnExportExcel');
            const pBtn = document.getElementById('btnExportPptx');
            const iBtn = document.getElementById('btnExportImages');
            if (wBtn) { wBtn.disabled = false; wBtn.innerHTML = '<i class="fa-solid fa-download"></i> Descargar Word'; }
            if (eBtn) { eBtn.disabled = false; eBtn.innerHTML = '<i class="fa-solid fa-download"></i> Descargar Excel'; }
            if (pBtn) { pBtn.disabled = false; pBtn.innerHTML = '<i class="fa-solid fa-download"></i> Descargar Diapositivas'; }
            if (iBtn) { iBtn.disabled = false; iBtn.innerHTML = '<i class="fa-solid fa-file-zipper"></i> Descargar Fotos .ZIP'; }
        }

        setupToolDropZone('exportDropZone', 'exportFileInput', handleExportFileSelected);

        function refreshExportGeminiBadge() {
            const key = (localStorage.getItem('solivent_gemini_api_key') || '').trim();
            const lbl = document.getElementById('exportGeminiKeyLabel');
            if (lbl) {
                lbl.innerText = key ? 'API Key lista ✓' : 'Configurar API Key';
            }
        }

        function cancelActiveExport() {
            exportAbortFlag = true;
            if (activeExportAbortController) {
                try { activeExportAbortController.abort(); } catch (e) {}
                activeExportAbortController = null;
            }
            resetAllExportButtons();
            updateExportProgress(0, '', false);
            showToast('Proceso detenido');
        }

        function updateExportProgress(percent, text, show = true) {
            const box = document.getElementById('exportProgressBox');
            const bar = document.getElementById('exportProgressBar');
            const lbl = document.getElementById('exportProgressText');
            if (!box) return;
            if (show) {
                box.classList.remove('hidden');
                if (bar) bar.style.width = `${percent}%`;
                if (lbl) lbl.innerText = text;
            } else {
                box.classList.add('hidden');
            }
        }

        async function handleExportFileSelected(file) {
            if (!file) return;
            exportAbortFlag = true;
            if (activeExportAbortController) {
                try { activeExportAbortController.abort(); } catch (e) {}
                activeExportAbortController = null;
            }
            resetAllExportButtons();
            activeExportFile = file;
            activeExportBuffer = await file.arrayBuffer();

            try {
                const pdf = await pdfjsLib.getDocument({ data: activeExportBuffer.slice(0) }).promise;
                activeExportPages = pdf.numPages;
            } catch (err) {
                activeExportPages = 1;
            }

            document.getElementById('exportFileName').innerText = file.name;
            document.getElementById('exportFileMeta').innerText = `Total páginas: ${activeExportPages} | Tamaño: ${formatFileSize(file.size)}`;
            document.getElementById('exportDropZone').classList.add('hidden');
            document.getElementById('exportActionContainer').classList.remove('hidden');
            updateExportProgress(0, '', false);
            refreshExportGeminiBadge();
            showToast('PDF cargado para exportar');
        }

        function clearExportFile() {
            exportAbortFlag = true;
            if (activeExportAbortController) {
                try { activeExportAbortController.abort(); } catch (e) {}
                activeExportAbortController = null;
            }
            resetAllExportButtons();
            activeExportFile = null;
            activeExportBuffer = null;
            activeExportPages = 0;
            document.getElementById('exportFileInput').value = '';
            document.getElementById('exportActionContainer').classList.add('hidden');
            document.getElementById('exportDropZone').classList.remove('hidden');
            updateExportProgress(0, '', false);
            showToast('Archivo descartado');
        }

        // Renderiza una página concreta del PDF a un canvas de alta nitidez
        async function renderPdfPageToCanvas(pdf, pageNum, scale = 1.8) {
            const page = await pdf.getPage(pageNum);
            const viewport = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            return canvas;
        }

        // Recorta un área normalizada [ymin, xmin, ymax, xmax] (escala 0..1000) de un canvas de página
        function cropNormalizedBoxFromCanvas(canvas, box) {
            if (!Array.isArray(box) || box.length !== 4) return null;
            const [ymin, xmin, ymax, xmax] = box.map(v => Math.max(0, Math.min(1000, Number(v) || 0)));
            const sx = Math.round((xmin / 1000) * canvas.width);
            const sy = Math.round((ymin / 1000) * canvas.height);
            const sw = Math.max(10, Math.round(((xmax - xmin) / 1000) * canvas.width));
            const sh = Math.max(10, Math.round(((ymax - ymin) / 1000) * canvas.height));

            const cropCanvas = document.createElement('canvas');
            cropCanvas.width = sw;
            cropCanvas.height = sh;
            cropCanvas.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
            return {
                dataUrl: cropCanvas.toDataURL('image/jpeg', 0.92),
                width: sw,
                height: sh
            };
        }

        // =========================================================================
        // MOTOR IA GEMINI VISION PARA RECONSTRUCCIÓN DE TABLAS Y DOCUMENTOS
        // =========================================================================
        async function analyzePdfWithGeminiAI(mode = 'word') {
            const apiKey = (localStorage.getItem('solivent_gemini_api_key') || '').trim();
            if (!apiKey) {
                openGeminiConfigModal();
                throw new Error('Falta configurar tu API Key de Gemini. Pégala en la ventana que se acaba de abrir y vuelve a pulsar descargar.');
            }

            const pdf = await pdfjsLib.getDocument({ data: activeExportBuffer.slice(0) }).promise;
            const totalPages = pdf.numPages;
            const aiPagesResult = [];

            const exportStartTime = Date.now();
            const adaptiveScale = totalPages > 2 ? 1.4 : 1.55;

            for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
                if (exportAbortFlag) throw new Error('EXPORT_CANCELLED');

                const pct = Math.round(((pageNum - 1) / totalPages) * 85) + 5;
                const getProgressMsg = () => {
                    const elapsedSec = Math.floor((Date.now() - exportStartTime) / 1000);
                    if (elapsedSec >= 45) {
                        return `La IA está tardando más de lo habitual por alta demanda. Seguimos esperando respuesta (pág. ${pageNum}/${totalPages})... (${elapsedSec}s)`;
                    }
                    return `Analizando página ${pageNum} de ${totalPages} con IA Gemini... (${elapsedSec}s)`;
                };
                updateExportProgress(pct, getProgressMsg());
                await new Promise(r => setTimeout(r, 0));

                const canvas = await renderPdfPageToCanvas(pdf, pageNum, adaptiveScale);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
                const base64Data = dataUrl.split(',')[1];

                let prompt = '';
                if (mode === 'excel') {
                    prompt = `Analiza esta imagen de la página ${pageNum} de un documento PDF y extrae su contenido tabular para pasarlo a Excel.
Devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "sheetTitle": "nombre corto descriptivo de la hoja (ej: Presupuesto, Tabla 1)",
  "rows": [
    ["celda A1", "celda B1", "celda C1"],
    ["celda A2", "celda B2", "celda C2"]
  ]
}
REGLAS ESTRICTAS:
1. Si hay una tabla con filas que ocupan varias líneas de texto (por ejemplo, una descripción larga en una columna y los números en la última línea de esa fila), FUSIONA todas las líneas de esa misma fila en UNA ÚNICA fila del array "rows" (usa salto de línea \n dentro de la celda si es necesario, pero NUNCA partas una misma fila lógica en varias filas).
2. Mantén exactamente el mismo número de columnas en todas las filas de la tabla, alineando cada dato en su columna real.
3. Conserva el texto original literal (no resumas ni traduzcas). Si hay un título arriba de la tabla o una fila de TOTAL abajo, inclúyelos respetando su posición.
4. Si la página solo tiene párrafos de texto sin tabla, devuelve cada párrafo como una fila de 1 columna.`;
                } else {
                    prompt = `Extrae el contenido estructurado de la página ${pageNum} de este PDF para generar un documento Word (.docx).
Devuelve ÚNICAMENTE JSON válido con este formato:
{
  "blocks": [
    {"type": "heading", "text": "Título"},
    {"type": "paragraph", "text": "Párrafo de texto...", "bold": false},
    {"type": "table", "hasHeader": true, "rows": [["Col 1", "Col 2"], ["Dato 1", "Dato 2"]]},
    {"type": "image", "box": [120, 150, 450, 850]}
  ]
}
REGLAS:
1. Omite membretes repetitivos de cabecera/pie de página salvo en portada (página 1).
2. En "table", fusiona las celdas multilínea de una misma fila en un único string dentro de su fila (no partas una fila en varias).
3. Solo incluye "image" con [ymin, xmin, ymax, xmax] (0..1000) si hay fotos o gráficos relevantes en el cuerpo.
4. Mantén el texto literal sin resumir.`;
                }

                activeExportAbortController = new AbortController();
                let activeRetryOverrideMsg = '';
                const elapsedTimer = setInterval(() => {
                    if (!exportAbortFlag) {
                        updateExportProgress(pct, activeRetryOverrideMsg || getProgressMsg());
                    }
                }, 1000);
                let parsed;
                try {
                    parsed = await callGeminiVisionJSON(
                        prompt,
                        [{ mimeType: 'image/jpeg', data: base64Data }],
                        activeExportAbortController.signal,
                        (retryMsg) => {
                            activeRetryOverrideMsg = retryMsg;
                            updateExportProgress(pct, retryMsg);
                        }
                    );
                } finally {
                    clearInterval(elapsedTimer);
                    activeExportAbortController = null;
                }

                // Si es Word y Gemini detectó imágenes con bounding box, recortarlas del canvas real
                if (mode === 'word' && Array.isArray(parsed.blocks)) {
                    parsed.blocks.forEach(blk => {
                        if (blk.type === 'image' && Array.isArray(blk.box)) {
                            const cropped = cropNormalizedBoxFromCanvas(canvas, blk.box);
                            if (cropped) blk.croppedImage = cropped;
                        }
                    });
                }

                aiPagesResult.push({ pageNum, data: parsed });
            }

            return aiPagesResult;
        }

        function safeGetPageObj(page, objName, timeoutMs = 450) {
            return new Promise(resolve => {
                let settled = false;
                const timer = setTimeout(() => {
                    if (!settled) { settled = true; resolve(null); }
                }, timeoutMs);
                try {
                    page.objs.get(objName, obj => {
                        if (!settled) {
                            settled = true;
                            clearTimeout(timer);
                            resolve(obj);
                        }
                    });
                } catch (e) {
                    if (!settled) {
                        settled = true;
                        clearTimeout(timer);
                        resolve(null);
                    }
                }
            });
        }

        // --- MOTOR LOCAL DE RESPALDO (SIN IA) ---
        async function analyzePdfPagesStructureLocal(options = { extractImages: true, onProgress: null }) {
            const pdf = await pdfjsLib.getDocument({ data: activeExportBuffer.slice(0) }).promise;
            const structuredPages = [];

            for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
                if (exportAbortFlag) throw new Error('EXPORT_CANCELLED');
                if (options.onProgress) {
                    options.onProgress(Math.round(((pageNum - 1) / pdf.numPages) * 85), `Analizando página ${pageNum} de ${pdf.numPages} (modo local)...`);
                }
                await new Promise(r => setTimeout(r, 0));

                const page = await pdf.getPage(pageNum);
                const viewport = page.getViewport({ scale: 1.0 });
                const textContent = await page.getTextContent();
                const styles = textContent.styles || {};

                const rawTokens = [];
                textContent.items.forEach(it => {
                    const str = (it.str || '').replace(/ /g, ' ');
                    if (!str.trim()) return;
                    const x = it.transform[4];
                    const y = it.transform[5];
                    const fontSize = Math.max(6, Math.round(Math.hypot(it.transform[2], it.transform[3]) * 10) / 10 || Math.abs(it.height) || 10);
                    const width = it.width || (str.length * fontSize * 0.48);
                    const styleInfo = styles[it.fontName] || {};
                    const fontFamily = (styleInfo.fontFamily || it.fontName || '').toLowerCase();
                    const isBold = fontFamily.includes('bold') || fontFamily.includes('black') || fontFamily.includes('heavy') || fontFamily.includes('demi');
                    const isItalic = fontFamily.includes('italic') || fontFamily.includes('oblique');
                    rawTokens.push({ str, x, y, width, fontSize, isBold, isItalic });
                });

                rawTokens.sort((a, b) => (b.y - a.y) || (a.x - b.x));
                const visualLines = [];
                rawTokens.forEach(tok => {
                    let targetLine = visualLines.find(l => Math.abs(l.y - tok.y) <= Math.max(3.5, tok.fontSize * 0.35));
                    if (!targetLine) {
                        targetLine = { y: tok.y, tokens: [] };
                        visualLines.push(targetLine);
                    }
                    targetLine.tokens.push(tok);
                });

                visualLines.sort((a, b) => b.y - a.y);
                visualLines.forEach(line => {
                    line.tokens.sort((a, b) => a.x - b.x);
                    const cells = [];
                    line.tokens.forEach(tok => {
                        if (cells.length === 0) {
                            cells.push({ text: tok.str.trim(), xStart: tok.x, xEnd: tok.x + tok.width, fontSize: tok.fontSize, isBold: tok.isBold, isItalic: tok.isItalic });
                        } else {
                            const prev = cells[cells.length - 1];
                            const gap = tok.x - prev.xEnd;
                            if (gap < Math.max(12, tok.fontSize * 1.2)) {
                                prev.text += (gap > 1.2 ? ' ' : '') + tok.str.trim();
                                prev.xEnd = Math.max(prev.xEnd, tok.x + tok.width);
                            } else {
                                cells.push({ text: tok.str.trim(), xStart: tok.x, xEnd: tok.x + tok.width, fontSize: tok.fontSize, isBold: tok.isBold, isItalic: tok.isItalic });
                            }
                        }
                    });
                    line.cells = cells;
                    line.maxFontSize = cells.reduce((m, c) => Math.max(m, c.fontSize), 10);
                    line.isBoldLine = cells.length > 0 && cells.every(c => c.isBold);
                });

                structuredPages.push({ pageNum, width: viewport.width, height: viewport.height, lines: visualLines });
            }

            return structuredPages;
        }

        // =========================================================================
        // A) EXPORTAR A WORD NATIVO (.DOCX OPENXML REAL)
        // =========================================================================
        function escapeXml(str) {
            return String(str || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&apos;');
        }

        function buildDocxParagraphXml(text, opts = {}) {
            const alignXml = opts.align ? `<w:jc w:val="${opts.align}"/>` : '';
            const spaceAfter = opts.spaceAfter !== undefined ? opts.spaceAfter : 80;
            const spaceBefore = opts.spaceBefore !== undefined ? opts.spaceBefore : 0;
            const indentXml = opts.indentTwips ? `<w:ind w:left="${opts.indentTwips}"/>` : '';
            const pPr = `<w:pPr><w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}"/>${alignXml}${indentXml}</w:pPr>`;

            const sizeHalfPts = Math.round((opts.fontSize || 10.5) * 2);
            const boldXml = opts.bold ? '<w:b/>' : '';
            const italicXml = opts.italic ? '<w:i/>' : '';
            const colorXml = opts.color ? `<w:color w:val="${opts.color}"/>` : '';
            const rPr = `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${boldXml}${italicXml}${colorXml}<w:sz w:val="${sizeHalfPts}"/><w:szCs w:val="${sizeHalfPts}"/></w:rPr>`;

            const lines = String(text || '').split('\n');
            const runsXml = lines.map((ln, idx) => {
                const br = idx > 0 ? '<w:br/>' : '';
                return `<w:r>${rPr}${br}<w:t xml:space="preserve">${escapeXml(ln)}</w:t></w:r>`;
            }).join('');

            return `<w:p>${pPr}${runsXml}</w:p>`;
        }

        function buildDocxImageParagraphXml(rId, widthPx, heightPx, picId) {
            const uniqueDocPrId = Math.max(1, parseInt(picId, 10) || 1);
            const maxWidthEmu = 5400000;
            let cx = Math.round(widthPx * 9525);
            let cy = Math.round(heightPx * 9525);
            if (cx > maxWidthEmu) {
                const ratio = maxWidthEmu / cx;
                cx = maxWidthEmu;
                cy = Math.round(cy * ratio);
            }
            return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="120"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${uniqueDocPrId}" name="Imagen ${uniqueDocPrId}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${uniqueDocPrId}" name="Imagen ${uniqueDocPrId}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
        }

        function buildDocxTableXml(rows, colWidthsPct = null, hasHeader = true) {
            if (!Array.isArray(rows) || rows.length === 0) return '';
            const colCount = rows.reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 1), 1);
            const totalTableTwips = 9638; // ~17 cm ancho útil A4

            let rawWidths = Array.isArray(colWidthsPct) && colWidthsPct.length === colCount
                ? colWidthsPct.map(v => Math.max(4, Number(v) || 10))
                : new Array(colCount).fill(1);
            const sumW = rawWidths.reduce((a, b) => a + b, 0) || colCount;
            const colTwips = rawWidths.map(w => Math.max(520, Math.round((w / sumW) * totalTableTwips)));

            const gridColsXml = colTwips.map(w => `<w:gridCol w:w="${w}"/>`).join('');
            let trsXml = '';

            rows.forEach((rowCells, rIdx) => {
                const cellsArr = Array.isArray(rowCells) ? rowCells : [String(rowCells || '')];
                const isHeader = hasHeader && rIdx === 0;
                const isTotalRow = rIdx === rows.length - 1 && cellsArr.some(c => /total/i.test(String(c || '')));
                const fillHex = isHeader ? '1E3A8A' : (isTotalRow ? 'E2E8F0' : (rIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF'));
                const textHex = isHeader ? 'FFFFFF' : '1F2937';

                let tcsXml = '';
                for (let c = 0; c < colCount; c++) {
                    const cellText = String(cellsArr[c] !== undefined && cellsArr[c] !== null ? cellsArr[c] : '').trim();
                    const isNum = /^[\d.,€$%\s+-]+$/.test(cellText) && cellText !== '';
                    const align = isHeader ? 'center' : (isNum ? 'right' : 'left');
                    const pXml = buildDocxParagraphXml(cellText, {
                        fontSize: 9.5,
                        bold: isHeader || isTotalRow,
                        color: textHex,
                        align,
                        spaceAfter: 25,
                        spaceBefore: 25
                    });
                    tcsXml += `<w:tc><w:tcPr><w:tcW w:w="${colTwips[c]}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fillHex}"/><w:vAlign w:val="center"/></w:tcPr>${pXml}</w:tc>`;
                }
                trsXml += `<w:tr>${tcsXml}</w:tr>`;
            });

            return `<w:tbl><w:tblPr><w:tblW w:w="${totalTableTwips}" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${gridColsXml}</w:tblGrid>${trsXml}</w:tbl>`;
        }

        async function exportPdfToWord() {
            if (!activeExportFile || !activeExportBuffer) return;
            const btn = document.getElementById('btnExportWord');
            const origHtml = btn ? btn.innerHTML : '';
            if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Maquetando Word...'; }
            exportAbortFlag = false;

            const useAI = document.getElementById('chkExportUseGeminiAI')?.checked;

            try {
                const zip = new JSZip();
                let docBodyXml = '';
                let relsXml = `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
                let relCounter = 2;
                let picCounter = 1;

                if (useAI) {
                    const aiPages = await analyzePdfWithGeminiAI('word');
                    if (exportAbortFlag) return;
                    updateExportProgress(92, 'Ensamblando documento Word (.docx)...');

                    aiPages.forEach((pg, pageIdx) => {
                        const blocks = pg.data?.blocks || [];
                        blocks.forEach(blk => {
                            if (blk.type === 'table' && Array.isArray(blk.rows)) {
                                docBodyXml += buildDocxTableXml(blk.rows, blk.colWidthsPct, blk.hasHeader !== false);
                                docBodyXml += buildDocxParagraphXml('', { spaceAfter: 60 });
                            } else if (blk.type === 'image' && blk.croppedImage) {
                                const currentPicId = picCounter++;
                                const rId = `rId${relCounter++}`;
                                const imgFile = `media/image${currentPicId}.jpg`;
                                const b64 = blk.croppedImage.dataUrl.replace(/^data:image\/jpeg;base64,/, '');
                                zip.file(`word/${imgFile}`, b64, { base64: true });
                                relsXml += `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${imgFile}"/>`;
                                docBodyXml += buildDocxImageParagraphXml(rId, blk.croppedImage.width, blk.croppedImage.height, currentPicId);
                            } else if (blk.type === 'heading') {
                                docBodyXml += buildDocxParagraphXml(blk.text || '', {
                                    fontSize: 13.5,
                                    bold: true,
                                    color: '1E3A8A',
                                    align: blk.align || 'left',
                                    spaceBefore: 160,
                                    spaceAfter: 80
                                });
                            } else if (blk.text) {
                                docBodyXml += buildDocxParagraphXml(blk.text, {
                                    fontSize: 10.5,
                                    bold: Boolean(blk.bold),
                                    italic: Boolean(blk.italic),
                                    color: '1F2937',
                                    align: blk.align || 'left',
                                    spaceAfter: 70
                                });
                            }
                        });

                        if (pageIdx < aiPages.length - 1) {
                            docBodyXml += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
                        }
                    });
                } else {
                    const localPages = await analyzePdfPagesStructureLocal({
                        extractImages: false,
                        onProgress: (pct, msg) => updateExportProgress(pct, msg)
                    });
                    if (exportAbortFlag) return;
                    localPages.forEach((p, pageIdx) => {
                        p.lines.forEach(l => {
                            const txt = l.cells.map(c => c.text).join('  ');
                            docBodyXml += buildDocxParagraphXml(txt, { fontSize: l.maxFontSize, bold: l.isBoldLine });
                        });
                        if (pageIdx < localPages.length - 1) {
                            docBodyXml += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
                        }
                    });
                }

                const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${docBodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

                const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault>
  </w:docDefaults>
</w:styles>`;

                zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`);

                zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);

                zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relsXml}
</Relationships>`);

                zip.file('word/styles.xml', stylesXml);
                zip.file('word/document.xml', documentXml);

                const docxBlob = await zip.generateAsync({
                    type: 'blob',
                    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(docxBlob);
                a.download = activeExportFile.name.replace(/\.[^/.]+$/, "") + '.docx';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                updateExportProgress(100, '¡Documento Word (.docx) descargado!');
                showToast('Documento Word (.docx) descargado');
            } catch (err) {
                if (err && err.message !== 'EXPORT_CANCELLED') {
                    console.error(err);
                    suiteAlert('Aviso Exportación Word:\n\n' + (err.message || 'Error al exportar a Word'));
                }
            } finally {
                resetAllExportButtons();
                setTimeout(() => updateExportProgress(0, '', false), 1200);
            }
        }

        // =========================================================================
        // B) EXPORTAR A EXCEL NATIVO (.XLSX)
        // =========================================================================
        function colIndexToExcelLetter(colIdx) {
            let letter = '';
            let n = colIdx + 1;
            while (n > 0) {
                const rem = (n - 1) % 26;
                letter = String.fromCharCode(65 + rem) + letter;
                n = Math.floor((n - 1) / 26);
            }
            return letter;
        }

        async function exportPdfToExcel() {
            if (!activeExportFile || !activeExportBuffer) return;
            const btn = document.getElementById('btnExportExcel');
            const origHtml = btn ? btn.innerHTML : '';
            if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generando Excel...'; }
            exportAbortFlag = false;

            const useAI = document.getElementById('chkExportUseGeminiAI')?.checked;

            try {
                let sheetsData = [];

                if (useAI) {
                    const aiPages = await analyzePdfWithGeminiAI('excel');
                    if (exportAbortFlag) return;
                    sheetsData = aiPages.map(pg => ({
                        title: `Pagina ${pg.pageNum}`,
                        rows: Array.isArray(pg.data?.rows) ? pg.data.rows : [['(Sin datos)']]
                    }));
                } else {
                    const localPages = await analyzePdfPagesStructureLocal({
                        extractImages: false,
                        onProgress: (pct, msg) => updateExportProgress(pct, msg)
                    });
                    if (exportAbortFlag) return;
                    sheetsData = localPages.map(p => ({
                        title: `Pagina ${p.pageNum}`,
                        rows: p.lines.map(l => l.cells.map(c => c.text))
                    }));
                }

                updateExportProgress(92, 'Generando archivo Excel (.xlsx)...');

                const zip = new JSZip();
                const sheetsXml = [];

                sheetsData.forEach(sheet => {
                    const grid = sheet.rows || [];
                    const maxCols = grid.reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 1), 1);
                    const colWidths = new Array(maxCols).fill(14);

                    let rowsXml = '';
                    grid.forEach((rowCells, rIdx) => {
                        const cellsArr = Array.isArray(rowCells) ? rowCells : [String(rowCells || '')];
                        const excelRowNum = rIdx + 1;
                        const nonEmptyCount = cellsArr.filter(c => String(c || '').trim() !== '').length;
                        const isTableHeader = rIdx <= 3 && nonEmptyCount >= 3 && cellsArr.some(c => /precio|unidad|descripci|subtotal|importe|especie|concepto|cantidad/i.test(String(c || '')));
                        const isTotalRow = rIdx === grid.length - 1 && cellsArr.some(c => /total/i.test(String(c || '')));
                        const styleAttr = isTableHeader ? ' s="1"' : (isTotalRow ? ' s="2"' : '');

                        let cellsXml = '';
                        let maxLinesInRow = 1;
                        for (let cIdx = 0; cIdx < maxCols; cIdx++) {
                            const rawVal = String(cellsArr[cIdx] !== undefined && cellsArr[cIdx] !== null ? cellsArr[cIdx] : '').trim();
                            if (!rawVal) continue;
                            const lineCount = rawVal.split('\n').length;
                            if (lineCount > maxLinesInRow) maxLinesInRow = lineCount;

                            const longestLine = rawVal.split('\n').reduce((m, ln) => Math.max(m, ln.length), 0);
                            colWidths[cIdx] = Math.min(58, Math.max(colWidths[cIdx], longestLine + 4));

                            const cellRef = `${colIndexToExcelLetter(cIdx)}${excelRowNum}`;
                            const cleanedNum = rawVal.replace(/\s|€/g, '');
                            let numericVal = null;
                            if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(cleanedNum) && cleanedNum.includes(',')) {
                                numericVal = parseFloat(cleanedNum.replace(/\./g, '').replace(',', '.'));
                            } else if (/^-?\d+(\.\d+)?$/.test(cleanedNum)) {
                                numericVal = parseFloat(cleanedNum);
                            }

                            if (numericVal !== null && !isNaN(numericVal) && !isTableHeader) {
                                cellsXml += `<c r="${cellRef}"${styleAttr}><v>${numericVal}</v></c>`;
                            } else {
                                cellsXml += `<c r="${cellRef}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(rawVal)}</t></is></c>`;
                            }
                        }
                        if (cellsXml) {
                            const rowHtAttr = maxLinesInRow > 1 ? ` ht="${maxLinesInRow * 16 + 6}" customHeight="1"` : '';
                            rowsXml += `<row r="${excelRowNum}"${rowHtAttr}>${cellsXml}</row>`;
                        }
                    });

                    if (!rowsXml) {
                        rowsXml = `<row r="1"><c r="A1" t="inlineStr"><is><t>(Página sin texto extraíble)</t></is></c></row>`;
                    }

                    let colsXml = '<cols>';
                    colWidths.forEach((w, cIdx) => {
                        colsXml += `<col min="${cIdx + 1}" max="${cIdx + 1}" width="${w}" customWidth="1"/>`;
                    });
                    colsXml += '</cols>';

                    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
                    sheetsXml.push({ title: sheet.title, xml: sheetXml });
                });

                let contentTypesSheets = '';
                let workbookSheets = '';
                let workbookRels = '';

                sheetsXml.forEach((item, idx) => {
                    const sheetNum = idx + 1;
                    zip.file(`xl/worksheets/sheet${sheetNum}.xml`, item.xml);
                    contentTypesSheets += `<Override PartName="/xl/worksheets/sheet${sheetNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`;
                    workbookSheets += `<sheet name="${escapeXml(item.title)}" sheetId="${sheetNum}" r:id="rId${sheetNum}"/>`;
                    workbookRels += `<Relationship Id="rId${sheetNum}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheetNum}.xml"/>`;
                });

                const stylesRelId = `rId${sheetsXml.length + 1}`;
                workbookRels += `<Relationship Id="${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;

                zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesSheets}
</Types>`);

                zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);

                zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheets}</sheets>
</workbook>`);

                zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRels}
</Relationships>`);

                zip.file('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`);

                const xlsxBlob = await zip.generateAsync({
                    type: 'blob',
                    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(xlsxBlob);
                a.download = activeExportFile.name.replace(/\.[^/.]+$/, "") + '.xlsx';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                updateExportProgress(100, '¡Libro Excel (.xlsx) descargado!');
                showToast('Libro Excel (.xlsx) descargado');
            } catch (err) {
                if (err && err.message !== 'EXPORT_CANCELLED') {
                    console.error(err);
                    suiteAlert('Aviso Exportación Excel:\n\n' + (err.message || 'Error al exportar a Excel'));
                }
            } finally {
                resetAllExportButtons();
                setTimeout(() => updateExportProgress(0, '', false), 1200);
            }
        }

        // =========================================================================
        // C) EXPORTAR A POWERPOINT NATIVO (.PPTX OPENXML REAL)
        // =========================================================================
        async function exportPdfToPowerPoint() {
            if (!activeExportFile || !activeExportBuffer) return;
            const btn = document.getElementById('btnExportPptx');
            const origHtml = btn ? btn.innerHTML : '';
            if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creando PPTX...'; }
            exportAbortFlag = false;

            try {
                const pdf = await pdfjsLib.getDocument({ data: activeExportBuffer.slice(0) }).promise;
                const zip = new JSZip();

                const slideW = 12192000;
                const slideH = 6858000;

                let contentTypesSlides = '';
                let presSlideIds = '';
                let presRels = '';

                for (let i = 1; i <= pdf.numPages; i++) {
                    if (exportAbortFlag) return;
                    updateExportProgress(Math.round((i / pdf.numPages) * 90), `Generando diapositiva ${i} de ${pdf.numPages}...`);
                    await new Promise(r => setTimeout(r, 0));

                    const page = await pdf.getPage(i);
                    const viewport = page.getViewport({ scale: 2.0 });
                    const canvas = document.createElement('canvas');
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;

                    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
                    const base64Img = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
                    zip.file(`ppt/media/image${i}.jpg`, base64Img, { base64: true });

                    const aspect = viewport.width / viewport.height;
                    let picW = slideW;
                    let picH = Math.round(slideW / aspect);
                    if (picH > slideH) {
                        picH = slideH;
                        picW = Math.round(slideH * aspect);
                    }
                    const offX = Math.round((slideW - picW) / 2);
                    const offY = Math.round((slideH - picH) / 2);

                    const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:pic>
        <p:nvPicPr>
          <p:cNvPr id="2" name="Diapositiva ${i}"/>
          <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>
          <p:nvPr/>
        </p:nvPicPr>
        <p:blipFill>
          <a:blip r:embed="rId2"/>
          <a:stretch><a:fillRect/></a:stretch>
        </p:blipFill>
        <p:spPr>
          <a:xfrm>
            <a:off x="${offX}" y="${offY}"/>
            <a:ext cx="${picW}" cy="${picH}"/>
          </a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        </p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;

                    const slideRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${i}.jpg"/>
</Relationships>`;

                    zip.file(`ppt/slides/slide${i}.xml`, slideXml);
                    zip.file(`ppt/slides/_rels/slide${i}.xml.rels`, slideRelsXml);

                    contentTypesSlides += `<Override PartName="/ppt/slides/slide${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`;
                    presSlideIds += `<p:sldId id="${255 + i}" r:id="rId${i + 1}"/>`;
                    presRels += `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i}.xml"/>`;
                }

                zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${contentTypesSlides}
</Types>`);

                zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`);

                zip.file('ppt/presentation.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${presSlideIds}</p:sldIdLst>
  <p:sldSz cx="${slideW}" cy="${slideH}" type="screen16x9"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`);

                zip.file('ppt/_rels/presentation.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  ${presRels}
</Relationships>`);

                zip.file('ppt/slideMasters/slideMaster1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`);

                zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`);

                zip.file('ppt/slideLayouts/slideLayout1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="En blanco"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`);

                zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`);

                zip.file('ppt/theme/theme1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Tema Office">
  <a:themeElements>
    <a:clrScheme name="Office">
      <a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
      <a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1F497D"/></a:dk2>
      <a:lt2><a:srgbClr val="EEECE1"/></a:lt2>
      <a:accent1><a:srgbClr val="4F81BD"/></a:accent1>
      <a:accent2><a:srgbClr val="C0504D"/></a:accent2>
      <a:accent3><a:srgbClr val="9BBB59"/></a:accent3>
      <a:accent4><a:srgbClr val="8064A2"/></a:accent4>
      <a:accent5><a:srgbClr val="4BACC6"/></a:accent5>
      <a:accent6><a:srgbClr val="F79646"/></a:accent6>
      <a:hlink><a:srgbClr val="0000FF"/></a:hlink>
      <a:folHlink><a:srgbClr val="800080"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office">
      <a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="38100"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`);

                const pptxBlob = await zip.generateAsync({
                    type: 'blob',
                    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
                });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(pptxBlob);
                a.download = activeExportFile.name.replace(/\.[^/.]+$/, "") + '.pptx';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                updateExportProgress(100, '¡Presentación PowerPoint (.pptx) descargada!');
                showToast('Presentación PowerPoint (.pptx) descargada');
            } catch (err) {
                console.error(err);
                showToast('Error al exportar a PowerPoint');
            } finally {
                resetAllExportButtons();
                setTimeout(() => updateExportProgress(0, '', false), 1200);
            }
        }

        async function exportPdfToImagesZip() {
            if (!activeExportFile || !activeExportBuffer) return;
            const btn = document.getElementById('btnExportImages');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Procesando fotos...';
            exportAbortFlag = false;

            try {
                const zip = new JSZip();
                const pdf = await pdfjsLib.getDocument({ data: activeExportBuffer.slice(0) }).promise;

                for (let i = 1; i <= pdf.numPages; i++) {
                    if (exportAbortFlag) return;
                    updateExportProgress(Math.round((i / pdf.numPages) * 90), `Renderizando página ${i} de ${pdf.numPages}...`);
                    await new Promise(r => setTimeout(r, 0));

                    const page = await pdf.getPage(i);
                    const viewport = page.getViewport({ scale: 2.0 });
                    const canvas = document.createElement('canvas');
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    const ctx = canvas.getContext('2d');
                    await page.render({ canvasContext: ctx, viewport: viewport }).promise;

                    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
                    const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
                    const seq = String(i).padStart(2, '0');
                    zip.file(`Pagina_${seq}.jpg`, base64Data, { base64: true });
                }

                const zipBlob = await zip.generateAsync({ type: 'blob' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(zipBlob);
                a.download = activeExportFile.name.replace(/\.[^/.]+$/, "") + '_imagenes.zip';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                updateExportProgress(100, '¡Archivo ZIP con imágenes descargado!');
                showToast('¡Archivo ZIP con imágenes descargado!');
            } catch (err) {
                console.error(err);
                showToast('Error al exportar imágenes');
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
                setTimeout(() => updateExportProgress(0, '', false), 1500);
            }
        }

        // 4. DIVIDIR / EXTRAER PÁGINAS PDF
        let activeSplitFile = null;
        let activeSplitBuffer = null;
        let activeSplitPages = 0;

        setupToolDropZone('splitDropZone', 'splitFileInput', handleSplitFileSelected);

        async function handleSplitFileSelected(file) {
            if (!file) return;
            activeSplitFile = file;
            activeSplitBuffer = await file.arrayBuffer();

            try {
                const pdf = await pdfjsLib.getDocument({ data: activeSplitBuffer.slice(0) }).promise;
                activeSplitPages = pdf.numPages;
            } catch (err) {
                activeSplitPages = 1;
            }

            document.getElementById('splitFileName').innerText = file.name;
            document.getElementById('splitFileMeta').innerText = `Total: ${activeSplitPages} pág(s). | Tamaño: ${formatFileSize(file.size)}`;
            document.getElementById('splitRangeInput').value = activeSplitPages > 1 ? `1-${activeSplitPages}` : '1';
            document.getElementById('splitDropZone').classList.add('hidden');
            document.getElementById('splitOptionsCard').classList.remove('hidden');
            showToast('PDF cargado para dividir o extraer');
        }


        // =========================================================================
        // 5. EDITOR VISUAL DE PDF (TEXTO REDIMENSIONABLE, FUENTES, PARCHES, FIRMAS)
        // =========================================================================
        let editPdfState = {
            fileName: '',
            rawBytes: null,
            pdfJsDoc: null,
            pages: [],
            currentPageIdx: 0,
            tool: 'select',
            selectedItemId: null,
            boldDefault: false,
            italicDefault: false,
            viewportScale: 1.25,
            baseWidthPt: 595,
            baseHeightPt: 842
        };

        setupToolDropZone('editPdfDropZone', 'editPdfFileInput', handleEditPdfFileSelected);

        async function handleEditPdfFileSelected(file) {
            if (!file) return;
            try {
                const buf = await file.arrayBuffer();
                const bytes = new Uint8Array(buf);
                const pdfJsDoc = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
                const pages = [];
                for (let i = 0; i < pdfJsDoc.numPages; i++) {
                    pages.push({ origPageIndex: i, rotation: 0, items: [] });
                }
                editPdfState = {
                    fileName: file.name,
                    rawBytes: bytes,
                    pdfJsDoc,
                    pages,
                    currentPageIdx: 0,
                    tool: 'select',
                    selectedItemId: null,
                    boldDefault: false,
                    italicDefault: false,
                    viewportScale: parseFloat(document.getElementById('editPdfZoomSelect')?.value || '1.25') || 1.25,
                    baseWidthPt: 595,
                    baseHeightPt: 842
                };
                document.getElementById('editPdfFileName').innerText = file.name;
                document.getElementById('editPdfDropZone').classList.add('hidden');
                document.getElementById('editPdfWorkspace').classList.remove('hidden');
                setPdfEditorTool('select');
                await renderCurrentEditPdfPage();
                showToast('PDF cargado en el editor visual');
            } catch (err) {
                console.error(err);
                showToast('No se pudo abrir el PDF en el editor');
            }
        }

        function clearEditPdfWorkspace() {
            if (!confirm(`¿Vaciar el editor y descartar los cambios no guardados de "${editPdfState.fileName || 'este PDF'}"?`)) return;
            editPdfState.rawBytes = null;
            editPdfState.pdfJsDoc = null;
            editPdfState.pages = [];
            editPdfState.selectedItemId = null;
            document.getElementById('editPdfFileInput').value = '';
            document.getElementById('editPdfWorkspace').classList.add('hidden');
            document.getElementById('editPdfDropZone').classList.remove('hidden');
            showToast('Editor PDF vaciado');
        }

        function setPdfEditorTool(tool) {
            editPdfState.tool = tool;
            document.querySelectorAll('.ed-tool-btn').forEach(btn => {
                btn.className = 'ed-tool-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 flex items-center gap-1.5';
            });
            const activeBtn = document.getElementById('edTool_' + tool);
            if (activeBtn) {
                activeBtn.className = 'ed-tool-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-600 text-white flex items-center gap-1.5 shadow-xs';
            }
            const overlay = document.getElementById('editPdfOverlayLayer');
            if (overlay) {
                overlay.style.cursor = tool === 'text' ? 'text' : (tool === 'select' ? 'default' : 'crosshair');
            }
        }

        function changeEditPdfPage(delta) {
            if (!editPdfState.pages.length) return;
            const next = editPdfState.currentPageIdx + delta;
            if (next >= 0 && next < editPdfState.pages.length) {
                editPdfState.currentPageIdx = next;
                editPdfState.selectedItemId = null;
                renderCurrentEditPdfPage();
            }
        }

        function rotateCurrentEditPdfPage() {
            const pg = editPdfState.pages[editPdfState.currentPageIdx];
            if (!pg) return;
            pg.rotation = (pg.rotation + 90) % 360;
            renderCurrentEditPdfPage();
            showToast('Página rotada 90°');
        }

        function deleteCurrentEditPdfPage() {
            if (editPdfState.pages.length <= 1) {
                showToast('El documento debe tener al menos 1 página');
                return;
            }
            if (!confirm('¿Eliminar esta página del documento PDF?')) return;
            editPdfState.pages.splice(editPdfState.currentPageIdx, 1);
            if (editPdfState.currentPageIdx >= editPdfState.pages.length) {
                editPdfState.currentPageIdx = editPdfState.pages.length - 1;
            }
            editPdfState.selectedItemId = null;
            renderCurrentEditPdfPage();
            showToast('Página eliminada');
        }

        async function renderCurrentEditPdfPage() {
            const pg = editPdfState.pages[editPdfState.currentPageIdx];
            if (!pg || !editPdfState.pdfJsDoc) return;

            const scale = parseFloat(document.getElementById('editPdfZoomSelect')?.value || '1.25') || 1.25;
            editPdfState.viewportScale = scale;

            const pdfPage = await editPdfState.pdfJsDoc.getPage(pg.origPageIndex + 1);
            const totalRot = ((pdfPage.rotate || 0) + pg.rotation) % 360;
            const baseVp = pdfPage.getViewport({ scale: 1.0, rotation: totalRot });
            editPdfState.baseWidthPt = baseVp.width;
            editPdfState.baseHeightPt = baseVp.height;

            const vp = pdfPage.getViewport({ scale, rotation: totalRot });
            const canvas = document.getElementById('editPdfBaseCanvas');
            const stage = document.getElementById('editPdfStage');
            canvas.width = vp.width;
            canvas.height = vp.height;
            stage.style.width = vp.width + 'px';
            stage.style.height = vp.height + 'px';

            await pdfPage.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;

            document.getElementById('editPdfPageInfo').innerText = 'Página ' + (editPdfState.currentPageIdx + 1) + ' de ' + editPdfState.pages.length;
            document.getElementById('editPdfPageCounterBadge').innerText = (editPdfState.currentPageIdx + 1) + ' / ' + editPdfState.pages.length;

            renderEditPdfOverlayItems();
        }

        function getCssFontFamily(family) {
            if (family === 'Calibri') return 'Calibri, Carlito, "Segoe UI", sans-serif';
            if (family === 'Georgia') return 'Georgia, Caladea, "Times New Roman", serif';
            if (family === 'Arial') return 'Arial, Helvetica, sans-serif';
            if (family === 'Times') return '"Times New Roman", Times, serif';
            if (family === 'Courier') return '"Courier New", Courier, monospace';
            return 'Arial, Helvetica, sans-serif';
        }

        function renderEditPdfOverlayItems() {
            const pg = editPdfState.pages[editPdfState.currentPageIdx];
            const overlay = document.getElementById('editPdfOverlayLayer');
            if (!pg || !overlay) return;
            const s = editPdfState.viewportScale;
            overlay.innerHTML = '';

            pg.items.forEach(item => {
                const isSel = item.id === editPdfState.selectedItemId;
                const el = document.createElement('div');
                el.dataset.itemId = item.id;
                el.style.position = 'absolute';
                el.style.left = (item.x * s) + 'px';
                el.style.top = (item.y * s) + 'px';
                el.style.cursor = 'move';
                el.style.boxSizing = 'border-box';
                if (isSel) {
                    el.style.outline = '2px dashed #2563eb';
                    el.style.outlineOffset = '1px';
                }

                if (item.type === 'text') {
                    const boxW = item.w || 180;
                    const boxH = item.h || Math.max(22, (item.fontSize || 11) * 1.6);
                    el.style.width = (boxW * s) + 'px';
                    el.style.minHeight = (boxH * s) + 'px';
                    el.style.fontFamily = getCssFontFamily(item.fontFamily || 'Helvetica');
                    el.style.fontSize = (item.fontSize * s) + 'px';
                    el.style.fontWeight = item.bold ? 'bold' : 'normal';
                    el.style.fontStyle = item.italic ? 'italic' : 'normal';
                    el.style.color = item.color || '#000000';
                    el.style.whiteSpace = 'pre-wrap';
                    el.style.wordBreak = 'break-word';
                    el.style.lineHeight = '1.2';
                    el.style.padding = '2px 4px';
                    if (isSel) el.style.backgroundColor = 'rgba(37, 99, 235, 0.05)';
                    el.innerText = item.text || 'Nuevo texto';
                    el.addEventListener('dblclick', (ev) => {
                        ev.stopPropagation();
                        const inp = document.getElementById('edSelectedTextInput');
                        if (inp) { inp.focus(); inp.select(); }
                    });
                } else if (item.type === 'whiteout') {
                    el.style.width = (item.w * s) + 'px';
                    el.style.height = (item.h * s) + 'px';
                    el.style.backgroundColor = item.fillColor || '#ffffff';
                    el.style.border = isSel ? '1px solid #2563eb' : '1px dotted rgba(148,163,184,0.6)';
                } else if (item.type === 'highlight') {
                    el.style.width = (item.w * s) + 'px';
                    el.style.height = (item.h * s) + 'px';
                    el.style.backgroundColor = 'rgba(250, 204, 21, 0.38)';
                } else if (item.type === 'box') {
                    el.style.width = (item.w * s) + 'px';
                    el.style.height = (item.h * s) + 'px';
                    el.style.border = (2 * s) + 'px solid ' + (item.color || '#dc2626');
                } else if (item.type === 'image') {
                    el.style.width = (item.w * s) + 'px';
                    el.style.height = (item.h * s) + 'px';
                    const img = document.createElement('img');
                    img.src = item.dataUrl;
                    img.style.width = '100%';
                    img.style.height = '100%';
                    img.style.objectFit = 'contain';
                    img.style.pointerEvents = 'none';
                    el.appendChild(img);
                }

                // Tirador de redimensionado para TODOS los elementos (incluido cuadro de texto)
                if (isSel) {
                    const handle = document.createElement('div');
                    handle.style.position = 'absolute';
                    handle.style.right = '-6px';
                    handle.style.bottom = '-6px';
                    handle.style.width = '12px';
                    handle.style.height = '12px';
                    handle.style.backgroundColor = '#2563eb';
                    handle.style.border = '2px solid #ffffff';
                    handle.style.borderRadius = '3px';
                    handle.style.boxShadow = '0 1px 3px rgba(0,0,0,0.4)';
                    handle.style.cursor = 'nwse-resize';
                    handle.title = 'Arrastra para redimensionar';
                    handle.addEventListener('mousedown', (ev) => startResizeEdItem(ev, item));
                    el.appendChild(handle);
                }

                el.addEventListener('mousedown', (ev) => startDragEdItem(ev, item));
                overlay.appendChild(el);
            });

            syncEdInspectorUI();
            if (typeof updateEditPdfUnsavedBadge === 'function') updateEditPdfUnsavedBadge();
        }

        function syncEdInspectorUI() {
            const pg = editPdfState.pages[editPdfState.currentPageIdx];
            const item = pg ? pg.items.find(i => i.id === editPdfState.selectedItemId) : null;
            const delBtn = document.getElementById('edDeleteSelectedBtn');
            const textBar = document.getElementById('edTextEditBar');
            const textInp = document.getElementById('edSelectedTextInput');
            const boldBtn = document.getElementById('edPropBoldBtn');
            const italicBtn = document.getElementById('edPropItalicBtn');

            if (delBtn) delBtn.classList.toggle('hidden', !item);

            const isBoldActive = item && item.type === 'text' ? Boolean(item.bold) : editPdfState.boldDefault;
            const isItalicActive = item && item.type === 'text' ? Boolean(item.italic) : editPdfState.italicDefault;
            if (boldBtn) {
                boldBtn.className = isBoldActive
                    ? 'px-2.5 py-1 border border-brand-600 rounded-lg bg-brand-600 text-white font-black text-xs'
                    : 'px-2.5 py-1 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700 font-black text-xs';
            }
            if (italicBtn) {
                italicBtn.className = isItalicActive
                    ? 'px-2.5 py-1 border border-brand-600 rounded-lg bg-brand-600 text-white italic font-serif font-bold text-xs'
                    : 'px-2.5 py-1 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700 italic font-serif font-bold text-xs';
            }

            if (item && item.type === 'text') {
                textBar.classList.remove('hidden');
                if (document.activeElement !== textInp) textInp.value = item.text || '';
                document.getElementById('edPropFontFamily').value = item.fontFamily || 'Arial';
                document.getElementById('edPropFontSize').value = String(item.fontSize || 11);
                document.getElementById('edPropColor').value = item.color || '#000000';
            } else {
                textBar.classList.add('hidden');
            }
        }

        function updateSelectedEdItemProp(prop, val) {
            const pg = editPdfState.pages[editPdfState.currentPageIdx];
            if (!pg) return;
            const item = pg.items.find(i => i.id === editPdfState.selectedItemId);
            if (!item) return;
            item[prop] = val;
            renderEditPdfOverlayItems();
        }

        function toggleSelectedEdItemBold() {
            editPdfState.boldDefault = !editPdfState.boldDefault;
            const pg = editPdfState.pages[editPdfState.currentPageIdx];
            const item = pg ? pg.items.find(i => i.id === editPdfState.selectedItemId) : null;
            if (item && item.type === 'text') {
                item.bold = !item.bold;
            }
            renderEditPdfOverlayItems();
        }

        function toggleSelectedEdItemItalic() {
            editPdfState.italicDefault = !editPdfState.italicDefault;
            const pg = editPdfState.pages[editPdfState.currentPageIdx];
            const item = pg ? pg.items.find(i => i.id === editPdfState.selectedItemId) : null;
            if (item && item.type === 'text') {
                item.italic = !item.italic;
            }
            renderEditPdfOverlayItems();
        }

        function deleteSelectedEdItem() {
            const pg = editPdfState.pages[editPdfState.currentPageIdx];
            if (!pg || !editPdfState.selectedItemId) return;
            if (!confirm('¿Eliminar el elemento seleccionado de la página?')) return;
            pg.items = pg.items.filter(i => i.id !== editPdfState.selectedItemId);
            editPdfState.selectedItemId = null;
            renderEditPdfOverlayItems();
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Delete' && editPdfState.selectedItemId && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
                deleteSelectedEdItem();
            }
        });

        function startDragEdItem(ev, item) {
            ev.stopPropagation();
            editPdfState.selectedItemId = item.id;
            renderEditPdfOverlayItems();
            const startX = ev.clientX;
            const startY = ev.clientY;
            const origX = item.x;
            const origY = item.y;
            const s = editPdfState.viewportScale;

            function onMove(mEv) {
                item.x = Math.max(0, origX + (mEv.clientX - startX) / s);
                item.y = Math.max(0, origY + (mEv.clientY - startY) / s);
                renderEditPdfOverlayItems();
            }
            function onUp() {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
            }
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        }

        function startResizeEdItem(ev, item) {
            ev.stopPropagation();
            const startX = ev.clientX;
            const startY = ev.clientY;
            const origW = item.w || 180;
            const origH = item.h || 24;
            const aspect = origW / Math.max(1, origH);
            const s = editPdfState.viewportScale;

            function onMove(mEv) {
                const newW = Math.max(24, origW + (mEv.clientX - startX) / s);
                item.w = newW;
                if (item.type === 'image' && !mEv.shiftKey) {
                    item.h = Math.max(14, newW / aspect);
                } else {
                    item.h = Math.max(14, origH + (mEv.clientY - startY) / s);
                }
                renderEditPdfOverlayItems();
            }
            function onUp() {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
            }
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        }

        (function initEditPdfOverlayEvents() {
            const overlay = document.getElementById('editPdfOverlayLayer');
            if (!overlay) return;
            overlay.addEventListener('mousedown', (ev) => {
                if (ev.target !== overlay) return;
                const pg = editPdfState.pages[editPdfState.currentPageIdx];
                if (!pg) return;
                const rect = overlay.getBoundingClientRect();
                const s = editPdfState.viewportScale;
                const xPt = (ev.clientX - rect.left) / s;
                const yPt = (ev.clientY - rect.top) / s;

                if (editPdfState.tool === 'select') {
                    editPdfState.selectedItemId = null;
                    renderEditPdfOverlayItems();
                    return;
                }

                if (editPdfState.tool === 'text') {
                    const id = 'ed_' + Math.random().toString(36).substr(2, 8);
                    const fontSize = parseInt(document.getElementById('edPropFontSize').value, 10) || 11;
                    const fontFamily = document.getElementById('edPropFontFamily')?.value || 'Arial';
                    const color = document.getElementById('edPropColor').value || '#000000';
                    pg.items.push({
                        id,
                        type: 'text',
                        x: xPt,
                        y: yPt - fontSize * 0.5,
                        w: 190,
                        h: Math.max(24, fontSize * 1.8),
                        text: 'Nuevo texto',
                        fontFamily,
                        fontSize,
                        color,
                        bold: editPdfState.boldDefault,
                        italic: editPdfState.italicDefault
                    });
                    editPdfState.selectedItemId = id;
                    setPdfEditorTool('select');
                    renderEditPdfOverlayItems();
                    setTimeout(() => {
                        const inp = document.getElementById('edSelectedTextInput');
                        if (inp) { inp.focus(); inp.select(); }
                    }, 30);
                    return;
                }

                const id = 'ed_' + Math.random().toString(36).substr(2, 8);
                const newItem = {
                    id,
                    type: editPdfState.tool,
                    x: xPt,
                    y: yPt,
                    w: 10,
                    h: 10,
                    color: document.getElementById('edPropColor').value || '#dc2626',
                    fillColor: document.getElementById('edPropFillColor').value || '#ffffff'
                };
                pg.items.push(newItem);
                editPdfState.selectedItemId = id;
                renderEditPdfOverlayItems();

                function onMove(mEv) {
                    const curX = (mEv.clientX - rect.left) / s;
                    const curY = (mEv.clientY - rect.top) / s;
                    newItem.x = Math.min(xPt, curX);
                    newItem.y = Math.min(yPt, curY);
                    newItem.w = Math.max(8, Math.abs(curX - xPt));
                    newItem.h = Math.max(6, Math.abs(curY - yPt));
                    renderEditPdfOverlayItems();
                }
                function onUp() {
                    window.removeEventListener('mousemove', onMove);
                    window.removeEventListener('mouseup', onUp);
                    setPdfEditorTool('select');
                }
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
            });

            window._editPdfInsertKind = 'image';
            window.triggerEditPdfInsertImage = function(kind = 'image') {
                window._editPdfInsertKind = kind;
                const inp = document.getElementById('editPdfImageInput');
                if (inp) inp.click();
            };

            function normalizeImageFileToEmbeddableDataUrl(file, callback) {
                const reader = new FileReader();
                reader.onload = (ev) => {
                    const rawDataUrl = ev.target.result;
                    const img = new Image();
                    img.onload = () => {
                        // Convertir WEBP/GIF/BMP (o imágenes sin cabecera PNG/JPG nativa) a PNG vía canvas para compatibilidad total con pdf-lib
                        const isNativePngOrJpg = /^data:image\/(png|jpeg|jpg);base64,/i.test(rawDataUrl);
                        if (isNativePngOrJpg) {
                            callback(rawDataUrl, img.width || 200, img.height || 200);
                        } else {
                            const c = document.createElement('canvas');
                            c.width = img.naturalWidth || img.width || 200;
                            c.height = img.naturalHeight || img.height || 200;
                            const ctx = c.getContext('2d');
                            ctx.drawImage(img, 0, 0);
                            callback(c.toDataURL('image/png'), c.width, c.height);
                        }
                    };
                    img.src = rawDataUrl;
                };
                reader.readAsDataURL(file);
            }

            window.insertImageFilesIntoEditPdf = function(fileList, dropPt = null) {
                const pg = editPdfState.pages[editPdfState.currentPageIdx];
                if (!pg || !fileList || !fileList.length) return;
                const files = Array.from(fileList).filter(f => f && f.type && f.type.startsWith('image/'));
                if (!files.length) {
                    showToast('Selecciona un archivo de imagen válido (JPG, PNG, WEBP)');
                    return;
                }
                const isSignature = window._editPdfInsertKind === 'signature';
                const maxW = isSignature ? 140 : Math.min(260, Math.round((editPdfState.baseWidthPt || 595) * 0.45));

                files.forEach((f, idx) => {
                    normalizeImageFileToEmbeddableDataUrl(f, (cleanDataUrl, natW, natH) => {
                        const ratio = (natH || 1) / (natW || 1);
                        const w = maxW;
                        const h = Math.max(16, Math.round(maxW * ratio));
                        const baseX = dropPt ? Math.max(10, dropPt.x - w / 2) : (60 + idx * 18);
                        const baseY = dropPt ? Math.max(10, dropPt.y - h / 2) : (60 + idx * 18);
                        const id = 'ed_' + Math.random().toString(36).substr(2, 8);
                        pg.items.push({
                            id,
                            type: 'image',
                            x: baseX,
                            y: baseY,
                            w,
                            h,
                            dataUrl: cleanDataUrl,
                            mimeType: cleanDataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg'
                        });
                        editPdfState.selectedItemId = id;
                        setPdfEditorTool('select');
                        renderEditPdfOverlayItems();
                    });
                });
                showToast(isSignature ? 'Firma / sello insertado' : (files.length > 1 ? `${files.length} imágenes insertadas` : 'Imagen insertada en la página'));
            };

            const imgInp = document.getElementById('editPdfImageInput');
            if (imgInp) {
                imgInp.addEventListener('change', (e) => {
                    if (e.target.files && e.target.files.length) {
                        window.insertImageFilesIntoEditPdf(e.target.files);
                    }
                    imgInp.value = '';
                });
            }

            // Permitir arrastrar y soltar imágenes directamente sobre la hoja del editor PDF
            const stageEl = document.getElementById('editPdfStage');
            if (stageEl) {
                stageEl.addEventListener('dragover', (ev) => {
                    if (ev.dataTransfer && Array.from(ev.dataTransfer.types || []).includes('Files')) {
                        ev.preventDefault();
                        stageEl.style.outline = '2px dashed #0284c7';
                    }
                });
                stageEl.addEventListener('dragleave', () => {
                    stageEl.style.outline = '';
                });
                stageEl.addEventListener('drop', (ev) => {
                    stageEl.style.outline = '';
                    if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files.length) {
                        const imgFiles = Array.from(ev.dataTransfer.files).filter(f => f.type && f.type.startsWith('image/'));
                        if (imgFiles.length) {
                            ev.preventDefault();
                            ev.stopPropagation();
                            const rect = overlay.getBoundingClientRect();
                            const s = editPdfState.viewportScale || 1;
                            window._editPdfInsertKind = 'image';
                            window.insertImageFilesIntoEditPdf(imgFiles, {
                                x: (ev.clientX - rect.left) / s,
                                y: (ev.clientY - rect.top) / s
                            });
                        }
                    }
                });
            }

            // Permitir pegar imágenes desde el portapapeles (Ctrl+V) cuando el editor PDF está visible
            document.addEventListener('paste', (ev) => {
                const ws = document.getElementById('editPdfWorkspace');
                if (!ws || ws.classList.contains('hidden')) return;
                if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;
                const items = ev.clipboardData && ev.clipboardData.items ? Array.from(ev.clipboardData.items) : [];
                const imgItems = items.filter(it => it.type && it.type.startsWith('image/'));
                if (imgItems.length) {
                    ev.preventDefault();
                    const files = imgItems.map(it => it.getAsFile()).filter(Boolean);
                    window._editPdfInsertKind = 'image';
                    window.insertImageFilesIntoEditPdf(files);
                }
            });
        })();

        function hexToPdfRgb(hex) {
            const clean = (hex || '#000000').replace('#', '');
            const r = parseInt(clean.substring(0, 2), 16) / 255 || 0;
            const g = parseInt(clean.substring(2, 4), 16) / 255 || 0;
            const b = parseInt(clean.substring(4, 6), 16) / 255 || 0;
            return PDFLib.rgb(r, g, b);
        }

        function wrapPdfTextLines(text, font, fontSize, maxWidthPt) {
            const paragraphs = String(text || '').split(String.fromCharCode(10));
            const wrapped = [];
            paragraphs.forEach(para => {
                if (!para.trim()) {
                    wrapped.push('');
                    return;
                }
                const words = para.split(' ');
                let currentLine = '';
                words.forEach(word => {
                    const testLine = currentLine ? currentLine + ' ' + word : word;
                    const w = font.widthOfTextAtSize(testLine, fontSize);
                    if (w <= maxWidthPt || !currentLine) {
                        currentLine = testLine;
                    } else {
                        wrapped.push(currentLine);
                        currentLine = word;
                    }
                });
                if (currentLine) wrapped.push(currentLine);
            });
            return wrapped;
        }

        const embeddedCustomFontCache = {};

        async function resolvePdfEditorFont(outDoc, family, bold, italic, standardFontMap) {
            const b = bold ? '1' : '0';
            const it = italic ? '1' : '0';
            const fam = family || 'Arial';

            // 1. Mapeo directo a fuentes estándar PDF (Arial -> Helvetica, Times -> TimesRoman, Courier -> Courier)
            if (fam === 'Arial' || fam === 'Helvetica') {
                return standardFontMap['Helvetica_' + b + '_' + it];
            }
            if (fam === 'Times') {
                return standardFontMap['Times_' + b + '_' + it];
            }
            if (fam === 'Courier') {
                return standardFontMap['Courier_' + b + '_' + it];
            }

            // 2. Fuentes adicionales: Calibri (Carlito métricamente idéntica) y Georgia (Caladea métricamente idéntica)
            const urls = {
                'Calibri_0_0': 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/carlito/Carlito-Regular.ttf',
                'Calibri_1_0': 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/carlito/Carlito-Bold.ttf',
                'Calibri_0_1': 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/carlito/Carlito-Italic.ttf',
                'Calibri_1_1': 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/carlito/Carlito-BoldItalic.ttf',
                'Georgia_0_0': 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/caladea/Caladea-Regular.ttf',
                'Georgia_1_0': 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/caladea/Caladea-Bold.ttf',
                'Georgia_0_1': 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/caladea/Caladea-Italic.ttf',
                'Georgia_1_1': 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/caladea/Caladea-BoldItalic.ttf'
            };

            const key = fam + '_' + b + '_' + it;
            if (urls[key] && window.fontkit) {
                try {
                    if (!embeddedCustomFontCache[key]) {
                        const res = await fetch(urls[key]);
                        if (res.ok) {
                            embeddedCustomFontCache[key] = await res.arrayBuffer();
                        }
                    }
                    if (embeddedCustomFontCache[key]) {
                        outDoc.registerFontkit(window.fontkit);
                        return await outDoc.embedFont(embeddedCustomFontCache[key], { subset: true });
                    }
                } catch (e) {
                    console.warn('Usando respaldo estándar para fuente ' + fam, e);
                }
            }

            // Respaldo offline automático si no hubiera conexión externa
            if (fam === 'Georgia') {
                return standardFontMap['Times_' + b + '_' + it];
            }
            return standardFontMap['Helvetica_' + b + '_' + it];
        }

        function updateEditPdfUnsavedBadge() {
            const badge = document.getElementById('editPdfUnsavedBadge');
            if (!badge) return;
            const hasPending = Array.isArray(editPdfState.pages) && editPdfState.pages.some(pg => (pg.items && pg.items.length > 0) || Boolean(pg.rotation));
            badge.classList.toggle('hidden', !hasPending);
        }

        function mapVisualRectToPdfPage(item, page, pdfJsViewport = null) {
            const cropBox = typeof page.getCropBox === 'function' ? page.getCropBox() : null;
            const mediaBox = typeof page.getMediaBox === 'function' ? page.getMediaBox() : { x: 0, y: 0, width: page.getSize().width, height: page.getSize().height };
            const box = (cropBox && cropBox.width > 0 && cropBox.height > 0) ? cropBox : mediaBox;
            const rot = (((page.getRotation ? page.getRotation().angle : 0) % 360) + 360) % 360;

            // Si tenemos el viewport exacto de pdf.js (scale=1.0, rotation=totalRot), convertimos directamente
            // las 4 esquinas visuales [TL, TR, BL, BR] al espacio de coordenadas PDF nativo de la página!
            if (pdfJsViewport && typeof pdfJsViewport.convertToPdfPoint === 'function') {
                const pTL = pdfJsViewport.convertToPdfPoint(item.x, item.y);
                const pTR = pdfJsViewport.convertToPdfPoint(item.x + item.w, item.y);
                const pBL = pdfJsViewport.convertToPdfPoint(item.x, item.y + item.h);
                const pBR = pdfJsViewport.convertToPdfPoint(item.x + item.w, item.y + item.h);

                const minX = Math.min(pTL[0], pTR[0], pBL[0], pBR[0]);
                const maxX = Math.max(pTL[0], pTR[0], pBL[0], pBR[0]);
                const minY = Math.min(pTL[1], pTR[1], pBL[1], pBR[1]);
                const maxY = Math.max(pTL[1], pTR[1], pBL[1], pBR[1]);

                // En pdf-lib, drawImage/drawText anclan la esquina inferior-izquierda visual (pBL) en (drawX, drawY)
                // y el vector pBL -> pBR define el eje X local rotado en sentido antihorario (CCW).
                const angleRad = Math.atan2(pBR[1] - pBL[1], pBR[0] - pBL[0]);
                const angleDeg = Math.round((angleRad * 180) / Math.PI);

                return {
                    rectX: minX,
                    rectY: minY,
                    rectW: Math.max(0.1, maxX - minX),
                    rectH: Math.max(0.1, maxY - minY),
                    drawX: pBL[0],
                    drawY: pBL[1],
                    drawW: item.w,
                    drawH: item.h,
                    rotateDeg: angleDeg
                };
            }

            // Respaldo analítico exacto si no se pasa viewport
            if (rot === 90) {
                return {
                    rectX: box.x + item.y,
                    rectY: box.y + item.x,
                    rectW: item.h,
                    rectH: item.w,
                    drawX: box.x + item.y + item.h,
                    drawY: box.y + item.x,
                    drawW: item.w,
                    drawH: item.h,
                    rotateDeg: 90
                };
            }
            if (rot === 180) {
                return {
                    rectX: box.x + (box.width - item.x - item.w),
                    rectY: box.y + item.y,
                    rectW: item.w,
                    rectH: item.h,
                    drawX: box.x + (box.width - item.x),
                    drawY: box.y + item.y + item.h,
                    drawW: item.w,
                    drawH: item.h,
                    rotateDeg: 180
                };
            }
            if (rot === 270) {
                return {
                    rectX: box.x + (box.width - item.y - item.h),
                    rectY: box.y + (box.height - item.x - item.w),
                    rectW: item.h,
                    rectH: item.w,
                    drawX: box.x + (box.width - item.y - item.h),
                    drawY: box.y + (box.height - item.x),
                    drawW: item.w,
                    drawH: item.h,
                    rotateDeg: -90
                };
            }
            return {
                rectX: box.x + item.x,
                rectY: box.y + (box.height - item.y - item.h),
                rectW: item.w,
                rectH: item.h,
                drawX: box.x + item.x,
                drawY: box.y + (box.height - item.y - item.h),
                drawW: item.w,
                drawH: item.h,
                rotateDeg: 0
            };
        }

        function convertDataUrlToCleanPngOrJpg(dataUrl) {
            return new Promise((resolve, reject) => {
                const tmpImg = new Image();
                tmpImg.onload = () => {
                    const c = document.createElement('canvas');
                    c.width = tmpImg.naturalWidth || tmpImg.width || 200;
                    c.height = tmpImg.naturalHeight || tmpImg.height || 200;
                    const ctx = c.getContext('2d');
                    ctx.drawImage(tmpImg, 0, 0);
                    resolve({
                        dataUrl: c.toDataURL('image/png'),
                        natW: c.width,
                        natH: c.height
                    });
                };
                tmpImg.onerror = () => reject(new Error('No se pudo decodificar la imagen insertada'));
                tmpImg.src = dataUrl;
            });
        }

        async function buildEditedPdfBytes() {
            const srcDoc = await PDFLib.PDFDocument.load(editPdfState.rawBytes.slice(0), { ignoreEncryption: true });
            const outDoc = await PDFLib.PDFDocument.create();

            const fontMap = {
                'Helvetica_0_0': await outDoc.embedFont(PDFLib.StandardFonts.Helvetica),
                'Helvetica_1_0': await outDoc.embedFont(PDFLib.StandardFonts.HelveticaBold),
                'Helvetica_0_1': await outDoc.embedFont(PDFLib.StandardFonts.HelveticaOblique),
                'Helvetica_1_1': await outDoc.embedFont(PDFLib.StandardFonts.HelveticaBoldOblique),
                'Times_0_0': await outDoc.embedFont(PDFLib.StandardFonts.TimesRoman),
                'Times_1_0': await outDoc.embedFont(PDFLib.StandardFonts.TimesRomanBold),
                'Times_0_1': await outDoc.embedFont(PDFLib.StandardFonts.TimesRomanItalic),
                'Times_1_1': await outDoc.embedFont(PDFLib.StandardFonts.TimesRomanBoldItalic),
                'Courier_0_0': await outDoc.embedFont(PDFLib.StandardFonts.Courier),
                'Courier_1_0': await outDoc.embedFont(PDFLib.StandardFonts.CourierBold),
                'Courier_0_1': await outDoc.embedFont(PDFLib.StandardFonts.CourierOblique),
                'Courier_1_1': await outDoc.embedFont(PDFLib.StandardFonts.CourierBoldOblique)
            };

            for (let i = 0; i < editPdfState.pages.length; i++) {
                const pgMeta = editPdfState.pages[i];
                const [copiedPage] = await outDoc.copyPages(srcDoc, [pgMeta.origPageIndex]);
                if (pgMeta.rotation) {
                    const prevRot = copiedPage.getRotation().angle || 0;
                    copiedPage.setRotation(PDFLib.degrees((prevRot + pgMeta.rotation) % 360));
                }
                outDoc.addPage(copiedPage);

                let pdfJsBaseVp = null;
                if (editPdfState.pdfJsDoc) {
                    try {
                        const pdfJsPg = await editPdfState.pdfJsDoc.getPage(pgMeta.origPageIndex + 1);
                        const totalRot = ((pdfJsPg.rotate || 0) + (pgMeta.rotation || 0)) % 360;
                        pdfJsBaseVp = pdfJsPg.getViewport({ scale: 1.0, rotation: totalRot });
                    } catch (vpErr) {
                        pdfJsBaseVp = null;
                    }
                }

                for (const item of pgMeta.items) {
                    const mapped = mapVisualRectToPdfPage(item, copiedPage, pdfJsBaseVp);
                    const rotOpt = mapped.rotateDeg ? { rotate: PDFLib.degrees(mapped.rotateDeg) } : {};

                    if (item.type === 'whiteout') {
                        copiedPage.drawRectangle({
                            x: mapped.rectX,
                            y: mapped.rectY,
                            width: mapped.rectW,
                            height: mapped.rectH,
                            color: hexToPdfRgb(item.fillColor || '#ffffff')
                        });
                    } else if (item.type === 'highlight') {
                        copiedPage.drawRectangle({
                            x: mapped.rectX,
                            y: mapped.rectY,
                            width: mapped.rectW,
                            height: mapped.rectH,
                            color: PDFLib.rgb(0.98, 0.8, 0.08),
                            opacity: 0.35
                        });
                    } else if (item.type === 'box') {
                        copiedPage.drawRectangle({
                            x: mapped.rectX,
                            y: mapped.rectY,
                            width: mapped.rectW,
                            height: mapped.rectH,
                            borderColor: hexToPdfRgb(item.color || '#dc2626'),
                            borderWidth: 1.8
                        });
                    } else if (item.type === 'text' && item.text) {
                        const fSize = item.fontSize || 11;
                        const fam = item.fontFamily || 'Arial';
                        const chosenFont = await resolvePdfEditorFont(outDoc, fam, item.bold, item.italic, fontMap);
                        const maxW = Math.max(20, (item.w || 190) - 6);
                        const lines = wrapPdfTextLines(item.text, chosenFont, fSize, maxW);
                        const lineHeight = fSize * 1.2;

                        lines.forEach((ln, idx) => {
                            if (!ln) return;
                            const lineItem = {
                                x: item.x + 3,
                                y: item.y + fSize + (idx * lineHeight),
                                w: item.w || 190,
                                h: 0
                            };
                            const lineMapped = mapVisualRectToPdfPage(lineItem, copiedPage, pdfJsBaseVp);
                            copiedPage.drawText(ln, {
                                x: lineMapped.drawX,
                                y: lineMapped.drawY,
                                size: fSize,
                                font: chosenFont,
                                color: hexToPdfRgb(item.color || '#000000'),
                                ...rotOpt
                            });
                        });
                    } else if (item.type === 'image' && item.dataUrl) {
                        let embeddedImg = null;
                        try {
                            if (/^data:image\/png/i.test(item.dataUrl)) {
                                embeddedImg = await outDoc.embedPng(item.dataUrl);
                            } else if (/^data:image\/(jpeg|jpg)/i.test(item.dataUrl)) {
                                embeddedImg = await outDoc.embedJpg(item.dataUrl);
                            }
                        } catch (embedErr) {
                            embeddedImg = null;
                        }
                        if (!embeddedImg) {
                            const converted = await convertDataUrlToCleanPngOrJpg(item.dataUrl);
                            embeddedImg = await outDoc.embedPng(converted.dataUrl);
                        }

                        // Ajustar proporciones exactas (object-fit: contain) igual que en la vista previa del editor
                        const imgRatio = (embeddedImg.width || 1) / (embeddedImg.height || 1);
                        const boxRatio = (item.w || 1) / (item.h || 1);
                        let drawW = item.w;
                        let drawH = item.h;
                        let offsetX = 0;
                        let offsetY = 0;
                        if (imgRatio > boxRatio) {
                            drawH = item.w / imgRatio;
                            offsetY = (item.h - drawH) / 2;
                        } else {
                            drawW = item.h * imgRatio;
                            offsetX = (item.w - drawW) / 2;
                        }

                        const fittedMapped = mapVisualRectToPdfPage({
                            x: item.x + offsetX,
                            y: item.y + offsetY,
                            w: drawW,
                            h: drawH
                        }, copiedPage, pdfJsBaseVp);

                        copiedPage.drawImage(embeddedImg, {
                            x: fittedMapped.drawX,
                            y: fittedMapped.drawY,
                            width: fittedMapped.drawW,
                            height: fittedMapped.drawH,
                            ...rotOpt
                        });
                    }
                }
            }

            return await outDoc.save();
        }

        async function applyAndSaveEditedPdfInPlace() {
            if (!editPdfState.rawBytes || !editPdfState.pages.length) return;
            const btn = document.getElementById('btnApplyEditPdfChanges');
            const origHtml = btn ? btn.innerHTML : '';
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
            }

            try {
                const outBytes = await buildEditedPdfBytes();
                const uint8 = new Uint8Array(outBytes);
                const pdfJsDoc = await pdfjsLib.getDocument({ data: uint8.slice(0) }).promise;
                const newPages = [];
                for (let i = 0; i < pdfJsDoc.numPages; i++) {
                    newPages.push({ origPageIndex: i, rotation: 0, items: [] });
                }
                const prevPageIdx = Math.min(editPdfState.currentPageIdx, newPages.length - 1);
                editPdfState.rawBytes = uint8;
                editPdfState.pdfJsDoc = pdfJsDoc;
                editPdfState.pages = newPages;
                editPdfState.currentPageIdx = Math.max(0, prevPageIdx);
                editPdfState.selectedItemId = null;

                await renderCurrentEditPdfPage();
                updateEditPdfUnsavedBadge();
                showToast('¡Cambios guardados e incrustados en el PDF!');
            } catch (err) {
                console.error(err);
                suiteAlert('Error al guardar los cambios en el PDF:\n\n' + (err.message || err));
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = origHtml;
                }
            }
        }

        async function exportEditedPdfDocument(directPrint = false) {
            if (!editPdfState.rawBytes || !editPdfState.pages.length) return;
            const btn = directPrint
                ? document.getElementById('btnPrintEditedPdfDirect')
                : document.getElementById('btnSaveEditedPdf');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = directPrint
                ? '<i class="fa-solid fa-spinner fa-spin"></i> Preparando...'
                : '<i class="fa-solid fa-spinner fa-spin"></i> Generando PDF...';

            try {
                const outBytes = await buildEditedPdfBytes();
                const outName = editPdfState.fileName.replace(/\.[^/.]+$/, '') + '_EDITADO.pdf';
                if (directPrint) {
                    printPdfBytesDirectly(outBytes, outName);
                    showToast('Abriendo diálogo de impresión del PDF editado...');
                    return;
                }
                const blob = new Blob([outBytes], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = outName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 10000);
                showToast('¡PDF editado y descargado!');
            } catch (err) {
                console.error(err);
                suiteAlert('Error al generar el PDF editado:\n\n' + (err.message || err));
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }

        function clearSplitFile() {
            activeSplitFile = null;
            activeSplitBuffer = null;
            activeSplitPages = 0;
            document.getElementById('splitFileInput').value = '';
            document.getElementById('splitOptionsCard').classList.add('hidden');
            document.getElementById('splitDropZone').classList.remove('hidden');
            showToast('Archivo descartado');
        }

        function parsePageRanges(rangeStr, maxPages) {
            const indices = [];
            const parts = String(rangeStr || '').split(',');
            for (const rawPart of parts) {
                const part = rawPart.trim();
                if (!part) continue;
                if (part.includes('-')) {
                    const bounds = part.split('-').map(s => parseInt(s.trim(), 10));
                    if (bounds.length === 2 && !isNaN(bounds[0]) && !isNaN(bounds[1])) {
                        const start = Math.max(1, Math.min(bounds[0], bounds[1]));
                        const end = Math.min(maxPages, Math.max(bounds[0], bounds[1]));
                        for (let p = start; p <= end; p++) {
                            indices.push(p - 1);
                        }
                    }
                } else {
                    const p = parseInt(part, 10);
                    if (!isNaN(p) && p >= 1 && p <= maxPages) {
                        indices.push(p - 1);
                    }
                }
            }
            return indices;
        }

        async function executeExtractRange() {
            if (!activeSplitFile || !activeSplitBuffer) return;
            const rangeStr = document.getElementById('splitRangeInput').value.trim();
            if (!rangeStr) {
                showToast('Indica las páginas a extraer (ej: 1-3, 5)');
                return;
            }

            const btn = document.getElementById('btnExtractRange');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Extrayendo...';

            try {
                const { PDFDocument } = window.PDFLib;
                const srcDoc = await PDFDocument.load(activeSplitBuffer.slice(0), { ignoreEncryption: true });
                const totalPages = srcDoc.getPageCount();
                const pageIndices = parsePageRanges(rangeStr, totalPages);

                if (pageIndices.length === 0) {
                    showToast(`Rango inválido. El documento tiene ${totalPages} pág(s).`);
                    return;
                }

                const newDoc = await PDFDocument.create();
                const copiedPages = await newDoc.copyPages(srcDoc, pageIndices);
                copiedPages.forEach(p => newDoc.addPage(p));

                const bytes = await newDoc.save();
                const blob = new Blob([bytes], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                const safeTag = rangeStr.replace(/[^0-9,-]/g, '').replace(/,/g, '_');
                const a = document.createElement('a');
                a.href = url;
                a.download = `${activeSplitFile.name.replace(/\.[^/.]+$/, '')}_pags_${safeTag || 'extraidas'}.pdf`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                showToast(`¡${pageIndices.length} página(s) extraída(s) con éxito!`);
            } catch (err) {
                console.error(err);
                showToast('Error al extraer las páginas del PDF');
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }

        async function executeSplitAllPages() {
            if (!activeSplitFile || !activeSplitBuffer) return;
            const btn = document.getElementById('btnSplitAllPages');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Separando páginas...';

            try {
                const { PDFDocument } = window.PDFLib;
                const srcDoc = await PDFDocument.load(activeSplitBuffer.slice(0), { ignoreEncryption: true });
                const totalPages = srcDoc.getPageCount();
                const baseName = activeSplitFile.name.replace(/\.[^/.]+$/, '');
                const zip = new JSZip();

                for (let i = 0; i < totalPages; i++) {
                    const singleDoc = await PDFDocument.create();
                    const [copiedPage] = await singleDoc.copyPages(srcDoc, [i]);
                    singleDoc.addPage(copiedPage);
                    const pageBytes = await singleDoc.save();
                    const seq = String(i + 1).padStart(2, '0');
                    zip.file(`${baseName}_Pag_${seq}.pdf`, pageBytes);
                }

                const zipBlob = await zip.generateAsync({ type: 'blob' });
                const url = URL.createObjectURL(zipBlob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${baseName}_paginas_separadas.zip`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                showToast(`¡${totalPages} PDF(s) separados en .ZIP!`);
            } catch (err) {
                console.error(err);
                showToast('Error al separar las páginas del PDF');
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }


        window.lastCompressedPdfBytes = null;

        async function printMergedPdfDirect() {
            if (typeof filesList === 'undefined' || filesList.length === 0) return;
            const btn = document.getElementById('mergePrintBtn');
            const origHtml = btn ? btn.innerHTML : '';
            if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Preparando...</span>'; }
            try {
                const { PDFDocument } = window.PDFLib;
                const mergedPdf = await PDFDocument.create();
                for (let i = 0; i < filesList.length; i++) {
                    const item = filesList[i];
                    const pdfToCopy = await PDFDocument.load(item.arrayBuffer.slice(0), { ignoreEncryption: true });
                    const copiedPages = await mergedPdf.copyPages(pdfToCopy, pdfToCopy.getPageIndices());
                    copiedPages.forEach((page) => mergedPdf.addPage(page));
                }
                const mergedPdfBytes = await mergedPdf.save();
                let fileName = (document.getElementById('outputFileName')?.value || 'documento_combinado').trim();
                if (!fileName.toLowerCase().endsWith('.pdf')) fileName += '.pdf';
                if (typeof printPdfBytesDirectly === 'function') {
                    printPdfBytesDirectly(mergedPdfBytes, fileName);
                }
            } catch (err) {
                console.error(err);
                showToast('Error al preparar la impresión de los PDFs');
            } finally {
                if (btn) { btn.disabled = false; btn.innerHTML = origHtml; }
            }
        }

        function printCompressedPdfDirect() {
            if (!window.lastCompressedPdfBytes) {
                showToast('Primero optimiza el PDF para poder imprimirlo');
                return;
            }
            const outName = (activeCompressFile ? activeCompressFile.name.replace(/\.[^/.]+$/, '') : 'documento') + '_optimizado.pdf';
            if (typeof printPdfBytesDirectly === 'function') {
                printPdfBytesDirectly(window.lastCompressedPdfBytes, outName);
            }
        }
