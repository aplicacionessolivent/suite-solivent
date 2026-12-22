// =========================================================================
// MÓDULO: ACCESO GLOBAL, SELECTOR DE USUARIO Y PERMISOS DE MÓDULOS
// Sincronizado con Cloudflare Worker (/permissions) + respaldo en localStorage
// Soporta PIN opcional por usuario, PIN de administrador y enlaces ?user=nombre
// =========================================================================

const SUITE_PERMS_STORAGE_KEY = 'solivent_suite_permissions_v1';
const SUITE_ACTIVE_USER_KEY = 'solivent_suite_active_user_v1';
const SUITE_ADMIN_PIN_KEY = 'solivent_suite_admin_pin_v1';
const SUITE_PERMS_WORKER_URL = 'https://noisy-frog-ac9a.aplicacionessolivent.workers.dev/permissions';

const ALL_SUITE_MODULE_KEYS = [
    'mail',
    'contacts',
    'platforms',
    'convert',
    'merge',
    'images',
    'labels',
    'notes',
    'arbor',
    'maquinaria',
    'mantenimiento',
    'proyectos',
    'facturas_compra',
    'planificacion'
];

const SUITE_MODULES_NON_MAIL = ALL_SUITE_MODULE_KEYS.filter(k => k !== 'mail');

const DEFAULT_SUITE_PERMISSIONS = {
    version: 1,
    updatedAt: new Date().toISOString(),
    adminPin: '',
    users: [
        { id: 'u_pepe',   name: 'Pepe',   isAdmin: true,  pin: '', modules: [...ALL_SUITE_MODULE_KEYS] },
        { id: 'u_eva',    name: 'Eva',    isAdmin: false, pin: '', modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_jesus',  name: 'Jesús',  isAdmin: false, pin: '', modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_toni',   name: 'Toni',   isAdmin: false, pin: '', modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_salud',  name: 'Salud',  isAdmin: false, pin: '', modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_jaume',  name: 'Jaume',  isAdmin: false, pin: '', modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_merche', name: 'Merche', isAdmin: false, pin: '', modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_alicia', name: 'Alicia', isAdmin: false, pin: '', modules: [...SUITE_MODULES_NON_MAIL] }
    ]
};

let suitePermissionsState = null;
let suiteAdminPinUnlocked = false;
let suiteUnlockedUserIds = new Set();

// --- Cifrado / Hash de PINes (PBKDF2-SHA256 con sal aleatoria, compatible con PINes antiguos) ---
async function hashSuitePin(plain, existingSaltHex = null) {
    const str = String(plain || '').trim();
    if (!str) return '';
    if (window.crypto && window.crypto.subtle) {
        const saltBytes = existingSaltHex
            ? new Uint8Array(existingSaltHex.match(/.{1,2}/g).map(b => parseInt(b, 16)))
            : crypto.getRandomValues(new Uint8Array(16));
        const saltHex = Array.from(saltBytes).map(b => b.toString(16).padStart(2, '0')).join('');
        const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(str), 'PBKDF2', false, ['deriveBits']);
        const derived = await crypto.subtle.deriveBits(
            { name: 'PBKDF2', salt: saltBytes, iterations: 120000, hash: 'SHA-256' },
            keyMat,
            256
        );
        const hashHex = Array.from(new Uint8Array(derived)).map(b => b.toString(16).padStart(2, '0')).join('');
        return `pbkdf2$${saltHex}$${hashHex}`;
    }
    return str;
}

async function verifySuitePin(plain, stored) {
    const str = String(plain || '').trim();
    const s = String(stored || '').trim();
    if (!s) return true;
    if (s.startsWith('pbkdf2$')) {
        const parts = s.split('$');
        if (parts.length !== 3) return false;
        const recomputed = await hashSuitePin(str, parts[1]);
        return recomputed === s;
    }
    return str === s;
}


function normalizeSuiteUserSlug(str) {
    return String(str || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function getSuiteUserFromUrlParam() {
    try {
        const params = new URLSearchParams(window.location.search);
        const raw = params.get('user');
        if (!raw) return null;
        const target = normalizeSuiteUserSlug(raw);
        const st = getSuitePermissionsState();
        const found = st.users.find(u =>
            normalizeSuiteUserSlug(u.name) === target ||
            normalizeSuiteUserSlug(u.id) === target ||
            normalizeSuiteUserSlug(u.id) === 'u_' + target
        );
        return found ? found.id : null;
    } catch (e) {
        return null;
    }
}

function loadSuitePermissionsLocal() {
    try {
        const raw = localStorage.getItem(SUITE_PERMS_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
                parsed.users = parsed.users.map(u => ({ ...u, pin: typeof u.pin === 'string' ? u.pin : '' }));
                if (typeof parsed.adminPin !== 'string') {
                    parsed.adminPin = localStorage.getItem(SUITE_ADMIN_PIN_KEY) || '';
                }
                return parsed;
            }
        }
    } catch (e) {}
    const defCopy = JSON.parse(JSON.stringify(DEFAULT_SUITE_PERMISSIONS));
    defCopy.adminPin = localStorage.getItem(SUITE_ADMIN_PIN_KEY) || '';
    try {
        localStorage.setItem(SUITE_PERMS_STORAGE_KEY, JSON.stringify(defCopy));
    } catch (e) {}
    return defCopy;
}

function getSuitePermissionsState() {
    if (!suitePermissionsState || !Array.isArray(suitePermissionsState.users) || suitePermissionsState.users.length === 0) {
        suitePermissionsState = loadSuitePermissionsLocal();
    }
    return suitePermissionsState;
}

function saveSuitePermissionsLocal(stateObj) {
    suitePermissionsState = stateObj;
    try {
        localStorage.setItem(SUITE_PERMS_STORAGE_KEY, JSON.stringify(stateObj));
        if (typeof stateObj.adminPin === 'string') {
            if (stateObj.adminPin) localStorage.setItem(SUITE_ADMIN_PIN_KEY, stateObj.adminPin);
            else localStorage.removeItem(SUITE_ADMIN_PIN_KEY);
        }
    } catch (e) {}
}

function getSuiteAdminPin() {
    const st = getSuitePermissionsState();
    return (typeof st.adminPin === 'string' ? st.adminPin : '') || localStorage.getItem(SUITE_ADMIN_PIN_KEY) || '';
}

async function setSuiteAdminPin() {
    const currentPin = getSuiteAdminPin();
    if (currentPin) {
        const check = prompt('Introduce el PIN actual de administrador:');
        if (check === null) return;
        const ok = await verifySuitePin(check, currentPin);
        if (!ok) {
            if (typeof showToast === 'function') showToast('PIN actual incorrecto');
            return;
        }
    }
    const next = prompt('Introduce el nuevo PIN de administrador (déjalo vacío para quitarlo):', '');
    if (next === null) return;
    const clean = next.trim();
    const st = getSuitePermissionsState();
    st.adminPin = clean ? await hashSuitePin(clean) : '';
    st.updatedAt = new Date().toISOString();
    saveSuitePermissionsLocal(st);
    suiteAdminPinUnlocked = true;
    if (typeof showToast === 'function') {
        showToast(clean ? 'PIN de administrador cifrado y actualizado (pulsa Guardar y sincronizar)' : 'PIN de administrador desactivado (pulsa Guardar y sincronizar)');
    }
}

function getActiveSuiteUserId() {
    const st = getSuitePermissionsState();
    const saved = localStorage.getItem(SUITE_ACTIVE_USER_KEY);
    if (saved && st.users.some(u => u.id === saved)) return saved;
    const firstId = st.users[0] ? st.users[0].id : 'u_pepe';
    try { localStorage.setItem(SUITE_ACTIVE_USER_KEY, firstId); } catch (e) {}
    return firstId;
}

function getActiveSuiteUser() {
    const st = getSuitePermissionsState();
    const uid = getActiveSuiteUserId();
    return st.users.find(u => u.id === uid) || st.users[0];
}

function isModuleAllowedForActiveUser(moduleKey) {
    const user = getActiveSuiteUser();
    if (!user) return true;
    if (user.isAdmin) return true;
    return Array.isArray(user.modules) && user.modules.includes(moduleKey);
}

function syncActiveUserToSubmodules(user) {
    if (!user) return;
    const targetNorm = normalizeSuiteUserSlug(user.name);

    // 1. Sincronizar automáticamente con Facturas de Compra
    try {
        if (typeof getFcUsersList === 'function' && typeof setFcActiveUser === 'function') {
            const fcUsers = getFcUsersList();
            const match = fcUsers.find(fu => normalizeSuiteUserSlug(fu.name) === targetNorm || normalizeSuiteUserSlug(fu.name).includes(targetNorm));
            if (match) {
                const fcSel = document.getElementById('fcActiveUserSelect');
                if (fcSel) fcSel.value = match.id;
                setFcActiveUser(match.id);
            }
        }
    } catch (e) {}

    // 2. Sincronizar automáticamente con Gestión de Proyectos (sin pedir login individual)
    try {
        if (typeof setCurrentPrjSession === 'function') {
            setCurrentPrjSession({
                id: 'suite_' + user.id,
                name: user.name,
                role: user.isAdmin ? 'Administrador' : 'Técnico'
            });
            if (typeof renderPrjAuthState === 'function') {
                renderPrjAuthState();
            }
        }
    } catch (e) {}
}

async function setActiveSuiteUser(userId, silent = false) {
    const st = getSuitePermissionsState();
    const targetUser = st.users.find(u => u.id === userId);
    if (!targetUser) return;

    const prevId = getActiveSuiteUserId();
    const requiredPin = (targetUser.pin || '').trim();

    if (requiredPin && !suiteUnlockedUserIds.has(targetUser.id) && !silent) {
        const entered = prompt(`Introduce el PIN de acceso para ${targetUser.name}:`);
        if (entered === null) {
            const sel = document.getElementById('suiteActiveUserSelect');
            if (sel) sel.value = prevId;
            return;
        }
        const ok = await verifySuitePin(entered, requiredPin);
        if (!ok) {
            if (typeof showToast === 'function') showToast('PIN incorrecto');
            const sel = document.getElementById('suiteActiveUserSelect');
            if (sel) sel.value = prevId;
            return;
        }
        // Auto-migrar PIN antiguo en texto plano a PBKDF2
        if (!requiredPin.startsWith('pbkdf2$')) {
            targetUser.pin = await hashSuitePin(entered);
            st.updatedAt = new Date().toISOString();
            saveSuitePermissionsLocal(st);
        }
        suiteUnlockedUserIds.add(targetUser.id);
    }

    try { localStorage.setItem(SUITE_ACTIVE_USER_KEY, userId); } catch (e) {}
    renderSuiteUserSelector();
    if (typeof renderHomeModules === 'function') renderHomeModules();

    syncActiveUserToSubmodules(targetUser);

    if (typeof activeTabKey !== 'undefined' && activeTabKey !== 'home' && !isModuleAllowedForActiveUser(activeTabKey)) {
        if (typeof goToHome === 'function') goToHome();
        if (typeof showToast === 'function') showToast('Este módulo no está habilitado para este usuario');
    } else if (!silent && typeof showToast === 'function') {
        showToast(`Sesión activa: ${targetUser.name}`);
    }
}

function renderSuiteUserSelector() {
    const sel = document.getElementById('suiteActiveUserSelect');
    const adminBtn = document.getElementById('btnSuitePermsAdmin');
    if (!sel) return;
    const st = getSuitePermissionsState();
    const activeId = getActiveSuiteUserId();
    sel.innerHTML = st.users.map(u => {
        const lockIcon = (u.pin && u.pin.trim()) ? ' 🔒' : '';
        const label = u.isAdmin ? `${u.name} (Admin)${lockIcon}` : `${u.name}${lockIcon}`;
        return `<option value="${escapeHtml(u.id)}" ${u.id === activeId ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    }).join('');
    const current = st.users.find(u => u.id === activeId);
    if (adminBtn) {
        adminBtn.classList.toggle('hidden', !(current && current.isAdmin));
    }
}

async function syncSuitePermissionsFromWorker() {
    if (!SUITE_PERMS_WORKER_URL || !navigator.onLine) return false;
    try {
        const res = await fetch(SUITE_PERMS_WORKER_URL, { method: 'GET' });
        if (!res.ok) return false;
        const data = await res.json();
        const remote = data && data.permissions ? data.permissions : data;
        if (remote && Array.isArray(remote.users) && remote.users.length > 0) {
            remote.users = remote.users.map(u => ({ ...u, pin: typeof u.pin === 'string' ? u.pin : '' }));
            if (typeof remote.adminPin !== 'string') remote.adminPin = getSuiteAdminPin();
            saveSuitePermissionsLocal(remote);
            const urlUid = getSuiteUserFromUrlParam();
            if (urlUid) {
                try { localStorage.setItem(SUITE_ACTIVE_USER_KEY, urlUid); } catch (e) {}
            }
            renderSuiteUserSelector();
            syncActiveUserToSubmodules(getActiveSuiteUser());
            if (typeof renderHomeModules === 'function') renderHomeModules();
            return true;
        }
    } catch (e) {}
    return false;
}

async function pushSuitePermissionsToWorker() {
    if (!SUITE_PERMS_WORKER_URL || !navigator.onLine) return { ok: false, reason: 'offline' };
    try {
        const st = getSuitePermissionsState();
        const res = await fetch(SUITE_PERMS_WORKER_URL, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                baseVersion: Number(st.version) || 0,
                permissions: st
            })
        });
        if (res.status === 409) {
            return { ok: false, reason: 'conflict' };
        }
        if (res.ok) {
            try {
                const json = await res.json();
                if (json && json.permissions) {
                    saveSuitePermissionsLocal(json.permissions);
                } else if (json && json.version) {
                    st.version = json.version;
                    saveSuitePermissionsLocal(st);
                }
            } catch (e) {}
            return { ok: true };
        }
        return { ok: false, reason: 'http_' + res.status };
    } catch (e) {
        return { ok: false, reason: 'network' };
    }
}

async function openSuitePermsAdminModal() {
    const user = getActiveSuiteUser();
    if (!user || !user.isAdmin) {
        if (typeof showToast === 'function') showToast('Solo el administrador puede gestionar permisos');
        return;
    }
    const savedPin = getSuiteAdminPin();
    if (savedPin && !suiteAdminPinUnlocked) {
        const entered = prompt('Introduce el PIN de administrador para gestionar permisos:');
        if (entered === null) return;
        const ok = await verifySuitePin(entered, savedPin);
        if (!ok) {
            if (typeof showToast === 'function') showToast('PIN incorrecto');
            return;
        }
        if (!savedPin.startsWith('pbkdf2$')) {
            const st = getSuitePermissionsState();
            st.adminPin = await hashSuitePin(entered);
            st.updatedAt = new Date().toISOString();
            saveSuitePermissionsLocal(st);
        }
        suiteAdminPinUnlocked = true;
    }
    const modal = document.getElementById('suitePermsAdminModal');
    if (!modal) return;
    renderSuitePermsAdminTable();
    modal.classList.remove('hidden');
}

function closeSuitePermsAdminModal() {
    const modal = document.getElementById('suitePermsAdminModal');
    if (modal) modal.classList.add('hidden');
}

function getSuiteModuleShortLabel(modKey) {
    if (typeof HOME_MODULES_DEFAULT !== 'undefined') {
        const found = HOME_MODULES_DEFAULT.find(m => m.key === modKey);
        if (found) return found.label;
    }
    return modKey;
}

function copyUserDirectLink(userName) {
    const url = new URL(window.location.href);
    url.searchParams.set('user', normalizeSuiteUserSlug(userName));
    const link = url.toString();
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(() => {
            if (typeof showToast === 'function') showToast(`Enlace directo copiado para ${userName}`);
        }).catch(() => {
            prompt(`Enlace directo para ${userName}:`, link);
        });
    } else {
        prompt(`Enlace directo para ${userName}:`, link);
    }
}

async function editSuiteUserPin(userId) {
    const st = getSuitePermissionsState();
    const u = st.users.find(x => x.id === userId);
    if (!u) return;
    const next = prompt(`Nuevo PIN de acceso a la suite para ${u.name} (déjalo vacío para acceso libre sin PIN):`, '');
    if (next === null) return;
    const clean = next.trim();
    u.pin = clean ? await hashSuitePin(clean) : '';
    st.updatedAt = new Date().toISOString();
    saveSuitePermissionsLocal(st);
    renderSuitePermsAdminTable();
    renderSuiteUserSelector();
    if (typeof showToast === 'function') {
        showToast(u.pin ? `PIN cifrado asignado a ${u.name} (pulsa Guardar y sincronizar)` : `PIN eliminado de ${u.name} (pulsa Guardar y sincronizar)`);
    }
}

function renderSuitePermsAdminTable() {
    const tbody = document.getElementById('suitePermsTableBody');
    const thead = document.getElementById('suitePermsTableHead');
    if (!tbody || !thead) return;
    const st = getSuitePermissionsState();

    thead.innerHTML = `
        <tr class="bg-gray-100 dark:bg-gray-700/70 text-[10px] uppercase text-gray-600 dark:text-gray-300">
            <th class="py-2 px-2.5 text-left sticky left-0 bg-gray-100 dark:bg-gray-700 z-10 min-w-[120px]">Usuario</th>
            <th class="py-2 px-2 text-center" title="PIN de entrada opcional">PIN</th>
            <th class="py-2 px-2 text-center" title="Administrador">Admin</th>
            ${ALL_SUITE_MODULE_KEYS.map(k => `<th class="py-2 px-1.5 text-center whitespace-nowrap" title="${escapeHtml(getSuiteModuleShortLabel(k))}">${escapeHtml(getSuiteModuleShortLabel(k).split(' ')[0])}</th>`).join('')}
            <th class="py-2 px-2 text-center">Acción</th>
        </tr>
    `;

    tbody.innerHTML = st.users.map(u => {
        const isOnlyAdmin = u.isAdmin && st.users.filter(x => x.isAdmin).length <= 1;
        const hasPin = Boolean(u.pin && u.pin.trim());
        return `
            <tr class="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50/70 dark:hover:bg-gray-700/30">
                <td class="py-2 px-2.5 font-bold text-gray-900 dark:text-white sticky left-0 bg-white dark:bg-gray-800 z-10 whitespace-nowrap">
                    ${escapeHtml(u.name)}
                    <button type="button" onclick="copyUserDirectLink('${escapeJs(u.name)}')" class="ml-1 text-gray-400 hover:text-brand-600" title="Copiar enlace directo (?user=${escapeHtml(normalizeSuiteUserSlug(u.name))})">
                        <i class="fa-solid fa-link text-[10px]"></i>
                    </button>
                </td>
                <td class="py-2 px-2 text-center whitespace-nowrap">
                    <button type="button" onclick="editSuiteUserPin('${escapeJs(u.id)}')" class="px-2 py-0.5 rounded-md text-[10px] font-bold border transition ${hasPin ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700' : 'bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-700 dark:border-gray-600'}" title="Asignar, cambiar o quitar PIN de acceso">
                        <i class="fa-solid ${hasPin ? 'fa-lock' : 'fa-lock-open'} mr-0.5"></i>${hasPin ? 'Sí' : 'No'}
                    </button>
                </td>
                <td class="py-2 px-2 text-center">
                    <input type="checkbox" ${u.isAdmin ? 'checked' : ''} ${isOnlyAdmin ? 'disabled' : ''} onchange="toggleSuiteUserAdmin('${escapeJs(u.id)}', this.checked)" class="w-4 h-4 rounded text-indigo-600 cursor-pointer disabled:opacity-40">
                </td>
                ${ALL_SUITE_MODULE_KEYS.map(k => {
                    const checked = u.isAdmin || (Array.isArray(u.modules) && u.modules.includes(k));
                    return `
                        <td class="py-2 px-1.5 text-center">
                            <input type="checkbox" ${checked ? 'checked' : ''} ${u.isAdmin ? 'disabled' : ''} onchange="toggleSuiteUserModule('${escapeJs(u.id)}', '${escapeJs(k)}', this.checked)" class="w-4 h-4 rounded text-brand-600 cursor-pointer disabled:opacity-50">
                        </td>
                    `;
                }).join('')}
                <td class="py-2 px-2 text-center">
                    ${!isOnlyAdmin ? `<button type="button" onclick="deleteSuiteUserPerm('${escapeJs(u.id)}')" class="text-red-500 hover:text-red-700 p-1" title="Eliminar usuario"><i class="fa-solid fa-trash-can text-xs"></i></button>` : '<span class="text-[10px] text-gray-400">—</span>'}
                </td>
            </tr>
        `;
    }).join('');
}

function toggleSuiteUserAdmin(userId, isAdmin) {
    const st = getSuitePermissionsState();
    const u = st.users.find(x => x.id === userId);
    if (!u) return;
    u.isAdmin = Boolean(isAdmin);
    if (u.isAdmin) u.modules = [...ALL_SUITE_MODULE_KEYS];
    st.updatedAt = new Date().toISOString();
    saveSuitePermissionsLocal(st);
    renderSuitePermsAdminTable();
    renderSuiteUserSelector();
}

function toggleSuiteUserModule(userId, moduleKey, allowed) {
    const st = getSuitePermissionsState();
    const u = st.users.find(x => x.id === userId);
    if (!u || u.isAdmin) return;
    if (!Array.isArray(u.modules)) u.modules = [];
    if (allowed) {
        if (!u.modules.includes(moduleKey)) u.modules.push(moduleKey);
    } else {
        u.modules = u.modules.filter(k => k !== moduleKey);
    }
    st.updatedAt = new Date().toISOString();
    saveSuitePermissionsLocal(st);
}

function addSuiteUserPerm(e) {
    e.preventDefault();
    const inp = document.getElementById('suiteNewPermUserName');
    const name = (inp?.value || '').trim();
    if (!name) return;
    const st = getSuitePermissionsState();
    if (st.users.some(u => normalizeSuiteUserSlug(u.name) === normalizeSuiteUserSlug(name))) {
        if (typeof showToast === 'function') showToast('Ese usuario ya existe');
        return;
    }
    const newId = 'u_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
    st.users.push({
        id: newId,
        name,
        isAdmin: false,
        pin: '',
        modules: [...SUITE_MODULES_NON_MAIL]
    });
    st.updatedAt = new Date().toISOString();
    saveSuitePermissionsLocal(st);
    if (inp) inp.value = '';
    renderSuitePermsAdminTable();
    renderSuiteUserSelector();
}

function deleteSuiteUserPerm(userId) {
    const st = getSuitePermissionsState();
    const u = st.users.find(x => x.id === userId);
    if (!u) return;
    if (u.isAdmin && st.users.filter(x => x.isAdmin).length <= 1) return;
    if (!confirm(`¿Eliminar al usuario "${u.name}" de la lista de permisos?`)) return;
    st.users = st.users.filter(x => x.id !== userId);
    st.updatedAt = new Date().toISOString();
    saveSuitePermissionsLocal(st);
    renderSuitePermsAdminTable();
    renderSuiteUserSelector();
}

async function saveAndSyncSuitePermissions() {
    const st = getSuitePermissionsState();
    st.updatedAt = new Date().toISOString();
    saveSuitePermissionsLocal(st);
    const statusEl = document.getElementById('suitePermsSyncStatus');
    if (statusEl) statusEl.textContent = 'Guardando...';
    const result = await pushSuitePermissionsToWorker();
    if (statusEl) {
        if (result.ok) {
            statusEl.textContent = `✓ Guardado y sincronizado con Cloudflare Worker (v${getSuitePermissionsState().version || 1})`;
        } else if (result.reason === 'conflict') {
            statusEl.textContent = '⚠ Conflicto: otro equipo guardó cambios más recientes. Recarga la página.';
        } else {
            statusEl.textContent = '✓ Guardado localmente (sin conexión al Worker en este momento)';
        }
    }
    if (typeof renderHomeModules === 'function') renderHomeModules();
    renderSuiteUserSelector();
    if (typeof showToast === 'function') {
        showToast(result.ok ? 'Permisos y PINes guardados y sincronizados' : (result.reason === 'conflict' ? 'Conflicto de versiones' : 'Permisos guardados en local'));
    }
}

document.addEventListener('DOMContentLoaded', () => {
    suitePermissionsState = loadSuitePermissionsLocal();
    const urlUid = getSuiteUserFromUrlParam();
    if (urlUid) {
        try { localStorage.setItem(SUITE_ACTIVE_USER_KEY, urlUid); } catch (e) {}
    }
    renderSuiteUserSelector();
    syncActiveUserToSubmodules(getActiveSuiteUser());
    syncSuitePermissionsFromWorker();
});
