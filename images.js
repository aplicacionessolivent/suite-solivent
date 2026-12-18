// --- LÓGICA OPTIMIZADOR DE IMÁGENES ---
        let imageList = [];
        const imageDropZone = document.getElementById('imageDropZone');
        const imageFileInput = document.getElementById('imageFileInput');
        const imageListSection = document.getElementById('imageListSection');
        const imageGrid = document.getElementById('imageGrid');

        ['dragenter', 'dragover'].forEach(e => imageDropZone.addEventListener(e, (ev) => { ev.preventDefault(); imageDropZone.classList.add('drag-over'); }));
        ['dragleave', 'drop'].forEach(e => imageDropZone.addEventListener(e, (ev) => { ev.preventDefault(); imageDropZone.classList.remove('drag-over'); }));
        imageDropZone.addEventListener('drop', (e) => {
            const dropped = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
            if (dropped.length > 0) handleImageFiles(dropped);
        });
        imageDropZone.addEventListener('click', () => imageFileInput.click());
        imageFileInput.addEventListener('change', (e) => {
            const selected = Array.from(e.target.files).filter(f => f.type.startsWith('image/'));
            if (selected.length > 0) handleImageFiles(selected);
            imageFileInput.value = '';
        });

        function toggleResizeControls() {
            const type = document.getElementById('resizeType').value;
            document.getElementById('pixelsControl').classList.toggle('hidden', type !== 'pixels');
            document.getElementById('percentControl').classList.toggle('hidden', type !== 'percent');
            document.getElementById('cmControl').classList.toggle('hidden', type !== 'cm');
        }

        function handleCmAspectToggle() {
            handleCmInput('w');
        }

        function handleCmInput(changedDimension) {
            const keepAspect = document.getElementById('imgCmKeepAspect').checked;
            if (keepAspect && imageList.length > 0) {
                const first = imageList[0];
                if (first.origWidth && first.origHeight) {
                    const ratio = first.origWidth / first.origHeight;
                    if (changedDimension === 'w') {
                        const w = parseFloat(document.getElementById('imgCmWidth').value) || 0;
                        if (w > 0) document.getElementById('imgCmHeight').value = parseFloat((w / ratio).toFixed(2));
                    } else {
                        const h = parseFloat(document.getElementById('imgCmHeight').value) || 0;
                        if (h > 0) document.getElementById('imgCmWidth').value = parseFloat((h * ratio).toFixed(2));
                    }
                }
            }
            processAllImages();
        }

        function syncPxFromSlider() {
            document.getElementById('imgPxInput').value = document.getElementById('imgPxSlider').value;
            processAllImages();
        }

        function syncPxFromInput() {
            let val = parseInt(document.getElementById('imgPxInput').value) || 100;
            if (val < 50) val = 50;
            if (val > 5000) val = 5000;
            document.getElementById('imgPxSlider').value = val;
            processAllImages();
        }

        async function handleImageFiles(files) {
            for (const file of files) {
                const imgObj = {
                    id: Math.random().toString(36).substr(2, 9),
                    file: file,
                    originalName: file.name,
                    originalSize: formatFileSize(file.size),
                    origWidth: 0,
                    origHeight: 0,
                    processedBlob: null,
                    processedWidth: 0,
                    processedHeight: 0,
                    processedSize: 'Procesando...',
                    previewUrl: '',
                    caption: ''
                };
                imageList.push(imgObj);
                renderImageList();
                await processImage(imgObj);
            }
            renderImageList();
        }

        async function processImage(imgObj) {
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = (event) => {
                    const img = new Image();
                    img.onload = () => {
                        imgObj.origWidth = img.width;
                        imgObj.origHeight = img.height;

                        const resizeType = document.getElementById('resizeType').value;
                        const format = document.getElementById('imgFormat').value;
                        const quality = parseInt(document.getElementById('imgQuality').value) / 100;

                        let newWidth = img.width;
                        let newHeight = img.height;

                        if (resizeType === 'percent') {
                            const percent = parseInt(document.getElementById('imgPercent').value) / 100;
                            newWidth = Math.round(img.width * percent);
                            newHeight = Math.round(img.height * percent);
                        } else if (resizeType === 'cm') {
                            const dpi = parseFloat(document.getElementById('imgCmDpi').value) || 300;
                            const cmToPx = dpi / 2.54;
                            const targetCmW = parseFloat(document.getElementById('imgCmWidth').value) || 15;
                            const targetCmH = parseFloat(document.getElementById('imgCmHeight').value) || 10;
                            const keepAspect = document.getElementById('imgCmKeepAspect').checked;

                            if (keepAspect) {
                                const maxPxW = Math.round(targetCmW * cmToPx);
                                const maxPxH = Math.round(targetCmH * cmToPx);
                                const scale = Math.min(maxPxW / img.width, maxPxH / img.height);
                                newWidth = Math.max(1, Math.round(img.width * scale));
                                newHeight = Math.max(1, Math.round(img.height * scale));
                            } else {
                                newWidth = Math.max(1, Math.round(targetCmW * cmToPx));
                                newHeight = Math.max(1, Math.round(targetCmH * cmToPx));
                            }
                        } else {
                            const targetPx = parseInt(document.getElementById('imgPxInput').value) || img.width;
                            const dimension = document.getElementById('pixelDimension').value;
                            if (dimension === 'width') {
                                if (img.width > targetPx) {
                                    newWidth = targetPx;
                                    newHeight = Math.round((img.height * targetPx) / img.width);
                                }
                            } else {
                                if (img.height > targetPx) {
                                    newHeight = targetPx;
                                    newWidth = Math.round((img.width * targetPx) / img.height);
                                }
                            }
                        }

                        const canvas = document.createElement('canvas');
                        canvas.width = newWidth;
                        canvas.height = newHeight;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0, newWidth, newHeight);

                        canvas.toBlob((blob) => {
                            imgObj.processedBlob = blob;
                            imgObj.processedWidth = newWidth;
                            imgObj.processedHeight = newHeight;
                            imgObj.processedSize = formatFileSize(blob.size);
                            if (imgObj.previewUrl) URL.revokeObjectURL(imgObj.previewUrl);
                            imgObj.previewUrl = URL.createObjectURL(blob);
                            renderImageList();
                            resolve();
                        }, format, quality);
                    };
                    img.src = event.target.result;
                };
                reader.readAsDataURL(imgObj.file);
            });
        }

        async function processAllImages() {
            for (const imgObj of imageList) {
                await processImage(imgObj);
            }
        }

        function getFileExtension(format) {
            if (format === 'image/jpeg') return '.jpg';
            if (format === 'image/webp') return '.webp';
            if (format === 'image/png') return '.png';
            return '.jpg';
        }

        function renderImageList() {
            if (imageList.length === 0) {
                imageListSection.classList.add('hidden');
                imageDropZone.classList.remove('hidden');
                return;
            }

            imageDropZone.classList.add('hidden');
            imageListSection.classList.remove('hidden');
            document.getElementById('imgCount').textContent = imageList.length;

            const prefix = document.getElementById('imgPrefix').value.trim();
            const format = document.getElementById('imgFormat').value;
            const ext = getFileExtension(format);

            imageGrid.innerHTML = '';
            imageList.forEach((item, index) => {
                const seq = String(index + 1).padStart(2, '0');
                const newName = `${prefix}${seq}${ext}`;

                const card = document.createElement('div');
                card.className = 'flex items-start space-x-3 p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm text-sm';
                card.innerHTML = `
                    <div class="w-20 h-20 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center border border-gray-200 dark:border-gray-600 mt-0.5">
                        ${item.previewUrl ? `<img src="${item.previewUrl}" class="w-full h-full object-cover">` : '<i class="fa-solid fa-spinner fa-spin text-gray-400"></i>'}
                    </div>

                    <div class="flex-1 min-w-0 space-y-1.5">
                        <div>
                            <div class="flex items-center gap-1 text-xs font-mono font-bold text-brand-600 dark:text-brand-400 truncate" title="${escapeHtml(newName)}">
                                <span>${index + 1}.</span>
                                <span class="truncate">${escapeHtml(newName)}</span>
                            </div>
                            <p class="text-[11px] text-gray-400 truncate" title="${escapeHtml(item.originalName)}">${escapeHtml(item.originalName)}</p>
                        </div>
                        
                        <div class="text-[11px] grid grid-cols-2 gap-1 text-gray-500 dark:text-gray-400">
                            <div><span class="font-medium">Orig:</span> ${item.origWidth ? item.origWidth + 'x' + item.origHeight : '--'} (${item.originalSize})</div>
                            <div><span class="font-medium text-green-600 dark:text-green-400">Opt:</span> ${item.processedWidth ? item.processedWidth + 'x' + item.processedHeight : '--'} (${item.processedSize})</div>
                        </div>

                        <div>
                            <input type="text" value="${escapeHtml(item.caption || '')}" oninput="updateImageCaption('${item.id}', this.value)" placeholder="Pie de foto para informe Word (ej: Zona paellero - Poda y limpieza)..." class="w-full py-1 px-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700/70 text-gray-800 dark:text-gray-100 text-xs focus:ring-1 focus:ring-brand-500 focus:outline-none">
                        </div>
                    </div>

                    <div class="flex flex-col space-y-1 flex-shrink-0">
                        <div class="flex items-center gap-0.5">
                            <button type="button" onclick="moveImageOrder(${index}, -1)" ${index === 0 ? 'disabled' : ''} class="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-25" title="Mover antes"><i class="fa-solid fa-chevron-up text-[11px]"></i></button>
                            <button type="button" onclick="moveImageOrder(${index}, 1)" ${index === imageList.length - 1 ? 'disabled' : ''} class="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-25" title="Mover después"><i class="fa-solid fa-chevron-down text-[11px]"></i></button>
                        </div>
                        <a href="${item.previewUrl || '#'}" download="${escapeHtml(newName)}" class="p-1.5 text-brand-600 hover:bg-brand-50 dark:hover:bg-gray-700 rounded-lg text-center transition" title="Descargar esta foto">
                            <i class="fa-solid fa-download"></i>
                        </a>
                        <button type="button" onclick="removeImage('${item.id}')" class="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-gray-700 rounded-lg transition" title="Eliminar">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                `;
                imageGrid.appendChild(card);
            });
        }

        function removeImage(id) {
            const item = imageList.find(i => i.id === id);
            if (!item) return;
            if (!confirm(`¿Eliminar la imagen "${item.originalName || 'seleccionada'}" de la lista?`)) return;
            if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
            imageList = imageList.filter(i => i.id !== id);
            renderImageList();
        }

        function clearAllImages() {
            if (imageList.length === 0) return;
            if (!confirm(`¿Vaciar las ${imageList.length} foto(s) cargadas?`)) return;
            imageList.forEach(item => {
                if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
            });
            imageList = [];
            renderImageList();
        }

        async function downloadAllAsZip() {
            if (imageList.length === 0) return;

            const btn = document.getElementById('downloadZipBtn');
            const originalText = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generando ZIP...';

            try {
                const zip = new JSZip();
                const prefix = document.getElementById('imgPrefix').value.trim();
                const format = document.getElementById('imgFormat').value;
                const ext = getFileExtension(format);

                imageList.forEach((item, index) => {
                    if (item.processedBlob) {
                        const seq = String(index + 1).padStart(2, '0');
                        const fileName = `${prefix}${seq}${ext}`;
                        zip.file(fileName, item.processedBlob);
                    }
                });

                const zipContent = await zip.generateAsync({ type: 'blob' });
                const url = URL.createObjectURL(zipContent);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${prefix}fotos_optimizadas.zip`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            } catch (err) {
                console.error(err);
                showToast('Error al generar el archivo ZIP');
            } finally {
                btn.disabled = false;
                btn.innerHTML = originalText;
            }
        }

        function updateImageCaption(id, val) {
            const item = imageList.find(i => i.id === id);
            if (item) item.caption = val;
        }

        function moveImageOrder(index, dir) {
            const newIdx = index + dir;
            if (newIdx >= 0 && newIdx < imageList.length) {
                const tmp = imageList[index];
                imageList[index] = imageList[newIdx];
                imageList[newIdx] = tmp;
                renderImageList();
            }
        }

        function blobToBase64Pure(blob) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const res = String(reader.result || '');
                    const idx = res.indexOf(',');
                    resolve(idx !== -1 ? res.slice(idx + 1) : res);
                };
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
        }

        function buildDocxInlinePictureXml(rId, cxEmu, cyEmu, picId) {
            const uniqueDocPrId = Math.max(1, parseInt(picId, 10) || 1);
            return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="40" w:after="60"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cxEmu}" cy="${cyEmu}"/><wp:docPr id="${uniqueDocPrId}" name="Foto ${uniqueDocPrId}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${uniqueDocPrId}" name="Foto ${uniqueDocPrId}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cxEmu}" cy="${cyEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
        }

        function syncDefaultPhotosPerPageFromCols() {
            const cols = parseInt(document.getElementById('imgAnnexCols')?.value || '2', 10);
            const perPageSel = document.getElementById('imgAnnexPhotosPerPage');
            if (!perPageSel) return;
            const recommended = cols === 1 ? '2' : (cols === 2 ? '6' : (cols === 3 ? '9' : '12'));
            perPageSel.value = recommended;
        }

        async function exportImagesToWordAnnex() {
            const validItems = imageList.filter(i => i.processedBlob);
            if (validItems.length === 0) {
                showToast('Añade al menos una imagen antes de generar el informe');
                return;
            }

            const btn = document.getElementById('downloadPhotoAnnexDocxBtn');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Maquetando Word...';

            try {
                const zip = new JSZip();
                const prefix = document.getElementById('imgPrefix').value.trim();
                const format = document.getElementById('imgFormat').value;
                const ext = getFileExtension(format);
                const cleanExt = ext.replace('.', '') || 'jpg';
                const annexTitle = (document.getElementById('imgAnnexTitle')?.value || 'ANEXO FOTOGRÁFICO').trim();
                const annexSubtitle = (document.getElementById('imgAnnexSubtitle')?.value || '').trim();
                const todayStr = new Date().toLocaleDateString('es-ES');

                const numCols = Math.max(1, Math.min(4, parseInt(document.getElementById('imgAnnexCols')?.value || '2', 10) || 2));
                const rawPerPage = parseInt(document.getElementById('imgAnnexPhotosPerPage')?.value || '6', 10);
                const photosPerPage = rawPerPage > 0 ? rawPerPage : 6;
                const rowsPerPage = Math.max(1, Math.ceil(photosPerPage / numCols));

                let docBodyXml = '';
                let relsXml = `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
                let relCounter = 2;
                let picCounter = 1;

                // Cabecera corporativa Sol i Vent Paisajes S.L.
                docBodyXml += buildDocxParagraphXml('SOL I VENT PAISAJES S.L.', {
                    fontSize: 10,
                    bold: true,
                    color: '15803D',
                    align: 'right',
                    spaceBefore: 0,
                    spaceAfter: 30
                });

                docBodyXml += buildDocxParagraphXml(annexTitle, {
                    fontSize: 14,
                    bold: true,
                    color: '1E3A8A',
                    align: 'left',
                    spaceBefore: 20,
                    spaceAfter: annexSubtitle ? 30 : 100
                });

                if (annexSubtitle) {
                    docBodyXml += buildDocxParagraphXml(`${annexSubtitle}  ·  Fecha: ${todayStr}`, {
                        fontSize: 9.5,
                        italic: true,
                        color: '4B5563',
                        align: 'left',
                        spaceBefore: 0,
                        spaceAfter: 110
                    });
                }

                // Cálculo dinámico de dimensiones por celda según columnas y filas por página A4
                // Ancho útil A4: 9638 dxa (~17.0 cm = 6.120.000 EMU). Alto útil A4: ~14.800 dxa (~26.1 cm = 9.396.000 EMU)
                const totalTableTwips = 9638;
                const colTwips = Math.floor(totalTableTwips / numCols);
                const cellWidthEmu = Math.floor((6120000 / numCols) * 0.90);

                // En la primera página descontamos ~1.250.000 EMU por el título; en páginas siguientes ~300.000 EMU
                const usablePageHeightEmuFirst = 7850000;
                const usablePageHeightEmuNext = 8800000;
                const captionAndPaddingEmu = 440000; // espacio reservado para pie de foto y márgenes internos de celda

                const maxImgHeightFirstPage = Math.max(850000, Math.floor((usablePageHeightEmuFirst / rowsPerPage) - captionAndPaddingEmu));
                const maxImgHeightNextPages = Math.max(850000, Math.floor((usablePageHeightEmuNext / rowsPerPage) - captionAndPaddingEmu));

                // Dividir las fotos en páginas exactas de `photosPerPage` elementos
                const pagesChunks = [];
                for (let p = 0; p < validItems.length; p += photosPerPage) {
                    pagesChunks.push(validItems.slice(p, p + photosPerPage));
                }

                let globalPhotoIdx = 0;

                for (let pageIdx = 0; pageIdx < pagesChunks.length; pageIdx++) {
                    const pageItems = pagesChunks[pageIdx];
                    const maxImgHeightEmu = pageIdx === 0 ? maxImgHeightFirstPage : maxImgHeightNextPages;
                    const captionFontSize = numCols >= 3 ? 8 : 9;

                    let gridColsXml = '';
                    for (let c = 0; c < numCols; c++) {
                        gridColsXml += `<w:gridCol w:w="${colTwips}"/>`;
                    }

                    let trsXml = '';
                    for (let i = 0; i < pageItems.length; i += numCols) {
                        let rowTcsXml = '';
                        for (let c = 0; c < numCols; c++) {
                            const item = pageItems[i + c];
                            if (item) {
                                const seq = String(globalPhotoIdx + 1).padStart(2, '0');
                                const photoCode = `${prefix}${seq}`;
                                const captionText = (item.caption && item.caption.trim())
                                    ? `Foto ${seq}: ${item.caption.trim()}`
                                    : `Foto ${seq} (${photoCode})`;

                                const rId = `rId${relCounter++}`;
                                const mediaPath = `media/photo_${seq}.${cleanExt}`;
                                const b64 = await blobToBase64Pure(item.processedBlob);
                                zip.file(`word/${mediaPath}`, b64, { base64: true });
                                relsXml += `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${mediaPath}"/>`;

                                const w = Math.max(1, item.processedWidth || 800);
                                const h = Math.max(1, item.processedHeight || 600);
                                const scaleEmu = Math.min(cellWidthEmu / (w * 9525), maxImgHeightEmu / (h * 9525));
                                const cxEmu = Math.round(w * 9525 * scaleEmu);
                                const cyEmu = Math.round(h * 9525 * scaleEmu);

                                const currentPicId = globalPhotoIdx + 1;
                                const picXml = buildDocxInlinePictureXml(rId, cxEmu, cyEmu, currentPicId);
                                const capXml = buildDocxParagraphXml(captionText, {
                                    fontSize: captionFontSize,
                                    bold: true,
                                    color: '1F2937',
                                    align: 'center',
                                    spaceBefore: 15,
                                    spaceAfter: 30
                                });

                                rowTcsXml += `<w:tc><w:tcPr><w:tcW w:w="${colTwips}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/><w:vAlign w:val="center"/></w:tcPr>${picXml}${capXml}</w:tc>`;
                                globalPhotoIdx++;
                            } else {
                                rowTcsXml += `<w:tc><w:tcPr><w:tcW w:w="${colTwips}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/></w:tcPr>${buildDocxParagraphXml('', { spaceAfter: 15 })}</w:tc>`;
                            }
                        }
                        trsXml += `<w:tr><w:trPr><w:cantSplit/></w:trPr>${rowTcsXml}</w:tr>`;
                    }

                    docBodyXml += `<w:tbl><w:tblPr><w:tblW w:w="${totalTableTwips}" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/></w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${gridColsXml}</w:tblGrid>${trsXml}</w:tbl>`;

                    if (pageIdx < pagesChunks.length - 1) {
                        docBodyXml += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
                    }
                }

                const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${docBodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="950" w:right="1134" w:bottom="950" w:left="1134" w:header="550" w:footer="550" w:gutter="0"/>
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
  <Default Extension="webp" ContentType="image/webp"/>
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
                const safePrefix = (prefix || 'Anexo_Fotografico_').replace(/[^a-zA-Z0-9_-]/g, '_');
                a.download = `${safePrefix}Informe_${new Date().toISOString().slice(0, 10)}.docx`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(a.href);
                showToast(`¡Anexo en Word (${numCols} col., ${photosPerPage} fotos/pág.) descargado!`);
            } catch (err) {
                console.error(err);
                showToast('Error al generar el Anexo Fotográfico en Word');
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }
