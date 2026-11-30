/* ====== SMOOTH SCROLL ====== */
const lenis = new Lenis({
    smoothWheel: true,
    lerp: 0.08,
    wheelMultiplier: 1,
});

function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
}

requestAnimationFrame(raf);