import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { ArrowLeft, Loader2 } from "lucide-react";
import { removeFiles } from "../../api/removefile";
import { readProduct, updateProduct } from "../../api/product";
import ProductForm from "../../components/admin/ProductForm";
import { emptyProduct } from "../../utils/product";
import { PageHeader, Panel } from "../../components/admin/AdminUI";

const EditProduct = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [form, setForm] = useState(emptyProduct);
  const [savedIds, setSavedIds] = useState([]); // รูปที่บันทึกไว้เดิม
  const [quantityBefore, setQuantityBefore] = useState(null); // สต็อกตอนเปิดฟอร์ม ให้ server ตรวจว่ามีคนซื้อไประหว่างแก้ไหม
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    readProduct(id)
      .then((res) => {
        const images = res.data.images || [];
        setSavedIds(images.map((i) => i.public_id));
        setQuantityBefore(res.data.quantity);
        setForm({ ...emptyProduct, ...res.data, categoryId: res.data.categoryId ?? "", images });
      })
      .catch((err) => {
        console.error(err);
        toast.error("ไม่พบสินค้า");
      })
      .finally(() => setLoading(false));
  }, [id]);

  const formIds = form.images.map((i) => i.public_id);
  const removeUnused = (ids) => ids.forEach((id) => removeFiles(id).catch(() => {}));

  // ยกเลิก -> ทิ้งเฉพาะรูปที่เพิ่งอัปโหลด รูปเดิมอยู่ครบ
  const handleCancel = () => {
    removeUnused(formIds.filter((id) => !savedIds.includes(id)));
    navigate("/admin/product");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await updateProduct(id, { ...form, quantityBefore });
      removeUnused(savedIds.filter((saved) => !formIds.includes(saved)));
      toast.success("บันทึกการแก้ไขเรียบร้อย");
      navigate("/admin/product");
    } catch (error) {
      if (error.response?.status === 409) setQuantityBefore(error.response.data.quantity);
      else console.error(error);
      toast.error(error.response?.data?.message || "แก้ไขสินค้าไม่สำเร็จ", { autoClose: 8000 });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <Link
        to="/admin/product"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft size={16} /> กลับไปหน้าสินค้า
      </Link>
      <PageHeader title="แก้ไขสินค้า" description={form.title} />

      <Panel className="p-6">
        {loading ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="animate-spin" />
          </div>
        ) : (
          <ProductForm
            form={form}
            setForm={setForm}
            onSubmit={handleSubmit}
            submitting={submitting}
            submitLabel="บันทึกการแก้ไข"
            onCancel={handleCancel}
            savedIds={savedIds}
          />
        )}
      </Panel>
    </div>
  );
};

export default EditProduct;
