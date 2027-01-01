import { useEffect, useState } from "react";
import { cutout } from "./cutout";

// รูปสินค้าพื้นใส: null = กำลังเตรียม, framed = ตัดพื้นหลังไม่ได้ ให้แสดงรูปเดิมในกรอบ
export const useCutout = (src, enabled = true) => {
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!enabled || !src) return;
    let alive = true;
    cutout(src).then((url) => alive && setResult({ from: src, src: url || src, framed: !url }));
    return () => {
      alive = false;
    };
  }, [src, enabled]);

  return result?.from === src ? result : null;
};

export const firstImage = (product) => product?.images?.[0]?.secure_url || product?.images?.[0]?.url;
