import { useEffect, useState } from "react";
import { Check, Minus } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

const Item = ({ done, children }) => (
  <li className={cn("flex items-center gap-1.5 transition-colors", done ? "text-emerald-700" : "text-muted-foreground")}>
    {done ? (
      <motion.span initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 16 }}>
        <Check size={15} strokeWidth={2.5} />
      </motion.span>
    ) : (
      <Minus size={15} />
    )}
    {children}
    <span className="sr-only">{done ? "ผ่านแล้ว" : "ยังไม่ผ่าน"}</span>
  </li>
);

// เช็กลิสต์ใต้ช่องรหัสผ่าน: บังคับแค่ 8 ตัวอักษร ส่วน "เดายาก" เป็นคำแนะนำ
const PasswordChecklist = ({ password }) => {
  // zxcvbn ไฟล์ใหญ่ -> โหลดตามหลังหลังหน้าแสดงแล้ว (หน้าเปิดได้ทันที ไม่ต้องรอ)
  const [zxcvbn, setZxcvbn] = useState(null);
  useEffect(() => {
    import("zxcvbn").then((m) => setZxcvbn(() => m.default));
  }, []);

  const isLong = password.length >= 8;
  const isStrong = isLong && !!zxcvbn && zxcvbn(password).score >= 3;

  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 pt-0.5 text-[13px]">
      <Item done={isLong}>ครบ 8 ตัวอักษร</Item>
      <Item done={isStrong}>เดายาก (แนะนำ)</Item>
    </ul>
  );
};

export default PasswordChecklist;
