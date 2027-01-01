import { useEffect } from "react";
import { ImageOff, MoveHorizontal } from "lucide-react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import HeartButton from "../HeartButton";
import { useCutout } from "../../utils/useCutout";
import { cn } from "@/lib/utils";
import "./product-stage.css";

const LIMIT = 130; // ระยะลากสุดของปุ่มบนวงแหวน (px)

const Thumb = ({ image, index, active, onSelect }) => (
  <button type="button" onClick={onSelect} aria-label={`ดูรูปที่ ${index + 1}`} aria-current={active} className="pd-thumb">
    <img src={image.url} alt="" />
  </button>
);

// เวทีหน้าสินค้า: ลากปุ่มบนวงแหวน (หรือลากที่ตัวสินค้า) เพื่อเอียงดู ลากสุดแล้วเปลี่ยนรูป
const ProductStage = ({ product, images, active, onSelect, onHover, outOfStock }) => {
  const image = useCutout(images[active]?.url);
  const drag = useMotionValue(0);
  const smooth = useSpring(drag, { stiffness: 170, damping: 18 });
  const rotateY = useTransform(smooth, [-LIMIT, LIMIT], [-42, 42]);
  // ปุ่มวิ่งตามส่วนโค้งของวงแหวน
  const knobY = useTransform(smooth, (x) => -36 * (1 - Math.sqrt(1 - Math.min(0.9, (x / 300) ** 2))));
  const many = images.length > 1;

  useEffect(() => drag.set(0), [active, drag]);

  const pan = {
    onPan: (_, info) => drag.set(Math.max(-LIMIT, Math.min(LIMIT, info.offset.x))),
    onPanEnd: (_, info) => {
      drag.set(0);
      if (many && Math.abs(info.offset.x) > 90) onSelect((active + (info.offset.x < 0 ? 1 : -1) + images.length) % images.length);
    },
  };
  const handleKey = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    if (many) onSelect((active + step + images.length) % images.length);
    else {
      drag.set(step * 90);
      setTimeout(() => drag.set(0), 350);
    }
  };

  return (
    <div className="pd-stage" onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)}>
      <HeartButton productId={product.id} className="absolute right-4 top-4 size-11" size={21} />
      {outOfStock && <span className="absolute left-4 top-4 z-10 rounded-full bg-foreground px-3 py-1 text-sm font-semibold text-white">สินค้าหมด</span>}
      <span className="pd-ring" aria-hidden="true" />

      {images.length === 0 ? (
        <div className="grid flex-1 place-items-center text-muted-foreground"><ImageOff size={44} aria-label="ไม่มีรูปภาพ" /></div>
      ) : (
        <motion.div className={cn("pd-item", outOfStock && "opacity-50")} {...pan}>
          <AnimatePresence mode="popLayout" initial={false}>
            {image && (
              <motion.div
                key={image.src}
                className={cn("h-full w-full", image.framed && "is-framed")}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                style={{ rotateY, transformPerspective: 900 }}
              >
                <img src={image.src} alt={product.title} draggable={false} />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      {images.length > 0 && (
        <motion.button type="button" {...pan} onKeyDown={handleKey} style={{ x: smooth, y: knobY }} aria-label="ลากซ้ายขวาเพื่อหมุนดูสินค้า" className="pd-knob">
          <MoveHorizontal size={19} />
        </motion.button>
      )}

      {many && (
        <div className="pd-thumbs">
          {images.map((img, i) => (
            <Thumb key={img.id ?? img.url} image={img} index={i} active={i === active} onSelect={() => onSelect(i)} />
          ))}
        </div>
      )}
    </div>
  );
};

export default ProductStage;
