// MÓDULO DE CORREO CORPORATIVO ESPEJO (GMAIL API + OAUTH 2.0 - SIN ALMACENAR)
        // =========================================================================
        const DEFAULT_GMAIL_CLIENT_ID = "905848196987-si2ial3ojss3is4cb67uu9d15pj8a0go.apps.googleusercontent.com";
        const GMAIL_SCOPES = "https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/gmail.send";
        const GMAIL_AUTH_WORKER_URL = "https://noisy-frog-ac9a.aplicacionessolivent.workers.dev";
        const GMAIL_REFRESH_TOKEN_KEY = "solivent_gmail_refresh_token";

        function getGmailRedirectUri() {
            return window.location.origin + window.location.pathname;
        }

        function getStoredGmailRefreshToken() {
            try { return localStorage.getItem(GMAIL_REFRESH_TOKEN_KEY) || ''; } catch (e) { return ''; }
        }

        function setStoredGmailRefreshToken(rt) {
            try {
                if (rt) localStorage.setItem(GMAIL_REFRESH_TOKEN_KEY, rt);
            } catch (e) {}
        }

        function clearStoredGmailRefreshToken() {
            try { localStorage.removeItem(GMAIL_REFRESH_TOKEN_KEY); } catch (e) {}
        }

        async function refreshGmailTokenViaWorker() {
            const refreshToken = getStoredGmailRefreshToken();
            if (!GMAIL_AUTH_WORKER_URL || !refreshToken) return null;
            const res = await fetch(`${GMAIL_AUTH_WORKER_URL}/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh_token: refreshToken })
            });
            if (!res.ok) {
                if (res.status === 400 || res.status === 401) {
                    clearStoredGmailRefreshToken();
                }
                throw new Error('WORKER_REFRESH_FAILED');
            }
            const data = await res.json();
            if (data && data.access_token) {
                const expiresIn = parseInt(data.expires_in || '3500', 10);
                setGmailSessionToken(data.access_token, expiresIn);
                if (data.refresh_token) setStoredGmailRefreshToken(data.refresh_token);
                updateMailConnectionUI(true, currentConnectedMailAddress);
                return data.access_token;
            }
            throw new Error('WORKER_NO_TOKEN');
        }

        async function handleGmailOAuthCodeCallback() {
            const params = new URLSearchParams(window.location.search);
            const code = params.get('code');
            const state = params.get('state');
            const expectedState = sessionStorage.getItem('solivent_gmail_oauth_state') || '';
            if (!code || !state || !expectedState || state !== expectedState) return false;
            try { sessionStorage.removeItem('solivent_gmail_oauth_state'); } catch (e) {}
            try {
                window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
            } catch (e) {}
            try {
                const res = await fetch(`${GMAIL_AUTH_WORKER_URL}/exchange`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code, redirect_uri: getGmailRedirectUri() })
                });
                const data = await res.json();
                if (res.ok && data.access_token) {
                    if (data.refresh_token) setStoredGmailRefreshToken(data.refresh_token);
                    const expiresIn = parseInt(data.expires_in || '3500', 10);
                    setGmailSessionToken(data.access_token, expiresIn);
                    updateMailConnectionUI(true, currentConnectedMailAddress);
                    if (typeof showToast === 'function') showToast('Conectado permanentemente con Google Workspace');
                    await refreshHomeMailBadge();
                    if (typeof activeTabKey !== 'undefined' && activeTabKey === 'mail') {
                        await loadMailThreads(false);
                    }
                    return true;
                }
            } catch (err) {
                console.warn('Error intercambiando código OAuth con Worker:', err);
            }
            return false;
        }

        function startGmailWorkerOAuthLogin(forceAccountPicker = false) {
            const clientId = getGmailClientId();
            const redirectUri = getGmailRedirectUri();
            const oauthState = (window.crypto && typeof window.crypto.randomUUID === 'function')
                ? window.crypto.randomUUID()
                : ('st_' + Date.now() + '_' + Math.random().toString(36).slice(2));
            try { sessionStorage.setItem('solivent_gmail_oauth_state', oauthState); } catch (e) {}
            const params = new URLSearchParams({
                client_id: clientId,
                redirect_uri: redirectUri,
                response_type: 'code',
                scope: GMAIL_SCOPES,
                access_type: 'offline',
                include_granted_scopes: 'true',
                state: oauthState,
                prompt: forceAccountPicker ? 'select_account consent' : 'consent'
            });
            if (currentConnectedMailAddress) {
                params.set('login_hint', currentConnectedMailAddress);
            }
            window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
        }

        const GMAIL_TAB_SYNC_CHANNEL = 'solivent_gmail_session_sync_v1';
        let _gmailSessionChannel = null;
        try {
            if (typeof BroadcastChannel !== 'undefined') {
                _gmailSessionChannel = new BroadcastChannel(GMAIL_TAB_SYNC_CHANNEL);
            }
        } catch (e) {}

        function loadStoredGmailToken() {
            const tok = localStorage.getItem('solivent_gmail_token') || sessionStorage.getItem('solivent_gmail_token') || null;
            const exp = parseInt(localStorage.getItem('solivent_gmail_token_exp') || sessionStorage.getItem('solivent_gmail_token_exp') || '0', 10);
            if (tok && exp && Date.now() < exp) {
                return { token: tok, expiresAt: exp };
            }
            return { token: null, expiresAt: 0 };
        }

        const _initialStoredGmail = loadStoredGmailToken();
        let gmailAccessToken = _initialStoredGmail.token;
        let gmailTokenExpiresAt = _initialStoredGmail.expiresAt;
        let gmailTokenClient = null;
        let pendingPostAuthAction = null;
        let gmailSilentRefreshTimer = null;
        let isSilentRefreshingGmail = false;
        let silentRefreshWaiters = [];

        function setGmailSessionToken(token, expiresInSec = 3500, broadcastToTabs = true) {
            gmailAccessToken = token;
            gmailTokenExpiresAt = Date.now() + Math.max(300, (expiresInSec - 120)) * 1000;
            try {
                localStorage.setItem('solivent_gmail_token', gmailAccessToken);
                localStorage.setItem('solivent_gmail_token_exp', String(gmailTokenExpiresAt));
                sessionStorage.setItem('solivent_gmail_token', gmailAccessToken);
                sessionStorage.setItem('solivent_gmail_token_exp', String(gmailTokenExpiresAt));
                localStorage.setItem('solivent_gmail_was_connected', '1');
            } catch (e) {}
            if (broadcastToTabs && _gmailSessionChannel) {
                try {
                    _gmailSessionChannel.postMessage({
                        type: 'GMAIL_TOKEN_UPDATED',
                        token: gmailAccessToken,
                        expiresAt: gmailTokenExpiresAt
                    });
                } catch (e) {}
            }
            scheduleGmailSilentRefresh();
        }

        function clearGmailSessionToken(forgetAutoLogin = false, broadcastToTabs = true) {
            gmailAccessToken = null;
            gmailTokenExpiresAt = 0;
            if (gmailSilentRefreshTimer) {
                clearTimeout(gmailSilentRefreshTimer);
                gmailSilentRefreshTimer = null;
            }
            try {
                localStorage.removeItem('solivent_gmail_token');
                localStorage.removeItem('solivent_gmail_token_exp');
                sessionStorage.removeItem('solivent_gmail_token');
                sessionStorage.removeItem('solivent_gmail_token_exp');
                if (forgetAutoLogin) { localStorage.removeItem('solivent_gmail_was_connected'); clearStoredGmailRefreshToken(); }
            } catch (e) {}
            if (broadcastToTabs && _gmailSessionChannel && forgetAutoLogin) {
                try {
                    _gmailSessionChannel.postMessage({ type: 'GMAIL_TOKEN_CLEARED' });
                } catch (e) {}
            }
        }

        if (_gmailSessionChannel) {
            _gmailSessionChannel.onmessage = (ev) => {
                if (!ev || !ev.data) return;
                if (ev.data.type === 'GMAIL_TOKEN_UPDATED' && ev.data.token && Date.now() < ev.data.expiresAt) {
                    gmailAccessToken = ev.data.token;
                    gmailTokenExpiresAt = ev.data.expiresAt;
                    try {
                        sessionStorage.setItem('solivent_gmail_token', gmailAccessToken);
                        sessionStorage.setItem('solivent_gmail_token_exp', String(gmailTokenExpiresAt));
                    } catch (e) {}
                    scheduleGmailSilentRefresh();
                    updateMailConnectionUI(true, currentConnectedMailAddress);
                    refreshHomeMailBadge();
                } else if (ev.data.type === 'GMAIL_TOKEN_CLEARED') {
                    clearGmailSessionToken(false, false);
                    updateMailConnectionUI(false);
                } else if (ev.data.type === 'GMAIL_TOKEN_REQUEST') {
                    if (gmailAccessToken && Date.now() < gmailTokenExpiresAt) {
                        try {
                            _gmailSessionChannel.postMessage({
                                type: 'GMAIL_TOKEN_UPDATED',
                                token: gmailAccessToken,
                                expiresAt: gmailTokenExpiresAt
                            });
                        } catch (e) {}
                    }
                }
            };
            // Si abrimos una pestaña nueva dentro de la misma ventana del navegador, pedir el token vivo a las demás pestañas
            if (!gmailAccessToken) {
                try { _gmailSessionChannel.postMessage({ type: 'GMAIL_TOKEN_REQUEST' }); } catch (e) {}
            }
        }

        function scheduleGmailSilentRefresh() {
            if (gmailSilentRefreshTimer) clearTimeout(gmailSilentRefreshTimer);
            if (!gmailAccessToken || !gmailTokenExpiresAt) return;
            // Renovar preventivamente 5 minutos antes de caducar para que nunca expire mientras el navegador siga abierto
            const delayMs = Math.max(15 * 1000, gmailTokenExpiresAt - Date.now() - 5 * 60 * 1000);
            gmailSilentRefreshTimer = setTimeout(async () => {
                try {
                    await silentRefreshGmailToken();
                } catch (e) {
                    // Si el navegador bloqueó el iframe oculto en segundo plano, reintentar en 30s sin cerrar sesión visualmente
                    if (gmailSilentRefreshTimer) clearTimeout(gmailSilentRefreshTimer);
                    gmailSilentRefreshTimer = setTimeout(() => {
                        silentRefreshGmailToken().catch(() => {});
                    }, 30 * 1000);
                }
            }, delayMs);
        }

        function waitForGoogleGisReady(maxWaitMs = 8000) {
            return new Promise((resolve, reject) => {
                const start = Date.now();
                const check = () => {
                    const client = ensureGoogleTokenClient();
                    if (client) {
                        resolve(client);
                    } else if (Date.now() - start >= maxWaitMs) {
                        reject(new Error('GIS_NOT_READY'));
                    } else {
                        setTimeout(check, 200);
                    }
                };
                check();
            });
        }

        function silentRefreshGmailToken() {
            return new Promise(async (resolve, reject) => {
                if (window.location.protocol === 'file:') {
                    reject(new Error('FILE_PROTOCOL'));
                    return;
                }
                const shared = loadStoredGmailToken();
                if (shared.token && Date.now() < (shared.expiresAt - 60 * 1000)) {
                    gmailAccessToken = shared.token;
                    gmailTokenExpiresAt = shared.expiresAt;
                    scheduleGmailSilentRefresh();
                    resolve(gmailAccessToken);
                    return;
                }

                if (GMAIL_AUTH_WORKER_URL && getStoredGmailRefreshToken()) {
                    try {
                        const tok = await refreshGmailTokenViaWorker();
                        if (tok) {
                            resolve(tok);
                            return;
                        }
                    } catch (e) {
                        console.warn('Fallo refresh vía Worker, intentando fallback:', e);
                    }
                }

                let client = null;
                try {
                    client = await waitForGoogleGisReady(8000);
                } catch (e) {
                    reject(e);
                    return;
                }
                silentRefreshWaiters.push({ resolve, reject });
                if (isSilentRefreshingGmail) return;
                isSilentRefreshingGmail = true;

                const safetyTimeout = setTimeout(() => {
                    if (isSilentRefreshingGmail) {
                        isSilentRefreshingGmail = false;
                        const waiters = silentRefreshWaiters.splice(0);
                        waiters.forEach(w => w.reject(new Error('SILENT_REFRESH_TIMEOUT')));
                    }
                }, 12000);

                client._silentSafetyTimeout = safetyTimeout;
                try {
                    client.requestAccessToken({ prompt: '' });
                } catch (err) {
                    clearTimeout(safetyTimeout);
                    isSilentRefreshingGmail = false;
                    const waiters = silentRefreshWaiters.splice(0);
                    waiters.forEach(w => w.reject(err));
                }
            });
        }

        async function ensureValidGmailToken(allowInteractiveFallback = false) {
            const shared = loadStoredGmailToken();
            if (shared.token && Date.now() < shared.expiresAt) {
                gmailAccessToken = shared.token;
                gmailTokenExpiresAt = shared.expiresAt;
                updateMailConnectionUI(true, currentConnectedMailAddress);
                return gmailAccessToken;
            }
            if (gmailAccessToken && Date.now() < gmailTokenExpiresAt) {
                return gmailAccessToken;
            }
            // Intentar renovación silenciosa automática mientras el navegador esté abierto antes de darlo por caducado
            if (localStorage.getItem('solivent_gmail_was_connected') === '1' && window.location.protocol !== 'file:') {
                try {
                    const refreshed = await silentRefreshGmailToken();
                    if (refreshed) {
                        updateMailConnectionUI(true, currentConnectedMailAddress);
                        return refreshed;
                    }
                } catch (e) {}
                if (allowInteractiveFallback) {
                    return await reconnectGmailOnUserClick();
                }
            }
            updateMailConnectionUI(false);
            throw new Error('AUTH_REQUIRED');
        }

        function reconnectGmailOnUserClick() {
            return new Promise((resolve, reject) => {
                if (window.location.protocol === 'file:') {
                    reject(new Error('FILE_PROTOCOL'));
                    return;
                }
                const client = ensureGoogleTokenClient();
                if (!client) {
                    reject(new Error('GIS_NOT_READY'));
                    return;
                }
                const prevPending = pendingPostAuthAction;
                pendingPostAuthAction = () => {
                    if (typeof prevPending === 'function') prevPending();
                    if (gmailAccessToken && Date.now() < gmailTokenExpiresAt) {
                        resolve(gmailAccessToken);
                    } else {
                        reject(new Error('AUTH_REQUIRED'));
                    }
                };
                client.requestAccessToken({ prompt: '' });
            });
        }

        let currentMailFolder = 'inbox';
        let currentMailLabelFilter = '';
        let currentMailQuery = '';
        let currentMailThreads = [];
        let activeMailThreadData = null;
        const mailThreadCache = new Map();
        let mailThreadNewestFirst = true;
        let mailComposeAttachments = [];
        let gmailUserLabelsList = [];
        let currentConnectedMailAddress = localStorage.getItem('solivent_gmail_user_email') || 'asesor@solivent.eu';

        function getGmailClientId() {
            return (localStorage.getItem('solivent_gmail_client_id') || DEFAULT_GMAIL_CLIENT_ID).trim();
        }

        const MAIL_ADDRESS_CACHE_KEY = 'solivent_mail_address_cache_v1';
        let activeMailAgendaPickerTarget = 'to';

        function getMailAddressCache() {
            try {
                const raw = localStorage.getItem(MAIL_ADDRESS_CACHE_KEY);
                return raw ? JSON.parse(raw) : [];
            } catch (e) {
                return [];
            }
        }

        function cacheEmailAddressesFromRaw(rawHeaderOrList) {
            if (!rawHeaderOrList) return;
            const parts = String(rawHeaderOrList).split(',');
            let cache = getMailAddressCache();
            const map = new Map(cache.map(item => [item.email.toLowerCase(), item]));
            let changed = false;

            parts.forEach(part => {
                const trimmed = part.trim();
                if (!trimmed || !trimmed.includes('@')) return;
                const match = trimmed.match(/<([^>]+)>/);
                const email = (match ? match[1] : trimmed).replace(/["']/g, '').trim();
                if (!email || !email.includes('@')) return;
                const lower = email.toLowerCase();
                if (lower === 'asesor@solivent.eu') return;
                const displayName = match ? trimmed.replace(/<[^>]+>/, '').replace(/["']/g, '').trim() : '';

                const existing = map.get(lower);
                if (!existing) {
                    map.set(lower, { email, name: displayName || email.split('@')[0], lastUsed: Date.now() });
                    changed = true;
                } else {
                    existing.lastUsed = Date.now();
                    if (displayName && (!existing.name || existing.name === existing.email.split('@')[0])) {
                        existing.name = displayName;
                    }
                    changed = true;
                }
            });

            if (changed) {
                const sorted = Array.from(map.values()).sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0)).slice(0, 300);
                localStorage.setItem(MAIL_ADDRESS_CACHE_KEY, JSON.stringify(sorted));
                refreshContactsEmailDatalist();
            }
        }

        function getMergedMailDirectory() {
            const map = new Map();
            // 1. Contactos de la Agenda (prioritarios)
            getContacts().forEach(c => {
                if (c.email && c.email.trim()) {
                    const email = c.email.trim();
                    map.set(email.toLowerCase(), {
                        email,
                        name: c.name || email.split('@')[0],
                        company: c.company || '',
                        source: 'Agenda'
                    });
                }
            });
            // 2. Caché de direcciones recientes/recibidas
            getMailAddressCache().forEach(c => {
                if (c.email && !map.has(c.email.toLowerCase())) {
                    map.set(c.email.toLowerCase(), {
                        email: c.email,
                        name: c.name || c.email.split('@')[0],
                        company: '',
                        source: 'Caché'
                    });
                }
            });
            return Array.from(map.values());
        }

        function refreshContactsEmailDatalist() {
            const dl = document.getElementById('contactsEmailDatalist');
            if (!dl) return;
            const directory = getMergedMailDirectory();
            dl.innerHTML = directory.map(c =>
                `<option value="${escapeHtml(c.email)}">${escapeHtml(c.name)}${c.company ? ' (' + escapeHtml(c.company) + ')' : ''} [${c.source}]</option>`
            ).join('');
        }

        function toggleMailAgendaPicker(targetField = 'to') {
            const box = document.getElementById('mailAgendaPickerBox');
            if (!box) return;
            if (!box.classList.contains('hidden') && activeMailAgendaPickerTarget === targetField) {
                box.classList.add('hidden');
                return;
            }
            activeMailAgendaPickerTarget = targetField;
            const lbl = document.getElementById('mailAgendaTargetLabel');
            if (lbl) lbl.innerText = targetField === 'cc' ? 'CC' : 'Para';
            box.classList.remove('hidden');
            const sInput = document.getElementById('mailAgendaPickerSearch');
            if (sInput) {
                sInput.value = '';
                sInput.focus();
            }
            renderMailAgendaPickerList();
        }

        function renderMailAgendaPickerList() {
            const container = document.getElementById('mailAgendaPickerList');
            if (!container) return;
            const q = (document.getElementById('mailAgendaPickerSearch')?.value || '').toLowerCase().trim();
            const list = getMergedMailDirectory().filter(item => {
                if (!q) return true;
                return (item.name && item.name.toLowerCase().includes(q)) ||
                       (item.company && item.company.toLowerCase().includes(q)) ||
                       (item.email && item.email.toLowerCase().includes(q));
            });

            if (list.length === 0) {
                container.innerHTML = '<div class="p-3 text-center text-[11px] text-gray-400">Sin direcciones coincidentes en Agenda ni Caché.</div>';
                return;
            }

            container.innerHTML = list.slice(0, 40).map(item => `
                <button type="button" onclick="insertEmailFromAgendaPicker('${escapeJs(item.email)}')" class="w-full text-left px-3 py-1.5 hover:bg-blue-50 dark:hover:bg-gray-700 flex items-center justify-between gap-2 text-xs transition">
                    <div class="min-w-0">
                        <span class="font-bold text-gray-900 dark:text-white">${escapeHtml(item.name)}</span>
                        ${item.company ? `<span class="text-gray-400 text-[11px]"> (${escapeHtml(item.company)})</span>` : ''}
                        <div class="text-[11px] font-mono text-brand-600 dark:text-brand-400 truncate">${escapeHtml(item.email)}</div>
                    </div>
                    <span class="text-[10px] px-1.5 py-0.5 rounded font-bold ${item.source === 'Agenda' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'}">${item.source}</span>
                </button>
            `).join('');
        }

        function insertEmailFromAgendaPicker(email) {
            const inputId = activeMailAgendaPickerTarget === 'cc' ? 'mailComposeCc' : 'mailComposeTo';
            const input = document.getElementById(inputId);
            if (!input) return;
            const cur = input.value.trim();
            if (!cur) {
                input.value = email;
            } else {
                const existing = cur.split(',').map(x => x.trim().toLowerCase());
                if (!existing.includes(email.toLowerCase())) {
                    input.value = `${cur}, ${email}`;
                }
            }
            showToast(`Añadido ${email}`);
        }

        function openMailQuickContactSaveModal(prefill = {}) {
            document.getElementById('mqcEmail').value = prefill.email || '';
            document.getElementById('mqcName').value = prefill.name || '';
            document.getElementById('mqcCompany').value = prefill.company || '';
            document.getElementById('mqcCategory').value = prefill.category || 'Clientes';
            document.getElementById('mqcPhone').value = prefill.phone || '';
            document.getElementById('mailQuickContactModal').classList.remove('hidden');
        }

        function closeMailQuickContactSaveModal() {
            document.getElementById('mailQuickContactModal').classList.add('hidden');
        }

        function saveComposeRecipientToAgenda(field = 'to') {
            const raw = (document.getElementById(field === 'cc' ? 'mailComposeCc' : 'mailComposeTo')?.value || '').trim();
            const firstPart = raw.split(',')[0].trim();
            const match = firstPart.match(/<([^>]+)>/);
            const email = (match ? match[1] : firstPart).replace(/["']/g, '').trim();
            const name = match ? firstPart.replace(/<[^>]+>/, '').replace(/["']/g, '').trim() : (email ? email.split('@')[0] : '');
            openMailQuickContactSaveModal({ email, name });
        }

        function submitMailQuickContactSave(e) {
            e.preventDefault();
            const email = document.getElementById('mqcEmail').value.trim();
            const name = document.getElementById('mqcName').value.trim();
            const company = document.getElementById('mqcCompany').value.trim();
            const category = document.getElementById('mqcCategory').value;
            const phone = document.getElementById('mqcPhone').value.trim();
            if (!email || !name) return;

            let contacts = getContacts();
            const existingIdx = contacts.findIndex(c => c.email && c.email.trim().toLowerCase() === email.toLowerCase());
            if (existingIdx !== -1) {
                contacts[existingIdx] = {
                    ...contacts[existingIdx],
                    name: name || contacts[existingIdx].name,
                    company: company || contacts[existingIdx].company,
                    category: category || contacts[existingIdx].category,
                    phone: phone || contacts[existingIdx].phone
                };
            } else {
                contacts.unshift({
                    id: 'cnt_' + Math.random().toString(36).substr(2, 9),
                    name,
                    company,
                    category,
                    role: '',
                    phone: phone || '-',
                    phone2: '',
                    email,
                    address: '',
                    notes: 'Guardado desde Correo Corporativo'
                });
            }
            saveContactsData(contacts);
            cacheEmailAddressesFromRaw(`"${name}" <${email}>`);
            refreshContactsEmailDatalist();
            closeMailQuickContactSaveModal();
            showToast(`"${name}" guardado en la Agenda de Contactos`);
        }

        function openMailConfigModal() {
            document.getElementById('mailClientIdInput').value = getGmailClientId();
            const sigChk = document.getElementById('mailSignatureEnabled');
            const sigTxt = document.getElementById('mailSignatureText');
            if (sigChk) sigChk.checked = localStorage.getItem(MAIL_SIG_ENABLED_KEY) === '1';
            const savedSigHtml = localStorage.getItem(MAIL_SIG_HTML_KEY) || '';
            const savedSigPlain = localStorage.getItem(MAIL_SIG_TEXT_KEY) || '';
            if (sigTxt) sigTxt.value = savedSigPlain;
            const sigEd = document.getElementById('mailSignatureEditor');
            if (sigEd) {
                sigEd.innerHTML = savedSigHtml || (savedSigPlain ? plainTextToSimpleHtml(savedSigPlain) : '');
            }
            document.getElementById('mailConfigModal').classList.remove('hidden');
        }

        function closeMailConfigModal() {
            document.getElementById('mailConfigModal').classList.add('hidden');
        }

        function saveMailOAuthConfig() {
            const val = document.getElementById('mailClientIdInput').value.trim();
            if (!val) {
                showToast('Introduce un ID de cliente OAuth válido');
                return;
            }
            localStorage.setItem('solivent_gmail_client_id', val);
            const sigChk = document.getElementById('mailSignatureEnabled');
            const sigTxt = document.getElementById('mailSignatureText');
            if (sigChk) localStorage.setItem(MAIL_SIG_ENABLED_KEY, sigChk.checked ? '1' : '0');
            const sigEd = document.getElementById('mailSignatureEditor');
            if (sigEd) {
                syncMailSignatureEditor();
                localStorage.setItem(MAIL_SIG_HTML_KEY, sigEd.innerHTML.trim());
            }
            if (sigTxt) localStorage.setItem(MAIL_SIG_TEXT_KEY, sigTxt.value || '');
            gmailTokenClient = null;
            closeMailConfigModal();
            connectGoogleMailOAuth(true);
        }

        function disconnectGoogleMailOAuth() {
            if (gmailAccessToken && window.google && google.accounts && google.accounts.oauth2) {
                try { google.accounts.oauth2.revoke(gmailAccessToken, () => {}); } catch (e) {}
            }
            clearGmailSessionToken(true);
            activeMailThreadData = null;
            currentMailThreads = [];
            closeMailConfigModal();
            updateMailConnectionUI(false);
            showToast('Sesión de correo desconectada');
        }

        function updateMailConnectionUI(connected, emailAddr = 'asesor@solivent.eu') {
            const banner = document.getElementById('mailNotConfiguredBanner');
            const statusLbl = document.getElementById('mailBridgeStatusLabel');
            const btnConnect = document.getElementById('btnConnectGoogleMail');
            const accBadge = document.getElementById('mailConnectedAccountBadge');

            if (connected) {
                if (banner) banner.classList.add('hidden');
                if (statusLbl) statusLbl.innerText = 'Conectado ✓';
                if (btnConnect) btnConnect.className = 'px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center gap-1.5';
                if (accBadge && emailAddr) accBadge.innerText = emailAddr;
            } else {
                if (banner) banner.classList.remove('hidden');
                if (statusLbl) statusLbl.innerText = 'Conectar Google';
                if (btnConnect) btnConnect.className = 'px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center gap-1.5';
            }
        }

        function ensureGoogleTokenClient() {
            if (!window.google || !google.accounts || !google.accounts.oauth2) {
                return null;
            }
            if (!gmailTokenClient) {
                gmailTokenClient = google.accounts.oauth2.initTokenClient({
                    client_id: getGmailClientId(),
                    scope: GMAIL_SCOPES,
                    hint: currentConnectedMailAddress || 'asesor@solivent.eu',
                    callback: async (tokenResponse) => {
                        if (gmailTokenClient && gmailTokenClient._silentSafetyTimeout) {
                            clearTimeout(gmailTokenClient._silentSafetyTimeout);
                            gmailTokenClient._silentSafetyTimeout = null;
                        }
                        const wasSilent = isSilentRefreshingGmail;
                        isSilentRefreshingGmail = false;

                        if (tokenResponse && tokenResponse.access_token) {
                            const expiresIn = parseInt(tokenResponse.expires_in || '3500', 10);
                            setGmailSessionToken(tokenResponse.access_token, expiresIn);
                            updateMailConnectionUI(true, currentConnectedMailAddress);

                            const waiters = silentRefreshWaiters.splice(0);
                            waiters.forEach(w => w.resolve(tokenResponse.access_token));

                            if (!wasSilent) {
                                showToast('Conectado con Google Workspace');
                                await refreshHomeMailBadge();
                                if (activeTabKey === 'mail') {
                                    await loadMailThreads(false);
                                }
                            }
                            if (typeof pendingPostAuthAction === 'function') {
                                const fn = pendingPostAuthAction;
                                pendingPostAuthAction = null;
                                fn();
                            }
                        } else {
                            const waiters = silentRefreshWaiters.splice(0);
                            waiters.forEach(w => w.reject(new Error('NO_TOKEN')));
                        }
                    },
                    error_callback: (err) => {
                        if (gmailTokenClient && gmailTokenClient._silentSafetyTimeout) {
                            clearTimeout(gmailTokenClient._silentSafetyTimeout);
                            gmailTokenClient._silentSafetyTimeout = null;
                        }
                        const wasSilent = isSilentRefreshingGmail;
                        isSilentRefreshingGmail = false;
                        const waiters = silentRefreshWaiters.splice(0);
                        waiters.forEach(w => w.reject(err || new Error('OAUTH_ERROR')));

                        if (!wasSilent) {
                            console.warn('OAuth error:', err);
                            showToast('No se completó el inicio de sesión con Google');
                        }
                    }
                });
            }
            return gmailTokenClient;
        }

        function connectGoogleMailOAuth(interactive = true, afterCallback = null, forceAccountPicker = false) {
            if (window.location.protocol === 'file:') {
                if (typeof showToast === 'function') showToast('Para iniciar sesión con Google Workspace debes abrir la suite desde tu dirección web de GitHub Pages:\n\nhttps://aplicacionessolivent.github.io/suite-solivent/\n\n(Google bloquea el inicio de sesión OAuth desde archivos locales file:///)');
                return;
            }
            if (interactive && GMAIL_AUTH_WORKER_URL) {
                startGmailWorkerOAuthLogin(forceAccountPicker);
                return;
            }
            const client = ensureGoogleTokenClient();
            if (!client) {
                showToast('Cargando librería de Google, inténtalo de nuevo en 2 segundos...');
                return;
            }
            if (afterCallback) pendingPostAuthAction = afterCallback;
            const wasConnectedBefore = localStorage.getItem('solivent_gmail_was_connected') === '1';
            const promptMode = forceAccountPicker ? 'select_account' : ((interactive && !wasConnectedBefore) ? 'select_account' : '');
            client.requestAccessToken({ prompt: promptMode });
        }

        async function gmailApiFetch(path, options = {}, isRetry = false, rateLimitAttempt = 0) {
            const allowInteractive = Boolean(options && options._userInitiated);
            const fetchOptions = { ...options };
            delete fetchOptions._userInitiated;

            await ensureValidGmailToken(allowInteractive);
            const url = `https://gmail.googleapis.com/gmail/v1/users/me${path}`;
            const headers = Object.assign({}, fetchOptions.headers || {}, {
                'Authorization': `Bearer ${gmailAccessToken}`
            });
            const res = await fetch(url, { ...fetchOptions, headers });
            if (res.status === 429) {
                const maxRetries = 3;
                if (rateLimitAttempt < maxRetries) {
                    const retryAfterHeader = res.headers.get('Retry-After');
                    const parsedRetryAfter = retryAfterHeader ? parseFloat(retryAfterHeader) * 1000 : NaN;
                    const backoffMs = Number.isFinite(parsedRetryAfter) && parsedRetryAfter > 0
                        ? parsedRetryAfter
                        : 1000 * Math.pow(2, rateLimitAttempt);
                    await new Promise(resolve => setTimeout(resolve, backoffMs));
                    return await gmailApiFetch(path, { ...fetchOptions, _userInitiated: allowInteractive }, isRetry, rateLimitAttempt + 1);
                }
            }
            if (res.status === 401) {
                clearGmailSessionToken(false);
                if (!isRetry) {
                    try {
                        if (allowInteractive && localStorage.getItem('solivent_gmail_was_connected') === '1') {
                            await reconnectGmailOnUserClick();
                        } else {
                            await silentRefreshGmailToken();
                        }
                        return await gmailApiFetch(path, { ...fetchOptions, _userInitiated: false }, true, rateLimitAttempt);
                    } catch (e) {}
                }
                updateMailConnectionUI(false);
                throw new Error('AUTH_REQUIRED');
            }
            if (!res.ok) {
                let errDetail = `HTTP ${res.status}`;
                try {
                    const j = await res.json();
                    errDetail = j.error?.message || errDetail;
                } catch (e) {}
                throw new Error(errDetail);
            }
            if (res.status === 204) return {};
            return await res.json();
        }

        async function refreshHomeMailBadge(forceThreadCheck = false) {
            if (!gmailAccessToken || Date.now() >= gmailTokenExpiresAt) {
                if (localStorage.getItem('solivent_gmail_was_connected') === '1' && window.location.protocol !== 'file:') {
                    try { await silentRefreshGmailToken(); } catch (e) { return; }
                } else {
                    return;
                }
            }
            try {
                const profile = await gmailApiFetch('/profile');
                const newHistoryId = profile.historyId ? String(profile.historyId) : null;
                const historyChanged = Boolean(newHistoryId && newHistoryId !== lastGmailProfileHistoryId);
                if (newHistoryId) lastGmailProfileHistoryId = newHistoryId;

                const inboxInfo = await gmailApiFetch('/labels/INBOX');
                const unread = inboxInfo.threadsUnread || inboxInfo.messagesUnread || 0;

                const badge = document.getElementById('homeMailUnreadBadge');
                const inboxBadge = document.getElementById('mailInboxUnreadBadge');
                if (badge) {
                    badge.innerText = unread;
                    badge.classList.toggle('hidden', !unread);
                }
                if (inboxBadge) {
                    inboxBadge.innerText = unread;
                    inboxBadge.classList.toggle('hidden', !unread);
                }
                latestMailUnreadCount = unread;
                if (activeTabKey === 'mail' && typeof updateBrowserTabAppearance === 'function') {
                    updateBrowserTabAppearance('mail');
                }
                currentConnectedMailAddress = profile.emailAddress || 'asesor@solivent.eu';
                try { localStorage.setItem('solivent_gmail_user_email', currentConnectedMailAddress); } catch (e) {}
                updateMailConnectionUI(true, currentConnectedMailAddress);
                await loadGmailUserLabels();

                if (activeTabKey === 'mail' && (historyChanged || forceThreadCheck)) {
                    await loadMailThreads(false, true);
                }
            } catch (e) {}
        }

        async function loadGmailUserLabels() {
            if (!gmailAccessToken || Date.now() >= gmailTokenExpiresAt) return;
            try {
                const res = await gmailApiFetch('/labels');
                const allLabels = res.labels || [];
                gmailUserLabelsList = allLabels
                    .filter(l => l.type === 'user')
                    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

                const filterSel = document.getElementById('mailUserLabelFilterSelect');
                if (filterSel) {
                    const prev = filterSel.value;
                    filterSel.innerHTML = '<option value="">Etiquetas...</option>' +
                        gmailUserLabelsList.map(l => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}</option>`).join('');
                    filterSel.value = prev;
                }

                const applySel = document.getElementById('mailThreadApplyLabelSelect');
                if (applySel) {
                    applySel.innerHTML = '<option value="">+ Etiquetar / Mover...</option>' +
                        gmailUserLabelsList.map(l => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}</option>`).join('') +
                        '<option value="__CREATE_NEW__">+ Crear nueva etiqueta...</option>';
                }
                updateUserLabelActionButtons();
            } catch (e) {}
        }

        function updateUserLabelActionButtons() {
            const hasSelected = Boolean(currentMailFolder === 'label' && currentMailLabelFilter);
            const btnRen = document.getElementById('btnRenameUserLabel');
            const btnDel = document.getElementById('btnDeleteUserLabel');
            if (btnRen) btnRen.classList.toggle('hidden', !hasSelected);
            if (btnDel) btnDel.classList.toggle('hidden', !hasSelected);
        }

        async function createNewGmailUserLabel(applyToActiveThread = false) {
            if (!gmailAccessToken || Date.now() >= gmailTokenExpiresAt) {
                connectGoogleMailOAuth(true);
                return;
            }
            const name = prompt('Nombre de la nueva etiqueta de Gmail (ej: Proveedores, Obras, Urgente):');
            if (!name || !name.trim()) return;
            const cleanName = name.trim();
            try {
                const created = await gmailApiFetch('/labels', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: cleanName,
                        labelListVisibility: 'labelShow',
                        messageListVisibility: 'show'
                    })
                });
                await loadGmailUserLabels();
                showToast(`Etiqueta "${cleanName}" creada`);
                if (applyToActiveThread && created && created.id && activeMailThreadData) {
                    await applyOrToggleLabelOnCurrentThread(created.id);
                } else if (created && created.id) {
                    const filterSel = document.getElementById('mailUserLabelFilterSelect');
                    if (filterSel) filterSel.value = created.id;
                    onSelectMailUserLabelFilter(created.id);
                }
            } catch (err) {
                if (typeof showToast === 'function') showToast('No se pudo crear la etiqueta:\n\n' + (err.message || 'Error de Gmail API'));
            }
        }

        async function renameSelectedGmailUserLabel() {
            if (!currentMailLabelFilter) return;
            const lblObj = gmailUserLabelsList.find(l => l.id === currentMailLabelFilter);
            const oldName = lblObj ? lblObj.name : '';
            const newName = prompt(`Nuevo nombre para la etiqueta "${oldName}":`, oldName);
            if (!newName || !newName.trim() || newName.trim() === oldName) return;
            const cleanName = newName.trim();
            try {
                await gmailApiFetch(`/labels/${encodeURIComponent(currentMailLabelFilter)}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: cleanName })
                });
                await loadGmailUserLabels();
                const filterSel = document.getElementById('mailUserLabelFilterSelect');
                if (filterSel) filterSel.value = currentMailLabelFilter;
                document.getElementById('mailListHeaderTitle').innerText = `Etiqueta: ${cleanName}`;
                if (activeMailThreadData) renderActiveThreadLabelBadges();
                showToast(`Etiqueta renombrada a "${cleanName}"`);
            } catch (err) {
                if (typeof showToast === 'function') showToast('No se pudo renombrar la etiqueta:\n\n' + (err.message || 'Error de Gmail API'));
            }
        }

        async function deleteSelectedGmailUserLabel() {
            if (!currentMailLabelFilter) return;
            const lblObj = gmailUserLabelsList.find(l => l.id === currentMailLabelFilter);
            const lblName = lblObj ? lblObj.name : 'seleccionada';
            if (!confirm(`¿Eliminar la etiqueta "${lblName}" de Gmail?\n\n(Los correos que tenían esta etiqueta NO se borrarán, simplemente dejarán de tenerla asignada).`)) return;
            const deletedId = currentMailLabelFilter;
            try {
                await gmailApiFetch(`/labels/${encodeURIComponent(deletedId)}`, {
                    method: 'DELETE'
                });
                if (activeMailThreadData && Array.isArray(activeMailThreadData.labelIds)) {
                    activeMailThreadData.labelIds = activeMailThreadData.labelIds.filter(id => id !== deletedId);
                    renderActiveThreadLabelBadges();
                }
                await loadGmailUserLabels();
                showToast(`Etiqueta "${lblName}" eliminada`);
                switchMailFolder('inbox');
            } catch (err) {
                if (typeof showToast === 'function') showToast('No se pudo eliminar la etiqueta:\n\n' + (err.message || 'Error de Gmail API'));
            }
        }

        async function handleThreadLabelSelectChange(selEl) {
            const val = selEl.value;
            selEl.value = '';
            if (!val) return;
            if (val === '__CREATE_NEW__') {
                await createNewGmailUserLabel(true);
                return;
            }
            await applyOrToggleLabelOnCurrentThread(val);
        }

        function onSelectMailUserLabelFilter(labelId) {
            if (!labelId) {
                switchMailFolder('inbox');
                return;
            }
            currentMailFolder = 'label';
            currentMailLabelFilter = labelId;
            currentMailQuery = '';
            document.getElementById('mailSearchInput').value = '';

            Object.keys(MAIL_FOLDERS_META).forEach(f => {
                const btn = document.getElementById(`mailFolderBtn_${f}`);
                if (btn) {
                    btn.className = 'mail-folder-btn px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600';
                }
            });

            updateUserLabelActionButtons();
            const lblObj = gmailUserLabelsList.find(l => l.id === labelId);
            document.getElementById('mailListHeaderTitle').innerText = lblObj ? `Etiqueta: ${lblObj.name}` : 'Etiqueta seleccionada';
            loadMailThreads(false);
        }

        async function initMailSection() {
            refreshContactsEmailDatalist();
            const shared = loadStoredGmailToken();
            if (shared.token && Date.now() < shared.expiresAt) {
                gmailAccessToken = shared.token;
                gmailTokenExpiresAt = shared.expiresAt;
            }
            if (gmailAccessToken && Date.now() < gmailTokenExpiresAt) {
                scheduleGmailSilentRefresh();
                updateMailConnectionUI(true, currentConnectedMailAddress);
                refreshHomeMailBadge();
                loadMailThreads(false);
                return;
            }
            if (localStorage.getItem('solivent_gmail_was_connected') === '1' && window.location.protocol !== 'file:') {
                document.getElementById('mailThreadsList').innerHTML = '<div class="p-8 text-center text-xs text-gray-400"><i class="fa-solid fa-spinner fa-spin text-brand-600 mr-1.5"></i> Reconectando con Google Workspace...</div>';
                try {
                    const tok = await silentRefreshGmailToken();
                    if (tok) {
                        updateMailConnectionUI(true, currentConnectedMailAddress);
                        refreshHomeMailBadge();
                        loadMailThreads(false);
                        return;
                    }
                } catch (e) {}
            }
            updateMailConnectionUI(false);
            document.getElementById('mailThreadsList').innerHTML = '<div class="p-8 text-center text-xs text-gray-400">Pulsa <strong>Conectar Google</strong> arriba para ver tus correos de ' + escapeHtml(currentConnectedMailAddress) + ' en tiempo real.</div>';
        }

        const MAIL_FOLDERS_META = {
            inbox: { label: 'Bandeja de Entrada (Recibidos)', labelId: 'INBOX', includeSpamTrash: false },
            starred: { label: 'Correos Destacados', labelId: 'STARRED', includeSpamTrash: false },
            sent: { label: 'Correos Enviados', labelId: 'SENT', includeSpamTrash: false },
            drafts: { label: 'Borradores', labelId: 'DRAFT', includeSpamTrash: false },
            all: { label: 'Todos los Correos', labelId: null, includeSpamTrash: false },
            spam: { label: 'Correo No Deseado (Spam)', labelId: 'SPAM', includeSpamTrash: true },
            trash: { label: 'Papelera (Eliminados)', labelId: 'TRASH', includeSpamTrash: true }
        };

        function switchMailFolder(folder) {
            currentMailFolder = folder;
            if (typeof resetMailPagination === 'function') resetMailPagination();
            if (typeof clearMailSelection === 'function') clearMailSelection();
            currentMailLabelFilter = '';
            currentMailQuery = '';
            document.getElementById('mailSearchInput').value = '';
            const lblFilter = document.getElementById('mailUserLabelFilterSelect');
            if (lblFilter) lblFilter.value = '';
            updateUserLabelActionButtons();

            Object.keys(MAIL_FOLDERS_META).forEach(f => {
                const btn = document.getElementById(`mailFolderBtn_${f}`);
                if (!btn) return;
                if (f === folder) {
                    btn.className = 'mail-folder-btn px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700';
                } else {
                    btn.className = 'mail-folder-btn px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600';
                }
            });

            const meta = MAIL_FOLDERS_META[folder] || MAIL_FOLDERS_META.inbox;
            document.getElementById('mailListHeaderTitle').innerText = meta.label;
            loadMailThreads(false);
        }

        function searchSuiteMail(e) {
            e.preventDefault();
            currentMailQuery = document.getElementById('mailSearchInput').value.trim();
            const meta = MAIL_FOLDERS_META[currentMailFolder] || MAIL_FOLDERS_META.inbox;
            document.getElementById('mailListHeaderTitle').innerText =
                currentMailQuery ? `Resultados: "${currentMailQuery}"` : meta.label;
            loadMailThreads(false);
        }

        function formatMailShortDate(dateInput) {
            if (!dateInput) return '';
            const d = new Date(dateInput);
            if (isNaN(d.getTime())) return '';
            const now = new Date();
            if (d.toDateString() === now.toDateString()) {
                return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
            }
            return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
        }

        function extractSenderDisplay(rawFrom) {
            if (!rawFrom) return 'Desconocido';
            const match = rawFrom.match(/^"?([^"<]+)"?\s*</);
            return match ? match[1].trim() : rawFrom.replace(/[<>]/g, '').trim();
        }

        function getHeaderVal(headers, name) {
            if (!Array.isArray(headers)) return '';
            const h = headers.find(item => item.name && item.name.toLowerCase() === name.toLowerCase());
            return h ? h.value : '';
        }

        function decodeBase64UrlUtf8(b64Url) {
            if (!b64Url) return '';
            try {
                let b64 = b64Url.replace(/-/g, '+').replace(/_/g, '/');
                while (b64.length % 4) b64 += '=';
                const bin = atob(b64);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                return new TextDecoder('utf-8').decode(bytes);
            } catch (e) {
                return '';
            }
        }

        function extractMessageBodiesAndAttachments(payload, acc = { plain: '', html: '', attachments: [] }) {
            if (!payload) return acc;
            const mime = (payload.mimeType || '').toLowerCase();
            if (payload.filename && payload.body && payload.body.attachmentId) {
                acc.attachments.push({
                    name: payload.filename,
                    mimeType: payload.mimeType || 'application/octet-stream',
                    size: payload.body.size || 0,
                    attachmentId: payload.body.attachmentId
                });
            } else if (mime === 'text/plain' && payload.body && payload.body.data && !acc.plain) {
                acc.plain = decodeBase64UrlUtf8(payload.body.data);
            } else if (mime === 'text/html' && payload.body && payload.body.data && !acc.html) {
                acc.html = decodeBase64UrlUtf8(payload.body.data);
            }
            if (Array.isArray(payload.parts)) {
                payload.parts.forEach(p => extractMessageBodiesAndAttachments(p, acc));
            }
            return acc;
        }

        function hasAnyAttachmentInParts(payload) {
            if (!payload) return false;
            if (payload.filename && payload.body && payload.body.attachmentId) return true;
            if (Array.isArray(payload.parts)) {
                return payload.parts.some(p => hasAnyAttachmentInParts(p));
            }
            return false;
        }

        function decodeHtmlEntities(str) {
            const txt = document.createElement('textarea');
            txt.innerHTML = str || '';
            return txt.value;
        }

        let isMailSyncInProgress = false;
        let lastGmailProfileHistoryId = null;

        async function loadMailThreads(showFeedback = false, silent = false) {
            if (isMailSyncInProgress && silent) return;
            const listEl = document.getElementById('mailThreadsList');
            const refreshBtn = document.getElementById('btnRefreshMail');
            const shared = loadStoredGmailToken();
            if (shared.token && Date.now() < shared.expiresAt) {
                gmailAccessToken = shared.token;
                gmailTokenExpiresAt = shared.expiresAt;
            }
            if (!gmailAccessToken || Date.now() >= gmailTokenExpiresAt) {
                if (!silent && localStorage.getItem('solivent_gmail_was_connected') === '1' && window.location.protocol !== 'file:') {
                    listEl.innerHTML = '<div class="p-8 text-center text-xs text-gray-400"><i class="fa-solid fa-spinner fa-spin text-brand-600 mr-1.5"></i> Renovando sesión con Google Workspace...</div>';
                    try {
                        await reconnectGmailOnUserClick();
                    } catch (e) {
                        updateMailConnectionUI(false);
                        listEl.innerHTML = '<div class="p-8 text-center text-xs text-gray-400">Pulsa <strong>Conectar Google</strong> arriba para ver tus correos de ' + escapeHtml(currentConnectedMailAddress) + ' en tiempo real.</div>';
                        return;
                    }
                } else {
                    updateMailConnectionUI(false);
                    if (showFeedback) connectGoogleMailOAuth(true);
                    return;
                }
            }

            isMailSyncInProgress = true;
            if (refreshBtn && !silent) refreshBtn.disabled = true;
            if (!silent || currentMailThreads.length === 0) {
                listEl.innerHTML = '<div class="p-8 text-center text-xs text-gray-400"><i class="fa-solid fa-spinner fa-spin text-brand-600 mr-1.5"></i> Sincronizando con Google Workspace...</div>';
            }

            try {
                const meta = MAIL_FOLDERS_META[currentMailFolder] || MAIL_FOLDERS_META.inbox;
                let queryPath = `/threads?maxResults=${mailPageSize}`;
                const pageToken = mailPageTokens[mailCurrentPageIndex] || null;
                if (pageToken) {
                    queryPath += `&pageToken=${encodeURIComponent(pageToken)}`;
                }
                const combinedQuery = buildCombinedMailQuery();
                if (combinedQuery) {
                    queryPath += `&q=${encodeURIComponent(combinedQuery)}`;
                    if (currentMailQuery) queryPath += `&includeSpamTrash=true`;
                }
                if (!currentMailQuery) {
                    if (currentMailFolder === 'label' && currentMailLabelFilter) {
                        queryPath += `&labelIds=${encodeURIComponent(currentMailLabelFilter)}`;
                    } else {
                        if (meta.labelId) queryPath += `&labelIds=${meta.labelId}`;
                        if (meta.includeSpamTrash) queryPath += `&includeSpamTrash=true`;
                    }
                }

                const listRes = await gmailApiFetch(queryPath);
                mailNextPageToken = listRes.nextPageToken || null;
                updateMailPaginationUI();
                const threadStubs = listRes.threads || [];

                const detailed = await Promise.all(threadStubs.map(async (stub) => {
                    const th = await gmailApiFetch(`/threads/${stub.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`);
                    const msgs = th.messages || [];
                    const first = msgs[0] || {};
                    const last = msgs[msgs.length - 1] || first;
                    const firstHeaders = first.payload?.headers || [];
                    const lastHeaders = last.payload?.headers || [];
                    const isUnread = msgs.some(m => Array.isArray(m.labelIds) && m.labelIds.includes('UNREAD'));
                    const isStarred = msgs.some(m => Array.isArray(m.labelIds) && m.labelIds.includes('STARRED'));

                    // Detectar si el último mensaje del hilo es una respuesta enviada por nosotros
                    const lastIsSent = Array.isArray(last.labelIds) && last.labelIds.includes('SENT');
                    const receivedMsgs = msgs.filter(m => !(Array.isArray(m.labelIds) && m.labelIds.includes('SENT')));
                    const lastReceived = receivedMsgs.length > 0 ? receivedMsgs[receivedMsgs.length - 1] : null;
                    const lastReceivedHeaders = lastReceived ? (lastReceived.payload?.headers || []) : lastHeaders;
                    const displayFrom = lastIsSent && lastReceived ? getHeaderVal(lastReceivedHeaders, 'From') : getHeaderVal(lastHeaders, 'From');

                    return {
                        id: th.id,
                        historyId: th.historyId || stub.historyId || '',
                        subject: getHeaderVal(firstHeaders, 'Subject') || '(Sin asunto)',
                        from: displayFrom,
                        lastIsSentByMe: lastIsSent,
                        to: getHeaderVal(lastHeaders, 'To'),
                        date: getHeaderVal(lastHeaders, 'Date') || (last.internalDate ? new Date(parseInt(last.internalDate, 10)).toISOString() : ''),
                        snippet: decodeHtmlEntities(th.snippet || last.snippet || ''),
                        unread: isUnread,
                        starred: isStarred,
                        msgCount: msgs.length,
                        labelIds: Array.from(new Set(msgs.flatMap(m => Array.isArray(m.labelIds) ? m.labelIds : []))),
                        hasAttachments: msgs.some(m => hasAnyAttachmentInParts(m.payload)),
                        attachmentTypes: getAttachmentTypesSummary(msgs)
                    };
                }));

                const prevSig = currentMailThreads.map(t => `${t.id}:${t.historyId}:${t.unread}:${t.starred}:${t.msgCount}`).join('|');
                const nextSig = detailed.map(t => `${t.id}:${t.historyId}:${t.unread}:${t.starred}:${t.msgCount}`).join('|');

                currentMailThreads = detailed;
                if (!silent || prevSig !== nextSig || listEl.children.length === 0) {
                    renderMailThreadsList();
                }
                if (showFeedback) showToast('Bandeja actualizada');
            } catch (err) {
                if (err.message === 'AUTH_REQUIRED') {
                    updateMailConnectionUI(false);
                } else if (!silent) {
                    listEl.innerHTML = `<div class="p-6 text-center text-xs text-red-500">Error al cargar correos: ${escapeHtml(err.message)}</div>`;
                }
            } finally {
                isMailSyncInProgress = false;
                if (refreshBtn && !silent) refreshBtn.disabled = false;
            }
        }

        function renderMailThreadsList() {
            const listEl = document.getElementById('mailThreadsList');
            if (currentMailThreads.length === 0) {
                listEl.innerHTML = '<div class="p-8 text-center text-xs text-gray-400">No hay correos en esta carpeta.</div>';
                return;
            }

            currentMailThreads.forEach(t => {
                if (t.from) cacheEmailAddressesFromRaw(t.from);
                if (t.to) cacheEmailAddressesFromRaw(t.to);
            });
            const sortedThreads = getSortedMailThreads(currentMailThreads);
            listEl.innerHTML = sortedThreads.map(t => {
                const isSelected = activeMailThreadData && activeMailThreadData.id === t.id;
                const isSentOrDraft = (currentMailFolder === 'sent' || currentMailFolder === 'drafts');
                const party = isSentOrDraft
                    ? `Para: ${extractSenderDisplay(t.to) || '(Borrador sin destinatario)'}`
                    : extractSenderDisplay(t.from);
                const repliedBadge = (!isSentOrDraft && t.lastIsSentByMe)
                    ? `<span class="inline-flex items-center gap-0.5 ml-1.5 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[9px] font-bold flex-shrink-0" title="Tu último mensaje en este hilo fue una respuesta enviada"><i class="fa-solid fa-reply text-[8px]"></i> Respondido</span>`
                    : '';
                return `
                    <div onclick="openMailThread('${escapeJs(t.id)}')" class="p-3.5 cursor-pointer transition hover:bg-blue-50/60 dark:hover:bg-gray-700/50 ${isSelected ? 'bg-blue-50 dark:bg-brand-900/30 border-l-4 border-brand-600' : ''} ${t.unread ? 'bg-white dark:bg-gray-800' : 'bg-gray-50/40 dark:bg-gray-800/60'}">
                        <div class="flex items-center justify-between gap-2 text-xs">
                            <span class="truncate flex items-center ${t.unread ? 'font-black text-gray-900 dark:text-white' : 'font-semibold text-gray-700 dark:text-gray-300'}">
                                <input type="checkbox" ${selectedMailThreadIds.has(t.id) ? 'checked' : ''} onclick="event.stopPropagation(); toggleSelectMailThread('${escapeJs(t.id)}', this.checked)" class="mr-2 rounded border-gray-300 text-brand-600 focus:ring-brand-500 cursor-pointer flex-shrink-0">
                                ${t.unread ? '<span class="inline-block w-2 h-2 rounded-full bg-brand-600 mr-1.5"></span>' : ''}<span class="truncate">${escapeHtml(party)}</span>${repliedBadge}
                                ${t.msgCount > 1 ? `<span class="text-[10px] text-gray-400 font-normal ml-1">(${t.msgCount})</span>` : ''}
                            </span>
                            <div class="flex items-center gap-1.5 flex-shrink-0 text-[11px] text-gray-400">
                                <button type="button" onclick="event.stopPropagation(); toggleStarThreadFromList('${escapeJs(t.id)}', ${!t.starred})" class="hover:text-amber-500 transition" title="${t.starred ? 'Quitar de destacados' : 'Destacar'}">
                                    <i class="${t.starred ? 'fa-solid fa-star text-amber-500' : 'fa-regular fa-star text-gray-300 dark:text-gray-600'}"></i>
                                </button>
                                ${renderThreadAttachmentTypeIcons(t)}
                                <span>${formatMailShortDate(t.date)}</span>
                            </div>
                        </div>
                        <div class="text-xs truncate mt-0.5 ${t.unread ? 'font-bold text-gray-800 dark:text-gray-100' : 'text-gray-600 dark:text-gray-300'}">
                            ${escapeHtml(t.subject)}
                        </div>
                        <div class="flex items-center justify-between gap-2 mt-0.5">
                            <div class="text-[11px] text-gray-400 truncate flex-1">${escapeHtml(t.snippet)}</div>
                            ${renderThreadLabelDots(t)}
                        </div>
                    </div>
                `;
            }).join('');
            updateMailBulkActionsUI();
        }

        function updateViewerFolderActionButtons(isStarred) {
            const starIcon = document.getElementById('iconStarMailThread');
            if (starIcon) {
                starIcon.className = isStarred ? 'fa-solid fa-star text-amber-500 text-sm' : 'fa-regular fa-star text-sm';
            }
            const btnRestore = document.getElementById('btnRestoreMailThread');
            const btnSpam = document.getElementById('btnSpamMailThread');
            const isTrashOrSpam = currentMailFolder === 'trash' || currentMailFolder === 'spam';
            if (btnRestore) btnRestore.classList.toggle('hidden', !isTrashOrSpam);
            if (btnSpam) btnSpam.classList.toggle('hidden', currentMailFolder === 'spam');
        }

        async function openMailThread(threadId) {
            const emptyState = document.getElementById('mailThreadEmptyState');
            const viewer = document.getElementById('mailThreadViewer');
            const msgContainer = document.getElementById('mailMessagesContainer');

            emptyState.classList.add('hidden');
            viewer.classList.remove('hidden');
            if (window.innerWidth < 1024) {
                viewer.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
            msgContainer.innerHTML = '<div class="p-8 text-center text-xs text-gray-400"><i class="fa-solid fa-spinner fa-spin text-brand-600 mr-1.5"></i> Cargando conversación...</div>';

            try {
                let th = mailThreadCache.get(threadId);
                if (!th) {
                    th = await gmailApiFetch(`/threads/${threadId}?format=full`, { _userInitiated: true });
                    mailThreadCache.set(threadId, th);
                }

                await gmailApiFetch(`/threads/${threadId}/modify`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ removeLabelIds: ['UNREAD'] })
                }).catch(() => {});

                const allThreadLabelIds = Array.from(new Set((th.messages || []).flatMap(m => Array.isArray(m.labelIds) ? m.labelIds : [])));
                const isStarred = allThreadLabelIds.includes('STARRED');

                const parsedMessages = (th.messages || []).map(m => {
                    const headers = m.payload?.headers || [];
                    const parsedBody = extractMessageBodiesAndAttachments(m.payload);
                    let plainText = parsedBody.plain;
                    if (!plainText && parsedBody.html) {
                        plainText = stripHtmlSafely(parsedBody.html);
                    }
                    return {
                        id: m.id,
                        messageIdHeader: getHeaderVal(headers, 'Message-ID'),
                        from: getHeaderVal(headers, 'From'),
                        to: getHeaderVal(headers, 'To'),
                        cc: getHeaderVal(headers, 'Cc'),
                        date: getHeaderVal(headers, 'Date') || (m.internalDate ? new Date(parseInt(m.internalDate, 10)).toISOString() : ''),
                        subject: getHeaderVal(headers, 'Subject') || '(Sin asunto)',
                        bodyPlain: plainText,
                        bodyHtml: parsedBody.html || '',
                        attachments: parsedBody.attachments
                    };
                });

                activeMailThreadData = { id: th.id, starred: isStarred, labelIds: allThreadLabelIds, messages: parsedMessages };
                updateViewerFolderActionButtons(isStarred);
                renderActiveThreadLabelBadges();

                currentMailThreads = currentMailThreads.map(t => t.id === threadId ? { ...t, unread: false, starred: isStarred } : t);
                renderMailThreadsList();
                refreshHomeMailBadge();

                const first = parsedMessages[0] || {};
                document.getElementById('mailViewSubject').innerText = first.subject || '(Sin asunto)';
                document.getElementById('mailViewMeta').innerText = `${parsedMessages.length} mensaje(s) en la conversación`;

                renderActiveMailThreadMessages();
            } catch (err) {
                msgContainer.innerHTML = `<div class="p-6 text-center text-xs text-red-500">Error al abrir correo: ${escapeHtml(err.message)}</div>`;
            }
        }

        function updateMailThreadOrderButtonUI() {
            const labelEl = document.getElementById('labelToggleMailThreadOrder');
            if (labelEl) {
                labelEl.textContent = mailThreadNewestFirst ? 'Más recientes primero ⇅' : 'Más antiguos primero ⇅';
            }
        }

        function toggleMailThreadOrder() {
            mailThreadNewestFirst = !mailThreadNewestFirst;
            updateMailThreadOrderButtonUI();
            renderActiveMailThreadMessages();
        }

        function renderActiveMailThreadMessages() {
            const msgContainer = document.getElementById('mailMessagesContainer');
            if (!msgContainer || !activeMailThreadData || !Array.isArray(activeMailThreadData.messages)) return;

            updateMailThreadOrderButtonUI();

            const rawMsgs = activeMailThreadData.messages;
            const latestMsgId = rawMsgs.length > 0 ? rawMsgs[rawMsgs.length - 1].id : null;
            const orderedMsgs = mailThreadNewestFirst ? [...rawMsgs].reverse() : [...rawMsgs];

            msgContainer.innerHTML = orderedMsgs.map(m => {
                const isLatest = m.id === latestMsgId && rawMsgs.length > 0;
                const dObj = new Date(m.date);
                const dateFormatted = !isNaN(dObj.getTime()) ? dObj.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : m.date;
                const attHtml = (m.attachments && m.attachments.length > 0) ? `
                    <div class="mt-3 pt-2.5 border-t border-gray-100 dark:border-gray-700 space-y-1.5">
                        ${(() => {
                            const pdfAtts = m.attachments.filter(a => (a.mimeType && a.mimeType.toLowerCase().includes('pdf')) || (a.name && a.name.toLowerCase().endsWith('.pdf')));
                            return `
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <div class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Archivos adjuntos (${m.attachments.length}):</div>
                                ${pdfAtts.length > 1 ? `
                                <button type="button" onclick="routeAllMessagePdfsToAlbaran('${escapeJs(m.id)}')" class="px-2.5 py-1 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold text-[11px] shadow-xs transition flex items-center gap-1.5" title="Abre Convertir a Albarán en una pestaña nueva con todos los PDFs de este mensaje a la vez">
                                    <i class="fa-solid fa-layer-group"></i>
                                    <span>Pasar TODOS los PDFs a Albarán (${pdfAtts.length})</span>
                                </button>` : ''}
                            </div>
                            `;
                        })()}
                        <div class="flex flex-col gap-1.5">
                            ${m.attachments.map(a => {
                                const isPdf = (a.mimeType && a.mimeType.toLowerCase().includes('pdf')) || (a.name && a.name.toLowerCase().endsWith('.pdf'));
                                return `
                                <div class="flex flex-wrap items-center justify-between gap-2 bg-gray-50 dark:bg-gray-700/50 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-[11px]">
                                    <button type="button" onclick="downloadMailAttachment('${escapeJs(m.id)}', '${escapeJs(a.attachmentId)}', '${escapeJs(a.name)}', '${escapeJs(a.mimeType)}')" class="font-semibold text-gray-800 dark:text-gray-200 hover:text-brand-600 flex items-center gap-1.5 min-w-0">
                                        <i class="fa-solid ${isPdf ? 'fa-file-pdf text-red-500' : 'fa-file-arrow-down text-brand-600'}"></i>
                                        <span class="truncate max-w-[200px]">${escapeHtml(a.name)}</span>
                                        <span class="text-[10px] text-gray-400">(${formatFileSize(a.size || 0)})</span>
                                    </button>
                                    ${isPdf ? `
                                    <div class="flex flex-wrap items-center gap-1">
                                        <button type="button" onclick="routeMailPdfAttachment('${escapeJs(m.id)}', '${escapeJs(a.attachmentId)}', '${escapeJs(a.name)}', 'albaran')" class="px-2 py-0.5 bg-brand-50 hover:bg-brand-600 text-brand-700 hover:text-white dark:bg-brand-900/40 dark:text-brand-300 border border-brand-200 dark:border-brand-700 rounded font-bold text-[10px] transition" title="Abrir Convertir a Albarán en otra pestaña sin perder este correo">
                                            <i class="fa-solid fa-file-invoice mr-0.5"></i> A Albarán <i class="fa-solid fa-arrow-up-right-from-square text-[8px] ml-0.5 opacity-75"></i>
                                        </button>
                                        <button type="button" onclick="routeMailPdfAttachment('${escapeJs(m.id)}', '${escapeJs(a.attachmentId)}', '${escapeJs(a.name)}', 'arbor')" class="px-2 py-0.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700 rounded font-bold text-[10px] transition" title="Crear Parte de Reparación ArborSystems desde este PDF">
                                            <i class="fa-solid fa-syringe mr-0.5"></i> A ArborSystems
                                        </button>
                                        <button type="button" onclick="routeMailPdfAttachment('${escapeJs(m.id)}', '${escapeJs(a.attachmentId)}', '${escapeJs(a.name)}', 'editpdf')" class="px-2 py-0.5 bg-purple-50 hover:bg-purple-600 text-purple-700 hover:text-white dark:bg-purple-900/40 dark:text-purple-300 border border-purple-200 dark:border-purple-700 rounded font-bold text-[10px] transition" title="Abrir este PDF en el Editor Visual">
                                            <i class="fa-solid fa-pen-to-square mr-0.5"></i> Editar PDF
                                        </button>
                                    </div>
                                    ` : ''}
                                </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                ` : '';

                return `
                    <div class="bg-white dark:bg-gray-800 p-4 rounded-xl border ${isLatest ? 'border-brand-300 dark:border-brand-700 ring-1 ring-brand-500/15' : 'border-gray-200 dark:border-gray-700'} shadow-2xs space-y-2">
                        <div class="flex flex-wrap justify-between items-start gap-2 border-b border-gray-100 dark:border-gray-700 pb-2 text-xs">
                            <div>
                                <div class="flex flex-wrap items-center gap-2">
                                    <span class="font-bold text-gray-900 dark:text-white">${escapeHtml(m.from)}</span>
                                    ${isLatest ? '<span class="px-2 py-0.5 rounded-full bg-brand-100 dark:bg-brand-900/50 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700 text-[10px] font-bold">Último mensaje</span>' : ''}
                                </div>
                                <div class="text-[11px] text-gray-400">Para: ${escapeHtml(m.to)}${m.cc ? ' · CC: ' + escapeHtml(m.cc) : ''}</div>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5">
                                <button type="button" onclick="saveMailSenderToContacts('${escapeJs(m.id)}')" class="px-2 py-1 bg-gray-100 hover:bg-emerald-50 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:text-emerald-700 rounded-lg text-[10px] font-bold transition flex items-center gap-1" title="Guardar remitente en la Agenda de Contactos">
                                    <i class="fa-solid fa-user-plus text-emerald-600"></i> Guardar contacto
                                </button>
                                <button type="button" onclick="openSaveMailToProjectModal('${escapeJs(m.id)}')" class="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 rounded-lg text-[10px] font-bold transition flex items-center gap-1" title="Guardar este mensaje y sus adjuntos en un Proyecto">
                                    <i class="fa-solid fa-diagram-project text-indigo-600"></i> A Proyecto
                                </button>
                                <button type="button" onclick="createNoteFromMailMessage('${escapeJs(m.id)}')" class="px-2 py-1 bg-gray-100 hover:bg-amber-50 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:text-amber-700 rounded-lg text-[10px] font-bold transition flex items-center gap-1" title="Crear Nota o Recordatorio en el Calendario desde este mensaje">
                                    <i class="fa-solid fa-calendar-plus text-amber-600"></i> Crear aviso
                                </button>
                                <span class="text-[11px] text-gray-400 ml-1">${escapeHtml(dateFormatted)}</span>
                            </div>
                        </div>
                        ${renderSandboxedMailBody(m)}
                        ${attHtml}
                    </div>
                `;
            }).join('');
            msgContainer.scrollTop = 0;
        }

        async function downloadMailAttachment(msgId, attachmentId, fileName, mimeType) {
            showToast(`Descargando ${fileName}...`);
            try {
                const data = await gmailApiFetch(`/messages/${msgId}/attachments/${encodeURIComponent(attachmentId)}`);
                let b64 = (data.data || '').replace(/-/g, '+').replace(/_/g, '/');
                while (b64.length % 4) b64 += '=';
                const byteChars = atob(b64);
                const byteNums = new Array(byteChars.length);
                for (let i = 0; i < byteChars.length; i++) byteNums[i] = byteChars.charCodeAt(i);
                const blob = new Blob([new Uint8Array(byteNums)], { type: mimeType || 'application/octet-stream' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            } catch (err) {
                showToast('Error al descargar adjunto');
            }
        }

        async function toggleStarThreadFromList(threadId, makeStarred) {
            try {
                await gmailApiFetch(`/threads/${threadId}/modify`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(makeStarred ? { addLabelIds: ['STARRED'] } : { removeLabelIds: ['STARRED'] })
                });
                currentMailThreads = currentMailThreads.map(t => t.id === threadId ? { ...t, starred: makeStarred } : t);
                if (activeMailThreadData && activeMailThreadData.id === threadId) {
                    activeMailThreadData.starred = makeStarred;
                    updateViewerFolderActionButtons(makeStarred);
                }
                renderMailThreadsList();
                showToast(makeStarred ? 'Marcado como destacado' : 'Estrella quitada');
            } catch (err) {
                showToast('Error al actualizar destacado');
            }
        }

        async function toggleStarCurrentMailThread() {
            if (!activeMailThreadData) return;
            await toggleStarThreadFromList(activeMailThreadData.id, !activeMailThreadData.starred);
        }

        async function markCurrentMailThreadUnread() {
            if (!activeMailThreadData) return;
            try {
                await gmailApiFetch(`/threads/${activeMailThreadData.id}/modify`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ addLabelIds: ['UNREAD'] })
                });
                currentMailThreads = currentMailThreads.map(t => t.id === activeMailThreadData.id ? { ...t, unread: true } : t);
                renderMailThreadsList();
                refreshHomeMailBadge();
                showToast('Marcado como no leído');
            } catch (err) {
                showToast('Error al marcar como no leído');
            }
        }

        async function markCurrentMailThreadSpam() {
            if (!activeMailThreadData) return;
            if (!confirm('¿Marcar esta conversación como Spam?')) return;
            try {
                await gmailApiFetch(`/threads/${activeMailThreadData.id}/modify`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ addLabelIds: ['SPAM'], removeLabelIds: ['INBOX'] })
                });
                showToast('Movido a Spam');
                activeMailThreadData = null;
                document.getElementById('mailThreadViewer').classList.add('hidden');
                document.getElementById('mailThreadEmptyState').classList.remove('hidden');
                loadMailThreads(false);
            } catch (err) {
                showToast('Error al mover a Spam');
            }
        }

        async function restoreCurrentMailThread() {
            if (!activeMailThreadData) return;
            try {
                await gmailApiFetch(`/threads/${activeMailThreadData.id}/modify`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ addLabelIds: ['INBOX'], removeLabelIds: ['TRASH', 'SPAM'] })
                });
                showToast('Conversación restaurada a Recibidos');
                activeMailThreadData = null;
                document.getElementById('mailThreadViewer').classList.add('hidden');
                document.getElementById('mailThreadEmptyState').classList.remove('hidden');
                loadMailThreads(false);
            } catch (err) {
                showToast('Error al restaurar conversación');
            }
        }

        async function trashCurrentMailThread() {
            if (!activeMailThreadData) return;
            if (currentMailFolder === 'trash') {
                if (!confirm('Esta conversación ya está en la Papelera. ¿Eliminarla DEFINITIVAMENTE? Esta acción no se puede deshacer.')) return;
                try {
                    await gmailApiFetch(`/threads/${activeMailThreadData.id}`, { method: 'DELETE' });
                    showToast('Conversación eliminada definitivamente');
                    activeMailThreadData = null;
                    document.getElementById('mailThreadViewer').classList.add('hidden');
                    document.getElementById('mailThreadEmptyState').classList.remove('hidden');
                    loadMailThreads(false);
                } catch (err) {
                    showToast('Error al eliminar definitivamente');
                }
                return;
            }
            if (!confirm('¿Mover esta conversación a la papelera de Google Workspace?')) return;
            try {
                await gmailApiFetch(`/threads/${activeMailThreadData.id}/trash`, { method: 'POST' });
                showToast('Conversación movida a la papelera');
                activeMailThreadData = null;
                document.getElementById('mailThreadViewer').classList.add('hidden');
                document.getElementById('mailThreadEmptyState').classList.remove('hidden');
                loadMailThreads(false);
            } catch (err) {
                showToast('Error al mover a la papelera');
            }
        }

        function extractEmailAddressOnly(rawStr) {
            if (!rawStr) return '';
            const m = rawStr.match(/<([^>]+)>/);
            return m ? m[1].trim() : rawStr.trim();
        }

        function renderActiveThreadLabelBadges() {
            const box = document.getElementById('mailViewLabelsBadges');
            if (!box || !activeMailThreadData) return;
            const userIds = (activeMailThreadData.labelIds || []).filter(id => gmailUserLabelsList.some(l => l.id === id));
            if (userIds.length === 0) {
                box.innerHTML = '';
                return;
            }
            box.innerHTML = userIds.map(id => {
                const lbl = gmailUserLabelsList.find(l => l.id === id);
                if (!lbl) return '';
                const cMap = getMailLabelColorsMap();
                const col = cMap[id] || '#2563eb';
                return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-2xs" style="background-color: ${escapeHtml(col)};">
                    <i class="fa-solid fa-tag text-[9px] opacity-85"></i>
                    <span>${escapeHtml(lbl.name)}</span>
                    <button type="button" onclick="removeLabelFromCurrentThread('${escapeJs(id)}')" class="hover:opacity-75 ml-0.5 font-black" title="Quitar etiqueta">&times;</button>
                </span>`;
            }).join('');
        }

        async function applyOrToggleLabelOnCurrentThread(labelId) {
            if (!activeMailThreadData || !labelId) return;
            const hasLabel = (activeMailThreadData.labelIds || []).includes(labelId);
            try {
                await gmailApiFetch(`/threads/${activeMailThreadData.id}/modify`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(hasLabel ? { removeLabelIds: [labelId] } : { addLabelIds: [labelId] })
                });
                if (hasLabel) {
                    activeMailThreadData.labelIds = activeMailThreadData.labelIds.filter(x => x !== labelId);
                    showToast('Etiqueta quitada');
                } else {
                    activeMailThreadData.labelIds.push(labelId);
                    showToast('Etiqueta aplicada');
                }
                renderActiveThreadLabelBadges();
            } catch (err) {
                showToast('Error al actualizar etiqueta');
            }
        }

        async function removeLabelFromCurrentThread(labelId) {
            const lbl = gmailUserLabelsList.find(l => l.id === labelId);
            if (!confirm(`¿Quitar la etiqueta "${lbl ? lbl.name : 'seleccionada'}" de esta conversación?`)) return;
            await applyOrToggleLabelOnCurrentThread(labelId);
        }

        async function archiveCurrentMailThread() {
            if (!activeMailThreadData) return;
            try {
                await gmailApiFetch(`/threads/${activeMailThreadData.id}/modify`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ removeLabelIds: ['INBOX'] })
                });
                showToast('Conversación archivada (disponible en "Todos")');
                activeMailThreadData = null;
                document.getElementById('mailThreadViewer').classList.add('hidden');
                document.getElementById('mailThreadEmptyState').classList.remove('hidden');
                loadMailThreads(false);
            } catch (err) {
                showToast('Error al archivar conversación');
            }
        }

        function searchByCurrentMailSender() {
            if (!activeMailThreadData || !activeMailThreadData.messages || activeMailThreadData.messages.length === 0) return;
            const firstMsg = activeMailThreadData.messages[0];
            const senderEmail = extractEmailAddressOnly(firstMsg.from);
            if (!senderEmail) return;
            const q = `from:${senderEmail}`;
            document.getElementById('mailSearchInput').value = q;
            currentMailQuery = q;
            document.getElementById('mailListHeaderTitle').innerText = `De: ${senderEmail}`;
            loadMailThreads(false);
        }

        function searchByCurrentMailSubject() {
            if (!activeMailThreadData || !activeMailThreadData.messages || activeMailThreadData.messages.length === 0) return;
            const rawSubj = (activeMailThreadData.messages[0].subject || '').replace(/^(re|rv|fwd):\s*/i, '').trim();
            if (!rawSubj) return;
            const q = `subject:"${rawSubj}"`;
            document.getElementById('mailSearchInput').value = q;
            currentMailQuery = q;
            document.getElementById('mailListHeaderTitle').innerText = `Asunto: ${rawSubj}`;
            loadMailThreads(false);
        }

        function exportCurrentMailThreadToPdf() {
            if (!activeMailThreadData || !activeMailThreadData.messages || activeMailThreadData.messages.length === 0) return;
            const first = activeMailThreadData.messages[0];
            const subj = first.subject || 'Correo_Solivent';
            const printWin = window.open('', '_blank', 'width=850,height=750');
            if (!printWin) {
                showToast('Permite ventanas emergentes para guardar como PDF');
                return;
            }
            printWin.opener = null;
            const msgsHtml = activeMailThreadData.messages.map(m => `
                <div style="border:1px solid #cbd5e1; border-radius:8px; padding:14px; margin-bottom:14px; page-break-inside:avoid;">
                    <div style="border-bottom:1px solid #e2e8f0; padding-bottom:8px; margin-bottom:10px; font-size:12px;">
                        <div><strong>De:</strong> ${escapeHtml(m.from)}</div>
                        <div><strong>Para:</strong> ${escapeHtml(m.to)}${m.cc ? ' &nbsp;|&nbsp; <strong>CC:</strong> ' + escapeHtml(m.cc) : ''}</div>
                        <div><strong>Fecha:</strong> ${escapeHtml(m.date)}</div>
                    </div>
                    <div style="font-size:13px; line-height:1.5; white-space:pre-wrap; font-family:Arial,sans-serif;">${escapeHtml(m.bodyPlain || '')}</div>
                </div>
            `).join('');

            printWin.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(subj)}</title></head><body style="font-family:Arial,sans-serif; color:#0f172a; padding:24px;">
                <div style="border-bottom:2px solid #1e3a8a; padding-bottom:10px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <div style="font-size:11px; color:#64748b; text-transform:uppercase; font-weight:bold;">Sol i Vent Paisajes S.L. · Correo Corporativo</div>
                        <h2 style="margin:4px 0 0 0; font-size:18px; color:#1e3a8a;">${escapeHtml(subj)}</h2>
                    </div>
                </div>
                ${msgsHtml}
                <script>window.onload = function(){ window.print(); };<\/script>
            </body></html>`);
            printWin.document.close();
        }

        function extractAllEmailAddresses(rawListStr) {
            if (!rawListStr) return [];
            return rawListStr.split(',').map(part => extractEmailAddressOnly(part)).filter(Boolean);
        }

        function replyCurrentMailThread(replyAll = false) {
            if (!activeMailThreadData || !activeMailThreadData.messages || activeMailThreadData.messages.length === 0) return;
            const lastMsg = activeMailThreadData.messages[activeMailThreadData.messages.length - 1];
            const replyTo = extractEmailAddressOnly(lastMsg.from);
            const subj = lastMsg.subject && /^re:/i.test(lastMsg.subject) ? lastMsg.subject : `Re: ${lastMsg.subject || ''}`;

            let ccList = '';
            if (replyAll) {
                const selfLower = (currentConnectedMailAddress || 'asesor@solivent.eu').toLowerCase();
                const primaryLower = replyTo.toLowerCase();
                const allRecipients = [
                    ...extractAllEmailAddresses(lastMsg.to),
                    ...extractAllEmailAddresses(lastMsg.cc)
                ];
                const uniqueCc = Array.from(new Set(allRecipients.filter(addr => {
                    const low = addr.toLowerCase();
                    return low !== selfLower && low !== primaryLower;
                })));
                ccList = uniqueCc.join(', ');
            }

            openSuiteMailCompose({
                threadId: activeMailThreadData.id,
                inReplyTo: lastMsg.messageIdHeader || '',
                to: replyTo,
                cc: ccList,
                subject: subj,
                body: `\n\n--- El ${lastMsg.date} ${lastMsg.from} escribió: ---\n${lastMsg.bodyPlain || ''}`
            });
        }

        function forwardCurrentMailThread() {
            if (!activeMailThreadData || !activeMailThreadData.messages || activeMailThreadData.messages.length === 0) return;
            const lastMsg = activeMailThreadData.messages[activeMailThreadData.messages.length - 1];
            const subj = lastMsg.subject && /^fwd:|^rv:/i.test(lastMsg.subject) ? lastMsg.subject : `Rv: ${lastMsg.subject || ''}`;
            openSuiteMailCompose({
                to: '',
                subject: subj,
                body: `\n\n---------- Mensaje reenviado ----------\nDe: ${lastMsg.from}\nFecha: ${lastMsg.date}\nAsunto: ${lastMsg.subject}\n\n${lastMsg.bodyPlain || ''}`
            });
        }

        let activeComposeInReplyTo = '';

        // --- REDACTOR DE CORREO E INTEGRACIÓN CON MENSAJES RÁPIDOS Y ALBARANES ---
        function openSuiteMailCompose(prefill = {}) {
            if (!gmailAccessToken || Date.now() >= gmailTokenExpiresAt) {
                connectGoogleMailOAuth(true, () => openSuiteMailCompose(prefill));
                return;
            }

            refreshContactsEmailDatalist();
            const tplSelect = document.getElementById('mailComposeQuickTplSelect');
            const templates = getQuickMessageTemplates();
            tplSelect.innerHTML = templates.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`).join('');

            activeComposeInReplyTo = prefill.inReplyTo || '';
            document.getElementById('mailComposeThreadId').value = prefill.threadId || '';
            document.getElementById('mailComposeModalTitle').innerText = prefill.threadId ? 'Responder Conversación' : 'Nuevo Correo Corporativo';
            document.getElementById('mailComposeTo').value = prefill.to || '';
            document.getElementById('mailComposeCc').value = prefill.cc || '';
            document.getElementById('mailComposeSubject').value = prefill.subject || '';
            document.getElementById('mailComposeBody').value = prefill.body || '';
            const editorEl = document.getElementById('mailComposeBodyEditor');
            if (editorEl) {
                if (prefill.htmlBody) {
                    editorEl.innerHTML = prefill.htmlBody;
                } else {
                    editorEl.innerHTML = plainTextToSimpleHtml(prefill.body || '');
                }
            }

            mailComposeAttachments = Array.isArray(prefill.attachments) ? [...prefill.attachments] : [];
            renderMailComposeAttachments();

            const sigEnabled = localStorage.getItem(MAIL_SIG_ENABLED_KEY) === '1';
            const sigHtml = (localStorage.getItem(MAIL_SIG_HTML_KEY) || '').trim();
            const sigPlain = (localStorage.getItem(MAIL_SIG_TEXT_KEY) || '').trim();
            if (sigEnabled && (sigHtml || sigPlain)) {
                const bodyEl = document.getElementById('mailComposeBody');
                const edEl = document.getElementById('mailComposeBodyEditor');
                if (bodyEl && sigPlain && !bodyEl.value.includes(sigPlain)) {
                    bodyEl.value = (bodyEl.value ? bodyEl.value + '\n\n--\n' : '\n\n--\n') + sigPlain;
                }
                if (edEl && !edEl.innerHTML.includes('data-solivent-sig="1"')) {
                    const renderedSig = sigHtml || plainTextToSimpleHtml(sigPlain);
                    edEl.innerHTML = (edEl.innerHTML || '') + '<br><br><div data-solivent-sig="1" style="border-top:1px solid #e2e8f0;padding-top:8px;margin-top:8px;">' + renderedSig + '</div>';
                }
            }
            document.getElementById('mailComposeModal').classList.remove('hidden');
        }

        function closeSuiteMailCompose(force = false) {
            const modal = document.getElementById('mailComposeModal');
            if (!modal || modal.classList.contains('hidden')) return;
            if (!force) {
                const ed = document.getElementById('mailComposeBodyEditor');
                if (ed) syncMailComposeEditorToTextarea();
                const bodyTxt = (document.getElementById('mailComposeBody')?.value || '').trim();
                const subjTxt = (document.getElementById('mailComposeSubject')?.value || '').trim();
                const hasAtts = typeof mailComposeAttachments !== 'undefined' && Array.isArray(mailComposeAttachments) && mailComposeAttachments.length > 0;
                if (bodyTxt || subjTxt || hasAtts) {
                    if (!confirm('¿Cerrar el correo sin enviar?\n\nSe perderán los cambios que no hayas guardado como borrador.')) {
                        return;
                    }
                }
            }
            modal.classList.add('hidden');
        }

        function applyQuickTemplateToCompose() {
            const tplId = document.getElementById('mailComposeQuickTplSelect').value;
            const tpl = getQuickMessageTemplates().find(t => t.id === tplId);
            if (!tpl) return;
            const subjInput = document.getElementById('mailComposeSubject');
            const bodyInput = document.getElementById('mailComposeBody');
            if (!subjInput.value.trim()) {
                subjInput.value = tpl.subject || '';
            }
            bodyInput.value = tpl.body + (bodyInput.value ? '\n\n' + bodyInput.value : '');
            const editorEl = document.getElementById('mailComposeBodyEditor');
            if (editorEl) {
                editorEl.innerHTML = plainTextToSimpleHtml(tpl.body) + (editorEl.innerHTML ? '<br><br>' + editorEl.innerHTML : '');
            }
            showToast('Plantilla insertada');
        }

        function estimateBase64Bytes(b64) {
            if (!b64) return 0;
            const len = b64.length;
            const pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
            return Math.max(0, Math.floor((len * 3) / 4) - pad);
        }

        function getComposeAttIconClass(att) {
            const name = String(att?.name || '').toLowerCase();
            const mime = String(att?.mimeType || '').toLowerCase();
            if (mime.includes('pdf') || name.endsWith('.pdf')) return 'fa-solid fa-file-pdf text-red-500';
            if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/.test(name)) return 'fa-solid fa-file-image text-purple-500';
            return 'fa-solid fa-paperclip text-brand-600';
        }

        function renderMailComposeAttachments() {
            const container = document.getElementById('mailComposeAttachmentsList');
            const totalEl = document.getElementById('mailComposeAttachmentsTotalSize');
            if (mailComposeAttachments.length === 0) {
                container.innerHTML = 'Sin archivos adjuntos.';
                if (totalEl) {
                    totalEl.classList.add('hidden');
                    totalEl.innerHTML = '';
                }
                return;
            }
            let totalBytes = 0;
            container.innerHTML = mailComposeAttachments.map((att, idx) => {
                const sz = att.size || estimateBase64Bytes(att.base64);
                totalBytes += sz;
                return `
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-800 dark:text-gray-200 font-semibold">
                    <i class="${getComposeAttIconClass(att)}"></i>
                    <span class="truncate max-w-[160px]" title="${escapeHtml(att.name)}">${escapeHtml(att.name)}</span>
                    <span class="text-[10px] font-normal text-gray-400">(${formatFileSize(sz)})</span>
                    <button type="button" onclick="removeMailComposeAttachment(${idx})" class="text-red-500 hover:text-red-700 ml-0.5"><i class="fa-solid fa-xmark"></i></button>
                </span>`;
            }).join('');
            if (totalEl) {
                const limitBytes = 25 * 1024 * 1024;
                const over = totalBytes > limitBytes;
                const warn = !over && totalBytes > 18 * 1024 * 1024;
                totalEl.classList.remove('hidden');
                totalEl.innerHTML = `
                    <span class="${over ? 'text-red-600 dark:text-red-400 font-bold' : (warn ? 'text-amber-600 dark:text-amber-400' : 'text-gray-500 dark:text-gray-400')}">
                        <i class="fa-solid ${over ? 'fa-triangle-exclamation' : 'fa-database'} mr-1"></i>
                        Total adjuntos: <strong>${formatFileSize(totalBytes)}</strong> / 25 MB
                        ${over ? ' — ¡Supera el límite de Gmail!' : ''}
                    </span>
                    <span class="text-[10px] text-gray-400">${mailComposeAttachments.length} archivo(s)</span>
                `;
            }
        }

        function removeMailComposeAttachment(idx) {
            const att = mailComposeAttachments[idx];
            if (!att) return;
            if (!confirm(`¿Quitar el archivo adjunto "${att.name || 'seleccionado'}" del correo?`)) return;
            mailComposeAttachments.splice(idx, 1);
            renderMailComposeAttachments();
        }

        function arrayBufferToBase64(buffer) {
            let binary = '';
            const bytes = new Uint8Array(buffer);
            const chunkSize = 0x8000;
            for (let i = 0; i < bytes.length; i += chunkSize) {
                binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
            }
            return btoa(binary);
        }

        function utf8StringToBase64Url(str) {
            const bytes = new TextEncoder().encode(str);
            let binary = '';
            const chunkSize = 0x8000;
            for (let i = 0; i < bytes.length; i += chunkSize) {
                binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
            }
            return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        }

        function encodeMimeSubjectUtf8(str) {
            if (!/[^\x20-\x7E]/.test(str)) return str;
            const bytes = new TextEncoder().encode(str);
            let bin = '';
            for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
            return `=?UTF-8?B?${btoa(bin)}?=`;
        }

        function buildRawMimeMessage({ to, cc, subject, plainBody, htmlBody, inReplyTo, attachments }) {
            const boundary = "----=_Part_Solivent_" + Math.random().toString(36).slice(2);
            const altBoundary = "----=_Alt_Solivent_" + Math.random().toString(36).slice(2);
            const headers = [
                `To: ${to}`,
                cc ? `Cc: ${cc}` : null,
                `Subject: ${encodeMimeSubjectUtf8(subject)}`,
                inReplyTo ? `In-Reply-To: ${inReplyTo}` : null,
                inReplyTo ? `References: ${inReplyTo}` : null,
                `MIME-Version: 1.0`
            ].filter(Boolean);

            const hasHtml = Boolean(htmlBody && String(htmlBody).trim());
            const buildBodyAlternative = () => {
                if (!hasHtml) {
                    return [
                        `Content-Type: text/plain; charset="UTF-8"`,
                        `Content-Transfer-Encoding: 8bit`,
                        ``,
                        plainBody
                    ];
                }
                const wrappedHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body style="font-family: Arial, Helvetica, sans-serif; font-size: 13px; line-height: 1.5; color: #1f2937;">${htmlBody}</body></html>`;
                return [
                    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
                    ``,
                    `--${altBoundary}`,
                    `Content-Type: text/plain; charset="UTF-8"`,
                    `Content-Transfer-Encoding: 8bit`,
                    ``,
                    plainBody,
                    `--${altBoundary}`,
                    `Content-Type: text/html; charset="UTF-8"`,
                    `Content-Transfer-Encoding: 8bit`,
                    ``,
                    wrappedHtml,
                    `--${altBoundary}--`
                ];
            };

            if (!attachments || attachments.length === 0) {
                return headers.join('\r\n') + '\r\n' + buildBodyAlternative().join('\r\n');
            }

            headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
            let bodyParts = [
                `--${boundary}`,
                ...buildBodyAlternative()
            ];

            attachments.forEach(att => {
                const safeName = (att.name || 'adjunto.bin').replace(/"/g, '');
                const wrappedB64 = (att.base64 || '').replace(/(.{76})/g, '$1\r\n');
                bodyParts.push(
                    `--${boundary}`,
                    `Content-Type: ${att.mimeType || 'application/octet-stream'}; name="${safeName}"`,
                    `Content-Disposition: attachment; filename="${safeName}"`,
                    `Content-Transfer-Encoding: base64`,
                    ``,
                    wrappedB64
                );
            });

            bodyParts.push(`--${boundary}--`);
            return headers.join('\r\n') + '\r\n\r\n' + bodyParts.join('\r\n');
        }

        async function addFilesToMailCompose(rawFiles) {
            const files = Array.from(rawFiles || []).filter(f => f && f.size >= 0);
            if (files.length === 0) return;
            for (const f of files) {
                const buf = await f.arrayBuffer();
                mailComposeAttachments.push({
                    name: f.name,
                    mimeType: f.type || 'application/octet-stream',
                    base64: arrayBufferToBase64(buf)
                });
            }
            renderMailComposeAttachments();
            showToast(files.length === 1 ? `Archivo adjuntado: ${files[0].name}` : `${files.length} archivos adjuntados`);
        }

        async function handleMailComposeFilesSelected(e) {
            await addFilesToMailCompose(e.target.files);
            e.target.value = '';
        }

        (function initMailComposeDragAndDrop() {
            const dialog = document.getElementById('mailComposeDialog');
            const dropZone = document.getElementById('mailComposeDropZone');
            if (!dialog) return;

            let dragCounter = 0;

            const setHighlight = (active) => {
                if (active) {
                    dialog.classList.add('border-brand-500', 'ring-4', 'ring-brand-500/20');
                    if (dropZone) dropZone.classList.add('drag-over');
                } else {
                    dialog.classList.remove('border-brand-500', 'ring-4', 'ring-brand-500/20');
                    if (dropZone) dropZone.classList.remove('drag-over');
                }
            };

            dialog.addEventListener('dragenter', (e) => {
                if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
                e.preventDefault();
                e.stopPropagation();
                dragCounter++;
                e.dataTransfer.dropEffect = 'copy';
                setHighlight(true);
            });

            dialog.addEventListener('dragover', (e) => {
                if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = 'copy';
                setHighlight(true);
            });

            dialog.addEventListener('dragleave', (e) => {
                e.preventDefault();
                e.stopPropagation();
                dragCounter--;
                if (dragCounter <= 0) {
                    dragCounter = 0;
                    setHighlight(false);
                }
            });

            dialog.addEventListener('drop', async (e) => {
                e.preventDefault();
                e.stopPropagation();
                dragCounter = 0;
                setHighlight(false);

                let dropped = [];
                if (e.dataTransfer) {
                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        dropped = Array.from(e.dataTransfer.files);
                    } else if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
                        for (let i = 0; i < e.dataTransfer.items.length; i++) {
                            const item = e.dataTransfer.items[i];
                            if (item.kind === 'file') {
                                const f = item.getAsFile();
                                if (f) dropped.push(f);
                            }
                        }
                    }
                }
                if (dropped.length > 0) {
                    await addFilesToMailCompose(dropped);
                }
            });
        })();

        async function submitSuiteMailCompose(e) {
            e.preventDefault();
            const to = document.getElementById('mailComposeTo').value.trim();
            const cc = document.getElementById('mailComposeCc').value.trim();
            const subject = document.getElementById('mailComposeSubject').value.trim();
            const editorEl = document.getElementById('mailComposeBodyEditor');
            if (editorEl) syncMailComposeEditorToTextarea();
            const plainBody = document.getElementById('mailComposeBody').value;
            const htmlBody = editorEl ? editorEl.innerHTML.trim() : '';
            if (!plainBody.trim() && !htmlBody) {
                if (typeof showToast === 'function') showToast('Escribe un mensaje antes de enviar');
                return;
            }
            const threadId = document.getElementById('mailComposeThreadId').value.trim() || null;

            // Aviso si el correo no lleva asunto
            if (!subject.trim()) {
                const sendNoSubj = (typeof suiteConfirm === 'function')
                    ? await suiteConfirm('Este correo no tiene asunto.\n\n¿Quieres enviarlo de todas formas?', { title: '¿Enviar sin asunto?', okText: 'Enviar igual' })
                    : confirm('Este correo no tiene asunto. ¿Quieres enviarlo de todas formas?');
                if (!sendNoSubj) return;
            }

            // Aviso si el texto menciona "adjunto" pero no hay ningún archivo adjunto
            const mentionsAttachment = /\badjunt(o|os|a|as|amos|ando|ar)\b/i.test(`${subject} ${plainBody}`);
            if (mentionsAttachment && (!mailComposeAttachments || mailComposeAttachments.length === 0)) {
                const proceed = (typeof suiteConfirm === 'function')
                    ? await suiteConfirm('El mensaje menciona la palabra "adjunto", pero no lleva ningún archivo adjunto.\n\n¿Quieres enviarlo de todas formas?', { title: '¿Enviar sin adjuntos?', okText: 'Enviar igual' })
                    : confirm('El mensaje menciona "adjunto", pero no lleva ningún archivo adjunto. ¿Enviar igual?');
                if (!proceed) return;
            }

            const btn = document.getElementById('btnSendSuiteMail');
            const origHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Enviando...';

            try {
                const rawMime = buildRawMimeMessage({
                    to,
                    cc,
                    subject,
                    plainBody,
                    htmlBody,
                    inReplyTo: activeComposeInReplyTo,
                    attachments: mailComposeAttachments
                });
                const payload = { raw: utf8StringToBase64Url(rawMime) };
                if (threadId) payload.threadId = threadId;

                await gmailApiFetch('/messages/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (threadId) {
                    // Garantizar que el hilo permanezca visible en Recibidos (INBOX) tras responder
                    await gmailApiFetch(`/threads/${threadId}/modify`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ addLabelIds: ['INBOX'] })
                    }).catch(() => {});
                    // Invalidar caché para mostrar nuestra respuesta al instante
                    if (typeof mailThreadCache !== 'undefined' && mailThreadCache) {
                        mailThreadCache.delete(threadId);
                    }
                }

                cacheEmailAddressesFromRaw(to);
                if (cc) cacheEmailAddressesFromRaw(cc);
                closeSuiteMailCompose(true);
                showToast('¡Correo enviado desde Google Workspace!');
                if (activeTabKey === 'mail') {
                    loadMailThreads(false);
                    if (threadId) openMailThread(threadId);
                }
            } catch (err) {
                if (typeof showToast === 'function') showToast('Error al enviar correo:\n\n' + (err.message || 'Comprueba la sesión con Google Workspace'));
            } finally {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }

        // Puente directo desde Mensajes Rápidos -> Correo Suite
        function openQuickMessageInSuiteMail() {
            const subject = document.getElementById('qmPreviewSubject').value;
            const body = document.getElementById('qmPreviewBody').value;
            const to = activeQuickMsgContext.email || '';
            closeQuickMessageModal();
            openSuiteMailCompose({ to, subject, body });
        }

        // Puente directo desde Albarán -> Correo Suite con PDF adjunto y plantilla
        function sendAlbaranBySuiteMail(albaranId) {
            const item = albaranesList.find(a => a.id === albaranId);
            if (!item || !item.pdfBytes) return;

            const parsed = parseClientShippingFields(item.extractedClient || '', item.savedObservaciones || '');
            const agencia = item.savedTransport === 'Otro' && item.savedTransportCustom ? item.savedTransportCustom : (item.savedTransport || 'SEUR');
            const numDoc = item.extractedDocNum || item.originalName.replace(/\.[^/.]+$/, '');
            const tplId = agencia === 'Recogida' ? 'qm_recogida_tienda' : 'qm_envio_curso';
            const tpl = getQuickMessageTemplates().find(t => t.id === tplId) || getQuickMessageTemplates()[0];

            const fillVars = (txt) => String(txt || '')
                .replace(/\{cliente\}/gi, parsed.name || 'Cliente')
                .replace(/\{contacto\}/gi, parsed.contactName || parsed.name || 'Cliente')
                .replace(/\{numero\}/gi, numDoc)
                .replace(/\{agencia\}/gi, agencia)
                .replace(/\{equipo\}/gi, '')
                .replace(/\{seguimiento\}/gi, item.savedBultos || '1 bulto');

            const base64Pdf = arrayBufferToBase64(item.pdfBytes);
            openSuiteMailCompose({
                to: parsed.email || '',
                subject: tpl ? fillVars(tpl.subject) : `Albarán ${numDoc} - Sol i Vent Paisajes`,
                body: tpl ? fillVars(tpl.body) : `Hola,\n\nAdjunto te remitimos el albarán nº ${numDoc}.\n\nUn saludo,\nSol i Vent Paisajes S.L.`,
                attachments: [{
                    name: item.outName,
                    mimeType: 'application/pdf',
                    base64: base64Pdf
                }]
            });
        }

        // --- INICIALIZACIÓN GLOBAL ---
        document.addEventListener('DOMContentLoaded', function() {
            handleGmailOAuthCodeCallback();
            try { renderHomeModules(); } catch (e) { console.error(e); }
        });

        window.onload = async function() {
            notesList = getNotes();
            renderHomeModules();
            const params = new URLSearchParams(window.location.search);
            const initialTab = params.get('tab');
            const incomingBatchId = params.get('albaranBatch');
            if (initialTab && MODULE_CONFIG.some(m => m.key === initialTab)) {
                switchTab(initialTab);
                if (initialTab === 'convert' && incomingBatchId) {
                    await consumeIncomingAlbaranBridgeBatchFromIDB(incomingBatchId);
                    try {
                        const clean = new URL(window.location.href);
                        clean.searchParams.delete('albaranBatch');
                        window.history.replaceState({}, '', clean.toString());
                    } catch (e) {}
                }
            } else {
                goToHome();
            }
            startAlertSupervisor();
            startAutoBackupSupervisor();
        };


        // Reconexión automática al primer clic dentro de Correo Corporativo si el token caducó tras 1 hora
        let _mailClickReconnectInFlight = false;
        document.addEventListener('click', async (ev) => {
            if (activeTabKey !== 'mail') return;
            if (window.location.protocol === 'file:') return;
            if (localStorage.getItem('solivent_gmail_was_connected') !== '1') return;
            // Evitar duplicar si el clic fue directamente en el botón manual de conectar
            if (ev.target && ev.target.closest && ev.target.closest('#btnConnectGoogleMail')) return;

            const shared = loadStoredGmailToken();
            if (shared.token && Date.now() < shared.expiresAt) {
                gmailAccessToken = shared.token;
                gmailTokenExpiresAt = shared.expiresAt;
                updateMailConnectionUI(true, currentConnectedMailAddress);
                return;
            }
            if ((!gmailAccessToken || Date.now() >= gmailTokenExpiresAt) && !_mailClickReconnectInFlight) {
                _mailClickReconnectInFlight = true;
                try {
                    await reconnectGmailOnUserClick();
                    updateMailConnectionUI(true, currentConnectedMailAddress);
                    refreshHomeMailBadge();
                    if (currentMailThreads.length === 0) {
                        loadMailThreads(false);
                    }
                } catch (e) {
                } finally {
                    _mailClickReconnectInFlight = false;
                }
            }
        }, true);


        // =========================================================================
        // PAGINACIÓN, FILTROS AVANZADOS, VISTAS RÁPIDAS Y ACCIONES MASIVAS
        // =========================================================================
        let mailPageSize = 25;
        let mailPageTokens = [null];
        let mailCurrentPageIndex = 0;
        let mailNextPageToken = null;

        let mailQuickView = 'all'; // 'all' | 'unread' | 'attachments'
        let mailFilterSender = '';
        let mailFilterDateFrom = '';
        let mailFilterDateTo = '';

        let selectedMailThreadIds = new Set();

        function resetMailPagination() {
            mailPageTokens = [null];
            mailCurrentPageIndex = 0;
            mailNextPageToken = null;
            updateMailPaginationUI();
        }

        function updateMailPaginationUI() {
            const infoEl = document.getElementById('mailPaginationInfo');
            const prevBtn = document.getElementById('btnMailPrevPage');
            const nextBtn = document.getElementById('btnMailNextPage');
            if (infoEl) infoEl.textContent = `Página ${mailCurrentPageIndex + 1}`;
            if (prevBtn) prevBtn.disabled = mailCurrentPageIndex <= 0;
            if (nextBtn) nextBtn.disabled = !mailNextPageToken;
        }

        function changeMailPageSize(sizeVal) {
            const parsed = parseInt(sizeVal, 10);
            if ([10, 25, 50].includes(parsed)) {
                mailPageSize = parsed;
                resetMailPagination();
                loadMailThreads(false);
            }
        }

        function goToPrevMailPage() {
            if (mailCurrentPageIndex > 0) {
                mailCurrentPageIndex--;
                clearMailSelection();
                loadMailThreads(false);
            }
        }

        function goToNextMailPage() {
            if (mailNextPageToken) {
                mailCurrentPageIndex++;
                mailPageTokens[mailCurrentPageIndex] = mailNextPageToken;
                clearMailSelection();
                loadMailThreads(false);
            }
        }

        function _formatDateForGmailQuery(isoDateStr, addDays = 0) {
            if (!isoDateStr) return '';
            const parts = isoDateStr.split('-');
            if (parts.length !== 3) return '';
            const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
            if (isNaN(d.getTime())) return '';
            if (addDays) d.setDate(d.getDate() + addDays);
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}/${m}/${day}`;
        }

        function buildCombinedMailQuery() {
            const parts = [];
            if (currentMailQuery) parts.push(currentMailQuery);
            if (mailQuickView === 'unread') parts.push('is:unread');
            if (mailQuickView === 'attachments') parts.push('has:attachment');
            if (mailFilterSender) parts.push(`from:${mailFilterSender}`);
            if (mailFilterDateFrom) {
                const afterStr = _formatDateForGmailQuery(mailFilterDateFrom, 0);
                if (afterStr) parts.push(`after:${afterStr}`);
            }
            if (mailFilterDateTo) {
                const beforeStr = _formatDateForGmailQuery(mailFilterDateTo, 1);
                if (beforeStr) parts.push(`before:${beforeStr}`);
            }
            return parts.join(' ').trim();
        }

        function setMailQuickView(view) {
            mailQuickView = view || 'all';
            const btns = {
                all: document.getElementById('btnMailQuickAll'),
                unread: document.getElementById('btnMailQuickUnread'),
                attachments: document.getElementById('btnMailQuickAtt')
            };
            Object.keys(btns).forEach(k => {
                const b = btns[k];
                if (!b) return;
                if (k === mailQuickView) {
                    b.className = 'px-2.5 py-1 rounded-lg font-bold transition bg-brand-600 text-white';
                } else {
                    b.className = 'px-2.5 py-1 rounded-lg font-bold transition bg-gray-100 hover:bg-blue-50 text-gray-700 dark:bg-gray-700 dark:text-gray-200';
                }
            });
            resetMailPagination();
            clearMailSelection();
            loadMailThreads(false);
        }

        function setMailDateShortcut(preset) {
            const now = new Date();
            const toIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            let fromDate = null;
            if (preset === 'today') {
                fromDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            } else if (preset === '7d') {
                fromDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
            } else if (preset === '30d') {
                fromDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
            } else if (preset === 'year') {
                fromDate = new Date(now.getFullYear(), 0, 1);
            }
            const fromEl = document.getElementById('mailFilterDateFrom');
            const toEl = document.getElementById('mailFilterDateTo');
            if (fromEl && fromDate) fromEl.value = toIso(fromDate);
            if (toEl) toEl.value = toIso(now);
            applyMailAdvancedFilters();
        }

        function applyMailAdvancedFilters() {
            mailFilterSender = (document.getElementById('mailFilterSender')?.value || '').trim();
            mailFilterDateFrom = (document.getElementById('mailFilterDateFrom')?.value || '').trim();
            mailFilterDateTo = (document.getElementById('mailFilterDateTo')?.value || '').trim();
            resetMailPagination();
            clearMailSelection();
            loadMailThreads(false);
        }

        function clearMailAdvancedFilters() {
            mailFilterSender = '';
            mailFilterDateFrom = '';
            mailFilterDateTo = '';
            const senderEl = document.getElementById('mailFilterSender');
            const fromEl = document.getElementById('mailFilterDateFrom');
            const toEl = document.getElementById('mailFilterDateTo');
            if (senderEl) senderEl.value = '';
            if (fromEl) fromEl.value = '';
            if (toEl) toEl.value = '';
            setMailQuickView('all');
        }

        function updateMailBulkActionsUI() {
            const bar = document.getElementById('mailBulkActionsBar');
            const label = document.getElementById('mailSelectedCountLabel');
            const selectAll = document.getElementById('mailSelectAllCheckbox');
            const count = selectedMailThreadIds.size;
            if (bar) {
                if (count > 0) bar.classList.remove('hidden');
                else bar.classList.add('hidden');
            }
            if (label) label.textContent = `${count} seleccionado${count === 1 ? '' : 's'}`;
            if (selectAll) {
                selectAll.checked = currentMailThreads.length > 0 && currentMailThreads.every(t => selectedMailThreadIds.has(t.id));
            }
        }

        function toggleSelectMailThread(threadId, checked) {
            if (checked) selectedMailThreadIds.add(threadId);
            else selectedMailThreadIds.delete(threadId);
            updateMailBulkActionsUI();
        }

        function toggleSelectAllMailThreads(checked) {
            if (checked) {
                currentMailThreads.forEach(t => selectedMailThreadIds.add(t.id));
            } else {
                selectedMailThreadIds.clear();
            }
            renderMailThreadsList();
        }

        function clearMailSelection() {
            selectedMailThreadIds.clear();
            updateMailBulkActionsUI();
            const listEl = document.getElementById('mailThreadsList');
            if (listEl) {
                listEl.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.checked = false; });
            }
        }

        async function executeBulkMailAction(action) {
            const ids = Array.from(selectedMailThreadIds);
            if (ids.length === 0) return;
            try {
                const tasks = ids.map(id => {
                    if (action === 'read') {
                        return gmailApiFetch(`/threads/${id}/modify`, {
                            method: 'POST',
                            body: JSON.stringify({ removeLabelIds: ['UNREAD'] })
                        });
                    } else if (action === 'unread') {
                        return gmailApiFetch(`/threads/${id}/modify`, {
                            method: 'POST',
                            body: JSON.stringify({ addLabelIds: ['UNREAD'] })
                        });
                    } else if (action === 'star') {
                        return gmailApiFetch(`/threads/${id}/modify`, {
                            method: 'POST',
                            body: JSON.stringify({ addLabelIds: ['STARRED'] })
                        });
                    } else if (action === 'archive') {
                        return gmailApiFetch(`/threads/${id}/modify`, {
                            method: 'POST',
                            body: JSON.stringify({ removeLabelIds: ['INBOX'] })
                        });
                    } else if (action === 'trash') {
                        return gmailApiFetch(`/threads/${id}/trash`, { method: 'POST' });
                    }
                    return Promise.resolve();
                });
                await Promise.allSettled(tasks);
                clearMailSelection();
                if (typeof showToast === 'function') {
                    const labels = {
                        read: 'marcados como leídos',
                        unread: 'marcados como no leídos',
                        star: 'destacados',
                        archive: 'archivados',
                        trash: 'movidos a la papelera'
                    };
                    showToast(`${ids.length} correo(s) ${labels[action] || 'actualizados'}`);
                }
                await loadMailThreads(false);
            } catch (err) {
                if (typeof showToast === 'function') showToast('Error en acción masiva: ' + err.message, 'error');
            }
        }


        // =========================================================================
        // FORMATO ENRIQUECIDO (HTML) EN REDACTOR DE CORREO
        // =========================================================================
        function plainTextToSimpleHtml(text) {
            return String(text || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/\n/g, '<br>');
        }

        function syncMailComposeEditorToTextarea() {
            const editorEl = document.getElementById('mailComposeBodyEditor');
            const taEl = document.getElementById('mailComposeBody');
            if (!editorEl || !taEl) return;
            taEl.value = (editorEl.innerText || editorEl.textContent || '').trim();
        }

        function execMailFormatCmd(cmd, value = null) {
            const editorEl = document.getElementById('mailComposeBodyEditor');
            if (!editorEl) return;
            editorEl.focus();
            try {
                document.execCommand(cmd, false, value);
            } catch (e) {}
            syncMailComposeEditorToTextarea();
        }

        function insertMailComposeLink() {
            const editorEl = document.getElementById('mailComposeBodyEditor');
            if (!editorEl) return;
            const url = prompt('Introduce la URL del enlace (ej: https://solivent.eu):', 'https://');
            if (!url || !url.trim() || url.trim() === 'https://') return;
            const cleanUrl = url.trim();
            editorEl.focus();
            try {
                document.execCommand('createLink', false, cleanUrl);
            } catch (e) {}
            syncMailComposeEditorToTextarea();
        }

        // --- Mejoras v38: Limpiar buscador, Borradores y Firma opcional ---
        const MAIL_SIG_ENABLED_KEY = 'solivent_gmail_sig_enabled_v1';
        const MAIL_SIG_TEXT_KEY = 'solivent_gmail_sig_text_v1';

        function toggleMailSearchClearBtn() {
            const inp = document.getElementById('mailSearchInput');
            const btn = document.getElementById('btnClearMailSearch');
            if (inp && btn) btn.classList.toggle('hidden', !inp.value);
        }

        function clearMailSearchInput() {
            const inp = document.getElementById('mailSearchInput');
            if (inp) inp.value = '';
            toggleMailSearchClearBtn();
            currentMailQuery = '';
            const meta = MAIL_FOLDERS_META[currentMailFolder] || MAIL_FOLDERS_META.inbox;
            const hdr = document.getElementById('mailListHeaderTitle');
            if (hdr) hdr.innerText = meta.label;
            loadMailThreads(false);
        }

        async function saveSuiteMailDraft() {
            const to = (document.getElementById('mailComposeTo')?.value || '').trim();
            const cc = (document.getElementById('mailComposeCc')?.value || '').trim();
            const subject = (document.getElementById('mailComposeSubject')?.value || '').trim();
            const editorEl = document.getElementById('mailComposeBodyEditor');
            if (editorEl) syncMailComposeEditorToTextarea();
            const plainBody = document.getElementById('mailComposeBody')?.value || '';
            const htmlBody = editorEl ? editorEl.innerHTML.trim() : '';
            const threadId = document.getElementById('mailComposeThreadId')?.value.trim() || null;

            const btn = document.getElementById('btnSaveMailDraft');
            const origHtml = btn ? btn.innerHTML : '';
            if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...'; }

            try {
                const rawMime = buildRawMimeMessage({
                    to: to || '',
                    cc,
                    subject: subject || '(Sin asunto)',
                    plainBody,
                    htmlBody,
                    inReplyTo: activeComposeInReplyTo,
                    attachments: mailComposeAttachments
                });
                const messageObj = { raw: utf8StringToBase64Url(rawMime) };
                if (threadId) messageObj.threadId = threadId;

                await gmailApiFetch('/drafts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ message: messageObj })
                });
                showToast('Borrador guardado en Gmail');
                closeSuiteMailCompose(true);
                if (activeTabKey === 'mail' && currentMailFolder === 'drafts') {
                    loadMailThreads(false);
                }
            } catch (err) {
                showToast('No se pudo guardar el borrador: ' + (err.message || err));
            } finally {
                if (btn) { btn.disabled = false; btn.innerHTML = origHtml; }
            }
        }

        // --- Mejoras v39: Ordenación de correos y Gestor de etiquetas con colores ---
        const MAIL_SORT_ORDER_KEY = 'solivent_mail_sort_order_v1';
        const MAIL_LABEL_COLORS_KEY = 'solivent_mail_label_colors_v1';

        function getMailSortOrder() {
            return localStorage.getItem(MAIL_SORT_ORDER_KEY) || 'date_desc';
        }

        function changeMailSortOrder(orderVal) {
            const val = orderVal || 'date_desc';
            localStorage.setItem(MAIL_SORT_ORDER_KEY, val);
            renderMailThreadsList();
        }

        function getSortedMailThreads(threads) {
            const list = Array.isArray(threads) ? [...threads] : [];
            const order = getMailSortOrder();
            const sel = document.getElementById('mailSortOrderSelect');
            if (sel && sel.value !== order) sel.value = order;

            list.sort((a, b) => {
                if (order === 'date_asc') {
                    return new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime();
                }
                if (order === 'sender_asc' || order === 'sender_desc') {
                    const sa = extractSenderDisplay(a.from || a.to || '').toLowerCase();
                    const sb = extractSenderDisplay(b.from || b.to || '').toLowerCase();
                    return order === 'sender_asc' ? sa.localeCompare(sb, 'es') : sb.localeCompare(sa, 'es');
                }
                if (order === 'subject_asc' || order === 'subject_desc') {
                    const ua = String(a.subject || '').toLowerCase();
                    const ub = String(b.subject || '').toLowerCase();
                    return order === 'subject_asc' ? ua.localeCompare(ub, 'es') : ub.localeCompare(ua, 'es');
                }
                if (order === 'unread_first') {
                    if (Boolean(a.unread) !== Boolean(b.unread)) return a.unread ? -1 : 1;
                    return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime();
                }
                // default: date_desc
                return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime();
            });
            return list;
        }

        function getMailLabelColorsMap() {
            try {
                return JSON.parse(localStorage.getItem(MAIL_LABEL_COLORS_KEY) || '{}') || {};
            } catch (e) {
                return {};
            }
        }

        function saveMailLabelColor(labelId, hexColor) {
            const map = getMailLabelColorsMap();
            if (hexColor) map[labelId] = hexColor;
            else delete map[labelId];
            localStorage.setItem(MAIL_LABEL_COLORS_KEY, JSON.stringify(map));
            renderMailLabelsManagerList();
            if (typeof activeMailThreadData !== 'undefined' && activeMailThreadData) {
                renderActiveThreadLabelBadges();
            }
            if (typeof showToast === 'function') showToast('Color de etiqueta guardado');
        }

        function openMailLabelsManagerModal() {
            renderMailLabelsManagerList();
            const modal = document.getElementById('mailLabelsManagerModal');
            if (modal) modal.classList.remove('hidden');
        }

        function closeMailLabelsManagerModal() {
            const modal = document.getElementById('mailLabelsManagerModal');
            if (modal) modal.classList.add('hidden');
        }

        function renderMailLabelsManagerList() {
            const box = document.getElementById('mailMgrLabelsList');
            if (!box) return;
            const colorsMap = getMailLabelColorsMap();
            if (!Array.isArray(gmailUserLabelsList) || gmailUserLabelsList.length === 0) {
                box.innerHTML = '<div class="p-4 text-center text-xs text-gray-400">No hay etiquetas personalizadas todavía. Crea una arriba.</div>';
                return;
            }
            box.innerHTML = gmailUserLabelsList.map(lbl => {
                const col = colorsMap[lbl.id] || '#2563eb';
                return `
                    <div class="flex items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-700/40">
                        <div class="flex items-center gap-2.5 min-w-0 flex-1">
                            <input type="color" value="${escapeHtml(col)}" onchange="saveMailLabelColor('${escapeJs(lbl.id)}', this.value)" title="Cambiar color" class="w-6 h-6 rounded border border-gray-300 dark:border-gray-600 cursor-pointer bg-transparent p-0 flex-shrink-0">
                            <span class="font-bold text-gray-800 dark:text-gray-100 truncate">${escapeHtml(lbl.name)}</span>
                        </div>
                        <div class="flex items-center gap-1 flex-shrink-0">
                            <button type="button" onclick="renameMailLabelFromManager('${escapeJs(lbl.id)}')" class="p-1.5 text-gray-500 hover:text-brand-600 rounded-lg transition" title="Renombrar"><i class="fa-solid fa-pen"></i></button>
                            <button type="button" onclick="deleteMailLabelFromManager('${escapeJs(lbl.id)}')" class="p-1.5 text-gray-400 hover:text-red-500 rounded-lg transition" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        async function submitNewMailLabelFromManager(e) {
            e.preventDefault();
            const nameInp = document.getElementById('mailMgrNewLabelName');
            const colorInp = document.getElementById('mailMgrNewLabelColor');
            const cleanName = (nameInp?.value || '').trim();
            const chosenColor = (colorInp?.value || '#2563eb').trim();
            if (!cleanName) return;
            try {
                const created = await gmailApiFetch('/labels', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: cleanName,
                        labelListVisibility: 'labelShow',
                        messageListVisibility: 'show'
                    })
                });
                if (created && created.id) {
                    const map = getMailLabelColorsMap();
                    map[created.id] = chosenColor;
                    localStorage.setItem(MAIL_LABEL_COLORS_KEY, JSON.stringify(map));
                }
                if (nameInp) nameInp.value = '';
                await loadGmailUserLabels();
                renderMailLabelsManagerList();
                showToast(`Etiqueta "${cleanName}" creada`);
            } catch (err) {
                showToast('No se pudo crear la etiqueta: ' + (err.message || err));
            }
        }

        async function renameMailLabelFromManager(labelId) {
            const lblObj = gmailUserLabelsList.find(l => l.id === labelId);
            if (!lblObj) return;
            const newName = (typeof suitePrompt === 'function')
                ? await suitePrompt(`Nuevo nombre para la etiqueta "${lblObj.name}":`, lblObj.name, { title: 'Renombrar etiqueta', okText: 'Guardar' })
                : prompt(`Nuevo nombre para la etiqueta "${lblObj.name}":`, lblObj.name);
            if (!newName || !newName.trim() || newName.trim() === lblObj.name) return;
            const cleanName = newName.trim();
            try {
                await gmailApiFetch(`/labels/${encodeURIComponent(labelId)}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: cleanName })
                });
                await loadGmailUserLabels();
                renderMailLabelsManagerList();
                if (activeMailThreadData) renderActiveThreadLabelBadges();
                showToast(`Etiqueta renombrada a "${cleanName}"`);
            } catch (err) {
                showToast('No se pudo renombrar: ' + (err.message || err));
            }
        }

        async function deleteMailLabelFromManager(labelId) {
            const lblObj = gmailUserLabelsList.find(l => l.id === labelId);
            const lblName = lblObj ? lblObj.name : 'seleccionada';
            const ok = (typeof suiteConfirm === 'function')
                ? await suiteConfirm(`¿Eliminar la etiqueta "${lblName}" de Gmail?\n\n(Los correos que tenían esta etiqueta NO se borrarán).`, { title: 'Eliminar etiqueta', okText: 'Eliminar', danger: true })
                : confirm(`¿Eliminar la etiqueta "${lblName}"?`);
            if (!ok) return;
            try {
                await gmailApiFetch(`/labels/${encodeURIComponent(labelId)}`, { method: 'DELETE' });
                const map = getMailLabelColorsMap();
                delete map[labelId];
                localStorage.setItem(MAIL_LABEL_COLORS_KEY, JSON.stringify(map));
                if (activeMailThreadData && Array.isArray(activeMailThreadData.labelIds)) {
                    activeMailThreadData.labelIds = activeMailThreadData.labelIds.filter(id => id !== labelId);
                    renderActiveThreadLabelBadges();
                }
                await loadGmailUserLabels();
                renderMailLabelsManagerList();
                showToast(`Etiqueta "${lblName}" eliminada`);
            } catch (err) {
                showToast('No se pudo eliminar: ' + (err.message || err));
            }
        }

        // --- Mejoras v40: Marcar todos leídos, puntitos de etiquetas clicables e iconos PDF/Imagen ---
        function getAttachmentTypesSummary(msgs) {
            let hasPdf = false;
            let hasImage = false;
            let hasOther = false;
            const walk = (payload) => {
                if (!payload) return;
                if (payload.filename && payload.body && payload.body.attachmentId) {
                    const name = String(payload.filename || '').toLowerCase();
                    const mime = String(payload.mimeType || '').toLowerCase();
                    if (mime.includes('pdf') || name.endsWith('.pdf')) hasPdf = true;
                    else if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/.test(name)) hasImage = true;
                    else hasOther = true;
                }
                if (Array.isArray(payload.parts)) payload.parts.forEach(walk);
            };
            (msgs || []).forEach(m => walk(m.payload));
            return { hasPdf, hasImage, hasOther };
        }

        function renderThreadAttachmentTypeIcons(t) {
            if (!t || !t.hasAttachments) return '';
            const types = t.attachmentTypes || {};
            const icons = [];
            if (types.hasPdf) icons.push('<i class="fa-solid fa-file-pdf text-red-500" title="Contiene PDF"></i>');
            if (types.hasImage) icons.push('<i class="fa-solid fa-file-image text-purple-500" title="Contiene imagen"></i>');
            if (types.hasOther || icons.length === 0) icons.push('<i class="fa-solid fa-paperclip text-gray-400" title="Contiene adjunto"></i>');
            return `<span class="inline-flex items-center gap-0.5">${icons.join('')}</span>`;
        }

        function renderThreadLabelDots(t) {
            if (!t || !Array.isArray(t.labelIds) || !Array.isArray(gmailUserLabelsList) || gmailUserLabelsList.length === 0) return '';
            const cMap = (typeof getMailLabelColorsMap === 'function') ? getMailLabelColorsMap() : {};
            const userIds = t.labelIds.filter(id => gmailUserLabelsList.some(l => l.id === id));
            if (userIds.length === 0) return '';
            return `<div class="flex items-center gap-1 flex-shrink-0">` + userIds.slice(0, 4).map(id => {
                const lbl = gmailUserLabelsList.find(l => l.id === id);
                const col = cMap[id] || '#2563eb';
                const lblName = lbl ? lbl.name : 'Etiqueta';
                return `<button type="button" onclick="event.stopPropagation(); filterMailByLabelDot('${escapeJs(id)}')" title="Filtrar por: ${escapeHtml(lblName)}" class="w-2.5 h-2.5 rounded-full border border-white/80 dark:border-gray-800 shadow-2xs hover:scale-125 transition" style="background-color: ${escapeHtml(col)};"></button>`;
            }).join('') + (userIds.length > 4 ? `<span class="text-[9px] text-gray-400 font-bold">+${userIds.length - 4}</span>` : '') + `</div>`;
        }

        function filterMailByLabelDot(labelId) {
            const sel = document.getElementById('mailUserLabelFilterSelect');
            if (sel) sel.value = labelId;
            onSelectMailUserLabelFilter(labelId);
        }

        async function markAllVisibleMailThreadsRead() {
            const unread = (currentMailThreads || []).filter(t => t.unread);
            if (unread.length === 0) {
                showToast('No hay correos sin leer en la vista actual');
                return;
            }
            const ok = (typeof suiteConfirm === 'function')
                ? await suiteConfirm(`¿Marcar como leídos los ${unread.length} correo(s) sin leer de esta lista?`, { title: 'Marcar todos como leídos', okText: 'Marcar leídos' })
                : confirm(`¿Marcar como leídos los ${unread.length} correo(s) sin leer de esta lista?`);
            if (!ok) return;
            try {
                await Promise.allSettled(unread.map(t => gmailApiFetch(`/threads/${t.id}/modify`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ removeLabelIds: ['UNREAD'] })
                })));
                currentMailThreads = currentMailThreads.map(t => ({ ...t, unread: false }));
                renderMailThreadsList();
                refreshHomeMailBadge();
                showToast(`${unread.length} correo(s) marcados como leídos`);
            } catch (err) {
                showToast('Error al marcar como leídos: ' + (err.message || err));
            }
        }

        // --- Mejoras v43: Editor visual de firma corporativa ---
        const MAIL_SIG_HTML_KEY = 'solivent_gmail_sig_html_v1';

        function syncMailSignatureEditor() {
            const ed = document.getElementById('mailSignatureEditor');
            const ta = document.getElementById('mailSignatureText');
            if (!ed || !ta) return;
            ta.value = (ed.innerText || ed.textContent || '').trim();
        }

        function execMailSigCmd(cmd, value = null) {
            const ed = document.getElementById('mailSignatureEditor');
            if (!ed) return;
            ed.focus();
            try {
                document.execCommand(cmd, false, value);
            } catch (e) {}
            syncMailSignatureEditor();
        }

        function insertMailSigLink() {
            const ed = document.getElementById('mailSignatureEditor');
            if (!ed) return;
            const url = prompt('Introduce la URL del enlace (ej: https://www.solivent.eu):', 'https://');
            if (!url || !url.trim() || url.trim() === 'https://') return;
            ed.focus();
            try {
                document.execCommand('createLink', false, url.trim());
            } catch (e) {}
            syncMailSignatureEditor();
        }

        function insertMailSigImageFile(e) {
            const file = e.target && e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                const ed = document.getElementById('mailSignatureEditor');
                if (!ed) return;
                ed.focus();
                const imgHtml = `<img src="${ev.target.result}" alt="Logo" style="max-height:56px;max-width:220px;display:block;margin-top:4px;margin-bottom:4px;">`;
                try {
                    document.execCommand('insertHTML', false, imgHtml);
                } catch (err) {
                    ed.innerHTML += imgHtml;
                }
                syncMailSignatureEditor();
            };
            reader.readAsDataURL(file);
            e.target.value = '';
        }

        function insertMailSigImageUrl() {
            const ed = document.getElementById('mailSignatureEditor');
            if (!ed) return;
            const url = prompt('Pega la URL de la imagen / logotipo:', 'https://');
            if (!url || !url.trim() || url.trim() === 'https://') return;
            ed.focus();
            const imgHtml = `<img src="${escapeHtml(url.trim())}" alt="Logo" style="max-height:56px;max-width:220px;display:block;margin-top:4px;margin-bottom:4px;">`;
            try {
                document.execCommand('insertHTML', false, imgHtml);
            } catch (err) {
                ed.innerHTML += imgHtml;
            }
            syncMailSignatureEditor();
        }

        function applySoliventSignatureTemplate() {
            const ed = document.getElementById('mailSignatureEditor');
            if (!ed) return;
            ed.innerHTML =
                '<div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#1f2937;line-height:1.45;">' +
                '<strong style="color:#15803d;font-size:13px;">Sol i Vent Paisajes S.L.</strong><br>' +
                '<span>Departamento / Tu nombre</span><br>' +
                'Tel.: +34 960 000 000 · <a href="mailto:asesor@solivent.eu" style="color:#2563eb;text-decoration:underline;">asesor@solivent.eu</a><br>' +
                '<a href="https://www.solivent.eu" style="color:#2563eb;text-decoration:underline;">www.solivent.eu</a>' +
                '<div style="font-size:10px;color:#6b7280;margin-top:6px;">Aviso legal / RGPD: Este mensaje y sus archivos adjuntos pueden contener información confidencial.</div>' +
                '</div>';
            syncMailSignatureEditor();
            showToast('Plantilla de firma insertada: edita tus datos y pulsa Guardar');
        }

