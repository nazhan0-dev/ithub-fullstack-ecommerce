import { useEffect, useRef } from "react";
import { Check, Lock, LockOpen } from "lucide-react";
import logo from "../../assets/logo.png";
import { cn } from "@/lib/utils";
import "./auth-scene.css";

const ROWS = [12, 11, 10];
const KEY_COUNT = ROWS.reduce((a, b) => a + b, 0);

// โต๊ะคอมข้างฟอร์ม: จอทักชื่อตามอีเมล ล็อกเมื่อพิมพ์รหัสผ่าน และปลดล็อกเมื่อเข้าสู่ระบบได้
const AuthScene = ({ mode, field, name, length, status, level, keys }) => {
  const sceneRef = useRef(null);
  const isPassword = field === "password" || field === "confirmPassword";

  // จอหันตามเมาส์เล็กน้อย
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const onMove = (e) => {
      const rect = sceneRef.current.getBoundingClientRect();
      const x = (e.clientX - rect.left - rect.width / 2) / window.innerWidth;
      const y = (e.clientY - rect.top - rect.height / 2) / window.innerHeight;
      sceneRef.current.style.setProperty("--ry", `${(x * 22).toFixed(1)}deg`);
      sceneRef.current.style.setProperty("--rx", `${(-y * 10).toFixed(1)}deg`);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const view = status !== "idle" ? status : isPassword || (length > 0 && !field) ? "locked" : "hello";
  // ปุ่มที่สว่างตอนพิมพ์เป็นปุ่มสุ่มตามลำดับ ไม่ใช่ตัวอักษรที่พิมพ์จริง
  const pressed = keys > 0 ? (keys * 17) % KEY_COUNT : -1;

  return (
    <div ref={sceneRef} className={cn("as", `is-${view}`)} aria-hidden="true">
      <div className="as-monitor">
        <div className="as-screen">
          {view === "hello" && (
            <div key="hello" className="as-view">
              <img src={logo} alt="" className="as-logo" />
              <p className="as-hello">
                {name ? "สวัสดี " : mode === "register" ? "มาเริ่มกันเลย" : "สวัสดี"}
                {name && <b>{name}</b>}
                <i className="as-caret" />
              </p>
            </div>
          )}
          {(view === "locked" || view === "error") && (
            <div key={view} className="as-view">
              <span className="as-lock"><Lock /></span>
              {view === "error" ? (
                <p>ข้อมูลไม่ตรง ลองอีกครั้ง</p>
              ) : (
                <p className="as-dots">
                  {Array.from({ length: Math.min(length, 14) }, (_, i) => <i key={i} />)}
                  {length === 0 && "ใส่รหัสผ่านเพื่อปลดล็อก"}
                </p>
              )}
            </div>
          )}
          {view === "loading" && (
            <div key="loading" className="as-view">
              <span className="as-lock"><Lock /></span>
              <span className="as-load"><i /></span>
            </div>
          )}
          {view === "success" && (
            <div key="success" className="as-view">
              <span className="as-lock"><LockOpen /></span>
              <p className="as-hello"><Check /> เข้าสู่ระบบแล้ว</p>
            </div>
          )}
        </div>
      </div>
      <span className="as-neck" />
      <span className="as-foot" />
      <div className="as-keyboard" data-level={level}>
        {ROWS.map((count, r) => (
          <div key={r}>
            {Array.from({ length: count }, (_, i) => {
              const id = ROWS.slice(0, r).reduce((a, b) => a + b, 0) + i;
              const on = (i + 1) / count <= level / 5; // ไฟติดจากซ้ายไปขวาตามความแข็งแรง
              return <i key={id === pressed ? `${id}-${keys}` : id} className={cn(on && "is-lit", id === pressed && "is-hit")} />;
            })}
          </div>
        ))}
        <div><i /><i className="is-space" /><i /></div>
      </div>
    </div>
  );
};

export default AuthScene;
