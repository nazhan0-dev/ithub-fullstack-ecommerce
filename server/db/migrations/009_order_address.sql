-- เก็บที่อยู่จัดส่งไว้กับคำสั่งซื้อ: ลูกค้าเปลี่ยนที่อยู่ภายหลัง คำสั่งซื้อเดิมไม่เปลี่ยนตาม
--   mysql -u root -p ecom < db/migrations/009_order_address.sql
ALTER TABLE `order` ADD COLUMN `address` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'ที่อยู่จัดส่ง ณ ตอนสั่งซื้อ' AFTER `orderedById`;

-- คำสั่งซื้อเก่าไม่ได้บันทึกที่อยู่ไว้ -> ใช้ที่อยู่ปัจจุบันของลูกค้า
UPDATE `order` o JOIN `user` u ON u.id = o.orderedById SET o.address = u.address;
