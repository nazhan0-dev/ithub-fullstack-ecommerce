// การเคลื่อนไหวของเวที: เลื่อนทีละชิ้น ลาก และปัด
// แก้ style ของ DOM โดยตรงทุกเฟรม (ไม่ผ่าน React state) เพื่อให้ลื่น
const STIFFNESS = 80;
const DAMPING = 2 * Math.sqrt(STIFFNESS); // หยุดพอดี ไม่เด้งเลย
const EPS = 5e-4;

const mod = (a, n) => ((a % n) + n) % n;

// ระยะสั้นที่สุดบนวง เช่น ชิ้น 8 -> 1 คือ +1
const shortest = (distance, size) => {
  const d = mod(distance, size);
  return d > size / 2 ? d - size : d;
};

export const createRunway = ({ root, stage, onIndex, onDrag }) => {
  const bodies = [...stage.querySelectorAll(".rw-body")];
  const count = bodies.length;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  let target = 0, current = still.matches ? 0 : -0.6, velocity = 0;
  let frame = 0, lastTime = 0;
  let drag = null, dragEnd = -Infinity;

  const render = () => {
    const front = mod(Math.round(target), count);
    bodies.forEach((body, i) => {
      const offset = shortest(i - current, count);
      const away = Math.min(Math.abs(offset), 1);
      const opacity = Math.max(0, 1 - away * 1.7); // จางหมดก่อนชิ้นใหม่เข้ามา ไม่ซ้อนกัน
      body.style.transform = `translate3d(${offset * 62}%, 0, 0) scale(${1 - away * 0.12})`;
      body.style.opacity = opacity.toFixed(3);
      body.style.visibility = opacity < 0.02 ? "hidden" : "visible";
      body.style.zIndex = i === front ? 2 : 1;
    });
  };

  const tick = (time) => {
    const dt = lastTime ? Math.min(0.25, (time - lastTime) / 1000) : 1 / 60;
    lastTime = time;
    if (still.matches) {
      current = target;
      velocity = 0;
    } else {
      // แบ่งเป็นช่วงสั้น ๆ: เครื่องช้าก็ใช้เวลาเท่าเดิม แค่เฟรมน้อยลง
      const steps = Math.ceil(dt * 200);
      for (let i = 0; i < steps; i++) {
        velocity += ((-STIFFNESS * (current - target) - DAMPING * velocity) * dt) / steps;
        current += (velocity * dt) / steps;
      }
    }
    const settled = Math.abs(current - target) < EPS && Math.abs(velocity) < EPS;
    if (settled) {
      current = target;
      velocity = 0;
      lastTime = 0;
    }
    render();
    frame = settled ? 0 : requestAnimationFrame(tick);
  };
  const kick = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  const moveTo = (position) => {
    target = position;
    onIndex(mod(position, count));
    kick();
  };
  const next = () => moveTo(Math.round(target) + 1);
  const prev = () => moveTo(Math.round(target) - 1);
  const go = (index) => {
    const from = Math.round(target);
    const distance = shortest(index - from, count);
    // ข้ามหลายชิ้น -> เข้าจากชิ้นข้าง ๆ เลย ไม่ไล่ผ่านทุกชิ้น
    if (Math.abs(distance) > 1) current = from + distance - Math.sign(distance) * 0.6;
    moveTo(from + distance);
  };

  // ---------- เมาส์ / นิ้ว ----------
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: Math.round(target), lastX: e.clientX, lastT: e.timeStamp, v: 0, active: false };
  };
  const onPointerMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (drag = null); // เลื่อนหน้าแนวตั้ง
      if (Math.abs(dx) < 8) return;
      drag.active = true;
      stage.classList.add("is-dragging");
      onDrag(true);
    }
    drag.v = (e.clientX - drag.lastX) / Math.max(1, e.timeStamp - drag.lastT);
    drag.lastX = e.clientX;
    drag.lastT = e.timeStamp;
    const moved = -dx / Math.max(200, stage.clientWidth * 0.8);
    target = drag.from + Math.max(-1, Math.min(1, moved));
    kick();
  };
  const onPointerUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { active, from, v, x } = drag;
    drag = null;
    if (!active) return;
    dragEnd = performance.now();
    stage.classList.remove("is-dragging");
    onDrag(false);
    const dx = e.clientX - x;
    moveTo(Math.abs(v) > 0.3 || Math.abs(dx) > 60 ? from - Math.sign(dx) : from);
  };
  // ปล่อยลากบนตัวสินค้า -> ไม่ใช่การกดลิงก์
  const onClick = (e) => {
    if (performance.now() - dragEnd < 80) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // ความกว้างจอไม่รวมแถบเลื่อน (100vw รวมแถบเลื่อน ทำให้หน้าเลื่อนซ้ายขวาได้)
  const measure = () =>
    root.style.setProperty("--rw-vw", `${document.documentElement.clientWidth}px`);

  const listeners = [
    [stage, "pointerdown", onPointerDown],
    [stage, "click", onClick, true],
    [window, "pointermove", onPointerMove],
    [window, "pointerup", onPointerUp],
    [window, "pointercancel", onPointerUp],
  ];
  listeners.forEach(([el, type, fn, capture]) => el.addEventListener(type, fn, capture));
  const resize = new ResizeObserver(measure);
  resize.observe(document.documentElement);
  measure();
  kick();

  return {
    next,
    prev,
    go,
    destroy: () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      listeners.forEach(([el, type, fn, capture]) => el.removeEventListener(type, fn, capture));
    },
  };
};
