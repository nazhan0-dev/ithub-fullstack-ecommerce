import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { motion } from "motion/react";
import { listProduct } from "../../api/product";
import { priceFormat } from "../../utils/number";
import { firstImage, useCutout } from "../../utils/useCutout";
import { cn } from "@/lib/utils";
import "./bento.css";

const CategoryTile = ({ group, index }) => {
  const [seen, setSeen] = useState(false);
  const image = useCutout(firstImage(group.cover), seen);
  return (
    <motion.div
      className={cn("bt-cat-cell", index < 2 && "is-large")}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      onViewportEnter={() => setSeen(true)}
      transition={{ duration: 0.6, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
    >
      <Link to={`/shop?category=${group.id}`} className={cn("bt-cat group", index < 2 && "is-sky")}>
        <div className="bt-cat-text">
          <h3>{group.name}</h3>
          <p>{group.count} รายการ</p>
          <p>เริ่มต้น {priceFormat(group.from)}</p>
        </div>
        {image && <img src={image.src} alt="" className={cn("bt-cat-item", image.framed && "is-framed")} />}
        <span className="bt-go"><ArrowUpRight size={19} /></span>
      </Link>
    </motion.div>
  );
};

// เลือกตามหมวดหมู่: แสดงหมวดที่มีสินค้าพร้อมรูป เรียงตามยอดขาย (หมวดใหม่ขึ้นเองเมื่อมีสินค้า)
const CategoryBento = () => {
  const [groups, setGroups] = useState([]);

  useEffect(() => {
    listProduct(1000)
      .then((res) => {
        const map = new Map();
        [...res.data]
          .sort((a, b) => b.sold - a.sold)
          .forEach((p) => {
            if (!p.category) return;
            const g = map.get(p.category.id) || { id: p.category.id, name: p.category.name.trim(), count: 0, sold: 0, from: Infinity };
            g.count++;
            g.sold += p.sold;
            g.from = Math.min(g.from, p.price);
            if (!g.cover && firstImage(p)) g.cover = p;
            map.set(g.id, g);
          });
        setGroups([...map.values()].filter((g) => g.cover).sort((a, b) => b.sold - a.sold).slice(0, 6));
      })
      .catch(() => {});
  }, []);

  if (groups.length === 0) return null;
  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-3">
        <h2 className="text-2xl font-bold tracking-tight">เลือกตามหมวดหมู่</h2>
        <Link to="/shop" className="flex shrink-0 items-center gap-1 rounded-full bg-white px-4 py-2 text-sm font-semibold ring-1 ring-black/5 transition-all hover:gap-2">
          ดูทั้งหมด <ArrowRight size={16} />
        </Link>
      </div>
      <div className="bt-cats">
        {groups.map((g, i) => (
          <CategoryTile key={g.id} group={g} index={i} />
        ))}
      </div>
    </section>
  );
};

export default CategoryBento;
