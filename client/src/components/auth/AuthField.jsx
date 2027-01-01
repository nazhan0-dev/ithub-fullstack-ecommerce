import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// ช่องกรอกของหน้า Login / Register: ป้าย + ช่องพื้นอ่อน + ข้อความผิดพลาด
// type="password" มีปุ่มดู/ซ่อนให้ · children = เนื้อหาใต้ช่อง
const AuthField = ({ id, label, type, error, children, ...props }) => {
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <div className="relative">
        <Input
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            "h-12 rounded-[14px] border-transparent bg-muted px-4 shadow-none focus-visible:bg-white focus-visible:ring-primary/15",
            isPassword && "pr-12",
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? "ซ่อนรหัสผ่าน" : "ดูรหัสผ่าน"}
            className="absolute right-0 top-0 grid size-12 place-items-center rounded-[14px] text-muted-foreground hover:text-foreground"
          >
            {shown ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error && <p id={`${id}-error`} className="text-xs text-destructive">{error.message}</p>}
      {children}
    </div>
  );
};

export default AuthField;
