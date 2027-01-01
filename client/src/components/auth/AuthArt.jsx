import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { motion } from "motion/react";
import { listProductBy } from "../../api/product";
import { cutout } from "../../utils/cutout";
import { firstImage } from "../../utils/useCutout";
import { cn } from "@/lib/utils";
import "./auth-art.css";

const isTall = async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img.naturalHeight >= img.naturalWidth;
};

const MAX_ITEMS = 4; // จำนวนสินค้าที่กดวนดูได้
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// สินค้าขายดีที่ตัดพื้นหลังได้ เลือกทรงตั้งก่อนเพราะไม่บังชื่อร้าน (ไม่มีสินค้า = แสดงแค่ชื่อร้าน)
// ส่งกลับทีละชิ้น: ชิ้นแรกแสดงได้ทันที ที่เหลือเตรียมตามหลัง
async function* findProducts() {
  const { data } = await listProductBy("sold", "desc", 8);
  let count = 0;
  let wide = null;
  for (const product of data.filter(firstImage)) {
    const image = await cutout(firstImage(product));
    if (!image) continue;
    const found = { id: product.id, title: product.title, image };
    if (await isTall(image)) {
      yield found;
      if (++count === MAX_ITEMS) return;
      await pause(count === 1 ? 1200 : 200); // ไม่แย่งเครื่องตอนแอนิเมชันเปิดตัว
    } else {
      wide ??= { ...found, wide: true };
    }
  }
  if (!count && wide) yield wide;
}

// ท่าทางของสินค้าตามสิ่งที่เกิดในฟอร์ม
const MOODS = {
  idle: { x: 0, y: 0, rotate: 0, scale: 1 },
  hide: { x: 0, y: "20%", rotate: -14, scale: 0.94 }, // กำลังพิมพ์รหัสผ่าน -> หลบ ไม่แอบดู
  loading: { x: 0, y: 0, rotate: 0, scale: 0.92 },
  error: { x: [0, -22, 18, -12, 8, 0], y: 0, rotate: [0, -5, 5, -3, 2, 0], scale: 1, transition: { duration: 0.5 } }, // ส่ายหัว
  success: { x: 0, y: ["0%", "8%", "-190%"], rotate: [0, -4, 14], scale: 1, transition: { duration: 0.5, times: [0, 0.3, 1], ease: "easeIn" } },
};
const LEAVE = { opacity: 0, x: "70%", y: 0, rotate: 50, transition: { duration: 0.28, ease: "easeIn" } };
const bouncy = { type: "spring", stiffness: 210, damping: 17 };

// แผงภาพข้างฟอร์ม Login / Register: ชื่อร้านตัวใหญ่ + สินค้าจริงในร้านที่เอียงตามเมาส์
const AuthArt = ({ isRegister, mood }) => {
  const [products, setProducts] = useState([]);
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(false); // กดเปลี่ยนสินค้า: ชิ้นเดิมออกให้จบก่อน แล้วชิ้นใหม่หล่นลงมา
  const product = products[index];
  const imageRef = useRef(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      for await (const found of findProducts()) {
        if (!alive) return;
        setProducts((list) => [...list, found]);
      }
    })().catch((err) => console.error(err));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const onMove = (e) => {
      const image = imageRef.current;
      if (!image) return;
      const rect = image.getBoundingClientRect();
      const x = (e.clientX - rect.left - rect.width / 2) / window.innerWidth;
      const y = (e.clientY - rect.top - rect.height / 2) / window.innerHeight;
      image.style.setProperty("--ry", `${(x * 26).toFixed(1)}deg`);
      image.style.setProperty("--rx", `${(-y * 14).toFixed(1)}deg`);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <div className={cn("aa", isRegister && "is-register")}>
      <Link to="/" className="aa-back">
        <ChevronLeft size={16} /> กลับหน้าร้าน
      </Link>
      <span className="aa-name" aria-hidden="true">
        {["IT", "HUB"].map((word, w) => (
          <span key={word} className="aa-word">
            {[...word].map((letter, i) => (
              <i key={letter} style={{ "--i": w * 2 + i }}>{letter}</i>
            ))}
          </span>
        ))}
      </span>
      {product && (
        <motion.button
          key={product.id}
          type="button"
          onClick={() => setLeaving(true)}
          disabled={products.length < 2 || leaving}
          aria-label={`${product.title} กดเพื่อดูสินค้าชิ้นอื่น`}
          className={cn("aa-item", product.wide && "is-wide")}
          initial={{ opacity: 0, y: "-70%", rotate: -30 }}
          animate={leaving ? LEAVE : { opacity: 1, x: 0, y: 0, rotate: isRegister ? -8 : 8 }}
          onAnimationComplete={(target) => {
            if (target !== LEAVE) return;
            setIndex((index + 1) % products.length);
            setLeaving(false);
          }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.94 }}
          transition={bouncy}
        >
          <motion.span className="aa-mood" initial={false} animate={MOODS[mood]} transition={bouncy}>
            <img ref={imageRef} src={product.image} alt="" draggable={false} />
          </motion.span>
        </motion.button>
      )}
      <div className="aa-caption">
        <p className="text-xl font-bold">{isRegister ? "เริ่มช้อปกับ IT Hub" : "อุปกรณ์ไอทีครบ จบในที่เดียว"}</p>
        {isRegister ? (
          <p className="text-sm text-white/85">สั่งซื้อ เก็บคูปอง และติดตามสินค้าได้ในที่เดียว</p>
        ) : (
          product && <p key={product.id} className="aa-product truncate text-sm text-white/85">{product.title}</p>
        )}
      </div>
    </div>
  );
};

export default AuthArt;
