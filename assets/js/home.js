// Home page: unit picker and live numbers. Unit texts and helpers are in units.js.
let unit = 'bundeswehr'; // open to everyone, so no price is the first thing you see
let live = null;      // /api/live, null until it answered (or when it failed)
let discord = null;

function renderUnit() {
    const u = UNITS[unit];
    const [name, desc] = u[lang()];
    $('unit-name').textContent = name;
    $('unit-desc').textContent = desc;

    const duty = live?.units?.[unit];
    $('unit-duty').hidden = !duty;
    if (duty) $('unit-duty').textContent = t('unit.duty', duty);

    $('unit-action').replaceChildren(...unitAccess(u, live));
}

function selectUnit(tab, focus) {
    unit = tab.dataset.unit;
    document.querySelectorAll('.pick button').forEach((b) => {
        b.setAttribute('aria-selected', b === tab);
        b.tabIndex = b === tab ? 0 : -1;
    });
    $('unit-panel').setAttribute('aria-labelledby', tab.id);
    const img = $('unit-img');
    img.src = `/assets/images/site/unit-${unit}.webp`;
    img.classList.remove('in');
    void img.offsetWidth; // restart the animation
    img.classList.add('in');
    if (focus) tab.focus({ preventScroll: true });
    renderUnit();
}

function renderLive() {
    const busy = live?.playing >= 20; // a small number puts people off, so it is not shown
    $('live-main').textContent = busy ? t('live.now', live.playing) : t('live.fallback');
    $('live-side').textContent = [
        live?.event && t('live.event', live.event),
        busy && live.servers && t('live.servers', live.servers),
        live?.visits && t('live.visits', live.visits),
        live?.rating && t('live.rating', live.rating),
        discord && t('live.discord', discord),
    ].filter(Boolean).join(' · ');
}

async function refreshLive() {
    if (document.hidden) return;
    live = (await getJson('/api/live')) ?? live;
    renderLive();
    renderUnit();
}

document.addEventListener('DOMContentLoaded', () => {
    const tabs = [...document.querySelectorAll('.pick button')];
    tabs.forEach((tab, i) => {
        tab.tabIndex = tab.dataset.unit === unit ? 0 : -1;
        tab.addEventListener('click', () => selectUnit(tab));
        tab.addEventListener('keydown', (e) => {
            const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (!step) return;
            e.preventDefault();
            selectUnit(tabs[(i + step + tabs.length) % tabs.length], true);
        });
    });

    // The New Year event ends in the game on 10 January 2027
    if (Date.now() >= Date.parse('2027-01-11T00:00:00+01:00')) $('neujahr').remove();

    renderUnit();
    refreshLive();
    setInterval(refreshLive, 60000);
    getJson('https://discord.com/api/guilds/1117494848891650222/widget.json').then((d) => {
        discord = d?.presence_count;
        renderLive();
    });
});
document.addEventListener('langchange', () => { renderUnit(); renderLive(); });
