// รูปสินค้าลอยโค้งไปลงไอคอนตะกร้าบนเมนู (จอใหญ่ = ด้านบน, มือถือ = แถบล่าง)
export const flyToCart = (image) => {
  if (!image || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cart = [...document.querySelectorAll('nav a[href="/cart"] svg')].find((el) => el.getBoundingClientRect().width > 0);
  if (!cart) return;
  const from = image.getBoundingClientRect();
  const to = cart.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);

  const ghost = image.cloneNode();
  ghost.removeAttribute("class");
  ghost.alt = "";
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    objectFit: "contain",
    transform: "none",
    pointerEvents: "none",
    zIndex: 60,
  });
  document.body.append(ghost);
  const lift = Math.min(-60, dy * 0.5 - 60); // จุดสูงสุดของส่วนโค้ง
  ghost
    .animate(
      [
        { transform: "none", opacity: 1 },
        { transform: `translate(${dx * 0.45}px, ${dy > 0 ? -70 : lift}px) scale(0.6) rotate(-8deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.08) rotate(6deg)`, opacity: 0.4 },
      ],
      { duration: 750, easing: "cubic-bezier(0.45, 0, 0.4, 1)" },
    )
    .finished.catch(() => {})
    .then(() => {
      ghost.remove();
      cart.animate([{ transform: "scale(1)" }, { transform: "scale(1.5) rotate(-12deg)" }, { transform: "scale(1)" }], { duration: 380, easing: "ease-out" });
    });
};
