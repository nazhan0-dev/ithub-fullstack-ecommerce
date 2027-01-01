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
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setIsLoading(true);
    setMessage(null);
    try {
      const payload = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
      });

      if (payload.error) {
        setMessage(payload.error.message);
        toast.error(payload.error.message);
      } else if (payload.paymentIntent.status === "succeeded") {
        await saveOrder(payload);
        clearCart();
        toast.success("ชำระเงินสำเร็จ!");
        navigate("/user/history");
      } else {
        toast.warning("ชำระเงินไม่สำเร็จ");
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "เกิดข้อผิดพลาดในการบันทึกคำสั่งซื้อ");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <PaymentElement options={{ layout: "tabs" }} />
      <Button disabled={isLoading || !stripe || !elements} className="h-12 w-full rounded-full text-base">
        {isLoading && <Loader2 className="animate-spin" />}
        {isLoading ? "กำลังชำระเงิน..." : "ชำระเงิน"}
      </Button>
      {message && <p role="alert" className="text-center text-sm text-destructive">{message}</p>}
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Lock size={12} /> ชำระเงินอย่างปลอดภัยผ่าน Stripe
      </p>
    </form>
  );
}
