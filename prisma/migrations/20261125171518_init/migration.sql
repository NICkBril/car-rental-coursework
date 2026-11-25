-- CreateEnum
CREATE TYPE "car_status" AS ENUM ('available', 'rented', 'maintenance', 'unavailable');

-- CreateEnum
CREATE TYPE "rental_status" AS ENUM ('planned', 'active', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('paid', 'cancelled', 'pending_confirmation');

-- CreateTable
CREATE TABLE "customer" (
    "customer_id" SERIAL NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "street" VARCHAR(100) NOT NULL,
    "house_number" VARCHAR(20) NOT NULL,

    CONSTRAINT "customer_pkey" PRIMARY KEY ("customer_id")
);

-- CreateTable
CREATE TABLE "car_model" (
    "car_model_id" SERIAL NOT NULL,
    "brand" VARCHAR(100) NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "daily_rate" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "car_model_pkey" PRIMARY KEY ("car_model_id")
);

-- CreateTable
CREATE TABLE "branch" (
    "branch_id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "street" VARCHAR(100) NOT NULL,
    "house_number" VARCHAR(20) NOT NULL,

    CONSTRAINT "branch_pkey" PRIMARY KEY ("branch_id")
);

-- CreateTable
CREATE TABLE "car" (
    "car_id" SERIAL NOT NULL,
    "car_model_id" INTEGER NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "status" "car_status" NOT NULL DEFAULT 'available',
    "color" VARCHAR(50) NOT NULL,

    CONSTRAINT "car_pkey" PRIMARY KEY ("car_id")
);

-- CreateTable
CREATE TABLE "rental" (
    "rental_id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "car_id" INTEGER NOT NULL,
    "pickup_branch_id" INTEGER NOT NULL,
    "return_branch_id" INTEGER NOT NULL,
    "start_date" TIMESTAMP(6) NOT NULL,
    "end_date" TIMESTAMP(6) NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "status" "rental_status" NOT NULL DEFAULT 'planned',

    CONSTRAINT "rental_pkey" PRIMARY KEY ("rental_id")
);

-- CreateTable
CREATE TABLE "payment" (
    "payment_id" SERIAL NOT NULL,
    "rental_id" INTEGER NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "payment_date" TIMESTAMP(6) NOT NULL,
    "status" "payment_status" NOT NULL DEFAULT 'pending_confirmation',

    CONSTRAINT "payment_pkey" PRIMARY KEY ("payment_id")
);

-- CreateTable
CREATE TABLE "review" (
    "review_id" SERIAL NOT NULL,
    "rental_id" INTEGER NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_pkey" PRIMARY KEY ("review_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_email_key"
ON "customer"("email");

-- CreateIndex
CREATE INDEX "car_car_model_id_idx"
ON "car"("car_model_id");

-- CreateIndex
CREATE INDEX "car_branch_id_idx"
ON "car"("branch_id");

-- CreateIndex
CREATE INDEX "car_status_idx"
ON "car"("status");

-- CreateIndex
CREATE INDEX "rental_customer_id_idx"
ON "rental"("customer_id");

-- CreateIndex
CREATE INDEX "rental_car_id_start_date_end_date_idx"
ON "rental"("car_id", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "rental_pickup_branch_id_idx"
ON "rental"("pickup_branch_id");

-- CreateIndex
CREATE INDEX "rental_return_branch_id_idx"
ON "rental"("return_branch_id");

-- CreateIndex
CREATE INDEX "rental_status_idx"
ON "rental"("status");

-- CreateIndex
CREATE INDEX "payment_rental_id_idx"
ON "payment"("rental_id");

-- CreateIndex
CREATE INDEX "payment_status_idx"
ON "payment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "review_rental_id_key"
ON "review"("rental_id");

-- AddForeignKey
ALTER TABLE "car"
ADD CONSTRAINT "car_car_model_id_fkey"
FOREIGN KEY ("car_model_id")
REFERENCES "car_model"("car_model_id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "car"
ADD CONSTRAINT "car_branch_id_fkey"
FOREIGN KEY ("branch_id")
REFERENCES "branch"("branch_id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental"
ADD CONSTRAINT "rental_customer_id_fkey"
FOREIGN KEY ("customer_id")
REFERENCES "customer"("customer_id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental"
ADD CONSTRAINT "rental_car_id_fkey"
FOREIGN KEY ("car_id")
REFERENCES "car"("car_id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental"
ADD CONSTRAINT "rental_pickup_branch_id_fkey"
FOREIGN KEY ("pickup_branch_id")
REFERENCES "branch"("branch_id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental"
ADD CONSTRAINT "rental_return_branch_id_fkey"
FOREIGN KEY ("return_branch_id")
REFERENCES "branch"("branch_id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment"
ADD CONSTRAINT "payment_rental_id_fkey"
FOREIGN KEY ("rental_id")
REFERENCES "rental"("rental_id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review"
ADD CONSTRAINT "review_rental_id_fkey"
FOREIGN KEY ("rental_id")
REFERENCES "rental"("rental_id")
ON DELETE RESTRICT
ON UPDATE CASCADE;


-- AddCheckConstraints
ALTER TABLE "car_model"
ADD CONSTRAINT "car_model_daily_rate_check"
CHECK ("daily_rate" >= 0);

ALTER TABLE "rental"
ADD CONSTRAINT "rental_dates_check"
CHECK ("end_date" > "start_date");

ALTER TABLE "rental"
ADD CONSTRAINT "rental_price_check"
CHECK ("price" >= 0);

ALTER TABLE "payment"
ADD CONSTRAINT "payment_amount_check"
CHECK ("amount" > 0);

ALTER TABLE "review"
ADD CONSTRAINT "review_rating_check"
CHECK ("rating" BETWEEN 1 AND 5);
