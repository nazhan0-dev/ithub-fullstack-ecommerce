// ย่อรูปก่อนอัปโหลด: ด้านยาวไม่เกิน maxSize (สัดส่วนเดิม) -> JPEG แบบ data URL
// รองพื้นขาวให้ PNG พื้นใส (JPEG ไม่มีพื้นใส ถ้าไม่รองจะกลายเป็นสีดำ)
export const resizeImage = async (file, maxSize, quality = 0.85) => {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(img.src);
  }
};
