export const numberFormat = (num) => Math.round(Number(num) || 0).toLocaleString("en-US");

// มีเศษสตางค์ -> แสดง 2 ตำแหน่ง ให้ตรงกับยอดที่ตัดเงินจริง (99.5 -> ฿99.50)
export const priceFormat = (num) => {
  const value = Math.round((Number(num) || 0) * 100) / 100;
  if (Number.isInteger(value)) return `฿${numberFormat(value)}`;
  return `฿${value.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
};
