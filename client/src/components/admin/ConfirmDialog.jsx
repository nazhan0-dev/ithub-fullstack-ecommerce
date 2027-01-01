import { AlertDialog } from "radix-ui";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

// กล่องยืนยันการลบในหลังร้าน (เรียกผ่าน hooks/useConfirm)
const ConfirmDialog = ({ title, text, confirmText = "ลบ", onAnswer }) => (
  <AlertDialog.Root open onOpenChange={(open) => !open && onAnswer(false)}>
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/40 animate-in fade-in-0" />
      <AlertDialog.Content
        {...(!text && { "aria-describedby": undefined })}
        className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-white p-6 shadow-2xl animate-in fade-in-0 zoom-in-95"
      >
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-red-50 text-red-600">
            <Trash2 size={20} />
          </span>
          <div className="min-w-0 space-y-1 self-center">
            <AlertDialog.Title className="break-words text-lg font-bold leading-snug">{title}</AlertDialog.Title>
            {text && <AlertDialog.Description className="break-words text-sm text-muted-foreground">{text}</AlertDialog.Description>}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <AlertDialog.Cancel asChild>
            <Button variant="outline" className="h-10 rounded-full px-5">ยกเลิก</Button>
          </AlertDialog.Cancel>
          <Button className="h-10 rounded-full bg-red-600 px-5 hover:bg-red-700" onClick={() => onAnswer(true)}>{confirmText}</Button>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>
);

export default ConfirmDialog;
