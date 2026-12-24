// assets/js/discord.js

const DISCORD_TEMPLATES = {
    wartung: {
        title:   '🔧 Wartungsarbeiten',
        message: 'Der Server wird für planmäßige Wartungsarbeiten kurzzeitig offline gehen.\n\nGeschätzte Downtime: **ca. 15–30 Minuten**\n\nWir informieren euch, sobald alles wieder läuft.',
        color:   '#e2a800',
        ping:    '@here',
    },
    update: {
        title:   '🚀 Update verfügbar',
        message: 'Ein neues Update wurde eingespielt!\n\n**Änderungen:**\n- Neue Features und Verbesserungen\n- Bugfixes\n- Performance-Optimierungen\n\nViel Spaß beim Spielen!',
        color:   '#10b981',
        ping:    '',
    },
    event: {
        title:   '🎉 Event-Ankündigung',
        message: 'Wir veranstalten ein **ingame Event**!\n\n**Wann:** Heute Abend\n**Wo:** Hauptserver\n**Preis:** Sonderauszeichnung für die Gewinner\n\nAlle sind herzlich eingeladen!',
        color:   '#a855f7',
        ping:    '@everyone',
    },
    staffmeeting: {
        title:   '📋 Staff-Meeting',
        message: 'Erinnerung: Das nächste Staff-Meeting findet statt!\n\n**Datum:** TBA\n**Uhrzeit:** TBA\n**Ort:** Discord Voice-Kanal\n\n**Anwesenheitspflicht für alle aktiven Mitarbeiter.**\nBei Verhinderung bitte vorher melden.',
        color:   '#5865F2',
        ping:    '@everyone',
    },
};

function applyTemplate(key) {
    const tpl = DISCORD_TEMPLATES[key];
    if (!tpl) return;
    const titleEl   = document.getElementById('dc-title');
    const msgEl     = document.getElementById('dc-message');
    const colorEl   = document.getElementById('dc-color');
    const pingEl    = document.getElementById('dc-ping');
    const presetEl  = document.getElementById('dc-color-preset');
    if (titleEl)  titleEl.value  = tpl.title;
    if (msgEl)    msgEl.value    = tpl.message;
    if (colorEl)  colorEl.value  = tpl.color;
    if (pingEl)   pingEl.value   = tpl.ping;
    updateDcCharCount();
    if (presetEl) {
        const match = [...presetEl.options].find(o => o.value === tpl.color);
        presetEl.value = match ? tpl.color : '';
    }
}

function applyDiscordColorPreset(hex) {
    if (!hex) return;
    const picker = document.getElementById('dc-color');
    if (picker) picker.value = hex;
}

function updateDcCharCount() {
    const msg   = document.getElementById('dc-message');
    const count = document.getElementById('dc-char-count');
    if (msg && count) count.textContent = msg.value.length;
}

function showDiscordStatusBar(state, text) {
    const bar = document.getElementById('discord-status-bar');
    if (!bar) return;

    bar.textContent = text;
    bar.classList.remove('hidden');

    if (state === 'success') {
        setTimeout(() => bar.classList.add('hidden'), 5000);
    }
}

async function loadDiscordTab() {
    // Wire char counter once
    const msgEl = document.getElementById('dc-message');
    if (msgEl && !msgEl._discordWired) {
        msgEl.addEventListener('input', updateDcCharCount);
        msgEl._discordWired = true;
    }
    loadMaintenanceStatus();
}

async function loadMaintenanceStatus() {
    const badge = document.getElementById('maintenance-status-badge');
    const text  = document.getElementById('maintenance-toggle-text');
    const btn   = document.getElementById('maintenance-toggle-btn');
    if (!badge || !text || !btn) return;

    try {
        const data = await window.api.getStatus();
        const site = (data.status ?? []).find(s => s.service === 'Website');
        btn.disabled = !site;
        document.getElementById('maintenance-card')?.classList.toggle('hidden', !site); // the worker has no such status yet
        if (!site) return;
        const isMaint = site?.status === 'MAINTENANCE';

        badge.textContent = isMaint ? 'Wartung läuft' : 'Website ist online';
        text.textContent = isMaint ? 'Wartung beenden' : 'Wartung starten';
        btn.dataset.current = site?.status || 'ONLINE';
    } catch (e) {
        badge.textContent = 'Status unbekannt';
        btn.disabled = true;
    }
}

async function toggleMaintenanceMode() {
    const btn  = document.getElementById('maintenance-toggle-btn');
    const curr = btn.dataset.current || 'ONLINE';
    const next = curr === 'MAINTENANCE' ? 'ONLINE' : 'MAINTENANCE';

    btn.disabled = true;

    try {
        await window.api.post('/status/update', { service: 'Website', status: next });
        showToast(next === 'MAINTENANCE' ? 'Wartung gestartet.' : 'Wartung beendet.', 'success', 4000);
        await loadMaintenanceStatus();
    } catch (e) {
        showToast('Fehler beim Ändern des Status: ' + e.message, 'error');
    } finally {
        btn.disabled = false;
    }
}

async function sendDiscordAnnouncement() {
    const title   = document.getElementById('dc-title')?.value?.trim()   ?? '';
    const message = document.getElementById('dc-message')?.value?.trim() ?? '';
    const color   = document.getElementById('dc-color')?.value            ?? '#5865F2';
    const ping    = document.getElementById('dc-ping')?.value             ?? '';

    if (!message) {
        showToast('Bitte Nachricht eingeben.', 'warn');
        return;
    }

    const btn = document.getElementById('dc-send');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Wird gesendet...';
    }

    showDiscordStatusBar('loading', 'Sende Ankündigung...');

    try {
        await window.api.sendDiscordAnnouncement({ title, message, color, ping });
        showDiscordStatusBar('success', 'Ankündigung gesendet.');
        showToast('Ankündigung gesendet.', 'success', 4000);

        const lastTest      = document.getElementById('dc-last-test');
        const webhookStatus = document.getElementById('dc-webhook-status');
        if (lastTest)      lastTest.textContent = new Date().toLocaleTimeString('de-DE');
        if (webhookStatus) webhookStatus.textContent = 'Läuft';
    } catch (e) {
        const msg = e?.status === 503 ? 'Webhook nicht konfiguriert' : 'Senden fehlgeschlagen';
        showDiscordStatusBar('error', msg);
        showToast(msg, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `${_ico('send')}Ankündigung senden`;
        }
    }
}

async function testDiscordWebhook() {
    const webhookEl = document.getElementById('dc-webhook-status');
    const lastTest  = document.getElementById('dc-last-test');

    if (webhookEl) webhookEl.textContent = 'Wird getestet...';
    showDiscordStatusBar('loading', 'Teste Webhook-Verbindung...');

    try {
        await window.api.testDiscordWebhook();
        if (webhookEl) webhookEl.textContent = 'Läuft';
        if (lastTest)  lastTest.textContent = new Date().toLocaleTimeString('de-DE');
        showDiscordStatusBar('success', 'Webhook ist erreichbar.');
        showToast('Webhook ist erreichbar.', 'success', 4000);
    } catch (e) {
        if (webhookEl) webhookEl.textContent = 'Fehler';
        const msg = e?.status === 503 ? 'Webhook nicht konfiguriert' : 'Webhook nicht erreichbar';
        showDiscordStatusBar('error', msg);
        showToast(msg, 'error');
    }
}
