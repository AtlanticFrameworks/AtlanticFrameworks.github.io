async function loadComponent(elementId, filePath) {
    const element = document.getElementById(elementId);
    if (!element) return;

    try {
        const response = await fetch(filePath);
        if (response.ok) {
            const html = await response.text();
            element.innerHTML = html;

            // Re-run scripts if necessary (e.g. lucide icons need to be re-initialized)
            if (typeof lucide !== 'undefined') {
                lucide.createIcons();
            }

            // Re-run i18n
            const savedLang = localStorage.getItem('lang') || 'de';
            if (typeof setLanguage === 'function') {
                setLanguage(savedLang);
            }

            // Highlight active link
            const currentPath = window.location.pathname.split('/').pop() || 'index';
            const navLinks = element.querySelectorAll('nav a');
            navLinks.forEach(link => {
                if (link.getAttribute('href') === currentPath.replace('.html', '')) {
                    link.setAttribute('aria-current', 'page');
                    link.classList.add('text-white');
                    link.classList.remove('text-gray-400');
                    const span = link.querySelector('span');
                    if (span) span.style.width = '100%';
                }
            });

        } else {
            console.warn(
                `[components] Failed to load "${filePath}" — ` +
                `HTTP ${response.status} ${response.statusText}. ` +
                `Check that the file exists with a .html extension and is reachable from the server.`
            );
        }
    } catch (error) {
        console.warn(`[components] Network error loading "${filePath}":`, error.message);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    loadComponent('navbar-container', document.getElementById('navbar-container')?.dataset.src || 'assets/components/header.html').then(() => solid());
    loadComponent('footer-container', document.getElementById('footer-container')?.dataset.src || 'assets/components/footer.html');

    // new public header (site-header.html): solid background after scrolling, menu on small screens
    const solid = () => document.querySelector('.top')?.classList.toggle('solid', scrollY > 40);
    addEventListener('scroll', solid, { passive: true });
    document.addEventListener('click', (e) => {
        const button = e.target.closest('.menu-btn');
        if (button) button.setAttribute('aria-expanded', document.querySelector('.top').classList.toggle('open'));
    });
});
