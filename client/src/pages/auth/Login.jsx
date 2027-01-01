import { useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { toast } from "react-toastify";
import useEcomStore from "../../store/ecom-store";
import { Button } from "@/components/ui/button";
import AuthShell from "./AuthShell";
import AuthField from "../../components/auth/AuthField";

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const actionLogin = useEcomStore((state) => state.actionLogin);
  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);

  const setMood = useOutletContext(); // ท่าทางของสินค้าบนแผงภาพ

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMood("loading");
    try {
      const res = await actionLogin(form);
      const role = res.data.payload.role;
      setMood("success");
      toast.success("ยินดีต้อนรับกลับมา!");
      await new Promise((r) => setTimeout(r, 700)); // ให้สินค้าพุ่งออกก่อนเปลี่ยนหน้า
      if (role === "admin") {
        navigate("/admin");
      } else {
        navigate(location.state?.from || "/", { replace: true });
      }
    } catch (error) {
      console.error(error);
      setMood("error");
      toast.error(error.response?.data?.message || "เข้าสู่ระบบไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="ยินดีต้อนรับกลับมา"
      subtitle="เข้าสู่ระบบเพื่อดูตะกร้าและคำสั่งซื้อของคุณ"
      footer={
        <>
          ยังไม่มีบัญชี?{" "}
          <Link to="/register" state={location.state} className="font-semibold text-primary hover:underline">
            สมัครสมาชิก
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField id="email" name="email" label="อีเมล" type="email" required autoComplete="email"
          placeholder="you@example.com" onChange={handleChange} />
        <AuthField id="password" name="password" label="รหัสผ่าน" type="password" required autoComplete="current-password"
          placeholder="กรอกรหัสผ่าน" onChange={handleChange} />
        <Button type="submit" disabled={loading} className="h-12 w-full rounded-full text-base font-semibold transition-transform active:scale-[0.97]">
          {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
        </Button>
      </form>
    </AuthShell>
  );
};

export default Login;
