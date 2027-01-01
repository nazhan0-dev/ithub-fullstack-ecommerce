// เลือกสินค้าขึ้นเวที "เลือกชิ้นที่ใช่" บนหน้าแรก — สินค้าที่เพิ่มในหลังร้านขึ้นเองโดยไม่ต้องแก้โค้ด
const NEW_COUNT = 4; // สินค้าใหม่ล่าสุด
const TOTAL = 8; // ที่เหลือเป็นสินค้าขายดี

// หมวดที่ใช้คู่กัน เรียงตามความเข้ากัน (ชื่อหมวดตัวพิมพ์เล็ก)
// หมวดที่ไม่อยู่ในนี้จะใช้สินค้าขายดีจากหมวดอื่นแทน
const PAIRS = {
  monitor: ["mouse", "keyboard", "earphones"],
  mouse: ["keyboard", "monitor", "earphones"],
  keyboard: ["mouse", "monitor", "earphones"],
  earphones: ["mouse", "monitor", "keyboard"],
  cpu: ["mainboard", "monitor", "mouse"],
  mainboard: ["cpu", "monitor", "keyboard"],
  macbook: ["mouse", "monitor", "phone"],
  notbook: ["mouse", "earphones", "printer"],
  notebook: ["mouse", "earphones", "printer"],
  "computer set": ["monitor", "keyboard", "mouse"],
  phone: ["macbook", "router internet"],
  printer: ["notbook", "notebook", "router internet"],
  "router internet": ["macbook", "phone", "printer"],
};

const categoryOf = (p) => (p.category?.name || "").trim().toLowerCase();
const canShow = (p) => p.quantity > 0 && p.images?.length > 0;

// เติมสินค้าจาก list ลง picked จนครบ count: รอบแรกเอาหมวดที่ยังไม่มี แล้วค่อยเติมที่เหลือ
const fill = (picked, list, count) => {
  const result = [...picked];
  for (const onlyNewCategory of [true, false]) {
    for (const p of list) {
      if (result.length >= count) return result;
      if (result.some((r) => r.id === p.id)) continue;
      if (onlyNewCategory && result.some((r) => categoryOf(r) === categoryOf(p))) continue;
      result.push(p);
    }
  }
  return result;
};

// เรียงไม่ให้หมวดเดียวกันอยู่ติดกัน (เท่าที่ทำได้) — ตัวแรกคือสินค้าใหม่ล่าสุดเสมอ
const spread = (list) => {
  const rest = [...list];
  const result = [];
  while (rest.length > 0) {
    const last = result.at(-1);
    const i = last ? rest.findIndex((p) => categoryOf(p) !== categoryOf(last)) : 0;
    result.push(...rest.splice(Math.max(i, 0), 1));
  }
  return result;
};

const companionsOf = (product, pool) => {
  const others = pool.filter((p) => p.id !== product.id);
  const matched = (PAIRS[categoryOf(product)] || [])
    .map((name) => others.find((p) => categoryOf(p) === name))
    .filter(Boolean)
    .slice(0, 2);
  const different = others.filter((p) => categoryOf(p) !== categoryOf(product));
  return fill(matched, different, 2);
};

// newest: เรียงใหม่ -> เก่า, popular: เรียงขายดี -> น้อย
// คืน [{ product, companions: [..ไม่เกิน 2 ชิ้น] }]
export const pickRunway = (newest, popular) => {
  const fresh = newest.filter(canShow);
  const best = popular.filter(canShow);
  const picked = fill(fill(fresh.slice(0, NEW_COUNT), best, TOTAL), fresh, TOTAL);
  const pool = fill(best, fresh, Infinity);
  return spread(picked).map((product) => ({
    product,
    companions: companionsOf(product, pool),
  }));
};
