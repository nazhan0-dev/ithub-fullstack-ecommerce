import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { ArrowLeft, ArrowRight, Check, Pause, Play, Plus, ShoppingCart } from "lucide-react";
import { listProductBy } from "../../api/product";
import useEcomStore from "../../store/ecom-store";
import { cutout } from "../../utils/cutout";
import { priceFormat } from "../../utils/number";
import { warnStockLimit } from "../../utils/product";
import { createRunway } from "../../utils/runwayEngine";
import { pickRunway } from "../../utils/runwayPicks";
import { cn } from "@/lib/utils";
import "./runway.css";

const MIN_ITEMS = 3; // น้อยกว่านี้ไม่แสดงส่วนนี้

const imageOf = (p) => p.images[0].secure_url || p.images[0].url;
const titleOf = (p) => p.title.trim();
const labelOf = (p) => p.category?.name?.trim() || "สินค้าแนะนำ";
// บรรทัดแรกของรายละเอียด (ไม่แสดงถ้าซ้ำกับชื่อ)
const introOf = (p) => {
  const line = (p.description || "").split("\n").map((l) => l.trim()).find(Boolean) || "";
  return titleOf(p).toLowerCase().includes(line.toLowerCase()) ? "" : line;
};

// สินค้าบนเวที: ตัดพื้นขาวแล้วค่อยแสดง / ตัดไม่ได้ก็แสดงรูปเดิมเป็นกรอบมน
const StageItem = ({ product, active }) => {
  const src = imageOf(product);
  const [image, setImage] = useState(null);
  const [ratio, setRatio] = useState(1);

  useEffect(() => {
    let alive = true;
    cutout(src).then((url) => alive && setImage({ src: url || src, framed: !url }));
    return () => {
      alive = false;
    };
  }, [src]);

  return (
    <div className="rw-body">
      <Link
        to={`/product/${product.id}`}
        tabIndex={active ? 0 : -1}
        aria-label={`ดูรายละเอียด ${titleOf(product)}`}
        draggable={false}
        className={cn("rw-art", image?.framed && "is-framed")}
        style={{ "--ratio": ratio, "--root": Math.sqrt(ratio) }}
      >
        {image && (
          <img
            src={image.src}
            alt=""
            draggable={false}
            onLoad={(e) => setRatio(e.target.naturalWidth / e.target.naturalHeight)}
          />
        )}
      </Link>
    </div>
  );
};

const Companion = ({ product, onAdd }) => {
  const inCart = useEcomStore((s) => s.carts.some((c) => c.id === product.id));
  const title = titleOf(product);
  return (
    <li className="rw-mate">
      <Link to={`/product/${product.id}`} title={title} className="rw-mate-link">
        <img src={imageOf(product)} alt="" loading="lazy" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{title}</span>
          <span className="block text-sm text-muted-foreground">{priceFormat(product.price)}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() => onAdd(product)}
        className={cn("rw-icon", inCart && "text-primary")}
        aria-label={`เพิ่ม ${title} ลงตะกร้า${inCart ? " (มีในตะกร้าแล้ว)" : ""}`}
      >
        {inCart ? <Check size={19} /> : <Plus size={19} strokeWidth={1.75} />}
      </button>
    </li>
  );
};

const Runway = ({ looks }) => {
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const engine = useRef(null);

  const [index, setIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  const carts = useEcomStore((s) => s.carts);
  const actionAddtoCart = useEcomStore((s) => s.actionAddtoCart);

  useLayoutEffect(() => {
    const runway = createRunway({
      root: rootRef.current,
      stage: stageRef.current,
      onIndex: setIndex,
      onDrag: setDragging,
    });
    engine.current = runway;
    return () => runway.destroy();
  }, [looks]);

  // เลื่อนพ้นจอ -> หยุดเลื่อนอัตโนมัติชั่วคราว
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.3,
    });
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, []);

  const { product, companions } = looks[index];
  const title = titleOf(product);
  const intro = introOf(product);
  const items = [product, ...companions];
  const missing = items.filter((p) => !carts.some((c) => c.id === p.id));
  const total = items.reduce((sum, p) => sum + p.price, 0);
  const inCart = !missing.includes(product);

  const addOne = (p) => {
    setPlaying(false);
    const amount = carts.find((c) => c.id === p.id)?.count || 0;
    if (amount >= p.quantity) return warnStockLimit(toast, p);
    actionAddtoCart(p);
    toast.success("เพิ่มลงตะกร้าแล้ว");
  };
  const addAll = () => {
    setPlaying(false);
    missing.forEach((p) => actionAddtoCart(p));
    toast.success(`เพิ่ม ${missing.length} ชิ้นลงตะกร้าแล้ว`);
  };

  const handleKeyDown = (e) => {
    if (!stageRef.current.contains(e.target)) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    if (e.key === "ArrowRight") engine.current.next();
    else engine.current.prev();
  };
  // ชี้เมาส์ที่ข้อความหรือของที่ใช้คู่กัน -> หยุดรอให้อ่านก่อน
  const holdOnHover = {
    onPointerEnter: (e) => e.pointerType === "mouse" && setHovering(true),
    onPointerLeave: () => setHovering(false),
  };

  return (
    <section
      ref={rootRef}
      aria-label="เลือกชิ้นที่ใช่"
      onKeyDown={handleKeyDown}
      className={cn(
        "rw",
        playing && "is-playing",
        (hovering || dragging || !visible) && "is-paused",
      )}
    >
      <div className="rw-inner">
        <h2 className="rw-heading">เลือกชิ้นที่ใช่</h2>

        <div
          ref={stageRef}
          className="rw-stage"
          tabIndex={0}
          role="region"
          aria-roledescription="carousel"
          aria-label="สินค้าแนะนำ ใช้ปุ่มลูกศรซ้ายขวาเพื่อเปลี่ยนชิ้น"
        >
          {looks.map(({ product: p }, i) => (
            <StageItem key={p.id} product={p} active={i === index} />
          ))}
        </div>

        <div className="rw-info" {...holdOnHover}>
          <div key={index} className="rw-text">
            {labelOf(product).toLowerCase() !== title.toLowerCase() && (
              <p className="rw-label">{labelOf(product)}</p>
            )}
            <h3 className={cn("rw-title", title.length > 32 && "is-long")}>{title}</h3>
            {intro && <p className="rw-intro">{intro}</p>}
            <p className="rw-price">{priceFormat(product.price)}</p>
          </div>
          <div className="rw-actions">
            <button type="button" onClick={() => addOne(product)} className="rw-cta">
              {inCart ? <Check size={18} /> : <ShoppingCart size={18} />}
              {inCart ? "อยู่ในตะกร้าแล้ว" : "เพิ่มลงตะกร้า"}
            </button>
            <Link to={`/product/${product.id}`} className="rw-more">
              ดูรายละเอียด
            </Link>
          </div>
        </div>

        <div className="rw-controls">
          <button type="button" className="rw-icon" onClick={() => engine.current.prev()} aria-label="ชิ้นก่อนหน้า">
            <ArrowLeft size={20} strokeWidth={1.5} />
          </button>
          <div className="rw-ticks">
            {looks.map(({ product: p }, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => engine.current.go(i)}
                aria-current={i === index}
                aria-label={`ชิ้นที่ ${i + 1}: ${titleOf(p)}`}
                className="rw-tick"
              >
                {/* แถบเต็ม = ครบเวลา -> ไปชิ้นถัดไป (CSS หยุดแถบไว้ตอนชี้/ลาก/เลื่อนพ้นจอ) */}
                <span className="rw-bar">
                  <span onAnimationEnd={() => engine.current.next()} />
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="rw-icon" onClick={() => engine.current.next()} aria-label="ชิ้นถัดไป">
            <ArrowRight size={20} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="rw-icon"
            onClick={() => setPlaying(!playing)}
            aria-label={playing ? "หยุดเลื่อนอัตโนมัติ" : "เลื่อนอัตโนมัติ"}
          >
            {playing ? <Pause size={15} fill="currentColor" strokeWidth={0} /> : <Play size={15} fill="currentColor" strokeWidth={0} />}
          </button>
        </div>

        {companions.length > 0 && (
          <div className="rw-mates" {...holdOnHover}>
            <p className="rw-mates-title">ใช้คู่กัน</p>
            <ul key={index}>
              {companions.map((p) => (
                <Companion key={p.id} product={p} onAdd={addOne} />
              ))}
            </ul>
            <button type="button" onClick={addAll} disabled={missing.length === 0} className="rw-all">
              {missing.length === 0 ? (
                <span>อยู่ในตะกร้าครบแล้ว</span>
              ) : (
                <>
                  <span>
                    {missing.length < items.length
                      ? `เพิ่มอีก ${missing.length} ชิ้นที่เหลือ`
                      : `เพิ่มทั้ง ${items.length} ชิ้น`}
                  </span>
                  <span className="rw-all-sum">รวมชุด {priceFormat(total)}</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* ระหว่างเลื่อนอัตโนมัติไม่ต้องอ่านออกเสียงทุกชิ้น */}
        <span className="sr-only" aria-live={playing ? "off" : "polite"}>
          {title}
        </span>
      </div>
    </section>
  );
};

// เวทีสินค้าบนหน้าแรก: สินค้าใหม่ + ขายดี เลือกให้อัตโนมัติ (ดู utils/runwayPicks.js)
const ProductRunway = () => {
  const [looks, setLooks] = useState(null); // null = กำลังโหลด

  useEffect(() => {
    // ดึงเผื่อไว้ เพราะต้องตัดสินค้าที่หมดหรือไม่มีรูปออก
    Promise.all([listProductBy("createdAt", "desc", 24), listProductBy("sold", "desc", 24)])
      .then(([newest, popular]) => setLooks(pickRunway(newest.data, popular.data)))
      .catch(() => setLooks([]));
  }, []);

  if (looks === null) return <div className="h-[600px] animate-pulse rounded-3xl bg-white" />;
  if (looks.length < MIN_ITEMS) return null;
  return <Runway looks={looks} />;
};

export default ProductRunway;
