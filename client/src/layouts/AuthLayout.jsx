import { Suspense, useState } from "react";
import { useLocation, useOutlet } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Loader2 } from "lucide-react";
import useMediaQuery from "../hooks/useMediaQuery";
import AuthArt from "../components/auth/AuthArt";

const spring = { type: "spring", stiffness: 260, damping: 30 };

// เก็บหน้าเดิมไว้ระหว่างเล่นแอนิเมชันตอนออก (ไม่ให้เปลี่ยนเป็นหน้าใหม่กลางทาง)
const FrozenOutlet = ({ context }) => {
  const outlet = useOutlet(context);
  const [frozen] = useState(outlet);
  return frozen;
};

// กรอบร่วมของหน้า Login / Register
// สลับหน้าแล้ว: แผงภาพเลื่อนไปอีกฝั่ง + ฟอร์มเลื่อนเข้า/ออก
const AuthLayout = () => {
  const { pathname } = useLocation();
  const mode = pathname.startsWith("/register") ? "register" : "login";
  const isRegister = mode === "register";

  // ท่าทางของสินค้าบนแผงภาพ (ดู MOODS ใน AuthArt) — หน้า Login ส่งผลการเข้าสู่ระบบมาทาง outlet context
  const [mood, setMood] = useState("idle");
  const [shownMode, setShownMode] = useState(mode);
  if (shownMode !== mode) {
    setShownMode(mode);
    setMood("idle");
  }
  const react = (e) => {
    if (e.target.matches("input")) setMood(e.target.autocomplete.includes("password") ? "hide" : "idle");
  };

  const isDesktop = useMediaQuery("(min-width: 768px)");

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-start justify-center md:min-h-[calc(100vh-12rem)] md:items-center md:py-8">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className={`surface flex w-full max-w-5xl flex-col overflow-hidden rounded-[2rem] md:p-3 ${
            isRegister ? "md:flex-row-reverse" : "md:flex-row"
          }`}
        >
          <motion.div layout transition={spring} style={{ borderRadius: isDesktop ? 22 : 0 }} className="overflow-hidden bg-primary md:w-1/2">
            <AuthArt isRegister={isRegister} mood={mood} />
          </motion.div>

          {/* ฟอร์ม (มือถือ: แผ่นขาวซ้อนทับแผงภาพ) */}
          <motion.div
            layout
            transition={spring}
            onFocus={react}
            onInput={react}
            onBlur={() => setMood((m) => (m === "hide" ? "idle" : m))}
            className="relative -mt-7 flex w-full flex-col justify-center overflow-hidden rounded-t-[1.75rem] bg-white p-6 sm:p-10 md:mt-0 md:w-1/2 lg:px-14"
          >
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
                  <FrozenOutlet context={setMood} />
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </motion.div>
      </div>
    </MotionConfig>
  );
};

export default AuthLayout;
