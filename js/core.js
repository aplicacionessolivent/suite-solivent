pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';

        // --- MODO OSCURO ---
        const themeToggleBtn = document.getElementById('themeToggleBtn');
        themeToggleBtn.addEventListener('click', () => {
            document.documentElement.classList.toggle('dark');
        });

        (function installStorageQuotaGuard() {
            const origSetItem = Storage.prototype.setItem;
            let quotaWarned = false;
            Storage.prototype.setItem = function(key, value) {
                try {
                    return origSetItem.call(this, key, value);
                } catch (err) {
                    if (err && (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014)) {
                        if (!quotaWarned) {
                            quotaWarned = true;
                            suiteAlert('AVISO DE ALMACENAMIENTO LLENO: El navegador ha alcanzado el límite local (~5 MB). Descarga una Copia General de seguridad y limpia registros antiguos del historial.');
                        }
                    }
                    throw err;
                }
            };
        })();

        function showToast(msg) {
            const toast = document.getElementById('toastNotification');
            document.getElementById('toastText').innerText = msg;
            toast.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-2');
            toast.classList.add('opacity-100', 'translate-y-0');
            setTimeout(() => {
                toast.classList.remove('opacity-100', 'translate-y-0');
                toast.classList.add('opacity-0', 'pointer-events-none', 'translate-y-2');
            }, 2500);
        }

        async function printPdfBytesDirectly(pdfBytes, fallbackTitle = 'Documento_Impresion.pdf') {
            try {
                const rawCopy = pdfBytes instanceof Uint8Array ? pdfBytes.slice(0) : new Uint8Array(pdfBytes);
                const loadingTask = pdfjsLib.getDocument({ data: rawCopy });
                const pdfDoc = await loadingTask.promise;
                const totalPages = pdfDoc.numPages || 0;
                if (!totalPages) throw new Error('PDF sin páginas');

                const pageDataUrls = [];
                for (let p = 1; p <= totalPages; p++) {
                    const page = await pdfDoc.getPage(p);
                    const viewport = page.getViewport({ scale: 2.2 });
                    const canvas = document.createElement('canvas');
                    canvas.width = Math.round(viewport.width);
                    canvas.height = Math.round(viewport.height);
                    const ctx = canvas.getContext('2d', { alpha: false });
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    await page.render({ canvasContext: ctx, viewport }).promise;
                    pageDataUrls.push({
                        src: canvas.toDataURL('image/png'),
                        landscape: viewport.width > viewport.height
                    });
                }

                const prevFrame = document.getElementById('soliventDirectPdfPrintFrame');
                if (prevFrame) {
                    try { prevFrame.remove(); } catch (e) {}
                }

                const iframe = document.createElement('iframe');
                iframe.id = 'soliventDirectPdfPrintFrame';
                iframe.style.position = 'fixed';
                iframe.style.right = '0';
                iframe.style.bottom = '0';
                iframe.style.width = '0';
                iframe.style.height = '0';
                iframe.style.border = '0';
                document.body.appendChild(iframe);

                const imgsHtml = pageDataUrls.map((pg, idx) =>
                    `<div class="print-page" style="${idx < pageDataUrls.length - 1 ? 'page-break-after: always;' : ''}"><img src="${pg.src}" /></div>`
                ).join('');

                const doc = iframe.contentWindow.document;
                doc.open();
                doc.write(`<!DOCTYPE html><html><head><title>${escapeHtml(fallbackTitle)}</title><style>
                    @page { size: auto; margin: 0; }
                    html, body { margin: 0; padding: 0; background: #ffffff; }
                    .print-page { width: 100%; margin: 0; padding: 0; text-align: center; }
                    .print-page img { width: 100%; height: auto; display: block; margin: 0 auto; }
                </style></head><body>${imgsHtml}</body></html>`);
                doc.close();

                setTimeout(() => {
                    try {
                        iframe.contentWindow.focus();
                        iframe.contentWindow.print();
                    } catch (e) {
                        console.error(e);
                        showToast('No se pudo abrir el cuadro de impresión. Usa Guardar como PDF.');
                    }
                    setTimeout(() => {
                        try { iframe.remove(); } catch (e) {}
                    }, 120000);
                }, 250);
            } catch (err) {
                console.error('Error al preparar impresión directa:', err);
                showToast('Error al preparar la impresión. Usa Guardar como PDF.');
            }
        }

        // --- NAVEGACIÓN ENTRE SECCIONES Y HUB DE INICIO ---
        const MODULE_CONFIG = [
            { key: 'mail', label: 'Correo Corporativo', icon: 'fa-solid fa-envelope', sectionId: 'sectionMail' },
            { key: 'contacts', label: 'Agenda de Contactos', icon: 'fa-solid fa-address-book', sectionId: 'sectionContacts' },
            { key: 'platforms', label: 'Acceso a Plataformas', icon: 'fa-solid fa-key', sectionId: 'sectionPlatforms' },
            { key: 'convert', label: 'Convertir a Albarán', icon: 'fa-solid fa-file-invoice', sectionId: 'sectionConvert' },
            { key: 'merge', label: 'PDF', icon: 'fa-solid fa-file-pdf', sectionId: 'sectionMerge' },
            { key: 'images', label: 'Optimizar Fotos', icon: 'fa-solid fa-images', sectionId: 'sectionImages' },
            { key: 'labels', label: 'Posicionador de Etiquetas', icon: 'fa-solid fa-layer-group', sectionId: 'sectionLabels' },
            { key: 'notes', label: 'Notas, Avisos y Calendario', icon: 'fa-solid fa-calendar-check', sectionId: 'sectionNotes' },
            { key: 'arbor', label: 'Reparaciones de ArborSystems', icon: 'fa-solid fa-syringe', sectionId: 'sectionArbor' },
            { key: 'maquinaria', label: 'Maquinaria y Vehículos', icon: 'fa-solid fa-tractor', sectionId: 'sectionMaquinaria' },
            { key: 'mantenimiento', label: 'Control de Horas Mantenimiento', icon: 'fa-solid fa-tree', sectionId: 'sectionMantenimiento' },
            { key: 'proyectos', label: 'Gestión de Proyectos', icon: 'fa-solid fa-diagram-project', sectionId: 'sectionProyectos' },
            { key: 'facturas_compra', label: 'Facturas de Compra', icon: 'fa-solid fa-file-invoice-dollar', sectionId: 'sectionFacturasCompra' },
            { key: 'planificacion', label: 'Planificación Semanal de Cuadrillas', icon: 'fa-solid fa-users-gear', sectionId: 'sectionPlanificacion' }
        ];

        let activeTabKey = 'home';

        
        // --- DEFINICIÓN Y REORDENACIÓN DE MÓDULOS DE INICIO (DRAG & DROP) ---
        const HOME_MODULES_DEFAULT = [
            { key: 'mail', label: 'Correo Corporativo', sub: 'Bandeja espejo Google Workspace', icon: 'fa-solid fa-envelope' },
            { key: 'contacts', label: 'Agenda Contactos', sub: 'Clientes y proveedores', icon: 'fa-solid fa-address-book' },
            { key: 'platforms', label: 'Acceso Plataformas', sub: 'Contraseñas y enlaces', icon: 'fa-solid fa-key' },
            { key: 'convert', label: 'Convertir a Albarán', sub: 'Presupuestos a albaranes', icon: 'fa-solid fa-file-invoice' },
            { key: 'merge', label: 'PDF', sub: 'Unir, optimizar y exportar documentos', icon: 'fa-solid fa-file-pdf' },
            { key: 'images', label: 'Optimizar Fotos', sub: 'Redimensionar y empaquetar', icon: 'fa-solid fa-images' },
            { key: 'labels', label: 'Etiquetas A4', sub: 'Plantillas SEUR y GLS/MRW', icon: 'fa-solid fa-layer-group' },
            { key: 'notes', label: 'Notas y Avisos', sub: 'Calendario y alertas activas', icon: 'fa-solid fa-calendar-check' },
            { key: 'arbor', label: 'Reparaciones ArborSystems', sub: 'Partes de taller y catálogo de piezas', icon: 'fa-solid fa-syringe' },
            { key: 'maquinaria', label: 'Maquinaria y Vehículos', sub: 'Incidencias, inventario y vencimientos', icon: 'fa-solid fa-tractor' },
            { key: 'mantenimiento', label: 'Control Horas Mantenimiento', sub: 'Bolsa de horas, tarifas P1-P4 y partes', icon: 'fa-solid fa-tree' },
            { key: 'proyectos', label: 'Gestión de Proyectos', sub: 'Obras, licitaciones, histórico y docs', icon: 'fa-solid fa-diagram-project' },
            { key: 'facturas_compra', label: 'Facturas de Compra', sub: 'Registro, carpeta servidor y visor PDF', icon: 'fa-solid fa-file-invoice-dollar' },
            { key: 'planificacion', label: 'Planificación de Cuadrillas', sub: 'Turnos, personal, alertas e imprevistos', icon: 'fa-solid fa-users-gear' },
            { key: 'quick_messages', label: 'Mensajes Rápidos', sub: 'Plantillas de Correo y WhatsApp', icon: 'fa-solid fa-comment-dots' }
        ];

        let draggedHomeKey = null;
        let justDraggedHome = false;

        function getHomeModuleCustomTexts() {
            try {
                const raw = localStorage.getItem('solivent_home_module_texts');
                return raw ? JSON.parse(raw) : {};
            } catch (e) {
                return {};
            }
        }

        function saveHomeModuleCustomTexts(mapObj) {
            localStorage.setItem('solivent_home_module_texts', JSON.stringify(mapObj));
        }

        function getHomeModulesOrder() {
            const customTexts = getHomeModuleCustomTexts();
            const customLinks = (typeof getHomeCustomItems === 'function' ? getHomeCustomItems() : []);
            const withCustom = [...HOME_MODULES_DEFAULT, ...customLinks].map(m => {
                const c = customTexts[m.key];
                return c ? { ...m, label: c.label || m.label, sub: (c.sub !== undefined ? c.sub : m.sub), color: c.color || m.color || 'default' } : { ...m, color: m.color || 'default' };
            });

            const saved = localStorage.getItem('solivent_home_order');
            if (!saved) return withCustom;
            try {
                const orderKeys = JSON.parse(saved);
                const map = new Map(withCustom.map(m => [m.key, m]));
                const ordered = [];
                orderKeys.forEach(k => {
                    if (k === 'partes') {
                        ['arbor', 'maquinaria'].forEach(nk => {
                            if (map.has(nk)) { ordered.push(map.get(nk)); map.delete(nk); }
                        });
                    } else if (map.has(k)) {
                        ordered.push(map.get(k));
                        map.delete(k);
                    }
                });
                map.forEach(v => ordered.push(v));
                return ordered;
            } catch (e) {
                return withCustom;
            }
        }

        function saveHomeModulesOrder(modules) {
            const keys = modules.map(m => m.key);
            localStorage.setItem('solivent_home_order', JSON.stringify(keys));
            renderHomeModules();
        }

        function openModuleInNewTab(tabKey) {
            const url = new URL(window.location.href);
            url.searchParams.set('tab', tabKey);
            window.open(url.toString(), '_blank', 'noopener');
        }

        const HOME_CARD_COLOR_THEMES = {
            default: {
                label: 'Neutro',
                swatch: 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-500',
                card: 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-brand-500',
                icon: 'bg-blue-50 dark:bg-gray-700 text-brand-600 dark:text-brand-400',
                sub: 'text-gray-400 dark:text-gray-400'
            },
            slate: {
                label: 'Pizarra',
                swatch: 'bg-slate-300 dark:bg-slate-600 border-slate-400',
                card: 'bg-slate-50/90 dark:bg-slate-900/50 border-slate-300 dark:border-slate-700 hover:border-slate-500',
                icon: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
                sub: 'text-slate-600/80 dark:text-slate-400'
            },
            zinc: {
                label: 'Grafito',
                swatch: 'bg-zinc-300 dark:bg-zinc-600 border-zinc-400',
                card: 'bg-zinc-50/90 dark:bg-zinc-900/50 border-zinc-300 dark:border-zinc-700 hover:border-zinc-500',
                icon: 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300',
                sub: 'text-zinc-600/80 dark:text-zinc-400'
            },
            stone: {
                label: 'Piedra',
                swatch: 'bg-stone-300 dark:bg-stone-600 border-stone-400',
                card: 'bg-stone-50/90 dark:bg-stone-900/50 border-stone-300 dark:border-stone-700 hover:border-stone-500',
                icon: 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300',
                sub: 'text-stone-600/80 dark:text-stone-400'
            },
            red: {
                label: 'Rojo',
                swatch: 'bg-red-200 dark:bg-red-700 border-red-400',
                card: 'bg-red-50/90 dark:bg-red-950/40 border-red-200 dark:border-red-800 hover:border-red-500',
                icon: 'bg-red-100 dark:bg-red-900/70 text-red-700 dark:text-red-300',
                sub: 'text-red-700/75 dark:text-red-300/80'
            },
            rose: {
                label: 'Coral',
                swatch: 'bg-rose-200 dark:bg-rose-700 border-rose-400',
                card: 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 hover:border-rose-500',
                icon: 'bg-rose-100 dark:bg-rose-900/70 text-rose-700 dark:text-rose-300',
                sub: 'text-rose-700/75 dark:text-rose-300/80'
            },
            pink: {
                label: 'Rosa',
                swatch: 'bg-pink-200 dark:bg-pink-700 border-pink-400',
                card: 'bg-pink-50/90 dark:bg-pink-950/40 border-pink-200 dark:border-pink-800 hover:border-pink-500',
                icon: 'bg-pink-100 dark:bg-pink-900/70 text-pink-700 dark:text-pink-300',
                sub: 'text-pink-700/75 dark:text-pink-300/80'
            },
            fuchsia: {
                label: 'Fucsia',
                swatch: 'bg-fuchsia-200 dark:bg-fuchsia-700 border-fuchsia-400',
                card: 'bg-fuchsia-50/90 dark:bg-fuchsia-950/40 border-fuchsia-200 dark:border-fuchsia-800 hover:border-fuchsia-500',
                icon: 'bg-fuchsia-100 dark:bg-fuchsia-900/70 text-fuchsia-700 dark:text-fuchsia-300',
                sub: 'text-fuchsia-700/75 dark:text-fuchsia-300/80'
            },
            purple: {
                label: 'Morado',
                swatch: 'bg-purple-200 dark:bg-purple-700 border-purple-400',
                card: 'bg-purple-50/90 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800 hover:border-purple-500',
                icon: 'bg-purple-100 dark:bg-purple-900/70 text-purple-700 dark:text-purple-300',
                sub: 'text-purple-700/75 dark:text-purple-300/80'
            },
            violet: {
                label: 'Violeta',
                swatch: 'bg-violet-200 dark:bg-violet-700 border-violet-400',
                card: 'bg-violet-50/90 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800 hover:border-violet-500',
                icon: 'bg-violet-100 dark:bg-violet-900/70 text-violet-700 dark:text-violet-300',
                sub: 'text-violet-700/75 dark:text-violet-300/80'
            },
            indigo: {
                label: 'Índigo',
                swatch: 'bg-indigo-200 dark:bg-indigo-700 border-indigo-400',
                card: 'bg-indigo-50/90 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 hover:border-indigo-500',
                icon: 'bg-indigo-100 dark:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300',
                sub: 'text-indigo-700/75 dark:text-indigo-300/80'
            },
            blue: {
                label: 'Azul',
                swatch: 'bg-blue-200 dark:bg-blue-700 border-blue-400',
                card: 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 hover:border-blue-500',
                icon: 'bg-blue-100 dark:bg-blue-900/70 text-blue-700 dark:text-blue-300',
                sub: 'text-blue-700/75 dark:text-blue-300/80'
            },
            sky: {
                label: 'Celeste',
                swatch: 'bg-sky-200 dark:bg-sky-700 border-sky-400',
                card: 'bg-sky-50/90 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 hover:border-sky-500',
                icon: 'bg-sky-100 dark:bg-sky-900/70 text-sky-700 dark:text-sky-300',
                sub: 'text-sky-700/75 dark:text-sky-300/80'
            },
            cyan: {
                label: 'Cian',
                swatch: 'bg-cyan-200 dark:bg-cyan-700 border-cyan-400',
                card: 'bg-cyan-50/90 dark:bg-cyan-950/40 border-cyan-200 dark:border-cyan-800 hover:border-cyan-500',
                icon: 'bg-cyan-100 dark:bg-cyan-900/70 text-cyan-700 dark:text-cyan-300',
                sub: 'text-cyan-800/75 dark:text-cyan-300/80'
            },
            teal: {
                label: 'Turquesa',
                swatch: 'bg-teal-200 dark:bg-teal-700 border-teal-400',
                card: 'bg-teal-50/90 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 hover:border-teal-500',
                icon: 'bg-teal-100 dark:bg-teal-900/70 text-teal-700 dark:text-teal-300',
                sub: 'text-teal-700/75 dark:text-teal-300/80'
            },
            emerald: {
                label: 'Esmeralda',
                swatch: 'bg-emerald-200 dark:bg-emerald-700 border-emerald-400',
                card: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 hover:border-emerald-500',
                icon: 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300',
                sub: 'text-emerald-700/75 dark:text-emerald-300/80'
            },
            green: {
                label: 'Verde',
                swatch: 'bg-green-200 dark:bg-green-700 border-green-400',
                card: 'bg-green-50/90 dark:bg-green-950/40 border-green-200 dark:border-green-800 hover:border-green-500',
                icon: 'bg-green-100 dark:bg-green-900/70 text-green-700 dark:text-green-300',
                sub: 'text-green-700/75 dark:text-green-300/80'
            },
            lime: {
                label: 'Lima',
                swatch: 'bg-lime-200 dark:bg-lime-700 border-lime-400',
                card: 'bg-lime-50/90 dark:bg-lime-950/40 border-lime-200 dark:border-lime-800 hover:border-lime-500',
                icon: 'bg-lime-100 dark:bg-lime-900/70 text-lime-700 dark:text-lime-300',
                sub: 'text-lime-700/75 dark:text-lime-300/80'
            },
            yellow: {
                label: 'Amarillo',
                swatch: 'bg-yellow-200 dark:bg-yellow-600 border-yellow-400',
                card: 'bg-yellow-50/90 dark:bg-yellow-950/40 border-yellow-300 dark:border-yellow-700 hover:border-yellow-500',
                icon: 'bg-yellow-100 dark:bg-yellow-900/70 text-yellow-800 dark:text-yellow-200',
                sub: 'text-yellow-800/75 dark:text-yellow-300/80'
            },
            amber: {
                label: 'Ámbar',
                swatch: 'bg-amber-200 dark:bg-amber-700 border-amber-400',
                card: 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 hover:border-amber-500',
                icon: 'bg-amber-100 dark:bg-amber-900/70 text-amber-700 dark:text-amber-300',
                sub: 'text-amber-800/75 dark:text-amber-300/80'
            },
            orange: {
                label: 'Naranja',
                swatch: 'bg-orange-200 dark:bg-orange-700 border-orange-400',
                card: 'bg-orange-50/90 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800 hover:border-orange-500',
                icon: 'bg-orange-100 dark:bg-orange-900/70 text-orange-700 dark:text-orange-300',
                sub: 'text-orange-800/75 dark:text-orange-300/80'
            },
            bronze: {
                label: 'Bronce',
                swatch: 'bg-amber-300 dark:bg-amber-800 border-amber-600',
                card: 'bg-amber-100/70 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 hover:border-amber-600',
                icon: 'bg-amber-200/80 dark:bg-amber-900/80 text-amber-900 dark:text-amber-200',
                sub: 'text-amber-900/75 dark:text-amber-300/80'
            }
        };

        function getHomeCardTheme(colorKey) {
            return HOME_CARD_COLOR_THEMES[colorKey] || HOME_CARD_COLOR_THEMES.default;
        }

        function renderHomeModules() {
            const container = document.getElementById('homeModulesGrid');
            if (!container) return;

            const density = (typeof getHomeGridDensity === 'function') ? getHomeGridDensity() : 'normal';
            if (typeof updateHomeDensityButtonsUI === 'function') updateHomeDensityButtonsUI(density);

            container.className = density === 'mini'
                ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5'
                : (density === 'compact'
                    ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3'
                    : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4');

            const cardPadCls = density === 'mini' ? 'p-3 gap-2.5' : (density === 'compact' ? 'p-3.5 gap-3' : 'p-5 gap-3.5');
            const iconSizeCls = density === 'mini' ? 'w-8 h-8 text-sm' : (density === 'compact' ? 'w-9 h-9 text-base' : 'w-11 h-11 text-xl');
            const titleSizeCls = density === 'mini' ? 'text-xs' : (density === 'compact' ? 'text-sm' : 'text-base');

            const favSet = new Set(typeof getHomeFavorites === 'function' ? getHomeFavorites() : []);
            const modules = getHomeModulesOrder().filter(m => m.isCustom || ((typeof isModuleAllowedForActiveUser === 'function') ? isModuleAllowedForActiveUser(m.key) : true));
            modules.sort((a, b) => {
                if (a.type === 'separator' || b.type === 'separator') return 0;
                const fa = favSet.has(a.key) ? 1 : 0;
                const fb = favSet.has(b.key) ? 1 : 0;
                return fb - fa;
            });
            container.innerHTML = modules.map(m => {
                const theme = getHomeCardTheme(m.color);
                const isCustomFolder = m.isCustom && m.type === 'folder';
                const isCustomLink = m.isCustom && m.type !== 'folder';
                const childCount = isCustomFolder && Array.isArray(m.children) ? m.children.length : 0;
                if (m.type === 'separator') {
                    return `
                    <div draggable="true" data-key="${m.key}" class="home-module-card col-span-full flex items-center gap-3 pt-2 pb-1 px-1 cursor-grab active:cursor-grabbing select-none group">
                        <i class="fa-solid fa-grip-vertical text-gray-300 dark:text-gray-600 text-xs"></i>
                        <span class="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 whitespace-nowrap">${escapeHtml(m.label || 'Sección')}</span>
                        <div class="flex-1 h-px bg-gray-200 dark:bg-gray-700"></div>
                        <button type="button" onclick="event.stopPropagation(); editHomeSectionSeparator('${escapeJs(m.key)}')" class="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 p-1 text-gray-400 hover:text-brand-600 rounded transition text-[10px]" title="Renombrar separador"><i class="fa-solid fa-pen"></i></button>
                        <button type="button" onclick="event.stopPropagation(); deleteHomeCustomItem('${escapeJs(m.key)}')" class="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 rounded transition text-[10px]" title="Eliminar separador"><i class="fa-solid fa-trash-can"></i></button>
                    </div>`;
                }
                const isFav = favSet.has(m.key);
                const editOnclick = m.isCustom
                    ? `openHomeCustomItemModal('${m.type || 'link'}', '${escapeJs(m.key)}')`
                    : `openEditHomeModuleModal('${m.key}')`;
                return `
                <div draggable="true" data-key="${m.key}" onclick="handleHomeModuleClick('${m.key}')" 
                     class="home-module-card group relative ${cardPadCls} h-full ${theme.card} border rounded-2xl shadow-sm hover:shadow-md transition cursor-grab active:cursor-grabbing flex items-center select-none">
                    ${m.key === 'notes' ? '<span id="homeAlertsBadge" class="hidden absolute top-3 right-3 px-2 py-0.5 bg-red-600 text-white font-bold text-xs rounded-full shadow">0</span>' : ''}
                    ${m.key === 'mail' ? '<span id="homeMailUnreadBadge" class="hidden absolute top-3 right-3 px-2 py-0.5 bg-brand-600 text-white font-bold text-xs rounded-full shadow">0</span>' : ''}
                    ${m.key === 'facturas_compra' ? '<span id="homeFacturasPendingBadge" class="hidden absolute top-3 right-3 px-2 py-0.5 bg-amber-600 text-white font-bold text-xs rounded-full shadow">0</span>' : ''}
                    ${m.key === 'mantenimiento' ? (() => {
                        const mAl = typeof mntGetContractAlerts === 'function' ? mntGetContractAlerts() : [];
                        if (!mAl.length) return '';
                        const isCrit = mAl.some(a => a.severity === 'critical');
                        return `<span class="absolute top-3 right-3 px-2 py-0.5 ${isCrit ? 'bg-red-600' : 'bg-amber-500'} text-white font-bold text-[10px] rounded-full shadow" title="${escapeHtml(mAl.map(a => a.contractName + ': ' + a.text).join(' | '))}">${isCrit ? '≥95% Bolsa' : '≥80% Bolsa'}</span>`;
                    })() : ''}
                    ${m.key === 'proyectos' ? (() => {
                        const pAl = typeof getUpcomingProjectDeadlines === 'function' ? getUpcomingProjectDeadlines() : [];
                        if (!pAl.length) return '';
                        const hasOverdue = pAl.some(a => a.severity === 'expired');
                        return `<span class="absolute top-3 right-3 px-2 py-0.5 ${hasOverdue ? 'bg-red-600' : 'bg-indigo-600'} text-white font-bold text-[10px] rounded-full shadow" title="${pAl.length} proyecto(s) con entrega próxima o vencida">${pAl.length} entrega(s)</span>`;
                    })() : ''}
                    <div class="opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 absolute bottom-2 right-2 flex items-center gap-0.5">
                        <button type="button" onclick="event.stopPropagation(); toggleHomeFavorite('${escapeJs(m.key)}')" class="p-1.5 ${isFav ? 'text-amber-500' : 'text-gray-400 hover:text-amber-500'} hover:bg-white/80 dark:hover:bg-gray-700 rounded-lg transition text-xs" title="${isFav ? 'Quitar de Favoritos' : 'Fijar en Favoritos'}">
                            <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-star"></i>
                        </button>
                        <button type="button" onclick="event.stopPropagation(); ${editOnclick}" class="p-1.5 text-gray-500 dark:text-gray-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-white/80 dark:hover:bg-gray-700 rounded-lg transition text-xs" title="Editar tarjeta">
                            <i class="fa-solid fa-pen"></i>
                        </button>
                        ${m.isCustom ? `<button type="button" onclick="event.stopPropagation(); deleteHomeCustomItem('${escapeJs(m.key)}')" class="p-1.5 text-gray-400 hover:text-red-500 hover:bg-white/80 dark:hover:bg-gray-700 rounded-lg transition text-xs" title="Eliminar elemento"><i class="fa-solid fa-trash-can"></i></button>` : ""}<button type="button" onclick="event.stopPropagation(); openModuleInNewTab('${m.key}')" class="${(m.key === 'mail' || m.key === 'quick_messages' || m.isCustom) ? 'hidden' : ''} p-1.5 text-gray-500 dark:text-gray-300 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-white/80 dark:hover:bg-gray-700 rounded-lg transition text-xs" title="Abrir este módulo en una pestaña nueva">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i>
                        </button>
                    </div>
                    <i class="fa-solid fa-grip-vertical text-gray-400/70 dark:text-gray-500 hover:text-gray-600 text-sm flex-shrink-0" title="Arrastra para reordenar"></i>
                    <div class="${iconSizeCls} ${theme.icon} rounded-xl flex items-center justify-center shadow-inner flex-shrink-0">
                        <i class="${m.icon}"></i>
                    </div>
                    <div class="min-w-0 flex-1 pr-4">
                        <h3 class="font-bold text-gray-900 dark:text-white ${titleSizeCls} leading-snug break-words flex items-center gap-1.5">
                            <span>${escapeHtml(m.label)}</span>
                            ${(m.key === 'mail' || isCustomLink) ? '<i class="fa-solid fa-arrow-up-right-from-square text-[10px] text-brand-500 flex-shrink-0" title="Se abre en nueva pestaña"></i>' : ''}${isCustomFolder ? '<i class="fa-solid fa-folder-open text-[10px] text-amber-500 flex-shrink-0" title="Carpeta contenedora"></i>' : ''}
                        </h3>
                        ${density === "mini" ? "" : `<p class="text-xs ${theme.sub} leading-relaxed mt-0.5 break-words">${escapeHtml(isCustomFolder ? ((m.sub ? m.sub + " · " : "") + childCount + " enlace(s)") : m.sub)}</p>`}
                    </div>
                </div>
            `;
            }).join('');

            initHomeModulesDragAndDrop();
            renderHomeAlerts();
            if (typeof updateHomePendingFacturasBanner === 'function') updateHomePendingFacturasBanner();
        }

        function handleHomeModuleClick(key) {
            if (justDraggedHome) return;
            const customItem = (typeof getHomeCustomItems === 'function') ? getHomeCustomItems().find(i => i.key === key) : null;
            if (customItem) {
                if (customItem.type === 'folder') {
                    openHomeFolderViewerModal(customItem.key);
                } else {
                    triggerCustomTargetAction(customItem.url, customItem.label);
                }
                return;
            }
            if (typeof isModuleAllowedForActiveUser === 'function' && !isModuleAllowedForActiveUser(key)) {
                if (typeof showToast === 'function') showToast('No tienes acceso a este módulo con el usuario actual');
                return;
            }
            if (key === 'quick_messages') {
                if (typeof openQuickMessageModal === 'function') openQuickMessageModal();
                return;
            }
            if (key === 'mail') {
                const shared = typeof loadStoredGmailToken === 'function' ? loadStoredGmailToken() : { token: null, expiresAt: 0 };
                if (shared.token && Date.now() < shared.expiresAt) {
                    openModuleInNewTab('mail');
                    return;
                }
                if (localStorage.getItem('solivent_gmail_was_connected') === '1' && typeof connectGoogleMailOAuth === 'function' && window.location.protocol !== 'file:') {
                    connectGoogleMailOAuth(true, () => openModuleInNewTab('mail'), false);
                    return;
                }
                openModuleInNewTab('mail');
                return;
            }
            switchTab(key);
        }

        function initHomeModulesDragAndDrop() {
            const cards = document.querySelectorAll('.home-module-card');
            cards.forEach(card => {
                card.addEventListener('dragstart', (e) => {
                    draggedHomeKey = card.getAttribute('data-key');
                    card.classList.add('dragging');
                    justDraggedHome = true;
                    e.dataTransfer.effectAllowed = 'move';
                });

                card.addEventListener('dragend', () => {
                    card.classList.remove('dragging');
                    cards.forEach(c => c.classList.remove('drag-target'));
                    draggedHomeKey = null;
                    setTimeout(() => { justDraggedHome = false; }, 80);
                });

                card.addEventListener('dragover', (e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (card.getAttribute('data-key') !== draggedHomeKey) {
                        card.classList.add('drag-target');
                    }
                });

                card.addEventListener('dragleave', () => {
                    card.classList.remove('drag-target');
                });

                card.addEventListener('drop', (e) => {
                    e.preventDefault();
                    card.classList.remove('drag-target');
                    const targetKey = card.getAttribute('data-key');
                    if (draggedHomeKey && targetKey && draggedHomeKey !== targetKey) {
                        reorderHomeModules(draggedHomeKey, targetKey);
                    }
                });
            });
        }

        function reorderHomeModules(fromKey, toKey) {
            let modules = getHomeModulesOrder();
            const fromIndex = modules.findIndex(m => m.key === fromKey);
            const toIndex = modules.findIndex(m => m.key === toKey);
            if (fromIndex !== -1 && toIndex !== -1) {
                const [moved] = modules.splice(fromIndex, 1);
                modules.splice(toIndex, 0, moved);
                saveHomeModulesOrder(modules);
                showToast('Orden del menú actualizado');
            }
        }

        // --- CIFRADO AES-GCM NATIVO PARA COPIAS DE SEGURIDAD ---
        async function deriveBackupAesKey(password, saltBytes) {
            const enc = new TextEncoder();
            const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
            return await crypto.subtle.deriveKey(
                { name: 'PBKDF2', salt: saltBytes, iterations: 150000, hash: 'SHA-256' },
                keyMaterial,
                { name: 'AES-GCM', length: 256 },
                false,
                ['encrypt', 'decrypt']
            );
        }

        function bytesToBase64(uint8) {
            let bin = '';
            for (let i = 0; i < uint8.length; i++) bin += String.fromCharCode(uint8[i]);
            return btoa(bin);
        }

        function base64ToBytes(b64) {
            const bin = atob(b64);
            const arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            return arr;
        }

        function generateBackupRecoveryCode() {
            const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            const randBytes = crypto.getRandomValues(new Uint8Array(16));
            let groups = [];
            for (let g = 0; g < 4; g++) {
                let part = '';
                for (let i = 0; i < 4; i++) {
                    part += chars[randBytes[g * 4 + i] % chars.length];
                }
                groups.push(part);
            }
            return 'SLV-' + groups.join('-');
        }

        function normalizeRecoveryCode(code) {
            return String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        }

        async function encryptPayloadWithPassword(plainObject, password, recoveryCode = '', hint = '') {
            // 1. Generar clave maestra aleatoria de datos (DEK) de 256 bits
            const dekBytes = crypto.getRandomValues(new Uint8Array(32));
            const dekKey = await crypto.subtle.importKey('raw', dekBytes, { name: 'AES-GCM' }, false, ['encrypt']);

            // 2. Cifrar el contenido real de la suite con la DEK
            const dataIv = crypto.getRandomValues(new Uint8Array(12));
            const encodedPayload = new TextEncoder().encode(JSON.stringify(plainObject));
            const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: dataIv }, dekKey, encodedPayload);

            // 3. Envolver la DEK con la contraseña del usuario
            const salt = crypto.getRandomValues(new Uint8Array(16));
            const keyIv = crypto.getRandomValues(new Uint8Array(12));
            const pwdKey = await deriveBackupAesKey(password, salt);
            const wrappedDekBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: keyIv }, pwdKey, dekBytes);

            const result = {
                app: 'Solivent_Suite_Herramientas_Encrypted',
                version: 'v37',
                encrypted: true,
                kdf: 'PBKDF2-SHA256-150000',
                cipher: 'AES-256-GCM',
                exportedAt: new Date().toISOString(),
                hint: String(hint || '').trim(),
                salt: bytesToBase64(salt),
                keyIv: bytesToBase64(keyIv),
                wrappedDek: bytesToBase64(new Uint8Array(wrappedDekBuf)),
                iv: bytesToBase64(dataIv),
                ciphertext: bytesToBase64(new Uint8Array(cipherBuf))
            };

            // 4. Si hay código de recuperación, envolver también la DEK con dicho código
            const normRec = normalizeRecoveryCode(recoveryCode);
            if (normRec.length >= 8) {
                const recSalt = crypto.getRandomValues(new Uint8Array(16));
                const recIv = crypto.getRandomValues(new Uint8Array(12));
                const recKey = await deriveBackupAesKey(normRec, recSalt);
                const recWrappedDekBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: recIv }, recKey, dekBytes);
                result.hasRecovery = true;
                result.recSalt = bytesToBase64(recSalt);
                result.recIv = bytesToBase64(recIv);
                result.recWrappedDek = bytesToBase64(new Uint8Array(recWrappedDekBuf));
            }

            return result;
        }

        async function decryptPayloadWithPassword(encryptedObj, secretInput, useRecovery = false) {
            const iv = base64ToBytes(encryptedObj.iv);
            const ciphertext = base64ToBytes(encryptedObj.ciphertext);

            // Compatibilidad con copias cifradas antiguas (v36 sin wrappedDek)
            if (!encryptedObj.wrappedDek) {
                if (useRecovery) throw new Error('Esta copia antigua no tiene código de recuperación.');
                const salt = base64ToBytes(encryptedObj.salt);
                const key = await deriveBackupAesKey(secretInput, salt);
                const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
                return JSON.parse(new TextDecoder().decode(plainBuf));
            }

            let dekBytes;
            if (useRecovery) {
                if (!encryptedObj.hasRecovery || !encryptedObj.recWrappedDek) {
                    throw new Error('Este archivo no dispone de código de recuperación.');
                }
                const normRec = normalizeRecoveryCode(secretInput);
                const recSalt = base64ToBytes(encryptedObj.recSalt);
                const recIv = base64ToBytes(encryptedObj.recIv);
                const recWrappedDek = base64ToBytes(encryptedObj.recWrappedDek);
                const recKey = await deriveBackupAesKey(normRec, recSalt);
                const rawDekBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: recIv }, recKey, recWrappedDek);
                dekBytes = new Uint8Array(rawDekBuf);
            } else {
                const salt = base64ToBytes(encryptedObj.salt);
                const keyIv = base64ToBytes(encryptedObj.keyIv);
                const wrappedDek = base64ToBytes(encryptedObj.wrappedDek);
                const pwdKey = await deriveBackupAesKey(secretInput, salt);
                const rawDekBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: keyIv }, pwdKey, wrappedDek);
                dekBytes = new Uint8Array(rawDekBuf);
            }

            const dekKey = await crypto.subtle.importKey('raw', dekBytes, { name: 'AES-GCM' }, false, ['decrypt']);
            const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, dekKey, ciphertext);
            return JSON.parse(new TextDecoder().decode(plainBuf));
        }

        // --- COPIA DE SEGURIDAD GENERAL, PROGRAMADA Y RESTAURACIÓN COMPLETA ---
        function buildFullSuitePayload(includeSecrets = true) {
            const platformsList = getPlatforms();
            const safePlatforms = includeSecrets
                ? platformsList
                : platformsList.map(p => ({ ...p, pass: '' }));

            return {
                app: 'Solivent_Suite_Herramientas',
                version: 'v37',
                exportedAt: new Date().toISOString(),
                includesSecrets: Boolean(includeSecrets),
                data: {
                    contacts: getContacts(),
                    platforms: safePlatforms,
                    platformGroups: getGroups(),
                    collapsedGroups: getCollapsedGroups(),
                    notes: getNotes(),
                    arborPartes: getArborPartes(),
                    maqPartes: getMaqPartes(),
                    arborPiecesCatalog: getArborPiecesCatalog(),
                    maqCatalog: getMaqCatalog(),
                    mantenimientoState: mntLoadState(),
                    proyectos: getProjectsList(),
                    proyectosDeletedIds: getDeletedProjectIds(),
                    proyectosSeqByYear: getProjectSeqByYear(),
                    proyectosUsers: getPrjUsers(),
                    proyectosDeletedUsersIds: getDeletedPrjUserIds(),
                    proyectosCatalogs: getPrjCatalogs(),
                    facturasCompra: typeof getFacturasCompraList === 'function' ? getFacturasCompraList() : [],
                    facturasCompraDeletedIds: typeof getDeletedFacturasCompraIds === 'function' ? getDeletedFacturasCompraIds() : [],
                    expeditionHistory: getExpeditionHistory(),
                    quickMessages: getQuickMessageTemplates(),
                    internalRecipients: getInternalRecipients(),
                    internalNotifyTemplates: getInternalNotifyTemplates(),
                    internalBatchNotifyTemplates: getInternalBatchNotifyTemplates(),
                    homeModulesOrder: JSON.parse(localStorage.getItem('solivent_home_order') || 'null'),
                    homeModuleTexts: getHomeModuleCustomTexts(),
                    homeCustomItems: (typeof getHomeCustomItems === 'function' ? getHomeCustomItems() : []),
                    homeFavorites: (typeof getHomeFavorites === 'function' ? getHomeFavorites() : []),
                    customAppTitle: localStorage.getItem('solivent_custom_app_title') || '',
                    customMailTitle: localStorage.getItem('solivent_custom_mail_title') || '',
                    geminiApiKey: includeSecrets ? (localStorage.getItem('solivent_gemini_api_key') || '') : '',
                    gmailClientId: localStorage.getItem('solivent_gmail_client_id') || '905848196987-si2ial3ojss3is4cb67uu9d15pj8a0go.apps.googleusercontent.com',
                    suitePermissions: (typeof getSuitePermissionsState === 'function' ? getSuitePermissionsState() : null),
                    suiteAdminPin: localStorage.getItem('solivent_suite_admin_pin_v1') || '',
                    planificacionState: JSON.parse(localStorage.getItem('suite_planificacion_cuadrillas_v2') || 'null')
                }
            };
        }

        function markFullBackupCompleted() {
            localStorage.setItem('solivent_last_full_backup', String(Date.now()));
            const dueBanner = document.getElementById('autoBackupDueBanner');
            if (dueBanner) dueBanner.classList.add('hidden');
            updateAutoBackupUI();
        }

        function downloadBackupJsonFile(payloadToSave, suffix = '', silent = false) {
            const blob = new Blob([JSON.stringify(payloadToSave, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `BACKUP_GENERAL_SUITE_SOLIVENT${suffix}_${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            if (suffix === '_CIFRADA') {
                localStorage.setItem('solivent_last_encrypted_backup', String(Date.now()));
            }
            markFullBackupCompleted();
            if (!silent) {
                showToast(suffix ? 'Copia general cifrada con AES-256 descargada' : 'Copia general descargada (sin secretos en claro)');
            }
        }

        function toggleInputPasswordVisibility(inputId, eyeIconId) {
            const inp = document.getElementById(inputId);
            const eye = document.getElementById(eyeIconId);
            if (!inp) return;
            if (inp.type === 'password') {
                inp.type = 'text';
                if (eye) eye.className = 'fa-solid fa-eye-slash text-brand-600';
            } else {
                inp.type = 'password';
                if (eye) eye.className = 'fa-solid fa-eye';
            }
        }

        function regenerateExportRecoveryKey() {
            const el = document.getElementById('expBackupRecoveryKeyDisplay');
            if (el) el.value = generateBackupRecoveryCode();
        }

        function copyCurrentRecoveryKey() {
            const code = document.getElementById('expBackupRecoveryKeyDisplay')?.value || '';
            if (!code) return;
            if (typeof copyText === 'function') {
                copyText(code, 'Código de recuperación copiado');
            } else if (navigator.clipboard) {
                navigator.clipboard.writeText(code);
                showToast('Código de recuperación copiado');
            }
        }

        function downloadRecoveryKeyTxt() {
            const code = document.getElementById('expBackupRecoveryKeyDisplay')?.value || '';
            const hint = (document.getElementById('expBackupHint')?.value || '').trim();
            if (!code) return;
            const fecha = new Date().toLocaleString('es-ES');
            const text =
                '============================================================\n' +
                '  CÓDIGO DE RECUPERACIÓN - SUITE DE HERRAMIENTAS SOL I VENT\n' +
                '============================================================\n\n' +
                `Fecha de generación : ${fecha}\n` +
                `Código recuperación : ${code}\n` +
                (hint ? `Pista de contraseña : ${hint}\n` : '') +
                '\nINSTRUCCIONES:\n' +
                'Guarda este archivo en un lugar seguro (ej. carpeta compartida del servidor).\n' +
                'Si olvidas la contraseña de tu copia de seguridad cifrada (.json), al importarla\n' +
                'pulsa "¿Olvidaste la contraseña? Usar Código de Recuperación" e introduce este código.\n';
            const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `CLAVE_RECUPERACION_SUITE_${new Date().toISOString().slice(0, 10)}.txt`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Archivo de recuperación .TXT descargado');
        }

        function validateExportBackupPasswords() {
            const p1 = document.getElementById('expBackupPwd1')?.value || '';
            const p2 = document.getElementById('expBackupPwd2')?.value || '';
            const hintEl = document.getElementById('expBackupMatchHint');
            if (!hintEl) return p1.trim().length > 0 && p1 === p2;

            if (!p1 && !p2) {
                hintEl.classList.add('hidden');
                return false;
            }
            hintEl.classList.remove('hidden');
            if (p1 !== p2) {
                hintEl.className = 'text-[11px] font-bold text-red-600 dark:text-red-400 flex items-center gap-1';
                hintEl.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> Las contraseñas no coinciden todavía.';
                return false;
            }
            hintEl.className = 'text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1';
            hintEl.innerHTML = '<i class="fa-solid fa-circle-check"></i> Las contraseñas coinciden correctamente.';
            return true;
        }

        function openExportBackupModal() {
            const modal = document.getElementById('exportBackupModal');
            if (!modal) return;
            const p1 = document.getElementById('expBackupPwd1');
            const p2 = document.getElementById('expBackupPwd2');
            const hint = document.getElementById('expBackupHint');
            const matchHint = document.getElementById('expBackupMatchHint');
            if (p1) { p1.value = ''; p1.type = 'password'; }
            if (p2) { p2.value = ''; p2.type = 'password'; }
            if (hint) hint.value = '';
            if (matchHint) matchHint.classList.add('hidden');
            const eye1 = document.getElementById('expBackupEye1');
            const eye2 = document.getElementById('expBackupEye2');
            if (eye1) eye1.className = 'fa-solid fa-eye';
            if (eye2) eye2.className = 'fa-solid fa-eye';
            regenerateExportRecoveryKey();
            modal.classList.remove('hidden');
            setTimeout(() => { if (p1) p1.focus(); }, 50);
        }

        function closeExportBackupModal() {
            const modal = document.getElementById('exportBackupModal');
            if (modal) modal.classList.add('hidden');
        }

        async function submitEncryptedBackupExport(e) {
            e.preventDefault();
            const p1 = (document.getElementById('expBackupPwd1')?.value || '').trim();
            const p2 = (document.getElementById('expBackupPwd2')?.value || '').trim();
            const hint = (document.getElementById('expBackupHint')?.value || '').trim();
            const recoveryCode = document.getElementById('expBackupRecoveryKeyDisplay')?.value || '';

            if (!p1) {
                showToast('Escribe una contraseña de cifrado');
                return;
            }
            if (p1 !== p2) {
                validateExportBackupPasswords();
                showToast('Las dos contraseñas deben coincidir');
                return;
            }

            const btn = document.getElementById('btnSubmitEncryptedBackup');
            if (btn) btn.disabled = true;
            try {
                const rawPayload = buildFullSuitePayload(true);
                const encryptedPayload = await encryptPayloadWithPassword(rawPayload, p1, recoveryCode, hint);
                closeExportBackupModal();
                downloadBackupJsonFile(encryptedPayload, '_CIFRADA', false);
            } finally {
                if (btn) btn.disabled = false;
            }
        }

        function exportUnencryptedBackupFromModal() {
            const confirmUnencrypted = confirm(
                'ATENCIÓN: Vas a descargar la copia SIN CIFRAR.\n\n' +
                'El archivo resultante NO incluirá las contraseñas de Plataformas ni la API Key de Gemini.\n\n' +
                '¿Deseas continuar y descargar la copia sin contraseñas?'
            );
            if (!confirmUnencrypted) return;
            closeExportBackupModal();
            downloadBackupJsonFile(buildFullSuitePayload(false), '', false);
        }

        async function exportFullSuiteBackup(silent = false) {
            if (!silent && window.crypto && window.crypto.subtle && document.getElementById('exportBackupModal')) {
                openExportBackupModal();
                return;
            }
            // En copias automáticas en segundo plano no se exportan secretos en claro
            const payloadToSave = buildFullSuitePayload(false);
            downloadBackupJsonFile(payloadToSave, '', silent);
        }

        // --- PROGRAMADOR DE COPIAS DE SEGURIDAD ---
        let autoBackupDirHandle = null;
        let autoBackupSupervisorTimer = null;
        let autoBackupPostponedUntil = 0;

        function getAutoBackupConfig() {
            try {
                const raw = localStorage.getItem('solivent_autobackup_cfg');
                if (raw) return JSON.parse(raw);
            } catch (e) {}
            return {
                enabled: false,
                frequency: 'weekly',
                time: '14:00',
                mode: 'auto_download'
            };
        }

        function getFrequencyIntervalMs(freq) {
            switch (freq) {
                case 'daily': return 24 * 60 * 60 * 1000;
                case 'every3days': return 3 * 24 * 60 * 60 * 1000;
                case 'monthly': return 30 * 24 * 60 * 60 * 1000;
                case 'weekly':
                default: return 7 * 24 * 60 * 60 * 1000;
            }
        }

        function getFrequencyLabel(freq) {
            switch (freq) {
                case 'daily': return 'Diaria';
                case 'every3days': return 'Cada 3 días';
                case 'monthly': return 'Mensual';
                case 'weekly':
                default: return 'Semanal';
            }
        }

        function computeNextBackupTimestamp(cfg, lastTs) {
            if (!cfg.enabled) return null;
            const interval = getFrequencyIntervalMs(cfg.frequency);
            const [hh, mm] = (cfg.time || '14:00').split(':').map(n => parseInt(n, 10) || 0);

            if (!lastTs) {
                const now = new Date();
                const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
                return target.getTime();
            }

            const base = new Date(lastTs + interval);
            base.setHours(hh, mm, 0, 0);
            if (base.getTime() <= lastTs) {
                base.setDate(base.getDate() + 1);
            }
            return base.getTime();
        }

        async function saveDirHandleToIDB(handle) {
            try {
                const db = await openPartesDB();
                const tx = db.transaction('files', 'readwrite');
                tx.objectStore('files').put({ key: 'autobackup_dir_handle', handle });
            } catch (e) {}
        }

        async function loadDirHandleFromIDB() {
            try {
                const db = await openPartesDB();
                return new Promise(resolve => {
                    const tx = db.transaction('files', 'readonly');
                    const req = tx.objectStore('files').get('autobackup_dir_handle');
                    req.onsuccess = () => resolve(req.result ? req.result.handle : null);
                    req.onerror = () => resolve(null);
                });
            } catch (e) {
                return null;
            }
        }

        async function pickAutoBackupDirectory() {
            if (!window.showDirectoryPicker) {
                suiteAlert('Tu navegador no permite fijar una carpeta directa. La copia se guardará automáticamente en tu carpeta habitual de Descargas.');
                return;
            }
            try {
                const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
                if (handle) {
                    autoBackupDirHandle = handle;
                    await saveDirHandleToIDB(handle);
                    updateAutoBackupModalFolderText();
                    showToast(`Carpeta "${handle.name}" vinculada`);
                }
            } catch (e) {
                if (e.name !== 'AbortError') {
                    console.warn(e);
                }
            }
        }

        function updateAutoBackupModalFolderText() {
            const el = document.getElementById('autoBackupFolderName');
            if (!el) return;
            if (!window.showDirectoryPicker) {
                el.innerText = 'Se guardará automáticamente en la carpeta de Descargas de tu navegador.';
                return;
            }
            if (autoBackupDirHandle) {
                el.innerHTML = `Carpeta vinculada: <strong>${escapeHtml(autoBackupDirHandle.name)}</strong> (guardado directo sin diálogo).`;
            } else {
                el.innerText = 'Sin carpeta fija (se usará la carpeta de Descargas del navegador).';
            }
        }

        function openAutoBackupModal() {
            const cfg = getAutoBackupConfig();
            document.getElementById('autoBackupEnabled').checked = Boolean(cfg.enabled);
            document.getElementById('autoBackupFrequency').value = cfg.frequency || 'weekly';
            document.getElementById('autoBackupTime').value = cfg.time || '14:00';
            document.getElementById('autoBackupMode').value = cfg.mode || 'auto_download';
            updateAutoBackupModalFolderText();
            updateAutoBackupUI();
            document.getElementById('autoBackupModal').classList.remove('hidden');
        }

        function closeAutoBackupModal() {
            document.getElementById('autoBackupModal').classList.add('hidden');
        }

        function saveAutoBackupSettings(e) {
            e.preventDefault();
            const cfg = {
                enabled: document.getElementById('autoBackupEnabled').checked,
                frequency: document.getElementById('autoBackupFrequency').value,
                time: document.getElementById('autoBackupTime').value || '14:00',
                mode: document.getElementById('autoBackupMode').value
            };
            localStorage.setItem('solivent_autobackup_cfg', JSON.stringify(cfg));
            autoBackupPostponedUntil = 0;
            closeAutoBackupModal();
            updateAutoBackupUI();
            startAutoBackupSupervisor();
            refreshHomeMailBadge();
            showToast(cfg.enabled ? `Copia automática activada (${getFrequencyLabel(cfg.frequency)})` : 'Copia automática desactivada');
        }

        function dismissAutoBackupBanner() {
            autoBackupPostponedUntil = Date.now() + (60 * 60 * 1000); // posponer 1 hora
            const banner = document.getElementById('autoBackupDueBanner');
            if (banner) banner.classList.add('hidden');
            showToast('Recordatorio pospuesto 1 hora');
        }

        async function writeBackupToLinkedFolder(jsonString, fileName) {
            if (!autoBackupDirHandle) return false;
            try {
                let perm = await autoBackupDirHandle.queryPermission({ mode: 'readwrite' });
                if (perm !== 'granted') {
                    perm = await autoBackupDirHandle.requestPermission({ mode: 'readwrite' });
                }
                if (perm !== 'granted') return false;
                const fileHandle = await autoBackupDirHandle.getFileHandle(fileName, { create: true });
                const writable = await fileHandle.createWritable();
                await writable.write(jsonString);
                await writable.close();
                return true;
            } catch (err) {
                console.warn('No se pudo escribir en carpeta vinculada:', err);
                return false;
            }
        }

        function getBackupRotationStamp() {
            const now = new Date();
            const yyyy = now.getFullYear();
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const dd = String(now.getDate()).padStart(2, '0');
            const hh = String(now.getHours()).padStart(2, '0');
            const mi = String(now.getMinutes()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}_${hh}${mi}`;
        }

        let silentMirrorBackupTimer = null;
        function triggerSilentFolderMirrorBackup() {
            if (!autoBackupDirHandle) return;
            if (silentMirrorBackupTimer) clearTimeout(silentMirrorBackupTimer);
            silentMirrorBackupTimer = setTimeout(async () => {
                try {
                    const perm = await autoBackupDirHandle.queryPermission({ mode: 'readwrite' });
                    if (perm !== 'granted') return;
                    const payload = buildFullSuitePayload(false);
                    const jsonStr = JSON.stringify(payload, null, 2);
                    const today = new Date().toISOString().slice(0, 10);
                    await writeBackupToLinkedFolder(jsonStr, `BACKUP_ESPEJO_DIARIO_${today}.json`);
                    await writeBackupToLinkedFolder(jsonStr, `BACKUP_ESPEJO_ULTIMO.json`);
                } catch (e) {}
            }, 2500);
        }

        async function runScheduledBackupNow() {
            const payload = buildFullSuitePayload(false);
            const jsonStr = JSON.stringify(payload, null, 2);
            const fileName = `BACKUP_AUTO_SUITE_SOLIVENT_${getBackupRotationStamp()}.json`;

            if (autoBackupDirHandle) {
                const written = await writeBackupToLinkedFolder(jsonStr, fileName);
                if (written) {
                    markFullBackupCompleted();
                    showToast(`Copia guardada en carpeta "${autoBackupDirHandle.name}" (${fileName})`);
                    return;
                }
            }

            exportFullSuiteBackup(false);
        }

        function updateAutoBackupUI() {
            const cfg = getAutoBackupConfig();
            const lastTs = parseInt(localStorage.getItem('solivent_last_full_backup') || '0', 10);
            const lastStr = lastTs ? new Date(lastTs).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Nunca';
            const nextTs = computeNextBackupTimestamp(cfg, lastTs);
            const nextStr = nextTs ? new Date(nextTs).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Desactivado';

            const btnLbl = document.getElementById('autoBackupBtnLabel');
            const headerBtn = document.getElementById('autoBackupHeaderBtn');
            if (btnLbl && headerBtn) {
                if (cfg.enabled) {
                    btnLbl.innerText = `Auto-Copia: ${getFrequencyLabel(cfg.frequency)}`;
                    headerBtn.classList.add('bg-emerald-500/30', 'border-emerald-300/60');
                } else {
                    btnLbl.innerText = 'Auto-Copia: Off';
                    headerBtn.classList.remove('bg-emerald-500/30', 'border-emerald-300/60');
                }
            }

            const statusTxt = document.getElementById('autoBackupStatusText');
            if (statusTxt) {
                statusTxt.innerText = cfg.enabled
                    ? `Última copia: ${lastStr} · Próxima: ${nextStr}`
                    : `Última copia: ${lastStr}`;
            }

            const modalLast = document.getElementById('modalLastBackupText');
            const modalNext = document.getElementById('modalNextBackupText');
            if (modalLast) modalLast.innerText = lastStr;
            if (modalNext) modalNext.innerText = nextStr;

            // Aviso discreto si han pasado más de 15 días sin una Copia General Cifrada (que incluye contraseñas)
            const encBadge = document.getElementById('encryptedBackupReminderBadge');
            const encTxt = document.getElementById('encryptedBackupReminderText');
            if (encBadge && encTxt) {
                const lastEncTs = parseInt(localStorage.getItem('solivent_last_encrypted_backup') || '0', 10);
                const fifteenDaysMs = 15 * 24 * 60 * 60 * 1000;
                const hasPlatforms = typeof getPlatforms === 'function' && getPlatforms().some(p => p && p.pass && String(p.pass).trim() !== '');
                if (hasPlatforms && (!lastEncTs || (Date.now() - lastEncTs) > fifteenDaysMs)) {
                    const daysAgo = lastEncTs ? Math.floor((Date.now() - lastEncTs) / (24 * 60 * 60 * 1000)) : null;
                    encTxt.innerText = daysAgo !== null ? `Copia cifrada hace ${daysAgo}d` : 'Sin copia cifrada';
                    encBadge.classList.remove('hidden');
                } else {
                    encBadge.classList.add('hidden');
                }
            }
        }

        async function checkScheduledBackupDue() {
            const cfg = getAutoBackupConfig();
            updateAutoBackupUI();
            if (!cfg.enabled) return;

            const now = Date.now();
            if (autoBackupPostponedUntil && now < autoBackupPostponedUntil) return;

            const lastTs = parseInt(localStorage.getItem('solivent_last_full_backup') || '0', 10);
            const nextTs = computeNextBackupTimestamp(cfg, lastTs);
            if (!nextTs || now < nextTs) return;

            // Ha llegado la hora de la copia programada
            if (cfg.mode === 'notify_only') {
                const banner = document.getElementById('autoBackupDueBanner');
                if (banner) banner.classList.remove('hidden');
                return;
            }

            // Modo auto_download: intentar guardar en carpeta vinculada o descargar automáticamente (sin secretos en claro)
            const payload = buildFullSuitePayload(false);
            const jsonStr = JSON.stringify(payload, null, 2);
            const fileName = `BACKUP_AUTO_SUITE_SOLIVENT_${getBackupRotationStamp()}.json`;

            if (autoBackupDirHandle) {
                const written = await writeBackupToLinkedFolder(jsonStr, fileName);
                if (written) {
                    markFullBackupCompleted();
                    showToast(`Copia programada guardada en "${autoBackupDirHandle.name}"`);
                    return;
                }
            }

            // Descarga automática por navegador + banner visible por si el navegador bloqueó popups sin interacción
            try {
                exportFullSuiteBackup(true);
                showToast('Copia de seguridad programada descargada automáticamente');
            } catch (e) {
                const banner = document.getElementById('autoBackupDueBanner');
                if (banner) banner.classList.remove('hidden');
            }
        }

        async function startAutoBackupSupervisor() {
            if (!autoBackupDirHandle) {
                autoBackupDirHandle = await loadDirHandleFromIDB();
            }
            updateAutoBackupUI();
            if (autoBackupSupervisorTimer) clearInterval(autoBackupSupervisorTimer);
            setTimeout(checkScheduledBackupDue, 1500);
            autoBackupSupervisorTimer = setInterval(checkScheduledBackupDue, 60 * 1000);
        }

        let pendingDecryptEncryptedObj = null;
        let pendingDecryptResolve = null;
        let decryptUseRecoveryMode = false;

        function promptDecryptBackupModal(encryptedObj) {
            return new Promise((resolve) => {
                pendingDecryptEncryptedObj = encryptedObj;
                pendingDecryptResolve = resolve;
                decryptUseRecoveryMode = false;

                const hintBox = document.getElementById('decBackupHintBox');
                const hintText = document.getElementById('decBackupHintText');
                if (hintBox && hintText) {
                    if (encryptedObj.hint && String(encryptedObj.hint).trim()) {
                        hintText.innerText = encryptedObj.hint;
                        hintBox.classList.remove('hidden');
                    } else {
                        hintBox.classList.add('hidden');
                    }
                }

                const pwdSec = document.getElementById('decBackupPwdSection');
                const recSec = document.getElementById('decBackupRecoverySection');
                const toggleBtn = document.getElementById('btnToggleRecoveryMode');
                const pwdInp = document.getElementById('decBackupPwdInput');
                const recInp = document.getElementById('decBackupRecoveryInput');
                const errBox = document.getElementById('decBackupErrorBox');
                const eye = document.getElementById('decBackupEye');

                if (pwdSec) pwdSec.classList.remove('hidden');
                if (recSec) recSec.classList.add('hidden');
                if (pwdInp) { pwdInp.value = ''; pwdInp.type = 'password'; }
                if (recInp) recInp.value = '';
                if (errBox) errBox.classList.add('hidden');
                if (eye) eye.className = 'fa-solid fa-eye';

                if (toggleBtn) {
                    if (encryptedObj.hasRecovery) {
                        toggleBtn.classList.remove('hidden');
                        toggleBtn.innerText = '¿Olvidaste la contraseña? Usar Código de Recuperación';
                    } else {
                        toggleBtn.classList.add('hidden');
                    }
                }

                const modal = document.getElementById('decryptBackupModal');
                if (modal) modal.classList.remove('hidden');
                setTimeout(() => { if (pwdInp) pwdInp.focus(); }, 50);
            });
        }

        function closeDecryptBackupModal(result = null) {
            const modal = document.getElementById('decryptBackupModal');
            if (modal) modal.classList.add('hidden');
            const resFn = pendingDecryptResolve;
            pendingDecryptResolve = null;
            pendingDecryptEncryptedObj = null;
            if (typeof resFn === 'function') resFn(result);
        }

        function toggleDecryptRecoveryMode() {
            decryptUseRecoveryMode = !decryptUseRecoveryMode;
            const pwdSec = document.getElementById('decBackupPwdSection');
            const recSec = document.getElementById('decBackupRecoverySection');
            const toggleBtn = document.getElementById('btnToggleRecoveryMode');
            const errBox = document.getElementById('decBackupErrorBox');
            if (errBox) errBox.classList.add('hidden');

            if (decryptUseRecoveryMode) {
                if (pwdSec) pwdSec.classList.add('hidden');
                if (recSec) recSec.classList.remove('hidden');
                if (toggleBtn) toggleBtn.innerText = 'Volver a introducir contraseña habitual';
                setTimeout(() => document.getElementById('decBackupRecoveryInput')?.focus(), 40);
            } else {
                if (pwdSec) pwdSec.classList.remove('hidden');
                if (recSec) recSec.classList.add('hidden');
                if (toggleBtn) toggleBtn.innerText = '¿Olvidaste la contraseña? Usar Código de Recuperación';
                setTimeout(() => document.getElementById('decBackupPwdInput')?.focus(), 40);
            }
        }

        function loadRecoveryKeyFromTxtFile(e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (evt) => {
                const txt = String(evt.target.result || '');
                const match = txt.match(/SLV-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/i);
                const recInp = document.getElementById('decBackupRecoveryInput');
                if (match && recInp) {
                    recInp.value = match[0].toUpperCase();
                    showToast('Código de recuperación cargado desde el archivo');
                } else {
                    showToast('No se encontró un código SLV-... válido en el archivo');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        }

        async function submitDecryptBackupModal(e) {
            e.preventDefault();
            if (!pendingDecryptEncryptedObj) return;
            const errBox = document.getElementById('decBackupErrorBox');
            const secret = decryptUseRecoveryMode
                ? (document.getElementById('decBackupRecoveryInput')?.value || '').trim()
                : (document.getElementById('decBackupPwdInput')?.value || '').trim();

            if (!secret) {
                if (errBox) {
                    errBox.innerText = decryptUseRecoveryMode
                        ? 'Introduce el código de recuperación.'
                        : 'Introduce la contraseña de la copia.';
                    errBox.classList.remove('hidden');
                }
                return;
            }

            try {
                const decrypted = await decryptPayloadWithPassword(pendingDecryptEncryptedObj, secret, decryptUseRecoveryMode);
                closeDecryptBackupModal(decrypted);
            } catch (err) {
                if (errBox) {
                    errBox.innerText = decryptUseRecoveryMode
                        ? 'Código de recuperación incorrecto o archivo dañado.'
                        : 'Contraseña incorrecta. Comprueba mayúsculas/minúsculas o usa el código de recuperación.';
                    errBox.classList.remove('hidden');
                }
            }
        }

        function importFullSuiteBackup(e) {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = async (evt) => {
                try {
                    let parsed = JSON.parse(evt.target.result);

                    // Si el respaldo está cifrado con AES-256-GCM, abrir modal de descifrado (Contraseña o Código de Recuperación)
                    if (parsed && parsed.app === 'Solivent_Suite_Herramientas_Encrypted' && parsed.encrypted) {
                        const decryptedObj = await promptDecryptBackupModal(parsed);
                        if (!decryptedObj) return;
                        parsed = decryptedObj;
                    }

                    // Caso 1: Copia de Seguridad General completa
                    if (parsed && parsed.app === 'Solivent_Suite_Herramientas' && parsed.data && typeof parsed.data === 'object') {
                        const d = parsed.data;
                        const fechaStr = parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('es-ES') : 'desconocida';
                        const resumen = [
                            `• Contactos: ${Array.isArray(d.contacts) ? d.contacts.length : 0}`,
                            `• Plataformas: ${Array.isArray(d.platforms) ? d.platforms.length : 0}`,
                            `• Notas y recordatorios: ${Array.isArray(d.notes) ? d.notes.length : 0}`,
                            `• Partes ArborSystems: ${Array.isArray(d.arborPartes) ? d.arborPartes.length : 0}`,
                            `• Partes Maquinaria: ${Array.isArray(d.maqPartes) ? d.maqPartes.length : 0}`,
                            `• Piezas ArborSystems: ${Array.isArray(d.arborPiecesCatalog) ? d.arborPiecesCatalog.length : 0}`,
                            `• Máquinas registradas: ${Array.isArray(d.maqCatalog) ? d.maqCatalog.length : 0}`,
                            `• Contratos Mantenimiento: ${(d.mantenimientoState && Array.isArray(d.mantenimientoState.clients)) ? d.mantenimientoState.clients.length : 0}`,
                            `• Facturas de Compra: ${Array.isArray(d.facturasCompra) ? d.facturasCompra.length : 0}`
                        ].join('\n');

                        if (!confirm(`Se ha detectado una Copia de Seguridad General (${fechaStr}):\n\n${resumen}\n\n¿Deseas restaurar todos estos datos ahora?`)) {
                            return;
                        }

                        if (typeof saveEmergencySnapshotToIDB === 'function') {
                            await saveEmergencySnapshotToIDB('antes_importar_copia_general');
                        }

                        const mergeByIdSafe = (curr, inc) => {
                            const m = new Map();
                            (Array.isArray(curr) ? curr : []).forEach(x => { if (x && x.id) m.set(x.id, x); });
                            (Array.isArray(inc) ? inc : []).forEach(x => { if (x && x.id) m.set(x.id, x); });
                            return Array.from(m.values());
                        };

                        if (Array.isArray(d.contacts) && d.contacts.length > 0) {
                            const mergedContacts = mergeByIdSafe(getContacts(), d.contacts);
                            localStorage.setItem('solivent_contacts', JSON.stringify(mergedContacts));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_contacts', mergedContacts);
                        }
                        if (Array.isArray(d.platforms) && d.platforms.length > 0) {
                            const mergedPlatforms = mergePlatformsPreservingPasswords(d.platforms);
                            localStorage.setItem('solivent_platforms', JSON.stringify(mergedPlatforms));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_platforms', mergedPlatforms);
                        }
                        if (Array.isArray(d.platformGroups) && d.platformGroups.length > 0) {
                            localStorage.setItem('solivent_platform_groups', JSON.stringify(d.platformGroups));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_platform_groups', d.platformGroups);
                        }
                        if (Array.isArray(d.collapsedGroups)) localStorage.setItem('solivent_collapsed_groups', JSON.stringify(d.collapsedGroups));
                        if (Array.isArray(d.notes) && d.notes.length > 0) {
                            const mergedNotes = mergeByIdSafe(getNotes(), d.notes);
                            localStorage.setItem('solivent_notes', JSON.stringify(mergedNotes));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_notes', mergedNotes);
                        }
                        if (Array.isArray(d.arborPartes) && d.arborPartes.length > 0) {
                            const mergedArbor = mergeByIdSafe(getArborPartes(), d.arborPartes);
                            localStorage.setItem('solivent_partes_arbor', JSON.stringify(mergedArbor));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_partes_arbor', mergedArbor);
                        }
                        if (Array.isArray(d.maqPartes) && d.maqPartes.length > 0) {
                            const mergedMaq = mergeByIdSafe(getMaqPartes(), d.maqPartes);
                            localStorage.setItem('solivent_partes_maq', JSON.stringify(mergedMaq));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_partes_maq', mergedMaq);
                        }
                        if (Array.isArray(d.arborPiecesCatalog) && d.arborPiecesCatalog.length > 0) {
                            localStorage.setItem('solivent_arbor_pieces', JSON.stringify(d.arborPiecesCatalog));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_arbor_pieces', d.arborPiecesCatalog);
                        }
                        if (Array.isArray(d.maqCatalog) && d.maqCatalog.length > 0) {
                            const mergedMaqCat = mergeByIdSafe(getMaqCatalog(), d.maqCatalog);
                            localStorage.setItem('solivent_maquinaria_cat', JSON.stringify(mergedMaqCat));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_maquinaria_cat', mergedMaqCat);
                        }
                        if (d.mantenimientoState && Array.isArray(d.mantenimientoState.clients) && d.mantenimientoState.clients.length > 0) {
                            localStorage.setItem('gardening_app_state_v2', JSON.stringify(d.mantenimientoState));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('gardening_app_state_v2', d.mantenimientoState);
                            mntAppState = mntLoadState();
                            if (activeTabKey === 'mantenimiento') mntUpdateApp();
                        }
                        if (Array.isArray(d.proyectosDeletedIds)) {
                            localStorage.setItem('solivent_proyectos_deleted_v1', JSON.stringify(d.proyectosDeletedIds));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_proyectos_deleted_v1', d.proyectosDeletedIds);
                        }
                        if (d.proyectosSeqByYear && typeof d.proyectosSeqByYear === 'object') {
                            localStorage.setItem('solivent_proyectos_seq_v1', JSON.stringify(d.proyectosSeqByYear));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_proyectos_seq_v1', d.proyectosSeqByYear);
                        }
                        if (Array.isArray(d.proyectos) && d.proyectos.length > 0) {
                            const mergedPrj = typeof mergeProjectsArrays === 'function' ? mergeProjectsArrays(getProjectsList(), d.proyectos) : d.proyectos;
                            localStorage.setItem('solivent_proyectos_v1', JSON.stringify(mergedPrj));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_proyectos_v1', mergedPrj);
                        }
                        if (Array.isArray(d.proyectosDeletedUsersIds)) {
                            localStorage.setItem('solivent_proyectos_deleted_users_v1', JSON.stringify(d.proyectosDeletedUsersIds));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_proyectos_deleted_users_v1', d.proyectosDeletedUsersIds);
                        }
                        if (Array.isArray(d.proyectosUsers) && d.proyectosUsers.length > 0) {
                            localStorage.setItem('solivent_proyectos_users_v1', JSON.stringify(d.proyectosUsers));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_proyectos_users_v1', d.proyectosUsers);
                        }
                        if (d.proyectosCatalogs) {
                            localStorage.setItem('solivent_proyectos_catalogs_v1', JSON.stringify(d.proyectosCatalogs));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_proyectos_catalogs_v1', d.proyectosCatalogs);
                        }
                        if (Array.isArray(d.facturasCompraDeletedIds)) {
                            localStorage.setItem('solivent_facturas_compra_deleted_v1', JSON.stringify(d.facturasCompraDeletedIds));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_facturas_compra_deleted_v1', d.facturasCompraDeletedIds);
                        }
                        if (Array.isArray(d.facturasCompra) && d.facturasCompra.length > 0) {
                            const mergedFc = mergeByIdSafe(typeof getFacturasCompraList === 'function' ? getFacturasCompraList() : [], d.facturasCompra);
                            localStorage.setItem('solivent_facturas_compra_v1', JSON.stringify(mergedFc));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_facturas_compra_v1', mergedFc);
                        }
                        if (Array.isArray(d.expeditionHistory) && d.expeditionHistory.length > 0) {
                            const mergedExp = mergeByIdSafe(getExpeditionHistory(), d.expeditionHistory);
                            localStorage.setItem('solivent_expeditions', JSON.stringify(mergedExp));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_expeditions', mergedExp);
                        }
                        if (Array.isArray(d.quickMessages) && d.quickMessages.length > 0) {
                            localStorage.setItem('solivent_quick_messages', JSON.stringify(d.quickMessages));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_quick_messages', d.quickMessages);
                        }
                        if (Array.isArray(d.internalRecipients) && d.internalRecipients.length > 0) {
                            localStorage.setItem('solivent_internal_recipients', JSON.stringify(d.internalRecipients));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_internal_recipients', d.internalRecipients);
                        }
                        if (Array.isArray(d.internalNotifyTemplates) && d.internalNotifyTemplates.length > 0) {
                            localStorage.setItem('solivent_internal_notify_templates', JSON.stringify(d.internalNotifyTemplates));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_internal_notify_templates', d.internalNotifyTemplates);
                        }
                        if (Array.isArray(d.internalBatchNotifyTemplates) && d.internalBatchNotifyTemplates.length > 0) {
                            localStorage.setItem('solivent_internal_batch_templates', JSON.stringify(d.internalBatchNotifyTemplates));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_internal_batch_templates', d.internalBatchNotifyTemplates);
                        }
                        if (Array.isArray(d.homeModulesOrder)) {
                            localStorage.setItem('solivent_home_order', JSON.stringify(d.homeModulesOrder));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_home_order', d.homeModulesOrder);
                        }
                        if (Array.isArray(d.homeFavorites)) {
                            localStorage.setItem('solivent_home_favorites_v1', JSON.stringify(d.homeFavorites));
                        }
                        if (Array.isArray(d.homeCustomItems)) {
                            localStorage.setItem('solivent_home_custom_items_v1', JSON.stringify(d.homeCustomItems));
                        }
                        if (d.homeModuleTexts && typeof d.homeModuleTexts === 'object') {
                            localStorage.setItem('solivent_home_module_texts', JSON.stringify(d.homeModuleTexts));
                            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_home_module_texts', d.homeModuleTexts);
                        }
                        if (typeof d.customAppTitle === 'string') localStorage.setItem('solivent_custom_app_title', d.customAppTitle);
                        if (typeof d.customMailTitle === 'string') localStorage.setItem('solivent_custom_mail_title', d.customMailTitle);
                        if (typeof d.geminiApiKey === 'string' && d.geminiApiKey.trim()) {
                            localStorage.setItem('solivent_gemini_api_key', d.geminiApiKey.trim());
                        }
                        if (typeof d.gmailClientId === 'string' && d.gmailClientId.trim()) {
                            localStorage.setItem('solivent_gmail_client_id', d.gmailClientId.trim());
                        }
                        if (d.suitePermissions && Array.isArray(d.suitePermissions.users)) {
                            localStorage.setItem('solivent_suite_permissions_v1', JSON.stringify(d.suitePermissions));
                            if (typeof suitePermissionsState !== 'undefined') suitePermissionsState = d.suitePermissions;
                            if (typeof renderSuiteUserSelector === 'function') renderSuiteUserSelector();
                        }
                        if (typeof d.suiteAdminPin === 'string' && d.suiteAdminPin.trim()) {
                            localStorage.setItem('solivent_suite_admin_pin_v1', d.suiteAdminPin.trim());
                        }
                        if (d.planificacionState && typeof d.planificacionState === 'object') {
                            localStorage.setItem('suite_planificacion_cuadrillas_v2', JSON.stringify(d.planificacionState));
                            if (typeof activeTabKey !== 'undefined' && activeTabKey === 'planificacion' && typeof initPlanificacionModule === 'function') {
                                initPlanificacionModule();
                            }
                        }

                        notesList = getNotes();
                        renderHomeModules();
                        renderHomeAlerts();
                        updateCalendarEvents();
                        startAlertSupervisor();
                        updateGeminiStatusIndicator();
                        if (typeof refreshExportGeminiBadge === 'function') refreshExportGeminiBadge();

                        showToast('¡Copia de seguridad general restaurada con éxito!');
                        return;
                    }

                    // Caso 2B: Respaldo individual del módulo Control de Horas de Mantenimiento
                    if (parsed && Array.isArray(parsed.clients) && parsed.clients.length > 0 && (parsed.clients[0].rates || parsed.clients[0].ratesList)) {
                        localStorage.setItem('gardening_app_state_v2', JSON.stringify(parsed));
                        mntAppState = mntLoadState();
                        if (activeTabKey === 'mantenimiento') mntUpdateApp();
                        showToast('Respaldo de Control de Horas de Mantenimiento restaurado');
                        return;
                    }

                    // Caso 2: Respaldo individual del módulo de Partes (arborPartes / maqPartes)
                    if (parsed && (Array.isArray(parsed.arborPartes) || Array.isArray(parsed.maqPartes))) {
                        if (Array.isArray(parsed.arborPartes)) localStorage.setItem('solivent_partes_arbor', JSON.stringify(parsed.arborPartes));
                        if (Array.isArray(parsed.maqPartes)) localStorage.setItem('solivent_partes_maq', JSON.stringify(parsed.maqPartes));
                        if (Array.isArray(parsed.arborPieces)) localStorage.setItem('solivent_arbor_pieces', JSON.stringify(parsed.arborPieces));
                        if (Array.isArray(parsed.maqCatalog)) localStorage.setItem('solivent_maquinaria_cat', JSON.stringify(parsed.maqCatalog));
                        showToast('Respaldo de Partes y Catálogos restaurado');
                        return;
                    }

                    // Caso 3: Respaldo individual en array (Contactos, Plataformas o Notas)
                    if (Array.isArray(parsed)) {
                        if (parsed.length === 0) {
                            showToast('El archivo seleccionado está vacío');
                            return;
                        }
                        const sample = parsed[0];
                        if (sample && typeof sample === 'object') {
                            if ('url' in sample && 'pass' in sample) {
                                savePlatformsData(parsed);
                                showToast('Respaldo individual de Plataformas restaurado');
                                return;
                            }
                            if ('phone' in sample && 'category' in sample) {
                                saveContactsData(parsed);
                                showToast('Respaldo individual de Contactos restaurado');
                                return;
                            }
                            if ('title' in sample && ('color' in sample || 'datetime' in sample || 'alertUnit' in sample)) {
                                saveNotesData(parsed);
                                showToast('Respaldo individual de Notas restaurado');
                                return;
                            }
                        }
                    }

                    suiteAlert('El archivo seleccionado no corresponde a una copia de seguridad válida de la suite.');
                } catch (err) {
                    console.error(err);
                    suiteAlert('Error al leer el archivo JSON de copia de seguridad.');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        }

        function goToHome() {
            activeTabKey = 'home';
            try {
                const cleanUrl = new URL(window.location.href);
                if (cleanUrl.searchParams.has('tab')) {
                    cleanUrl.searchParams.delete('tab');
                    window.history.replaceState({}, '', cleanUrl.toString());
                }
            } catch (e) {}
            MODULE_CONFIG.forEach(m => {
                const sec = document.getElementById(m.sectionId);
                if (sec) sec.classList.add('hidden');
            });
            document.getElementById('sectionHome').classList.remove('hidden');
            document.getElementById('moduleNavHeader').classList.add('hidden');
            renderHomeModules();
            renderHomeAlerts();
            if (typeof updateBrowserTabAppearance === 'function') updateBrowserTabAppearance('home');
        }

        function switchTab(tabKey) {
            if (tabKey && tabKey !== 'home' && typeof isModuleAllowedForActiveUser === 'function' && !isModuleAllowedForActiveUser(tabKey)) {
                if (typeof showToast === 'function') showToast('No tienes acceso a este módulo con el usuario actual');
                goToHome();
                return;
            }
            activeTabKey = tabKey;
            document.getElementById('sectionHome').classList.add('hidden');

            const current = MODULE_CONFIG.find(m => m.key === tabKey);
            MODULE_CONFIG.forEach(m => {
                const sec = document.getElementById(m.sectionId);
                if (sec) {
                    if (m.key === tabKey) sec.classList.remove('hidden');
                    else sec.classList.add('hidden');
                }
            });

            if (current) {
                const customInfo = (typeof getHomeModuleCustomTexts === 'function' ? getHomeModuleCustomTexts()[tabKey] : null);
                const displayLabel = (customInfo && customInfo.label) ? customInfo.label : current.label;
                const navHeader = document.getElementById('moduleNavHeader');
                navHeader.classList.remove('hidden');
                document.getElementById('moduleNavTitle').innerHTML = `
                    <i class="${current.icon} text-brand-600"></i>
                    <span>${escapeHtml(displayLabel)}</span>
                `;
            }
            if (typeof updateBrowserTabAppearance === 'function') updateBrowserTabAppearance(tabKey);

            if (tabKey === 'mail') {
                initMailSection();
            } else if (tabKey === 'convert') {
                renderExpeditionHistory();
            } else if (tabKey === 'contacts') {
                renderContacts();
            } else if (tabKey === 'notes') {
                renderNotes();
                setTimeout(() => {
                    initCalendar();
                    if (calendarInstance) calendarInstance.updateSize();
                }, 50);
            } else if (tabKey === 'labels') {
                updateLabelsUI();
            } else if (tabKey === 'platforms') {
                renderPlatforms();
            } else if (tabKey === 'arbor') {
                switchArborSubTool('arbor');
            } else if (tabKey === 'maquinaria') {
                switchMaqSubTool('maq');
            } else if (tabKey === 'mantenimiento') {
                initMantenimientoModule();
            } else if (tabKey === 'proyectos') {
                initProjectsModule();
            } else if (tabKey === 'facturas_compra') {
                if (typeof initFacturasCompraModule === 'function') initFacturasCompraModule();
            } else if (tabKey === 'planificacion') {
                if (typeof initPlanificacionModule === 'function') initPlanificacionModule();
            }
        }

        // =========================================================================
        // UTILIDADES UNIFICADAS v37: FECHA ES (DD/MM/YYYY), MODALES PROPIOS Y ESTADO GLOBAL
        // =========================================================================
        function formatDateES(rawDate) {
            if (!rawDate) return '';
            const s = String(rawDate).trim();
            if (!s) return '';
            const hasTime = s.includes('T');
            const dPart = hasTime ? s.split('T')[0] : s;
            const tPart = hasTime ? s.split('T')[1].slice(0, 5) : '';
            const m = dPart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (m) {
                const formatted = `${m[3]}/${m[2]}/${m[1]}`;
                return tPart ? `${formatted} ${tPart}` : formatted;
            }
            return s;
        }

        let _suiteDialogResolve = null;
        let _suiteDialogMode = 'confirm';

        function suiteConfirm(message, opts = {}) {
            return new Promise(resolve => {
                const modal = document.getElementById('suiteDialogModal');
                if (!modal) {
                    resolve(window.confirm(message));
                    return;
                }
                _suiteDialogResolve = resolve;
                _suiteDialogMode = 'confirm';
                document.getElementById('suiteDialogTitle').innerText = opts.title || 'Confirmar acción';
                document.getElementById('suiteDialogMessage').innerText = String(message || '');
                document.getElementById('suiteDialogInputWrap').classList.add('hidden');
                const cancelBtn = modal.querySelector('button[onclick*="closeSuiteDialog"]');
                if (cancelBtn) cancelBtn.classList.add('hidden');
                const okBtn = document.getElementById('suiteDialogOkBtn');
                okBtn.innerText = opts.okText || 'Confirmar';
                okBtn.className = opts.danger
                    ? 'px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-xs'
                    : 'px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-xs';
                const iconBox = document.getElementById('suiteDialogIcon');
                if (iconBox) {
                    iconBox.className = opts.danger
                        ? 'w-9 h-9 rounded-xl bg-red-50 dark:bg-red-900/40 text-red-600 dark:text-red-400 flex items-center justify-center text-lg'
                        : 'w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-brand-600 dark:text-brand-400 flex items-center justify-center text-lg';
                    iconBox.innerHTML = opts.danger ? '<i class="fa-solid fa-triangle-exclamation"></i>' : '<i class="fa-solid fa-circle-question"></i>';
                }
                modal.classList.remove('hidden');
                setTimeout(() => okBtn.focus(), 40);
            });
        }

        function suitePrompt(message, defaultValue = '', opts = {}) {
            return new Promise(resolve => {
                const modal = document.getElementById('suiteDialogModal');
                if (!modal) {
                    resolve(window.prompt(message, defaultValue));
                    return;
                }
                _suiteDialogResolve = resolve;
                _suiteDialogMode = 'prompt';
                document.getElementById('suiteDialogTitle').innerText = opts.title || 'Introducir dato';
                document.getElementById('suiteDialogMessage').innerText = String(message || '');
                const wrap = document.getElementById('suiteDialogInputWrap');
                const inp = document.getElementById('suiteDialogInput');
                wrap.classList.remove('hidden');
                inp.type = opts.inputType || 'text';
                inp.value = defaultValue || '';
                inp.placeholder = opts.placeholder || '';
                const okBtn = document.getElementById('suiteDialogOkBtn');
                okBtn.innerText = opts.okText || 'Guardar';
                okBtn.className = 'px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-xs';
                modal.classList.remove('hidden');
                setTimeout(() => { inp.focus(); inp.select(); }, 40);
            });
        }

        function closeSuiteDialog(value = null) {
            const modal = document.getElementById('suiteDialogModal');
            if (modal) {
                modal.classList.add('hidden');
                const cancelBtn = modal.querySelector('button[onclick*="closeSuiteDialog"]');
                if (cancelBtn) cancelBtn.classList.remove('hidden');
            }
            if (_suiteDialogResolve) {
                const resFn = _suiteDialogResolve;
                _suiteDialogResolve = null;
                resFn(_suiteDialogMode === 'confirm' ? false : null);
            }
        }

        function submitSuiteDialog() {
            const modal = document.getElementById('suiteDialogModal');
            const inp = document.getElementById('suiteDialogInput');
            if (modal) {
                modal.classList.add('hidden');
                const cancelBtn = modal.querySelector('button[onclick*="closeSuiteDialog"]');
                if (cancelBtn) cancelBtn.classList.remove('hidden');
            }
            if (_suiteDialogResolve) {
                const resFn = _suiteDialogResolve;
                _suiteDialogResolve = null;
                if (_suiteDialogMode === 'confirm') resFn(true);
                else resFn(inp ? inp.value : '');
            }
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const dModal = document.getElementById('suiteDialogModal');
                if (dModal && !dModal.classList.contains('hidden')) {
                    closeSuiteDialog(null);
                }
            }
        });

        function updateGlobalSyncBadge() {
            const badge = document.getElementById('suiteGlobalSyncBadge');
            const dot = document.getElementById('suiteGlobalSyncDot');
            const txt = document.getElementById('suiteGlobalSyncText');
            if (!badge || !dot || !txt) return;

            const isOnline = navigator.onLine;
            let dirty = false;
            try {
                const metaRaw = localStorage.getItem('suite_planificacion_sync_meta_v1');
                if (metaRaw) dirty = Boolean(JSON.parse(metaRaw).dirty);
            } catch (e) {}

            if (!isOnline) {
                badge.className = 'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 transition';
                dot.className = 'w-2 h-2 rounded-full bg-gray-400';
                txt.textContent = 'Modo local';
            } else if (dirty) {
                badge.className = 'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 transition hover:opacity-90';
                dot.className = 'w-2 h-2 rounded-full bg-amber-500 animate-pulse';
                txt.textContent = 'Cambios sin subir';
            } else {
                badge.className = 'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 transition hover:opacity-90';
                dot.className = 'w-2 h-2 rounded-full bg-emerald-500';
                txt.textContent = 'Al día';
            }
        }

        function handleGlobalSyncBadgeClick() {
            if (!navigator.onLine) {
                showToast('Sin conexión a internet: trabajando en modo local.');
                return;
            }
            if (typeof window.planSyncWithWorker === 'function') {
                window.planSyncWithWorker('auto');
            }
            if (typeof syncSuitePermissionsFromWorker === 'function') {
                syncSuitePermissionsFromWorker();
            }
            setTimeout(updateGlobalSyncBadge, 800);
            showToast('Comprobando sincronización...');
        }

        window.addEventListener('online', updateGlobalSyncBadge);
        window.addEventListener('offline', updateGlobalSyncBadge);
        document.addEventListener('DOMContentLoaded', () => {
            updateGlobalSyncBadge();
            setInterval(updateGlobalSyncBadge, 15000);
        });

        // --- ACCESOS DIRECTOS, CARPETAS CONTENEDORAS Y DENSIDAD DE INICIO (v46) ---
        const HOME_CUSTOM_ITEMS_KEY = 'solivent_home_custom_items_v1';
        const HOME_GRID_DENSITY_KEY = 'solivent_home_grid_density_v1';
        const DEFAULT_HOME_CUSTOM_ITEMS = [
            {
                key: 'custom_plagcontrol',
                isCustom: true,
                type: 'link',
                label: 'PlagControl',
                sub: 'Control sanitario y plagas',
                url: 'https://aplicacionessolivent.github.io/plagcontrol/',
                icon: 'fa-solid fa-shield-halved',
                color: 'emerald',
                children: []
            }
        ];

        const HOME_CUSTOM_ICON_CHOICES = [
            'fa-solid fa-globe',
            'fa-solid fa-folder',
            'fa-solid fa-folder-open',
            'fa-solid fa-shield-halved',
            'fa-solid fa-leaf',
            'fa-solid fa-bug',
            'fa-solid fa-truck',
            'fa-solid fa-file-lines',
            'fa-solid fa-chart-line',
            'fa-solid fa-calculator',
            'fa-solid fa-screwdriver-wrench',
            'fa-solid fa-building',
            'fa-solid fa-database',
            'fa-solid fa-cloud',
            'fa-solid fa-star',
            'fa-solid fa-link'
        ];

        let activeHomeFolderKey = null;

        function getHomeGridDensity() {
            const val = localStorage.getItem(HOME_GRID_DENSITY_KEY) || 'normal';
            return ['normal', 'compact', 'mini'].includes(val) ? val : 'normal';
        }

        function setHomeGridDensity(density) {
            const next = ['normal', 'compact', 'mini'].includes(density) ? density : 'normal';
            localStorage.setItem(HOME_GRID_DENSITY_KEY, next);
            renderHomeModules();
        }

        function updateHomeDensityButtonsUI(density) {
            ['normal', 'compact', 'mini'].forEach(d => {
                const btn = document.getElementById('homeDensityBtn_' + d);
                if (!btn) return;
                btn.className = (d === density)
                    ? 'px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 bg-brand-600 text-white'
                    : 'px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700';
            });
        }

        function getHomeCustomItems() {
            try {
                const raw = localStorage.getItem(HOME_CUSTOM_ITEMS_KEY);
                if (!raw) {
                    localStorage.setItem(HOME_CUSTOM_ITEMS_KEY, JSON.stringify(DEFAULT_HOME_CUSTOM_ITEMS));
                    return JSON.parse(JSON.stringify(DEFAULT_HOME_CUSTOM_ITEMS));
                }
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                return JSON.parse(JSON.stringify(DEFAULT_HOME_CUSTOM_ITEMS));
            }
        }

        function saveHomeCustomItems(items) {
            localStorage.setItem(HOME_CUSTOM_ITEMS_KEY, JSON.stringify(items || []));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB(HOME_CUSTOM_ITEMS_KEY, items || []);
            renderHomeModules();
        }

        function isWebUrl(raw) {
            return /^https?:\/\//i.test(String(raw || '').trim());
        }

        function renderHciIconPicker(selectedIcon) {
            const box = document.getElementById('hciIconPicker');
            if (!box) return;
            const active = selectedIcon || 'fa-solid fa-globe';
            document.getElementById('hciIcon').value = active;
            box.innerHTML = HOME_CUSTOM_ICON_CHOICES.map(ic => `
                <button type="button" onclick="renderHciIconPicker('${ic}')" class="w-8 h-8 rounded-lg border flex items-center justify-center text-sm transition ${ic === active ? 'bg-brand-600 text-white border-brand-600 shadow-xs' : 'bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-600 hover:border-brand-400'}">
                    <i class="${ic}"></i>
                </button>
            `).join('');
        }

        function renderHciColorSwatches(selectedColor) {
            const box = document.getElementById('hciColorSwatches');
            if (!box) return;
            const active = selectedColor || 'default';
            document.getElementById('hciColor').value = active;
            box.innerHTML = Object.entries(HOME_CARD_COLOR_THEMES).map(([key, cfg]) => {
                const isSel = key === active;
                return `
                    <button type="button" onclick="renderHciColorSwatches('${key}')"
                        class="flex items-center gap-1.5 px-2 py-1.5 rounded-xl border text-left transition ${isSel ? 'border-brand-600 ring-2 ring-brand-500/40 bg-brand-50/40 dark:bg-gray-700 font-bold' : 'border-gray-200 dark:border-gray-600 hover:border-gray-400 bg-white dark:bg-gray-800'}"
                        title="${escapeHtml(cfg.label)}">
                        <span class="w-3.5 h-3.5 rounded-full border ${cfg.swatch} flex-shrink-0 flex items-center justify-center">
                            ${isSel ? '<i class="fa-solid fa-check text-[8px] text-gray-800 dark:text-white"></i>' : ''}
                        </span>
                        <span class="text-[10px] text-gray-700 dark:text-gray-200 truncate">${escapeHtml(cfg.label)}</span>
                    </button>
                `;
            }).join('');
        }

        function setHomeCustomItemType(type) {
            const t = type === 'folder' ? 'folder' : 'link';
            document.getElementById('hciType').value = t;
            const btnLink = document.getElementById('hciTypeBtn_link');
            const btnFolder = document.getElementById('hciTypeBtn_folder');
            const urlWrap = document.getElementById('hciUrlWrap');
            if (btnLink) {
                btnLink.className = t === 'link'
                    ? 'py-2 px-3 rounded-xl border font-bold transition flex items-center justify-center gap-1.5 bg-brand-600 text-white border-brand-600'
                    : 'py-2 px-3 rounded-xl border font-bold transition flex items-center justify-center gap-1.5 bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600';
            }
            if (btnFolder) {
                btnFolder.className = t === 'folder'
                    ? 'py-2 px-3 rounded-xl border font-bold transition flex items-center justify-center gap-1.5 bg-amber-600 text-white border-amber-600'
                    : 'py-2 px-3 rounded-xl border font-bold transition flex items-center justify-center gap-1.5 bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600';
            }
            if (urlWrap) urlWrap.classList.toggle('hidden', t === 'folder');
            if (t === 'folder' && document.getElementById('hciIcon').value === 'fa-solid fa-globe') {
                renderHciIconPicker('fa-solid fa-folder');
            }
        }

        function openHomeCustomItemModal(defaultType = 'link', editKey = null, parentFolderKey = null) {
            document.getElementById('hciEditId').value = editKey || '';
            document.getElementById('hciParentFolderId').value = parentFolderKey || '';
            const typeSelWrap = document.getElementById('hciTypeSelectorWrap');
            if (typeSelWrap) typeSelWrap.classList.toggle('hidden', Boolean(parentFolderKey));

            if (editKey) {
                const items = getHomeCustomItems();
                let found = null;
                if (parentFolderKey) {
                    const folder = items.find(i => i.key === parentFolderKey);
                    found = folder && Array.isArray(folder.children) ? folder.children.find(c => c.key === editKey) : null;
                } else {
                    found = items.find(i => i.key === editKey);
                }
                if (found) {
                    document.getElementById('hciModalTitle').innerHTML = `<i class="fa-solid fa-pen text-brand-600"></i> <span>Editar ${found.type === 'folder' ? 'Carpeta' : 'Acceso Directo'}</span>`;
                    document.getElementById('hciLabel').value = found.label || '';
                    document.getElementById('hciSub').value = found.sub || '';
                    document.getElementById('hciUrl').value = found.url || '';
                    setHomeCustomItemType(found.type || 'link');
                    renderHciIconPicker(found.icon || (found.type === 'folder' ? 'fa-solid fa-folder' : 'fa-solid fa-globe'));
                    renderHciColorSwatches(found.color || 'default');
                }
            } else {
                const labelTxt = parentFolderKey ? 'Nuevo enlace / ruta en carpeta' : (defaultType === 'folder' ? 'Nueva Carpeta Contenedora' : 'Nuevo Acceso Directo');
                document.getElementById('hciModalTitle').innerHTML = `<i class="fa-solid ${defaultType === 'folder' ? 'fa-folder-plus text-amber-600' : 'fa-link text-brand-600'}"></i> <span>${labelTxt}</span>`;
                document.getElementById('hciLabel').value = '';
                document.getElementById('hciSub').value = '';
                document.getElementById('hciUrl').value = '';
                setHomeCustomItemType(parentFolderKey ? 'link' : defaultType);
                renderHciIconPicker(defaultType === 'folder' ? 'fa-solid fa-folder' : 'fa-solid fa-globe');
                renderHciColorSwatches(defaultType === 'folder' ? 'amber' : 'default');
            }
            if (typeof populateHciMoveTargetFolders === 'function') populateHciMoveTargetFolders(editKey || '', parentFolderKey || '');
            document.getElementById('homeCustomItemModal').classList.remove('hidden');
            setTimeout(() => document.getElementById('hciLabel').focus(), 40);
        }

        function closeHomeCustomItemModal() {
            document.getElementById('homeCustomItemModal').classList.add('hidden');
        }

        function saveHomeCustomItem(e) {
            e.preventDefault();
            const editId = document.getElementById('hciEditId').value.trim();
            const parentFolderId = document.getElementById('hciParentFolderId').value.trim();
            const type = parentFolderId ? 'link' : (document.getElementById('hciType').value === 'folder' ? 'folder' : 'link');
            const label = document.getElementById('hciLabel').value.trim();
            const sub = document.getElementById('hciSub').value.trim();
            const url = document.getElementById('hciUrl').value.trim();
            const icon = document.getElementById('hciIcon').value || (type === 'folder' ? 'fa-solid fa-folder' : 'fa-solid fa-globe');
            const color = document.getElementById('hciColor').value || 'default';
            if (!label) return;
            if (type === 'link' && !url) {
                showToast('Introduce un enlace web o una ruta de carpeta');
                return;
            }

            const items = getHomeCustomItems();
            if (parentFolderId) {
                const folder = items.find(i => i.key === parentFolderId);
                if (folder) {
                    if (!Array.isArray(folder.children)) folder.children = [];
                    if (editId) {
                        folder.children = folder.children.map(c => c.key === editId ? { ...c, label, sub, url, icon, color, type: 'link' } : c);
                    } else {
                        folder.children.push({
                            key: 'child_' + Date.now().toString(36),
                            isCustom: true,
                            type: 'link',
                            label, sub, url, icon, color
                        });
                    }
                    saveHomeCustomItems(items);
                    renderHomeFolderViewerModal(parentFolderId);
                }
            } else {
                if (editId) {
                    const updated = items.map(i => i.key === editId ? { ...i, label, sub, url: type === 'folder' ? '' : url, icon, color, type } : i);
                    saveHomeCustomItems(updated);
                } else {
                    items.push({
                        key: 'custom_' + Date.now().toString(36),
                        isCustom: true,
                        type,
                        label,
                        sub,
                        url: type === 'folder' ? '' : url,
                        icon,
                        color,
                        children: []
                    });
                    saveHomeCustomItems(items);
                }
            }
            const targetFolderId = (document.getElementById('hciMoveTargetFolder')?.value || '').trim();
            if (editId && targetFolderId !== parentFolderId) {
                const freshItems = getHomeCustomItems();
                const foundRes = findCustomItemAndParent(editId, freshItems);
                if (foundRes && foundRes.item) {
                    const movedItem = foundRes.list.splice(foundRes.index, 1)[0];
                    if (targetFolderId) {
                        const destRes = findCustomItemAndParent(targetFolderId, freshItems);
                        if (destRes && destRes.item && destRes.item.type === 'folder') {
                            if (!Array.isArray(destRes.item.children)) destRes.item.children = [];
                            destRes.item.children.push(movedItem);
                        } else {
                            freshItems.push(movedItem);
                        }
                    } else {
                        freshItems.push(movedItem);
                    }
                    saveHomeCustomItems(freshItems);
                    if (activeHomeFolderKey) renderHomeFolderViewerModal(activeHomeFolderKey);
                }
            }
            closeHomeCustomItemModal();
            showToast(editId ? 'Elemento actualizado' : 'Elemento añadido al inicio');
        }

        async function deleteHomeCustomItem(key, parentFolderKey = null) {
            const ok = (typeof suiteConfirm === 'function')
                ? await suiteConfirm('¿Eliminar este elemento personalizado?', { title: 'Eliminar elemento', okText: 'Eliminar', danger: true })
                : confirm('¿Eliminar este elemento?');
            if (!ok) return;

            const items = getHomeCustomItems();
            if (parentFolderKey) {
                const folder = items.find(i => i.key === parentFolderKey);
                if (folder && Array.isArray(folder.children)) {
                    folder.children = folder.children.filter(c => c.key !== key);
                    saveHomeCustomItems(items);
                    renderHomeFolderViewerModal(parentFolderKey);
                }
            } else {
                saveHomeCustomItems(items.filter(i => i.key !== key));
            }
            showToast('Elemento eliminado');
        }

        function openHomeFolderViewerModal(folderKey, pushParent = false) {
            if (pushParent && activeHomeFolderKey && activeHomeFolderKey !== folderKey) {
                homeFolderNavStack.push(activeHomeFolderKey);
            } else if (!pushParent) {
                homeFolderNavStack = [];
            }
            activeHomeFolderKey = folderKey;
            renderHomeFolderViewerModal(folderKey);
            document.getElementById('homeFolderViewerModal').classList.remove('hidden');
        }

        function closeHomeFolderViewerModal() {
            activeHomeFolderKey = null;
            homeFolderNavStack = [];
            document.getElementById('homeFolderViewerModal').classList.add('hidden');
        }

        function openAddInsideCurrentFolder(defaultType = 'link') {
            if (!activeHomeFolderKey) return;
            openHomeCustomItemModal(defaultType, null, activeHomeFolderKey);
        }

        function triggerCustomTargetAction(url, label) {
            const clean = String(url || '').trim();
            if (!clean) return;
            if (isWebUrl(clean)) {
                window.open(clean, '_blank', 'noopener,noreferrer');
            } else {
                if (typeof copyText === 'function') {
                    copyText(clean, `Ruta copiada: ${label} (pégala en el Explorador con Win+E)`);
                } else if (navigator.clipboard) {
                    navigator.clipboard.writeText(clean);
                    showToast(`Ruta copiada: ${clean}`);
                }
            }
        }

        function renderHomeFolderViewerModal(folderKey) {
            const found = findCustomItemAndParent(folderKey);
            const folder = found ? found.item : null;
            if (!folder) return;
            const theme = getHomeCardTheme(folder.color);
            document.getElementById('hfvTitle').innerText = folder.label || 'Carpeta';
            document.getElementById('hfvSub').innerText = folder.sub || '';
            const backBtn = document.getElementById('hfvBackBtn');
            if (backBtn) backBtn.classList.toggle('hidden', homeFolderNavStack.length === 0);

            const iconBox = document.getElementById('hfvIconBox');
            if (iconBox) {
                iconBox.className = `w-10 h-10 rounded-xl ${theme.icon} flex items-center justify-center text-lg flex-shrink-0`;
                iconBox.innerHTML = `<i class="${escapeHtml(folder.icon || 'fa-solid fa-folder-open')}"></i>`;
            }
            const grid = document.getElementById('hfvItemsGrid');
            const children = Array.isArray(folder.children) ? folder.children : [];
            if (children.length === 0) {
                grid.innerHTML = '<div class="col-span-full py-8 text-center text-xs text-gray-400 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl">Esta carpeta está vacía. Pulsa <strong>+ Enlace / ruta</strong> o <strong>Subcarpeta</strong> arriba para añadir elementos.</div>';
                return;
            }
            grid.innerHTML = children.map(ch => {
                const cTheme = getHomeCardTheme(ch.color);
                const isSubFolder = ch.type === 'folder';
                const isWeb = !isSubFolder && isWebUrl(ch.url);
                const clickAction = isSubFolder
                    ? `openHomeFolderViewerModal('${escapeJs(ch.key)}', true)`
                    : `triggerCustomTargetAction('${escapeJs(ch.url)}', '${escapeJs(ch.label)}')`;
                const subCount = isSubFolder && Array.isArray(ch.children) ? ch.children.length : 0;
                return `
                    <div draggable="true" data-child-key="${escapeHtml(ch.key)}" onclick="${clickAction}" class="group relative p-3.5 ${cTheme.card} border rounded-xl shadow-2xs hover:shadow-md transition cursor-pointer flex items-start gap-3">
                        <div class="w-9 h-9 ${cTheme.icon} rounded-lg flex items-center justify-center text-sm flex-shrink-0">
                            <i class="${escapeHtml(ch.icon || (isSubFolder ? 'fa-solid fa-folder' : (isWeb ? 'fa-solid fa-globe' : 'fa-solid fa-link')))}"></i>
                        </div>
                        <div class="min-w-0 flex-1 pr-6">
                            <div class="font-bold text-xs text-gray-900 dark:text-white truncate flex items-center gap-1">
                                <span>${escapeHtml(ch.label)}</span>
                                <i class="fa-solid ${isSubFolder ? 'fa-folder-open text-amber-500' : (isWeb ? 'fa-arrow-up-right-from-square' : 'fa-copy')} text-[9px] opacity-70"></i>
                            </div>
                            ${ch.sub ? `<div class="text-[11px] ${cTheme.sub} truncate">${escapeHtml(ch.sub)}</div>` : ''}
                            <div class="text-[10px] font-mono text-gray-400 truncate mt-0.5" title="${escapeHtml(isSubFolder ? subCount + ' elemento(s)' : ch.url)}">${escapeHtml(isSubFolder ? subCount + ' elemento(s)' : ch.url)}</div>
                        </div>
                        <div class="opacity-75 sm:opacity-0 sm:group-hover:opacity-100 absolute top-1.5 right-1.5 flex items-center gap-0.5" onclick="event.stopPropagation()">
                            <button type="button" onclick="openHomeCustomItemModal('${ch.type || 'link'}', '${escapeJs(ch.key)}', '${escapeJs(folderKey)}')" class="p-1 text-gray-500 hover:text-emerald-600 rounded" title="Editar"><i class="fa-solid fa-pen text-[10px]"></i></button>
                            <button type="button" onclick="deleteHomeCustomItem('${escapeJs(ch.key)}', '${escapeJs(folderKey)}')" class="p-1 text-gray-400 hover:text-red-500 rounded" title="Eliminar"><i class="fa-solid fa-trash-can text-[10px]"></i></button>
                        </div>
                    </div>
                `;
            }).join('');
            initFolderChildrenDragAndDrop(folderKey);
        }

// --- Mejoras v48: Subcarpetas, Drag & Drop interno y Exportar/Importar enlaces ---
        let homeFolderNavStack = [];
        let draggedFolderChildKey = null;

        function findCustomItemAndParent(targetKey, list = null, parentObj = null) {
            const arr = list || getHomeCustomItems();
            for (let i = 0; i < arr.length; i++) {
                const item = arr[i];
                if (item.key === targetKey) {
                    return { item, parent: parentObj, list: arr, index: i };
                }
                if (item.type === 'folder' && Array.isArray(item.children)) {
                    const deep = findCustomItemAndParent(targetKey, item.children, item);
                    if (deep) return deep;
                }
            }
            return null;
        }

        function flattenAllHomeCustomItems(list = null, folderPath = '') {
            const arr = list || getHomeCustomItems();
            const out = [];
            arr.forEach(item => {
                out.push({ item, folderPath });
                if (item.type === 'folder' && Array.isArray(item.children)) {
                    const nextPath = folderPath ? `${folderPath} / ${item.label}` : item.label;
                    out.push(...flattenAllHomeCustomItems(item.children, nextPath));
                }
            });
            return out;
        }

        function exportHomeCustomItemsJson() {
            const items = getHomeCustomItems();
            const payload = {
                app: 'Solivent_Home_Custom_Items',
                version: 'v48',
                exportedAt: new Date().toISOString(),
                items
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `accesos_directos_carpetas_solivent_${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast('Accesos directos y carpetas exportados');
        }

        function importHomeCustomItemsJson(e) {
            const file = e.target && e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    const incoming = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.items) ? parsed.items : null);
                    if (!incoming) {
                        showToast('El archivo JSON no contiene accesos directos válidos');
                        return;
                    }
                    const current = getHomeCustomItems();
                    const replace = confirm('¿Reemplazar tus accesos directos y carpetas actuales?\n\n• ACEPTAR = Reemplazar todo\n• CANCELAR = Combinar (añadir sin borrar los actuales)');
                    if (replace) {
                        saveHomeCustomItems(incoming);
                    } else {
                        const existingKeys = new Set(current.map(x => x.key));
                        const merged = [...current];
                        incoming.forEach(item => {
                            if (item && !existingKeys.has(item.key)) {
                                merged.push(item);
                            }
                        });
                        saveHomeCustomItems(merged);
                    }
                    showToast('Accesos directos y carpetas importados');
                } catch (err) {
                    showToast('Error al leer el archivo JSON');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        }

        function navigateBackHomeFolder() {
            if (homeFolderNavStack.length > 0) {
                const prevKey = homeFolderNavStack.pop();
                activeHomeFolderKey = prevKey;
                renderHomeFolderViewerModal(prevKey);
            } else {
                closeHomeFolderViewerModal();
            }
        }

        function initFolderChildrenDragAndDrop(folderKey) {
            const cards = document.querySelectorAll('#hfvItemsGrid [data-child-key]');
            cards.forEach(card => {
                card.addEventListener('dragstart', (e) => {
                    draggedFolderChildKey = card.getAttribute('data-child-key');
                    card.classList.add('opacity-40');
                    e.dataTransfer.effectAllowed = 'move';
                });
                card.addEventListener('dragend', () => {
                    card.classList.remove('opacity-40');
                    cards.forEach(c => c.classList.remove('ring-2', 'ring-brand-500'));
                    draggedFolderChildKey = null;
                });
                card.addEventListener('dragover', (e) => {
                    e.preventDefault();
                    if (card.getAttribute('data-child-key') !== draggedFolderChildKey) {
                        card.classList.add('ring-2', 'ring-brand-500');
                    }
                });
                card.addEventListener('dragleave', () => {
                    card.classList.remove('ring-2', 'ring-brand-500');
                });
                card.addEventListener('drop', (e) => {
                    e.preventDefault();
                    card.classList.remove('ring-2', 'ring-brand-500');
                    const targetKey = card.getAttribute('data-child-key');
                    if (draggedFolderChildKey && targetKey && draggedFolderChildKey !== targetKey) {
                        const rootItems = getHomeCustomItems();
                        const res = findCustomItemAndParent(folderKey, rootItems);
                        if (res && res.item && Array.isArray(res.item.children)) {
                            const fromIdx = res.item.children.findIndex(c => c.key === draggedFolderChildKey);
                            const toIdx = res.item.children.findIndex(c => c.key === targetKey);
                            if (fromIdx !== -1 && toIdx !== -1) {
                                const [moved] = res.item.children.splice(fromIdx, 1);
                                res.item.children.splice(toIdx, 0, moved);
                                saveHomeCustomItems(rootItems);
                                renderHomeFolderViewerModal(folderKey);
                            }
                        }
                    }
                });
            });
        }

        // --- Mejoras v50: Favoritos (estrella), Separadores visuales y Mover entre carpetas ---
        const HOME_FAVORITES_KEY = 'solivent_home_favorites_v1';

        function getHomeFavorites() {
            try {
                const raw = localStorage.getItem(HOME_FAVORITES_KEY);
                const parsed = raw ? JSON.parse(raw) : [];
                return Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                return [];
            }
        }

        function saveHomeFavorites(favKeys) {
            localStorage.setItem(HOME_FAVORITES_KEY, JSON.stringify(Array.from(new Set(favKeys || []))));
        }

        function toggleHomeFavorite(key) {
            const favs = new Set(getHomeFavorites());
            if (favs.has(key)) favs.delete(key);
            else favs.add(key);
            saveHomeFavorites(Array.from(favs));
            renderHomeModules();
            showToast(favs.has(key) ? 'Fijado en Favoritos' : 'Quitado de Favoritos');
        }

        function addHomeSectionSeparator() {
            const title = prompt('Nombre de la sección / separador (ej: Gestión Diaria, Taller, Enlaces Servidor):', 'Nueva sección');
            if (!title || !title.trim()) return;
            const items = getHomeCustomItems();
            items.push({
                key: 'sep_' + Date.now().toString(36),
                isCustom: true,
                type: 'separator',
                label: title.trim(),
                sub: '',
                url: '',
                icon: 'fa-solid fa-grip-lines',
                color: 'default',
                children: []
            });
            saveHomeCustomItems(items);
            showToast('Separador añadido (arrástralo donde quieras)');
        }

        function editHomeSectionSeparator(key) {
            const items = getHomeCustomItems();
            const item = items.find(i => i.key === key && i.type === 'separator');
            if (!item) return;
            const next = prompt('Nuevo título del separador:', item.label || '');
            if (!next || !next.trim()) return;
            item.label = next.trim();
            saveHomeCustomItems(items);
            showToast('Separador actualizado');
        }

        function populateHciMoveTargetFolders(excludeKey = '', currentParentKey = '') {
            const sel = document.getElementById('hciMoveTargetFolder');
            if (!sel) return;
            const flat = flattenAllHomeCustomItems();
            const folders = flat.filter(({ item }) => item.type === 'folder' && item.key !== excludeKey);
            sel.innerHTML = '<option value="">Inicio (suelto en el panel principal)</option>' +
                folders.map(({ item, folderPath }) => {
                    const display = folderPath ? `${folderPath} / ${item.label}` : item.label;
                    return `<option value="${escapeHtml(item.key)}" ${item.key === (currentParentKey || '') ? 'selected' : ''}>Carpeta: ${escapeHtml(display)}</option>`;
                }).join('');
        }



        // =========================================================================
        // MEJORAS v54: FAVORITOS EN CABECERA, ATAJO GLOBAL ESC Y AVISO CARPETAS
        // =========================================================================
        function renderModuleNavFavoritesBar() {
            const bar = document.getElementById('moduleNavFavoritesBar');
            if (!bar) return;
            const favKeys = (typeof getHomeFavorites === 'function') ? getHomeFavorites() : [];
            const validFavs = favKeys
                .map(k => (typeof MODULE_CONFIG !== 'undefined' ? MODULE_CONFIG.find(m => m.key === k) : null))
                .filter(m => m && ((typeof isModuleAllowedForActiveUser === 'function') ? isModuleAllowedForActiveUser(m.key) : true));

            if (validFavs.length === 0) {
                bar.classList.add('hidden');
                bar.innerHTML = '';
                return;
            }
            bar.classList.remove('hidden');
            bar.innerHTML = validFavs.map(m => {
                const isActive = (typeof activeTabKey !== 'undefined' && activeTabKey === m.key);
                const shortLabel = m.label.split(' ')[0];
                return `<button type="button" onclick="switchTab('${escapeJs(m.key)}')" title="${escapeHtml(m.label)}" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 ${isActive ? 'bg-brand-600 text-white shadow-xs' : 'bg-gray-50 hover:bg-brand-50 dark:bg-gray-700/60 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600'}">
                    <i class="${m.icon} ${isActive ? '' : 'text-brand-600 dark:text-brand-400'}"></i>
                    <span class="hidden md:inline">${escapeHtml(shortLabel)}</span>
                </button>`;
            }).join('');
        }

        // Atajo global Escape: cierra el modal visible con mayor prioridad (z-index)
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            const openModals = Array.from(document.querySelectorAll('div.fixed.inset-0:not(.hidden)'));
            if (openModals.length === 0) return;

            const getZ = (el) => {
                const z = parseInt(window.getComputedStyle(el).zIndex, 10);
                return Number.isFinite(z) ? z : 0;
            };
            openModals.sort((a, b) => getZ(b) - getZ(a));
            const top = openModals[0];
            if (!top || !top.id) return;

            if (top.id === 'suiteDialogModal' && typeof closeSuiteDialog === 'function') { closeSuiteDialog(null); return; }
            if (top.id === 'globalSearchModal' && typeof closeGlobalSearchModal === 'function') { closeGlobalSearchModal(); return; }
            if (top.id === 'mailComposeModal' && typeof closeSuiteMailCompose === 'function') { closeSuiteMailCompose(); return; }
            if (top.id === 'quickMessageModal' && typeof closeQuickMessageModal === 'function') { closeQuickMessageModal(); return; }
            if (top.id === 'noteModal' && typeof closeNoteModal === 'function') { closeNoteModal(); return; }
            if (top.id === 'contactModal' && typeof closeContactModal === 'function') { closeContactModal(); return; }
            if (top.id === 'platformModal' && typeof closePlatformModal === 'function') { closePlatformModal(); return; }
            if (top.id === 'groupModal' && typeof closeGroupModal === 'function') { closeGroupModal(); return; }
            if (top.id === 'fcPdfViewerModal' && typeof closeFacturaPdfViewer === 'function') { closeFacturaPdfViewer(); return; }
            if (top.id === 'projectDetailModal' && typeof closeProjectDetailModal === 'function') { closeProjectDetailModal(); return; }
            if (top.id === 'projectFormModal' && typeof closeProjectFormModal === 'function') { closeProjectFormModal(); return; }
            if (top.id === 'homeFolderViewerModal' && typeof closeHomeFolderViewerModal === 'function') { closeHomeFolderViewerModal(); return; }
            if (top.id === 'homeCustomItemModal' && typeof closeHomeCustomItemModal === 'function') { closeHomeCustomItemModal(); return; }

            top.classList.add('hidden');
        });

        // Ampliar updateGlobalSyncBadge para avisar si Proyectos o Facturas de Compra tienen carpeta desconectada
        const _origUpdateGlobalSyncBadge = (typeof updateGlobalSyncBadge === 'function') ? updateGlobalSyncBadge : null;
        if (_origUpdateGlobalSyncBadge) {
            updateGlobalSyncBadge = function() {
                _origUpdateGlobalSyncBadge();
                const badge = document.getElementById('suiteGlobalSyncBadge');
                const dot = document.getElementById('suiteGlobalSyncDot');
                const txt = document.getElementById('suiteGlobalSyncText');
                if (!badge || !dot || !txt || !navigator.onLine) return;
                const prjDisc = (typeof prjRootDirHandle !== 'undefined' && !prjRootDirHandle);
                const fcDisc = (typeof fcRootDirHandle !== 'undefined' && !fcRootDirHandle);
                const prjAllowed = (typeof isModuleAllowedForActiveUser === 'function') ? isModuleAllowedForActiveUser('proyectos') : true;
                const fcAllowed = (typeof isModuleAllowedForActiveUser === 'function') ? isModuleAllowedForActiveUser('facturas_compra') : true;
                if ((prjDisc && prjAllowed) || (fcDisc && fcAllowed)) {
                    const missing = [];
                    if (prjDisc && prjAllowed) missing.push('Proyectos');
                    if (fcDisc && fcAllowed) missing.push('Facturas');
                    badge.title = 'Carpeta de servidor pendiente de vincular en: ' + missing.join(', ');
                }
            };
        }

        // Actualizar barra de favoritos al cambiar de módulo
        const _origSwitchTabV54 = (typeof switchTab === 'function') ? switchTab : null;
        if (_origSwitchTabV54) {
            switchTab = function(tabKey) {
                _origSwitchTabV54(tabKey);
                renderModuleNavFavoritesBar();
            };
        }


        // =========================================================================
        // MEJORAS v55: HELPER suiteAlert() UNIFICADO CON ESTILO DE LA SUITE
        // =========================================================================
        function suiteAlert(message, opts = {}) {
            return new Promise(resolve => {
                const modal = document.getElementById('suiteDialogModal');
                if (!modal) {
                    window.alert(message);
                    resolve();
                    return;
                }
                _suiteDialogResolve = () => resolve();
                _suiteDialogMode = 'alert';
                document.getElementById('suiteDialogTitle').innerText = opts.title || 'Aviso';
                document.getElementById('suiteDialogMessage').innerText = String(message || '');
                document.getElementById('suiteDialogInputWrap').classList.add('hidden');
                const okBtn = document.getElementById('suiteDialogOkBtn');
                okBtn.innerText = opts.okText || 'Entendido';
                okBtn.className = 'px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-xs';
                const iconBox = document.getElementById('suiteDialogIcon');
                if (iconBox) {
                    iconBox.className = 'w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-brand-600 dark:text-brand-400 flex items-center justify-center text-lg';
                    iconBox.innerHTML = '<i class="fa-solid fa-circle-info"></i>';
                }
                modal.classList.remove('hidden');
                setTimeout(() => okBtn.focus(), 40);
            });
        }
