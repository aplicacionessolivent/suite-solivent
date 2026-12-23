// ============================================================================
// MÓDULO: PLANIFICACIÓN SEMANAL DE CUADRILLAS (js/planificacion.js)
// Totalmente autónomo, persistencia en localStorage, sin alterar otros módulos
// ============================================================================

(function () {
    const STORAGE_KEY = 'suite_planificacion_cuadrillas_v2';
    const SYNC_META_KEY = 'suite_planificacion_sync_meta_v1';
    const DEFAULT_WORKER_URL = 'https://noisy-frog-ac9a.aplicacionessolivent.workers.dev/planificacion';
    const DEFAULT_BASE_ORIGEN = 'Ronda Auguste y Louis Lumière, 31, 46980 Paterna, Valencia';
    const DEFAULT_BASE_MAPS_URL = 'https://www.google.com/maps/place/Sol+I+Vent+Paisatges+SL/@39.551733,-0.4713472,845m/data=!3m2!1e3!4b1!4m6!3m5!1s0xd604545cd1c9727:0x61b6c605a4bfe6be!8m2!3d39.551733!4d-0.4713472!16s%2Fg%2F1tfhhr8s?entry=ttu&g_ep=EgoyMDI2MTIxNS4wIKXMDSoASAFQAw%3D%3D';

    // Festivos laborales 2026 (Nacionales + Comunitat Valenciana; editables y ampliables con fiestas locales/convenio)
    const DEFAULT_FESTIVOS = [
        { fecha: '2026-01-01', nombre: 'Año Nuevo', tipo: 'Nacional' },
        { fecha: '2026-01-06', nombre: 'Epifanía del Señor', tipo: 'Nacional' },
        { fecha: '2026-03-19', nombre: 'San José', tipo: 'Autonómico (CV)' },
        { fecha: '2026-04-03', nombre: 'Viernes Santo', tipo: 'Nacional' },
        { fecha: '2026-04-06', nombre: 'Lunes de Pascua', tipo: 'Autonómico (CV)' },
        { fecha: '2026-05-01', nombre: 'Fiesta del Trabajo', tipo: 'Nacional' },
        { fecha: '2026-06-24', nombre: 'San Juan', tipo: 'Autonómico (CV)' },
        { fecha: '2026-08-15', nombre: 'Asunción de la Virgen', tipo: 'Nacional' },
        { fecha: '2026-10-09', nombre: 'Día de la Comunitat Valenciana', tipo: 'Autonómico (CV)' },
        { fecha: '2026-10-12', nombre: 'Fiesta Nacional de España', tipo: 'Nacional' },
        { fecha: '2026-11-01', nombre: 'Todos los Santos', tipo: 'Nacional' },
        { fecha: '2026-12-06', nombre: 'Día de la Constitución', tipo: 'Nacional' },
        { fecha: '2026-12-08', nombre: 'Inmaculada Concepción', tipo: 'Nacional' },
        { fecha: '2026-12-25', nombre: 'Natividad del Señor', tipo: 'Nacional' }
    ];

    const DEFAULT_ROLES = [
        'Responsable',
        'Operario'
    ];

    const DEFAULT_CATEGORIAS = [
        'Técnico',
        'Oficial',
        'Jardinero',
        'Auxiliar'
    ];

    const DEFAULT_PERSONAL = [
        // Responsables que además ejercen como Técnicos (2)
        { id: 'p_eva', nombre: 'Eva Palanca', rol: 'Responsable', categoria: 'Técnico', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_jesus_s', nombre: 'Jesús Sierra', rol: 'Responsable', categoria: 'Técnico', aptitudes: [], vehiculo: '', limitaciones: '' },
        // Operarios (17)
        { id: 'p_aiman', nombre: 'Aiman Ibrahim', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_christian', nombre: 'Christian Esquerdo', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_eric', nombre: 'Eric Wilde', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_fernando', nombre: 'Fernando Juana', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_iacov', nombre: 'Iacov Ioan Danila', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_ivan', nombre: 'Iván Sanz', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_javier', nombre: 'Javier Monasterio', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_jesus_a', nombre: 'Jesús Alagarda', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_jose_v', nombre: 'José Vicente Lloris', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_juanma', nombre: 'Juanma Martínez', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_leo', nombre: 'Leo Arita', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_moises', nombre: 'Moisés Alagarda', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_narcis', nombre: 'Narcís Stan', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_pablo', nombre: 'Pablo Expósito', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_pasquale', nombre: 'Pasquale Panzarino', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_pedro', nombre: 'Pedro Paval', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' },
        { id: 'p_teo', nombre: 'Teo Croitoru', rol: 'Operario', categoria: 'Jardinero', aptitudes: [], vehiculo: '', limitaciones: '' }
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


    const DIAS_SEMANA_LABELS = [
        { d: 1, short: 'L', name: 'Lunes' },
        { d: 2, short: 'M', name: 'Martes' },
        { d: 3, short: 'X', name: 'Miércoles' },
        { d: 4, short: 'J', name: 'Jueves' },
        { d: 5, short: 'V', name: 'Viernes' },
        { d: 6, short: 'S', name: 'Sábado' },
        { d: 0, short: 'D', name: 'Domingo' }
    ];

    function formatDiasPermitidos(dias) {
        if (!Array.isArray(dias) || dias.length === 0) return '';
        return DIAS_SEMANA_LABELS.filter(x => dias.includes(x.d)).map(x => x.name).join(', ');
    }

    function getDayOfWeekFromIso(iso) {
        if (!iso) return null;
        const dt = new Date(iso + 'T00:00:00');
        return isNaN(dt.getTime()) ? null : dt.getDay();
    }

    function isFestivo(iso) {
        return (state.festivos || []).find(f => f.fecha === iso) || null;
    }

    function isNonWorkingDay(iso) {
        const d = new Date(iso + 'T00:00:00');
        const dow = d.getDay(); // 0=Dom, 6=Sáb
        if (dow === 0 || dow === 6) return { reason: dow === 0 ? 'Domingo' : 'Sábado' };
        const fest = isFestivo(iso);
        if (fest) return { reason: 'Festivo: ' + fest.nombre };
        return null;
    }

    function nextWorkingDay(iso, direction) {
        // direction: 1 (siguiente laborable) o -1 (anterior laborable)
        const dir = direction === -1 ? -1 : 1;
        let cur = iso;
        for (let i = 0; i < 31; i++) {
            if (!isNonWorkingDay(cur)) return cur;
            cur = addDays(cur, dir);
        }
        return iso;
    }

    function getLastDayOfMonth(year, month0) {
        return new Date(year, month0 + 1, 0).getDate();
    }

    function expandRecurringOccurrences(asig, fromIso, toIso) {
        // Returns array of { fecha, movedFrom, reason }
        const rec = asig.recurrencia || 'ninguna';
        if (rec === 'ninguna') return [];
        const results = [];
        const adjustDir = asig.ajusteNoLaborable === 'anterior' ? -1 : 1;
        const baseStart = new Date(asig.fecha + 'T00:00:00');
        const fromD = new Date(fromIso + 'T00:00:00');
        const toD = new Date(toIso + 'T00:00:00');

        const pushDate = (candIso) => {
            if (candIso === asig.fecha) return; // already exists as base
            let finalIso = candIso;
            let movedFrom = null;
            let reason = '';
            const nwd = isNonWorkingDay(candIso);
            if (nwd) {
                finalIso = nextWorkingDay(candIso, adjustDir);
                movedFrom = candIso;
                reason = nwd.reason;
            }
            if (finalIso >= fromIso && finalIso <= toIso) {
                results.push({ fecha: finalIso, movedFrom, reason });
            }
        };

        if (rec === 'semanal') {
            let cur = new Date(baseStart);
            cur.setDate(cur.getDate() + 7);
            while (cur <= toD) {
                if (cur >= addDaysDate(fromD, -7)) pushDate(formatISO(cur));
                cur.setDate(cur.getDate() + 7);
            }
        } else if (rec === 'quincenal') {
            let cur = new Date(baseStart);
            cur.setDate(cur.getDate() + 14);
            while (cur <= toD) {
                if (cur >= addDaysDate(fromD, -7)) pushDate(formatISO(cur));
                cur.setDate(cur.getDate() + 14);
            }
        } else if (rec === 'mensual') {
            const targetDay = Number(asig.diaMes) || baseStart.getDate();
            let y = baseStart.getFullYear();
            let m = baseStart.getMonth() + 1;
            for (let i = 0; i < 24; i++) {
                if (m > 11) { m = 0; y++; }
                const dim = getLastDayOfMonth(y, m);
                const day = Math.min(targetDay, dim);
                const cand = new Date(y, m, day);
                if (cand > new Date(toD.getTime() + 7 * 86400000)) break;
                pushDate(formatISO(cand));
                m++;
            }
        }
        return results;
    }

    function addDaysDate(d, days) {
        const nd = new Date(d);
        nd.setDate(nd.getDate() + days);
        return nd;
    }

    function formatShortES(iso) {
        const d = new Date(iso + 'T00:00:00');
        return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
    }

    function safeHttpUrl(url, fallback = '#') {
        const s = String(url || '').trim();
        if (!s) return fallback;
        if (/^https?:\/\//i.test(s)) return s;
        return fallback;
    }

    function esc(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizePerson(p) {
        let rol = p.rol || 'Operario';
        let categoria = p.categoria || '';
        if (rol === 'Responsable/Técnico') {
            rol = 'Responsable';
            if (!categoria) categoria = 'Técnico';
        }
        if (!categoria) {
            categoria = rol === 'Responsable' ? 'Técnico' : 'Jardinero';
        }
        return {
            id: p.id,
            nombre: p.nombre || '',
            rol,
            categoria,
            aptitudes: Array.isArray(p.aptitudes) ? p.aptitudes : [],
            vehiculo: p.vehiculo || '',
            limitaciones: p.limitaciones || ''
        };
    }

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('suite_planificacion_cuadrillas_v1');
            if (raw) {
                const parsed = JSON.parse(raw);
                const roles = Array.isArray(parsed.roles) && parsed.roles.length ? parsed.roles : [...DEFAULT_ROLES];
                const categorias = Array.isArray(parsed.categorias) && parsed.categorias.length ? parsed.categorias : [...DEFAULT_CATEGORIAS];
                const personal = Array.isArray(parsed.personal) && parsed.personal.length
                    ? parsed.personal.map(normalizePerson)
                    : JSON.parse(JSON.stringify(DEFAULT_PERSONAL));
                personal.forEach(p => {
                    if (p.rol && !roles.includes(p.rol)) roles.push(p.rol);
                    if (p.categoria && !categorias.includes(p.categoria)) categorias.push(p.categoria);
                });
                return {
                    weekStart: parsed.weekStart || formatISO(getMonday(new Date())),
                    showTarde: Boolean(parsed.showTarde),
                    showNoche: Boolean(parsed.showNoche),
                    showFindes: Boolean(parsed.showFindes),
                    forceVehiculos: Boolean(parsed.forceVehiculos),
                    baseOrigen: typeof parsed.baseOrigen === 'string' && parsed.baseOrigen.trim() ? parsed.baseOrigen.trim() : DEFAULT_BASE_ORIGEN,
                    roundTripRuta: parsed.roundTripRuta !== undefined ? Boolean(parsed.roundTripRuta) : true,
                    festivos: Array.isArray(parsed.festivos) ? parsed.festivos : JSON.parse(JSON.stringify(DEFAULT_FESTIVOS)),
                    roles,
                    categorias,
                    personal,
                    requisitos: Array.isArray(parsed.requisitos) ? parsed.requisitos : [...DEFAULT_REQUISITOS],
                    vehiculos: Array.isArray(parsed.vehiculos) ? parsed.vehiculos : [...DEFAULT_VEHICULOS],
                    vehiculoCapacidades: (parsed.vehiculoCapacidades && typeof parsed.vehiculoCapacidades === 'object') ? parsed.vehiculoCapacidades : {},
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
            baseOrigen: DEFAULT_BASE_ORIGEN,
            roundTripRuta: true,
            festivos: JSON.parse(JSON.stringify(DEFAULT_FESTIVOS)),
            roles: [...DEFAULT_ROLES],
            categorias: [...DEFAULT_CATEGORIAS],
            personal: JSON.parse(JSON.stringify(DEFAULT_PERSONAL)),
            requisitos: [...DEFAULT_REQUISITOS],
            vehiculos: [...DEFAULT_VEHICULOS],
            vehiculoCapacidades: {},
            imprevistos: JSON.parse(JSON.stringify(DEFAULT_IMPREVISTOS)),
            asignaciones: [],
            historialImprevistos: []
        };
    }

    let state = loadState();
    let activeSubView = 'calendario'; // 'calendario' | 'personal' | 'asignaciones' | 'catalogos'
    let pendingSavePayload = null;
    let pendingAlerts = [];

    // Estado de sincronización con Cloudflare Worker (offline-first con detección de conflictos)
    let syncMeta = (function () {
        try {
            const raw = localStorage.getItem(SYNC_META_KEY);
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return {
            workerUrl: DEFAULT_WORKER_URL,
            token: '',
            author: '',
            baseVersion: 0,
            lastSyncedAt: null,
            dirty: false
        };
    })();
    let syncStatus = navigator.onLine ? 'local' : 'offline'; // 'local' | 'syncing' | 'synced' | 'offline' | 'conflict' | 'error'
    let syncStatusMsg = '';
    let pendingConflictRemote = null;

    function saveSyncMeta() {
        try {
            localStorage.setItem(SYNC_META_KEY, JSON.stringify(syncMeta));
        } catch (e) {}
    }

    // Filtros y paginación por listado (estilo otros módulos de la suite)
    const ui = {
        calendario: { responsable: 'ALL' }, // 'ALL' | 'MINE' | '<nombre responsable>'
        personal: { search: '', rol: 'ALL', categoria: 'ALL', sort: 'nombre_asc', page: 1, size: 10 },
        asignaciones: { search: '', turno: 'ALL', responsable: 'ALL', sort: 'fecha_desc', page: 1, size: 10 },
        imprevistos: { search: '', page: 1, size: 10 }
    };

    function getResponsablesList() {
        const list = (state.personal || [])
            .filter(p => p.rol === 'Responsable')
            .map(p => p.nombre)
            .filter(Boolean);
        // Also include any custom author saved in syncMeta or used in existing tasks
        if (typeof getActiveSuiteUser === 'function') {
            const su = getActiveSuiteUser();
            if (su && su.name && (!syncMeta.author || syncMeta.author !== su.name)) {
                syncMeta.author = su.name;
            }
        }
        if (syncMeta && syncMeta.author && !list.includes(syncMeta.author)) {
            list.push(syncMeta.author);
        }
        (state.asignaciones || []).forEach(a => {
            if (a.responsable && !list.includes(a.responsable)) list.push(a.responsable);
        });
        return list;
    }

    function matchesResponsableFilter(asig, filterVal) {
        if (!filterVal || filterVal === 'ALL') return true;
        if (filterVal === 'MINE') {
            const me = (syncMeta && syncMeta.author ? syncMeta.author.trim() : '');
            if (!me) return true;
            return (asig.responsable || '').trim().toLowerCase() === me.toLowerCase();
        }
        return (asig.responsable || '').trim().toLowerCase() === filterVal.trim().toLowerCase();
    }

    function getResponsableBadgeHtml(nombre) {
        if (!nombre) return '';
        const initials = nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
        return `<span title="Responsable: ${esc(nombre)}" class="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200 text-[9px] font-bold shrink-0">${esc(initials || nombre.slice(0,2))}</span>`;
    }

    function saveState(skipMarkDirty) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
            if (!skipMarkDirty) {
                syncMeta.dirty = true;
                saveSyncMeta();
                if (syncStatus === 'synced') syncStatus = 'local';
            }
        } catch (e) {
            console.warn('Error guardando planificación:', e);
        }
    }

    function getSyncBadgeHtml() {
        const dot = {
            synced: 'bg-emerald-500',
            syncing: 'bg-sky-500 animate-pulse',
            offline: 'bg-gray-400',
            conflict: 'bg-red-500 animate-pulse',
            error: 'bg-amber-500',
            local: 'bg-amber-400'
        }[syncStatus] || 'bg-gray-400';

        const label = {
            synced: syncMeta.lastSyncedAt ? 'Nube al día' : 'Nube',
            syncing: 'Sincronizando...',
            offline: 'Sin conexión (local)',
            conflict: '¡Conflicto!',
            error: 'Solo local',
            local: syncMeta.dirty ? 'Cambios sin subir' : 'Modo local'
        }[syncStatus] || 'Local';

        return `
            <button type="button" onclick="planSyncWithWorker()" title="${esc(syncStatusMsg || 'Sincronizar con Cloudflare Worker')}"
                class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 inline-flex items-center gap-1.5 transition">
                <span class="w-2 h-2 rounded-full ${dot}"></span>
                <i class="fa-solid fa-rotate ${syncStatus === 'syncing' ? 'fa-spin' : ''}"></i>
                <span>${esc(label)}</span>
            </button>
        `;
    }

    function detectAssignmentOverlaps(localAsigs, remoteAsigs) {
        const conflicts = [];
        const rMap = new Map(remoteAsigs.map(a => [a.id, a]));
        localAsigs.forEach(la => {
            const ra = rMap.get(la.id);
            if (ra) {
                const lStr = JSON.stringify({ ...la, alertasSaltadas: undefined });
                const rStr = JSON.stringify({ ...ra, alertasSaltadas: undefined });
                if (lStr !== rStr) {
                    conflicts.push({ tipo: 'modificada', titulo: la.titulo, fecha: la.fecha, local: la, remote: ra });
                }
            }
        });
        return conflicts;
    }

    async function syncWithWorker(mode) {
        // mode: 'auto' | 'push' | 'pull' | 'force-push'
        const m = mode || 'auto';
        const url = (syncMeta.workerUrl || '').trim();
        if (!url) {
            syncStatus = 'local';
            syncStatusMsg = 'Configura la URL del Worker en Catálogos y Roles.';
            renderModule();
            return;
        }
        if (!navigator.onLine) {
            syncStatus = 'offline';
            syncStatusMsg = 'Sin conexión a internet. Los cambios se guardan en este equipo y se sincronizarán al volver.';
            renderModule();
            return;
        }

        syncStatus = 'syncing';
        syncStatusMsg = 'Conectando con Cloudflare Worker...';
        renderModule();

        const headers = { 'Content-Type': 'application/json' };
        if (syncMeta.token && syncMeta.token.trim()) {
            headers['X-Plan-Token'] = syncMeta.token.trim();
        }

        try {
            if (m === 'auto' || m === 'pull') {
                const resGet = await fetch(url, { method: 'GET', headers });
                if (!resGet.ok) throw new Error('HTTP ' + resGet.status);
                const remote = await resGet.json();
                const remoteVer = Number(remote.version) || 0;

                if (remoteVer > syncMeta.baseVersion && syncMeta.dirty && m === 'auto') {
                    // ¡Hay cambios tanto en local como en la nube! Avisar antes de pisar nada.
                    pendingConflictRemote = remote;
                    syncStatus = 'conflict';
                    syncStatusMsg = `Conflicto: nube v${remoteVer} vs local (base v${syncMeta.baseVersion})`;
                    renderModule();
                    openConflictModal(remote);
                    return;
                }

                if (remote.state && (remoteVer > syncMeta.baseVersion || m === 'pull' || !syncMeta.dirty)) {
                    state = { ...state, ...remote.state };
                    syncMeta.baseVersion = remoteVer;
                    syncMeta.lastSyncedAt = remote.updatedAt || new Date().toISOString();
                    syncMeta.dirty = false;
                    saveState(true);
                    saveSyncMeta();
                    syncStatus = 'synced';
                    syncStatusMsg = `Descargado v${remoteVer} (${remote.updatedBy || 'nube'})`;
                    renderModule();
                    return;
                }
            }

            if (syncMeta.dirty || m === 'push' || m === 'force-push') {
                const resPut = await fetch(url, {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify({
                        baseVersion: syncMeta.baseVersion || 0,
                        force: m === 'force-push',
                        updatedBy: syncMeta.author || 'Responsable',
                        state
                    })
                });
                if (resPut.status === 409) {
                    const data409 = await resPut.json();
                    pendingConflictRemote = data409.remote;
                    syncStatus = 'conflict';
                    syncStatusMsg = 'Otro responsable guardó cambios antes que tú.';
                    renderModule();
                    openConflictModal(data409.remote);
                    return;
                }
                if (!resPut.ok) throw new Error('HTTP ' + resPut.status);
                const saved = await resPut.json();
                syncMeta.baseVersion = Number(saved.version) || (syncMeta.baseVersion + 1);
                syncMeta.lastSyncedAt = saved.updatedAt || new Date().toISOString();
                syncMeta.dirty = false;
                saveSyncMeta();
                syncStatus = 'synced';
                syncStatusMsg = `Subido v${syncMeta.baseVersion} a la nube`;
                renderModule();
                return;
            }

            syncStatus = 'synced';
            syncStatusMsg = 'Todo al día con la nube';
            renderModule();
        } catch (err) {
            syncStatus = 'error';
            syncStatusMsg = 'No se pudo conectar al Worker (' + (err.message || err) + '). Trabajando en modo local.';
            renderModule();
        }
    }

    function openConflictModal(remote) {
        const root = document.getElementById('planModalRoot');
        if (!root || !remote) return;
        const rState = remote.state || {};
        const rAsigs = Array.isArray(rState.asignaciones) ? rState.asignaciones : [];
        const lAsigs = Array.isArray(state.asignaciones) ? state.asignaciones : [];
        const modConflicts = detectAssignmentOverlaps(lAsigs, rAsigs);
        const rIds = new Set(rAsigs.map(a => a.id));
        const onlyLocal = lAsigs.filter(a => !rIds.has(a.id));
        const lIds = new Set(lAsigs.map(a => a.id));
        const onlyRemote = rAsigs.filter(a => !lIds.has(a.id));

        const updatedStr = remote.updatedAt ? new Date(remote.updatedAt).toLocaleString('es-ES') : '—';

        root.innerHTML = `
            <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
                    <div class="flex items-start justify-between gap-2 border-b border-gray-100 dark:border-gray-700 pb-3">
                        <div>
                            <h3 class="font-bold text-lg text-red-700 dark:text-red-400">
                                <i class="fa-solid fa-code-compare mr-1.5"></i>Aviso de conflicto al sincronizar
                            </h3>
                            <p class="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                                <strong>${esc(remote.updatedBy || 'Otro responsable')}</strong> guardó la versión <strong>v${esc(remote.version)}</strong> (${esc(updatedStr)}) mientras tú tenías cambios locales sin subir. Elige cómo resolverlo antes de sobrescribir nada:
                            </p>
                        </div>
                        <button type="button" onclick="planCloseModal()" class="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center text-xs">
                        <div class="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                            <div class="text-lg font-bold text-amber-700 dark:text-amber-300">${modConflicts.length}</div>
                            <div class="text-amber-900 dark:text-amber-200">Modificadas en ambos</div>
                        </div>
                        <div class="p-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800">
                            <div class="text-lg font-bold text-sky-700 dark:text-sky-300">${onlyLocal.length}</div>
                            <div class="text-sky-900 dark:text-sky-200">Solo en tu equipo</div>
                        </div>
                        <div class="p-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                            <div class="text-lg font-bold text-indigo-700 dark:text-indigo-300">${onlyRemote.length}</div>
                            <div class="text-indigo-900 dark:text-indigo-200">Solo en la nube</div>
                        </div>
                    </div>

                    ${modConflicts.length ? `
                        <div class="space-y-1.5">
                            <div class="text-xs font-bold text-gray-700 dark:text-gray-200">Tareas con diferencias:</div>
                            <ul class="text-xs text-gray-700 dark:text-gray-300 space-y-1 max-h-36 overflow-y-auto p-2 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                                ${modConflicts.map(c => `<li><span class="font-mono font-semibold">${esc(c.fecha)}</span> · <strong>${esc(c.titulo)}</strong> (editada en local y en nube)</li>`).join('')}
                            </ul>
                        </div>
                    ` : ''}

                    <div class="flex flex-col sm:flex-row justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-700">
                        <button type="button" onclick="planResolveConflict('pull')"
                            class="px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white">
                            Conservar la nube (v${esc(remote.version)})
                        </button>
                        <button type="button" onclick="planResolveConflict('merge')"
                            class="px-3 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white">
                            Fusionar sin pisar
                        </button>
                        <button type="button" onclick="planResolveConflict('force-push')"
                            class="px-3 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 text-white">
                            Subir la mía (sobrescribir)
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    // Re-sincronizar automáticamente cuando vuelve internet
    window.addEventListener('online', () => {
        if (syncMeta.dirty) syncWithWorker('auto');
        else { syncStatus = 'local'; renderModule(); }
    });
    window.addEventListener('offline', () => {
        syncStatus = 'offline';
        syncStatusMsg = 'Sin conexión a internet. Trabajando en local.';
        renderModule();
    });

    function paginate(items, cfg) {
        const total = items.length;
        const size = Number(cfg.size) || 0;
        const totalPages = size > 0 ? Math.max(1, Math.ceil(total / size)) : 1;
        if (cfg.page > totalPages) cfg.page = totalPages;
        if (cfg.page < 1) cfg.page = 1;
        const start = size > 0 ? (cfg.page - 1) * size : 0;
        const end = size > 0 ? Math.min(start + size, total) : total;
        return { visible: items.slice(start, end), start, end, total, totalPages, page: cfg.page, size };
    }

    function renderPaginationFooter(listKey, info, label) {
        if (info.total === 0) return '';
        if (info.size === 0 || info.totalPages <= 1) {
            return `<div class="pt-2.5 text-[11px] text-gray-500 dark:text-gray-400">Mostrando <strong>${info.start + 1}–${info.end}</strong> de <strong>${info.total}</strong> ${esc(label)}</div>`;
        }
        return `
            <div class="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 mt-3 border-t border-gray-100 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300">
                <div>Mostrando <strong>${info.start + 1}–${info.end}</strong> de <strong>${info.total}</strong> ${esc(label)}</div>
                <div class="flex items-center gap-1.5">
                    <button type="button" onclick="planGoPage('${listKey}', 1)" ${info.page === 1 ? 'disabled' : ''} class="px-2 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 disabled:opacity-40 font-semibold">&laquo;</button>
                    <button type="button" onclick="planGoPage('${listKey}', ${info.page - 1})" ${info.page === 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 disabled:opacity-40 font-semibold">Anterior</button>
                    <span class="px-2 font-bold">Página ${info.page} de ${info.totalPages}</span>
                    <button type="button" onclick="planGoPage('${listKey}', ${info.page + 1})" ${info.page === info.totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 disabled:opacity-40 font-semibold">Siguiente</button>
                    <button type="button" onclick="planGoPage('${listKey}', ${info.totalPages})" ${info.page === info.totalPages ? 'disabled' : ''} class="px-2 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 disabled:opacity-40 font-semibold">&raquo;</button>
                </div>
            </div>
        `;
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

    function parseTimeToMinutes(hhmm) {
        if (!hhmm || typeof hhmm !== 'string') return null;
        const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
        if (!m) return null;
        const h = Number(m[1]);
        const min = Number(m[2]);
        if (h < 0 || h > 23 || min < 0 || min > 59) return null;
        return h * 60 + min;
    }

    function tasksOverlapInTime(a, b) {
        if (!a || !b) return false;
        if (a.fecha !== b.fecha || a.turno !== b.turno) return false;

        const aStart = parseTimeToMinutes(a.horaInicio);
        const aEnd = parseTimeToMinutes(a.horaFin);
        const bStart = parseTimeToMinutes(b.horaInicio);
        const bEnd = parseTimeToMinutes(b.horaFin);

        // Si alguna tarea no tiene horario definido, por seguridad se considera solape por turno
        if (aStart === null || aEnd === null || bStart === null || bEnd === null) {
            return true;
        }

        // Soporte básico para turnos nocturnos que cruzan medianoche
        let aS = aStart, aE = aEnd;
        let bS = bStart, bE = bEnd;
        if (aE <= aS) aE += 1440;
        if (bE <= bS) bE += 1440;

        return aS < bE && bS < aE;
    }

    function checkAlerts(asig) {
        const alerts = [];
        const assignedPeople = state.personal.filter(p => asig.operariosIds.includes(p.id));
        const opCount = assignedPeople.length;

        if (asig.minOp && opCount < Number(asig.minOp)) {
            alerts.push(`Faltan personas: se requiere un mínimo de ${asig.minOp} y hay ${opCount}.`);
        }
        if (asig.maxOp && opCount > Number(asig.maxOp)) {
            alerts.push(`Exceso de personas: el máximo recomendado es ${asig.maxOp} y hay ${opCount}.`);
        }

        (asig.requisitos || []).forEach(req => {
            if (req === 'Sensible a la lluvia') {
                alerts.push('Requisito "Sensible a la lluvia": revisar previsión meteorológica.');
            } else {
                const hasQualified = assignedPeople.some(p =>
                    (p.aptitudes || []).includes(req) || p.categoria === req
                );
                if (!hasQualified) {
                    alerts.push(`Ninguna persona asignada tiene el requisito/categoría "${req}".`);
                }
            }
        });

        assignedPeople.forEach(p => {
            if (p.limitaciones && p.limitaciones.trim()) {
                alerts.push(`Seguridad (${p.nombre}): ${p.limitaciones.trim()}`);
            }
        });

        if (asig.turno === 'manana' || asig.turno === 'tarde') {
            const prevDay = addDays(asig.fecha, -1);
            const workedNightPrev = state.asignaciones.filter(a => a.id !== asig.id && a.fecha === prevDay && a.turno === 'noche');
            if (workedNightPrev.length) {
                const nightIds = new Set(workedNightPrev.flatMap(a => a.operariosIds || []));
                assignedPeople.forEach(p => {
                    if (nightIds.has(p.id)) {
                        alerts.push(`Descanso post-nocturno (12h): ${p.nombre} tiene turno de NOCHE el día anterior (${formatShortES(prevDay)}) y no debería entrar en ${asig.turno}.`);
                    }
                });
            }
        }
        if (asig.turno === 'noche') {
            alerts.push('Turno nocturno activo: recuerda planificar el descanso post-nocturno del equipo.');
        }

        if (asig.vehiculo) {
            const clash = state.asignaciones.find(a =>
                a.id !== asig.id &&
                a.vehiculo === asig.vehiculo &&
                tasksOverlapInTime(asig, a)
            );
            if (clash) {
                const prefix = state.forceVehiculos ? '[FORZADO] ' : '';
                const horario = (clash.horaInicio && clash.horaFin) ? ` ${clash.horaInicio}–${clash.horaFin}` : '';
                alerts.push(`${prefix}El vehículo "${asig.vehiculo}" ya está asignado en "${clash.titulo}" (${formatShortES(asig.fecha)} - ${asig.turno}${horario}).`);
            }
        }

        assignedPeople.forEach(p => {
            const clashP = state.asignaciones.find(a =>
                a.id !== asig.id &&
                (a.operariosIds || []).includes(p.id) &&
                tasksOverlapInTime(asig, a)
            );
            if (clashP) {
                const horario = (clashP.horaInicio && clashP.horaFin) ? ` (${clashP.horaInicio}–${clashP.horaFin})` : '';
                alerts.push(`${p.nombre} ya está asignado/a a "${clashP.titulo}"${horario} en horario coincidente.`);
            }
        });

        // Restricciones de días de la semana y franja horaria del cliente
        if (Array.isArray(asig.diasPermitidos) && asig.diasPermitidos.length > 0) {
            const dow = getDayOfWeekFromIso(asig.fecha);
            if (dow !== null && !asig.diasPermitidos.includes(dow)) {
                const fest = isFestivo(asig.fecha);
                const labelDias = formatDiasPermitidos(asig.diasPermitidos);
                const tipoTxt = asig.restriccionEstricta !== false ? 'Preferencia estricta de cliente' : 'Preferencia de cliente';
                alerts.push(`${tipoTxt}: este trabajo debería realizarse en [${labelDias}]${fest ? ' (además hoy es festivo)' : ''}. Puedes elegir otro día laborable (anterior, posterior o el que prefieras).`);
            }
        }
        if (asig.franjaPermitidaInicio || asig.franjaPermitidaFin) {
            const fIni = parseTimeToMinutes(asig.franjaPermitidaInicio);
            const fFin = parseTimeToMinutes(asig.franjaPermitidaFin);
            const tIni = parseTimeToMinutes(asig.horaInicio);
            const tFin = parseTimeToMinutes(asig.horaFin);
            if ((fIni !== null && tIni !== null && tIni < fIni) || (fFin !== null && tFin !== null && tFin > fFin)) {
                const winTxt = `${asig.franjaPermitidaInicio || '00:00'}–${asig.franjaPermitidaFin || '23:59'}`;
                alerts.push(`Franja horaria del cliente: el trabajo está fuera del horario permitido (${winTxt}).`);
            }
        }

        return alerts;
    }

    function getTaskCardColorClasses(colorKey) {
        if (typeof HOME_CARD_COLOR_THEMES !== 'undefined' && colorKey && colorKey !== 'default' && HOME_CARD_COLOR_THEMES[colorKey]) {
            return HOME_CARD_COLOR_THEMES[colorKey].card;
        }
        return 'bg-gray-50 dark:bg-gray-900/60 hover:bg-sky-50 dark:hover:bg-sky-950/40 border-gray-200 dark:border-gray-700';
    }

    function renderPlanColorSwatches(selectedColor) {
        if (typeof HOME_CARD_COLOR_THEMES === 'undefined') return '';
        const active = selectedColor || 'default';
        return Object.entries(HOME_CARD_COLOR_THEMES).map(([key, cfg]) => {
            const isSel = key === active;
            return `<button type="button" onclick="planSelectAsigColor('${key}')" data-plan-color="${key}"
                class="w-6 h-6 rounded-full border ${cfg.swatch} flex items-center justify-center transition ${isSel ? 'ring-2 ring-brand-600 scale-110' : 'hover:scale-105 opacity-90'}"
                title="${esc(cfg.label)}">${isSel ? '<i class="fa-solid fa-check text-[9px] text-gray-800 dark:text-white"></i>' : ''}</button>`;
        }).join('');
    }

    function getRolBadgeClass(rol) {
        if (rol === 'Responsable') return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200';
        if (rol === 'Operario') return 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200';
        return 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-200';
    }

    function getCategoriaBadgeClass(cat) {
        if (cat === 'Técnico') return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200';
        if (cat === 'Oficial') return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200';
        if (cat === 'Jardinero') return 'bg-lime-100 text-lime-800 dark:bg-lime-900/40 dark:text-lime-200';
        if (cat === 'Auxiliar') return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200';
        return 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200';
    }

    // ---------- RENDER PRINCIPAL ----------
    function renderModule() {
        const container = document.getElementById('sectionPlanificacion');
        if (!container) return;
        injectPrintStyles();

        const weekEnd = addDays(state.weekStart, state.showFindes ? 6 : 4);

        container.innerHTML = `
            <div class="space-y-4">
                <!-- Barra superior de pestañas y acciones -->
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
                            <button type="button" onclick="planSetSubView('asignaciones')"
                                class="px-3 py-1.5 rounded-lg text-sm font-semibold transition ${activeSubView === 'asignaciones' ? 'bg-brand-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200'}">
                                <i class="fa-solid fa-list-check mr-1.5"></i>Asignaciones (${state.asignaciones.length})
                            </button>
                            <button type="button" onclick="planSetSubView('catalogos')"
                                class="px-3 py-1.5 rounded-lg text-sm font-semibold transition ${activeSubView === 'catalogos' ? 'bg-brand-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200'}">
                                <i class="fa-solid fa-sliders mr-1.5"></i>Catálogos y Roles
                            </button>
                        </div>

                        <div class="flex flex-wrap items-center gap-2">
                            ${getSyncBadgeHtml()}
                            <button type="button" onclick="planOpenOptimizarModal('rutas')"
                                class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition"
                                title="Optimizar planificación por rutas, vehículos, equipo, seguridad o lluvia">
                                <i class="fa-solid fa-wand-magic-sparkles mr-1"></i>Optimizar
                            </button>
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
                            <select onchange="planSetCalResponsable(this.value)" title="Filtrar calendario por responsable"
                                class="ml-2 px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                                <option value="ALL" ${ui.calendario.responsable === 'ALL' ? 'selected' : ''}>Vista: Todos los responsables</option>
                                ${syncMeta && syncMeta.author ? `<option value="MINE" ${ui.calendario.responsable === 'MINE' ? 'selected' : ''}>Mi planificación (${esc(syncMeta.author)})</option>` : ''}
                                ${getResponsablesList().filter(r => !syncMeta || !syncMeta.author || r.toLowerCase() !== syncMeta.author.toLowerCase()).map(r => `
                                    <option value="${esc(r)}" ${ui.calendario.responsable === r ? 'selected' : ''}>${esc(r)}</option>
                                `).join('')}
                            </select>
                            <span class="ml-1 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                                <i class="fa-solid fa-clock mr-1"></i>Base L–V 7:30–15:30 · Almuerzo flexible 30 min
                            </span>
                        </div>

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

                <!-- Contenido según pestaña -->
                <div id="planSubViewBody">
                    ${activeSubView === 'calendario' ? renderCalendarView() : ''}
                    ${activeSubView === 'personal' ? renderPersonalView() : ''}
                    ${activeSubView === 'asignaciones' ? renderAsignacionesView() : ''}
                    ${activeSubView === 'catalogos' ? renderCatalogosView() : ''}
                </div>
            </div>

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
                                    const items = state.asignaciones.filter(a => a.fecha === d.iso && a.turno === t.key && matchesResponsableFilter(a, ui.calendario.responsable));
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
                                                        <div onclick="planOpenAsignacionModal('${a.id}')" class="plan-task-card cursor-pointer rounded-lg p-2 border transition text-left ${getTaskCardColorClasses(a.color)}">
                                                            <div class="flex items-start justify-between gap-1">
                                                                <span class="font-semibold text-xs text-gray-900 dark:text-white leading-tight">${esc(a.titulo)}</span>
                                                                <div class="flex items-center gap-1 shrink-0">
                                                                    ${a.responsable ? getResponsableBadgeHtml(a.responsable) : ''}
                                                                    ${hasAlerts ? '<span title="Alertas saltadas" class="text-[10px] text-amber-600">⚠</span>' : ''}
                                                                </div>
                                                            </div>
                                                            ${(a.horaInicio || a.horaFin) ? `<div class="text-[10px] font-semibold text-sky-700 dark:text-sky-300 mt-0.5"><i class="fa-regular fa-clock mr-0.5"></i>${esc(a.horaInicio || '—')}–${esc(a.horaFin || '—')}</div>` : ''}
                                                            ${(a.ubicacion || a.mapsUrl) ? `<div class="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 truncate" title="${esc(a.ubicacion || a.mapsUrl)}"><a href="${esc(safeHttpUrl(a.mapsUrl, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a.ubicacion || '')))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="hover:underline"><i class="fa-solid fa-location-dot mr-0.5"></i>${esc(a.ubicacion || 'Ver en Maps')}</a></div>` : ''}
                                                            ${a.vehiculo ? `<div class="text-[10px] text-indigo-600 dark:text-indigo-400 mt-0.5"><i class="fa-solid fa-truck mr-0.5"></i>${esc(a.vehiculo)}</div>` : ''}
                                                            ${names.length ? `<div class="text-[10px] text-gray-600 dark:text-gray-300 mt-1 leading-snug">${names.map(esc).join(', ')}</div>` : '<div class="text-[10px] italic text-gray-400 mt-1">Sin personal</div>'}
                                                            ${(Array.isArray(a.diasPermitidos) && a.diasPermitidos.length) ? `<div class="text-[9px] font-semibold text-amber-800 dark:text-amber-200 mt-0.5"><i class="fa-regular fa-calendar-check mr-0.5"></i>Solo: ${esc(a.diasPermitidos.map(d => DIAS_SEMANA_LABELS.find(x => x.d === d)?.short || '').filter(Boolean).join('/'))}${a.franjaPermitidaInicio || a.franjaPermitidaFin ? ` (${esc(a.franjaPermitidaInicio || '—')}–${esc(a.franjaPermitidaFin || '—')})` : ''}</div>` : ''}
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
        const cfg = ui.personal;
        const q = cfg.search.toLowerCase().trim();

        let filtered = state.personal.filter(p => {
            if (cfg.rol !== 'ALL' && p.rol !== cfg.rol) return false;
            if (cfg.categoria !== 'ALL' && p.categoria !== cfg.categoria) return false;
            if (q) {
                const hay = `${p.nombre} ${p.rol} ${p.categoria} ${p.vehiculo} ${(p.aptitudes || []).join(' ')} ${p.limitaciones}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        filtered.sort((a, b) => {
            if (cfg.sort === 'nombre_asc') return a.nombre.localeCompare(b.nombre, 'es');
            if (cfg.sort === 'nombre_desc') return b.nombre.localeCompare(a.nombre, 'es');
            if (cfg.sort === 'rol_asc') return a.rol.localeCompare(b.rol, 'es') || a.nombre.localeCompare(b.nombre, 'es');
            if (cfg.sort === 'cat_asc') return a.categoria.localeCompare(b.categoria, 'es') || a.nombre.localeCompare(b.nombre, 'es');
            return 0;
        });

        const pageInfo = paginate(filtered, cfg);

        return `
            <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 class="font-bold text-gray-900 dark:text-white">Plantilla de Personal (${filtered.length} de ${state.personal.length})</h3>
                        <p class="text-xs text-gray-500">El <strong>Rol</strong> (función de gestión) y la <strong>Categoría</strong> (${esc(state.categorias.join('; '))}) son independientes y editables.</p>
                    </div>
                    <button type="button" onclick="planOpenPersonalModal()" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">
                        <i class="fa-solid fa-user-plus mr-1"></i>Alta de Personal
                    </button>
                </div>

                <!-- Filtros, ordenación y tamaño de página -->
                <div class="flex flex-wrap items-center gap-2 text-xs bg-gray-50 dark:bg-gray-900/40 p-3 rounded-xl border border-gray-200 dark:border-gray-700">
                    <div class="relative flex-1 min-w-[190px]">
                        <i class="fa-solid fa-magnifying-glass absolute left-2.5 top-2.5 text-gray-400"></i>
                        <input id="planSearchInput_personal" type="text" value="${esc(cfg.search)}" oninput="planUpdateFilter('personal','search',this.value)" placeholder="Buscar nombre, aptitud, vehículo..." class="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800">
                    </div>
                    <select onchange="planUpdateFilter('personal','rol',this.value)" class="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 font-semibold">
                        <option value="ALL" ${cfg.rol === 'ALL' ? 'selected' : ''}>Todos los Roles</option>
                        ${state.roles.map(r => `<option value="${esc(r)}" ${cfg.rol === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
                    </select>
                    <select onchange="planUpdateFilter('personal','categoria',this.value)" class="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 font-semibold">
                        <option value="ALL" ${cfg.categoria === 'ALL' ? 'selected' : ''}>Todas las Categorías</option>
                        ${state.categorias.map(c => `<option value="${esc(c)}" ${cfg.categoria === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                    </select>
                    <select onchange="planUpdateFilter('personal','sort',this.value)" class="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 font-semibold">
                        <option value="nombre_asc" ${cfg.sort === 'nombre_asc' ? 'selected' : ''}>Nombre (A–Z)</option>
                        <option value="nombre_desc" ${cfg.sort === 'nombre_desc' ? 'selected' : ''}>Nombre (Z–A)</option>
                        <option value="rol_asc" ${cfg.sort === 'rol_asc' ? 'selected' : ''}>Por Rol</option>
                        <option value="cat_asc" ${cfg.sort === 'cat_asc' ? 'selected' : ''}>Por Categoría</option>
                    </select>
                    <select onchange="planUpdatePageSize('personal', this.value)" class="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 font-bold">
                        <option value="10" ${cfg.size == 10 ? 'selected' : ''}>10 / pág</option>
                        <option value="20" ${cfg.size == 20 ? 'selected' : ''}>20 / pág</option>
                        <option value="50" ${cfg.size == 50 ? 'selected' : ''}>50 / pág</option>
                        <option value="0" ${cfg.size == 0 ? 'selected' : ''}>Todos</option>
                    </select>
                </div>

                <div class="overflow-x-auto">
                    <table class="w-full text-sm border-collapse">
                        <thead>
                            <tr class="bg-gray-50 dark:bg-gray-900/50 text-left text-xs text-gray-600 dark:text-gray-300">
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Nombre</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Rol (Gestión)</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Categoría</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Aptitudes / Requisitos</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Vehículo habitual</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Limitaciones / Seguridad</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700 text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${pageInfo.visible.length ? pageInfo.visible.map(p => `
                                <tr class="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                                    <td class="p-2 border border-gray-200 dark:border-gray-700 font-medium text-gray-900 dark:text-white">${esc(p.nombre)}</td>
                                    <td class="p-2 border border-gray-200 dark:border-gray-700">
                                        <span class="text-xs px-2 py-0.5 rounded-full font-semibold ${getRolBadgeClass(p.rol)}">${esc(p.rol)}</span>
                                    </td>
                                    <td class="p-2 border border-gray-200 dark:border-gray-700">
                                        <span class="text-xs px-2 py-0.5 rounded-full font-semibold ${getCategoriaBadgeClass(p.categoria)}">${esc(p.categoria)}</span>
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
                                        <button type="button" onclick="planDeletePersonal('${p.id}')" class="px-2 py-1 text-xs rounded bg-red-100 text-red-700 hover:bg-red-200">Eliminar</button>
                                    </td>
                                </tr>
                            `).join('') : `<tr><td colspan="7" class="p-6 text-center text-xs text-gray-400">No hay registros que coincidan con el filtro.</td></tr>`}
                        </tbody>
                    </table>
                </div>

                ${renderPaginationFooter('personal', pageInfo, 'personas')}
            </div>
        `;
    }

    function renderAsignacionesView() {
        const cfg = ui.asignaciones;
        const q = cfg.search.toLowerCase().trim();

        let filtered = state.asignaciones.filter(a => {
            if (cfg.turno !== 'ALL' && a.turno !== cfg.turno) return false;
            if (!matchesResponsableFilter(a, cfg.responsable)) return false;
            if (q) {
                const names = (a.operariosIds || []).map(id => state.personal.find(x => x.id === id)?.nombre || '').join(' ');
                const hay = `${a.titulo} ${a.ubicacion || ''} ${a.fecha} ${a.turno} ${a.vehiculo} ${names} ${(a.requisitos || []).join(' ')} ${a.notas}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        filtered.sort((a, b) => {
            if (cfg.sort === 'fecha_desc') return (b.fecha || '').localeCompare(a.fecha || '');
            if (cfg.sort === 'fecha_asc') return (a.fecha || '').localeCompare(b.fecha || '');
            if (cfg.sort === 'titulo_asc') return (a.titulo || '').localeCompare(b.titulo || '', 'es');
            return 0;
        });

        const pageInfo = paginate(filtered, cfg);

        return `
            <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 class="font-bold text-gray-900 dark:text-white">Listado de Asignaciones (${filtered.length} de ${state.asignaciones.length})</h3>
                        <p class="text-xs text-gray-500">Vista tabular de todas las tareas planificadas con filtros, ordenación y paginación.</p>
                    </div>
                    <button type="button" onclick="planOpenAsignacionModal()" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">
                        <i class="fa-solid fa-plus mr-1"></i>Nueva Asignación
                    </button>
                </div>

                <div class="flex flex-wrap items-center gap-2 text-xs bg-gray-50 dark:bg-gray-900/40 p-3 rounded-xl border border-gray-200 dark:border-gray-700">
                    <div class="relative flex-1 min-w-[190px]">
                        <i class="fa-solid fa-magnifying-glass absolute left-2.5 top-2.5 text-gray-400"></i>
                        <input id="planSearchInput_asignaciones" type="text" value="${esc(cfg.search)}" oninput="planUpdateFilter('asignaciones','search',this.value)" placeholder="Buscar obra, persona, vehículo..." class="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800">
                    </div>
                    <select onchange="planUpdateFilter('asignaciones','responsable',this.value)" class="px-2.5 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-gray-800 font-semibold">
                        <option value="ALL" ${cfg.responsable === 'ALL' ? 'selected' : ''}>Todos los responsables</option>
                        ${syncMeta && syncMeta.author ? `<option value="MINE" ${cfg.responsable === 'MINE' ? 'selected' : ''}>Mías (${esc(syncMeta.author)})</option>` : ''}
                        ${getResponsablesList().filter(r => !syncMeta || !syncMeta.author || r.toLowerCase() !== syncMeta.author.toLowerCase()).map(r => `<option value="${esc(r)}" ${cfg.responsable === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
                    </select>
                    <select onchange="planUpdateFilter('asignaciones','turno',this.value)" class="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 font-semibold">
                        <option value="ALL" ${cfg.turno === 'ALL' ? 'selected' : ''}>Todos los Turnos</option>
                        <option value="manana" ${cfg.turno === 'manana' ? 'selected' : ''}>Mañana</option>
                        <option value="tarde" ${cfg.turno === 'tarde' ? 'selected' : ''}>Tarde</option>
                        <option value="noche" ${cfg.turno === 'noche' ? 'selected' : ''}>Noche</option>
                    </select>
                    <select onchange="planUpdateFilter('asignaciones','sort',this.value)" class="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 font-semibold">
                        <option value="fecha_desc" ${cfg.sort === 'fecha_desc' ? 'selected' : ''}>Fecha (más reciente)</option>
                        <option value="fecha_asc" ${cfg.sort === 'fecha_asc' ? 'selected' : ''}>Fecha (más antigua)</option>
                        <option value="titulo_asc" ${cfg.sort === 'titulo_asc' ? 'selected' : ''}>Obra / Tarea (A–Z)</option>
                    </select>
                    <select onchange="planUpdatePageSize('asignaciones', this.value)" class="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 font-bold">
                        <option value="10" ${cfg.size == 10 ? 'selected' : ''}>10 / pág</option>
                        <option value="20" ${cfg.size == 20 ? 'selected' : ''}>20 / pág</option>
                        <option value="50" ${cfg.size == 50 ? 'selected' : ''}>50 / pág</option>
                        <option value="0" ${cfg.size == 0 ? 'selected' : ''}>Todos</option>
                    </select>
                </div>

                <div class="overflow-x-auto">
                    <table class="w-full text-sm border-collapse">
                        <thead>
                            <tr class="bg-gray-50 dark:bg-gray-900/50 text-left text-xs text-gray-600 dark:text-gray-300">
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Fecha</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Turno</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Obra / Tarea</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Vehículo</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700">Equipo</th>
                                <th class="p-2 border border-gray-200 dark:border-gray-700 text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${pageInfo.visible.length ? pageInfo.visible.map(a => {
                                const names = (a.operariosIds || []).map(id => state.personal.find(x => x.id === id)?.nombre || '').filter(Boolean);
                                return `
                                    <tr class="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                                        <td class="p-2 border border-gray-200 dark:border-gray-700 font-mono text-xs whitespace-nowrap">${esc(typeof formatDateES === "function" ? formatDateES(a.fecha) : a.fecha)}</td>
                                        <td class="p-2 border border-gray-200 dark:border-gray-700 text-xs"><div class="capitalize">${esc(a.turno)}</div>${(a.horaInicio || a.horaFin) ? `<div class="text-[11px] font-mono text-sky-700 dark:text-sky-300">${esc(a.horaInicio || '—')}–${esc(a.horaFin || '—')}</div>` : ''}</td>
                                        <td class="p-2 border border-gray-200 dark:border-gray-700 font-medium text-gray-900 dark:text-white"><div>${esc(a.titulo)}</div>${(a.ubicacion || a.mapsUrl) ? `<a href="${esc(safeHttpUrl(a.mapsUrl, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a.ubicacion || '')))}" target="_blank" rel="noopener" class="text-[11px] font-normal text-rose-600 dark:text-rose-400 hover:underline"><i class="fa-solid fa-location-dot mr-0.5"></i>${esc(a.ubicacion || 'Ver en Maps')}</a>` : ''}</td>
                                        <td class="p-2 border border-gray-200 dark:border-gray-700 text-xs">${a.vehiculo ? esc(a.vehiculo) : '—'}</td>
                                        <td class="p-2 border border-gray-200 dark:border-gray-700 text-xs">${names.length ? names.map(esc).join(', ') : '<span class="text-gray-400">Sin asignar</span>'}</td>
                                        <td class="p-2 border border-gray-200 dark:border-gray-700 text-right whitespace-nowrap">
                                            <button type="button" onclick="planOpenAsignacionModal('${a.id}')" class="px-2 py-1 text-xs rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 mr-1">Editar</button>
                                            <button type="button" onclick="planDeleteAsignacion('${a.id}')" class="px-2 py-1 text-xs rounded bg-red-100 text-red-700 hover:bg-red-200">Eliminar</button>
                                        </td>
                                    </tr>
                                `;
                            }).join('') : `<tr><td colspan="6" class="p-6 text-center text-xs text-gray-400">No hay asignaciones registradas.</td></tr>`}
                        </tbody>
                    </table>
                </div>

                ${renderPaginationFooter('asignaciones', pageInfo, 'asignaciones')}
            </div>
        `;
    }

    function renderCatalogosView() {
        return `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <!-- Roles (editable, permite crear más roles) -->
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-3">
                    <div>
                        <h3 class="font-bold text-gray-900 dark:text-white">Roles de Gestión (Editable)</h3>
                        <p class="text-[11px] text-gray-500">Función organizativa dentro del grupo (ej: Responsable, Operario, Encargado, Coordinador...).</p>
                    </div>
                    <div class="flex gap-2">
                        <input id="planNewRolInput" type="text" placeholder="Ej: Encargado, Coordinador, Prácticas..." class="flex-1 px-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        <button type="button" onclick="planAddRol()" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-brand-600 text-white">Añadir</button>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        ${state.roles.map((r, idx) => `
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${getRolBadgeClass(r)}">
                                ${esc(r)}
                                ${state.roles.length > 1 ? `<button type="button" onclick="planRemoveRol(${idx})" class="hover:text-red-600 font-bold">&times;</button>` : ''}
                            </span>
                        `).join('')}
                    </div>
                </div>

                <!-- Categorías profesionales -->
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-3">
                    <div>
                        <h3 class="font-bold text-gray-900 dark:text-white">Categorías Profesionales (Editable)</h3>
                        <p class="text-[11px] text-gray-500">Clasificación categórica (Técnico, Oficial, Jardinero, Auxiliar...).</p>
                    </div>
                    <div class="flex gap-2">
                        <input id="planNewCatInput" type="text" placeholder="Ej: Capataz, Peón especializado..." class="flex-1 px-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        <button type="button" onclick="planAddCategoria()" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-brand-600 text-white">Añadir</button>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        ${state.categorias.map((c, idx) => `
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${getCategoriaBadgeClass(c)}">
                                ${esc(c)}
                                ${state.categorias.length > 1 ? `<button type="button" onclick="planRemoveCategoria(${idx})" class="hover:text-red-600 font-bold">&times;</button>` : ''}
                            </span>
                        `).join('')}
                    </div>
                </div>

                <!-- Requisitos -->
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-3">
                    <h3 class="font-bold text-gray-900 dark:text-white">Catálogo de Requisitos / Aptitudes</h3>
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
                                <span>${esc(v)}</span>
                                ${getVehiculoCaps(v).length ? `<span class="text-[10px] opacity-75">(${esc(getVehiculoCaps(v).join(', '))})</span>` : ''}
                                <button type="button" onclick="planEditVehiculoCaps('${esc(v)}')" class="hover:text-emerald-600 font-bold" title="Editar etiquetas / capacidades de este vehículo"><i class="fa-solid fa-tag text-[10px]"></i></button>
                                <button type="button" onclick="planRemoveVehiculo(${idx})" class="hover:text-red-600 font-bold">&times;</button>
                            </span>
                        `).join('')}
                    </div>
                    <label class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 pt-2 border-t border-gray-100 dark:border-gray-700 cursor-pointer">
                        <input type="checkbox" ${state.forceVehiculos ? 'checked' : ''} onchange="planToggleForceVehiculos(this.checked)" class="rounded border-gray-300 text-indigo-600">
                        Forzar disponibilidad de vehículos (mantiene el aviso suave pero permite doblar uso)
                    </label>
                </div>
                <!-- Sincronización en la nube (Cloudflare Worker) -->
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-3 md:col-span-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 class="font-bold text-gray-900 dark:text-white"><i class="fa-solid fa-cloud-arrow-up text-sky-600 mr-1.5"></i>Sincronización Compartida (Cloudflare Worker)</h3>
                            <p class="text-[11px] text-gray-500">Permite que Eva y Jesús vean la misma planificación en tiempo real, funcionando también sin conexión (modo local) y avisando antes de pisar cambios.</p>
                        </div>
                        <span class="text-[11px] font-mono text-gray-500">Versión base: v${syncMeta.baseVersion || 0}${syncMeta.lastSyncedAt ? ' · Última sync: ' + esc(new Date(syncMeta.lastSyncedAt).toLocaleTimeString('es-ES')) : ''}</span>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                        <div class="md:col-span-2">
                            <label class="block font-semibold mb-0.5">URL del endpoint del Worker</label>
                            <input id="planSyncWorkerUrl" type="url" value="${esc(syncMeta.workerUrl || DEFAULT_WORKER_URL)}" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        </div>
                        <div>
                            <label class="block font-semibold mb-0.5">Tu nombre (para el historial)</label>
                            <input id="planSyncAuthor" type="text" value="${esc(syncMeta.author || '')}" placeholder="Ej: Eva Palanca / Jesús Sierra" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        </div>
                        <div class="md:col-span-2">
                            <label class="block font-semibold mb-0.5">Token de acceso opcional (X-Plan-Token)</label>
                            <input id="planSyncToken" type="password" value="${esc(syncMeta.token || '')}" placeholder="Dejar vacío si no configuraste PLANIFICACION_TOKEN en Cloudflare" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        </div>
                        <div class="flex items-end gap-2">
                            <button type="button" onclick="planSaveSyncConfig()" class="flex-1 px-3 py-1.5 rounded-lg font-semibold bg-brand-600 text-white">Guardar</button>
                            <button type="button" onclick="planSyncWithWorker('auto')" class="flex-1 px-3 py-1.5 rounded-lg font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">Sincronizar</button>
                        </div>
                    </div>
                </div>
                <!-- Festivos Laborales y Locales (Convenio Jardinería) -->
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 space-y-3 md:col-span-2">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 class="font-bold text-gray-900 dark:text-white"><i class="fa-regular fa-calendar-xmark text-rose-500 mr-1.5"></i>Festivos Laborales (Convenio Jardinería + Fiestas Locales)</h3>
                            <p class="text-[11px] text-gray-500">Las tareas recurrentes nunca se generarán en sábado, domingo ni en ninguno de estos días festivos.</p>
                        </div>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <input id="planImportFestYear" type="number" list="planImportFestYearList" min="2000" max="2100" step="1"
                                value="${new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0)}"
                                placeholder="Año" title="Elige un año del desplegable o escribe cualquiera (ej: 2035)"
                                class="w-20 px-2 py-1 rounded-lg text-xs font-semibold border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                            <datalist id="planImportFestYearList">
                                ${Array.from({ length: 11 }, (_, i) => new Date().getFullYear() + i).map(y => `<option value="${y}"></option>`).join('')}
                            </datalist>
                            <button type="button" id="planBtnImportFestivos" onclick="planImportFestivosCV()" class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white transition">
                                <i class="fa-solid fa-cloud-arrow-down mr-1"></i>Importar festivos (CV/Nacional)
                            </button>
                            <button type="button" onclick="planResetFestivosDefault()" class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-700 hover:bg-gray-200">Restaurar 2026</button>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input id="planNewFestFecha" type="date" class="px-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        <input id="planNewFestNombre" type="text" placeholder="Ej: Fiestas de Paterna / Convenio" class="sm:col-span-2 px-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        <button type="button" onclick="planAddFestivo()" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white">Añadir festivo</button>
                    </div>
                    <div class="flex flex-wrap gap-2 max-h-40 overflow-y-auto pt-1">
                        ${(state.festivos || []).slice().sort((a,b) => a.fecha.localeCompare(b.fecha)).map((f, i) => `
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800">
                                <span class="font-mono font-bold">${esc(formatShortES(f.fecha))}</span> ${esc(f.nombre)}
                                <button type="button" onclick="planRemoveFestivo('${esc(f.fecha)}')" class="hover:text-red-600 font-bold">&times;</button>
                            </span>
                        `).join('')}
                    </div>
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
        const defaultTimes = {
            manana: { inicio: '07:30', fin: '15:30' },
            tarde: { inicio: '15:30', fin: '22:00' },
            noche: { inicio: '22:00', fin: '06:00' }
        };
        const tKey = existing ? (existing.turno || 'manana') : (defaultTurno || 'manana');
        const defT = defaultTimes[tKey] || defaultTimes.manana;
        const data = existing ? {
            ...existing,
            horaInicio: existing.horaInicio || defT.inicio,
            horaFin: existing.horaFin || defT.fin,
            ubicacion: existing.ubicacion || '',
            mapsUrl: existing.mapsUrl || '',
            puntoSalida: existing.puntoSalida || '',
            responsable: existing.responsable || (syncMeta && syncMeta.author ? syncMeta.author : ''),
            recurrencia: existing.recurrencia || 'ninguna',
            diaMes: existing.diaMes || '',
            ajusteNoLaborable: existing.ajusteNoLaborable || 'siguiente',
            diasPermitidos: Array.isArray(existing.diasPermitidos) ? existing.diasPermitidos : [],
            franjaPermitidaInicio: existing.franjaPermitidaInicio || '',
            franjaPermitidaFin: existing.franjaPermitidaFin || '',
            restriccionEstricta: existing.restriccionEstricta !== undefined ? Boolean(existing.restriccionEstricta) : true
        } : {
            id: '',
            titulo: '',
            fecha: defaultFecha || state.weekStart,
            turno: tKey,
            horaInicio: defT.inicio,
            horaFin: defT.fin,
            ubicacion: '',
            mapsUrl: '',
            puntoSalida: '',
            responsable: (syncMeta && syncMeta.author ? syncMeta.author : ''),
            recurrencia: 'ninguna',
            diaMes: '',
            ajusteNoLaborable: 'siguiente',
            diasPermitidos: [],
            franjaPermitidaInicio: '',
            franjaPermitidaFin: '',
            restriccionEstricta: true,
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
                        <div class="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div class="sm:col-span-2">
                                <label class="block text-xs font-semibold mb-1">Obra / Cliente / Tarea *</label>
                                <input id="planAsigTitulo" type="text" value="${esc(data.titulo)}" placeholder="Ej: Poda Parque Central" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                            </div>
                            <div>
                                <label class="block text-xs font-semibold mb-1"><i class="fa-solid fa-user-tie text-indigo-500 mr-1"></i>Responsable</label>
                                <select id="planAsigResponsable" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                    <option value="">— Sin asignar —</option>
                                    ${getResponsablesList().map(r => `<option value="${esc(r)}" ${(data.responsable || '').toLowerCase() === r.toLowerCase() ? 'selected' : ''}>${esc(r)}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                        <div class="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                                <label class="block text-xs font-semibold mb-1"><i class="fa-solid fa-location-dot text-rose-500 mr-1"></i>Ubicación / Dirección</label>
                                <input id="planAsigUbicacion" type="text" value="${esc(data.ubicacion || '')}" placeholder="Ej: Parque Central, Paterna" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                            </div>
                            <div>
                                <label class="block text-xs font-semibold mb-1"><i class="fa-solid fa-map-location-dot text-sky-600 mr-1"></i>Enlace Google Maps (opcional)</label>
                                <input id="planAsigMapsUrl" type="url" value="${esc(data.mapsUrl || '')}" placeholder="https://maps.google.com/..." class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                            </div>
                            <div class="md:col-span-2">
                                <label class="block text-xs font-semibold mb-1"><i class="fa-solid fa-flag-checkered text-teal-600 mr-1"></i>Salida distinta a la base (excepción opcional)</label>
                                <input id="planAsigPuntoSalida" type="text" value="${esc(data.puntoSalida || '')}" placeholder="Dejar vacío para salir desde ${esc(state.baseOrigen || DEFAULT_BASE_ORIGEN)}" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Fecha</label>
                            <input id="planAsigFecha" type="date" value="${esc(data.fecha)}" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Turno</label>
                            <select id="planAsigTurno" onchange="planSyncTurnoTimes(this.value)" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                <option value="manana" ${data.turno === 'manana' ? 'selected' : ''}>Mañana (7:30–15:30 · Almuerzo 30m)</option>
                                <option value="tarde" ${data.turno === 'tarde' ? 'selected' : ''}>Tarde (15:30–22:00)</option>
                                <option value="noche" ${data.turno === 'noche' ? 'selected' : ''}>Noche (22:00–06:00 · Descanso post-nocturno)</option>
                            </select>
                        </div>
                        <div class="md:col-span-2 grid grid-cols-2 gap-3">
                            <div>
                                <label class="block text-xs font-semibold mb-1">Hora inicio</label>
                                <input id="planAsigHoraInicio" type="time" value="${esc(data.horaInicio || '')}" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                            </div>
                            <div>
                                <label class="block text-xs font-semibold mb-1">Hora fin</label>
                                <input id="planAsigHoraFin" type="time" value="${esc(data.horaFin || '')}" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Mín. / Máx. Personas</label>
                            <div class="flex gap-2">
                                <input id="planAsigMin" type="number" min="0" value="${data.minOp ?? 1}" class="w-1/2 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900" placeholder="Mín">
                                <input id="planAsigMax" type="number" min="1" value="${data.maxOp ?? 6}" class="w-1/2 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900" placeholder="Máx">
                            </div>
                        </div>
                        <div class="space-y-1.5">
                            <div class="flex items-center justify-between gap-2">
                                <label class="block text-xs font-semibold">Vehículo</label>
                                <label class="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-600 dark:text-gray-300 cursor-pointer select-none">
                                    <input id="planAsigVehFijo" type="checkbox" ${data.vehiculoFijo ? 'checked' : ''} class="rounded text-indigo-600">
                                    🔒 Fijar vehículo
                                </label>
                            </div>
                            <select id="planAsigVeh" ${data.noRequiereVehiculo ? 'disabled' : ''} class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900 disabled:opacity-40">
                                <option value="">— Automático (optimizador) —</option>
                                ${state.vehiculos.map(v => `<option value="${esc(v)}" ${data.vehiculo === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
                            </select>
                            <label class="inline-flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-300 cursor-pointer select-none">
                                <input id="planAsigNoVeh" type="checkbox" ${data.noRequiereVehiculo ? 'checked' : ''} onchange="document.getElementById('planAsigVeh').disabled = this.checked; if(this.checked) document.getElementById('planAsigVeh').value='';" class="rounded text-amber-600">
                                No requiere vehículo (a pie / obra cercana)
                            </label>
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
                                    <div class="inline-flex items-center gap-1 text-xs truncate" title="${esc(p.nombre)} · ${esc(p.rol)} / ${esc(p.categoria)}${p.limitaciones ? ' — ⚠ ' + esc(p.limitaciones) : ''}">
                                        <label class="inline-flex items-center gap-1.5 cursor-pointer truncate flex-1">
                                            <input type="checkbox" name="planAsigOp" value="${p.id}" ${(data.operariosIds || []).includes(p.id) ? 'checked' : ''} class="rounded">
                                            <span class="truncate">${esc(p.nombre)}</span>
                                            ${p.limitaciones ? '<span class="text-amber-500">⚠</span>' : ''}
                                        </label>
                                        <label class="cursor-pointer flex-shrink-0 text-[10px]" title="Fijar operario 🔒 (la optimización no lo moverá)">
                                            <input type="checkbox" name="planAsigOpFijo" value="${p.id}" ${(data.operariosFijosIds || []).includes(p.id) ? 'checked' : ''} class="sr-only peer">
                                            <span class="px-1 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-400 peer-checked:bg-indigo-600 peer-checked:text-white transition">🔒</span>
                                        </label>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                        <div class="md:col-span-2 p-3 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-2">
                            <div class="text-xs font-bold text-sky-900 dark:text-sky-200"><i class="fa-solid fa-repeat mr-1"></i>Recurrencia (evita sábados, domingos y festivos)</div>
                            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div>
                                    <label class="block text-[11px] font-semibold mb-0.5">Repetición</label>
                                    <select id="planAsigRecurrencia" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                        <option value="ninguna" ${data.recurrencia === 'ninguna' ? 'selected' : ''}>Puntual (sin repetición)</option>
                                        <option value="semanal" ${data.recurrencia === 'semanal' ? 'selected' : ''}>Semanal</option>
                                        <option value="quincenal" ${data.recurrencia === 'quincenal' ? 'selected' : ''}>Quincenal (14 días)</option>
                                        <option value="mensual" ${data.recurrencia === 'mensual' ? 'selected' : ''}>Mensual (día fijo)</option>
                                    </select>
                                </div>
                                <div>
                                    <label class="block text-[11px] font-semibold mb-0.5">Día del mes (si mensual)</label>
                                    <input id="planAsigDiaMes" type="number" min="1" max="31" value="${esc(data.diaMes || '')}" placeholder="Ej: 15" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                </div>
                                <div>
                                    <label class="block text-[11px] font-semibold mb-0.5">Si cae en Sáb/Dom/Festivo</label>
                                    <select id="planAsigAjusteNoLab" class="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                        <option value="siguiente" ${data.ajusteNoLaborable !== 'anterior' ? 'selected' : ''}>Pasar al siguiente laborable</option>
                                        <option value="anterior" ${data.ajusteNoLaborable === 'anterior' ? 'selected' : ''}>Adelantar al laborable anterior</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                        <div class="md:col-span-2 p-3 rounded-lg bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-2">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <div class="text-xs font-bold text-amber-900 dark:text-amber-200"><i class="fa-regular fa-calendar-check mr-1"></i>Preferencias / Restricciones del cliente (opcional)</div>
                                <label class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 cursor-pointer select-none">
                                    <input id="planAsigRestEstricta" type="checkbox" ${data.restriccionEstricta !== false ? 'checked' : ''} class="rounded text-amber-600">
                                    Restricción estricta (forzar)
                                </label>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="text-[11px] font-semibold text-gray-600 dark:text-gray-300 mr-1">Días permitidos:</span>
                                ${DIAS_SEMANA_LABELS.map(x => `
                                    <label class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 cursor-pointer select-none">
                                        <input type="checkbox" name="planAsigDiaPerm" value="${x.d}" ${(data.diasPermitidos || []).includes(x.d) ? 'checked' : ''} class="rounded text-amber-600">
                                        ${x.short}
                                    </label>
                                `).join('')}
                                <span class="text-[10px] text-gray-500 ml-1">(ninguno = cualquier día)</span>
                            </div>
                            <div class="grid grid-cols-2 gap-2 pt-1">
                                <div>
                                    <label class="block text-[10px] font-semibold mb-0.5 text-gray-600 dark:text-gray-300">Franja permitida desde</label>
                                    <input id="planAsigFranjaIni" type="time" value="${esc(data.franjaPermitidaInicio || '')}" class="w-full px-2.5 py-1 text-xs rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                </div>
                                <div>
                                    <label class="block text-[10px] font-semibold mb-0.5 text-gray-600 dark:text-gray-300">Franja permitida hasta</label>
                                    <input id="planAsigFranjaFin" type="time" value="${esc(data.franjaPermitidaFin || '')}" class="w-full px-2.5 py-1 text-xs rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                </div>
                            </div>
                        </div>
                        <div class="md:col-span-2">
                            <label class="block text-xs font-semibold mb-1.5"><i class="fa-solid fa-palette text-brand-600 mr-1"></i>Color de la tarjeta</label>
                            <input id="planAsigColor" type="hidden" value="${esc(data.color || 'default')}">
                            <div id="planAsigColorSwatches" class="flex flex-wrap gap-1.5">${renderPlanColorSwatches(data.color || 'default')}</div>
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
                            ${existing ? `<button type="button" onclick="planDeleteAsignacion('${existing.id}')" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-red-100 text-red-700 hover:bg-red-200 mr-1.5">Eliminar</button><button type="button" onclick="planRunAutoOptimizeSingle('${existing.id}')" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-teal-600 hover:bg-teal-700 text-white" title="Completar equipo y vehículo óptimo solo para esta tarea"><i class="fa-solid fa-wand-magic-sparkles mr-1"></i>Auto-completar tarea</button>` : ''}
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
            if (typeof showToast === 'function') showToast('Introduce un título para la obra / tarea.');
            return;
        }
        const turnoVal = document.getElementById('planAsigTurno').value || 'manana';
        const horaInicioVal = document.getElementById('planAsigHoraInicio').value || '';
        const horaFinVal = document.getElementById('planAsigHoraFin').value || '';
        if (horaInicioVal && horaFinVal) {
            const iniMin = parseTimeToMinutes(horaInicioVal);
            const finMin = parseTimeToMinutes(horaFinVal);
            if (iniMin !== null && finMin !== null) {
                if (turnoVal === 'noche') {
                    if (iniMin === finMin) {
                        if (typeof showToast === 'function') showToast('La hora de inicio y la hora de fin no pueden ser iguales.');
                        return;
                    }
                } else if (iniMin >= finMin) {
                    if (typeof showToast === 'function') showToast('La hora de inicio debe ser anterior a la hora de finalización.');
                    return;
                }
            }
        }
        const payload = {
            id: existingId || ('asig_' + Date.now()),
            titulo,
            responsable: (document.getElementById('planAsigResponsable')?.value || '').trim(),
            fecha: document.getElementById('planAsigFecha').value || state.weekStart,
            turno: document.getElementById('planAsigTurno').value || 'manana',
            horaInicio: document.getElementById('planAsigHoraInicio').value || '',
            horaFin: document.getElementById('planAsigHoraFin').value || '',
            ubicacion: (document.getElementById('planAsigUbicacion')?.value || '').trim(),
            mapsUrl: (document.getElementById('planAsigMapsUrl')?.value || '').trim(),
            puntoSalida: (document.getElementById('planAsigPuntoSalida')?.value || '').trim(),
            recurrencia: document.getElementById('planAsigRecurrencia')?.value || 'ninguna',
            diaMes: document.getElementById('planAsigDiaMes')?.value ? Number(document.getElementById('planAsigDiaMes').value) : '',
            ajusteNoLaborable: document.getElementById('planAsigAjusteNoLab')?.value || 'siguiente',
            minOp: Number(document.getElementById('planAsigMin').value) || 0,
            maxOp: Number(document.getElementById('planAsigMax').value) || 0,
            responsableFijo: true,
            vehiculo: document.getElementById('planAsigNoVeh')?.checked ? '' : (document.getElementById('planAsigVeh').value || ''),
            vehiculoFijo: Boolean(document.getElementById('planAsigVehFijo')?.checked && !document.getElementById('planAsigNoVeh')?.checked),
            noRequiereVehiculo: Boolean(document.getElementById('planAsigNoVeh')?.checked),
            requisitos: Array.from(document.querySelectorAll('input[name="planAsigReq"]:checked')).map(el => el.value),
            operariosIds: Array.from(document.querySelectorAll('input[name="planAsigOp"]:checked')).map(el => el.value),
            operariosFijosIds: Array.from(document.querySelectorAll('input[name="planAsigOpFijo"]:checked')).map(el => el.value),
            diasPermitidos: Array.from(document.querySelectorAll('input[name="planAsigDiaPerm"]:checked')).map(el => Number(el.value)),
            franjaPermitidaInicio: (document.getElementById('planAsigFranjaIni')?.value || '').trim(),
            franjaPermitidaFin: (document.getElementById('planAsigFranjaFin')?.value || '').trim(),
            restriccionEstricta: Boolean(document.getElementById('planAsigRestEstricta')?.checked),
            color: document.getElementById('planAsigColor')?.value || 'default',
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
        const p = existing || {
            id: '',
            nombre: '',
            rol: state.roles.includes('Operario') ? 'Operario' : state.roles[0],
            categoria: state.categorias.includes('Jardinero') ? 'Jardinero' : state.categorias[0],
            aptitudes: [],
            vehiculo: '',
            limitaciones: ''
        };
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
                        <div class="grid grid-cols-2 gap-3">
                            <div>
                                <label class="block text-xs font-semibold mb-1">Rol (Función de gestión)</label>
                                <select id="planPersRol" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                    ${state.roles.map(r => `<option value="${esc(r)}" ${p.rol === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
                                </select>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold mb-1">Categoría profesional</label>
                                <select id="planPersCat" class="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-900">
                                    ${state.categorias.map(c => `<option value="${esc(c)}" ${p.categoria === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                                </select>
                            </div>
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

    let activeOptTab = 'rutas';
    let optRangeMode = 'semana'; // 'dia' | 'semana' | 'mes' | 'rango'
    let optRangeFrom = '';
    let optRangeTo = '';

    function getOptRange() {
        const todayIso = formatISO(new Date());
        if (optRangeMode === 'dia') {
            const d = optRangeFrom || state.weekStart || todayIso;
            return { from: d, to: d };
        }
        if (optRangeMode === 'mes') {
            const base = new Date((optRangeFrom || state.weekStart || todayIso) + 'T00:00:00');
            const first = new Date(base.getFullYear(), base.getMonth(), 1);
            const last = new Date(base.getFullYear(), base.getMonth() + 1, 0);
            return { from: formatISO(first), to: formatISO(last) };
        }
        if (optRangeMode === 'rango') {
            const f = optRangeFrom || state.weekStart || todayIso;
            const t = optRangeTo || addDays(f, 14);
            return { from: f <= t ? f : t, to: f <= t ? t : f };
        }
        // semana
        const days = getVisibleDays();
        return { from: days[0].iso, to: days[days.length - 1].iso };
    }

    function openOptimizarModal(tab) {
        if (tab) activeOptTab = tab;
        const root = document.getElementById('planModalRoot');
        if (!root) return;

        const days = getVisibleDays();
        const optRange = getOptRange();
        const weekAsigs = state.asignaciones.filter(a => a.fecha >= optRange.from && a.fecha <= optRange.to);
        const turnos = getVisibleTurnos();

        const tabs = [
            { key: 'rutas', label: 'Rutas', icon: 'fa-route' },
            { key: 'vehiculos', label: 'Vehículos', icon: 'fa-truck' },
            { key: 'equipo', label: 'Equipo', icon: 'fa-users' },
            { key: 'seguridad', label: 'Seguridad y req.', icon: 'fa-shield-halved' },
            { key: 'lluvia', label: 'Lluvia / Plan B', icon: 'fa-cloud-rain' }
        ];

        const baseOrigenVal = (state.baseOrigen || DEFAULT_BASE_ORIGEN).trim();
        const isRoundTrip = Boolean(state.roundTripRuta);

        const buildMapsRouteUrl = (items) => {
            const stops = items.map(it => (it.ubicacion || '').trim()).filter(Boolean);
            const exceptionOrigin = items.map(it => (it.puntoSalida || '').trim()).find(Boolean) || '';
            const originAddr = exceptionOrigin || baseOrigenVal;
            if (stops.length === 0) return '';
            if (!originAddr) {
                if (stops.length === 1) {
                    return safeHttpUrl(items[0].mapsUrl, `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stops[0])}`);
                }
                const origin = encodeURIComponent(stops[0]);
                const destination = encodeURIComponent(stops[stops.length - 1]);
                const waypoints = stops.slice(1, -1).map(s => encodeURIComponent(s)).join('|');
                let url = `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${origin}&destination=${destination}`;
                if (waypoints) url += `&waypoints=${waypoints}`;
                return url;
            }
            const origin = encodeURIComponent(originAddr);
            const destination = isRoundTrip ? encodeURIComponent(originAddr) : encodeURIComponent(stops[stops.length - 1]);
            const midStops = isRoundTrip ? stops : stops.slice(0, -1);
            const waypoints = midStops.map(s => encodeURIComponent(s)).join('|');
            let url = `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${origin}&destination=${destination}`;
            if (waypoints) url += `&waypoints=${waypoints}`;
            return url;
        };

        let bodyHtml = '';

        // --- PESTAÑA 1: RUTAS ---
        if (activeOptTab === 'rutas') {
            const grouped = {};
            weekAsigs.forEach(a => {
                const loc = (a.ubicacion || '').trim();
                if (!loc && !a.mapsUrl) return;
                const vehKey = a.vehiculo ? a.vehiculo : 'Sin vehículo asignado';
                const groupKey = `${a.fecha}__${vehKey}`;
                if (!grouped[groupKey]) grouped[groupKey] = { fecha: a.fecha, vehiculo: vehKey, items: [] };
                grouped[groupKey].items.push(a);
            });
            const groups = Object.values(grouped).sort((a, b) =>
                a.fecha.localeCompare(b.fecha) || a.vehiculo.localeCompare(b.vehiculo, 'es')
            );
            groups.forEach(g => g.items.sort((x, y) => (x.horaInicio || '99:99').localeCompare(y.horaInicio || '99:99')));

            const baseBarHtml = `
                <div class="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 space-y-2 mb-3">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span class="font-bold text-teal-900 dark:text-teal-200"><i class="fa-solid fa-warehouse mr-1"></i>Base de salida por defecto</span>
                        <label class="inline-flex items-center gap-1.5 text-teal-900 dark:text-teal-200 cursor-pointer select-none">
                            <input type="checkbox" ${isRoundTrip ? 'checked' : ''} onchange="planToggleRoundTripRuta(this.checked)" class="rounded border-teal-300 text-teal-600">
                            Incluir regreso a la base
                        </label>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <input id="planBaseOrigenInput" type="text" value="${esc(baseOrigenVal)}" placeholder="${esc(DEFAULT_BASE_ORIGEN)}" class="flex-1 min-w-[240px] px-3 py-1.5 text-xs rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-gray-900">
                        <a href="${esc(DEFAULT_BASE_MAPS_URL)}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-gray-800 text-teal-700 dark:text-teal-300 border border-teal-300 dark:border-teal-700 hover:bg-teal-50 inline-flex items-center gap-1"><i class="fa-solid fa-location-dot text-rose-500"></i>Ver base en Maps</a>
                        <button type="button" onclick="planSaveBaseOrigen()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white">Guardar base</button>
                    </div>
                </div>
            `;

            bodyHtml = baseBarHtml + (groups.length ? `
                <div class="space-y-3">
                    ${groups.map(g => {
                        const routeUrl = buildMapsRouteUrl(g.items);
                        const exceptionOrigin = g.items.map(it => (it.puntoSalida || '').trim()).find(Boolean) || '';
                        const usedOrigin = exceptionOrigin || baseOrigenVal;
                        return `
                            <div class="p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 space-y-2.5">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <span class="px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200 font-mono text-xs font-bold">${esc(formatShortES(g.fecha))}</span>
                                        <span class="font-bold text-sm text-gray-900 dark:text-white"><i class="fa-solid fa-truck text-indigo-500 mr-1"></i>${esc(g.vehiculo)}</span>
                                        <span class="text-xs text-gray-500">(${g.items.length} ${g.items.length === 1 ? 'parada' : 'paradas'})</span>
                                        ${exceptionOrigin ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Excepción salida: ${esc(exceptionOrigin)}</span>` : ''}
                                    </div>
                                    ${routeUrl ? `
                                        <a href="${esc(routeUrl)}" target="_blank" rel="noopener"
                                            class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition inline-flex items-center gap-1.5">
                                            <i class="fa-solid fa-diamond-turn-right"></i>Abrir ruta desde ${exceptionOrigin ? 'excepción' : 'base'} en Maps
                                        </a>
                                    ` : ''}
                                </div>
                                <div class="text-[11px] text-gray-500 dark:text-gray-400">
                                    <i class="fa-solid fa-flag text-teal-600 mr-1"></i>Salida: <strong>${esc(usedOrigin)}</strong>${isRoundTrip ? ' · Regreso a base incluido' : ''}
                                </div>
                                <ol class="list-decimal list-inside space-y-1 text-xs text-gray-700 dark:text-gray-300">
                                    ${g.items.map(it => {
                                        const names = (it.operariosIds || []).map(id => state.personal.find(p => p.id === id)?.nombre || '').filter(Boolean);
                                        return `
                                            <li>
                                                <span class="font-mono text-sky-700 dark:text-sky-300 font-semibold">${esc(it.horaInicio || '—')}–${esc(it.horaFin || '—')}</span>
                                                · <strong>${esc(it.titulo)}</strong>
                                                ${it.ubicacion ? `— <span class="text-rose-600 dark:text-rose-400"><i class="fa-solid fa-location-dot mr-0.5"></i>${esc(it.ubicacion)}</span>` : '— <span class="italic text-gray-400">Solo enlace Maps</span>'}
                                                ${names.length ? `<span class="text-gray-500"> (${esc(names.join(', '))})</span>` : ''}
                                            </li>
                                        `;
                                    }).join('')}
                                </ol>
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : `
                <div class="p-8 text-center text-sm text-gray-500 bg-gray-50 dark:bg-gray-900/40 rounded-xl border border-dashed border-gray-300 dark:border-gray-600">
                    <i class="fa-solid fa-map-location-dot text-3xl text-gray-300 dark:text-gray-600 mb-2"></i>
                    <p class="font-semibold text-gray-700 dark:text-gray-300">No hay asignaciones con ubicación en esta semana.</p>
                    <p class="text-xs mt-1">Añade una <strong>Ubicación / Dirección</strong> o un enlace de Google Maps a tus tareas para generar rutas desde la base.</p>
                </div>
            `);
        }

        // --- PESTAÑA 2: VEHÍCULOS ---
        else if (activeOptTab === 'vehiculos') {
            const sinVehiculo = weekAsigs.filter(a => !a.vehiculo);
            const slots = [];
            days.forEach(d => {
                turnos.forEach(t => {
                    const slotAsigs = weekAsigs.filter(a => a.fecha === d.iso && a.turno === t.key);
                    if (!slotAsigs.length) return;
                    const usedCounts = {};
                    slotAsigs.forEach(a => {
                        if (a.vehiculo) usedCounts[a.vehiculo] = (usedCounts[a.vehiculo] || 0) + 1;
                    });
                    const conflictos = Object.entries(usedCounts).filter(([, c]) => c > 1);
                    const libres = state.vehiculos.filter(v => !usedCounts[v]);
                    slots.push({ day: d, turno: t, slotAsigs, conflictos, libres, usedCounts });
                });
            });

            bodyHtml = `
                <div class="space-y-4">
                    ${sinVehiculo.length ? `
                        <div class="p-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 space-y-2">
                            <div class="text-xs font-bold text-amber-800 dark:text-amber-200">
                                <i class="fa-solid fa-triangle-exclamation mr-1"></i>Asignaciones sin vehículo en esta semana (${sinVehiculo.length})
                            </div>
                            <div class="space-y-1">
                                ${sinVehiculo.map(a => `
                                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-800 dark:text-gray-200 bg-white/70 dark:bg-gray-800/70 px-2.5 py-1.5 rounded-lg">
                                        <span><strong>${esc(formatShortES(a.fecha))}</strong> (${esc(a.turno)}) · ${esc(a.titulo)}</span>
                                        <button type="button" onclick="planOpenAsignacionModal('${a.id}')" class="px-2 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-semibold">Asignar</button>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}

                    ${slots.length ? `
                        <div class="space-y-2.5">
                            ${slots.map(s => `
                                <div class="p-3 rounded-xl border ${s.conflictos.length ? 'border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20' : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40'} space-y-2">
                                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <span class="font-bold text-gray-900 dark:text-white">${esc(s.day.label)} ${esc(s.day.shortDate)} · ${esc(s.turno.label)}</span>
                                        <span class="text-[11px] font-semibold ${s.conflictos.length ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'}">
                                            ${s.conflictos.length ? `⚠ ${s.conflictos.length} vehículo(s) duplicado(s)` : '✓ Sin solapamientos'}
                                        </span>
                                    </div>
                                    ${s.conflictos.length ? `
                                        <div class="text-xs text-red-700 dark:text-red-300">
                                            Duplicados: ${s.conflictos.map(([v, c]) => `<strong>${esc(v)}</strong> (${c}x)`).join(', ')}
                                        </div>
                                    ` : ''}
                                    <div class="flex flex-wrap gap-1.5 text-[11px]">
                                        ${s.libres.length
                                            ? `<span class="text-gray-500 font-semibold mr-1">Libres:</span>` + s.libres.map(v => `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">${esc(v)}</span>`).join('')
                                            : `<span class="text-amber-700 dark:text-amber-300 italic">No quedan vehículos libres en este turno.</span>`
                                        }
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    ` : `
                        <div class="p-8 text-center text-sm text-gray-500 bg-gray-50 dark:bg-gray-900/40 rounded-xl border border-dashed border-gray-300 dark:border-gray-600">
                            No hay asignaciones en la semana visible para analizar vehículos.
                        </div>
                    `}
                </div>
            `;
        }

        // --- PESTAÑA 3: EQUIPO ---
        else if (activeOptTab === 'equipo') {
            const counts = {};
            state.personal.forEach(p => { counts[p.id] = 0; });
            weekAsigs.forEach(a => {
                (a.operariosIds || []).forEach(id => {
                    if (counts[id] !== undefined) counts[id] += 1;
                });
            });
            const solapes = [];
            days.forEach(d => {
                turnos.forEach(t => {
                    const slotAsigs = weekAsigs.filter(a => a.fecha === d.iso && a.turno === t.key);
                    const seenPairs = new Set();
                    for (let i = 0; i < slotAsigs.length; i++) {
                        for (let j = i + 1; j < slotAsigs.length; j++) {
                            const a = slotAsigs[i];
                            const b = slotAsigs[j];
                            if (!tasksOverlapInTime(a, b)) continue;
                            const aIds = a.operariosIds || [];
                            const bIds = new Set(b.operariosIds || []);
                            aIds.forEach(pid => {
                                if (bIds.has(pid)) {
                                    const key = `${pid}__${a.id}__${b.id}`;
                                    if (!seenPairs.has(key)) {
                                        seenPairs.add(key);
                                        const per = state.personal.find(p => p.id === pid);
                                        const hA = (a.horaInicio && a.horaFin) ? ` (${a.horaInicio}–${a.horaFin})` : '';
                                        const hB = (b.horaInicio && b.horaFin) ? ` (${b.horaInicio}–${b.horaFin})` : '';
                                        solapes.push({
                                            nombre: per ? per.nombre : pid,
                                            fecha: d.shortDate,
                                            turno: t.key,
                                            titles: [`${a.titulo}${hA}`, `${b.titulo}${hB}`]
                                        });
                                    }
                                }
                            });
                        }
                    }
                });
            });
            const orderedPersonal = [...state.personal].sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0) || a.nombre.localeCompare(b.nombre, 'es'));

            bodyHtml = `
                <div class="space-y-4">
                    ${solapes.length ? `
                        <div class="p-3 rounded-xl border border-red-300 dark:border-red-800 bg-red-50/50 dark:bg-red-950/30 space-y-1.5">
                            <div class="text-xs font-bold text-red-800 dark:text-red-200"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Solapamientos de personal (${solapes.length})</div>
                            ${solapes.map(s => `
                                <div class="text-xs text-red-900 dark:text-red-100">
                                    <strong>${esc(s.nombre)}</strong> · ${esc(s.fecha)} (${esc(s.turno)}) — en: ${esc(s.titles.join(' / '))}
                                </div>
                            `).join('')}
                        </div>
                    ` : `
                        <div class="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                            ✓ Sin solapamientos de personal en la semana visible.
                        </div>
                    `}

                    <div class="overflow-x-auto">
                        <table class="w-full text-xs border-collapse">
                            <thead>
                                <tr class="bg-gray-50 dark:bg-gray-900/50 text-left text-gray-600 dark:text-gray-300">
                                    <th class="p-2 border border-gray-200 dark:border-gray-700">Nombre</th>
                                    <th class="p-2 border border-gray-200 dark:border-gray-700">Rol / Categoría</th>
                                    <th class="p-2 border border-gray-200 dark:border-gray-700 text-center">Tareas esta semana</th>
                                    <th class="p-2 border border-gray-200 dark:border-gray-700">Vehículo habitual</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${orderedPersonal.map(p => {
                                    const c = counts[p.id] || 0;
                                    const badge = c === 0 ? 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300' : (c >= 6 ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200' : 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200');
                                    return `
                                        <tr>
                                            <td class="p-2 border border-gray-200 dark:border-gray-700 font-medium text-gray-900 dark:text-white">${esc(p.nombre)}</td>
                                            <td class="p-2 border border-gray-200 dark:border-gray-700">${esc(p.rol)} · ${esc(p.categoria)}</td>
                                            <td class="p-2 border border-gray-200 dark:border-gray-700 text-center"><span class="px-2 py-0.5 rounded-full font-bold ${badge}">${c}</span></td>
                                            <td class="p-2 border border-gray-200 dark:border-gray-700">${p.vehiculo ? esc(p.vehiculo) : '—'}</td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        // --- PESTAÑA 4: SEGURIDAD Y REQUISITOS ---
        else if (activeOptTab === 'seguridad') {
            const conAlertas = weekAsigs.map(a => ({ asig: a, alerts: checkAlerts(a) })).filter(x => x.alerts.length > 0);
            bodyHtml = conAlertas.length ? `
                <div class="space-y-2.5">
                    ${conAlertas.map(({ asig, alerts }) => `
                        <div class="p-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-950/30 space-y-1.5">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <span class="font-bold text-xs text-gray-900 dark:text-white">
                                    ${esc(formatShortES(asig.fecha))} (${esc(asig.turno)}) · ${esc(asig.titulo)}
                                </span>
                                <button type="button" onclick="planOpenAsignacionModal('${asig.id}')" class="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold">Revisar</button>
                            </div>
                            <ul class="list-disc list-inside text-xs text-amber-900 dark:text-amber-100 space-y-0.5">
                                ${alerts.map(al => `<li>${esc(al)}</li>`).join('')}
                            </ul>
                        </div>
                    `).join('')}
                </div>
            ` : `
                <div class="p-8 text-center text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl border border-emerald-200 dark:border-emerald-800">
                    <i class="fa-solid fa-shield-check text-3xl mb-2"></i>
                    <p class="font-bold">Todas las asignaciones de esta semana cumplen requisitos y seguridad.</p>
                </div>
            `;
        }

        // --- PESTAÑA 5: LLUVIA / PLAN B ---
        else if (activeOptTab === 'lluvia') {
            const sensibles = weekAsigs.filter(a => (a.requisitos || []).includes('Sensible a la lluvia'));
            const persLiberado = new Set();
            const vehLiberados = new Set();
            sensibles.forEach(a => {
                (a.operariosIds || []).forEach(id => persLiberado.add(id));
                if (a.vehiculo) vehLiberados.add(a.vehiculo);
            });

            bodyHtml = sensibles.length ? `
                <div class="space-y-3">
                    <div class="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-100 flex flex-wrap items-center justify-between gap-2">
                        <span><strong>${sensibles.length} tarea(s) sensible(s) a la lluvia</strong> en esta semana.</span>
                        <span>Si se aplazan, se liberan <strong>${persLiberado.size} persona(s)</strong> y <strong>${vehLiberados.size} vehículo(s)</strong>.</span>
                    </div>
                    <div class="space-y-2">
                        ${sensibles.map(a => {
                            const names = (a.operariosIds || []).map(id => state.personal.find(p => p.id === id)?.nombre || '').filter(Boolean);
                            return `
                                <div class="p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div>
                                        <div class="font-bold text-gray-900 dark:text-white">${esc(formatShortES(a.fecha))} (${esc(a.turno)}) · ${esc(a.titulo)}</div>
                                        <div class="text-gray-600 dark:text-gray-300 mt-0.5">
                                            ${a.vehiculo ? `<i class="fa-solid fa-truck mr-1 text-indigo-500"></i>${esc(a.vehiculo)} · ` : ''}
                                            ${names.length ? esc(names.join(', ')) : 'Sin personal'}
                                        </div>
                                    </div>
                                    <button type="button" onclick="planOpenAsignacionModal('${a.id}')" class="px-3 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white font-semibold">Reprogramar</button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            ` : `
                <div class="p-8 text-center text-sm text-gray-500 bg-gray-50 dark:bg-gray-900/40 rounded-xl border border-dashed border-gray-300 dark:border-gray-600">
                    <i class="fa-solid fa-sun text-3xl text-amber-400 mb-2"></i>
                    <p class="font-semibold text-gray-700 dark:text-gray-300">No hay tareas marcadas como «Sensible a la lluvia» en esta semana.</p>
                </div>
            `;
        }

        root.innerHTML = `
            <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onclick="if(event.target===this) planCloseModal()">
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
                    <div class="flex items-center justify-between border-b border-gray-100 dark:border-gray-700 pb-3">
                        <div>
                            <h3 class="font-bold text-lg text-gray-900 dark:text-white"><i class="fa-solid fa-wand-magic-sparkles text-teal-600 mr-1.5"></i>Optimizar Planificación Semanal</h3>
                            <p class="text-xs text-gray-500">Analiza la semana visible desde cinco criterios distintos.</p>
                        </div>
                        <button type="button" onclick="planCloseModal()" class="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700 text-xs">
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="font-bold text-gray-600 dark:text-gray-300 mr-1">Periodo:</span>
                            <select onchange="planChangeOptRange(this.value)" class="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 font-semibold">
                                <option value="dia" ${optRangeMode === 'dia' ? 'selected' : ''}>Por día</option>
                                <option value="semana" ${optRangeMode === 'semana' ? 'selected' : ''}>Por semana</option>
                                <option value="mes" ${optRangeMode === 'mes' ? 'selected' : ''}>Por mes</option>
                                <option value="rango" ${optRangeMode === 'rango' ? 'selected' : ''}>Entre fechas</option>
                            </select>
                            ${optRangeMode === 'dia' ? `<input type="date" value="${esc(optRange.from)}" onchange="planChangeOptRange('dia', this.value, this.value)" class="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800">` : ''}
                            ${optRangeMode === 'mes' ? `<input type="date" value="${esc(optRange.from)}" onchange="planChangeOptRange('mes', this.value, '')" class="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800" title="Elige cualquier día del mes">` : ''}
                            ${optRangeMode === 'rango' ? `
                                <input type="date" value="${esc(optRange.from)}" onchange="planChangeOptRange('rango', this.value, '${esc(optRange.to)}')" class="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800">
                                <span>→</span>
                                <input type="date" value="${esc(optRange.to)}" onchange="planChangeOptRange('rango', '${esc(optRange.from)}', this.value)" class="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800">
                            ` : ''}
                            <span class="text-gray-500 ml-1">(${esc(formatShortES(optRange.from))} – ${esc(formatShortES(optRange.to))})</span>
                        </div>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <select onchange="planToggleAutoMode(this.value)" title="Modo de auto-asignación de plantilla" class="px-2 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-gray-800 text-xs font-bold">
                                <option value="min" ${optAutoMode === 'min' ? 'selected' : ''}>Modo Mínimo (Ahorro)</option>
                                <option value="max" ${optAutoMode === 'max' ? 'selected' : ''}>Modo Máximo (Acelerar)</option>
                            </select>
                            <button type="button" onclick="planRunAutoOptimizeRange('${esc(optRange.from)}', '${esc(optRange.to)}')"
                                class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition">
                                <i class="fa-solid fa-wand-magic-sparkles mr-1"></i>Proponer asignación
                            </button>
                            <button type="button" onclick="planGenerarRecurrentesEnPeriodo('${esc(optRange.from)}', '${esc(optRange.to)}')"
                                class="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold transition">
                                <i class="fa-solid fa-repeat mr-1"></i>Generar recurrentes
                            </button>
                        </div>
                    </div>

                    <div class="flex flex-wrap gap-1.5 border-b border-gray-100 dark:border-gray-700 pb-3">
                        ${tabs.map(t => `
                            <button type="button" onclick="planOpenOptimizarModal('${t.key}')"
                                class="px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeOptTab === t.key ? 'bg-teal-600 text-white shadow-sm' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200'}">
                                <i class="fa-solid ${t.icon} mr-1"></i>${t.label}
                            </button>
                        `).join('')}
                    </div>

                    <div>${bodyHtml}</div>

                    <div class="flex justify-end pt-2 border-t border-gray-100 dark:border-gray-700">
                        <button type="button" onclick="planCloseModal()" class="px-4 py-1.5 rounded-lg text-sm font-semibold bg-gray-100 dark:bg-gray-700 hover:bg-gray-200">Cerrar</button>
                    </div>
                </div>
            </div>
        `;
    }


    // ---------- MOTOR DE AUTO-ASIGNACIÓN HÍBRIDA (CANDADOS, CAPACIDADES, 12H DESCANSO) ----------
    function getVehiculoCaps(vehName) {
        if (!vehName) return [];
        if (!state.vehiculoCapacidades || typeof state.vehiculoCapacidades !== 'object') {
            state.vehiculoCapacidades = {};
        }
        const arr = state.vehiculoCapacidades[vehName];
        return Array.isArray(arr) ? arr : [];
    }

    function hasPostNightRestConflict(personId, fecha, turno, allAsigs) {
        if (turno !== 'manana' && turno !== 'tarde') return false;
        const prevDay = addDays(fecha, -1);
        return (allAsigs || state.asignaciones).some(a =>
            a.fecha === prevDay &&
            a.turno === 'noche' &&
            Array.isArray(a.operariosIds) &&
            a.operariosIds.includes(personId)
        );
    }

    function isPersonFreeForTask(personId, targetAsig, allAsigs) {
        if (hasPostNightRestConflict(personId, targetAsig.fecha, targetAsig.turno, allAsigs)) return false;
        return !(allAsigs || state.asignaciones).some(a =>
            a.id !== targetAsig.id &&
            Array.isArray(a.operariosIds) &&
            a.operariosIds.includes(personId) &&
            tasksOverlapInTime(targetAsig, a)
        );
    }

    function isVehicleFreeForTask(vehName, targetAsig, allAsigs) {
        if (!vehName) return false;
        return !(allAsigs || state.asignaciones).some(a =>
            a.id !== targetAsig.id &&
            a.vehiculo === vehName &&
            tasksOverlapInTime(targetAsig, a)
        );
    }

    function getWeeklyLoadMap(refFecha, allAsigs) {
        const ws = formatISO(getMonday(new Date((refFecha || state.weekStart) + 'T00:00:00')));
        const we = addDays(ws, 6);
        const counts = {};
        state.personal.forEach(p => { counts[p.id] = 0; });
        (allAsigs || state.asignaciones).forEach(a => {
            if (a.fecha >= ws && a.fecha <= we) {
                (a.operariosIds || []).forEach(id => {
                    if (counts[id] !== undefined) counts[id] += 1;
                });
            }
        });
        return counts;
    }

    function runSmartOptimizationOnTasks(taskIds, mode) {
        // mode: 'min' | 'max'
        const targetSet = new Set(taskIds);
        const cloned = JSON.parse(JSON.stringify(state.asignaciones));
        const logs = [];
        let changedCount = 0;

        // 1. Respect fixed items (never remove responsable, operariosFijosIds, or vehiculoFijo)
        cloned.forEach(a => {
            if (!Array.isArray(a.operariosIds)) a.operariosIds = [];
            if (!Array.isArray(a.operariosFijosIds)) a.operariosFijosIds = [];
            // If responsableFijo undefined, treat as true by default
            if (a.responsableFijo === undefined) a.responsableFijo = true;
        });

        // Detect which habitual vehicles are locked (vehiculoFijo) in other tasks
        const lockedVehMap = {};
        cloned.forEach(a => {
            if (a.vehiculo && a.vehiculoFijo) {
                if (!lockedVehMap[a.vehiculo]) lockedVehMap[a.vehiculo] = [];
                lockedVehMap[a.vehiculo].push(a);
            }
        });

        const tasksToOptimize = cloned.filter(a => targetSet.has(a.id));

        // 1b. Check client day-of-week & time-window restrictions and warn in preview
        tasksToOptimize.forEach(task => {
            if (Array.isArray(task.diasPermitidos) && task.diasPermitidos.length > 0) {
                const dow = getDayOfWeekFromIso(task.fecha);
                if (dow !== null && !task.diasPermitidos.includes(dow)) {
                    const fest = isFestivo(task.fecha);
                    logs.push(`⚠ Preferencia de cliente: "${task.titulo}" (${formatShortES(task.fecha)}) debería ser en [${formatDiasPermitidos(task.diasPermitidos)}]${fest ? ' (día festivo)' : ''}. Puedes moverla al día laborable anterior, posterior o al que elijas.`);
                }
            }
            if (task.franjaPermitidaInicio || task.franjaPermitidaFin) {
                const fIni = parseTimeToMinutes(task.franjaPermitidaInicio);
                const fFin = parseTimeToMinutes(task.franjaPermitidaFin);
                const tIni = parseTimeToMinutes(task.horaInicio);
                const tFin = parseTimeToMinutes(task.horaFin);
                if ((fIni !== null && tIni !== null && tIni < fIni) || (fFin !== null && tFin !== null && tFin > fFin)) {
                    logs.push(`⚠ Franja horaria: "${task.titulo}" está fuera del intervalo permitido por el cliente (${task.franjaPermitidaInicio || '00:00'}–${task.franjaPermitidaFin || '23:59'}).`);
                }
            }
        });

        // 2. Complete personnel according to min/max mode
        tasksToOptimize.forEach(task => {
            const desiredCount = mode === 'max'
                ? Math.max(Number(task.maxOp) || 0, Number(task.minOp) || 1)
                : Math.max(1, Number(task.minOp) || 1);

            const reqs = (task.requisitos || []).filter(r => r !== 'Sensible a la lluvia');
            const loadMap = getWeeklyLoadMap(task.fecha, cloned);

            while (task.operariosIds.length < desiredCount) {
                const candidates = state.personal.filter(p =>
                    !task.operariosIds.includes(p.id) &&
                    isPersonFreeForTask(p.id, task, cloned)
                );
                if (candidates.length === 0) {
                    logs.push(`⚠ "${task.titulo}" (${formatShortES(task.fecha)}): no quedan operarios libres para llegar a ${desiredCount}.`);
                    break;
                }
                // Score candidates: prioritize fulfilling uncovered requirements, then lowest weekly load
                const currentPeople = state.personal.filter(p => task.operariosIds.includes(p.id));
                const uncoveredReqs = reqs.filter(req => !currentPeople.some(cp => (cp.aptitudes || []).includes(req) || cp.categoria === req));

                candidates.sort((p1, p2) => {
                    const s1 = uncoveredReqs.filter(req => (p1.aptitudes || []).includes(req) || p1.categoria === req).length;
                    const s2 = uncoveredReqs.filter(req => (p2.aptitudes || []).includes(req) || p2.categoria === req).length;
                    if (s2 !== s1) return s2 - s1;
                    const l1 = loadMap[p1.id] || 0;
                    const l2 = loadMap[p2.id] || 0;
                    if (l1 !== l2) return l1 - l2;
                    return p1.nombre.localeCompare(p2.nombre, 'es');
                });

                const chosen = candidates[0];
                task.operariosIds.push(chosen.id);
                loadMap[chosen.id] = (loadMap[chosen.id] || 0) + 1;
                changedCount++;
                logs.push(`+ Operario "${chosen.nombre}" asignado a "${task.titulo}" (${formatShortES(task.fecha)}).`);
            }
        });

        // 3. Assign vehicles (mandatory by default unless noRequiereVehiculo === true)
        tasksToOptimize.forEach(task => {
            if (task.noRequiereVehiculo) return;
            if (task.vehiculo && task.vehiculoFijo) return;

            const reqs = (task.requisitos || []).filter(r => r !== 'Sensible a la lluvia');
            const teamPeople = state.personal.filter(p => task.operariosIds.includes(p.id));

            // Check if any team member's habitual vehicle was locked in another overlapping task
            teamPeople.forEach(p => {
                if (p.vehiculo && lockedVehMap[p.vehiculo]) {
                    const clashOther = lockedVehMap[p.vehiculo].find(other => other.id !== task.id && tasksOverlapInTime(task, other));
                    if (clashOther) {
                        logs.push(`ℹ El vehículo habitual de ${p.nombre} ("${p.vehiculo}") está fijado 🔒 en la obra "${clashOther.titulo}". Se le busca otro libre.`);
                    }
                }
            });

            // If task already has a non-fixed vehicle that is free, keep it
            if (task.vehiculo && isVehicleFreeForTask(task.vehiculo, task, cloned)) {
                return;
            }

            const freeVehs = state.vehiculos.filter(v => isVehicleFreeForTask(v, task, cloned));
            if (freeVehs.length === 0) {
                logs.push(`🔴 "${task.titulo}" (${formatShortES(task.fecha)}): Flota completa — sin vehículos libres.`);
                return;
            }

            // Priority 1: capacity match
            const scored = freeVehs.map(v => {
                const caps = getVehiculoCaps(v).map(c => c.toLowerCase());
                const capHits = reqs.filter(r => caps.some(c => c.includes(r.toLowerCase()) || r.toLowerCase().includes(c))).length;
                const isHabitual = teamPeople.some(p => p.vehiculo === v) ? 1 : 0;
                return { v, capHits, isHabitual };
            });

            scored.sort((a, b) => {
                if (b.capHits !== a.capHits) return b.capHits - a.capHits;
                if (b.isHabitual !== a.isHabitual) return b.isHabitual - a.isHabitual;
                return a.v.localeCompare(b.v, 'es');
            });

            const best = scored[0];
            task.vehiculo = best.v;
            changedCount++;
            if (best.capHits > 0) {
                logs.push(`🚚 Vehículo óptimo "${best.v}" (cumple capacidades) asignado a "${task.titulo}" (${formatShortES(task.fecha)}).`);
            } else if (best.isHabitual) {
                logs.push(`🚚 Vehículo habitual "${best.v}" asignado a "${task.titulo}" (${formatShortES(task.fecha)}).`);
            } else {
                logs.push(`🚚 Vehículo libre "${best.v}" asignado para desplazamiento a "${task.titulo}" (${formatShortES(task.fecha)}).`);
            }
        });

        return { cloned, logs, changedCount };
    }

    let pendingOptimizationResult = null;
    let optAutoMode = 'min'; // 'min' | 'max'

    function openAutoOptimizePreviewModal(taskIds, mode) {
        optAutoMode = mode || optAutoMode || 'min';
        const res = runSmartOptimizationOnTasks(taskIds, optAutoMode);
        pendingOptimizationResult = res;

        const root = document.getElementById('planModalRoot');
        if (!root) return;
        root.innerHTML = `
            <div class="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onclick="if(event.target===this) planCloseModal()">
                <div class="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[88vh] overflow-y-auto p-5 space-y-4">
                    <div class="flex items-start justify-between gap-2 border-b border-gray-100 dark:border-gray-700 pb-3">
                        <div>
                            <h3 class="font-bold text-lg text-gray-900 dark:text-white"><i class="fa-solid fa-wand-magic-sparkles text-teal-600 mr-1.5"></i>Propuesta de Auto-Asignación (${optAutoMode === 'max' ? 'Modo Máximo / Acelerar' : 'Modo Mínimo / Ahorro'})</h3>
                            <p class="text-xs text-gray-500">Se han respetado todos los candados 🔒 (responsables, operarios fijos, vehículos fijados) y el descanso de 12h tras turno de noche.</p>
                        </div>
                        <button type="button" onclick="planCloseModal()" class="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
                    </div>
                    <div class="space-y-1.5 max-h-72 overflow-y-auto text-xs bg-gray-50 dark:bg-gray-900/50 p-3 rounded-xl border border-gray-200 dark:border-gray-700">
                        ${res.logs.length ? res.logs.map(l => `<div class="py-1 border-b border-gray-100 dark:border-gray-800 last:border-0">${esc(l)}</div>`).join('') : '<div class="text-gray-500 text-center py-4">No hacen falta cambios: todo está completo y óptimo.</div>'}
                    </div>
                    <div class="flex justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                        <button type="button" onclick="planCloseModal()" class="px-3.5 py-2 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-700 hover:bg-gray-200">Descartar</button>
                        ${res.changedCount > 0 ? `<button type="button" onclick="planApplyPendingOptimization()" class="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow"><i class="fa-solid fa-check mr-1"></i>Aplicar ${res.changedCount} cambio(s)</button>` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    // ---------- API GLOBAL ----------
    window.planSelectAsigColor = function (colorKey) {
        const inp = document.getElementById('planAsigColor');
        if (inp) inp.value = colorKey || 'default';
        const wrap = document.getElementById('planAsigColorSwatches');
        if (wrap) wrap.innerHTML = renderPlanColorSwatches(colorKey || 'default');
    };

    window.planEditVehiculoCaps = function (vehName) {
        const cur = getVehiculoCaps(vehName).join(', ');
        const next = prompt(`Capacidades / etiquetas para "${vehName}" (separadas por comas, ej: Plataforma, Restos de poda, Todoterreno, Turismo):`, cur);
        if (next === null) return;
        if (!state.vehiculoCapacidades || typeof state.vehiculoCapacidades !== 'object') state.vehiculoCapacidades = {};
        state.vehiculoCapacidades[vehName] = next.split(',').map(s => s.trim()).filter(Boolean);
        saveState();
        renderModule();
        if (typeof showToast === 'function') showToast(`Capacidades de "${vehName}" actualizadas`);
    };
    window.planToggleAutoMode = function (mode) {
        optAutoMode = mode === 'max' ? 'max' : 'min';
    };
    window.planRunAutoOptimizeRange = function (fromIso, toIso) {
        const ids = state.asignaciones.filter(a => a.fecha >= fromIso && a.fecha <= toIso).map(a => a.id);
        openAutoOptimizePreviewModal(ids, optAutoMode);
    };
    window.planRunAutoOptimizeSingle = function (taskId) {
        if (!taskId) return;
        openAutoOptimizePreviewModal([taskId], optAutoMode);
    };
    window.planApplyPendingOptimization = function () {
        if (!pendingOptimizationResult || !Array.isArray(pendingOptimizationResult.cloned)) return;
        state.asignaciones = pendingOptimizationResult.cloned;
        pendingOptimizationResult = null;
        saveState();
        closePlanModal();
        renderModule();
        if (typeof showToast === 'function') showToast('Auto-asignación aplicada correctamente');
    };

    window.initPlanificacionModule = function () {
        if (typeof getActiveSuiteUser === 'function') {
            const su = getActiveSuiteUser();
            if (su && su.name) {
                syncMeta.author = su.name;
                saveSyncMeta();
            }
        }
        renderModule();
        if (navigator.onLine && syncMeta.workerUrl) {
            syncWithWorker('auto');
        }
    };
    window.planSyncWithWorker = syncWithWorker;
    window.planSaveSyncConfig = function () {
        syncMeta.workerUrl = (document.getElementById('planSyncWorkerUrl')?.value || '').trim() || DEFAULT_WORKER_URL;
        syncMeta.author = (document.getElementById('planSyncAuthor')?.value || '').trim();
        syncMeta.token = (document.getElementById('planSyncToken')?.value || '').trim();
        saveSyncMeta();
        if (typeof showToast === 'function') showToast('Configuración de sincronización guardada.');
        renderModule();
    };
    window.planResolveConflict = function (action) {
        const remote = pendingConflictRemote;
        closePlanModal();
        if (!remote) return;
        if (action === 'pull') {
            pendingConflictRemote = null;
            state = { ...state, ...(remote.state || {}) };
            syncMeta.baseVersion = Number(remote.version) || 0;
            syncMeta.lastSyncedAt = remote.updatedAt || new Date().toISOString();
            syncMeta.dirty = false;
            saveState(true);
            saveSyncMeta();
            syncStatus = 'synced';
            renderModule();
        } else if (action === 'force-push') {
            pendingConflictRemote = null;
            syncWithWorker('force-push');
        } else if (action === 'merge') {
            const rState = remote.state || {};
            const rAsigs = Array.isArray(rState.asignaciones) ? rState.asignaciones : [];
            const lAsigs = Array.isArray(state.asignaciones) ? state.asignaciones : [];
            const map = new Map();
            rAsigs.forEach(a => map.set(a.id, a));
            // Añadir las locales nuevas; si ya existían en ambos, mantener ambas si difieren añadiendo "(local)"
            lAsigs.forEach(a => {
                if (!map.has(a.id)) {
                    map.set(a.id, a);
                } else {
                    const existingR = map.get(a.id);
                    const same = JSON.stringify({ ...a, alertasSaltadas: undefined }) === JSON.stringify({ ...existingR, alertasSaltadas: undefined });
                    if (!same) {
                        const copyId = a.id + '_merge_' + Date.now();
                        map.set(copyId, { ...a, id: copyId, titulo: a.titulo + ' (copia local)' });
                    }
                }
            });
            state = {
                ...rState,
                ...state,
                asignaciones: Array.from(map.values())
            };
            syncMeta.baseVersion = Number(remote.version) || 0;
            syncMeta.dirty = true;
            saveState(true);
            saveSyncMeta();
            pendingConflictRemote = null;
            syncWithWorker('force-push');
        }
    };
    window.planSetCalResponsable = function (val) {
        ui.calendario.responsable = val || 'ALL';
        renderModule();
    };
    window.planSetSubView = function (v) {
        activeSubView = v;
        renderModule();
    };
    window.planUpdateFilter = function (listKey, field, val) {
        if (!ui[listKey]) return;
        ui[listKey][field] = val;
        ui[listKey].page = 1;

        const isSearch = field === 'search';
        const activeEl = document.activeElement;
        const selStart = isSearch && activeEl && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
        const selEnd = isSearch && activeEl && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

        renderModule();

        if (isSearch) {
            const inp = document.getElementById('planSearchInput_' + listKey);
            if (inp) {
                inp.focus();
                if (selStart !== null && selEnd !== null) {
                    inp.setSelectionRange(selStart, selEnd);
                } else {
                    const len = inp.value.length;
                    inp.setSelectionRange(len, len);
                }
            }
        }
    };
    window.planUpdatePageSize = function (listKey, val) {
        if (!ui[listKey]) return;
        ui[listKey].size = parseInt(val, 10) || 0;
        ui[listKey].page = 1;
        renderModule();
    };
    window.planGoPage = function (listKey, page) {
        if (!ui[listKey]) return;
        ui[listKey].page = Math.max(1, page);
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
    window.planSyncTurnoTimes = function (turno) {
        const defaults = {
            manana: { inicio: '07:30', fin: '15:30' },
            tarde: { inicio: '15:30', fin: '22:00' },
            noche: { inicio: '22:00', fin: '06:00' }
        };
        const d = defaults[turno] || defaults.manana;
        const iniEl = document.getElementById('planAsigHoraInicio');
        const finEl = document.getElementById('planAsigHoraFin');
        if (iniEl) iniEl.value = d.inicio;
        if (finEl) finEl.value = d.fin;
    };
    window.planCloseModal = closePlanModal;
    window.planOpenAsignacionModal = openAsignacionModal;
    window.planSaveAsignacion = saveAsignacion;
    window.planForceSavePending = forceSavePending;
    window.planDeleteAsignacion = function (id) {
        const asig = state.asignaciones.find(a => a.id === id);
        const label = asig ? `"${asig.titulo}" (${asig.fecha})` : 'esta asignación';
        if (!confirm(`¿Eliminar definitivamente ${label}?`)) return;
        state.asignaciones = state.asignaciones.filter(a => a.id !== id);
        saveState();
        closePlanModal();
        renderModule();
    };
    window.planOpenPersonalModal = openPersonalModal;
    window.planSavePersonal = function (existingId) {
        const nombre = document.getElementById('planPersNombre').value.trim();
        if (!nombre) {
            if (typeof showToast === 'function') showToast('Introduce el nombre.');
            return;
        }
        const obj = {
            id: existingId || ('p_' + Date.now()),
            nombre,
            rol: document.getElementById('planPersRol').value,
            categoria: document.getElementById('planPersCat').value,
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
        if (!confirm('¿Eliminar a esta persona de la lista?')) return;
        state.personal = state.personal.filter(p => p.id !== id);
        saveState();
        renderModule();
    };
    window.planAddRol = function () {
        const inp = document.getElementById('planNewRolInput');
        const val = inp.value.trim();
        if (!val || state.roles.includes(val)) return;
        state.roles.push(val);
        saveState();
        renderModule();
    };
    window.planRemoveRol = function (idx) {
        if (state.roles.length <= 1) return;
        if (!confirm(`¿Eliminar el rol "${state.roles[idx]}"?`)) return;
        state.roles.splice(idx, 1);
        saveState();
        renderModule();
    };
    window.planAddCategoria = function () {
        const inp = document.getElementById('planNewCatInput');
        const val = inp.value.trim();
        if (!val || state.categorias.includes(val)) return;
        state.categorias.push(val);
        saveState();
        renderModule();
    };
    window.planRemoveCategoria = function (idx) {
        if (state.categorias.length <= 1) return;
        if (!confirm(`¿Eliminar la categoría "${state.categorias[idx]}"?`)) return;
        state.categorias.splice(idx, 1);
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
        if (!confirm(`¿Eliminar el requisito "${state.requisitos[idx]}"?`)) return;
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
        if (!confirm(`¿Eliminar el vehículo "${state.vehiculos[idx]}"?`)) return;
        state.vehiculos.splice(idx, 1);
        saveState();
        renderModule();
    };
    window.planOpenImprevistoModal = openImprevistoModal;
    window.planAddFestivo = function () {
        const f = document.getElementById('planNewFestFecha')?.value || '';
        const n = (document.getElementById('planNewFestNombre')?.value || '').trim();
        if (!f || !n) {
            if (typeof showToast === 'function') showToast('Indica fecha y nombre del festivo.');
            return;
        }
        if (!Array.isArray(state.festivos)) state.festivos = [];
        if (state.festivos.some(x => x.fecha === f)) return;
        state.festivos.push({ fecha: f, nombre: n, tipo: 'Local / Manual' });
        saveState();
        renderModule();
    };
    window.planRemoveFestivo = function (fecha) {
        const fest = (state.festivos || []).find(x => x.fecha === fecha);
        const label = fest ? `${fest.nombre} (${fest.fecha})` : fecha;
        if (!confirm(`¿Eliminar el festivo "${label}"?`)) return;
        state.festivos = (state.festivos || []).filter(x => x.fecha !== fecha);
        saveState();
        renderModule();
    };
    window.planResetFestivosDefault = function () {
        if (!confirm('¿Restaurar el calendario de festivos base 2026 (Nacional + Comunitat Valenciana)?')) return;
        state.festivos = JSON.parse(JSON.stringify(DEFAULT_FESTIVOS));
        saveState();
        renderModule();
    };
    window.planImportFestivosCV = async function () {
        const yearEl = document.getElementById('planImportFestYear');
        const btn = document.getElementById('planBtnImportFestivos');
        const year = Number(yearEl?.value) || new Date().getFullYear();
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Importando...';
        }
        try {
            const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/ES`);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const holidays = await res.json();
            if (!Array.isArray(holidays)) throw new Error('Formato inesperado');

            // Filtrar festivos nacionales (counties === null o vacío) + Comunitat Valenciana (ES-VC)
            const filtered = holidays.filter(h => {
                if (!h || !h.date) return false;
                if (!h.counties || h.counties.length === 0) return true;
                return h.counties.includes('ES-VC');
            });

            if (!Array.isArray(state.festivos)) state.festivos = [];
            const existingDates = new Set(state.festivos.map(f => f.fecha));
            let added = 0;

            filtered.forEach(h => {
                if (!existingDates.has(h.date)) {
                    const isNational = !h.counties || h.counties.length === 0;
                    state.festivos.push({
                        fecha: h.date,
                        nombre: h.localName || h.name || 'Festivo',
                        tipo: isNational ? 'Nacional' : 'Autonómico (CV)'
                    });
                    existingDates.add(h.date);
                    added++;
                }
            });

            saveState();
            renderModule();
            if (typeof showToast === 'function') showToast(
                added > 0
                    ? `Se han importado ${added} festivo(s) de ${year} (Nacional + Comunitat Valenciana).\nRecuerda añadir manualmente las fiestas locales de Paterna o días de ajuste del convenio si corresponde.`
                    : `Todos los festivos de ${year} (Nacional + CV) ya estaban registrados.`
            );
        } catch (err) {
            if (typeof showToast === 'function') showToast('No se pudieron descargar los festivos de internet (' + (err.message || err) + '). Puedes añadirlos manualmente.');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-down mr-1"></i>Importar festivos (CV/Nacional)';
            }
        }
    };
    window.planOpenOptimizarModal = openOptimizarModal;
    window.planChangeOptRange = function (mode, fromVal, toVal) {
        if (mode) optRangeMode = mode;
        if (typeof fromVal === 'string') optRangeFrom = fromVal;
        if (typeof toVal === 'string') optRangeTo = toVal;
        openOptimizarModal(activeOptTab);
    };
    window.planGenerarRecurrentesEnPeriodo = function (fromIso, toIso) {
        const baseRecs = state.asignaciones.filter(a => a.recurrencia && a.recurrencia !== 'ninguna');
        let added = 0;
        baseRecs.forEach(base => {
            const occs = expandRecurringOccurrences(base, fromIso, toIso);
            occs.forEach(occ => {
                const exists = state.asignaciones.some(a =>
                    a.origenRecurrenteId === base.id && a.fecha === occ.fecha
                );
                if (!exists) {
                    state.asignaciones.push({
                        ...JSON.parse(JSON.stringify(base)),
                        id: 'asig_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
                        fecha: occ.fecha,
                        recurrencia: 'ninguna',
                        origenRecurrenteId: base.id,
                        notas: (base.notas ? base.notas + ' · ' : '') + (occ.movedFrom ? `[Ajustada desde ${formatShortES(occ.movedFrom)}: ${occ.reason}]` : '[Generada por recurrencia]')
                    });
                    added++;
                }
            });
        });
        saveState();
        if (typeof showToast === 'function') showToast(added > 0 ? `Se han generado ${added} tarea(s) recurrente(s) en días laborables (evitando sábados, domingos y festivos).` : 'No había nuevas tareas recurrentes pendientes para este periodo.');
        renderModule();
        openOptimizarModal(activeOptTab);
    };
    window.planSaveBaseOrigen = function () {
        const inp = document.getElementById('planBaseOrigenInput');
        if (!inp) return;
        const val = inp.value.trim();
        state.baseOrigen = val || DEFAULT_BASE_ORIGEN;
        saveState();
        openOptimizarModal('rutas');
    };
    window.planToggleRoundTripRuta = function (checked) {
        state.roundTripRuta = Boolean(checked);
        saveState();
        openOptimizarModal('rutas');
    };
    window.planOpenOptimizarRutasModal = () => openOptimizarModal("rutas");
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
