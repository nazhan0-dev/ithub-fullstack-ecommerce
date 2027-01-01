import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import useEcomStore from "../store/ecom-store";
import { listProduct } from "../api/product";
import { numberFormat } from "../utils/number";
import cover from "../assets/about-cover.jpg";

// ---- แก้ข้อความของร้านได้ที่นี่ ----
const STORY = [
  "IT Hub คือร้านค้าออนไลน์ที่รวบรวมอุปกรณ์ไอทีไว้ในที่เดียว ตั้งแต่คอมพิวเตอร์ โน้ตบุ๊ก ไปจนถึงอุปกรณ์เสริมอย่างเมาส์ คีย์บอร์ด และหูฟัง",
  "เราตั้งใจคัดสรรสินค้าคุณภาพในราคาที่เข้าถึงได้ พร้อมระบบสั่งซื้อที่ใช้งานง่าย ชำระเงินปลอดภัย และติดตามสถานะคำสั่งซื้อได้ตลอดเวลา",
];

const VALUES = [
  { title: "คัดสรรสินค้าคุณภาพ", desc: "เลือกสินค้าที่ใช้งานได้จริงและคุ้มค่ากับราคา" },
  { title: "จัดส่งฟรี", desc: "ไม่มีค่าจัดส่งเพิ่มสำหรับทุกคำสั่งซื้อ" },
  { title: "ชำระเงินปลอดภัย", desc: "ชำระด้วยบัตรผ่านระบบ Stripe" },
  { title: "ติดตามคำสั่งซื้อได้", desc: "ดูสถานะคำสั่งซื้อได้ที่เมนูประวัติการสั่งซื้อ" },
];
// ------------------------------------

const About = () => {
  const categories = useEcomStore((state) => state.categories);
  const getCategory = useEcomStore((state) => state.getCategory);
  const [productCount, setProductCount] = useState(null);

  useEffect(() => {
    getCategory();
    listProduct(1000)
      .then((res) => setProductCount(res.data.length))
      .catch((err) => console.error(err));
  }, [getCategory]);

  const stats = [
    { label: "สินค้าในร้าน", value: productCount === null ? "–" : numberFormat(productCount) },
    { label: "หมวดหมู่สินค้า", value: numberFormat(categories.length) },
    { label: "ค่าจัดส่ง", value: "฿0" },
  ];

  return (
    <div className="space-y-10">
      {/* ส่วนหัว */}
      <section className="grid items-stretch gap-6 lg:grid-cols-2">
        <div className="flex flex-col justify-center space-y-4 lg:pr-8">
          <h1 className="text-3xl font-extrabold leading-tight md:text-4xl">เกี่ยวกับ IT Hub</h1>
          {STORY.map((p) => (
            <p key={p} className="leading-relaxed text-muted-foreground">
              {p}
            </p>
          ))}
          <Link to="/shop" className="inline-flex w-fit items-center gap-1.5 font-semibold text-primary hover:underline">
            ดูสินค้าทั้งหมด <ArrowRight size={17} />
          </Link>
        </div>
        <img src={cover} alt="" className="h-64 w-full rounded-3xl object-cover lg:h-96" />
      </section>

      {/* ตัวเลข */}
      <dl className="grid grid-cols-3 divide-x border-y py-5">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col-reverse px-4 first:pl-0 sm:px-6">
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="text-2xl font-extrabold tabular-nums md:text-3xl">{s.value}</dd>
          </div>
        ))}
      </dl>

      {/* บริการของร้าน */}
      <section className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <h2 className="text-2xl font-bold tracking-tight">ซื้อกับเราได้อะไรบ้าง</h2>
        <dl className="divide-y">
          {VALUES.map(({ title, desc }) => (
            <div key={title} className="grid gap-x-6 gap-y-1 py-3 first:pt-0 sm:grid-cols-[13rem_1fr]">
              <dt className="font-semibold">{title}</dt>
              <dd className="text-muted-foreground">{desc}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* หมวดหมู่ที่มีขาย */}
      {categories.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold tracking-tight">สินค้าที่เรามีจำหน่าย</h2>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Link
                key={c.id}
                to={`/shop?category=${c.id}`}
                className="rounded-full bg-white px-4 py-2 text-sm font-medium ring-1 ring-black/5 transition-colors hover:bg-secondary hover:text-secondary-foreground"
              >
                {c.name.trim()}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default About;
