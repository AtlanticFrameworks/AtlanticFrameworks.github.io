/**
 * notes.js – Personal Notes Widget + Server Power Operations
 * Loaded by team.html alongside other panel JS files.
 */

// ── Notes State ────────────────────────────────────────────────────────────────
let _notesOpen     = false;
let _notesDirty    = false;
let _notesDebounce = null;

// ── Init (called after login) ──────────────────────────────────────────────────
async function initNotes() {
    try {
        const data = await window.api.getNotes();
        document.getElementById('notes-text').value = data.content ?? '';
        renderPinnedTickets(data.pinnedTickets ?? []);
        updateNotesSavedAt(data.updatedAt);
    } catch (e) {
        console.warn('[Notes] Init failed:', e.message);
    }
    // Show the FAB after init
    const fab = document.getElementById('notes-fab');
    if (fab) fab.style.display = 'flex';
}

// ── Toggle Panel ───────────────────────────────────────────────────────────────
function toggleNotes() {
    const panel = document.getElementById('notes-panel');
    if (!panel) return;
    _notesOpen = !_notesOpen;
    if (_notesOpen) {
        panel.classList.remove('hidden');
        panel.style.display = 'grid';
        document.getElementById('notes-text')?.focus();
    } else {
        panel.classList.add('hidden');
        panel.style.display = '';
        // Auto-save on close if dirty
        if (_notesDirty) saveNotes();
    }
}

// ── Dirty tracking ─────────────────────────────────────────────────────────────
function markNotesDirty() {
    _notesDirty = true;
    const statusEl = document.getElementById('notes-status');
    if (statusEl) statusEl.textContent = 'Nicht gespeichert…';

    clearTimeout(_notesDebounce);
    _notesDebounce = setTimeout(saveNotes, 2000); // Auto-save after 2s idle
}

// ── Save ───────────────────────────────────────────────────────────────────────
async function saveNotes() {
    if (!_notesDirty) return;
    const content = document.getElementById('notes-text')?.value ?? '';
    const statusEl = document.getElementById('notes-status');
    if (statusEl) statusEl.textContent = 'Speichern…';

    try {
        const data = await window.api.saveNotes(content);
        _notesDirty = false;
        if (statusEl) statusEl.textContent = 'Gespeichert';
        renderPinnedTickets(data.pinnedTickets ?? []);
        updateNotesSavedAt(new Date().toISOString());
    } catch (e) {
        if (statusEl) statusEl.textContent = 'Fehler beim Speichern';
        console.error('[Notes] Save error:', e.message);
    }
}

function updateNotesSavedAt(isoDate) {
    const el = document.getElementById('notes-saved-at');
    if (!el || !isoDate) return;
    el.textContent = new Date(isoDate).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

// ── Render Pinned Tickets ──────────────────────────────────────────────────────
function renderPinnedTickets(pins) {
    const section = document.getElementById('notes-pins-section');
    const list    = document.getElementById('notes-pins');
    const badge   = document.getElementById('notes-pin-badge');

    if (!section || !list) return;

    if (badge) {
        if (pins.length > 0) {
            badge.textContent = String(pins.length);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    if (!pins.length) {
        section.style.display = 'none';
        return;
    }

    section.style.display = '';
    list.innerHTML = pins.map(p => `
        <div>
            <span><b>${_esc(p.targetUsername)}</b>, ${_esc(p.type)}<br><small class="dim">${_esc(p.incidentId)}</small></span>
            <button type="button" class="icon-btn" onclick="unpinTicket(${_arg(p.incidentId)})" aria-label="Lösen" title="Lösen">${_ico('pin-off')}</button>
        </div>`).join('');
}

// ── Pin / Unpin ────────────────────────────────────────────────────────────────
async function pinTicketToNotes(caseId, incidentId, type, targetUsername, createdAt) {
    try {
        const data = await window.api.pinTicket({ caseId, incidentId, type, targetUsername, createdAt });
        renderPinnedTickets(data.pinnedTickets ?? []);
        // Ensure notes panel shows current pins
        if (!_notesOpen) toggleNotes();
        showStatus && showStatus(`Fall ${incidentId} an Notizen angepinnt.`, 'success');
    } catch (e) {
        showStatus && showStatus(`Fehler beim Anheften: ${e.message}`, 'error');
    }
}

async function unpinTicket(incidentId) {
    try {
        const data = await window.api.unpinTicket(incidentId);
        renderPinnedTickets(data.pinnedTickets ?? []);
    } catch (e) {
        console.error('[Notes] Unpin error:', e.message);
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// SERVER POWER OPERATIONS
// ══════════════════════════════════════════════════════════════════════════════

/** Called by shutdown button on each server card in the radar grid. */
function confirmShutdownServer(jobId, playerCount) {
    showConfirm('Server herunterfahren?', `Server ${jobId.slice(0, 8)} mit ${playerCount} Spielern wird sofort gestoppt.`, async () => {
        try {
            await window.api.shutdownServer(jobId);
            showStatus('Server wird heruntergefahren.', 'success');
        } catch (e) {
            showStatus(`Fehler: ${e.message}`, 'error');
        }
    }, 'Herunterfahren', true);
}

/** Opens the Restart All confirmation modal. */
function confirmRestartAll() {
    const modal = document.getElementById('restart-confirm-modal');
    if (!modal) return;
    document.getElementById('restart-extra-protect').value = '';
    modal.classList.remove('hidden');
}

function closeRestartConfirm() {
    const modal = document.getElementById('restart-confirm-modal');
    if (modal) modal.classList.add('hidden');
}

async function executeRestartAll() {
    const raw = document.getElementById('restart-extra-protect')?.value ?? '';
    const extraProtectedJobIds = raw.split('\n').map(s => s.trim()).filter(Boolean);

    const btn = document.getElementById('restart-all-submit');
    if (btn) { btn.disabled = true; btn.textContent = 'Wird gesendet...'; }

    try {
        const data = await window.api.restartAllServers(extraProtectedJobIds);
        closeRestartConfirm();
        showStatus && showStatus(data.message ?? 'Restart-Signal gesendet.', 'success');
    } catch (e) {
        showStatus && showStatus(`Fehler: ${e.message}`, 'error');
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Jetzt neu starten'; }
    }
}
