// =========================================================================
// MÓDULO: SELECTOR DE USUARIO Y PERMISOS DE MÓDULOS (SIN PIN)
// Sincronizable con Cloudflare Worker (/permissions) + respaldo en localStorage
// =========================================================================

const SUITE_PERMS_STORAGE_KEY = 'solivent_suite_permissions_v1';
const SUITE_ACTIVE_USER_KEY = 'solivent_suite_active_user_v1';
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
    users: [
        { id: 'u_pepe',   name: 'Pepe',   isAdmin: true,  modules: [...ALL_SUITE_MODULE_KEYS] },
        { id: 'u_eva',    name: 'Eva',    isAdmin: false, modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_jesus',  name: 'Jesús',  isAdmin: false, modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_toni',   name: 'Toni',   isAdmin: false, modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_salud',  name: 'Salud',  isAdmin: false, modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_jaume',  name: 'Jaume',  isAdmin: false, modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_merche', name: 'Merche', isAdmin: false, modules: [...SUITE_MODULES_NON_MAIL] },
        { id: 'u_alicia', name: 'Alicia', isAdmin: false, modules: [...SUITE_MODULES_NON_MAIL] }
    ]
};

let suitePermissionsState = null;

function loadSuitePermissionsLocal() {
    try {
        const raw = localStorage.getItem(SUITE_PERMS_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
                return parsed;
            }
        }
    } catch (e) {}
    const defCopy = JSON.parse(JSON.stringify(DEFAULT_SUITE_PERMISSIONS));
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
    } catch (e) {}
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

function setActiveSuiteUser(userId) {
    const st = getSuitePermissionsState();
    if (!st.users.some(u => u.id === userId)) return;
    try { localStorage.setItem(SUITE_ACTIVE_USER_KEY, userId); } catch (e) {}
    renderSuiteUserSelector();
    if (typeof renderHomeModules === 'function') renderHomeModules();
    // Si el usuario está dentro de un módulo que ya no tiene permitido, volver al inicio
    if (typeof activeTabKey !== 'undefined' && activeTabKey !== 'home' && !isModuleAllowedForActiveUser(activeTabKey)) {
        if (typeof goToHome === 'function') goToHome();
        if (typeof showToast === 'function') showToast('Este módulo no está habilitado para este usuario');
    } else if (typeof showToast === 'function') {
        const u = getActiveSuiteUser();
        if (u) showToast(`Sesión activa: ${u.name}`);
    }
}

function renderSuiteUserSelector() {
    const sel = document.getElementById('suiteActiveUserSelect');
    const adminBtn = document.getElementById('btnSuitePermsAdmin');
    if (!sel) return;
    const st = getSuitePermissionsState();
    const activeId = getActiveSuiteUserId();
    sel.innerHTML = st.users.map(u => {
        const label = u.isAdmin ? `${u.name} (Admin)` : u.name;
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
            saveSuitePermissionsLocal(remote);
            renderSuiteUserSelector();
            if (typeof renderHomeModules === 'function') renderHomeModules();
            return true;
        }
    } catch (e) {}
    return false;
}

async function pushSuitePermissionsToWorker() {
    if (!SUITE_PERMS_WORKER_URL || !navigator.onLine) return false;
    try {
        const st = getSuitePermissionsState();
        const res = await fetch(SUITE_PERMS_WORKER_URL, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ permissions: st })
        });
        return res.ok;
    } catch (e) {
        return false;
    }
}

function openSuitePermsAdminModal() {
    const user = getActiveSuiteUser();
    if (!user || !user.isAdmin) {
        if (typeof showToast === 'function') showToast('Solo el administrador puede gestionar permisos');
        return;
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

function renderSuitePermsAdminTable() {
    const tbody = document.getElementById('suitePermsTableBody');
    const thead = document.getElementById('suitePermsTableHead');
    if (!tbody || !thead) return;
    const st = getSuitePermissionsState();

    thead.innerHTML = `
        <tr class="bg-gray-100 dark:bg-gray-700/70 text-[10px] uppercase text-gray-600 dark:text-gray-300">
            <th class="py-2 px-2.5 text-left sticky left-0 bg-gray-100 dark:bg-gray-700 z-10 min-w-[120px]">Usuario</th>
            <th class="py-2 px-2 text-center" title="Administrador">Admin</th>
            ${ALL_SUITE_MODULE_KEYS.map(k => `<th class="py-2 px-1.5 text-center whitespace-nowrap" title="${escapeHtml(getSuiteModuleShortLabel(k))}">${escapeHtml(getSuiteModuleShortLabel(k).split(' ')[0])}</th>`).join('')}
            <th class="py-2 px-2 text-center">Acción</th>
        </tr>
    `;

    tbody.innerHTML = st.users.map(u => {
        const isOnlyAdmin = u.isAdmin && st.users.filter(x => x.isAdmin).length <= 1;
        return `
            <tr class="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50/70 dark:hover:bg-gray-700/30">
                <td class="py-2 px-2.5 font-bold text-gray-900 dark:text-white sticky left-0 bg-white dark:bg-gray-800 z-10">
                    ${escapeHtml(u.name)}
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
    if (st.users.some(u => u.name.toLowerCase() === name.toLowerCase())) {
        if (typeof showToast === 'function') showToast('Ese usuario ya existe');
        return;
    }
    const newId = 'u_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
    st.users.push({
        id: newId,
        name,
        isAdmin: false,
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
    const synced = await pushSuitePermissionsToWorker();
    if (statusEl) {
        statusEl.textContent = synced
            ? '✓ Guardado en este equipo y sincronizado con Cloudflare Worker'
            : '✓ Guardado localmente (endpoint /permissions del Worker aún no disponible)';
    }
    if (typeof renderHomeModules === 'function') renderHomeModules();
    renderSuiteUserSelector();
    if (typeof showToast === 'function') {
        showToast(synced ? 'Permisos guardados y sincronizados' : 'Permisos guardados en local');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    suitePermissionsState = loadSuitePermissionsLocal();
    renderSuiteUserSelector();
    syncSuitePermissionsFromWorker();
});
