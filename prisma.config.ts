import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Prisma CLI config. Migrations use DIRECT_URL (session pooler, port 5432);
 * the app at runtime uses DATABASE_URL through the pg adapter (see lib/db.ts).
 *
 * `env()` from prisma/config throws when a variable is missing, which would break
 * `prisma generate` in CI and on Vercel where no database is needed, so read
 * process.env directly and let commands that need a database report it.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL,
  },
});
