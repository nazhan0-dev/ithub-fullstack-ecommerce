import { Suspense, useMemo, useState } from "react";
import { useLocation, useOutlet } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Loader2 } from "lucide-react";
import AuthScene from "../components/auth/AuthScene";
import { AuthSceneContext } from "../components/auth/sceneContext";

// ข้อความเหนือโต๊ะคอม เปลี่ยนตามหน้า
const PANEL = {
  login: {
    title: "ยินดีต้อนรับกลับมา",
    desc: "เข้าสู่ระบบเพื่อดูตะกร้าและติดตามคำสั่งซื้อของคุณ",
  },
  register: {
    title: "ช้อปอุปกรณ์ไอทีที่ใช่ ในราคาที่ชอบ",
    desc: "สมัครสมาชิกฟรี เพื่อสั่งซื้อและติดตามคำสั่งซื้อได้ทุกเมื่อ",
  },
};

const spring = { type: "spring", stiffness: 260, damping: 30 };

// เก็บหน้าเดิมไว้ระหว่างเล่นแอนิเมชันตอนออก (ไม่ให้เปลี่ยนเป็นหน้าใหม่กลางทาง)
const FrozenOutlet = () => {
  const outlet = useOutlet();
  const [frozen] = useState(outlet);
  return frozen;
};

// กรอบร่วมของหน้า Login / Register
// สลับหน้าแล้ว: โต๊ะคอมเลื่อนไปอีกฝั่ง + ฟอร์มเลื่อนเข้า/ออก
const AuthLayout = () => {
  const { pathname } = useLocation();
  const mode = pathname.startsWith("/register") ? "register" : "login";
  const isRegister = mode === "register";

  // สิ่งที่จอต้องรู้ (รหัสผ่านใช้แค่จำนวนตัวอักษร ไม่เก็บตัวรหัส)
  const [field, setField] = useState(null);
  const [name, setName] = useState("");
  const [length, setLength] = useState(0);
  const [status, setStatus] = useState("idle");
  const [level, setLevel] = useState(0);
  const [keys, setKeys] = useState(0);
  const scene = useMemo(() => ({ setStatus, setLevel }), []);

  // เปลี่ยนหน้า -> เริ่มใหม่
  const [shownMode, setShownMode] = useState(mode);
  if (shownMode !== mode) {
    setShownMode(mode);
    setField(null);
    setName("");
    setLength(0);
    setStatus("idle");
    setLevel(0);
  }

  const watch = {
    onFocus: (e) => e.target.matches("input") && setField(e.target.id),
    onBlur: () => setField(null),
    onInput: (e) => {
      setStatus("idle");
      setKeys((n) => n + 1);
      if (e.target.id === "email") setName(e.target.value.split("@")[0].slice(0, 16));
      else setLength(e.target.value.length);
    },
  };

  return (
    <AuthSceneContext.Provider value={scene}>
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-[calc(100vh-12rem)] items-center justify-center py-8">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className={`flex w-full max-w-5xl flex-col overflow-hidden rounded-3xl surface ${
            isRegister ? "md:flex-row-reverse" : "md:flex-row"
          }`}
        >
          {/* โต๊ะคอมที่ตอบสนองกับฟอร์ม (มือถือ: ย่อไว้ด้านบน) */}
          <motion.div
            layout
            transition={spring}
            className="studio relative overflow-hidden md:w-1/2"
          >
            <motion.div layout="position" transition={spring} className="flex h-full flex-col">
              <div className="hidden px-10 pt-10 md:block">
                <h2 className="text-2xl font-bold leading-snug">{PANEL[mode].title}</h2>
                <p className="mt-1 text-sm text-foreground/70">{PANEL[mode].desc}</p>
              </div>
              <AuthScene mode={mode} field={field} name={name} length={length} status={status} level={level} keys={keys} />
            </motion.div>
          </motion.div>

          {/* ฟอร์ม */}
          <motion.div layout transition={spring} className="flex w-full flex-col justify-center overflow-hidden p-6 sm:p-10 md:w-1/2" {...watch}>
            <AnimatePresence mode="wait" initial={false} custom={isRegister ? 1 : -1}>
              <motion.div
                key={mode}
                custom={isRegister ? 1 : -1}
                variants={{
                  enter: (dir) => ({ opacity: 0, x: 40 * dir }),
                  center: { opacity: 1, x: 0 },
                  exit: (dir) => ({ opacity: 0, x: -40 * dir }),
                }}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.25, ease: "easeOut" }}
              >
                <Suspense
                  fallback={
                    <div className="flex min-h-80 items-center justify-center text-muted-foreground">
                      <Loader2 className="animate-spin" />
                    </div>
                  }
                >
                  <FrozenOutlet />
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </motion.div>
      </div>
    </MotionConfig>
    </AuthSceneContext.Provider>
  );
};

export default AuthLayout;
