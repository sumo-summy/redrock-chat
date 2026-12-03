CREATE TABLE "CollabDocument" (
  "id" TEXT NOT NULL, "groupId" TEXT NOT NULL, "title" TEXT NOT NULL, "creatorId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3), CONSTRAINT "CollabDocument_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CollabDocument_groupId_updatedAt_idx" ON "CollabDocument"("groupId", "updatedAt");
CREATE TABLE "DocumentUpdate" (
  "id" BIGSERIAL NOT NULL, "documentId" TEXT NOT NULL, "actorId" TEXT NOT NULL, "data" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "DocumentUpdate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DocumentUpdate_documentId_id_idx" ON "DocumentUpdate"("documentId", "id");
CREATE TABLE "DocumentVersion" (
  "id" TEXT NOT NULL, "documentId" TEXT NOT NULL, "actorId" TEXT NOT NULL, "content" TEXT NOT NULL,
  "reason" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DocumentVersion_documentId_createdAt_idx" ON "DocumentVersion"("documentId", "createdAt");
CREATE TABLE "DocumentComment" (
  "id" TEXT NOT NULL, "documentId" TEXT NOT NULL, "actorId" TEXT NOT NULL, "text" TEXT NOT NULL,
  "quote" TEXT NOT NULL, "anchor" JSONB NOT NULL, "mentions" TEXT[], "parentId" TEXT,
  "resolved" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentComment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DocumentComment_documentId_createdAt_idx" ON "DocumentComment"("documentId", "createdAt");
CREATE TABLE "DocumentPresence" (
  "id" TEXT NOT NULL, "documentId" TEXT NOT NULL, "userId" TEXT NOT NULL,
  "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "DocumentPresence_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DocumentPresence_documentId_lastSeen_idx" ON "DocumentPresence"("documentId", "lastSeen");
ALTER TABLE "DocumentUpdate" ADD CONSTRAINT "DocumentUpdate_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "CollabDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "CollabDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentComment" ADD CONSTRAINT "DocumentComment_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "CollabDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentPresence" ADD CONSTRAINT "DocumentPresence_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "CollabDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
