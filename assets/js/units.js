// Units: texts, access and small helpers. Used by the start page (home.js) and the units page (einheiten.js).
const UNITS = {
    zivilist: { de: ['Zivilist', 'Du lebst in und um die Kaserne, arbeitest, mietest E-Roller und gehst Döner essen.'], en: ['Civilian', 'Live in and around the barracks, work, rent e-scooters and go for a kebab.'], does: { de: ["Mit der App Rolt einen E-Roller mieten", "Im Waffenladen einkaufen", "Mit Aktien und Krypto handeln"], en: ["Rent an e-scooter with the Rolt app", "Shop at the gun store", "Trade stocks and crypto"] } },
    bundeswehr: { de: ['Bundeswehr', 'Hier beginnt deine Laufbahn: Ausbildungen bestehen, Dienstgrad verdienen, Verantwortung übernehmen.'], en: ['Bundeswehr', 'Your career starts here: pass trainings, earn your rank, take responsibility.'], does: { de: ["Ausbildungen in der Ausbildung-App buchen", "Ein eigenes Bett in der Kaserne bekommen", "Dein Dienstgrad gilt in allen militärischen Teams"], en: ["Book trainings in the training app", "Get your own bed in the barracks", "Your rank counts in every military team"] } },
    logistik: { de: ['Logistiktruppe', 'Du sorgst für Nachschub und Transport und sicherst Baustellen und Straßen mit Absperrungen.'], en: ['Logistics', 'Handle supply and transport and secure roads and sites with barriers.'], rank: 4, does: { de: ["Leitkegel, Barrieren, Zäune und Schilder aufstellen", "Nachschub und Transport sichern"], en: ["Set up cones, barriers, fences and signs", "Keep supplies and transport going"] } },
    abc: { de: ['ABC-Abwehrtruppe', 'Wenn Gefahrstoffe austreten, gehst du im Schutzanzug hinein, misst und dekontaminierst.'], en: ['CBRN Defence', 'When hazardous substances leak, you go in with a protective suit, measure and decontaminate.'], rank: 9, pass: 2124121038, does: { de: ["Gefahrstoffe erkunden, absperren und messen", "Den Stoff bestimmen und das Gegenmittel mischen", "Zu mehreren an einer Lage arbeiten"], en: ["Scout, cordon off and measure hazardous substances", "Identify the substance and mix the antidote", "Work on an incident as a team"] }, call: 1130 },
    feldjaeger: { de: ['Feldjäger', 'Die Militärpolizei: Kontrollen am Tor, Spuren am Tatort, Fahndung und Festnahme.'], en: ['Military Police', 'Checks at the gate, evidence at the scene, manhunts and arrests.'], pass: 2124079106, does: { de: ["Hülsen und Fingerabdrücke sichern und vergleichen", "Atemtest, Schnelltest und Durchsuchung", "Gesuchte festnehmen und in Haft bringen"], en: ["Secure and compare casings and fingerprints", "Breath tests, drug tests and searches", "Arrest wanted people and take them into custody"] }, call: 1110, rules: 'div-1' },
    sani: { de: ['Sanitätsdienst', 'Du untersuchst Verletzte, stellst die Diagnose und holst Bewusstlose zurück.'], en: ['Medical Service', 'Examine the injured, make the diagnosis and bring the unconscious back.'], pass: 2123755417, does: { de: ["Puls, Blutdruck und Atmung messen", "Selbst die Diagnose stellen und behandeln", "Bewusstlose wiederbeleben"], en: ["Measure pulse, blood pressure and breathing", "Make the diagnosis and treat it yourself", "Revive the unconscious"] }, call: 1120, rules: 'div-4' },
    ksk: { de: ['Kommando Spezialkräfte', 'Für die Lagen, die sonst niemand löst: mit HK416, MP7 und Nachtsichtgerät.'], en: ['Special Forces', 'For the situations nobody else can solve: with HK416, MP7 and night vision.'], pass: 2125549595, does: { de: ["Bei Angriffen am Haupttor helfen", "Sich auf dem ganzen Gelände frei bewegen", "Die eigene Identität geheim halten"], en: ["Help at the main gate during attacks", "Move freely across the whole base", "Keep your identity secret"] }, rules: 'div-5' },
    wachbtl: { de: ['Wachbataillon', 'Du bewachst die Kaserne und führst den Kar98k mit eigenen Exerzierkommandos vor.'], en: ['Guard Battalion', 'Guard the barracks and perform rifle drill with the Kar98k.'], pass: 2126462881, does: { de: ["Das Haupttor sichern", "Mit dem Kar98k exerzieren", "Bei Angriffen Verstärkung rufen"], en: ["Secure the main gate", "Perform drill with the Kar98k", "Call for backup during attacks"] }, rules: 'div-2' },
    marine: { de: ['Marine', 'Vom Schlauchboot bis zur Fregatte: Dein Dienst findet auf dem Wasser statt.'], en: ['Navy', 'From inflatable boat to frigate: your duty is on the water.'], pass: 2123755413, does: { de: ["Schlauchboot, Spähboot, Wachboot und Fregatte fahren", "Radar und Bordgeschütze bedienen", "Mit dem U-Boot tauchen"], en: ["Drive inflatable, scout and patrol boats and the frigate", "Operate radar and deck guns", "Dive with the submarine"] }, rules: 'div-6' },
    raider: { de: ['Raider', 'Die Gegenseite. Du überfällst Waffenkammer und Geldkammer und musst rechtzeitig verschwinden.'], en: ['Raider', 'The other side. Rob the armoury and the vault, then get out in time.'], pass: 2126718824, does: { de: ["Waffenkammer und Geldkammer ausrauben", "Terminal hacken und Spinde aufbohren", "Geiseln nehmen und verhandeln"], en: ["Rob the armoury and the vault", "Hack the terminal and drill the lockers", "Take hostages and negotiate"] }, rules: 'div-7' },
    un: { de: ['United Nations', 'Friedenssicherung mit eigenen Fahrzeugen, blauem Barett und eigener Ausrüstung.'], en: ['United Nations', 'Peacekeeping with your own vehicles, blue beret and equipment.'], pass: 2123803188, does: { de: ["Verhandeln, bevor Waffen benutzt werden", "Mit Erlaubnis am Tor unterstützen"], en: ["Negotiate before weapons are used", "Support the gate when allowed"] }, rules: 'div-8' },
    klw: { de: ['Kommando Luftwaffe', 'Eurofighter und F-35: Fahrwerk, Radar und Täuschkörper bedienst du selbst.'], en: ['Air Force Command', 'Eurofighter and F-35: you handle landing gear, radar and flares yourself.'], pass: 2124077045, does: { de: ["Eurofighter Typhoon und F-35 fliegen", "Raketen, Bomben und Täuschkörper einsetzen"], en: ["Fly the Eurofighter Typhoon and F-35", "Use missiles, bombs and flares"] } },
};
const PLAY_URL = 'https://www.roblox.com/games/84851948966299/Bundeswehr-Roleplay';

const $ = (id) => document.getElementById(id);
const lang = () => (localStorage.getItem('lang') === 'en' ? 'en' : 'de');
const num = (n) => n.toLocaleString(lang() === 'en' ? 'en-GB' : 'de-DE');
const t = (key, n) => translations[lang()][key].replace('{n}', typeof n === 'number' ? num(n) : n);
const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);

// Button and one line on how to get into the unit
function unitAccess(u, live) {
    const link = document.createElement('a');
    link.className = 'plate';
    link.target = '_blank';
    link.rel = 'noopener';
    link.href = u.pass ? `https://www.roblox.com/game-pass/${u.pass}/` : PLAY_URL;
    link.textContent = t(u.pass ? 'unit.buy' : 'unit.join');
    const price = live?.prices?.[u.pass];
    const text = document.createElement('span');
    text.textContent = [price && t('unit.price', price), u.rank && t(`unit.rank${u.rank}`), !u.pass && !u.rank && t('unit.free')].filter(Boolean).join(' · ');
    return [link, text];
}
