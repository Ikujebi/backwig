CREATE UNIQUE INDEX "Payment_one_active_per_order"
ON "Payment" ("orderId")
WHERE "status" IN ('PENDING', 'PROCESSING');