import { useState } from "react";
import { PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveOrder } from "../api/user";
import useEcomStore from "../store/ecom-store";

export default function CheckoutForm() {
  const clearCart = useEcomStore((state) => state.clearCart);
  const navigate = useNavigate();

  const stripe = useStripe();
  const elements = useElements();

  const [message, setMessage] = useState(null);
  const [paid, setPaid] = useState(null); // ตัดเงินแล้วแต่ยังบันทึกคำสั่งซื้อไม่ได้ -> กดอีกครั้ง = บันทึกอย่างเดียว
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setIsLoading(true);
    setMessage(null);
    try {
      const payload = paid || (await stripe.confirmPayment({ elements, redirect: "if_required" }));

      if (payload.error) {
        setMessage(payload.error.message);
        toast.error(payload.error.message);
      } else if (payload.paymentIntent.status === "succeeded") {
        setPaid(payload);
        await saveOrder(payload);
        clearCart();
        toast.success("ชำระเงินสำเร็จ!");
        navigate("/user/history");
      } else {
        toast.warning("ชำระเงินไม่สำเร็จ");
      }
    } catch (err) {
      console.error(err);
      if (err.response?.status === 409) {
        // สร้างคำสั่งซื้อไม่ได้และคืนเงินแล้ว (ของหมด/ยอดเปลี่ยน) -> กลับไปดูตะกร้า
        toast.error(err.response.data.message, { autoClose: false });
        navigate("/cart");
      } else {
        setMessage("ชำระเงินแล้ว แต่ยังบันทึกคำสั่งซื้อไม่สำเร็จ กดปุ่มด้านบนเพื่อบันทึกอีกครั้ง จะไม่มีการตัดเงินซ้ำ");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <div hidden={!!paid}>
        <PaymentElement options={{ layout: "tabs" }} />
      </div>
      <Button disabled={isLoading || !stripe || !elements} className="h-12 w-full rounded-full text-base">
        {isLoading && <Loader2 className="animate-spin" />}
        {isLoading ? "กำลังดำเนินการ..." : paid ? "บันทึกคำสั่งซื้ออีกครั้ง" : "ชำระเงิน"}
      </Button>
      {message && <p role="alert" className="text-center text-sm text-destructive">{message}</p>}
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Lock size={12} /> ชำระเงินอย่างปลอดภัยผ่าน Stripe
      </p>
    </form>
  );
}
