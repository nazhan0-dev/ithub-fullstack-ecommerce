import { AnimatePresence, motion, useReducedMotion } from "motion/react";

// ตัวเลขม้วนขึ้น/ลงเฉพาะหลักที่เปลี่ยน
const RollingNumber = ({ value, format = String }) => {
  const still = useReducedMotion();
  const text = format(value);
  if (still) return text;
  return (
    <span className="inline-flex tabular-nums">
      <span className="sr-only">{text}</span>
      {[...text].map((char, i) => (
        // นับตำแหน่งจากท้าย: หลักหน่วยตรงกันเสมอแม้จำนวนหลักเปลี่ยน
        <span key={text.length - i} aria-hidden="true" className="relative inline-block overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={char}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "-100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 36 }}
              className="inline-block"
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
};

export default RollingNumber;
