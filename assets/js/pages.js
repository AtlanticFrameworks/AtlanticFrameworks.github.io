// Rules page: peace time, tabs and search. Community page: Discord count and team list.
const say = (key, n) => translations[localStorage.getItem('lang') === 'en' ? 'en' : 'de'][key].replace('{n}', n);
const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));

// Same rule as the worker's /api/friedenszeit: active in even hours, German time
function peace(now) {
    const hour = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }).format(now);
    const left = 3600 - now.getUTCMinutes() * 60 - now.getUTCSeconds();
    return { active: hour % 2 === 0, left: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` };
}
console.assert(peace(new Date('2026-12-24T11:59:50Z')).active && peace(new Date('2026-12-24T11:59:50Z')).left === '0:10' && !peace(new Date('2026-07-01T11:00:00Z')).active);

function showPeace() {
    const { active, left } = peace(new Date());
    document.getElementById('peace-now').textContent = say(active ? 'peace.on' : 'peace.off');
    document.getElementById('peace-left').textContent = say('peace.left', left);
}
if (document.getElementById('peace-now')) {
    showPeace();
    setInterval(showPeace, 1000);
}

// One part of the rules at a time, chosen by the address (#funk, #ig-3); the search looks through all parts
const search = document.getElementById('rule-search');
if (search) {
    const parts = [...document.querySelectorAll('.rules > section')];
    const rules = [...document.querySelectorAll('.rule')];
    const tabs = [...document.querySelectorAll('.tools a')];
    const show = () => {
        const words = search.value.trim().toLowerCase();
        const target = document.getElementById(location.hash.slice(1));
        const part = target?.closest('.rules > section') ?? parts[0];
        rules.forEach((r) => { r.hidden = !r.textContent.toLowerCase().includes(words); });
        parts.forEach((p) => { p.hidden = words ? !p.querySelector('.rule:not([hidden])') : p !== part; });
        tabs.forEach((tab) => tab.toggleAttribute('aria-current', !words && tab.hash === `#${part.id}`));
        document.getElementById('rule-none').hidden = parts.some((p) => !p.hidden);
        return target;
    };
    const go = () => { search.value = ''; show()?.scrollIntoView({ behavior: 'instant' }); };
    search.addEventListener('input', show);
    addEventListener('hashchange', go);
    tabs.forEach((tab) => tab.addEventListener('click', () => { if (tab.hash === location.hash) go(); }));
    const label = () => { search.placeholder = say('rules.search'); };
    document.addEventListener('langchange', label);
    label();
    if (location.hash) go(); else show();
}

// Group ranks shown as the team, in this order
const FOUNDERS = ['Group Owner', 'Founders Rank', 'Founders', 'Ownership Team'];
const RANKS = ['Founders', 'Management', 'Administrator', 'Developer', 'Game Moderator'];

async function showStaff(box) {
    const { roles } = await get('/api/roblox/group/roles');
    const wanted = roles.filter((r) => r.memberCount > 0 && [...FOUNDERS, ...RANKS].includes(r.name));
    const lists = await Promise.all(wanted.map((r) => get(`/api/roblox/group/roles/${r.id}/users`)));
    const groups = RANKS.map((rank) => [rank, wanted.flatMap((r, i) => ((FOUNDERS.includes(r.name) ? 'Founders' : r.name) === rank ? lists[i].data ?? [] : []))]).filter(([, people]) => people.length);
    if (!groups.length) throw new Error('empty');
    box.replaceChildren(...groups.flatMap(([rank, people]) => {
        const title = document.createElement('h3');
        title.textContent = rank;
        const list = document.createElement('ul');
        list.className = 'people';
        list.append(...people.map((p) => {
            const link = document.createElement('a');
            link.href = `https://www.roblox.com/users/${Number(p.userId)}/profile`;
            link.target = '_blank';
            link.rel = 'noopener';
            const img = new Image(56, 56);
            img.alt = '';
            img.loading = 'lazy';
            img.src = p.avatarUrl || '/assets/images/logo.png';
            link.append(img, p.displayName);
            const item = document.createElement('li');
            item.append(link);
            return item;
        }));
        return [title, list];
    }));
}
const staff = document.getElementById('staff');
if (staff) {
    showStaff(staff).catch(() => {
        const note = document.createElement('p');
        note.className = 'note';
        note.dataset.i18n = 'com.team.fail';
        note.textContent = say('com.team.fail');
        staff.replaceChildren(note);
    });
    let online = 0;
    const showOnline = () => { document.getElementById('discord-now').textContent = online ? say('com.online', online.toLocaleString('de-DE')) : ''; };
    get('https://discord.com/api/guilds/1117494848891650222/widget.json').then((d) => { online = d.presence_count; showOnline(); }).catch(() => {});
    document.addEventListener('langchange', showOnline);
}
