// --- LÓGICA CONVERTIDOR ALBARÁN ---
        let albaranesList = [];
        const albaranDropZone = document.getElementById('albaranDropZone');
        const albaranInput = document.getElementById('albaranInput');
        const albaranListSection = document.getElementById('albaranListSection');
        const albaranListContainer = document.getElementById('albaranList');

        ['dragenter', 'dragover'].forEach(name => {
            albaranDropZone.addEventListener(name, (e) => { e.preventDefault(); albaranDropZone.classList.add('drag-over'); });
        });
        ['dragleave', 'drop'].forEach(name => {
            albaranDropZone.addEventListener(name, (e) => { e.preventDefault(); albaranDropZone.classList.remove('drag-over'); });
        });
        albaranDropZone.addEventListener('drop', (e) => {
            const files = Array.from(e.dataTransfer.files).filter(f => f.type === 'application/pdf' || f.name.endsWith('.pdf'));
            if (files.length > 0) procesarAlbaranes(files);
        });
        albaranInput.addEventListener('change', (e) => {
            const files = Array.from(e.target.files).filter(f => f.type === 'application/pdf' || f.name.endsWith('.pdf'));
            if (files.length > 0) procesarAlbaranes(files);
            albaranInput.value = '';
        });

        async function procesarAlbaranes(files) {
            mostrarStatusAlbaran(`Procesando ${files.length} presupuesto(s)...`, 'info');
            for (const file of files) {
                const item = {
                    id: Math.random().toString(36).substr(2, 9),
                    originalName: file.name,
                    outName: file.name.replace(/\.[^/.]+$/, "") + '_ALBARAN.pdf',
                    url: null,
                    blob: null,
                    rawBuffer: null,
                    extractedDocNum: '',
                    extractedClient: '',
                    extractedLines: [],
                    savedObservaciones: '',
                    savedTransport: 'SEUR',
                    savedTransportCustom: '',
                    savedBultos: '1 bulto',
                    error: false
                };

                try {
                    const arrayBuffer = await file.arrayBuffer();
                    item.rawBuffer = arrayBuffer.slice(0);
                    const pdfDoc = await PDFLib.PDFDocument.load(arrayBuffer);
                    const font = await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
                    const pages = pdfDoc.getPages();

                    const incluirEntregado = document.getElementById('chkIncluirEntregado') ? document.getElementById('chkIncluirEntregado').checked : true;

                    const fontBold = incluirEntregado ? await pdfDoc.embedFont(PDFLib.StandardFonts.HelveticaBold) : null;
                    // Si el presupuesto tiene más de 1 página, la última página contiene la cláusula RGPD/Protección de Datos
                    // y el bloque de totales/condiciones bancarias/firma está en la penúltima página (pages.length - 2).
                    const summaryPageIndex = pages.length > 1 ? pages.length - 2 : 0;

                    for (let index = 0; index < pages.length; index++) {
                        const page = pages[index];
                        if (index === 0) {
                            // Tapar 'PRESUPUESTO A:' en la cabecera de la primera página
                            page.drawRectangle({
                                x: 315.0,
                                y: 710.0,
                                width: 160.0,
                                height: 16.0,
                                color: PDFLib.rgb(1, 1, 1),
                            });
                        }

                        if (index === summaryPageIndex) {
                            // 1. Al ser albarán, se eliminan SIEMPRE las condiciones de oferta y datos bancarios en la página de totales (penúltima si hay cláusula RGPD final, o primera si es de 1 página)
                            // Cubre desde Y=92 hasta Y=210 para tapar también el pie bancario y la solicitud de pedido firmada
                            page.drawRectangle({
                                x: 50.0,
                                y: 92.0,
                                width: 285.0,
                                height: 118.0,
                                color: PDFLib.rgb(1, 1, 1),
                            });

                            // 2. Si el check está activo, se estampa 'Entregado:' en esa misma página alineado con la línea vertical de la tabla superior (X=96.38)
                            if (incluirEntregado && fontBold) {
                                page.drawText('Entregado:', {
                                    x: 96.38,
                                    y: 185.0,
                                    size: 11.0,
                                    font: fontBold,
                                    color: PDFLib.rgb(0, 0, 0),
                                });
                            }
                        }

                        page.drawRectangle({
                            x: 483.0,
                            y: 772.2,
                            width: 54.0,
                            height: 11.8,
                            color: PDFLib.rgb(1, 1, 1),
                        });
                        const texto = 'Nº Albarán';
                        const fontSize = 8.0;
                        const textWidth = font.widthOfTextAtSize(texto, fontSize);
                        const textX = 481.89 + (56.69 - textWidth) / 2;

                        page.drawText(texto, {
                            x: textX,
                            y: 775.11,
                            size: fontSize,
                            font: font,
                            color: PDFLib.rgb(0, 0, 0),
                        });

                        if (index > 0) {
                            // Limpiar pie 'N°Presupuesto' en todas las páginas posteriores a la primera
                            page.drawRectangle({
                                x: 450,
                                y: 10,
                                width: 76,
                                height: 16,
                                color: PDFLib.rgb(1, 1, 1),
                            });
                        }
                    }

                    const pdfBytes = await pdfDoc.save();
                    item.pdfBytes = pdfBytes;
                    item.blob = new Blob([pdfBytes], { type: 'application/pdf' });
                    item.url = URL.createObjectURL(item.blob);

                    // Extraer automáticamente metadatos y líneas para permitir impresión en lote y copiado rápido
                    const meta = await extractDocMeta(item.rawBuffer);
                    item.extractedDocNum = meta.docNum || file.name.replace(/\.[^/.]+$/, "");
                    item.extractedClient = meta.client || '';
                    item.extractedLines = await extractLinesFromPdf(item.rawBuffer);
                } catch (error) {
                    console.error(error);
                    item.error = true;
                }
                albaranesList.push(item);
                if (!item.error) {
                    await recordAlbaranItemInHistory(item);
                }
            }
            renderAlbaranList();
            mostrarStatusAlbaran('¡Procesamiento finalizado!', 'success');
        }

        function renderAlbaranList() {
            if (albaranesList.length === 0) {
                albaranListSection.classList.add('hidden');
                document.getElementById('albaranDropText').innerText = 'Haz clic aquí o arrastra uno o varios PDFs de Presupuesto';
                return;
            }

            albaranListSection.classList.remove('hidden');
            document.getElementById('albaranCount').textContent = albaranesList.length;
            document.getElementById('albaranDropText').innerText = `${albaranesList.length} archivo(s) procesado(s)`;
            albaranListContainer.innerHTML = '';

            albaranesList.forEach((item, index) => {
                const el = document.createElement('div');
                el.className = 'flex items-center justify-between p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm text-sm';
                
                if (item.error) {
                    el.innerHTML = `
                        <div class="flex items-center space-x-3 truncate mr-2">
                            <span class="text-xs font-mono font-bold text-gray-400 w-5 text-right">${index + 1}.</span>
                            <i class="fa-solid fa-triangle-exclamation text-red-500 text-lg flex-shrink-0"></i>
                            <div class="truncate">
                                <p class="font-medium text-gray-800 dark:text-gray-200 truncate">${escapeHtml(item.originalName)}</p>
                                <p class="text-xs text-red-500 font-medium">Error al procesar este archivo</p>
                            </div>
                        </div>
                        <button onclick="removeAlbaran('${item.id}')" class="p-1.5 text-red-400 hover:text-red-600 dark:hover:text-red-300 ml-1"><i class="fa-solid fa-trash-can"></i></button>
                    `;
                } else {
                    el.innerHTML = `
                        <div class="flex items-center space-x-3 truncate mr-2">
                            <span class="text-xs font-mono font-bold text-gray-400 w-5 text-right">${index + 1}.</span>
                            <i class="fa-solid fa-file-circle-check text-green-500 text-lg flex-shrink-0"></i>
                            <div class="truncate">
                                <p class="font-medium text-gray-800 dark:text-gray-200 truncate" title="${escapeHtml(item.outName)}">${escapeHtml(item.outName)}</p>
                                <p class="text-xs text-gray-400 truncate">Origen: ${escapeHtml(item.originalName)}</p>
                            </div>
                        </div>
                        <div class="flex items-center space-x-2 flex-shrink-0">
                            <select onchange="updateAlbaranQuickTransport('${item.id}', this.value)" title="Seleccionar agencia de transporte directamente" class="py-1.5 px-2.5 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-900/30 text-brand-700 dark:text-brand-300 border border-blue-200 dark:border-blue-800 focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer">
                                <option value="SEUR" ${(item.savedTransport || 'SEUR') === 'SEUR' ? 'selected' : ''}>SEUR</option>
                                <option value="GLS" ${item.savedTransport === 'GLS' ? 'selected' : ''}>GLS</option>
                                <option value="MRW" ${item.savedTransport === 'MRW' ? 'selected' : ''}>MRW</option>
                                <option value="Recogida" ${item.savedTransport === 'Recogida' ? 'selected' : ''}>Recogida</option>
                                <option value="Otro" ${item.savedTransport === 'Otro' ? 'selected' : ''}>Otro</option>
                            </select>
                            <button type="button" onclick="openChecklistModal('${item.id}')" class="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-lg transition shadow-xs flex items-center gap-1.5" title="Preparar e imprimir checklist / pack completo y copiar datos de envío">
                                <i class="fa-solid fa-clipboard-check"></i>
                                <span>Checklist / Pack</span>
                            </button>
                            ${item.pdfBytes ? `<button type="button" onclick="sendAlbaranBySuiteMail('${item.id}')" class="px-2.5 py-1.5 bg-brand-50 hover:bg-brand-100 dark:bg-brand-900/40 dark:hover:bg-brand-900/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700 rounded-lg text-xs font-bold transition flex items-center gap-1" title="Enviar este albarán por Correo Corporativo con plantilla de aviso y PDF adjunto">
                                <i class="fa-solid fa-paper-plane"></i> <span>Enviar Email</span>
                            </button>` : ''}
                            ${item.pdfBytes ? `<button type="button" onclick="printSingleAlbaranDirect('${item.id}')" class="p-2 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-gray-700 rounded-lg transition" title="Imprimir directamente este albarán">
                                <i class="fa-solid fa-print"></i>
                            </button>` : ''}
                            ${item.url ? `<a href="${item.url}" download="${escapeHtml(item.outName)}" class="p-2 text-brand-600 hover:bg-brand-50 dark:hover:bg-gray-700 rounded-lg transition" title="Guardar este albarán como PDF">
                                <i class="fa-solid fa-file-pdf"></i>
                            </a>` : ''}
                            <button onclick="removeAlbaran('${item.id}')" class="p-1.5 text-red-400 hover:text-red-600 dark:hover:text-red-300 ml-1"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                    `;
                }
                albaranListContainer.appendChild(el);
            });
        }

        function updateAlbaranQuickTransport(id, newTransport) {
            const item = albaranesList.find(a => a.id === id);
            if (!item) return;
            item.savedTransport = newTransport;
            if (newTransport === 'Otro' && !item.savedTransportCustom) {
                const custom = prompt('Indica el nombre de la agencia o transporte:', '');
                if (custom && custom.trim()) {
                    item.savedTransportCustom = custom.trim();
                }
            }
            recordAlbaranItemInHistory(item);
            showToast(`Transporte asignado: ${newTransport === 'Otro' && item.savedTransportCustom ? item.savedTransportCustom : newTransport}`);
        }

        function removeAlbaran(id) {
            const item = albaranesList.find(i => i.id === id);
            if (!item) return;
            if (!confirm(`¿Eliminar el albarán "${item.outName || item.originalName || 'seleccionado'}" de la lista?`)) return;
            if (item.url) URL.revokeObjectURL(item.url);
            albaranesList = albaranesList.filter(i => i.id !== id);
            renderAlbaranList();
        }

        function clearAllAlbaranes() {
            if (albaranesList.length === 0) return;
            if (!confirm(`¿Vaciar los ${albaranesList.length} albarán(es) de la lista?`)) return;
            albaranesList.forEach(item => {
                if (item.url) URL.revokeObjectURL(item.url);
            });
            albaranesList = [];
            renderAlbaranList();
            document.getElementById('albaranStatusBox').classList.add('hidden');
        }

        async function downloadAllAlbaranesZip() {
            const validos = albaranesList.filter(i => !i.error && i.blob);
            if (validos.length === 0) return;

            const btn = document.getElementById('downloadAllAlbaranesZipBtn');
            const origHTML = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generando ZIP...';

            try {
                const zip = new JSZip();
                validos.forEach(item => {
                    zip.file(item.outName, item.blob);
                });
                const zipContent = await zip.generateAsync({ type: 'blob' });
                const url = URL.createObjectURL(zipContent);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'Albaranes_Generados.zip';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            } catch (err) {
                console.error(err);
                showToast('Error al generar el archivo ZIP');
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHTML;
            }
        }

        function mostrarStatusAlbaran(msg, type) {
            const box = document.getElementById('albaranStatusBox');
            box.innerText = msg;
            box.classList.remove('hidden', 'bg-red-100', 'text-red-700', 'bg-green-100', 'text-green-700', 'bg-blue-100', 'text-blue-700');
            if (type === 'error') box.classList.add('bg-red-100', 'text-red-700');
            else if (type === 'success') box.classList.add('bg-green-100', 'text-green-700');
            else box.classList.add('bg-blue-100', 'text-blue-700');
        }
