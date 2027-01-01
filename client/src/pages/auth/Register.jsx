import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import AuthShell from "./AuthShell";
import AuthField from "../../components/auth/AuthField";
import PasswordChecklist from "../../components/auth/PasswordChecklist";
import { registerUser } from "../../api/auth";

const registerSchema = z
  .object({
    email: z.string().email({ message: "รูปแบบอีเมลไม่ถูกต้อง" }),
    password: z.string().min(8, { message: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร" }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "รหัสผ่านไม่ตรงกัน",
    path: ["confirmPassword"],
  });

const Register = () => {
  const navigate = useNavigate();
  const { state } = useLocation(); // หน้าที่จะกลับไปหลัง login
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(registerSchema) });

  const password = useWatch({ control, name: "password" }) || "";

  const onSubmit = async (data) => {
    try {
      await registerUser(data);
      toast.success("สมัครสมาชิกสำเร็จ เข้าสู่ระบบได้เลย");
      navigate("/login", { state });
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "สมัครสมาชิกไม่สำเร็จ");
    }
  };

  return (
    <AuthShell
      title="สมัครสมาชิก"
      subtitle="ฟรี ใช้แค่อีเมลกับรหัสผ่าน"
      footer={
        <>
          มีบัญชีอยู่แล้ว?{" "}
          <Link to="/login" state={state} className="font-semibold text-primary hover:underline">
            เข้าสู่ระบบ
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <AuthField id="email" label="อีเมล" type="email" placeholder="you@example.com" autoComplete="email"
          error={errors.email} {...register("email")} />
        <AuthField id="password" label="รหัสผ่าน" type="password" placeholder="ตั้งรหัสผ่าน" autoComplete="new-password"
          error={errors.password} {...register("password")}>
          <PasswordChecklist password={password} />
        </AuthField>
        <AuthField id="confirmPassword" label="ยืนยันรหัสผ่าน" type="password" placeholder="กรอกรหัสผ่านอีกครั้ง" autoComplete="new-password"
          error={errors.confirmPassword} {...register("confirmPassword")} />

        <Button type="submit" disabled={isSubmitting} className="h-12 w-full rounded-full text-base font-semibold transition-transform active:scale-[0.97]">
          {isSubmitting ? "กำลังสมัคร..." : "สมัครสมาชิก"}
        </Button>
      </form>
    </AuthShell>
  );
};

export default Register;
