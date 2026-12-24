// Shared by the staff pages (team, division, ...). Load it on every page with body class "staff".

// Lucide icon from our own sprite, assets/images/site/icons.svg
const _ico = name => `<svg class="ico" aria-hidden="true"><use href="/assets/images/site/icons.svg#${name}"/></svg>`;

// The window that asks before something is deleted or sent
function showConfirm(title, body, onConfirm, okText = 'Bestätigen', danger = false) {
    let modal = document.getElementById('confirm-modal');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `
        <div id="confirm-modal" class="modal hidden" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body">
            <div class="box">
                <h3 id="confirm-title"></h3>
                <p id="confirm-body"></p>
                <div class="btns"><button type="button" class="plate quiet" onclick="closeConfirm()">Abbrechen</button><button type="button" class="plate" id="confirm-ok"></button></div>
            </div>
        </div>`);
        modal = document.getElementById('confirm-modal');
    }
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-body').textContent = body;
    const ok = document.getElementById('confirm-ok');
    ok.textContent = okText;
    ok.classList.toggle('danger', danger);
    ok.onclick = () => { closeConfirm(); onConfirm(); };
    modal.classList.remove('hidden');
    ok.focus();
}

function closeConfirm() { document.getElementById('confirm-modal')?.classList.add('hidden'); }

// A click beside the box or Escape closes any window
document.addEventListener('mousedown', e => { if (e.target.classList?.contains('modal')) e.target.classList.add('hidden'); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal:not(.hidden)').forEach(m => m.classList.add('hidden')); });

// Phone: the menu lies over the page
function toggleSidebar(open) {
    const isOpen = document.getElementById('sidebar')?.classList.toggle('open', open);
    const btn = document.getElementById('sidebar-toggle');
    if (btn) { btn.innerHTML = _ico(isOpen ? 'x' : 'menu'); btn.setAttribute('aria-label', isOpen ? 'Menü schließen' : 'Menü'); btn.setAttribute('aria-expanded', String(!!isOpen)); }
}
