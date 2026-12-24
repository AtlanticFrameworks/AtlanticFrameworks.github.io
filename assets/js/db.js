/**
 * db.js – Thin compatibility layer over the new api.js client
 * Replaces the old mock/proxy approach with real D1-backed API calls.
 * Called by team.html → enterDashboard → initDatabase()
 */

let syncInterval = null;

async function initDatabase() {
    console.log('[DB] Initialisiere via Worker API...');
    await refreshDashboardData();

    if (syncInterval) clearInterval(syncInterval);
    syncInterval = setInterval(refreshDashboardData, 30000);
}

async function refreshDashboardData() {
    // Separate: trainees may read the status but not the activity (403)
    await Promise.all([
        window.api.getStatus().then(d => updateStatusUI(d.status ?? [])),
        window.api.getActivity().then(d => updateActivityUI(d.activity ?? [])).catch(e => {
            if (e.status === 403) document.getElementById('activity-feed')?.closest('.card').classList.add('hidden');
            throw e;
        }),
    ].map(p => p.catch(e => console.warn('[DB] Dashboard-Daten konnten nicht geladen werden:', e.message))));
}

function updateStatusUI(data) {
    if (!Array.isArray(data)) return;
    data.forEach(item => {
        const elMap = { 'Database': 'status-db', 'Roblox API': 'status-roblox', 'Discord API': 'status-discord-api', 'Discord Bot': 'status-discord-bot' };
        const el = document.getElementById(elMap[item.service]);
        if (!el) return;
        const s = item.status.toUpperCase();
        const text = { OPERATIONAL: 'Läuft', ONLINE: 'Läuft', SYNCED: 'Läuft', DEGRADED: 'Gestört', OFFLINE: 'Offline', DOWN: 'Offline', OUTAGE: 'Ausfall', MAINTENANCE: 'Wartung', ERROR: 'Fehler', UNKNOWN: 'Unbekannt' }[s] ?? item.status;
        el.className = text === 'Läuft' ? '' : 'tag l4';
        el.innerHTML = _ico(text === 'Läuft' ? 'check' : 'triangle-alert');
        el.append(text);
    });
}

// Names of the audit log entries; the CMD_ and DB_ ones (owner tools) stay as they are
const ACTION_NAMES = {
    LOGIN: 'hat sich angemeldet', SHIFT_START: 'hat den Dienst begonnen', SHIFT_END: 'hat den Dienst beendet',
    CASE_CREATE: 'hat einen Fall eingetragen', CASE_UPDATE: 'hat einen Fall geändert', CASE_DELETE: 'hat einen Fall gelöscht',
    CLOUD_KICK: 'hat einen Spieler gekickt', CLOUD_BAN: 'hat einen Spieler gesperrt', CLOUD_UNBAN: 'hat einen Spieler entsperrt',
    WATCHLIST_ADD: 'hat die Watchlist ergänzt', WATCHLIST_REMOVE: 'hat die Watchlist gekürzt',
    ROLE_ASSIGN: 'hat eine Rolle vergeben', ROLE_REMOVE: 'hat eine Rolle entzogen',
    SERVER_SHUTDOWN: 'hat einen Server gestoppt', SERVER_RESTART_ALL: 'hat alle Server neu gestartet',
};
const ACTION_ICONS = {
    LOGIN: 'log-in', SHIFT_START: 'play', SHIFT_END: 'square', CASE_CREATE: 'file-plus', CASE_UPDATE: 'file-text', CASE_DELETE: 'trash-2',
    CLOUD_KICK: 'door-open', CLOUD_BAN: 'ban', CLOUD_UNBAN: 'lock-open', WATCHLIST_ADD: 'eye', WATCHLIST_REMOVE: 'eye',
    ROLE_ASSIGN: 'user-plus', ROLE_REMOVE: 'user-round', SERVER_SHUTDOWN: 'power', SERVER_RESTART_ALL: 'power',
};
const actionText = (action, id) => (ACTION_NAMES[action] ?? action) + (id ? ` (${id})` : '');

function updateActivityUI(data) {
    const feed = document.getElementById('activity-feed');
    if (!feed || !Array.isArray(data)) return;
    feed.innerHTML = '';
    if (!data.length) {
        feed.innerHTML = '<p class="dim">Noch keine Aktivität.</p>';
        return;
    }
    data.forEach(log => {
        const time = log.created_at
            ? new Date(log.created_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
            : '--:--';
        const row = document.createElement('div');
        row.innerHTML = `${_ico(ACTION_ICONS[log.action] ?? 'activity')}<span><b></b> <span></span></span><span class="dim num"></span>`;
        const [, nameEl, textEl, timeEl] = row.querySelectorAll('span, b');
        timeEl.textContent = time;
        nameEl.textContent = log.username ?? 'System';
        textEl.textContent = actionText(log.action, log.resource_id);
        feed.appendChild(row);
    });
}
