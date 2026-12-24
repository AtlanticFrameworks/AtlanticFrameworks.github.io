// Motion for the public pages: reveals, the vehicle row and fireworks. The page itself scrolls normally.
(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)');

    // Reveals, once per element
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        seen.unobserve(e.target);
    }), { rootMargin: '0px 0px -12% 0px' });
    document.querySelectorAll('[data-rs] > *').forEach((el) => el.style.setProperty('--i', [...el.parentElement.children].indexOf(el)));
    document.querySelectorAll('[data-r], [data-rs]').forEach((el) => seen.observe(el));

    // Vehicle row: normal sideways scrolling, plus two buttons
    const row = document.querySelector('.parade');
    if (row) {
        const buttons = document.querySelectorAll('[data-step]');
        const ends = () => buttons.forEach((b) => {
            b.disabled = b.dataset.step < 0 ? row.scrollLeft < 2 : row.scrollLeft > row.scrollWidth - row.clientWidth - 2;
        });
        buttons.forEach((b) => b.addEventListener('click', () => row.scrollBy({ left: b.dataset.step * row.clientWidth * .7, behavior: calm.matches ? 'auto' : 'smooth' })));
        row.addEventListener('scroll', ends, { passive: true });
        new ResizeObserver(ends).observe(row);
    }

    // Fireworks, drawn only while on screen
    const effects = {
        fireworks(ctx, size) {
            let sparks = [], wait = 0;
            return (dt) => {
                wait -= dt;
                if (wait <= 0) {
                    wait = 1.1 + Math.random() * 1.2;
                    const x = size.w * (.45 + Math.random() * .5), y = size.h * (size.w < 768 ? .03 + Math.random() * .09 : .12 + Math.random() * .3), force = 90 + Math.random() * 90;
                    for (let i = 0; i < 54; i++) {
                        const a = Math.random() * Math.PI * 2, v = force * Math.sqrt(Math.random());
                        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
                    }
                }
                sparks = sparks.filter((s) => (s.life -= dt * .55) > 0);
                for (const s of sparks) {
                    s.vx *= 1 - dt; s.vy += (46 - s.vy) * dt;
                    s.x += s.vx * dt; s.y += s.vy * dt;
                    ctx.fillStyle = `rgb(228 233 240 / ${s.life * .85})`;
                    ctx.fillRect(s.x, s.y, 2.2, 2.2);
                }
            };
        },
    };
    document.querySelectorAll('canvas[data-fx]').forEach((canvas) => {
        const ctx = canvas.getContext('2d'), size = {};
        const draw = effects[canvas.dataset.fx](ctx, size);
        let frame = 0, last = 0;
        const fit = () => {
            const ratio = Math.min(devicePixelRatio, 1.5);
            size.w = canvas.clientWidth; size.h = canvas.clientHeight;
            canvas.width = size.w * ratio; canvas.height = size.h * ratio;
            ctx.scale(ratio, ratio);
        };
        const tick = (now) => {
            const dt = Math.min(.05, (now - last) / 1000);
            last = now;
            ctx.clearRect(0, 0, size.w, size.h);
            draw(dt);
            frame = requestAnimationFrame(tick);
        };
        new ResizeObserver(fit).observe(canvas);
        new IntersectionObserver(([e]) => {
            cancelAnimationFrame(frame);
            if (e.isIntersecting && !calm.matches) { last = performance.now(); frame = requestAnimationFrame(tick); }
        }).observe(canvas);
    });
})();
