import { useLocation, useNavigate } from "react-router-dom";

// ไปหน้าเข้าสู่ระบบ แล้วกลับมาหน้าเดิมหลัง login
export default function useGoToLogin() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return () => navigate("/login", { state: { from: pathname + search } });
}
