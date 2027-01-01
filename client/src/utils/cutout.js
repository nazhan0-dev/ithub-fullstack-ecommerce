// ตัดพื้นขาวรอบรูปสินค้าในเบราว์เซอร์ (ไม่เรียกบริการภายนอก)
const MAX = 720; // รูปที่อัปผ่านหลังร้านกว้างไม่เกินนี้อยู่แล้ว
const WHITE = 250; // ทุกช่องสีสว่างกว่านี้ = พื้นขาว
const CLOSE = 4; // ปิดรอยแหว่งของขอบสินค้าสีขาว (px)
const HOLE = 0.005; // ช่องขาวล้วนกลางสินค้าที่ใหญ่กว่านี้ (สัดส่วนของรูป) = มองทะลุ เช่น ในที่คาดหูฟัง
const LIGHT = 0.15; // สีขาวมากกว่านี้ (สัดส่วนของสินค้า) = สินค้าสีขาว
const RIM = 5; // ความหนาของขอบที่เก็บเศษขาว (px)

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

// ขยาย (value = 1) หรือหด (value = 0) พื้นที่สินค้าในแนวนอนแล้วแนวตั้ง
const grow = (mask, w, h, r, value) => {
  const pass = (src, count, length, at) => {
    const out = new Uint8Array(src.length);
    for (let line = 0; line < count; line++) {
      let last = -Infinity;
      for (let i = 0; i < length + r; i++) {
        if (i < length && src[at(line, i)] === value) last = i;
        const j = i - r;
        if (j >= 0) out[at(line, j)] = last >= j - r ? value : 1 - value;
      }
    }
    return out;
  };
  const rows = pass(mask, h, w, (y, x) => y * w + x);
  return pass(rows, w, h, (x, y) => y * w + x);
};

const cut = async (url) => {
  // ?cut: แยกจาก cache ของ <img> ปกติ ซึ่งไม่มี header CORS แล้วจะอ่านพิกเซลไม่ได้
  const img = await loadImage(`${url}${url.includes("?") ? "&" : "?"}cut`);
  const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const pad = CLOSE + 2;
  const w = Math.round(img.naturalWidth * scale) + pad * 2;
  const h = Math.round(img.naturalHeight * scale) + pad * 2;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, pad, pad, w - pad * 2, h - pad * 2);
  const image = ctx.getImageData(0, 0, w, h);
  const px = image.data;
  const darkest = (i) => Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  const isWhite = (i) => darkest(i) >= WHITE;

  // ขอบรูปแทบไม่มีสีขาว = ไม่ใช่รูปพื้นขาว -> ใช้รูปเดิม (เกณฑ์ต่ำเพราะบางรูปครอปชิดตัวสินค้า)
  let edge = 0;
  let white = 0;
  const check = (x, y) => {
    edge++;
    if (isWhite(y * w + x)) white++;
  };
  for (let x = pad + 1; x < w - pad - 1; x++) [pad + 1, h - pad - 2].forEach((y) => check(x, y));
  for (let y = pad + 1; y < h - pad - 1; y++) [pad + 1, w - pad - 2].forEach((x) => check(x, y));
  if (white / edge < 0.25) return null;

  // ไล่พื้นขาวที่ต่อเนื่องจากมุมรูป แล้วหาช่องขาวล้วนที่สินค้าล้อมไว้
  let mask = new Uint8Array(w * h).fill(1); // 1 = สินค้า, 0 = พื้นหลัง
  const flood = (from, isBackground) => {
    const found = [from];
    mask[from] = 0;
    for (let k = 0; k < found.length; k++) {
      const i = found[k];
      const x = i % w;
      for (const n of [x > 0 && i - 1, x < w - 1 && i + 1, i >= w && i - w, i < w * (h - 1) && i + w]) {
        if (n !== false && mask[n] && isBackground(n)) {
          mask[n] = 0;
          found.push(n);
        }
      }
    }
    return found;
  };
  flood(0, isWhite);
  const isPure = (i) => darkest(i) >= 253;
  const details = []; // ขาวจุดเล็ก เช่น ตัวหนังสือ = ส่วนของสินค้า
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || !isPure(i)) continue;
    const found = flood(i, isPure);
    if (found.length < w * h * HOLE) details.push(found);
  }
  details.forEach((found) => found.forEach((i) => (mask[i] = 1)));

  // ปิดรอยแหว่งเฉพาะสินค้าที่มีสีขาวมากพอ (สินค้าสีเข้มไม่แหว่ง และจะเก็บเศษขาวจาก JPEG มาแทน)
  let size = 0;
  let light = 0;
  for (let i = 0; i < mask.length; i++) {
    size += mask[i];
    if (mask[i] && darkest(i) >= 215) light++;
  }
  const close = light / size > LIGHT ? CLOSE : 0;
  // ปัดเศษ JPEG รอบสินค้าทิ้งก่อน (จุดที่บางกว่าตัวสินค้ามาก) ไม่ให้เป็นขอบหยักบนพื้นสีเข้ม
  const speck = close ? 3 : 1;
  const solid = grow(grow(mask, w, h, speck, 0), w, h, speck + 1, 1);
  mask = mask.map((v, i) => v & solid[i]);
  if (close) mask = grow(mask, w, h, close, 1);
  mask = grow(mask, w, h, close + 1, 0); // หดเพิ่ม 1px ตัดขอบขาวที่เหลือ

  // เศษขาวรอบสินค้าสีเข้ม: ยิ่งใกล้ขาวยิ่งใส และดึงสีขาวที่ปนอยู่ออก (สินค้าสีอ่อนไม่แตะ)
  const inner = grow(mask, w, h, RIM, 0);
  const rim = [];
  for (let y = RIM; y < h - RIM; y++) {
    for (let x = RIM; x < w - RIM; x++) {
      const i = y * w + x;
      if (!mask[i] || inner[i]) continue;
      let near = 255;
      for (let dy = -RIM; dy <= RIM; dy++) {
        for (let dx = -RIM; dx <= RIM; dx++) near = Math.min(near, darkest(i + dy * w + dx));
      }
      if (near < 150) rim.push([i, Math.min(1, ((255 - darkest(i)) / (255 - near)) * 1.25)]);
    }
  }
  const clear = new Map(rim);
  rim.forEach(([i, alpha]) => {
    for (let c = i * 4; c < i * 4 + 3; c++) {
      px[c] = alpha > 0.05 ? Math.max(0, (px[c] - (1 - alpha) * 255) / alpha) : 0;
    }
  });

  // ขอบนุ่ม 1px + หากรอบของตัวสินค้า
  let left = w, top = h, right = -1, bottom = -1;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      let sum = 0;
      for (let dy = -w; dy <= w; dy += w) sum += mask[i + dy - 1] + mask[i + dy] + mask[i + dy + 1];
      px[i * 4 + 3] = Math.round((sum / 9) * (clear.get(i) ?? 1) * 255);
      if (sum > 0) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  const cw = right - left + 1;
  const ch = bottom - top + 1;
  if (cw < 40 || ch < 40) return null; // ตัดจนแทบไม่เหลือ -> ใช้รูปเดิม
  for (let x = 0; x < w; x++) px[x * 4 + 3] = px[((h - 1) * w + x) * 4 + 3] = 0;
  for (let y = 0; y < h; y++) px[y * w * 4 + 3] = px[(y * w + w - 1) * 4 + 3] = 0;

  canvas.width = cw;
  canvas.height = ch;
  ctx.putImageData(image, -left, -top);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
  return blob && URL.createObjectURL(blob);
};

// จำผลไว้ตลอดที่เปิดเว็บ: กลับมาหน้าแรกไม่ต้องตัดใหม่ และตัดทีละรูปไม่ให้หน้าเว็บกระตุก
const cache = new Map();
let queue = Promise.resolve();

// คืน URL รูปพื้นใส หรือ null ถ้าตัดไม่ได้ (ให้แสดงรูปเดิม)
export const cutout = (url) => {
  if (!cache.has(url)) {
    queue = queue.then(() => cut(url)).catch(() => null);
    cache.set(url, queue);
  }
  return cache.get(url);
};
