import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Bell, BellOff, Loader2, Minus, Plus, ShoppingBag } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { toast } from "react-toastify";
import { readProduct } from "../api/product";
import { getRestockAlert, setRestockAlert } from "../api/user";
import { warnStockLimit } from "../utils/product";
import ProductStage from "../components/product/ProductStage";
import useGoToLogin from "../hooks/useGoToLogin";
import { flyToCart } from "../utils/flyToCart";
import useEcomStore from "../store/ecom-store";
import { priceFormat } from "../utils/number";
import { cn } from "@/lib/utils";

// หน้ารายละเอียดสินค้า (/product/:id) — กดการ์ดสินค้าแล้วมาหน้านี้
const ProductDetail = ({ id }) => {
  const navigate = useNavigate();
  const goToLogin = useGoToLogin();
  const carts = useEcomStore((s) => s.carts);
  const actionAddtoCart = useEcomStore((s) => s.actionAddtoCart);
  const actionUpdateQuantity = useEcomStore((s) => s.actionUpdateQuantity);
  const user = useEcomStore((s) => s.user);

  const [product, setProduct] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ok | notfound
  const [active, setActive] = useState(0);
  const [qty, setQty] = useState(1);
  const [subscribedRaw, setSubscribed] = useState(false); // กด "แจ้งเตือนเมื่อมีของ" ไว้แล้วหรือยัง
  const [subscribing, setSubscribing] = useState(false);
  const [hovering, setHovering] = useState(false); // เมาส์อยู่บนรูป -> หยุดเลื่อนอัตโนมัติ
  const reduceMotion = useReducedMotion();

  // เลื่อนรูปอัตโนมัติทุก 4 วินาที (กดเลือกรูปเอง = นับเวลาใหม่)
  const imageCount = product?.images?.length || 0;
  useEffect(() => {
    if (imageCount < 2 || hovering || reduceMotion) return;
    const t = setTimeout(() => setActive((a) => (a + 1) % imageCount), 4000);
    return () => clearTimeout(t);
  }, [active, imageCount, hovering, reduceMotion]);

  useEffect(() => {
    let cancelled = false;
    readProduct(id)
      .then((res) => {
        if (cancelled) return;
        setProduct(res.data);
        setStatus("ok");
      })
      .catch(() => !cancelled && setStatus("notfound"));
    return () => {
      cancelled = true;
    };
  }, [id]);

  // สินค้าหมด + login แล้ว -> เช็กว่าเคยกดรอไว้หรือยัง
  const soldOut = status === "ok" && product?.quantity <= 0;
  const subscribed = soldOut && !!user && subscribedRaw;
  useEffect(() => {
    if (!soldOut || !user) return;
    getRestockAlert(id)
      .then((res) => setSubscribed(res.data.subscribed))
      .catch(() => {});
  }, [id, soldOut, user]);

  if (status === "loading") {
    return (
      <div className="flex justify-center py-24 text-muted-foreground">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  if (status === "notfound" || !product) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <p className="text-lg font-semibold">ไม่พบสินค้านี้</p>
        <Link to="/shop" className="font-semibold text-primary hover:underline">
          กลับไปหน้าร้านค้า
        </Link>
      </div>
    );
  }

  const images = product.images || [];
  const inCart = carts.find((item) => item.id === product.id)?.count || 0;
  const canAdd = Math.max(0, product.quantity - inCart); // จำนวนที่ยังเพิ่มได้ (ไม่เกินสต็อก)
  const outOfStock = product.quantity <= 0;

  const addToCart = () => {
    if (canAdd <= 0) {
      warnStockLimit(toast, product);
      return false;
    }
    const amount = Math.min(qty, canAdd);
    if (!inCart) actionAddtoCart(product);
    actionUpdateQuantity(product.id, inCart + amount);
    flyToCart(document.querySelector(".pd-item img"));
    toast.success(`เพิ่มลงตะกร้าแล้ว ${amount} ชิ้น`);
    setQty(1);
    return true;
  };

  const toggleRestock = async () => {
    if (!user) {
      toast.info("เข้าสู่ระบบก่อน เพื่อรับการแจ้งเตือนเมื่อสินค้ามีของ");
      goToLogin();
      return;
    }
    setSubscribing(true);
    try {
      const res = await setRestockAlert(product.id, !subscribed);
      setSubscribed(res.data.subscribed);
      toast.success(res.data.subscribed ? "เราจะแจ้งเตือนเมื่อสินค้ากลับมามีของ" : "ยกเลิกการแจ้งเตือนแล้ว");
    } catch (error) {
      toast.error(error.response?.data?.message || "ทำรายการไม่สำเร็จ");
    } finally {
      setSubscribing(false);
    }
  };

  const buyNow = () => {
    if (inCart >= product.quantity || addToCart()) navigate("/cart");
  };

  return (
    <div className="space-y-4">
      <button
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/shop"))}
        className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-primary"
      >
        <ArrowLeft size={16} /> ย้อนกลับ
      </button>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="pd studio"
      >
        <ProductStage product={product} images={images} active={active} onSelect={setActive} onHover={setHovering} outOfStock={outOfStock} />

        {/* แผงข้อมูลสินค้า */}
        <div className="pd-panel">
          {!outOfStock && (
            <motion.button onClick={addToCart} whileTap={{ scale: 0.88 }} aria-label="ใส่ตะกร้า" title="ใส่ตะกร้า" className="pd-bag">
              <ShoppingBag size={22} />
              {inCart > 0 && <span>{inCart}</span>}
            </motion.button>
          )}
          {product.category && (
            <Link to={`/shop?category=${product.category.id}`} className="text-sm font-medium text-muted-foreground hover:text-primary">
              {product.category.name}
            </Link>
          )}
          <h1 className="mt-1 pr-16 text-2xl font-bold leading-tight sm:text-3xl">{product.title}</h1>
          {product.description && (
            <p className="mt-3 pd-desc whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{product.description}</p>
          )}
          <p className="mt-4 text-sm text-muted-foreground">
            {outOfStock ? <span className="font-semibold text-destructive">สินค้าหมด</span> : <>คงเหลือ {product.quantity} ชิ้น</>} · ขายแล้ว {product.sold} ชิ้น
            {inCart > 0 && <> · ในตะกร้า {inCart} ชิ้น</>}
          </p>

          <div className="mt-5 flex items-center justify-between gap-3">
            <p className="text-3xl font-bold tabular-nums">{priceFormat(product.price)}</p>
            {!outOfStock && canAdd > 0 && (
              <div className="flex items-center gap-1" role="group" aria-label="จำนวน">
                <button onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="ลดจำนวน" className="pd-step"><Minus size={17} /></button>
                <span className="w-9 text-center text-lg font-bold tabular-nums">{Math.min(qty, canAdd)}</span>
                <button onClick={() => (qty >= canAdd ? warnStockLimit(toast, product) : setQty(qty + 1))} aria-label="เพิ่มจำนวน" className="pd-step"><Plus size={17} /></button>
              </div>
            )}
          </div>

          {outOfStock ? (
            <button onClick={toggleRestock} disabled={subscribing} className={cn("pd-buy", subscribed && "is-quiet")}>
              {subscribed ? <BellOff size={18} /> : <Bell size={18} />}
              {subscribed ? "รอแจ้งเตือนอยู่ · กดเพื่อยกเลิก" : "แจ้งเตือนเมื่อสินค้ามีของ"}
            </button>
          ) : (
            <button onClick={buyNow} className="pd-buy">ซื้อเลย {priceFormat(product.price * Math.max(1, Math.min(qty, canAdd)))}</button>
          )}
        </div>
      </motion.div>
    </div>
  );
};

// key={id}: เปลี่ยนสินค้าแล้วเริ่ม state ใหม่ทั้งหมด (รูปที่เลือก, จำนวน, สถานะโหลด)
const ProductDetailPage = () => {
  const { id } = useParams();
  return <ProductDetail key={id} id={id} />;
};

export default ProductDetailPage;
