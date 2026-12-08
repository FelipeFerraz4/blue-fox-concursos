-- CreateTable
CREATE TABLE "user_profiles" (
    "id" TEXT NOT NULL,
    "keycloakId" TEXT NOT NULL,
    "codeNumber" SERIAL NOT NULL,
    "displayName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_keycloakId_key" ON "user_profiles"("keycloakId");

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_codeNumber_key" ON "user_profiles"("codeNumber");
