// assets/js/management.js

let _availableRoles = null;

async function getAvailableRoles() {
    if (_availableRoles) return _availableRoles;
    try {
        const data = await window.api.getRoles();
        _availableRoles = data.roles ?? [];
    } catch { _availableRoles = []; }
    return _availableRoles;
}

// ── Load & Render ──────────────────────────────────────────────────────────────

async function loadStaffManagement() {
    const tbody = document.getElementById('mgmt-table-body');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5"><div class="wait">Team wird geladen</div></td></tr>';

    _availableRoles = null;

    try {
        const [staffData] = await Promise.all([
            window.api.getStaffManagement(),
            getAvailableRoles(),
        ]);
        renderStaffManagement(staffData.staff);
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="5">Fehler: ${_esc(e.message)}</td></tr>`;
    }
}

function renderStaffManagement(staffList) {
    const tbody = document.getElementById('mgmt-table-body');
    if (!staffList || staffList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5">Keine Mitarbeiter gefunden.</td></tr>';
        return;
    }

    const rows = staffList.map(s => {
        const lastSeen = s.last_seen ? new Date(s.last_seen).toLocaleDateString('de-DE') : 'Unbekannt';

        return `
        <tr data-uid="${s.id}">
            <td><div class="person">
                <img src="${_esc(s.avatarUrl || '/assets/images/logo.png')}" alt="" onerror="this.onerror=null;this.src='/assets/images/logo.png'">
                <div><b>${_esc(s.username)}</b><small>ID ${_esc(s.roblox_id)}</small></div>
            </div></td>
            <td data-l="Rollen"><span id="custom-roles-${s.id}">${_roleTags(s.customRoles)}</span></td>
            <td data-l="Zuletzt da">${lastSeen}</td>
            <td data-l="Region"><span>${s.regionLocked ? `Nur ${_esc(s.loginRegion ?? '?')} <button type="button" class="link" onclick="resetRegionPrompt(${s.id}, ${_arg(s.username)}, ${_arg(s.loginRegion)})">Freigeben</button>` : 'Offen'}</span></td>
            <td><div class="btns">
                <button type="button" class="plate quiet small" data-roles="${_esc(JSON.stringify(s.customRoles ?? []))}" onclick="openRoleAssign(${s.id}, ${_arg(s.username)}, JSON.parse(this.dataset.roles))">${_ico('user-cog')}Rollen</button>
                <button type="button" class="plate quiet small" onclick="openActivityModal(${s.id}, ${_arg(s.username)})">${_ico('activity')}Aktivität</button>
            </div></td>
        </tr>`;
    }).join('');

    tbody.innerHTML = rows;
    filterManagement(); // keep the search after a reload
}

function filterManagement() {
    const q = (document.getElementById('mgmt-search')?.value ?? '').trim().toLowerCase();
    document.querySelectorAll('#mgmt-table-body tr[data-uid]').forEach(tr => {
        tr.classList.toggle('hidden', !tr.querySelector('b').textContent.toLowerCase().includes(q));
    });
}

// Role names as tags; the dot is the colour the role has in the database
function _roleTags(roles) {
    if (!roles?.length) return '<span class="dim">Kein Rang</span>';
    return roles.map(r => `<span class="tag"><span class="dot" style="background:${_esc(r.color)}"></span> ${_esc(r.name)}</span>`).join(' ');
}

// ── Region Reset ──────────────────────────────────────────────────────────────

function resetRegionPrompt(id, username, region) {
    const regionHint = region ? ` (${region})` : '';
    showConfirm(`Region von ${username} freigeben?`, `Die Bindung${regionHint} wird gelöscht. Beim nächsten Login wird die neue Region gespeichert.`, () => {
        window.api.resetStaffIp(id)
            .then(() => { showStatus(`Region von ${username} freigegeben.`, 'success'); loadStaffManagement(); })
            .catch(e => showStatus(`Fehler: ${e.message}`, 'error'));
    }, 'Freigeben');
}

// ── Role Assignment Modal ──────────────────────────────────────────────────────

async function openRoleAssign(userId, username, currentRoles) {
    const modal = document.getElementById('role-assign-modal');
    if (!modal) return;

    document.getElementById('ram-username').textContent = username;
    document.getElementById('ram-user-id').textContent  = userId;

    const listEl = document.getElementById('ram-role-list');
    listEl.innerHTML = '<p class="wait">Rollen werden geladen</p>';
    modal.classList.remove('hidden');

    try {
        const allRoles = await getAvailableRoles();
        if (!allRoles.length) {
            listEl.innerHTML = '<p class="dim">Es gibt noch keine Rollen. Lege sie zuerst unter Datenbank an.</p>';
            return;
        }

        const assignedIds = new Set((currentRoles ?? []).map(r => r.role_id ?? r.id));

        listEl.innerHTML = allRoles.map(role => {
            const assigned = assignedIds.has(role.id);
            return `
            <div>
                <span><span class="dot" style="background:${_esc(role.color)}"></span> ${_esc(role.name)}</span>
                <button type="button" class="plate quiet small" id="role-btn-${userId}-${role.id}" onclick="toggleUserRole(${userId}, ${role.id}, ${assigned}, ${_arg(username)}, ${_arg(role.name)})">${assigned ? 'Entfernen' : 'Zuweisen'}</button>
            </div>`;
        }).join('');
    } catch (e) {
        listEl.innerHTML = `<p>Fehler: ${_esc(e.message)}</p>`;
    }
}

async function toggleUserRole(userId, roleId, isAssigned, username, roleName) {
    const btn = document.getElementById(`role-btn-${userId}-${roleId}`);
    if (btn) { btn.disabled = true; btn.textContent = '...'; }

    try {
        if (isAssigned) {
            await window.api.removeRoleFromUser(userId, roleId);
            showStatus?.(`Rolle "${roleName}" von ${username} entfernt.`, 'success');
        } else {
            await window.api.assignRoleToUser(userId, roleId);
            showStatus?.(`Rolle "${roleName}" ${username} zugewiesen.`, 'success');
        }
        const userData = await window.api.getUserRoles(userId);
        const nowAssigned = (userData.roles ?? []).some(r => r.id === roleId);
        if (btn) {
            btn.disabled = false;
            btn.textContent = nowAssigned ? 'Entfernen' : 'Zuweisen';
            btn.setAttribute('onclick', `toggleUserRole(${userId}, ${roleId}, ${nowAssigned}, ${JSON.stringify(username)}, ${JSON.stringify(roleName)})`);
        }
        refreshUserRoleBadges(userId, userData.roles ?? []);
    } catch (e) {
        showStatus?.(`Fehler: ${e.message}`, 'error');
        if (btn) { btn.disabled = false; btn.textContent = isAssigned ? 'Entfernen' : 'Zuweisen'; }
    }
}

function refreshUserRoleBadges(userId, roles) {
    const el = document.getElementById(`custom-roles-${userId}`);
    if (!el) return;
    el.innerHTML = _roleTags(roles);
    const btn = el.closest('tr').querySelector('[data-roles]'); // the next click must know the new roles
    if (btn) btn.dataset.roles = JSON.stringify(roles);
}

function closeRoleAssignModal() {
    document.getElementById('role-assign-modal')?.classList.add('hidden');
}

// ── Activity Modal ─────────────────────────────────────────────────────────────

async function openActivityModal(userId, username) {
    const modal = document.getElementById('activity-modal');
    if (!modal) return;

    document.getElementById('am-username').textContent = username;
    document.getElementById('am-body').innerHTML = '<p class="wait">Wird geladen</p>';
    modal.classList.remove('hidden');

    try {
        const d = await window.api.getUserActivity(userId);

        const fmtSec = s => { const h = Math.floor(s/3600), m = Math.floor((s%3600)/60); return `${h}h ${m}m`; };

        const activityHtml = d.recentActivity.length
            ? d.recentActivity.map(l => `<div><span>${new Date(l.createdAt).toLocaleDateString('de-DE')}</span><span>${_esc(actionText(l.action, l.resourceId))}</span></div>`).join('')
            : '<p class="dim">Noch keine Aktivität.</p>';

        document.getElementById('am-body').innerHTML = `
            <p>${_roleTags(d.customRoles)}</p>
            <div class="figures" style="margin:1rem 0">
                <div><b>${d.shiftStats.totalShifts}</b><span>Schichten</span></div>
                <div><b>${fmtSec(d.shiftStats.totalSeconds)}</b><span>Dienstzeit</span></div>
                <div><b>${d.caseStats.total}</b><span>Fälle</span></div>
                <div><b>${d.caseStats.bans}</b><span>Bans</span></div>
            </div>
            <div class="pairs scroll">${activityHtml}</div>`;
    } catch (e) {
        document.getElementById('am-body').innerHTML =
            `<p>Fehler: ${_esc(e.message)}</p>`;
    }
}

function closeActivityModal() {
    document.getElementById('activity-modal')?.classList.add('hidden');
}
