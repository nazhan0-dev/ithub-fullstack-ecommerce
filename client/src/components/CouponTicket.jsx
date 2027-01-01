import { motion, useReducedMotion } from "motion/react";
import { priceFormat } from "../utils/number";
import { dateFormat } from "../utils/dateformat";
import { cn } from "@/lib/utils";
import "./coupon-ticket.css";

// ตราประทับ "เก็บแล้ว" — fresh: เพิ่งกดเก็บ -> กระแทกลงบนตั๋ว
export const CouponStamp = ({ fresh }) => {
  const still = useReducedMotion();
  return (
    <motion.span
      initial={fresh && !still ? { scale: 2.6, opacity: 0, rotate: 8 } : false}
      animate={{ scale: 1, opacity: 1, rotate: -10 }}
      transition={{ duration: 0.28, ease: [0.6, 0, 0.9, 0.4] }}
      className="ct-stamp"
    >
      เก็บแล้ว
    </motion.span>
  );
};

// ตั๋วคูปอง (ใช้ในหน้าเก็บคูปอง / คูปองของฉัน / หน้าชำระเงิน)
// action: ปุ่มด้านขวา, note: ข้อความเล็กใต้เงื่อนไข (เช่น เหตุผลที่ใช้ไม่ได้), compact: แบบเล็กในหน้าชำระเงิน
// shake: เพิ่งประทับตรา -> ตั๋วสั่นรับแรงกระแทก
const CouponTicket = ({ coupon, action, note, dimmed, highlight, compact, shake, className, index = 0 }) => {
  const percent = coupon.type === "percent";
  const conditions = [
    coupon.minOrder > 0 ? `ขั้นต่ำ ${priceFormat(coupon.minOrder)}` : "ไม่มีขั้นต่ำ",
    coupon.maxDiscount ? `ลดสูงสุด ${priceFormat(coupon.maxDiscount)}` : null,
  ].filter(Boolean);
  const notStarted = coupon.startsAt && new Date(coupon.startsAt) > new Date();

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 26, delay: Math.min(index, 8) * 0.05 } }}
      className={cn("ct", compact && "is-compact", highlight && "is-highlight", dimmed && "is-dimmed", shake && "is-shaken", className)}
    >
      {/* ฝั่งมูลค่า: ชี้แล้วงอเหมือนจะฉีกตามรอยปรุ */}
      <div className="ct-value">
        <span className="ct-off">ลด</span>
        <span className="ct-amount">
          {!percent && <small>฿</small>}
          {Number(coupon.value).toLocaleString()}
          {percent && <small>%</small>}
        </span>
      </div>

      {/* รายละเอียด */}
      <div className="ct-body">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className={cn("line-clamp-2 font-semibold leading-snug", compact ? "text-sm" : "text-base")}>
            {coupon.description}
          </p>
          <p className="truncate text-[13px] text-muted-foreground">{conditions.join(" · ")}</p>
          <p className="truncate text-xs text-muted-foreground">
            <span className="font-mono font-semibold text-foreground/80">{coupon.code}</span>
            {notStarted
              ? ` · เริ่ม ${dateFormat(coupon.startsAt)}`
              : coupon.expiresAt
                ? ` · ถึง ${dateFormat(coupon.expiresAt)}`
                : ""}
          </p>
          {note && <p className="truncate text-xs font-medium text-amber-700">{note}</p>}
        </div>
        {action}
      </div>
    </motion.div>
  );
};

export default CouponTicket;
