import logo from "../../assets/logo.png";

// ส่วนหัว/ท้ายของฟอร์ม Login / Register (กรอบและแผงภาพอยู่ใน layouts/AuthLayout.jsx)
const AuthShell = ({ title, subtitle, children, footer }) => (
  <div>
    <img src={logo} alt="IT Hub" className="mb-6 hidden h-10 w-auto md:block" />
    <div className="mb-6 space-y-1">
      <h1 className="text-2xl font-bold tracking-tight md:text-[1.75rem]">{title}</h1>
      <p className="text-sm text-muted-foreground">{subtitle}</p>
    </div>
    {children}
    <p className="mt-5 text-center text-sm text-muted-foreground">{footer}</p>
  </div>
);

export default AuthShell;
