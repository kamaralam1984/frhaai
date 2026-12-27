-- AlterTable
ALTER TABLE "ProviderConfiguration" ADD COLUMN     "lastTestAt" TIMESTAMP(3),
ADD COLUMN     "lastTestOk" BOOLEAN,
ADD COLUMN     "pricePer1kTokensUsd" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);
