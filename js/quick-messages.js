// --- MÓDULO MENSAJES RÁPIDOS (CORREO Y WHATSAPP CON VARIABLES) ---
        const DEFAULT_QUICK_MESSAGES = [
            {
                id: 'qm_envio_curso',
                title: '1. Aviso de envío expedido (SEUR / GLS / MRW)',
                subject: 'Envío pedido / albarán {numero} - Sol i Vent Paisajes',
                body: 'Hola {contacto},\n\nTe informamos de que tu pedido/albarán nº {numero} para {cliente} ya ha salido de nuestras instalaciones a través de {agencia} ({seguimiento}).\n\nLo recibirás en las próximas 24/48h laborables.\n\nUn saludo,\nSol i Vent Paisajes S.L.'
            },
            {
                id: 'qm_arbor_recibido',
                title: '2. Recepción de equipo ArborSystems en taller',
                subject: 'Recepción equipo ArborSystems {equipo} (Parte {numero})',
                body: 'Hola {contacto},\n\nTe confirmamos que hemos recibido correctamente en nuestro taller el equipo ArborSystems {equipo} correspondiente a {cliente} (Parte nº {numero}).\n\nEn breve lo revisaremos y te enviaremos el presupuesto/diagnóstico de reparación.\n\nUn saludo,\nSol i Vent Paisajes S.L.'
            },
            {
                id: 'qm_arbor_presupuesto',
                title: '3. Presupuesto de reparación ArborSystems listo',
                subject: 'Presupuesto reparación equipo {equipo} - Parte {numero}',
                body: 'Hola {contacto},\n\nAdjunto te remitimos el presupuesto de reparación correspondiente al equipo ArborSystems {equipo} de {cliente} (Ref. {numero}).\n\nQuedamos a la espera de tu confirmación para proceder con la reparación y devolución del equipo.\n\nUn saludo,\nSol i Vent Paisajes S.L.'
            },
            {
                id: 'qm_arbor_reparado',
                title: '4. Equipo ArborSystems reparado y listo para envío',
                subject: 'Equipo ArborSystems {equipo} reparado - Envío {numero}',
                body: 'Hola {contacto},\n\nTe informamos de que la reparación del equipo ArborSystems {equipo} ({cliente}, Parte nº {numero}) ya está finalizada y verificada.\n\nProcedemos a su envío mediante {agencia} ({seguimiento}).\n\nUn saludo,\nSol i Vent Paisajes S.L.'
            },
            {
                id: 'qm_recogida_tienda',
                title: '5. Pedido listo para recoger en nuestras instalaciones',
                subject: 'Pedido {numero} listo para recoger - Sol i Vent Paisajes',
                body: 'Hola {contacto},\n\nTe avisamos de que el material correspondiente al pedido/parte nº {numero} de {cliente} ya está preparado y listo para recoger en nuestras instalaciones (Parque Tecnológico, Paterna).\n\nUn saludo,\nSol i Vent Paisajes S.L.'
            }
        ];

        let activeQuickMsgContext = { email: '', phone: '' };

        function getQuickMessageTemplates() {
            const stored = localStorage.getItem('solivent_quick_messages');
            if (!stored) {
                localStorage.setItem('solivent_quick_messages', JSON.stringify(DEFAULT_QUICK_MESSAGES));
                return DEFAULT_QUICK_MESSAGES;
            }
            try {
                const parsed = JSON.parse(stored);
                return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_QUICK_MESSAGES;
            } catch (e) {
                return DEFAULT_QUICK_MESSAGES;
            }
        }

        function saveQuickMessageTemplates(list) {
            localStorage.setItem('solivent_quick_messages', JSON.stringify(list));
            if (typeof mirrorCollectionToIDB === 'function') mirrorCollectionToIDB('solivent_quick_messages', list);
        }

        function openQuickMessageModal(prefill = {}) {
            const templates = getQuickMessageTemplates();
            const sel = document.getElementById('qmTemplateSelect');
            sel.innerHTML = templates.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`).join('');

            if (prefill.templateId && templates.some(t => t.id === prefill.templateId)) {
                sel.value = prefill.templateId;
            }

            document.getElementById('qmVarCliente').value = prefill.cliente || '';
            document.getElementById('qmVarContacto').value = prefill.contacto || prefill.cliente || '';
            document.getElementById('qmVarNumero').value = prefill.numero || '';
            document.getElementById('qmVarAgencia').value = prefill.agencia || 'SEUR';
            document.getElementById('qmVarEquipo').value = prefill.equipo || '';
            document.getElementById('qmVarSeguimiento').value = prefill.seguimiento || '1 bulto';

            activeQuickMsgContext = {
                email: prefill.email || '',
                phone: prefill.phone || ''
            };

            toggleQuickTemplateEditor(false);
            renderQuickMessagePreview();
            document.getElementById('quickMessageModal').classList.remove('hidden');
        }

        function closeQuickMessageModal() {
            document.getElementById('quickMessageModal').classList.add('hidden');
        }

        function onSelectQuickTemplate() {
            renderQuickMessagePreview();
            if (!document.getElementById('qmEditorBox').classList.contains('hidden')) {
                loadSelectedTemplateIntoEditor();
            }
        }

        function applyQuickVariables(text) {
            const cliente = document.getElementById('qmVarCliente').value.trim() || '[Cliente]';
            const contacto = document.getElementById('qmVarContacto').value.trim() || cliente;
            const numero = document.getElementById('qmVarNumero').value.trim() || '[Nº]';
            const agencia = document.getElementById('qmVarAgencia').value.trim() || 'SEUR';
            const equipo = document.getElementById('qmVarEquipo').value.trim() || '[Equipo]';
            const seguimiento = document.getElementById('qmVarSeguimiento').value.trim() || '1 bulto';

            return String(text || '')
                .replace(/\{cliente\}/gi, cliente)
                .replace(/\{contacto\}/gi, contacto)
                .replace(/\{numero\}/gi, numero)
                .replace(/\{agencia\}/gi, agencia)
                .replace(/\{equipo\}/gi, equipo)
                .replace(/\{seguimiento\}/gi, seguimiento);
        }

        function renderQuickMessagePreview() {
            const templates = getQuickMessageTemplates();
            const id = document.getElementById('qmTemplateSelect').value;
            const tpl = templates.find(t => t.id === id) || templates[0];
            if (!tpl) return;

            document.getElementById('qmPreviewSubject').value = applyQuickVariables(tpl.subject);
            document.getElementById('qmPreviewBody').value = applyQuickVariables(tpl.body);
        }

        function toggleQuickTemplateEditor(show) {
            const box = document.getElementById('qmEditorBox');
            if (!box) return;
            if (show) {
                loadSelectedTemplateIntoEditor();
                box.classList.remove('hidden');
            } else {
                box.classList.add('hidden');
            }
        }

        function loadSelectedTemplateIntoEditor() {
            const templates = getQuickMessageTemplates();
            const id = document.getElementById('qmTemplateSelect').value;
            const tpl = templates.find(t => t.id === id);
            if (!tpl) return;
            document.getElementById('qmEditTemplateId').value = tpl.id;
            document.getElementById('qmEditTitle').value = tpl.title;
            document.getElementById('qmEditSubject').value = tpl.subject;
            document.getElementById('qmEditBody').value = tpl.body;
            document.getElementById('btnDeleteQmTemplate').classList.toggle('hidden', templates.length <= 1);
        }

        function newQuickTemplateMode() {
            document.getElementById('qmEditTemplateId').value = '';
            document.getElementById('qmEditTitle').value = '';
            document.getElementById('qmEditSubject').value = '';
            document.getElementById('qmEditBody').value = 'Hola {contacto},\n\n...\n\nUn saludo,\nSol i Vent Paisajes S.L.';
            document.getElementById('btnDeleteQmTemplate').classList.add('hidden');
            document.getElementById('qmEditTitle').focus();
        }

        function saveQuickTemplate() {
            const editId = document.getElementById('qmEditTemplateId').value;
            const title = document.getElementById('qmEditTitle').value.trim();
            const subject = document.getElementById('qmEditSubject').value.trim();
            const body = document.getElementById('qmEditBody').value;
            if (!title || !body.trim()) {
                showToast('Escribe un nombre y el texto de la plantilla');
                return;
            }
            let list = getQuickMessageTemplates();
            let targetId = editId;
            if (editId) {
                list = list.map(t => t.id === editId ? { id: editId, title, subject, body } : t);
            } else {
                targetId = 'qm_' + Math.random().toString(36).substr(2, 9);
                list.push({ id: targetId, title, subject, body });
            }
            saveQuickMessageTemplates(list);
            const sel = document.getElementById('qmTemplateSelect');
            sel.innerHTML = list.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`).join('');
            sel.value = targetId;
            toggleQuickTemplateEditor(false);
            renderQuickMessagePreview();
            showToast('Plantilla guardada');
        }

        function deleteCurrentQuickTemplate() {
            const editId = document.getElementById('qmEditTemplateId').value;
            if (!editId) return;
            let list = getQuickMessageTemplates();
            if (list.length <= 1) return;
            if (!confirm('¿Eliminar esta plantilla de mensaje?')) return;
            list = list.filter(t => t.id !== editId);
            saveQuickMessageTemplates(list);
            const sel = document.getElementById('qmTemplateSelect');
            sel.innerHTML = list.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`).join('');
            toggleQuickTemplateEditor(false);
            renderQuickMessagePreview();
            showToast('Plantilla eliminada');
        }

        function copyQuickMessageFull() {
            const body = document.getElementById('qmPreviewBody').value;
            copyText(body, 'Mensaje copiado al portapapeles');
        }

        function openQuickMessageInWhatsApp() {
            const body = document.getElementById('qmPreviewBody').value;
            let cleanPhone = (activeQuickMsgContext.phone || '').replace(/[^0-9]/g, '');
            if (cleanPhone.length === 9) cleanPhone = '34' + cleanPhone;
            const url = cleanPhone
                ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(body)}`
                : `https://wa.me/?text=${encodeURIComponent(body)}`;
            window.open(url, '_blank', 'noopener,noreferrer');
        }

        function openQuickMessageInEmail() {
            const subject = document.getElementById('qmPreviewSubject').value;
            const body = document.getElementById('qmPreviewBody').value;
            const to = activeQuickMsgContext.email || '';
            window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        }

        function openQuickMessageFromChecklist() {
            const docNum = document.getElementById('chkDocNum').value.trim();
            const clientTxt = document.getElementById('chkClientName').value.trim();
            const obsTxt = document.getElementById('chkObservaciones').value.trim();
            const trans = document.getElementById('chkTransportVal').value;
            const customTrans = document.getElementById('chkTransportCustom').value.trim();
            const bultos = document.getElementById('chkBultos').value.trim();
            const parsed = parseClientShippingFields(clientTxt, obsTxt);

            const agenciaFinal = trans === 'Otro' && customTrans ? customTrans : trans;
            const tplId = agenciaFinal === 'Recogida' ? 'qm_recogida_tienda' : 'qm_envio_curso';

            openQuickMessageModal({
                templateId: tplId,
                cliente: parsed.name,
                contacto: parsed.contactName || parsed.name,
                numero: docNum,
                agencia: agenciaFinal,
                seguimiento: bultos || '1 bulto',
                email: parsed.email,
                phone: parsed.phone
            });
        }

        function openQuickMessageFromExpedition(expId) {
            const entry = getExpeditionHistory().find(e => e.id === expId);
            if (!entry) return;
            const parsed = parseClientShippingFields(entry.clientRaw || entry.clientName, entry.observaciones || '');
            const tplId = entry.transport === 'Recogida' ? 'qm_recogida_tienda' : 'qm_envio_curso';

            openQuickMessageModal({
                templateId: tplId,
                cliente: parsed.name || entry.clientName,
                contacto: parsed.contactName || parsed.name || entry.clientName,
                numero: entry.docNum,
                agencia: entry.transport,
                seguimiento: entry.bultos || '1 bulto',
                email: parsed.email,
                phone: parsed.phone
            });
        }

        function openQuickMessageFromArbor(parteId) {
            const parte = getArborPartes().find(p => p.id === parteId);
            if (!parte) return;
            const parsed = parseClientShippingFields(parte.clienteFull || parte.cliente, '');
            const isCompleted = Boolean(parte.tecnico || parte.fechaRep || parte.descRep);

            openQuickMessageModal({
                templateId: isCompleted ? 'qm_arbor_reparado' : 'qm_arbor_recibido',
                cliente: parsed.name || parte.cliente,
                contacto: parsed.contactName || parsed.name || parte.cliente,
                numero: parte.numParte,
                agencia: 'SEUR',
                equipo: parte.equipo || '',
                seguimiento: '1 bulto',
                email: parsed.email,
                phone: parsed.phone
            });
        }
