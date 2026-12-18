// ============================================================================
// MÓDULO: PLANIFICACIÓN SEMANAL DE CUADRILLAS (js/planificacion.js)
// Totalmente autónomo, persistencia en localStorage, sin alterar otros módulos
// ============================================================================

(function () {
    const STORAGE_KEY = 'suite_planificacion_cuadrillas_v1';

    const DEFAULT_PERSONAL = [
        // Responsables / Técnicos (2)
        { id: 'p_eva', nombre: 'Eva Palanca', rol: 'Responsable/Técnico', aptitudes: ['Oficial'], vehiculo: '', limitaciones: '' },
        { id: 'p_jesus_s', nombre: 'Jesús Sierra', rol: 'Responsable/Técnico', aptitudes: ['Oficial'], vehiculo: '', limitaciones: '' },
        // Operarios (17)
        { id: 'p_aiman', nombre: 'Aiman Ibrahim', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_christian', nombre: 'Christian Esquerdo', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_eric', nombre: 'Eric Wilde', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_fernando', nombre: 'Fernando Juana', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_iacov', nombre: 'Iacov Ioan Danila', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_ivan', nombre: 'Iván Sanz', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_javier', nombre: 'Javier Monasterio', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_jesus_a', nombre: 'Jesús Alagarda', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_jose_v', nombre: 'José Vicente Lloris', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_juanma', nombre: 'Juanma Martínez', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_leo', nombre: 'Leo Arita', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_moises', nombre: 'Moisés Alagarda', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_narcis', nombre: 'Narcís Stan', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_pablo', nombre: 'Pablo Expósito', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_pasquale', nombre: 'Pasquale Panzarino', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_pedro', nombre: 'Pedro Paval', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_teo', nombre: 'Teo Croitoru', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' }
    ];

    const DEFAULT_REQUISITOS = [
        'Oficial',
        'Altura',
        'Fitosanitarios',
        'Sensible a la lluvia',
        'Carnet C / Camión',
        'Poda en altura',
        'Maquinaria pesada'
    ];

    const DEFAULT_VEHICULOS = [
        'Furgoneta 1',
        'Furgoneta 2',
        'Camión Cesta',
        'Camioneta Volquete',
        'Turismo Técnico'
    ];

    const ACCIONES_TIPO = [
        'Reasignar personal',
        'Mover de día',
        'Cambiar vehículo',
        'Notificar cliente',
        'Cancelar / Posponer tarea',
        'Añadir turno extra',
        'Revisar seguridad / descanso',
        'Sustituir maquinaria'
    ];

    const DEFAULT_IMPREVISTOS = [
        { id: 'imp_1', nombre: 'Baja/salida súbita', acciones: ['Reasignar personal', 'Revisar seguridad / descanso'] },
        { id: 'imp_2', nombre: 'Lluvia', acciones: ['Mover de día', 'Cancelar / Posponer tarea', 'Notificar cliente'] },
        { id: 'imp_3', nombre: 'Urgencia de cliente', acciones: ['Reasignar personal', 'Añadir turno extra', 'Notificar cliente'] },
        { id: 'imp_4', nombre: 'Trabajo se alarga/acaba antes', acciones: ['Añadir turno extra', 'Mover de día', 'Notificar cliente'] },
        { id: 'imp_5', nombre: 'Avería de vehículo', acciones: ['Cambiar vehículo', 'Mover de día'] },
        { id: 'imp_6', nombre: 'Falta alquiler/máquina externa', acciones: ['Sustituir maquinaria', 'Mover de día', 'Notificar cliente'] },
        { id: 'imp_7', nombre: 'Avería de máquina en obra', acciones: ['Sustituir maquinaria', 'Reasignar personal'] },
        { id: 'imp_8', nombre: 'Cliente llega tarde', acciones: ['Notificar cliente', 'Añadir turno extra'] }
    ];

    function getMonday(d) {
        const dt = new Date(d);
        const day = dt.getDay();
        const diff = dt.getDate() - day + (day === 0 ? -6 : 1);
        dt.setDate(diff);
        dt.setHours(0, 0, 0, 0);
        return dt;
    }

    function formatISO(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function addDays(iso, days) {
        const d = new Date(iso + 'T00:00:00');
        d.setDate(d.getDate() + days);
        return formatISO(d);
    }

    function formatShortES(iso) {
        const d = new Date(iso + 'T00:00:00');
        return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
    }

    function esc(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                return {
                    weekStart: parsed.weekStart || formatISO(getMonday(new Date())),
                    showTarde: Boolean(parsed.showTarde),
                    showNoche: Boolean(parsed.showNoche),
                    showFindes: Boolean(parsed.showFindes),
                    forceVehiculos: Boolean(parsed.forceVehiculos),
                    personal: Array.isArray(parsed.personal) && parsed.personal.length ? parsed.personal : [...DEFAULT_PERSONAL],
                    requisitos: Array.isArray(parsed.requisitos) ? parsed.requisitos : [...DEFAULT_REQUISITOS],
                    vehiculos: Array.isArray(parsed.vehiculos) ? parsed.vehiculos : [...DEFAULT_VEHICULOS],
                    imprevistos: Array.isArray(parsed.imprevistos) ? parsed.imprevistos : [...DEFAULT_IMPREVISTOS],
                    asignaciones: Array.isArray(parsed.asignaciones) ? parsed.asignaciones : [],
                    historialImprevistos: Array.isArray(parsed.historialImprevistos) ? parsed.historialImprevistos : []
                };
            }
        } catch (e) {
            console.warn('Error cargando planificación:', e);
        }
        return {
            weekStart: formatISO(getMonday(new Date())),
            showTarde: false,
            showNoche: false,
            showFindes: false,
            forceVehiculos: false,
            personal: JSON.parse(JSON.stringify(DEFAULT_PERSONAL)),
            requisitos: [...DEFAULT_REQUISITOS],
            vehiculos: [...DEFAULT_VEHICULOS],
            imprevistos: JSON.parse(JSON.stringify(DEFAULT_IMPREVISTOS)),
            asignaciones: [],
            historialImprevistos: []
        };
    }

    let state = loadState();
    let activeSubView = 'calendario'; // 'calendario' | 'personal' | 'catalogos'
    let pendingSavePayload = null;
    let pendingAlerts = [];

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {
            console.warn('Error guardando planificación:', e);
        }
    }

    function injectPrintStyles() {
        if (document.getElementById('planificacion-print-styles')) return;
        const style = document.createElement('style');
        style.id = 'planificacion-print-styles';
        style.textContent = `
            @media print {
                @page {
                    size: A4 landscape;
                    margin: 8mm;
                }
                body * {
                    visibility: hidden !important;
                }
                #sectionPlanificacion,
                #sectionPlanificacion * {
                    visibility: visible !important;
                }
                #sectionPlanificacion {
                    position: absolute !important;
                    left: 0 !important;
                    top: 0 !important;
                    width: 100% !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    background: #ffffff !important;
                    color: #111827 !important;
                }
                .plan-no-print {
                    display: none !important;
                }
                #planCalendarPrintArea {
                    width: 100% !important;
                    border: none !important;
                    box-shadow: none !important;
                }
                #planCalendarPrintArea table {
                    font-size: 9px !important;
                    border-collapse: collapse !important;
                    width: 100% !important;
                }
                #planCalendarPrintArea th,
                #planCalendarPrintArea td {
                    border: 1px solid #cbd5e1 !important;
                    padding: 4px !important;
                    vertical-align: top !important;
                }
                .plan-task-card {
                    border: 1px solid #94a3b8 !important;
                    background: #f8fafc !important;
                    color: #0f172a !important;
                    break-inside: avoid;
                    page-break-inside: avoid;
                }
            }
        `;
        document.head.appendChild(style);
    }

    function getVisibleDays() {
        const names = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
        const count = state.showFindes ? 7 : 5;
        const days = [];
        for (let i = 0; i < count; i++) {
            const iso = addDays(state.weekStart, i);
            days.push({ index: i, label: names[i], iso, shortDate: formatShortES(iso), isWeekend: i >= 5 });
        }
        return days;
    }

    function getVisibleTurnos() {
        const turnos = [
            { key: 'manana', label: 'Mañana (7:30–15:30)', badge: 'Almuerzo flexible 30m', bg: 'bg-sky-50 dark:bg-sky-950/30', border: 'border-sky-200 dark:border-sky-800' }
        ];
        if (state.showTarde) {
            turnos.push({ key: 'tarde', label: 'Tarde (15:30–22:00)', badge: 'Turno ampliado', bg: 'bg-amber-50 dark:bg-amber-950/30', border: 'border-amber-200 dark:border-amber-800' });
        }
        if (state.showNoche) {
            turnos.push({ key: 'noche', label: 'Noche (22:00–06:00)', badge: '⚠ Descanso post-nocturno', bg: 'bg-indigo-50 dark:bg-indigo-950/30', border: 'border-indigo-200 dark:border-indigo-800' });
        }
        return turnos;
    }

    function checkAlerts(asig) {
        const alerts = [];
        const assignedPeople = state.personal.filter(p => asig.operariosIds.includes(p.id));
        const opCount = assignedPeople.length;

        // 1. Min / Max operarios
        if (asig.minOp && opCount < Number(asig.minOp)) {
            alerts.push(`Faltan operarios: se requiere un mínimo de ${asig.minOp} y hay ${opCount}.`);
        }
        if (asig.maxOp && opCount > Number(asig.maxOp)) {
            alerts.push(`Exceso de operarios: el máximo recomendado es ${asig.maxOp} y hay ${opCount}.`);
        }

        // 2. Requisitos / aptitudes
        (asig.requisitos || []).forEach(req => {
            if (req === 'Sensible a la lluvia') {
                alerts.push('Requisito "Sensible a la lluvia": revisar previsión meteorológica.');
            } else {
                const hasQualified = assignedPeople.some(p => (p.aptitudes || []).includes(req));
                if (!hasQualified) {
                    alerts.push(`Ningún operario asignado tiene el requisito "${req}".`);
                }
            }
        });

        // 3. Limitaciones / Observaciones de seguridad del personal
        assignedPeople.forEach(p => {
            if (p.limitaciones && p.limitaciones.trim()) {
                alerts.push(`Seguridad (${p.nombre}): ${p.limitaciones.trim()}`);
            }
        });

        // 4. Descanso post-nocturno
        if (asig.turno === 'manana') {
            const prevDay = addDays(asig.fecha, -1);
            const workedNightPrev = state.asignaciones.filter(a => a.id !== asig.id && a.fecha === prevDay && a.turno === 'noche');
            if (workedNightPrev.length) {
                const nightIds = new Set(workedNightPrev.flatMap(a => a.operariosIds || []));
                assignedPeople.forEach(p => {
                    if (nightIds.has(p.id)) {
                        alerts.push(`Descanso post-nocturno: ${p.nombre} tiene turno de NOCHE el día anterior (${formatShortES(prevDay)}).`);
                    }
                });
            }
        }
        if (asig.turno === 'noche') {
            alerts.push('Turno nocturno activo: recuerda planificar el descanso post-nocturno del equipo.');
        }

        // 5. Control de vehículos (aviso suave por defecto + opción forzar)
        if (asig.vehiculo) {
            const clash = state.asignaciones.find(a =>
                a.id !== asig.id &&
                a.fecha === asig.fecha &&
                a.turno === asig.turno &&
                a.vehiculo === asig.vehiculo
            );
            if (clash) {
                const prefix = state.forceVehiculos ? '[FORZADO] ' : '';
                alerts.push(`${prefix}El vehículo "${asig.vehiculo}" ya está asignado en "${clash.titulo}" (${formatShortES(asig.fecha)} - ${asig.turno}).`);
            }
        }

        // 6. Solapamiento de persona en mismo día y turno
        assignedPeople.forEach(p => {
            const clashP = state.asignaciones.find(a =>
                a.id !== asig.id &&
                a.fecha === asig.fecha &&
                a.turno === asig.turno &&
                (a.operariosIds || []).includes(p.id)
            );
            if (clashP) {
                alerts.push(`${p.nombre} ya está asignado/a a "${clashP.titulo}" en ese mismo día y turno.`);
            }
        });

        return alerts;
    }

    // ---------- RENDER PRINCIPAL ----------
    function renderModule() {
        const container = document.getElementById('sectionPlanificacion');
        if (!container) return;
        injectPrintStyles();

        const weekEnd = addDays(state.weekStart, state.showFindes ? 6 : 4);

        container.innerHTML = `
            <div class="space-y-4">
                <!-- Barra superior de herramientas -->
                <div class="plan-no-print bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <div class="flex flex-wrap items-center gap-2">
                            <button type="button" onclick="planSetSubView('calendario')"
                                class="px-3 py-1.5 rounded-lg text-sm font-semibold transition ${activeSubView === 'calendario' ? 'bg-brand-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200'}">
                                <i class="fa-solid fa-calendar-week mr-1.5"></i>Calendario Semanal
                            </button>
                            <button type="button" onclick="planSetSubView('personal')"
                                class="px-3 py-1.5 rounded-lg text-sm font-semibold transition ${activeSubView === 'personal' ? 'bg-brand-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200'}">
                                <i class="fa-solid fa-users mr-1.5"></i>Personal (${state.personal.length})
                            </button>
                            <button type="button" onclick="planSetSubView('catalogos')"
                                class="px-3 py-1.5 rounded-lg text-sm font-semibold transition ${activeSubView === 'catalogos' ? 'bg-brand-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200'}">
                                <i class="fa-solid fa-sliders mr-1.5"></i>Requisitos y Vehículos
                            </button>
                        </div>

                        <div class="flex flex-wrap items-center gap-2">
                            <button type="button" onclick="planOpenImprevistoModal()"
                                class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-600 text-white shadow-sm transition">
                                ⚡ Imprevisto
                            </button>
                            <button type="button" onclick="planOpenAsignacionModal()"
                                class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition">
                                <i class="fa-solid fa-plus mr-1"></i>Nueva Asignación
                            </button>
                            <button type="button" onclick="planPrintCalendar()"
                                class="px-3.5 py-1.5 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition">
                                <i class="fa-solid fa-print mr-1.5"></i>Imprimir
                            </button>
                        </div>
                    </div>

                    ${activeSubView === 'calendario' ? `
                    <div class="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-3">
                        <!-- Navegación de semana -->
                        <div class="flex items-center gap-2">
                            <button type="button" onclick="planShiftWeek(-7)" class="px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 text-sm">
                                <i class="fa-solid fa-chevron-left"></i>
                            </button>
                            <span class="text-sm font-semibold text-gray-800 dark:text-gray-100 min-w-[190px] text-center">
                                Semana: ${formatShortES(state.weekStart)} – ${formatShortES(weekEnd)}
                            </span>
                            <button type="button" onclick="planShiftWeek(7)" class="px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 text-sm">
                                <i class="fa-solid fa-chevron-right"></i>
                            </button>
                            <button type="button" onclick="planGoToday()" class="px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 text-xs font-medium">
                                Hoy
                            </button>
                            <span class="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                                <i class="fa-solid fa-clock mr-1"></i>Base L–V 7:30–15:30 · Almuerzo flexible 30 min
                            </span>
                        </div>

                        <!-- Conmutadores rápidos -->
                        <div class="flex flex-wrap items-center gap-2">
                            <button type="button" onclick="planToggleFlag('showTarde')"
                                class="px-2.5 py-1 rounded-full text-xs font-semibold border transition ${state.showTarde ? 'bg-amber-500 text-white border-amber-500' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-600'}">
                                + Tarde
                            </button>
                            <button type="button" onclick="planToggleFlag('showNoche')"
                                class="px-2.5 py-1 rounded-full text-xs font-semibold border transition ${state.showNoche ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-600'}">
                                + Noche
                            </button>
                            <button type="button" onclick="planToggleFlag('showFindes')"
                                class="px-2.5 py-1 rounded-full text-xs font-semibold border transition ${state.showFindes ? 'bg-purple-600 text-white border-purple-600' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-600'}">
                                + Findes
                            </button>
                            <label class="inline-flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300 ml-2 cursor-pointer select-none">
                                <input type="checkbox" ${state.forceVehiculos ? 'checked' : ''} onchange="planToggleForceVehiculos(this.checked)" class="rounded border-gray-300 text-indigo-600">
                                Forzar disponibilidad de vehículos
                            </label>
                        </div>
                    </div>
                    ` : ''}
                </div>

                <!-- Contenido según sub-vista -->
                <div id="planSubViewBody">
                    ${activeSubView === 'calendario' ? renderCalendarView() : ''}
                    ${activeSubView === 'personal' ? renderPersonalView() : ''}
                    ${activeSubView === 'catalogos' ? renderCatalogosView() : ''}
                </div>
            </div>

            <!-- Contenedor de modales internos del módulo -->
            <div id="planModalRoot"></div>
        `;
    }

    function renderCalendarView() {
        const days = getVisibleDays();
        const turnos = getVisibleTurnos();
        const weekEnd = days[days.length - 1].iso;

        return `
            <div id="planCalendarPrintArea" class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-x-auto">
                <div class="p-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                    <div>
                        <h3 class="font-bold text-gray-900 dark:text-white text-base">Planificación Semanal de Cuadrillas</h3>
                        <p class="text-xs text-gray-500 dark:text-gray-400">
                            Semana ${formatShortES(state.weekStart)} al ${formatShortES(weekEnd)} · Jornada base L–V 7:30–15:30 (almuerzo flexible 30 min)
                            ${state.showNoche ? ' · <strong class="text-indigo-600">Aviso: Descanso post-nocturno obligatorio</strong>' : ''}
                        </p>
                    </div>
                    ${state.forceVehiculos ? '<span class="text-xs font-semibold px-2 py-0.5 rounded bg-orange-100 text-orange-800">Vehículos forzados</span>' : ''}
                </div>

                <table class="w-full min-w-[820px] table-fixed border-collapse">
                    <thead>
                        <tr class="bg-gray-50 dark:bg-gray-900/50">
                            <th class="w-36 p-2 text-left text-xs font-bold text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">Turno</th>
                            ${days.map(d => `
                                <th class="p-2 text-center text-xs font-bold ${d.isWeekend ? 'text-purple-700 dark:text-purple-300 bg-purple-50/50 dark:bg-purple-950/20' : 'text-gray-700 dark:text-gray-200'} border border-gray-200 dark:border-gray-700">
                                    <div>${d.label}</div>
                                    <div class="text-[11px] font-normal text-gray-500">${d.shortDate}</div>
                                </th>
                            `).join('')}
                        </tr>
                    </thead>
                    <tbody>
                        ${turnos.map(t => `
                            <tr>
                                <td class="p-2 align-top border border-gray-200 dark:border-gray-700 ${t.bg}">
                                    <div class="text-xs font-bold text-gray-800 dark:text-gray-100">${t.label}</div>
                                    <div class="text-[11px] text-gray-600 dark:text-gray-300 mt-1">${t.badge}</div>
                                </td>
                                ${days.map(d => {
                                    const items = state.asignaciones.filter(a => a.fecha === d.iso && a.turno === t.key);
                                    return `
                                        <td class="p-1.5 align-top border border-gray-200 dark:border-gray-700 min-h-[110px]">
                                            <div class="space-y-1.5">
                                                ${items.map(a => {
                                                    const names = (a.operariosIds || []).map(id => {
                                                        const p = state.personal.find(x => x.id === id);
                                                        return p ? p.nombre : '';
                                                    }).filter(Boolean);
                                                    const hasAlerts = a.alertasSaltadas && a.alertasSaltadas.length > 0;
                                                    return `
                                                        <div onclick="planOpenAsignacionModal('${a.id}')" class="plan-task-card cursor-pointer rounded-lg p-2 bg-gray-50 dark:bg-gray-900/60 hover:bg-sky-50 dark:hover:bg-sky-950/40 border border-gray-200 dark:border-gray-700 transition text-left">
                                                            <div class="flex items-start justify-between gap-1">
                                                                <span class="font-semibold text-xs text-gray-900 dark:text-white leading-tight">${esc(a.titulo)}</span>
                                                                ${hasAlerts ? '<span title="Alertas saltadas" class="text-[10px] text-amber-600">⚠</span>' : ''}
                                                            </div>
                                                            ${a.vehiculo ? `<div class="text-[10px] text-indigo-600 dark:text-indigo-400 mt-0.5"><i class="fa-solid fa-truck mr-0.5"></i>${esc(a.vehiculo)}</div>` : ''}
                                                            ${names.length ? `<div class="text-[10px] text-gray-600 dark:text-gray-300 mt-1 leading-snug">${names.map(esc).join(', ')}</div>` : '<div class="text-[10px] italic text-gray-400 mt-1">Sin personal</div>'}
                                                            ${(a.requisitos || []).length ? `<div class="flex flex-wrap gap-0.5 mt-1">${a.requisitos.map(r => `<span class="text-[9px] px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">${esc(r)}</span>`).join('')}</div>` : ''}
                                                        </div>
                                                    `;
                                                }).join('')}
                                                <button type="button" onclick="planOpenAsignacionModal(null, '${d.iso}', '${t.key}')"
                                                    class="plan-no-print w-full py-1 rounded border border-dashed border-gray-300 dark:border-gray-600 text-[11px] text-gray-400 hover:text-emerald-600 hover:border-emerald-400 transition">
                                                    + Añadir
                                                </button>
                                            </div>
                                        </td>
                                    `;
                                }).join('')}
                            </tr>
                        `).join('')}
                    </tbody>
                </table>

                ${state.historialImprevistos.length ? `
                    <div class="p-3 border-t border-gray-200 dark:border-gray-700 bg-amber-50/40 dark:bg-amber-950/10">
                        <div class="text-xs font-bold text-amber-800 dark:text-amber-300 mb-1">⚡ Registro reciente de imprevistos</div>
                        <div class="space-y-1">
                            ${state.historialImprevistos.slice(0, 5).map(h => `
                                <div class="text-[11px] text-gray-700 dark:text-gray-300">
                                    <span class="font-semibold">${esc(h.fecha)}</span> · <strong>${esc(h.tipo)}</strong> — Acciones: ${esc(h.acciones.join(', '))} ${h.nota ? `(${esc(h.nota)})` : ''}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
            </div>
        `;
    }

    function renderPersonalView() {
        const resp = state.personal.filter(p => p.rol === 'Responsable/Técnico');
        const ops = state.personal.filter(p => p.rol !== 'Responsable/Técnico');

        return `
            <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 class="font-bold text-gray-900 dark:text-white">Plantilla de Personal (${state.personal.length})</h3>
                        <p class="text-xs text-gray-500">Responsables/Técnicos: ${resp.length} · Operarios: ${ops.length}. Todo editable con limitaciones y observaciones de seguridad.</p>
                    </div>
                    <button type="button" onclick="planOpenPersonalModal()" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">
                        <i class="fa-solid fa-user-plus mr-1"></i>Alta de Personal
                    </button>
                </div>

                <div class="overflow-x-auto">
                    <table class="w-full text-sm border-collapse">
                        <thead>
                            <tr class="bg-gray-50 dark:bg-gray-900/50 text-left text-xs text-gray-600 dark:text-gray-300">
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Nombre</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Rol</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Aptitudes / Requisitos</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Vehículo habitual</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Limitaciones / Seguridad</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700 text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${state.personal.map(p => `
                                <tr class="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                                    <td class="p-2 border border-gray-200 dark:border-gray-700 font-medium text-gray-900 dark:text-white">${esc(p.nombre)}</td>
                                    <td class="p-2 border border-gray-200 dark:border-gray-700">
                                        <span class="text-xs px-2 py-0.5 rounded-full ${p.rol === 'Responsable/Técnico' ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200' : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200'}">
                                            ${esc(p.rol)}
                                        </span>
                                    </td>
                                    <td class="p-2 border border-gray-200 dark:border-gray-700">
                                        <div class="flex flex-wrap gap-1">
                                            ${(p.aptitudes || []).length ? p.aptitudes.map(a => `<span class="text-[11px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">${esc(a)}</span>`).join('') : '<span class="text-xs text-gray-400">—</span>'}
                                        </div>
                                    </td>
                                    <td class="p-2 border border-gray-200 dark:border-gray-700 text-xs">${p.vehiculo ? esc(p.vehiculo) : '<span class="text-gray-400">—</span>'}</td>
                                    <td class="p-2 border border-gray-200 dark:border-gray-700 text-xs ${p.limitaciones ? 'text-amber-700 dark:text-amber-300 font-medium' : 'text-gray-400'}">${p.limitaciones ? esc(p.limitaciones) : 'Sin limitaciones'}</td>
                                    <td class="p-2 border border-gray-200 dark:border-gray-700 text-right whitespace-nowrap">
                                        <button type="button" onclick="planOpenPersonalModal('${p.id}')" class="px-2 py-1 text-xs rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 mr-1">Editar</button>
                                        <button type="button" onclick="planDeletePersonal('${p.id}')" class="px-2 py-1 text-xs rounded bg-red-100 text-red-700 hover:bg-red-200">Baja</button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderCatalogosView() {
        return `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <!-- Requisitos -->
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-3">
                    <h3 class="font-bold text-gray-900 dark:text-white">Catálogo de Requisitos</h3>
                    <div class="flex gap-2">
                        <input id="planNewReqInput" type="text" placeholder="Ej: Carnet Carretilla, Poda..." class="flex-1 px-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        <button type="button" onclick="planAddRequisito()" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-brand-600 text-white">Añadir</button>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        ${state.requisitos.map((r, idx) => `
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                                ${esc(r)}
                                <button type="button" onclick="planRemoveRequisito(${idx})" class="hover:text-red-600 font-bold">&times;</button>
                            </span>
                        `).join('')}
                    </div>
                </div>

                <!-- Vehículos -->
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-3">
                    <h3 class="font-bold text-gray-900 dark:text-white">Control de Vehículos</h3>
                    <div class="flex gap-2">
                        <input id="planNewVehInput" type="text" placeholder="Ej: Furgoneta 3, 1234-ABC..." class="flex-1 px-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        <button type="button" onclick="planAddVehiculo()" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-brand-600 text-white">Añadir</button>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        ${state.vehiculos.map((v, idx) => `
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200">
                                ${esc(v)}
                                <button type="button" onclick="planRemoveVehiculo(${idx})" class="hover:text-red-600 font-bold">&times;</button>
                            </span>
                        `).join('')}
                    </div>
                    <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 pt-2 border-t border-gray-100 dark:border-gray-700 cursor-pointer">
                        <input type="checkbox" ${state.forceVehiculos ? 'checked' : ''} onchange="planToggleForceVehiculos(this.checked)" class="rounded border-gray-300 text-indigo-600">
                        Forzar disponibilidad de vehículos (mantiene el aviso suave pero permite doblar uso)
                    </label>
                </div>
            </div>
        `;
    }

    // ---------- MODALES ----------
    function closePlanModal() {
        const root = document.getElementById('planModalRoot');
        if (root) root.innerHTML = '';
    }

    function openAsignacionModal(id = null, defaultFecha = null, defaultTurno = 'manana') {
        const existing = id ? state.asignaciones.find(a => a.id === id) : null;
        const data = existing || {
            id: '',
            titulo: '',
            fecha: defaultFecha || state.weekStart,
            turno: defaultTurno || 'manana',
            minOp: 1,
            maxOp: 6,
            vehiculo: '',
            requisitos: [],
            operariosIds: [],
            notas: ''
        };

        const root = document.getElementById('planModalRoot');
        root.innerHTML = `
            <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onclick="if(event.target===this) planCloseModal()">
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <h3 class="font-bold text-lg text-gray-900 dark:text-white">${existing ? 'Editar Asignación' : 'Nueva Asignación de Cuadrilla'}</h3>
                        <button type="button" onclick="planCloseModal()" class="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div class="md:col-span-2">
                            <label class="block text-xs font-semibold mb-1">Obra / Cliente / Tarea *</label>
                            <input id="planAsigTitulo" type="text" value="${esc(data.titulo)}" placeholder="Ej: Poda Parque Central" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Fecha</label>
                            <input id="planAsigFecha" type="date" value="${esc(data.fecha)}" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Turno</label>
                            <select id="planAsigTurno" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                <option value="manana" ${data.turno === 'manana' ? 'selected' : ''}>Mañana (7:30–15:30 · Almuerzo 30m)</option>
                                <option value="tarde" ${data.turno === 'tarde' ? 'selected' : ''}>Tarde (15:30–22:00)</option>
                                <option value="noche" ${data.turno === 'noche' ? 'selected' : ''}>Noche (22:00–06:00 · Descanso post-nocturno)</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Mín. / Máx. Operarios</label>
                            <div class="flex gap-2">
                                <input id="planAsigMin" type="number" min="0" value="${data.minOp ?? 1}" class="w-1/2 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900" placeholder="Mín">
                                <input id="planAsigMax" type="number" min="1" value="${data.maxOp ?? 6}" class="w-1/2 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900" placeholder="Máx">
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Vehículo</label>
                            <select id="planAsigVeh" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                <option value="">— Sin vehículo —</option>
                                ${state.vehiculos.map(v => `<option value="${esc(v)}" ${data.vehiculo === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="md:col-span-2">
                            <label class="block text-xs font-semibold mb-1">Requisitos de la tarea</label>
                            <div class="flex flex-wrap gap-2">
                                ${state.requisitos.map(r => `
                                    <label class="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded border border-gray-200 dark:border-gray-700 cursor-pointer">
                                        <input type="checkbox" name="planAsigReq" value="${esc(r)}" ${(data.requisitos || []).includes(r) ? 'checked' : ''} class="rounded">
                                        ${esc(r)}
                                    </label>
                                `).join('')}
                            </div>
                        </div>
                        <div class="md:col-span-2">
                            <label class="block text-xs font-semibold mb-1">Asignar Personal (${state.personal.length})</label>
                            <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto p-2 border border-gray-200 dark:border-gray-700 rounded-lg">
                                ${state.personal.map(p => `
                                    <label class="inline-flex items-center gap-1.5 text-xs cursor-pointer truncate" title="${esc(p.nombre)}${p.limitaciones ? ' — ⚠ ' + esc(p.limitaciones) : ''}">
                                        <input type="checkbox" name="planAsigOp" value="${p.id}" ${(data.operariosIds || []).includes(p.id) ? 'checked' : ''} class="rounded">
                                        <span class="truncate">${esc(p.nombre)}</span>
                                        ${p.limitaciones ? '<span class="text-amber-500">⚠</span>' : ''}
                                    </label>
                                `).join('')}
                            </div>
                        </div>
                        <div class="md:col-span-2">
                            <label class="block text-xs font-semibold mb-1">Notas</label>
                            <input id="planAsigNotas" type="text" value="${esc(data.notas || '')}" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        </div>
                    </div>

                    <div id="planAlertBox" class="hidden rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-3 space-y-2">
                        <div class="text-xs font-bold text-amber-800 dark:text-amber-200"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Alertas detectadas (no bloqueantes):</div>
                        <ul id="planAlertList" class="text-xs text-amber-900 dark:text-amber-100 list-disc pl-4 space-y-0.5"></ul>
                        <div class="flex justify-end gap-2 pt-1">
                            <button type="button" onclick="planForceSavePending()" class="px-3 py-1 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white">
                                Saltar alerta y guardar
                            </button>
                        </div>
                    </div>

                    <div class="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-700">
                        <div>
                            ${existing ? `<button type="button" onclick="planDeleteAsignacion('${existing.id}')" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-red-100 text-red-700 hover:bg-red-200">Eliminar</button>` : ''}
                        </div>
                        <div class="flex gap-2">
                            <button type="button" onclick="planCloseModal()" class="px-3 py-1.5 rounded-lg text-sm bg-gray-100 dark:bg-gray-700">Cancelar</button>
                            <button type="button" onclick="planSaveAsignacion('${data.id || ''}')" class="px-4 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">Guardar</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function saveAsignacion(existingId) {
        const titulo = document.getElementById('planAsigTitulo').value.trim();
        if (!titulo) {
            alert('Introduce un título para la obra / tarea.');
            return;
        }
        const payload = {
            id: existingId || ('asig_' + Date.now()),
            titulo,
            fecha: document.getElementById('planAsigFecha').value || state.weekStart,
            turno: document.getElementById('planAsigTurno').value || 'manana',
            minOp: Number(document.getElementById('planAsigMin').value) || 0,
            maxOp: Number(document.getElementById('planAsigMax').value) || 0,
            vehiculo: document.getElementById('planAsigVeh').value || '',
            requisitos: Array.from(document.querySelectorAll('input[name="planAsigReq"]:checked')).map(el => el.value),
            operariosIds: Array.from(document.querySelectorAll('input[name="planAsigOp"]:checked')).map(el => el.value),
            notas: document.getElementById('planAsigNotas').value.trim(),
            alertasSaltadas: []
        };

        const alerts = checkAlerts(payload);
        if (alerts.length > 0) {
            pendingSavePayload = payload;
            pendingAlerts = alerts;
            const box = document.getElementById('planAlertBox');
            const list = document.getElementById('planAlertList');
            list.innerHTML = alerts.map(a => `<li>${esc(a)}</li>`).join('');
            box.classList.remove('hidden');
            return;
        }

        commitAsignacion(payload);
    }

    function forceSavePending() {
        if (!pendingSavePayload) return;
        pendingSavePayload.alertasSaltadas = [...pendingAlerts];
        commitAsignacion(pendingSavePayload);
        pendingSavePayload = null;
        pendingAlerts = [];
    }

    function commitAsignacion(payload) {
        const idx = state.asignaciones.findIndex(a => a.id === payload.id);
        if (idx >= 0) state.asignaciones[idx] = payload;
        else state.asignaciones.push(payload);
        saveState();
        closePlanModal();
        renderModule();
    }

    function openPersonalModal(id = null) {
        const existing = id ? state.personal.find(p => p.id === id) : null;
        const p = existing || { id: '', nombre: '', rol: 'Operario', aptitudes: [], vehiculo: '', limitaciones: '' };
        const root = document.getElementById('planModalRoot');
        root.innerHTML = `
            <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onclick="if(event.target===this) planCloseModal()">
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <h3 class="font-bold text-lg text-gray-900 dark:text-white">${existing ? 'Editar Personal' : 'Alta de Personal'}</h3>
                        <button type="button" onclick="planCloseModal()" class="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
                    </div>
                    <div class="space-y-3 text-sm">
                        <div>
                            <label class="block text-xs font-semibold mb-1">Nombre completo *</label>
                            <input id="planPersNombre" type="text" value="${esc(p.nombre)}" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Rol</label>
                            <select id="planPersRol" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                <option value="Responsable/Técnico" ${p.rol === 'Responsable/Técnico' ? 'selected' : ''}>Responsable/Técnico</option>
                                <option value="Operario" ${p.rol !== 'Responsable/Técnico' ? 'selected' : ''}>Operario</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Vehículo habitual</label>
                            <select id="planPersVeh" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                <option value="">— Ninguno —</option>
                                ${state.vehiculos.map(v => `<option value="${esc(v)}" ${p.vehiculo === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Aptitudes / Requisitos</label>
                            <div class="flex flex-wrap gap-2">
                                ${state.requisitos.map(r => `
                                    <label class="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded border border-gray-200 dark:border-gray-700 cursor-pointer">
                                        <input type="checkbox" name="planPersApt" value="${esc(r)}" ${(p.aptitudes || []).includes(r) ? 'checked' : ''} class="rounded">
                                        ${esc(r)}
                                    </label>
                                `).join('')}
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Limitaciones / Observaciones de seguridad</label>
                            <textarea id="planPersLim" rows="2" placeholder="Ej: No trabajos en altura, alergia a..." class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">${esc(p.limitaciones || '')}</textarea>
                        </div>
                    </div>
                    <div class="flex justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                        <button type="button" onclick="planCloseModal()" class="px-3 py-1.5 rounded-lg text-sm bg-gray-100 dark:bg-gray-700">Cancelar</button>
                        <button type="button" onclick="planSavePersonal('${p.id || ''}')" class="px-4 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">Guardar</button>
                    </div>
                </div>
            </div>
        `;
    }

    function openImprevistoModal() {
        const root = document.getElementById('planModalRoot');
        root.innerHTML = `
            <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onclick="if(event.target===this) planCloseModal()">
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <h3 class="font-bold text-lg text-gray-900 dark:text-white">⚡ Menú de Imprevistos (Configurable)</h3>
                        <button type="button" onclick="planCloseModal()" class="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
                    </div>

                    <div class="space-y-2">
                        <div class="text-xs font-semibold text-gray-500 uppercase">Selecciona un escenario para registrar</div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            ${state.imprevistos.map(imp => `
                                <div class="p-2.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-amber-400 bg-gray-50 dark:bg-gray-900/40 flex flex-col justify-between gap-2">
                                    <div>
                                        <div class="font-semibold text-sm text-gray-900 dark:text-white">${esc(imp.nombre)}</div>
                                        <div class="flex flex-wrap gap-1 mt-1">
                                            ${(imp.acciones || []).map(ac => `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">${esc(ac)}</span>`).join('')}
                                        </div>
                                    </div>
                                    <button type="button" onclick="planAplicarImprevisto('${imp.id}')" class="w-full py-1 rounded text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white">
                                        Aplicar / Registrar
                                    </button>
                                </div>
                            `).join('')}
                        </div>
                    </div>

                    <div class="pt-3 border-t border-gray-200 dark:border-gray-700 space-y-2">
                        <div class="text-xs font-bold text-gray-800 dark:text-gray-100">Añadir nuevo imprevisto personalizado</div>
                        <input id="planNewImpNombre" type="text" placeholder="Nombre del nuevo imprevisto..." class="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        <div class="flex flex-wrap gap-1.5">
                            ${ACCIONES_TIPO.map(ac => `
                                <label class="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-gray-200 dark:border-gray-700 cursor-pointer">
                                    <input type="checkbox" name="planNewImpAcc" value="${esc(ac)}" class="rounded">
                                    ${esc(ac)}
                                </label>
                            `).join('')}
                        </div>
                        <button type="button" onclick="planAddImprevisto()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white">
                            + Guardar nuevo imprevisto
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    // ---------- API GLOBAL ----------
    window.initPlanificacionModule = function () {
        renderModule();
    };
    window.planSetSubView = function (v) {
        activeSubView = v;
        renderModule();
    };
    window.planShiftWeek = function (days) {
        state.weekStart = addDays(state.weekStart, days);
        saveState();
        renderModule();
    };
    window.planGoToday = function () {
        state.weekStart = formatISO(getMonday(new Date()));
        saveState();
        renderModule();
    };
    window.planToggleFlag = function (flag) {
        state[flag] = !state[flag];
        saveState();
        renderModule();
    };
    window.planToggleForceVehiculos = function (checked) {
        state.forceVehiculos = Boolean(checked);
        saveState();
        renderModule();
    };
    window.planPrintCalendar = function () {
        activeSubView = 'calendario';
        renderModule();
        setTimeout(() => window.print(), 100);
    };
    window.planCloseModal = closePlanModal;
    window.planOpenAsignacionModal = openAsignacionModal;
    window.planSaveAsignacion = saveAsignacion;
    window.planForceSavePending = forceSavePending;
    window.planDeleteAsignacion = function (id) {
        state.asignaciones = state.asignaciones.filter(a => a.id !== id);
        saveState();
        closePlanModal();
        renderModule();
    };
    window.planOpenPersonalModal = openPersonalModal;
    window.planSavePersonal = function (existingId) {
        const nombre = document.getElementById('planPersNombre').value.trim();
        if (!nombre) {
            alert('Introduce el nombre.');
            return;
        }
        const obj = {
            id: existingId || ('p_' + Date.now()),
            nombre,
            rol: document.getElementById('planPersRol').value,
            vehiculo: document.getElementById('planPersVeh').value,
            aptitudes: Array.from(document.querySelectorAll('input[name="planPersApt"]:checked')).map(el => el.value),
            limitaciones: document.getElementById('planPersLim').value.trim()
        };
        const idx = state.personal.findIndex(p => p.id === obj.id);
        if (idx >= 0) state.personal[idx] = obj;
        else state.personal.push(obj);
        saveState();
        closePlanModal();
        renderModule();
    };
    window.planDeletePersonal = function (id) {
        if (!confirm('¿Dar de baja a esta persona de la lista?')) return;
        state.personal = state.personal.filter(p => p.id !== id);
        saveState();
        renderModule();
    };
    window.planAddRequisito = function () {
        const inp = document.getElementById('planNewReqInput');
        const val = inp.value.trim();
        if (!val || state.requisitos.includes(val)) return;
        state.requisitos.push(val);
        saveState();
        renderModule();
    };
    window.planRemoveRequisito = function (idx) {
        state.requisitos.splice(idx, 1);
        saveState();
        renderModule();
    };
    window.planAddVehiculo = function () {
        const inp = document.getElementById('planNewVehInput');
        const val = inp.value.trim();
        if (!val || state.vehiculos.includes(val)) return;
        state.vehiculos.push(val);
        saveState();
        renderModule();
    };
    window.planRemoveVehiculo = function (idx) {
        state.vehiculos.splice(idx, 1);
        saveState();
        renderModule();
    };
    window.planOpenImprevistoModal = openImprevistoModal;
    window.planAddImprevisto = function () {
        const nombre = document.getElementById('planNewImpNombre').value.trim();
        if (!nombre) return;
        const acciones = Array.from(document.querySelectorAll('input[name="planNewImpAcc"]:checked')).map(el => el.value);
        state.imprevistos.push({
            id: 'imp_' + Date.now(),
            nombre,
            acciones: acciones.length ? acciones : ['Reasignar personal']
        });
        saveState();
        openImprevistoModal();
    };
    window.planAplicarImprevisto = function (impId) {
        const imp = state.imprevistos.find(i => i.id === impId);
        if (!imp) return;
        const nota = prompt(`Imprevisto: ${imp.nombre}\nAcciones tipo: ${imp.acciones.join(', ')}\n\nNota breve (opcional):`, '') || '';
        state.historialImprevistos.unshift({
            fecha: new Date().toLocaleString('es-ES'),
            tipo: imp.nombre,
            acciones: imp.acciones,
            nota
        });
        saveState();
        closePlanModal();
        renderModule();
    };
})();
