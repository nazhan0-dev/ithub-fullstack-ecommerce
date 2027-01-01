import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, PackageSearch, ShieldCheck, TicketPercent, Truck } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { listBanners } from "../../api/banner";
import { listAvailableCoupons } from "../../api/coupon";
import { listProductBy } from "../../api/product";
import { dailyBanners } from "../../utils/dailyBanners";
import { getHeroOrder, rememberFirst } from "../../utils/heroImages";
import { priceFormat } from "../../utils/number";
import { firstImage, useCutout } from "../../utils/useCutout";
import { cn } from "@/lib/utils";
import "./bento.css";

const HEADLINE = "อุปกรณ์ไอทีครบ\nจบในที่เดียว";
const FACTS = [
  { icon: Truck, title: "จัดส่งฟรี", desc: "ทุกคำสั่งซื้อ" },
  { icon: ShieldCheck, title: "ชำระเงินปลอดภัย", desc: "ด้วยบัตรผ่าน Stripe" },
  { icon: TicketPercent, title: "คูปองส่วนลด", desc: "เก็บไว้ใช้ตอนชำระเงิน" },
  { icon: PackageSearch, title: "ติดตามคำสั่งซื้อ", desc: "ดูสถานะได้ตลอด" },
];
const ease = [0.16, 1, 0.3, 1];

// แบนเนอร์ที่ admin ตั้งไว้ -> สินค้าขายดี -> รูปเทคโนโลยี (ลำดับเดิมของหน้าแรก)
const fromBanner = (b) => ({
  id: b.id,
  title: b.title,
  subtitle: b.subtitle,
  image: b.imageUrl,
  name: null,
  price: b.product?.price,
  to: b.product ? `/product/${b.product.id}` : "/shop",
});
const fromProduct = (p) => ({
  id: `p${p.id}`,
  title: HEADLINE,
  subtitle: p.category?.name ? `ขายดีในหมวด ${p.category.name.trim()}` : "สินค้าขายดี",
  image: firstImage(p),
  name: p.title,
  price: p.price,
  to: `/product/${p.id}`,
});

const MainTile = ({ slides }) => {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const slide = slides[index];
  const image = useCutout(slide.photo ? null : slide.image);
  useCutout(slides[(index + 1) % slides.length].photo ? null : slides[(index + 1) % slides.length].image); // เตรียมรูปถัดไป
  const go = (step) => setIndex((i) => (i + step + slides.length) % slides.length);

  useEffect(() => {
    if (slides.length < 2 || paused || reduceMotion) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % slides.length), 5000);
    return () => clearTimeout(t);
  }, [index, slides.length, paused, reduceMotion]);

  return (
    <motion.section
      aria-label="สินค้าแนะนำ"
      className="bt-main"
      onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onPanEnd={(_, info) => {
        if (Math.abs(info.offset.x) > 50 && Math.abs(info.offset.x) > Math.abs(info.offset.y)) go(info.offset.x < 0 ? 1 : -1);
      }}
    >
      {slide.photo && <img src={slide.image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />}
      <AnimatePresence mode="popLayout" initial={false}>
        {image && (
          <motion.div
            key={slide.id}
            className={cn("bt-main-item", image.framed && "is-framed")}
            initial={{ opacity: 0, x: 90, rotate: 8, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, x: -50, scale: 0.94, transition: { duration: 0.25 } }}
            transition={{ duration: 0.9, ease }}
          >
            <img src={image.src} alt={slide.name || slide.title} draggable={false} />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bt-main-text">
        <span className="w-fit rounded-full bg-secondary px-3 py-1 text-secondary-foreground text-xs font-semibold">{slide.subtitle || "แนะนำ"}</span>
        <h1 className="bt-headline whitespace-pre-line">{slide.title}</h1>
        <div className="flex flex-wrap gap-2">
          <Link to={slide.to} className="bt-cta">
            {slide.price != null ? "ดูสินค้านี้" : "เลือกซื้อสินค้า"} <ArrowRight size={17} />
          </Link>
          {slide.price != null && (
            <Link to="/shop" className="bt-ghost">
              สินค้าทั้งหมด
            </Link>
          )}
        </div>
      </div>

      <div className="bt-main-foot">
        <div className="min-w-0">
          {slide.name && <p className="truncate text-sm text-muted-foreground">{slide.name}</p>}
          {slide.price != null && <p className="text-2xl font-bold tabular-nums">{priceFormat(slide.price)}</p>}
        </div>
        {slides.length > 1 && (
          <div className="flex shrink-0">
            {slides.map((s, i) => (
              <button key={s.id} type="button" onClick={() => setIndex(i)} aria-label={`สไลด์ที่ ${i + 1}`} aria-current={i === index} className="bt-dot">
                <span />
              </button>
            ))}
          </div>
        )}
      </div>
    </motion.section>
  );
};

const NewTile = ({ product }) => {
  const image = useCutout(firstImage(product));
  return (
    <Link to={`/product/${product.id}`} className="bt-tile bt-new group">
      <div className="relative z-10 flex w-[54%] flex-col items-start gap-1">
        <span className="bt-pill">มาใหม่</span>
        <p className="mt-2 line-clamp-2 text-lg font-bold leading-snug">{product.title}</p>
        <p className="font-semibold tabular-nums">{priceFormat(product.price)}</p>
      </div>
      {image && <img src={image.src} alt="" className={cn("bt-tile-item", image.framed && "is-framed")} />}
      <span className="bt-go"><ArrowUpRight size={19} /></span>
    </Link>
  );
};

const CouponTile = ({ coupons }) => {
  const values = coupons.slice(0, 3).map((c) => (c.type === "percent" ? `${c.value}%` : `฿${c.value.toLocaleString()}`));
  return (
    <Link to={coupons.length ? "/coupons" : "/shop"} className="bt-tile bt-coupon group">
      <div className="relative z-10 w-[56%]">
        <p className="text-2xl font-bold leading-snug [word-break:keep-all]">{coupons.length ? <>เก็บคูปอง<wbr /><span className="whitespace-nowrap">ก่อนช้อป</span></> : "เลือกดูทั้งร้าน"}</p>
        <p className="mt-1.5 text-sm text-white/85">{coupons.length ? `มี ${coupons.length} ใบให้เก็บวันนี้` : "ครบทุกหมวดหมู่"}</p>
      </div>
      <span className="bt-fan" aria-hidden="true">
        {values.reverse().map((value, i, all) => (
          <span key={i} style={{ "--fan": i - (all.length - 1) / 2 }}>{value}</span>
        ))}
      </span>
      <span className="bt-go"><ArrowUpRight size={19} /></span>
    </Link>
  );
};

// ส่วนบนของหน้าแรก: กล่องใหญ่ 1 + กล่องเล็ก 2 + แถบจุดเด่นของร้าน
const HeroBento = () => {
  const [data, setData] = useState(null); // null = กำลังโหลด
  const [photos] = useState(getHeroOrder);

  useEffect(() => {
    const list = (request) => request.then((res) => res.data).catch(() => []);
    Promise.all([
      list(listBanners()),
      list(listProductBy("sold", "desc", 12)),
      list(listProductBy("updatedAt", "desc", 6)),
      list(listAvailableCoupons()),
    ]).then(([banners, best, latest, coupons]) => {
      const newest = latest.find(firstImage);
      const sellers = best.filter((p) => firstImage(p) && p.id !== newest?.id);
      let slides = dailyBanners(banners.length ? banners.map(fromBanner) : sellers.map(fromProduct));
      if (!slides.length) {
        rememberFirst(photos[0]);
        slides = photos.map((b) => ({ id: b.name, title: HEADLINE, subtitle: "IT Hub", image: b.src, to: "/shop", photo: true }));
      }
      setData({ slides, newest, coupons });
    });
  }, [photos]);

  return (
    <div className="space-y-4">
      {data ? (
        <div className={cn("bt-grid", !data.newest && "has-two")}>
          <MainTile slides={data.slides} />
          {data.newest && <NewTile product={data.newest} />}
          <CouponTile coupons={data.coupons} />
        </div>
      ) : (
        <div className="bt-grid"><div className="bt-main animate-pulse" /><div className="bt-tile bg-muted" /><div className="bt-tile bg-muted" /></div>
      )}
      <ul className="grid grid-cols-2 gap-4 border-y py-4 lg:grid-cols-4">
        {FACTS.map(({ icon: Icon, title, desc }) => (
          <li key={title} className="flex items-start gap-2.5">
            <Icon size={19} className="mt-0.5 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-snug">{title}</span>
              <span className="block text-xs text-muted-foreground">{desc}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default HeroBento;
