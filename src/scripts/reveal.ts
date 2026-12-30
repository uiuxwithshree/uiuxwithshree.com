/** Marks [data-reveal] elements as seen, once. */
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.setAttribute('data-seen', ''); seen.unobserve(e.target); }
}, { rootMargin: '0px 0px -18% 0px', threshold: 0.12 });
document.querySelectorAll('[data-reveal]').forEach((el) => seen.observe(el));
