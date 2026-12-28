/*
  Warnings:

  - A unique constraint covering the columns `[couponId,userId]` on the table `CouponRedemption` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "CouponRedemption_couponId_userId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "CouponRedemption_couponId_userId_key" ON "CouponRedemption"("couponId", "userId");
