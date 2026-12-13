CREATE TYPE "AiTurnStatus" AS ENUM ('GENERATING', 'COMPLETE', 'STOPPED', 'FAILED');

CREATE TABLE "AiChat" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "generationId" TEXT,
  "generationExpiresAt" TIMESTAMP(3),
  CONSTRAINT "AiChat_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AiChat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AiTurn" (
  "id" TEXT NOT NULL,
  "chatId" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL DEFAULT '',
  "status" "AiTurnStatus" NOT NULL DEFAULT 'GENERATING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AiTurn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AiTurn_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "AiChat"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AiChat_userId_updatedAt_idx" ON "AiChat"("userId", "updatedAt");
CREATE INDEX "AiTurn_chatId_createdAt_id_idx" ON "AiTurn"("chatId", "createdAt", "id");
