// --- LÓGICA DE CHECKLIST Y HOJA DE PICKING INTEGRADA ---
        let activeChecklistAlbaranId = null;
        let activeChecklistItems = [];

        async function pasteClipboardToObservaciones() {
            try {
                if (navigator.clipboard && navigator.clipboard.readText) {
                    const text = await navigator.clipboard.readText();
                    if (text && text.trim()) {
                        const obs = document.getElementById('chkObservaciones');
                        obs.value = (obs.value ? obs.value + '\n' : '') + text.trim();
                        showToast('Texto pegado desde el portapapeles');
                        return;
                    }
                }
                showToast('Usa Ctrl+V para pegar en el recuadro');
            } catch (err) {
                showToast('Usa Ctrl+V para pegar en el recuadro');
            }
        }

        function selectChkTransport(trans) {
            document.getElementById('chkTransportVal').value = trans;
            if (activeChecklistAlbaranId) {
                const item = albaranesList.find(a => a.id === activeChecklistAlbaranId);
                if (item) item.savedTransport = trans;
            }
            const buttons = document.querySelectorAll('.chk-trans-btn');
            buttons.forEach(b => {
                b.classList.remove('bg-brand-600', 'text-white', 'border-brand-600');
                b.classList.add('border-gray-200', 'dark:border-gray-600');
            });
            const activeBtn = document.getElementById(`chkBtn${trans}`);
            if (activeBtn) {
                activeBtn.classList.add('bg-brand-600', 'text-white', 'border-brand-600');
                activeBtn.classList.remove('border-gray-200', 'dark:border-gray-600');
            }
            const customInput = document.getElementById('chkTransportCustom');
            if (trans === 'Otro') {
                customInput.classList.remove('hidden');
                customInput.focus();
            } else {
                customInput.classList.add('hidden');
            }
        }

        async function openChecklistModal(id) {
            activeChecklistAlbaranId = id;
            const item = albaranesList.find(a => a.id === id);
            if (!item) return;

            document.getElementById('chkDocNum').value = item.extractedDocNum || item.originalName.replace(/\.[^/.]+$/, "");
            document.getElementById('chkClientName').value = item.extractedClient || '';
            document.getElementById('chkObservaciones').value = item.savedObservaciones || '';
            document.getElementById('chkBultos').value = item.savedBultos || '';
            
            selectChkTransport(item.savedTransport || 'SEUR');
            if (item.savedTransport === 'Otro' && item.savedTransportCustom) {
                document.getElementById('chkTransportCustom').value = item.savedTransportCustom;
            }

            activeChecklistItems = item.extractedLines && item.extractedLines.length > 0 
                ? JSON.parse(JSON.stringify(item.extractedLines)) 
                : [];

            // Si aún no hemos parseado el PDF, extraemos automáticamente los datos reales
            if (item.rawBuffer && (activeChecklistItems.length === 0 || !item.extractedClient)) {
                const meta = await extractDocMeta(item.rawBuffer);
                if (meta.docNum) {
                    item.extractedDocNum = meta.docNum;
                    document.getElementById('chkDocNum').value = meta.docNum;
                }
                if (meta.client) {
                    item.extractedClient = meta.client;
                    document.getElementById('chkClientName').value = meta.client;
                }

                if (activeChecklistItems.length === 0) {
                    activeChecklistItems = await extractLinesFromPdf(item.rawBuffer);
                    item.extractedLines = activeChecklistItems;
                }
            }

            renderChkItemsTable();
            document.getElementById('checklistModal').classList.remove('hidden');
        }

        function closeChecklistModal() {
            if (activeChecklistAlbaranId) {
                const item = albaranesList.find(a => a.id === activeChecklistAlbaranId);
                if (item) {
                    item.extractedDocNum = document.getElementById('chkDocNum').value.trim();
                    item.extractedClient = document.getElementById('chkClientName').value.trim();
                    item.savedObservaciones = document.getElementById('chkObservaciones').value.trim();
                    item.savedTransport = document.getElementById('chkTransportVal').value;
                    item.savedTransportCustom = document.getElementById('chkTransportCustom').value.trim();
                    item.savedBultos = document.getElementById('chkBultos').value.trim();
                    item.extractedLines = activeChecklistItems;
                }
            }
            document.getElementById('checklistModal').classList.add('hidden');
            renderAlbaranList();
        }

        async function extractDocMeta(buffer) {
            try {
                const pdf = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
                const page = await pdf.getPage(1);
                const textContent = await page.getTextContent();
                const items = textContent.items;

                let docNum = '';
                const clientLinesByY = {};

                // 1. Extraer Nº de presupuesto / albarán (Coordenada X >= 475, Y entre 745 y 775)
                for (const it of items) {
                    const x = it.transform[4];
                    const y = it.transform[5];
                    const str = (it.str || '').trim();

                    if (x >= 470 && y >= 745 && y <= 775 && str && str !== 'Nº Presup' && str !== 'Fecha') {
                        docNum = str;
                    }
                }
                if (!docNum) {
                    const fullText = items.map(s => s.str).join(' ');
                    const m = fullText.match(/(?:Nº\s*Presup|Nº|Presupuesto)\s*[:#]?\s*(\d+)/i);
                    if (m) docNum = m[1];
                }

                // 2. Extraer Cliente: X entre 310 y 560, Y entre 615 y 708
                // Se descartan automáticamente los datos de Sol i Vent (X < 300) y 'PRESUPUESTO A:' (Y >= 710)
                items.forEach(it => {
                    const x = it.transform[4];
                    const y = it.transform[5];
                    const str = (it.str || '').trim();

                    if (!str || str.includes('PRESUPUESTO A:')) return;
                    if (x >= 310 && x <= 560 && y >= 615 && y <= 708) {
                        let foundY = Object.keys(clientLinesByY).find(yk => Math.abs(parseFloat(yk) - y) < 3.0);
                        if (!foundY) {
                            foundY = y;
                            clientLinesByY[foundY] = [];
                        }
                        clientLinesByY[foundY].push({ str, x });
                    }
                });

                // Ordenar de arriba hacia abajo y deduplicar líneas repetidas
                const sortedY = Object.keys(clientLinesByY).map(Number).sort((a, b) => b - a);
                const rawLines = [];
                sortedY.forEach(yk => {
                    const lineItems = clientLinesByY[yk].sort((a, b) => a.x - b.x);
                    const lineStr = lineItems.map(it => it.str).join(' ').replace(/\s+/g, ' ').trim();
                    if (lineStr) rawLines.push(lineStr);
                });

                const cleanClientLines = [];
                rawLines.forEach((l, idx) => {
                    if (idx <= 1 || cleanClientLines.length === 0 || cleanClientLines[cleanClientLines.length - 1] !== l) {
                        cleanClientLines.push(l);
                    }
                });

                return {
                    docNum: docNum || '',
                    client: cleanClientLines.join('\n'),
                    clientRawLines: rawLines
                };
            } catch (e) {
                console.warn("Error extrayendo metadatos:", e);
                return { docNum: '', client: '' };
            }
        }

        async function extractLinesFromPdf(buffer) {
            try {
                const pdf = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
                const page = await pdf.getPage(1);
                const textContent = await page.getTextContent();
                const items = textContent.items;

                // Limitar estrictamente al cuadro de la tabla (205 <= Y <= 580)
                // Todo lo que quede fuera (arriba de 580 o abajo de 205 como Base Imponible, Totales, etc.) queda descartado
                const tableItems = items.filter(it => {
                    const y = it.transform[5];
                    return y >= 205 && y <= 580 && it.str && it.str.trim();
                });

                // Identificar los números de referencia (Columna Ref: X < 99)
                const refItems = tableItems
                    .filter(it => it.transform[4] < 99 && /^\d+$/.test(it.str.trim()))
                    .sort((a, b) => b.transform[5] - a.transform[5]);

                const products = [];

                if (refItems.length > 0) {
                    for (let i = 0; i < refItems.length; i++) {
                        const currentRef = refItems[i];
                        const topY = currentRef.transform[5] + 8.0;
                        const bottomY = (i + 1 < refItems.length) ? refItems[i + 1].transform[5] + 8.0 : 205.0;

                        const rowItems = tableItems.filter(it => {
                            const y = it.transform[5];
                            return y >= bottomY && y <= topY;
                        });

                        // Descripción (X entre 99 y 377)
                        const descItems = rowItems
                            .filter(it => it.transform[4] >= 98 && it.transform[4] < 377)
                            .sort((a, b) => (b.transform[5] - a.transform[5]) || (a.transform[4] - b.transform[4]));

                        let descText = descItems.map(it => it.str.trim()).join(' ').replace(/\s+/g, ' ').trim();

                        // Cantidad (X entre 377 y 425)
                        const qtyItems = rowItems.filter(it => it.transform[4] >= 377 && it.transform[4] < 425);
                        let qtyText = qtyItems.map(it => it.str.trim()).join(' ').trim();

                        // Si no hay cantidad porque es una nota (como "Número pedido: 3417") o producto sin unidades explícitas
                        if (descText) {
                            products.push({
                                qty: qtyText || '1',
                                desc: descText
                            });
                        }
                    }
                }
                return products;
            } catch (e) {
                console.warn("Error extrayendo líneas de artículos:", e);
                return [];
            }
        }

        function renderChkItemsTable() {
            const container = document.getElementById('chkItemsTableContainer');
            const countBadge = document.getElementById('chkItemsCount');
            countBadge.textContent = activeChecklistItems.length;

            if (activeChecklistItems.length === 0) {
                container.innerHTML = `
                    <div class="text-center py-6 text-gray-400 dark:text-gray-500 text-xs">
                        <i class="fa-solid fa-box-open text-2xl mb-1.5"></i>
                        <p>No se extrajeron artículos automáticamente o la lista está vacía.</p>
                        <button type="button" onclick="addChkCustomRow()" class="mt-2 px-3 py-1 bg-brand-50 text-brand-600 rounded-lg font-bold text-xs hover:bg-brand-100 transition">
                            <i class="fa-solid fa-plus mr-1"></i> Añadir artículo manualmente
                        </button>
                    </div>
                `;
                return;
            }

            container.innerHTML = activeChecklistItems.map((item, index) => `
                <div class="flex items-center gap-2 p-2 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition text-xs">
                    <span class="text-gray-400 font-mono text-[11px] w-5 text-right">${index + 1}.</span>
                    <input type="text" value="${escapeHtml(item.qty)}" oninput="updateChkItemQty(${index}, this.value)" class="w-16 px-2 py-1 border border-gray-300 dark:border-gray-600 rounded bg-gray-50 dark:bg-gray-700 font-bold text-center text-xs text-brand-600 focus:outline-none" title="Cantidad">
                    <input type="text" value="${escapeHtml(item.desc)}" oninput="updateChkItemDesc(${index}, this.value)" class="flex-1 px-2.5 py-1 border border-gray-300 dark:border-gray-600 rounded bg-gray-50 dark:bg-gray-700 text-gray-800 dark:text-gray-200 text-xs focus:outline-none" title="Descripción del artículo">
                    <button type="button" onclick="removeChkItem(${index})" class="p-1 text-gray-400 hover:text-red-500 transition" title="Quitar"><i class="fa-solid fa-trash-can text-xs"></i></button>
                </div>
            `).join('');
        }

        function updateChkItemQty(index, val) {
            if (activeChecklistItems[index]) activeChecklistItems[index].qty = val;
        }

        function updateChkItemDesc(index, val) {
            if (activeChecklistItems[index]) activeChecklistItems[index].desc = val;
        }

        function removeChkItem(index) {
            const item = activeChecklistItems[index];
            const desc = item && item.desc ? item.desc.slice(0, 50) : 'esta línea';
            if (!confirm(`¿Quitar "${desc}" del checklist?`)) return;
            activeChecklistItems.splice(index, 1);
            renderChkItemsTable();
        }

        function addChkCustomRow() {
            activeChecklistItems.push({ qty: '1', desc: 'Artículo o material...' });
            renderChkItemsTable();
            const container = document.getElementById('chkItemsTableContainer');
            container.scrollTop = container.scrollHeight;
        }

        function syncDefaultCopiesToModal(val) {
            const modalSel = document.getElementById('chkModalAlbaranCopies');
            if (modalSel) {
                modalSel.value = val;
                updatePackButtonLabel();
            }
        }

        function updatePackButtonLabel() {
            const sel = document.getElementById('chkModalAlbaranCopies');
            const lbl = document.getElementById('btnPrintPackLabel');
            if (!sel || !lbl) return;
            const n = parseInt(sel.value, 10);
            if (n === 0) {
                lbl.innerText = 'Imprimir Solo Checklist';
            } else if (n === 1) {
                lbl.innerText = 'Imprimir Pack (1 Albarán + Checklist)';
            } else {
                lbl.innerText = `Imprimir Pack (${n} Albaranes + Checklist)`;
            }
        }

        // --- PARSER DE DATOS DE CLIENTE PARA COPIADO RÁPIDO EN GLS / MRW / SEUR ---
        // Línea 1 = Persona de contacto | Línea 2 = Cliente / Empresa (si existe y no es dirección/dato fiscal)
        function parseClientShippingFields(clientText, obsText = '') {
            const lines = String(clientText || '').split('\n').map(l => l.trim()).filter(Boolean);
            const fullText = lines.join(' | ');

            const isMetadataOrAddressLine = (ln) => {
                if (!ln) return true;
                if (/^(?:NIF|CIF|DNI|Tlfno|Tlf|Tel[eé]fono|M[oó]vil|e-?mail)\s*[:.]/i.test(ln)) return true;
                if (/\b\d{4,5}\b\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(ln)) return true;
                if (/^(?:C\/|Calle|Avda|Avenida|Pol[ií]gono|Pol\.|Plaza|Pza\.|Ctra|Carretera|Camino|Urb\.|Urbanizaci[oó]n|Paseo|Ronda)\b/i.test(ln)) return true;
                return false;
            };

            let contactName = lines[0] || '';
            let name = '';
            let startDetailIdx = 1;

            if (lines.length >= 2 && !isMetadataOrAddressLine(lines[1])) {
                name = lines[1];
                startDetailIdx = 2;
            } else {
                name = contactName;
                contactName = '';
                startDetailIdx = 1;
            }

            let nif = '';
            let phone = '';
            let email = '';
            let cp = '';
            let city = '';
            let addressLines = [];

            lines.forEach((line, idx) => {
                if (idx < startDetailIdx) return;
                const nifMatch = line.match(/(?:NIF|CIF|DNI)\s*[:.]?\s*([A-Z0-9-]{7,12})/i);
                if (nifMatch) {
                    nif = nifMatch[1].trim();
                    return;
                }
                const telMatch = line.match(/(?:Tlfno|Tlf|Tel[eé]fono|M[oó]vil)\s*[:.]?\s*([+0-9\s.-]{7,20})/i);
                if (telMatch) {
                    phone = telMatch[1].trim();
                    return;
                }
                const mailMatch = line.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
                if (mailMatch) {
                    email = mailMatch[1].trim();
                    return;
                }
                const cpMatch = line.match(/\b(\d{4,5})\b\s*(.+)/);
                if (cpMatch && !cp) {
                    cp = cpMatch[1].trim();
                    city = cpMatch[2].trim();
                    return;
                }
                addressLines.push(line);
            });

            // Fallback regex si venía todo en una línea
            if (!email) {
                const m = fullText.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
                if (m) email = m[1];
            }
            if (!phone) {
                const m = fullText.match(/(?:Tlfno|Tlf|Tel[eé]fono)\s*[:.]?\s*([+0-9\s.-]{7,20})/i);
                if (m) phone = m[1].trim();
            }

            const address = addressLines.join(', ');
            const fields = [];
            if (name) fields.push({ label: 'Cliente', value: name, icon: 'fa-building' });
            if (contactName && contactName.toLowerCase() !== name.toLowerCase()) {
                fields.push({ label: 'Contacto', value: contactName, icon: 'fa-user' });
            }
            if (address) fields.push({ label: 'Dirección', value: address, icon: 'fa-location-dot' });
            if (cp) fields.push({ label: 'C.P.', value: cp, icon: 'fa-hashtag' });
            if (city) fields.push({ label: 'Población', value: city, icon: 'fa-city' });
            if (phone) fields.push({ label: 'Teléfono', value: phone, icon: 'fa-phone' });
            if (email) fields.push({ label: 'Email', value: email, icon: 'fa-envelope' });
            if (nif) fields.push({ label: 'NIF/CIF', value: nif, icon: 'fa-id-card' });
            if (obsText && obsText.trim()) {
                fields.push({ label: 'Dir. Especial / Obs.', value: obsText.trim(), icon: 'fa-triangle-exclamation' });
            }

            return { name, contactName, address, cp, city, phone, email, nif, fields };
        }

        function refreshQuickCopyFieldsFromTextarea() {
            const container = document.getElementById('chkQuickCopyChips');
            if (!container) return;
            const clientTxt = document.getElementById('chkClientName').value;
            const obsTxt = document.getElementById('chkObservaciones').value;
            const parsed = parseClientShippingFields(clientTxt, obsTxt);

            if (parsed.fields.length === 0) {
                container.innerHTML = '<span class="text-[11px] text-gray-400 italic">Escribe o extrae los datos del cliente arriba para habilitar los botones de copia rápida.</span>';
                return;
            }

            container.innerHTML = parsed.fields.map(f => `
                <button type="button" onclick="copyText('${escapeJs(f.value)}', '${escapeJs(f.label)} copiado')"
                        class="px-2.5 py-1.5 bg-white dark:bg-gray-800 hover:bg-brand-600 hover:text-white text-gray-800 dark:text-gray-200 border border-blue-200 dark:border-blue-700 rounded-lg text-[11px] font-semibold transition shadow-2xs flex items-center gap-1.5 max-w-full"
                        title="Clic para copiar: ${escapeHtml(f.value)}">
                    <i class="fa-solid ${f.icon} text-[10px] opacity-75"></i>
                    <span class="font-bold">${escapeHtml(f.label)}:</span>
                    <span class="truncate max-w-[160px]">${escapeHtml(f.value)}</span>
                </button>
            `).join('');
        }

        function saveCurrentClientToContacts() {
            const clientTxt = document.getElementById('chkClientName').value.trim();
            if (!clientTxt) {
                showToast('No hay datos de cliente para guardar');
                return;
            }
            const parsed = parseClientShippingFields(clientTxt);
            if (!parsed.name) {
                showToast('Falta el nombre del cliente');
                return;
            }

            const contacts = getContacts();
            const exists = contacts.some(c =>
                c.name.toLowerCase() === parsed.name.toLowerCase() ||
                (parsed.phone && c.phone && c.phone.replace(/\s+/g, '') === parsed.phone.replace(/\s+/g, ''))
            );

            if (exists && !confirm(`Parece que "${parsed.name}" ya está en tu Agenda de Contactos. ¿Quieres añadirlo igualmente?`)) {
                return;
            }

            const fullAddress = [parsed.address, parsed.cp, parsed.city].filter(Boolean).join(', ');
            const hasDistinctContact = parsed.contactName && parsed.contactName.toLowerCase() !== parsed.name.toLowerCase();
            contacts.push({
                id: Math.random().toString(36).substr(2, 9),
                name: hasDistinctContact ? parsed.contactName : parsed.name,
                company: hasDistinctContact ? parsed.name : '',
                category: 'Clientes',
                role: parsed.nif ? `NIF: ${parsed.nif}` : '',
                phone: parsed.phone || 'Sin teléfono',
                phone2: '',
                email: parsed.email || '',
                address: fullAddress,
                notes: 'Guardado desde módulo de Albaranes / Checklist'
            });
            saveContactsData(contacts);
            showToast(`Cliente "${parsed.name}" guardado en Agenda`);
        }

        // Hook into openChecklistModal to initialize copies & quick copy chips
        const _origOpenChecklistModal = openChecklistModal;
        openChecklistModal = async function(id) {
            await _origOpenChecklistModal(id);
            const defaultCopies = document.getElementById('defaultAlbaranCopies')?.value || '2';
            const modalCopies = document.getElementById('chkModalAlbaranCopies');
            if (modalCopies) {
                modalCopies.value = defaultCopies;
                updatePackButtonLabel();
            }
            refreshQuickCopyFieldsFromTextarea();
        };

        // --- GENERADOR DE HOJA A4 DE CHECKLIST (REUTILIZABLE PARA INDIVIDUAL Y LOTE) ---
        async function appendChecklistPageToPdfDoc(pdfDoc, data) {
            const { rgb, StandardFonts } = PDFLib;
            const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
            const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

            const pageW = 595.28;
            const pageH = 841.89;
            const margin = 36;
            const page = pdfDoc.addPage([pageW, pageH]);

            const todayStr = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

            page.drawRectangle({
                x: margin,
                y: pageH - 42,
                width: pageW - margin * 2,
                height: 24,
                color: rgb(0.14, 0.38, 0.92)
            });

            page.drawText('SOL I VENT PAISAJES S.L.  ·  HOJA DE CONTROL Y PICKING / CHECKLIST', {
                x: margin + 12,
                y: pageH - 35,
                size: 9.5,
                font: fontBold,
                color: rgb(1, 1, 1)
            });

            page.drawText(`Fecha emisión: ${todayStr}`, {
                x: pageW - margin - 120,
                y: pageH - 35,
                size: 9,
                font: fontBold,
                color: rgb(1, 1, 1)
            });

            let curY = pageH - 52;

            // Bloque 1: Resumen y Datos del Cliente
            const clientLines = (data.clientRaw || 'Cliente').split('\n').map(l => l.trim()).filter(l => l.length > 0);
            const clientBoxH = Math.max(68, 24 + clientLines.length * 12);
            curY -= clientBoxH;

            page.drawRectangle({
                x: margin,
                y: curY,
                width: pageW - margin * 2,
                height: clientBoxH,
                color: rgb(0.97, 0.98, 1.0),
                borderColor: rgb(0.82, 0.86, 0.93),
                borderWidth: 1
            });

            page.drawText('Nº ALBARÁN (PEDIDO):', { x: margin + 12, y: curY + clientBoxH - 16, size: 8, font: fontBold, color: rgb(0.4, 0.45, 0.5) });
            page.drawText(String(data.docNum || 'SIN_NUM'), { x: margin + 12, y: curY + clientBoxH - 32, size: 14, font: fontBold, color: rgb(0.1, 0.15, 0.25) });

            page.drawText('AGENCIA TRANSPORTE:', { x: margin + 12, y: curY + 28, size: 7.5, font: fontBold, color: rgb(0.4, 0.45, 0.5) });
            page.drawText(String(data.transport || 'SEUR').toUpperCase(), { x: margin + 12, y: curY + 14, size: 11, font: fontBold, color: rgb(0.14, 0.38, 0.92) });

            page.drawText('BULTOS / PESO:', { x: margin + 120, y: curY + 28, size: 7.5, font: fontBold, color: rgb(0.4, 0.45, 0.5) });
            page.drawText(String(data.bultos || 'Por determinar'), { x: margin + 120, y: curY + 14, size: 9.5, font: fontBold, color: rgb(0.2, 0.25, 0.3) });

            page.drawLine({
                start: { x: margin + 215, y: curY + 6 },
                end: { x: margin + 215, y: curY + clientBoxH - 6 },
                thickness: 0.8,
                color: rgb(0.85, 0.88, 0.93)
            });

            page.drawText('DATOS DEL CLIENTE / DESTINATARIO:', { x: margin + 225, y: curY + clientBoxH - 16, size: 8, font: fontBold, color: rgb(0.4, 0.45, 0.5) });

            let clientY = curY + clientBoxH - 30;
            clientLines.forEach((line, idx) => {
                const isFirst = (idx === 0);
                page.drawText(line.substring(0, 55), {
                    x: margin + 225,
                    y: clientY,
                    size: isFirst ? 10.5 : 8.5,
                    font: isFirst ? fontBold : fontRegular,
                    color: isFirst ? rgb(0.1, 0.15, 0.25) : rgb(0.25, 0.3, 0.35)
                });
                clientY -= 12;
            });

            // Bloque 2: Dirección de entrega especial y observaciones dinámicas
            curY -= 10;
            const observaciones = String(data.observaciones || '').trim();
            const maxObsWidth = pageW - margin * 2 - 24;
            const obsLines = [];

            if (observaciones) {
                observaciones.split('\n').forEach(rawLine => {
                    const words = rawLine.trim().split(/\s+/);
                    let currentLine = '';
                    words.forEach(word => {
                        const testLine = currentLine ? `${currentLine} ${word}` : word;
                        if (fontBold.widthOfTextAtSize(testLine, 9) <= maxObsWidth) {
                            currentLine = testLine;
                        } else {
                            if (currentLine) obsLines.push(currentLine);
                            currentLine = word;
                        }
                    });
                    if (currentLine) obsLines.push(currentLine);
                });
            }

            const obsLineH = 12;
            const obsBoxH = observaciones ? Math.max(42, 22 + obsLines.length * obsLineH) : 32;
            curY -= obsBoxH;

            page.drawRectangle({
                x: margin,
                y: curY,
                width: pageW - margin * 2,
                height: obsBoxH,
                color: observaciones ? rgb(1.0, 0.98, 0.92) : rgb(0.98, 0.98, 0.98),
                borderColor: observaciones ? rgb(0.92, 0.70, 0.20) : rgb(0.85, 0.85, 0.85),
                borderWidth: observaciones ? 1.5 : 1
            });

            page.drawText('DIRECCIÓN DE ENTREGA ESPECIAL Y OBSERVACIONES (PROGRAMA INTERNO):', {
                x: margin + 10,
                y: curY + obsBoxH - 13,
                size: 8,
                font: fontBold,
                color: observaciones ? rgb(0.75, 0.45, 0.0) : rgb(0.4, 0.4, 0.4)
            });

            if (observaciones && obsLines.length > 0) {
                let lineY = curY + obsBoxH - 25;
                obsLines.forEach(l => {
                    page.drawText(l, {
                        x: margin + 12,
                        y: lineY,
                        size: 9,
                        font: fontBold,
                        color: rgb(0.15, 0.15, 0.15)
                    });
                    lineY -= obsLineH;
                });
            } else {
                page.drawText('[  ] Entregar en la dirección indicada en los datos del cliente / Sin indicaciones especiales.', {
                    x: margin + 12,
                    y: curY + obsBoxH - 24,
                    size: 8.5,
                    font: fontRegular,
                    color: rgb(0.5, 0.5, 0.5)
                });
            }

            // Bloque 3: Tabla de Picking & Doble Check
            curY -= 14;
            const colCantW = 50;
            const colCheck1W = 58;
            const colCheck2W = 58;
            const colDescW = (pageW - margin * 2) - colCantW - colCheck1W - colCheck2W;

            page.drawRectangle({
                x: margin,
                y: curY - 18,
                width: pageW - margin * 2,
                height: 18,
                color: rgb(0.2, 0.25, 0.35)
            });

            page.drawText('CANT.', { x: margin + 10, y: curY - 13, size: 8, font: fontBold, color: rgb(1, 1, 1) });
            page.drawText('DESCRIPCIÓN DEL ARTÍCULO / MATERIAL', { x: margin + colCantW + 8, y: curY - 13, size: 8, font: fontBold, color: rgb(1, 1, 1) });
            page.drawText('1º PICK', { x: margin + colCantW + colDescW + 8, y: curY - 13, size: 7.5, font: fontBold, color: rgb(1, 1, 1) });
            page.drawText('2º PACK', { x: margin + colCantW + colDescW + colCheck1W + 8, y: curY - 13, size: 7.5, font: fontBold, color: rgb(1, 1, 1) });

            curY -= 18;

            const rowH = 22;
            const itemsToRender = (Array.isArray(data.items) && data.items.length > 0) ? data.items : [
                { qty: '___', desc: 'Artículo o material...' }
            ];

            itemsToRender.forEach((it, idx) => {
                const bg = idx % 2 === 0 ? rgb(1, 1, 1) : rgb(0.97, 0.98, 0.99);
                page.drawRectangle({
                    x: margin,
                    y: curY - rowH,
                    width: pageW - margin * 2,
                    height: rowH,
                    color: bg,
                    borderColor: rgb(0.88, 0.9, 0.93),
                    borderWidth: 0.5
                });

                page.drawText(String(it.qty || '1'), {
                    x: margin + 12,
                    y: curY - 14,
                    size: 9.5,
                    font: fontBold,
                    color: rgb(0.14, 0.38, 0.92)
                });

                const cleanDesc = (it.desc || '').substring(0, 62);
                page.drawText(cleanDesc, {
                    x: margin + colCantW + 8,
                    y: curY - 14,
                    size: 8.5,
                    font: fontRegular,
                    color: rgb(0.15, 0.2, 0.25)
                });

                page.drawRectangle({
                    x: margin + colCantW + colDescW + 20,
                    y: curY - 16,
                    width: 12,
                    height: 12,
                    borderColor: rgb(0.4, 0.45, 0.5),
                    borderWidth: 1,
                    color: rgb(1, 1, 1)
                });

                page.drawRectangle({
                    x: margin + colCantW + colDescW + colCheck1W + 20,
                    y: curY - 16,
                    width: 12,
                    height: 12,
                    borderColor: rgb(0.4, 0.45, 0.5),
                    borderWidth: 1,
                    color: rgb(1, 1, 1)
                });

                curY -= rowH;
            });

            // Bloque 4: Cierre de Expedición y Verificaciones Finales
            const footerBoxH = 75;
            const footerY = margin + 10;

            page.drawRectangle({
                x: margin,
                y: footerY,
                width: pageW - margin * 2,
                height: footerBoxH,
                color: rgb(0.98, 0.99, 1.0),
                borderColor: rgb(0.8, 0.85, 0.92),
                borderWidth: 1
            });

            page.drawText('VERIFICACIÓN Y PROTOCOLO DE CIERRE:', {
                x: margin + 12,
                y: footerY + footerBoxH - 14,
                size: 8.5,
                font: fontBold,
                color: rgb(0.14, 0.38, 0.92)
            });

            page.drawRectangle({ x: margin + 14, y: footerY + 38, width: 9, height: 9, borderColor: rgb(0.3, 0.3, 0.3), borderWidth: 1 });
            page.drawText('Copia de Albarán para Cliente introducida limpia dentro del paquete', { x: margin + 28, y: footerY + 39, size: 8, font: fontRegular });

            page.drawRectangle({ x: margin + 14, y: footerY + 22, width: 9, height: 9, borderColor: rgb(0.3, 0.3, 0.3), borderWidth: 1 });
            page.drawText('Etiqueta de agencia pegada en bulto(s) y cotejada con dirección de envío', { x: margin + 28, y: footerY + 23, size: 8, font: fontRegular });

            page.drawRectangle({ x: margin + 14, y: footerY + 6, width: 9, height: 9, borderColor: rgb(0.3, 0.3, 0.3), borderWidth: 1 });
            page.drawText('Copia interna de Albarán grapada a esta hoja y entregada a Facturación', { x: margin + 28, y: footerY + 7, size: 8, font: fontRegular });

            page.drawText('Operario / Responsable:', { x: pageW - margin - 150, y: footerY + 46, size: 8, font: fontBold, color: rgb(0.3, 0.35, 0.4) });
            page.drawLine({
                start: { x: pageW - margin - 150, y: footerY + 18 },
                end: { x: pageW - margin - 15, y: footerY + 18 },
                thickness: 0.8,
                color: rgb(0.5, 0.5, 0.5)
            });
            page.drawText('Firma y Fecha', { x: pageW - margin - 110, y: footerY + 8, size: 7, font: fontRegular, color: rgb(0.6, 0.6, 0.6) });
        }

        async function appendAlbaranCopiesToPdfDoc(pdfDoc, albaranItem, copiesCount) {
            if (!albaranItem || !albaranItem.pdfBytes || copiesCount <= 0) return;
            const srcDoc = await PDFLib.PDFDocument.load(albaranItem.pdfBytes.slice(0));
            const pageIndices = srcDoc.getPageIndices();
            for (let c = 0; c < copiesCount; c++) {
                const copiedPages = await pdfDoc.copyPages(srcDoc, pageIndices);
                copiedPages.forEach(p => pdfDoc.addPage(p));
            }
        }

        async function saveChecklistChangesOnly() {
            const docNum = document.getElementById('chkDocNum').value.trim() || 'SIN_NUM';
            const clientRaw = document.getElementById('chkClientName').value.trim() || 'Cliente';
            let transport = document.getElementById('chkTransportVal').value;
            if (transport === 'Otro') {
                transport = document.getElementById('chkTransportCustom').value.trim() || 'Otro';
            }
            const bultos = document.getElementById('chkBultos').value.trim() || 'Por determinar';
            const observaciones = document.getElementById('chkObservaciones').value.trim();

            const activeItem = activeChecklistAlbaranId ? albaranesList.find(a => a.id === activeChecklistAlbaranId) : null;
            if (activeItem) {
                activeItem.extractedDocNum = docNum;
                activeItem.extractedClient = clientRaw;
                activeItem.savedObservaciones = observaciones;
                activeItem.savedTransport = document.getElementById('chkTransportVal').value;
                activeItem.savedTransportCustom = document.getElementById('chkTransportCustom').value.trim();
                activeItem.savedBultos = bultos;
                activeItem.extractedLines = JSON.parse(JSON.stringify(activeChecklistItems));
            }

            await recordExpeditionEntry({
                itemId: activeItem ? activeItem.id : null,
                docNum,
                clientRaw,
                transport,
                bultos,
                observaciones,
                itemsCount: activeChecklistItems.length,
                items: JSON.parse(JSON.stringify(activeChecklistItems)),
                pdfBytes: activeItem ? activeItem.pdfBytes : null,
                rawBuffer: activeItem ? activeItem.rawBuffer : null
            });

            document.getElementById('checklistModal').classList.add('hidden');
            renderAlbaranList();
            showToast('Cambios guardados en el historial de expediciones');
        }

        function printSingleAlbaranDirect(itemId) {
            const item = albaranesList.find(a => a.id === itemId);
            if (!item || !item.pdfBytes) return;
            printPdfBytesDirectly(item.pdfBytes, item.outName || 'albaran.pdf');
            showToast('Abriendo diálogo de impresión del albarán...');
        }

        async function buildAndDownloadChecklistPdf(forcedCopies = null, directPrint = false) {
            const docNum = document.getElementById('chkDocNum').value.trim() || 'SIN_NUM';
            const clientRaw = document.getElementById('chkClientName').value.trim() || 'Cliente';
            let transport = document.getElementById('chkTransportVal').value;
            if (transport === 'Otro') {
                transport = document.getElementById('chkTransportCustom').value.trim() || 'Otro';
            }
            const bultos = document.getElementById('chkBultos').value.trim() || 'Por determinar';
            const observaciones = document.getElementById('chkObservaciones').value.trim();

            const copiesSelect = document.getElementById('chkModalAlbaranCopies');
            const numCopies = forcedCopies !== null ? forcedCopies : (copiesSelect ? parseInt(copiesSelect.value, 10) : 2);

            const activeItem = activeChecklistAlbaranId ? albaranesList.find(a => a.id === activeChecklistAlbaranId) : null;
            if (activeItem) {
                activeItem.extractedDocNum = docNum;
                activeItem.extractedClient = clientRaw;
                activeItem.savedObservaciones = observaciones;
                activeItem.savedTransport = document.getElementById('chkTransportVal').value;
                activeItem.savedTransportCustom = document.getElementById('chkTransportCustom').value.trim();
                activeItem.savedBultos = bultos;
                activeItem.extractedLines = JSON.parse(JSON.stringify(activeChecklistItems));
            }

            const pdfDoc = await PDFLib.PDFDocument.create();

            // 1. Añadir las copias del albarán (por defecto 2: Cliente + Interno)
            if (activeItem && numCopies > 0) {
                await appendAlbaranCopiesToPdfDoc(pdfDoc, activeItem, numCopies);
            }

            // 2. Añadir la hoja de Checklist
            await appendChecklistPageToPdfDoc(pdfDoc, {
                docNum,
                clientRaw,
                transport,
                bultos,
                observaciones,
                items: activeChecklistItems
            });

            // 3. Registrar en el Historial de Expediciones (individualmente sin pisar otros albaranes)
            await recordExpeditionEntry({
                itemId: activeItem ? activeItem.id : null,
                docNum,
                clientRaw,
                transport,
                bultos,
                observaciones,
                itemsCount: activeChecklistItems.length,
                items: activeChecklistItems,
                pdfBytes: activeItem ? activeItem.pdfBytes : null,
                rawBuffer: activeItem ? activeItem.rawBuffer : null
            });

            const pdfBytes = await pdfDoc.save();
            const safeDoc = docNum.replace(/[^a-zA-Z0-9_-]/g, '_');
            const fileName = numCopies > 0 ? `PACK_${numCopies}ALB_CHECKLIST_${safeDoc}.pdf` : `CHECKLIST_${safeDoc}.pdf`;

            if (directPrint) {
                printPdfBytesDirectly(pdfBytes, fileName);
                renderAlbaranList();
                showToast(numCopies > 0 ? `Imprimiendo pack (${numCopies} albarán(es) + checklist)...` : 'Imprimiendo checklist...');
                closeChecklistModal();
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

            renderAlbaranList();
            showToast(numCopies > 0 ? `Pack (${numCopies} albarán(es) + checklist) guardado en Descargas` : 'Checklist guardado en Descargas');
            closeChecklistModal();
        }

        // --- IMPRESIÓN EN LOTE DE TODOS LOS ALBARANES + CHECKLISTS EN 1 ÚNICO PDF ---
        async function downloadAllAlbaranesAndChecklistsPdf(directPrint = false) {
            const validos = albaranesList.filter(i => !i.error && i.pdfBytes);
            if (validos.length === 0) return;

            const btn = directPrint
                ? document.getElementById('printAllBatchPdfBtn')
                : document.getElementById('downloadAllBatchPdfBtn');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = directPrint
                ? '<i class="fa-solid fa-spinner fa-spin"></i> Preparando impresión...'
                : '<i class="fa-solid fa-spinner fa-spin"></i> Generando Lote PDF...';

            try {
                const defaultCopies = parseInt(document.getElementById('defaultAlbaranCopies')?.value || '2', 10);
                const mergedDoc = await PDFLib.PDFDocument.create();

                for (const item of validos) {
                    let transport = item.savedTransport || 'SEUR';
                    if (transport === 'Otro') {
                        transport = item.savedTransportCustom || 'Otro';
                    }

                    await appendAlbaranCopiesToPdfDoc(mergedDoc, item, defaultCopies);
                    await appendChecklistPageToPdfDoc(mergedDoc, {
                        docNum: item.extractedDocNum || item.originalName.replace(/\.[^/.]+$/, ""),
                        clientRaw: item.extractedClient || 'Cliente',
                        transport,
                        bultos: item.savedBultos || 'Por determinar',
                        observaciones: item.savedObservaciones || '',
                        items: item.extractedLines || []
                    });

                    await recordExpeditionEntry({
                        itemId: item.id,
                        docNum: item.extractedDocNum || item.originalName.replace(/\.[^/.]+$/, ""),
                        clientRaw: item.extractedClient || 'Cliente',
                        transport,
                        bultos: item.savedBultos || 'Por determinar',
                        observaciones: item.savedObservaciones || '',
                        itemsCount: (item.extractedLines || []).length,
                        items: item.extractedLines || [],
                        pdfBytes: item.pdfBytes,
                        rawBuffer: item.rawBuffer
                    });
                }

                const pdfBytes = await mergedDoc.save();
                const fileName = `LOTE_PEDIDOS_${validos.length}_${new Date().toISOString().slice(0, 10)}.pdf`;

                if (directPrint) {
                    printPdfBytesDirectly(pdfBytes, fileName);
                    showToast(`Abriendo impresión directa del lote (${validos.length} pedido(s))...`);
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
                showToast(`Lote completo de ${validos.length} pedido(s) guardado en Descargas`);
            } catch (err) {
                console.error(err);
                showToast('Error al generar el lote PDF');
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }

        // --- HISTORIAL DE EXPEDICIONES (INDIVIDUAL + VISOR VISUAL E IMPRESIÓN) ---
        let activeHistoryPreviewExpId = null;
        let activeHistoryPreviewPdfUrl = null;
        let activeHistoryPreviewMode = 'pack';

        function getExpeditionHistory() {
            try {
                const raw = localStorage.getItem('solivent_expeditions');
                return raw ? JSON.parse(raw) : [];
            } catch (e) {
                return [];
            }
        }

        function saveExpeditionHistory(list) {
            const trimmed = list.slice(0, 300);
            localStorage.setItem('solivent_expeditions', JSON.stringify(trimmed));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_expeditions', trimmed);
            renderExpeditionHistory();
        }

        async function recordAlbaranItemInHistory(item) {
            if (!item || item.error) return;
            let transport = item.savedTransport || 'SEUR';
            if (transport === 'Otro') {
                transport = item.savedTransportCustom || 'Otro';
            }
            await recordExpeditionEntry({
                itemId: item.id,
                docNum: item.extractedDocNum || item.originalName.replace(/\.[^/.]+$/, ""),
                clientRaw: item.extractedClient || 'Cliente',
                transport,
                bultos: item.savedBultos || 'Por determinar',
                observaciones: item.savedObservaciones || '',
                itemsCount: (item.extractedLines || []).length,
                items: item.extractedLines || [],
                pdfBytes: item.pdfBytes || null,
                rawBuffer: item.rawBuffer || null
            });
        }

        async function recordExpeditionEntry(entry) {
            const list = getExpeditionHistory();
            const parsed = parseClientShippingFields(entry.clientRaw, entry.observaciones);
            const todayStr = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
            const timeStr = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

            const cleanDoc = String(entry.docNum || '').trim();
            const hasDistinctDocNum = cleanDoc && cleanDoc !== 'SIN_NUM';
            const existingIdx = list.findIndex(e =>
                (entry.itemId && e.itemId && e.itemId === entry.itemId) ||
                (!entry.itemId && hasDistinctDocNum && e.docNum === cleanDoc && e.date === todayStr)
            );

            const expId = existingIdx >= 0 ? list[existingIdx].id : ('exp_' + Math.random().toString(36).substr(2, 9));
            const record = {
                id: expId,
                itemId: entry.itemId || (existingIdx >= 0 ? list[existingIdx].itemId : null),
                date: existingIdx >= 0 ? list[existingIdx].date : todayStr,
                time: existingIdx >= 0 ? list[existingIdx].time : timeStr,
                docNum: cleanDoc || 'SIN_NUM',
                clientName: parsed.name || 'Cliente',
                clientRaw: entry.clientRaw || '',
                transport: entry.transport || 'SEUR',
                bultos: entry.bultos || 'Por determinar',
                observaciones: entry.observaciones || '',
                itemsCount: entry.itemsCount || (Array.isArray(entry.items) ? entry.items.length : 0),
                items: Array.isArray(entry.items) ? entry.items : (existingIdx >= 0 ? (list[existingIdx].items || []) : []),
                hasStoredPdf: Boolean(entry.pdfBytes) || (existingIdx >= 0 ? Boolean(list[existingIdx].hasStoredPdf) : false),
                labeled: existingIdx >= 0 ? Boolean(list[existingIdx].labeled) : false
            };

            if (existingIdx >= 0) {
                list[existingIdx] = record;
            } else {
                list.unshift(record);
            }

            if (entry.pdfBytes) {
                await idbSaveFile('exp_pdf_' + expId, {
                    pdfBytes: entry.pdfBytes,
                    rawBuffer: entry.rawBuffer || null
                });
            }

            saveExpeditionHistory(list);
        }

        function toggleExpeditionLabeled(id) {
            const list = getExpeditionHistory().map(item =>
                item.id === id ? { ...item, labeled: !item.labeled } : item
            );
            saveExpeditionHistory(list);
        }

        function deleteExpeditionEntry(id) {
            const entry = getExpeditionHistory().find(item => item.id === id);
            if (!entry) return;
            if (!confirm(`¿Eliminar del historial la expedición "${entry.docNum || ''}${entry.clientName ? ' - ' + entry.clientName : ''}"?`)) return;
            const list = getExpeditionHistory().filter(item => item.id !== id);
            idbDeleteFile('exp_pdf_' + id);
            saveExpeditionHistory(list);
            showToast('Registro eliminado del historial');
        }

        function clearExpeditionHistory() {
            if (confirm('¿Deseas vaciar todo el historial de expediciones?')) {
                const all = getExpeditionHistory();
                all.forEach(item => idbDeleteFile('exp_pdf_' + item.id));
                saveExpeditionHistory([]);
                showToast('Historial de expediciones vaciado');
            }
        }

        function copyExpeditionShippingSummary(id) {
            const item = getExpeditionHistory().find(e => e.id === id);
            if (!item) return;
            const parsed = parseClientShippingFields(item.clientRaw, item.observaciones);
            const summary = [
                parsed.name,
                item.observaciones ? `Dir. Especial: ${item.observaciones}` : [parsed.address, parsed.cp, parsed.city].filter(Boolean).join(', '),
                parsed.phone ? `Tel: ${parsed.phone}` : '',
                parsed.email ? `Email: ${parsed.email}` : ''
            ].filter(Boolean).join(' | ');
            copyText(summary, `Datos de envío de Alb. ${item.docNum} copiados`);
        }

        async function openExpeditionVisualModal(expId, mode = 'pack') {
            const entry = getExpeditionHistory().find(e => e.id === expId);
            if (!entry) {
                showToast('No se encontró el registro en el historial');
                return;
            }

            activeHistoryPreviewExpId = expId;
            activeHistoryPreviewMode = mode;

            ['pack', 'albaran', 'checklist'].forEach(m => {
                const btn = document.getElementById('histPreviewTab_' + m);
                if (!btn) return;
                if (m === mode) {
                    btn.className = 'px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-600 text-white shadow-xs transition flex items-center gap-1.5';
                } else {
                    btn.className = 'px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 transition flex items-center gap-1.5';
                }
            });

            document.getElementById('histPreviewTitle').innerText = `Albarán Nº ${entry.docNum} — ${entry.clientName}`;
            document.getElementById('histPreviewSubtitle').innerText = `${entry.date} ${entry.time || ''} · Agencia: ${entry.transport} · Bultos: ${entry.bultos}`;

            const modal = document.getElementById('expeditionVisualModal');
            const pagesContainer = document.getElementById('histPreviewPagesContainer');
            const loadingBox = document.getElementById('histPreviewLoading');
            modal.classList.remove('hidden');
            loadingBox.classList.remove('hidden');
            pagesContainer.classList.add('hidden');
            pagesContainer.innerHTML = '';

            try {
                let pdfBytes = null;
                const liveItem = albaranesList.find(a => (entry.itemId && a.id === entry.itemId) || a.extractedDocNum === entry.docNum);
                if (liveItem && liveItem.pdfBytes) {
                    pdfBytes = liveItem.pdfBytes;
                } else {
                    const stored = await idbGetFile('exp_pdf_' + expId);
                    if (stored && stored.pdfBytes) {
                        pdfBytes = stored.pdfBytes;
                    }
                }

                const pdfDoc = await PDFLib.PDFDocument.create();

                if ((mode === 'pack' || mode === 'albaran') && pdfBytes) {
                    const copiesCount = mode === 'pack'
                        ? Math.max(1, parseInt(document.getElementById('defaultAlbaranCopies')?.value || '2', 10))
                        : 1;
                    await appendAlbaranCopiesToPdfDoc(pdfDoc, { pdfBytes }, copiesCount);
                }

                if (mode === 'pack' || mode === 'checklist' || !pdfBytes) {
                    await appendChecklistPageToPdfDoc(pdfDoc, {
                        docNum: entry.docNum,
                        clientRaw: entry.clientRaw || entry.clientName,
                        transport: entry.transport || 'SEUR',
                        bultos: entry.bultos || 'Por determinar',
                        observaciones: entry.observaciones || '',
                        items: entry.items || []
                    });
                }

                const finalBytes = await pdfDoc.save();
                if (activeHistoryPreviewPdfUrl) {
                    URL.revokeObjectURL(activeHistoryPreviewPdfUrl);
                }
                const blob = new Blob([finalBytes], { type: 'application/pdf' });
                activeHistoryPreviewPdfUrl = URL.createObjectURL(blob);

                const safeDoc = String(entry.docNum || 'doc').replace(/[^a-zA-Z0-9_-]/g, '_');
                const dlLink = document.getElementById('histPreviewDownloadBtn');
                dlLink.href = activeHistoryPreviewPdfUrl;
                dlLink.download = mode === 'albaran'
                    ? `ALBARAN_${safeDoc}.pdf`
                    : (mode === 'checklist' ? `CHECKLIST_${safeDoc}.pdf` : `PACK_ALBARAN_CHECKLIST_${safeDoc}.pdf`);

                // Renderizar cada página con PDF.js en alta nitidez para visualización garantizada en cualquier navegador
                const renderedPdf = await pdfjsLib.getDocument({ data: finalBytes.slice(0) }).promise;
                const totalPages = renderedPdf.numPages;

                if (mode === 'albaran' && !pdfBytes) {
                    const warn = document.createElement('div');
                    warn.className = 'bg-amber-50 border border-amber-300 text-amber-900 px-4 py-2.5 rounded-xl text-xs font-semibold max-w-2xl text-center';
                    warn.innerText = 'Este registro antiguo no conservaba el archivo PDF original; se muestra su hoja de Checklist.';
                    pagesContainer.appendChild(warn);
                }

                for (let pNum = 1; pNum <= totalPages; pNum++) {
                    const page = await renderedPdf.getPage(pNum);
                    const viewport = page.getViewport({ scale: 1.5 });
                    const wrapper = document.createElement('div');
                    wrapper.className = 'bg-white shadow-xl rounded-lg overflow-hidden border border-gray-300 dark:border-gray-600 flex flex-col items-center';

                    const badge = document.createElement('div');
                    badge.className = 'w-full bg-gray-100 dark:bg-gray-800 px-3 py-1 text-[11px] font-bold text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700 flex justify-between';
                    badge.innerHTML = `<span>Página ${pNum} de ${totalPages}</span><span>${pNum === totalPages && (mode === 'pack' || mode === 'checklist' || !pdfBytes) ? 'Checklist de Expedición' : 'Albarán'}</span>`;

                    const canvas = document.createElement('canvas');
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    canvas.className = 'max-w-full h-auto block';

                    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
                    wrapper.appendChild(badge);
                    wrapper.appendChild(canvas);
                    pagesContainer.appendChild(wrapper);
                }

                loadingBox.classList.add('hidden');
                pagesContainer.classList.remove('hidden');
            } catch (err) {
                console.error(err);
                loadingBox.classList.add('hidden');
                showToast('Error al generar la vista previa del documento');
            }
        }

        function printExpeditionFromPreview() {
            const canvases = document.querySelectorAll('#histPreviewPagesContainer canvas');
            if (canvases.length > 0) {
                let iframe = document.getElementById('histHiddenPrintFrame');
                if (iframe) iframe.remove();
                iframe = document.createElement('iframe');
                iframe.id = 'histHiddenPrintFrame';
                iframe.style.position = 'fixed';
                iframe.style.right = '0';
                iframe.style.bottom = '0';
                iframe.style.width = '0';
                iframe.style.height = '0';
                iframe.style.border = '0';
                document.body.appendChild(iframe);

                const imgsHtml = Array.from(canvases).map((c, idx) =>
                    `<div style="${idx < canvases.length - 1 ? 'page-break-after: always;' : ''} text-align: center;"><img src="${c.toDataURL('image/png')}" style="width:100%; max-width:210mm; height:auto; display:block; margin:0 auto;" /></div>`
                ).join('');

                const doc = iframe.contentWindow.document;
                doc.open();
                doc.write(`<!DOCTYPE html><html><head><title>Imprimir Albarán y Checklist</title><style>@page{size:A4 portrait;margin:0;}html,body{margin:0;padding:0;background:#fff;}</style></head><body>${imgsHtml}</body></html>`);
                doc.close();

                setTimeout(() => {
                    try {
                        iframe.contentWindow.focus();
                        iframe.contentWindow.print();
                    } catch (e) {
                        console.error(e);
                        showToast('No se pudo abrir el diálogo de impresión. Usa Descargar PDF.');
                    }
                }, 150);
                return;
            }
            showToast('Espera a que termine de cargar la vista previa para imprimir');
        }

        function closeExpeditionVisualModal() {
            document.getElementById('expeditionVisualModal').classList.add('hidden');
            const pagesContainer = document.getElementById('histPreviewPagesContainer');
            if (pagesContainer) pagesContainer.innerHTML = '';
        }

        async function editExpeditionChecklistFromHistory(expId) {
            const entry = getExpeditionHistory().find(e => e.id === expId);
            if (!entry) return;
            closeExpeditionVisualModal();

            let liveItem = albaranesList.find(a => (entry.itemId && a.id === entry.itemId) || a.extractedDocNum === entry.docNum);
            if (!liveItem) {
                const stored = await idbGetFile('exp_pdf_' + expId);
                const pdfBytes = stored ? stored.pdfBytes : null;
                const blob = pdfBytes ? new Blob([pdfBytes], { type: 'application/pdf' }) : null;
                liveItem = {
                    id: entry.itemId || ('hist_' + expId),
                    originalName: `Albaran_${entry.docNum}.pdf`,
                    outName: `Albaran_${entry.docNum}_ALBARAN.pdf`,
                    url: blob ? URL.createObjectURL(blob) : null,
                    blob: blob,
                    pdfBytes: pdfBytes,
                    rawBuffer: stored ? stored.rawBuffer : null,
                    extractedDocNum: entry.docNum,
                    extractedClient: entry.clientRaw || entry.clientName,
                    extractedLines: entry.items || [],
                    savedObservaciones: entry.observaciones || '',
                    savedTransport: ['SEUR', 'GLS', 'MRW', 'Recogida'].includes(entry.transport) ? entry.transport : 'Otro',
                    savedTransportCustom: ['SEUR', 'GLS', 'MRW', 'Recogida'].includes(entry.transport) ? '' : entry.transport,
                    savedBultos: entry.bultos || '',
                    error: false
                };
                albaranesList.unshift(liveItem);
                renderAlbaranList();
            }
            openChecklistModal(liveItem.id);
        }

        // --- PAGINACIÓN REUTILIZABLE PARA LISTADOS DE LA SUITE ---
        const suitePaginationState = {
            expeditions: { page: 1, size: 10 },
            contacts: { page: 1, size: 12 },
            arborPartes: { page: 1, size: 10 },
            arborPieces: { page: 1, size: 15 },
            maqPartes: { page: 1, size: 10 },
            maqCatalog: { page: 1, size: 10 },
            notes: { page: 1, size: 10 },
            mantenimientoEntries: { page: 1, size: 10 }
        };

        function paginateSuiteList(key, items) {
            const st = suitePaginationState[key] || { page: 1, size: 10 };
            const totalItems = items.length;
            const usePagination = st.size > 0;
            const totalPages = usePagination ? Math.max(1, Math.ceil(totalItems / st.size)) : 1;
            if (st.page > totalPages) st.page = totalPages;
            if (st.page < 1) st.page = 1;
            const startIndex = usePagination ? (st.page - 1) * st.size : 0;
            const endIndex = usePagination ? Math.min(startIndex + st.size, totalItems) : totalItems;
            return {
                visibleItems: items.slice(startIndex, endIndex),
                startIndex,
                endIndex,
                totalItems,
                totalPages,
                currentPage: st.page,
                usePagination
            };
        }

        function buildSuitePaginationFooterHtml(key, pageInfo, itemLabel = 'registros') {
            const { startIndex, endIndex, totalItems, totalPages, currentPage, usePagination } = pageInfo;
            if (usePagination && totalPages > 1) {
                return `
                    <div class="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 mt-3 border-t border-gray-100 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-400">
                        <div>
                            Mostrando <strong class="text-gray-900 dark:text-white">${startIndex + 1}–${endIndex}</strong> de <strong class="text-gray-900 dark:text-white">${totalItems}</strong> ${escapeHtml(itemLabel)}
                        </div>
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="goToSuiteListPage('${key}', 1)" ${currentPage === 1 ? 'disabled' : ''} class="px-2 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed font-semibold transition" title="Primera página">
                                <i class="fa-solid fa-angles-left"></i>
                            </button>
                            <button type="button" onclick="goToSuiteListPage('${key}', ${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed font-semibold transition flex items-center gap-1">
                                <i class="fa-solid fa-chevron-left text-[10px]"></i> Anterior
                            </button>
                            <span class="px-2.5 py-1 font-bold text-gray-800 dark:text-gray-200">
                                Página ${currentPage} de ${totalPages}
                            </span>
                            <button type="button" onclick="goToSuiteListPage('${key}', ${currentPage + 1})" ${currentPage === totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed font-semibold transition flex items-center gap-1">
                                Siguiente <i class="fa-solid fa-chevron-right text-[10px]"></i>
                            </button>
                            <button type="button" onclick="goToSuiteListPage('${key}', ${totalPages})" ${currentPage === totalPages ? 'disabled' : ''} class="px-2 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed font-semibold transition" title="Última página">
                                <i class="fa-solid fa-angles-right"></i>
                            </button>
                        </div>
                    </div>
                `;
            }
            return `
                <div class="pt-2.5 mt-2 border-t border-gray-100 dark:border-gray-700 text-[11px] text-gray-500 dark:text-gray-400">
                    Mostrando <strong class="text-gray-800 dark:text-gray-200">${startIndex + 1}–${endIndex}</strong> de <strong class="text-gray-800 dark:text-gray-200">${totalItems}</strong> ${escapeHtml(itemLabel)}
                </div>
            `;
        }

        function refreshSuiteListByKey(key) {
            switch (key) {
                case 'expeditions': renderExpeditionHistory(); break;
                case 'contacts': renderContacts(); break;
                case 'arborPartes': renderArborPartes(); break;
                case 'arborPieces': renderArborPiecesCatalog(); break;
                case 'maqPartes': renderMaqPartes(); break;
                case 'maqCatalog': renderMaqCatalog(); break;
                case 'notes': renderNotes(); break;
                case 'mantenimientoEntries': mntRenderTable(); break;
            }
        }

        function changeSuiteListPageSize(key, val) {
            const parsed = parseInt(val, 10);
            if (!suitePaginationState[key]) suitePaginationState[key] = { page: 1, size: 10 };
            suitePaginationState[key].size = isNaN(parsed) ? 10 : parsed;
            suitePaginationState[key].page = 1;
            refreshSuiteListByKey(key);
        }

        function goToSuiteListPage(key, page) {
            if (!suitePaginationState[key]) suitePaginationState[key] = { page: 1, size: 10 };
            suitePaginationState[key].page = Math.max(1, page);
            refreshSuiteListByKey(key);
        }

        function resetSuiteListPage(key) {
            if (suitePaginationState[key]) suitePaginationState[key].page = 1;
        }

        // --- RESPONSABLES INTERNOS Y PLANTILLAS DE AVISO DE PEDIDOS ---
        const DEFAULT_INTERNAL_RECIPIENTS = [
            { id: 'rec_eva', name: 'Eva', email: 'eva@solivent.eu' },
            { id: 'rec_merche', name: 'Merche', email: 'comercial@solivent.eu' }
        ];

        const DEFAULT_INTERNAL_NOTIFY_TEMPLATES = [
            {
                id: 'int_preparado',
                label: 'Preparado',
                subject: 'Pedido {numero} preparado',
                body: 'Hola {nombre}, te informo de que el pedido/albarán {numero} ({cliente}) ya está preparado.'
            },
            {
                id: 'int_prep_transporte',
                label: 'Prep. + Transp.',
                subject: 'Pedido {numero} preparado y transporte solicitado',
                body: 'Hola {nombre}, te informo de que el pedido/albarán {numero} ({cliente}) ya está preparado y el transporte ({agencia} · {bultos}) ya está solicitado.'
            }
        ];

        const DEFAULT_INTERNAL_BATCH_TEMPLATES = [
            {
                id: 'batch_preparado',
                label: 'Avisar lote (Preparados)',
                subject: 'Pedidos preparados ({numeros})',
                lineFormat: '• Pedido/Albarán {numero} ({cliente})',
                body: 'Hola {nombre}, te informo de que los siguientes pedidos/albaranes ya están preparados:\n\n{lista}'
            },
            {
                id: 'batch_prep_transporte',
                label: 'Avisar lote (Prep. + Transp.)',
                subject: 'Pedidos preparados y transporte solicitado ({numeros})',
                lineFormat: '• Pedido/Albarán {numero} ({cliente}) — Transporte: {agencia} ({bultos})',
                body: 'Hola {nombre}, te informo de que los siguientes pedidos/albaranes ya están preparados y su transporte está solicitado:\n\n{lista}'
            }
        ];

        function getInternalBatchNotifyTemplates() {
            try {
                const raw = localStorage.getItem('solivent_internal_batch_templates');
                if (!raw) {
                    localStorage.setItem('solivent_internal_batch_templates', JSON.stringify(DEFAULT_INTERNAL_BATCH_TEMPLATES));
                    return DEFAULT_INTERNAL_BATCH_TEMPLATES;
                }
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_INTERNAL_BATCH_TEMPLATES;
            } catch (e) {
                return DEFAULT_INTERNAL_BATCH_TEMPLATES;
            }
        }

        function saveInternalBatchNotifyTemplates(list) {
            localStorage.setItem('solivent_internal_batch_templates', JSON.stringify(list));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_internal_batch_templates', list);
            renderInternalBatchTemplatesList();
            updateExpeditionBatchBar();
        }

        function renderInternalBatchTemplatesList() {
            const container = document.getElementById('internalBatchTemplatesList');
            if (!container) return;
            const list = getInternalBatchNotifyTemplates();
            container.innerHTML = list.map(t => `
                <div class="p-3 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600 flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1 space-y-0.5">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="px-2 py-0.5 bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 font-bold rounded text-[11px]">Botón: ${escapeHtml(t.label)}</span>
                            <span class="font-bold text-gray-800 dark:text-gray-200 truncate">Asunto: ${escapeHtml(t.subject)}</span>
                        </div>
                        <p class="text-gray-600 dark:text-gray-300 text-[11px] whitespace-pre-line">${escapeHtml(t.body)}</p>
                        <p class="text-[10px] font-mono text-gray-400">Línea: ${escapeHtml(t.lineFormat)}</p>
                    </div>
                    <div class="flex items-center gap-1 flex-shrink-0">
                        <button type="button" onclick="editInternalBatchTemplateItem('${escapeJs(t.id)}')" class="p-1.5 text-gray-400 hover:text-brand-600 transition" title="Editar plantilla de lote"><i class="fa-solid fa-pen"></i></button>
                        ${list.length > 1 ? `<button type="button" onclick="deleteInternalBatchTemplateItem('${escapeJs(t.id)}')" class="p-1.5 text-gray-400 hover:text-red-500 transition" title="Eliminar plantilla de lote"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                    </div>
                </div>
            `).join('');
        }

        function openNewInternalBatchTemplateForm() {
            document.getElementById('editInternalBatchTplId').value = '';
            document.getElementById('editInternalBatchTplLabel').value = '';
            document.getElementById('editInternalBatchTplSubject').value = 'Pedidos ({numeros}) ...';
            document.getElementById('editInternalBatchTplLine').value = '• Pedido/Albarán {numero} ({cliente})';
            document.getElementById('editInternalBatchTplBody').value = 'Hola {nombre}, te informo de que los siguientes pedidos/albaranes:\n\n{lista}';
            document.getElementById('internalBatchTplEditorCard').classList.remove('hidden');
            document.getElementById('editInternalBatchTplLabel').focus();
        }

        function editInternalBatchTemplateItem(id) {
            const tpl = getInternalBatchNotifyTemplates().find(t => t.id === id);
            if (!tpl) return;
            document.getElementById('editInternalBatchTplId').value = tpl.id;
            document.getElementById('editInternalBatchTplLabel').value = tpl.label;
            document.getElementById('editInternalBatchTplSubject').value = tpl.subject;
            document.getElementById('editInternalBatchTplLine').value = tpl.lineFormat || '• Pedido/Albarán {numero} ({cliente})';
            document.getElementById('editInternalBatchTplBody').value = tpl.body;
            document.getElementById('internalBatchTplEditorCard').classList.remove('hidden');
            document.getElementById('editInternalBatchTplLabel').focus();
        }

        function closeInternalBatchTplEditorCard() {
            const card = document.getElementById('internalBatchTplEditorCard');
            if (card) card.classList.add('hidden');
        }

        function saveInternalBatchTemplateItem() {
            const id = document.getElementById('editInternalBatchTplId').value.trim();
            const label = document.getElementById('editInternalBatchTplLabel').value.trim();
            const subject = document.getElementById('editInternalBatchTplSubject').value.trim();
            const lineFormat = document.getElementById('editInternalBatchTplLine').value.trim() || '• Pedido/Albarán {numero} ({cliente})';
            const body = document.getElementById('editInternalBatchTplBody').value.trim();

            if (!label || !subject || !body) {
                showToast('Completa la etiqueta, el asunto y el cuerpo del mensaje');
                return;
            }

            let list = getInternalBatchNotifyTemplates();
            if (id) {
                list = list.map(t => t.id === id ? { id, label, subject, lineFormat, body } : t);
            } else {
                list.push({
                    id: 'batch_custom_' + Math.random().toString(36).substr(2, 7),
                    label,
                    subject,
                    lineFormat,
                    body
                });
            }
            saveInternalBatchNotifyTemplates(list);
            closeInternalBatchTplEditorCard();
            showToast('Plantilla de lote guardada');
        }

        function deleteInternalBatchTemplateItem(id) {
            const list = getInternalBatchNotifyTemplates();
            if (list.length <= 1) return;
            if (!confirm('¿Eliminar esta plantilla de lote?')) return;
            saveInternalBatchNotifyTemplates(list.filter(t => t.id !== id));
            showToast('Plantilla de lote eliminada');
        }

        let selectedExpeditionIds = new Set();
        let labelsBridgeActive = false;

        function getInternalRecipients() {
            try {
                const raw = localStorage.getItem('solivent_internal_recipients');
                if (!raw) {
                    localStorage.setItem('solivent_internal_recipients', JSON.stringify(DEFAULT_INTERNAL_RECIPIENTS));
                    return DEFAULT_INTERNAL_RECIPIENTS;
                }
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_INTERNAL_RECIPIENTS;
            } catch (e) {
                return DEFAULT_INTERNAL_RECIPIENTS;
            }
        }

        function saveInternalRecipients(list) {
            localStorage.setItem('solivent_internal_recipients', JSON.stringify(list));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_internal_recipients', list);
            renderInternalRecipientSelector();
            renderInternalRecipientsTable();
        }

        function getSelectedInternalRecipient() {
            const list = getInternalRecipients();
            const savedId = localStorage.getItem('solivent_active_internal_rec');
            return list.find(r => r.id === savedId) || list[0];
        }

        function saveSelectedInternalRecipient(recId) {
            localStorage.setItem('solivent_active_internal_rec', recId);
        }

        function renderInternalRecipientSelector() {
            const sel = document.getElementById('internalRecipientSelect');
            if (!sel) return;
            const list = getInternalRecipients();
            const active = getSelectedInternalRecipient();
            sel.innerHTML = list.map(r => `<option value="${escapeHtml(r.id)}" ${active && active.id === r.id ? 'selected' : ''}>${escapeHtml(r.name)} (${escapeHtml(r.email)})</option>`).join('');
        }

        function getInternalNotifyTemplates() {
            try {
                const raw = localStorage.getItem('solivent_internal_notify_templates');
                if (!raw) {
                    localStorage.setItem('solivent_internal_notify_templates', JSON.stringify(DEFAULT_INTERNAL_NOTIFY_TEMPLATES));
                    return DEFAULT_INTERNAL_NOTIFY_TEMPLATES;
                }
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_INTERNAL_NOTIFY_TEMPLATES;
            } catch (e) {
                return DEFAULT_INTERNAL_NOTIFY_TEMPLATES;
            }
        }

        function saveInternalNotifyTemplates(list) {
            localStorage.setItem('solivent_internal_notify_templates', JSON.stringify(list));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_internal_notify_templates', list);
            renderInternalTemplatesList();
            renderExpeditionHistory();
        }

        function openInternalNotifyConfigModal() {
            renderInternalRecipientsTable();
            renderInternalTemplatesList();
            renderInternalBatchTemplatesList();
            closeInternalTplEditorCard();
            closeInternalBatchTplEditorCard();
            document.getElementById('internalNotifyConfigModal').classList.remove('hidden');
        }

        function closeInternalNotifyConfigModal() {
            document.getElementById('internalNotifyConfigModal').classList.add('hidden');
        }

        function renderInternalRecipientsTable() {
            const tbody = document.getElementById('internalRecipientsTableBody');
            if (!tbody) return;
            const list = getInternalRecipients();
            tbody.innerHTML = list.map(r => `
                <tr class="hover:bg-gray-50 dark:hover:bg-gray-700/40">
                    <td class="py-2 px-3 font-bold text-gray-900 dark:text-white">${escapeHtml(r.name)}</td>
                    <td class="py-2 px-3 font-mono text-gray-600 dark:text-gray-300">${escapeHtml(r.email)}</td>
                    <td class="py-2 px-3 text-right whitespace-nowrap">
                        <button type="button" onclick="editInternalRecipient('${escapeJs(r.id)}')" class="p-1 text-gray-400 hover:text-brand-600 transition" title="Editar"><i class="fa-solid fa-pen"></i></button>
                        ${list.length > 1 ? `<button type="button" onclick="deleteInternalRecipient('${escapeJs(r.id)}')" class="p-1 text-gray-400 hover:text-red-500 transition ml-1" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                    </td>
                </tr>
            `).join('');
        }

        function addInternalRecipient(e) {
            e.preventDefault();
            const nameInp = document.getElementById('newInternalRecName');
            const emailInp = document.getElementById('newInternalRecEmail');
            const name = nameInp.value.trim();
            const email = emailInp.value.trim();
            if (!name || !email) return;

            const list = getInternalRecipients();
            const newId = 'rec_' + Math.random().toString(36).substr(2, 8);
            list.push({ id: newId, name, email });
            saveInternalRecipients(list);
            saveSelectedInternalRecipient(newId);
            renderInternalRecipientSelector();
            nameInp.value = '';
            emailInp.value = '';
            showToast(`Responsable ${name} añadido`);
        }

        function editInternalRecipient(id) {
            const list = getInternalRecipients();
            const item = list.find(r => r.id === id);
            if (!item) return;
            const newName = prompt('Nombre de la persona responsable:', item.name);
            if (newName === null || !newName.trim()) return;
            const newEmail = prompt('Correo electrónico:', item.email);
            if (newEmail === null || !newEmail.trim()) return;

            const updated = list.map(r => r.id === id ? { ...r, name: newName.trim(), email: newEmail.trim() } : r);
            saveInternalRecipients(updated);
            showToast('Contacto interno actualizado');
        }

        function deleteInternalRecipient(id) {
            const list = getInternalRecipients();
            if (list.length <= 1) return;
            if (!confirm('¿Eliminar este contacto interno?')) return;
            saveInternalRecipients(list.filter(r => r.id !== id));
            showToast('Contacto interno eliminado');
        }

        function renderInternalTemplatesList() {
            const container = document.getElementById('internalTemplatesList');
            if (!container) return;
            const list = getInternalNotifyTemplates();
            container.innerHTML = list.map(t => `
                <div class="p-3 bg-gray-50 dark:bg-gray-700/40 rounded-xl border border-gray-200 dark:border-gray-600 flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1 space-y-0.5">
                        <div class="flex items-center gap-2">
                            <span class="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 font-bold rounded text-[11px]">Botón: ${escapeHtml(t.label)}</span>
                            <span class="font-bold text-gray-800 dark:text-gray-200 truncate">Asunto: ${escapeHtml(t.subject)}</span>
                        </div>
                        <p class="text-gray-600 dark:text-gray-300 text-[11px] whitespace-pre-line">${escapeHtml(t.body)}</p>
                    </div>
                    <div class="flex items-center gap-1 flex-shrink-0">
                        <button type="button" onclick="editInternalTemplateItem('${escapeJs(t.id)}')" class="p-1.5 text-gray-400 hover:text-brand-600 transition" title="Editar plantilla"><i class="fa-solid fa-pen"></i></button>
                        ${list.length > 1 ? `<button type="button" onclick="deleteInternalTemplateItem('${escapeJs(t.id)}')" class="p-1.5 text-gray-400 hover:text-red-500 transition" title="Eliminar plantilla"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                    </div>
                </div>
            `).join('');
        }

        function openNewInternalTemplateForm() {
            document.getElementById('editInternalTplId').value = '';
            document.getElementById('editInternalTplLabel').value = '';
            document.getElementById('editInternalTplSubject').value = 'Pedido {numero} ...';
            document.getElementById('editInternalTplBody').value = 'Hola {nombre}, te informo de que el pedido/albarán {numero} ({cliente}) ...';
            document.getElementById('internalTplEditorCard').classList.remove('hidden');
            document.getElementById('editInternalTplLabel').focus();
        }

        function editInternalTemplateItem(id) {
            const tpl = getInternalNotifyTemplates().find(t => t.id === id);
            if (!tpl) return;
            document.getElementById('editInternalTplId').value = tpl.id;
            document.getElementById('editInternalTplLabel').value = tpl.label;
            document.getElementById('editInternalTplSubject').value = tpl.subject;
            document.getElementById('editInternalTplBody').value = tpl.body;
            document.getElementById('internalTplEditorCard').classList.remove('hidden');
            document.getElementById('editInternalTplLabel').focus();
        }

        function closeInternalTplEditorCard() {
            const card = document.getElementById('internalTplEditorCard');
            if (card) card.classList.add('hidden');
        }

        function saveInternalTemplateItem() {
            const id = document.getElementById('editInternalTplId').value.trim();
            const label = document.getElementById('editInternalTplLabel').value.trim();
            const subject = document.getElementById('editInternalTplSubject').value.trim();
            const body = document.getElementById('editInternalTplBody').value.trim();

            if (!label || !subject || !body) {
                showToast('Completa la etiqueta, el asunto y el texto del mensaje');
                return;
            }

            let list = getInternalNotifyTemplates();
            if (id) {
                list = list.map(t => t.id === id ? { id, label, subject, body } : t);
            } else {
                list.push({
                    id: 'int_custom_' + Math.random().toString(36).substr(2, 7),
                    label,
                    subject,
                    body
                });
            }
            saveInternalNotifyTemplates(list);
            closeInternalTplEditorCard();
            showToast('Plantilla de aviso guardada');
        }

        function deleteInternalTemplateItem(id) {
            const list = getInternalNotifyTemplates();
            if (list.length <= 1) return;
            if (!confirm('¿Eliminar esta plantilla de aviso interno?')) return;
            saveInternalNotifyTemplates(list.filter(t => t.id !== id));
            showToast('Plantilla eliminada');
        }

        function applyInternalNoticeVariables(text, vars) {
            return String(text || '')
                .replace(/\{nombre\}/gi, vars.nombre || '')
                .replace(/\{numero\}/gi, vars.numero || '')
                .replace(/\{cliente\}/gi, vars.cliente || '')
                .replace(/\{agencia\}/gi, vars.agencia || '')
                .replace(/\{bultos\}/gi, vars.bultos || '');
        }

        async function dispatchInternalEmailDirectOrMailto(toEmail, subject, plainBody) {
            if (typeof gmailAccessToken !== 'undefined' && gmailAccessToken && Date.now() < gmailTokenExpiresAt) {
                const rawMime = buildRawMimeMessage({
                    to: toEmail,
                    cc: '',
                    subject,
                    plainBody,
                    inReplyTo: null,
                    attachments: []
                });
                const payload = { raw: utf8StringToBase64Url(rawMime) };
                await gmailApiFetch('/messages/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                return 'gmail_api';
            } else {
                window.location.href = `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainBody)}`;
                return 'mailto';
            }
        }

        async function sendInternalOrderNotice(expId, templateId, btnEl = null) {
            const all = getExpeditionHistory();
            const entry = all.find(e => e.id === expId);
            if (!entry) return;

            const recipient = getSelectedInternalRecipient();
            if (!recipient) {
                showToast('Configura primero un destinatario interno');
                return;
            }

            const tpl = getInternalNotifyTemplates().find(t => t.id === templateId) || getInternalNotifyTemplates()[0];
            if (!tpl) return;

            const vars = {
                nombre: recipient.name,
                numero: entry.docNum || 'SIN_NUM',
                cliente: entry.clientName || 'Cliente',
                agencia: entry.transport || 'SEUR',
                bultos: entry.bultos || '1 bulto'
            };

            const subject = applyInternalNoticeVariables(tpl.subject, vars);
            const body = applyInternalNoticeVariables(tpl.body, vars);

            const confirmMsg = `¿Enviar aviso "${tpl.label}" a ${recipient.name} (${recipient.email})?\n\n• Pedido / Albarán: ${vars.numero}\n• Cliente: ${vars.cliente}\n• Transporte: ${vars.agencia} (${vars.bultos})`;
            if (!confirm(confirmMsg)) return;

            const origHtml = btnEl ? btnEl.innerHTML : null;
            if (btnEl) {
                btnEl.disabled = true;
                btnEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
            }

            try {
                const mode = await dispatchInternalEmailDirectOrMailto(recipient.email, subject, body);
                const nowTime = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                const updated = all.map(item => item.id === expId ? {
                    ...item,
                    internalNotifiedTo: recipient.name,
                    internalNotifiedLabel: tpl.label,
                    internalNotifiedTime: nowTime
                } : item);
                saveExpeditionHistory(updated);

                if (mode === 'gmail_api') {
                    showToast(`✓ Enviado a ${recipient.name}: "${subject}"`);
                } else {
                    showToast(`Correo preparado para ${recipient.name} (${recipient.email})`);
                }
            } catch (err) {
                console.error(err);
                alert('No se pudo enviar automáticamente vía Google Workspace (' + (err.message || 'error') + '). Se abrirá tu cliente de correo.');
                window.location.href = `mailto:${encodeURIComponent(recipient.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
            } finally {
                if (btnEl && origHtml !== null) {
                    btnEl.disabled = false;
                    btnEl.innerHTML = origHtml;
                }
            }
        }

        function toggleExpeditionBatchSelect(expId) {
            if (selectedExpeditionIds.has(expId)) {
                selectedExpeditionIds.delete(expId);
            } else {
                selectedExpeditionIds.add(expId);
            }
            updateExpeditionBatchBar();
        }

        function toggleSelectAllVisibleExpeditions(checked) {
            const search = (document.getElementById('expeditionSearchInput')?.value || '').toLowerCase().trim();
            const all = getExpeditionHistory();
            const textFiltered = all.filter(e =>
                (e.docNum && e.docNum.toLowerCase().includes(search)) ||
                (e.clientName && e.clientName.toLowerCase().includes(search)) ||
                (e.transport && e.transport.toLowerCase().includes(search)) ||
                (e.observaciones && e.observaciones.toLowerCase().includes(search)) ||
                (e.date && e.date.includes(search))
            );
            const filtered = applySuiteDateFilterAndSort('expeditions', textFiltered, e => e.date || '');
            const pageInfo = paginateSuiteList('expeditions', filtered);
            pageInfo.visibleItems.forEach(item => {
                if (checked) selectedExpeditionIds.add(item.id);
                else selectedExpeditionIds.delete(item.id);
            });
            renderExpeditionHistory();
        }

        function clearExpeditionBatchSelection() {
            selectedExpeditionIds.clear();
            renderExpeditionHistory();
        }

        function updateExpeditionBatchBar() {
            const bar = document.getElementById('expeditionBatchNotifyBar');
            const countEl = document.getElementById('expeditionSelectedCount');
            const btnsContainer = document.getElementById('expeditionBatchButtonsContainer');
            if (!bar || !countEl) return;
            if (selectedExpeditionIds.size > 0) {
                countEl.innerText = selectedExpeditionIds.size;
                if (btnsContainer) {
                    const batchTpls = getInternalBatchNotifyTemplates();
                    btnsContainer.innerHTML = batchTpls.map((t, idx) => `
                        <button type="button" onclick="sendBatchInternalNotice('${escapeJs(t.id)}')" class="px-2.5 py-1 ${idx === 0 ? 'bg-sky-600 hover:bg-sky-700' : (idx === 1 ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-700')} text-white rounded-md font-bold text-[11px] transition flex items-center gap-1" title="${escapeHtml(t.subject)}">
                            <i class="fa-solid ${idx === 0 ? 'fa-box-open' : (idx === 1 ? 'fa-truck-fast' : 'fa-paper-plane')}"></i> ${escapeHtml(t.label)}
                        </button>
                    `).join('');
                }
                bar.classList.remove('hidden');
            } else {
                bar.classList.add('hidden');
            }
        }

        async function sendBatchInternalNotice(batchTemplateId) {
            if (selectedExpeditionIds.size === 0) return;
            const recipient = getSelectedInternalRecipient();
            if (!recipient) {
                showToast('Configura primero un destinatario interno');
                return;
            }

            const all = getExpeditionHistory();
            const selectedItems = all.filter(e => selectedExpeditionIds.has(e.id));
            if (selectedItems.length === 0) return;

            const batchTemplates = getInternalBatchNotifyTemplates();
            const tpl = batchTemplates.find(t => t.id === batchTemplateId) || batchTemplates[0];
            if (!tpl) return;

            const numsList = selectedItems.map(i => i.docNum).join(', ');
            const linesText = selectedItems.map(i => applyInternalNoticeVariables(tpl.lineFormat || '• Pedido/Albarán {numero} ({cliente})', {
                nombre: recipient.name,
                numero: i.docNum || 'SIN_NUM',
                cliente: i.clientName || 'Cliente',
                agencia: i.transport || 'SEUR',
                bultos: i.bultos || '1 bulto'
            })).join('\n');

            const applyBatchVars = (str) => String(str || '')
                .replace(/\{nombre\}/gi, recipient.name || '')
                .replace(/\{numeros\}/gi, numsList)
                .replace(/\{lista\}/gi, linesText);

            const subject = applyBatchVars(tpl.subject);
            const body = applyBatchVars(tpl.body);

            const confirmBatchMsg = `¿Enviar aviso agrupado "${tpl.label}" con ${selectedItems.length} pedido(s) a ${recipient.name} (${recipient.email})?\n\n• Pedidos / Albaranes: ${numsList}`;
            if (!confirm(confirmBatchMsg)) return;

            try {
                const sentMode = await dispatchInternalEmailDirectOrMailto(recipient.email, subject, body);
                const nowTime = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                const labelShort = `${tpl.label} (Lote)`;
                const updated = all.map(item => selectedExpeditionIds.has(item.id) ? {
                    ...item,
                    internalNotifiedTo: recipient.name,
                    internalNotifiedLabel: labelShort,
                    internalNotifiedTime: nowTime
                } : item);
                selectedExpeditionIds.clear();
                saveExpeditionHistory(updated);

                if (sentMode === 'gmail_api') {
                    showToast(`✓ Correo resumen de ${selectedItems.length} pedidos enviado a ${recipient.name}`);
                } else {
                    showToast(`Correo resumen preparado para ${recipient.name}`);
                }
            } catch (err) {
                console.error(err);
                window.location.href = `mailto:${encodeURIComponent(recipient.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
            }
        }

        // --- PUENTE EN BLOQUE: EXPEDICIONES PENDIENTES -> ETIQUETAS A4 ---
        function bridgePendingExpeditionsToLabels() {
            const all = getExpeditionHistory();
            const pending = all.filter(e => !e.labeled && String(e.transport || '').toLowerCase() !== 'recogida');

            if (pending.length === 0) {
                showToast('No hay expediciones pendientes de etiquetar; abriendo Etiquetas A4');
                labelsBridgeActive = false;
                switchTab('labels');
                return;
            }

            // Contar agencias para activar la plantilla A4 mayoritaria (SEUR = 3 vs GLS/MRW = 4)
            let seurCount = 0;
            let glsMrwCount = 0;
            pending.forEach(e => {
                const t = String(e.transport || '').toUpperCase();
                if (t.includes('SEUR')) seurCount++;
                else if (t.includes('GLS') || t.includes('MRW')) glsMrwCount++;
            });

            labelsBridgeActive = true;
            switchTab('labels');

            if (labelItems.length === 0) {
                if (glsMrwCount > seurCount) {
                    changeLabelMode(4);
                } else {
                    changeLabelMode(3);
                }
            }
            renderLabelsPendingBridge();
            showToast(`${pending.length} pedido(s) pendiente(s) listos para cotejar con etiquetas`);
        }

        function renderLabelsPendingBridge() {
            const banner = document.getElementById('labelsPendingBridgeBanner');
            const listEl = document.getElementById('labelsPendingBridgeList');
            const countEl = document.getElementById('labelsPendingBridgeCount');
            if (!banner || !listEl || !countEl) return;

            const pending = getExpeditionHistory().filter(e => !e.labeled && String(e.transport || '').toLowerCase() !== 'recogida');
            if (!labelsBridgeActive || pending.length === 0) {
                banner.classList.add('hidden');
                return;
            }

            banner.classList.remove('hidden');
            countEl.innerText = pending.length;
            listEl.innerHTML = pending.map(e => `
                <label class="inline-flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 rounded-xl text-xs cursor-pointer hover:border-emerald-500 transition shadow-2xs select-none" title="Marcar este pedido como etiquetado">
                    <input type="checkbox" onchange="toggleBridgeExpeditionLabeled('${escapeJs(e.id)}')" class="w-3.5 h-3.5 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500">
                    <span class="font-mono font-bold text-brand-600 dark:text-brand-400">Alb. ${escapeHtml(e.docNum)}</span>
                    <span class="font-semibold text-gray-800 dark:text-gray-200 truncate max-w-[160px]">${escapeHtml(e.clientName)}</span>
                    <span class="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-900/40 text-brand-700 dark:text-brand-300 font-bold text-[10px]">${escapeHtml(e.transport)}</span>
                    <span class="text-[11px] text-gray-500">· ${escapeHtml(e.bultos || '1 bulto')}</span>
                </label>
            `).join('');
        }

        function toggleBridgeExpeditionLabeled(expId) {
            toggleExpeditionLabeled(expId);
            renderLabelsPendingBridge();
            showToast('Pedido marcado como etiquetado en el historial');
        }

        function markAllBridgePendingLabeled() {
            const list = getExpeditionHistory().map(item =>
                (!item.labeled && String(item.transport || '').toLowerCase() !== 'recogida')
                    ? { ...item, labeled: true }
                    : item
            );
            saveExpeditionHistory(list);
            renderLabelsPendingBridge();
            showToast('Todos los pedidos pendientes marcados como etiquetados');
        }

        function closeLabelsPendingBridge() {
            labelsBridgeActive = false;
            const banner = document.getElementById('labelsPendingBridgeBanner');
            if (banner) banner.classList.add('hidden');
        }

        function onExpeditionSearchInput() {
            resetSuiteListPage('expeditions');
            renderExpeditionHistory();
        }

        function changeExpeditionPageSize(val) {
            changeSuiteListPageSize('expeditions', val);
        }

        function goToExpeditionPage(page) {
            goToSuiteListPage('expeditions', page);
        }

        function renderExpeditionHistory() {
            const container = document.getElementById('expeditionHistoryContainer');
            const countBadge = document.getElementById('expeditionHistoryCount');
            if (!container) return;

            renderInternalRecipientSelector();

            const sizeSel = document.getElementById('expeditionPageSizeSelect');
            if (sizeSel && suitePaginationState.expeditions) {
                const selVal = parseInt(sizeSel.value, 10);
                if (!isNaN(selVal)) suitePaginationState.expeditions.size = selVal;
            }

            const search = (document.getElementById('expeditionSearchInput')?.value || '').toLowerCase().trim();
            const all = getExpeditionHistory();
            const textFiltered = all.filter(e =>
                (e.docNum && e.docNum.toLowerCase().includes(search)) ||
                (e.clientName && e.clientName.toLowerCase().includes(search)) ||
                (e.transport && e.transport.toLowerCase().includes(search)) ||
                (e.observaciones && e.observaciones.toLowerCase().includes(search)) ||
                (e.date && e.date.includes(search))
            );
            const filtered = applySuiteDateFilterAndSort('expeditions', textFiltered, e => e.date || '');

            if (countBadge) countBadge.innerText = filtered.length;

            if (filtered.length === 0) {
                container.innerHTML = `<div class="text-center py-6 text-xs text-gray-400">${search ? 'No hay expediciones que coincidan con tu búsqueda.' : 'Aún no hay expediciones registradas. Al subir presupuestos o generar cualquier Checklist aparecerán aquí automáticamente.'}</div>`;
                updateExpeditionBatchBar();
                return;
            }

            const pageInfo = paginateSuiteList('expeditions', filtered);
            const paginationFooterHtml = buildSuitePaginationFooterHtml('expeditions', pageInfo, 'expediciones');
            const internalTemplates = getInternalNotifyTemplates();
            const allVisibleChecked = pageInfo.visibleItems.length > 0 && pageInfo.visibleItems.every(it => selectedExpeditionIds.has(it.id));

            container.innerHTML = `
                <table class="w-full table-fixed text-left border-collapse text-xs">
                    <thead>
                        <tr class="border-b border-gray-200 dark:border-gray-700 text-[11px] uppercase text-gray-500 dark:text-gray-400">
                            <th class="py-2 px-1 text-center w-6">
                                <input type="checkbox" ${allVisibleChecked ? 'checked' : ''} onchange="toggleSelectAllVisibleExpeditions(this.checked)" class="w-3.5 h-3.5 text-emerald-600 rounded border-gray-300 cursor-pointer" title="Seleccionar visibles para enviar aviso agrupado">
                            </th>
                            <th class="py-2 px-1.5 w-[78px]">Fecha</th>
                            <th class="py-2 px-1.5 w-[64px]">Nº Alb.</th>
                            <th class="py-2 px-1.5 w-[15%]">Cliente</th>
                            <th class="py-2 px-1.5 w-[82px]">Agencia</th>
                            <th class="py-2 px-1.5 w-[96px] hidden xl:table-cell">Bultos</th>
                            <th class="py-2 px-1.5 w-[13%] hidden lg:table-cell">Observaciones</th>
                            <th class="py-2 px-1 text-center w-[48px]" title="Etiquetado">Etiq.</th>
                            <th class="py-2 px-1.5">Aviso Responsable</th>
                            <th class="py-2 px-1.5 text-right w-[132px]">Acciones</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-gray-100 dark:divide-gray-700/60">
                        ${pageInfo.visibleItems.map(e => `
                            <tr onclick="openExpeditionVisualModal('${escapeJs(e.id)}', 'pack')" title="Haz clic para visualizar e imprimir el Albarán y el Checklist" class="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-gray-700/40 transition ${e.labeled ? 'opacity-80' : ''}">
                                <td class="py-2 px-1 text-center" onclick="event.stopPropagation()">
                                    <input type="checkbox" ${selectedExpeditionIds.has(e.id) ? 'checked' : ''} onchange="toggleExpeditionBatchSelect('${escapeJs(e.id)}')" class="w-3.5 h-3.5 text-emerald-600 rounded border-gray-300 cursor-pointer" title="Seleccionar para aviso agrupado">
                                </td>
                                <td class="py-2 px-1.5 text-gray-500 dark:text-gray-400 leading-tight">
                                    <div class="whitespace-nowrap">${escapeHtml(e.date)}</div>
                                    ${e.time ? `<div class="text-[10px] text-gray-400">${escapeHtml(e.time)}</div>` : ''}
                                </td>
                                <td class="py-2 px-1.5 font-mono font-bold text-brand-600 dark:text-brand-400 truncate underline decoration-dotted" title="${escapeHtml(e.docNum)}">${escapeHtml(e.docNum)}</td>
                                <td class="py-2 px-1.5 font-semibold text-gray-900 dark:text-white truncate" title="${escapeHtml(e.clientRaw)}">${escapeHtml(e.clientName)}</td>
                                <td class="py-2 px-1.5 truncate">
                                    <span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-900/40 text-brand-700 dark:text-brand-300 border border-blue-200 dark:border-blue-800 inline-block max-w-full truncate" title="${escapeHtml(e.transport)} · ${escapeHtml(e.bultos)}">${escapeHtml(e.transport)}</span>
                                </td>
                                <td class="py-2 px-1.5 truncate text-gray-600 dark:text-gray-300 hidden xl:table-cell" title="${escapeHtml(e.bultos)}">${escapeHtml(e.bultos)}</td>
                                <td class="py-2 px-1.5 truncate text-gray-500 dark:text-gray-400 hidden lg:table-cell" title="${escapeHtml(e.observaciones)}">${e.observaciones ? escapeHtml(e.observaciones) : '<span class="italic text-gray-300 dark:text-gray-600">—</span>'}</td>
                                <td class="py-2 px-1 text-center" onclick="event.stopPropagation()">
                                    <input type="checkbox" ${e.labeled ? 'checked' : ''} onchange="toggleExpeditionLabeled('${escapeJs(e.id)}')" class="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 cursor-pointer" title="Marcar cuando la etiqueta de transporte esté pegada">
                                </td>
                                <td class="py-2 px-1.5 min-w-0" onclick="event.stopPropagation()">
                                    <div class="flex flex-wrap items-center gap-1">
                                        ${internalTemplates.map((tpl, tIdx) => `
                                            <button type="button" onclick="sendInternalOrderNotice('${escapeJs(e.id)}', '${escapeJs(tpl.id)}', this)" class="px-1.5 py-1 rounded-md text-[10px] font-bold transition inline-flex items-center gap-1 max-w-full ${tIdx === 0 ? 'bg-sky-50 hover:bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-700' : (tIdx === 1 ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700' : 'bg-purple-50 hover:bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-700')}" title="${escapeHtml(tpl.subject)}">
                                                <i class="fa-solid fa-paper-plane text-[9px] flex-shrink-0"></i>
                                                <span class="truncate">${escapeHtml(tpl.label)}</span>
                                            </button>
                                        `).join('')}
                                    </div>
                                    ${e.internalNotifiedTo ? `<div class="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5 truncate" title="${escapeHtml(e.internalNotifiedTo)}: ${escapeHtml(e.internalNotifiedLabel || '')} (${escapeHtml(e.internalNotifiedTime || '')})"><i class="fa-solid fa-check-double mr-0.5"></i>${escapeHtml(e.internalNotifiedTo)}: ${escapeHtml(e.internalNotifiedLabel || '')} (${escapeHtml(e.internalNotifiedTime || '')})</div>` : ''}
                                </td>
                                <td class="py-2 px-1.5 text-right whitespace-nowrap" onclick="event.stopPropagation()">
                                    <button type="button" onclick="openExpeditionVisualModal('${escapeJs(e.id)}', 'pack')" class="px-1.5 py-1 bg-brand-50 hover:bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700 rounded-lg text-[11px] font-bold transition inline-flex items-center gap-1 mr-0.5" title="Ver visualmente e imprimir Albarán y Checklist">
                                        <i class="fa-solid fa-eye"></i> <span>Ver</span>
                                    </button>
                                    <button type="button" onclick="openQuickMessageFromExpedition('${escapeJs(e.id)}')" class="p-1 text-emerald-600 hover:text-emerald-700 transition" title="Abrir editor de mensajes rápidos (Email / WhatsApp)">
                                        <i class="fa-solid fa-comment-dots"></i>
                                    </button>
                                    <button type="button" onclick="copyExpeditionShippingSummary('${escapeJs(e.id)}')" class="p-1 text-gray-400 hover:text-brand-600 transition ml-0.5" title="Copiar datos de envío del cliente">
                                        <i class="fa-regular fa-copy"></i>
                                    </button>
                                    <button type="button" onclick="deleteExpeditionEntry('${escapeJs(e.id)}')" class="p-1 text-gray-400 hover:text-red-500 transition ml-0.5" title="Eliminar registro">
                                        <i class="fa-solid fa-trash-can"></i>
                                    </button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                ${paginationFooterHtml}
            `;
            updateExpeditionBatchBar();
        }
    

        // =========================================================================
