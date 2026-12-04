-- CreateTable
CREATE TABLE "app_data" (
    "key" VARCHAR(64) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" INTEGER,

    CONSTRAINT "app_data_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "app_data_updated_by_id_idx" ON "app_data"("updated_by_id");

-- AddForeignKey
ALTER TABLE "app_data" ADD CONSTRAINT "app_data_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
