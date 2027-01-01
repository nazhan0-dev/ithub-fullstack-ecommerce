import { useEffect, useRef, useState } from "react";
import { Check, ImageOff, ShoppingBag } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import useEcomStore from "../../store/ecom-store";
import { flyToCart } from "../../utils/flyToCart";
import { priceFormat } from "../../utils/number";
import { firstImage, useCutout } from "../../utils/useCutout";
import { stockThreshold, warnStockLimit } from "../../utils/product";
import HeartButton from "../HeartButton";
import { cn } from "@/lib/utils";
import "./product-card.css";

// ให้สินค้าทุกทรงดูใหญ่เท่ากัน: คุมพื้นที่รูปให้เท่ากัน แล้วจำกัดไม่ให้กว้าง/สูงเกินช่อง (หน่วย cqw = % ความกว้างการ์ด)
const fitImage = (e) => {
  const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
  const ratio = w / h;
  e.currentTarget.style.setProperty("--w", `${Math.min(80, 54 * Math.sqrt(ratio), 62 * ratio).toFixed(1)}cqw`);
};

const spring = { type: "spring", stiffness: 300, damping: 22 };

// index: ลำดับการ์ด ใช้หน่วงเวลาให้การ์ดค่อย ๆ โผล่ทีละใบ
const ProductCard = ({ item, className, index = 0 }) => {
  const reduceMotion = useReducedMotion();
  const cardRef = useRef(null);
  const imageRef = useRef(null);
  const [seen, setSeen] = useState(false); // เลื่อนมาถึงแล้ว -> ค่อยตัดพื้นหลังรูป
  const [added, setAdded] = useState(false); // เพิ่งกดใส่ตะกร้า -> โชว์เครื่องหมายถูกครู่หนึ่ง
  const actionAddtoCart = useEcomStore((state) => state.actionAddtoCart);
  const inCart = useEcomStore((state) => state.carts.find((c) => c.id === item.id)?.count || 0);
  const outOfStock = item.quantity <= 0;
  const runningLow = !outOfStock && item.quantity <= stockThreshold(item);
  const isTopItem = item.sold >= 5;
  const src = firstImage(item);
  const image = useCutout(src, seen);

  const handleAdd = () => {
    if (outOfStock) return;
    if (inCart >= item.quantity) return warnStockLimit(toast, item);
    actionAddtoCart(item);
    setAdded(true);
    flyToCart(imageRef.current);
    toast.success("เพิ่มลงตะกร้าแล้ว");
  };

  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(false), 1200);
    return () => clearTimeout(t);
  }, [added]);

  // สินค้าเอียงตามเมาส์ (ค่า -1 ถึง 1)
  const handleMove = (e) => {
    if (reduceMotion || e.pointerType !== "mouse") return;
    const rect = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty("--tx", (((e.clientX - rect.left) / rect.width) * 2 - 1).toFixed(2));
    cardRef.current.style.setProperty("--ty", (((e.clientY - rect.top) / rect.height) * 2 - 1).toFixed(2));
  };

  return (
    <motion.div
      ref={cardRef}
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{
        opacity: 1,
        y: 0,
        transition: { ...spring, delay: reduceMotion ? 0 : (index % 8) * 0.05 },
      }}
      viewport={{ once: true, amount: 0.1 }}
      onViewportEnter={() => setSeen(true)}
      onPointerMove={handleMove}
      className={cn("pc group relative flex h-full flex-col", outOfStock && "is-out", className)}
    >
      <div className="pc-card surface relative flex flex-1 flex-col items-center rounded-3xl text-center">
        <HeartButton productId={item.id} className="absolute bottom-1.5 right-1.5 size-10 bg-transparent shadow-none ring-0 backdrop-blur-none hover:bg-muted" size={18} />
        {(outOfStock || runningLow || isTopItem) && (
          <span className="absolute -top-2.5 left-3 z-10 rounded-full bg-foreground px-2.5 py-1 text-xs font-semibold text-white">
            {outOfStock ? "สินค้าหมด" : runningLow ? `เหลือ ${item.quantity} ชิ้น` : "ขายดี"}
          </span>
        )}
        {/* ลิงก์คลุมทั้งการ์ด: กดตรงไหนก็ไปหน้ารายละเอียด ยกเว้นปุ่มใส่ตะกร้าและหัวใจ */}
        <div className="pc-name">
          <Link
            to={`/product/${item.id}`}
            title={item.title}
            className="line-clamp-2 font-medium leading-snug after:absolute after:inset-0 after:rounded-3xl group-hover:text-primary"
          >
            {item.title}
          </Link>
        </div>
        <p className="mt-auto pt-1 text-xl font-bold tabular-nums">{priceFormat(item.price)}</p>
      </div>

      {/* รูปสินค้า: กึ่งกลางช่องเดียวกันทุกใบ */}
      {src ? (
        image && (
          <div className={cn("pc-item", image.framed && "is-framed")}>
            <img ref={imageRef} src={image.src} alt={item.title} onLoad={fitImage} />
          </div>
        )
      ) : (
        <div className="pc-item grid place-items-center text-muted-foreground"><ImageOff size={32} aria-label="ไม่มีรูปภาพ" /></div>
      )}

      <motion.button
        onClick={handleAdd}
        disabled={outOfStock}
        whileTap={outOfStock ? undefined : { scale: 0.85 }}
        aria-label={`เพิ่ม ${item.title} ลงตะกร้า${inCart > 0 ? ` (มีแล้ว ${inCart} ชิ้น)` : ""}`}
        className={cn("pc-add", inCart > 0 && "has-items")}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={added ? "check" : inCart || "bag"}
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={spring}
            className="grid place-items-center"
          >
            {added ? <Check size={20} strokeWidth={2.5} /> : inCart > 0 ? inCart : <ShoppingBag size={20} />}
          </motion.span>
        </AnimatePresence>
      </motion.button>
    </motion.div>
  );
};

export default ProductCard;
