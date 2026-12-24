// Units page: who is on duty (numbers only, never names) and one window per unit, opened by its #address.
let live = null;
const box = $('unit-box');
const cards = [...document.querySelectorAll('.squad a')];

function dutyText(id) {
    if (!live?.units) return ''; // no report from the game: show nothing rather than a wrong zero
    return live.units[id] ? t('unit.duty', live.units[id]) : t('unit.empty');
}

function renderCards() {
    cards.forEach((card) => {
        const id = card.hash.slice(1);
        card.querySelector('b').textContent = UNITS[id][lang()][0];
        const duty = card.querySelector('span');
        duty.textContent = dutyText(id);
        duty.classList.toggle('on', Boolean(live?.units?.[id]));
    });
    const total = Object.values(live?.units ?? {}).reduce((a, b) => a + b, 0);
    $('units-live').textContent = total ? t('units.total', total) : '';
}

function renderBox() {
    const id = location.hash.slice(1);
    if (!Object.hasOwn(UNITS, id)) return box.open && box.close();
    const u = UNITS[id];
    const [name, desc] = u[lang()];
    $('box-img').src = `/assets/images/site/unit-${id}.webp`;
    $('box-name').textContent = name;
    $('box-duty').textContent = dutyText(id);
    $('box-desc').textContent = desc;
    $('box-does').replaceChildren(...u.does[lang()].map((line) => {
        const item = document.createElement('li');
        item.textContent = line;
        return item;
    }));
    $('box-call').textContent = u.call ? t('units.call', String(u.call)) : '';
    $('box-rules').hidden = !u.rules;
    $('box-rules').href = `/regelwerk#${u.rules}`;
    $('box-action').replaceChildren(...unitAccess(u, live));
    if (!box.open) box.showModal();
}

async function refresh() {
    if (document.hidden) return;
    live = (await getJson('/api/live')) ?? live;
    renderCards();
    if (box.open) renderBox();
}

box.addEventListener('close', () => history.replaceState(null, '', location.pathname));
box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.close')) box.close(); });
addEventListener('hashchange', renderBox);
document.addEventListener('langchange', () => { renderCards(); if (box.open) renderBox(); });
renderCards();
renderBox();
refresh();
setInterval(refresh, 60000);
