export const numberFormat = (num) => Math.round(Number(num) || 0).toLocaleString("en-US");

export const priceFormat = (num) => `฿${numberFormat(num)}`;
