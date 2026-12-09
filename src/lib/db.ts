import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaTiDBCloud } from "@tidbcloud/prisma-adapter";

async function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Thiếu DATABASE_URL.");
  if (process.env.DATABASE_DRIVER === "tidb") return new PrismaClient({ adapter: new PrismaTiDBCloud({
    url,
    // Prisma's JS query compiler decodes JSON itself; TiDB's default decoder
    // would produce an object and cause a second JSON.parse on snapshots/tags.
    decoders: { JSON: (raw: string) => raw },
  }) });
  // Only Node development uses TCP; the deployed Worker uses TiDB HTTPS.
  const { PrismaMariaDb } = await import("@prisma/adapter-mariadb");
  const parsed = new URL(url);
  return new PrismaClient({ adapter: new PrismaMariaDb({ host: parsed.hostname, port: Number(parsed.port || 3306),
    user: decodeURIComponent(parsed.username), password: decodeURIComponent(parsed.password), database: parsed.pathname.slice(1), connectionLimit: 3,
    allowPublicKeyRetrieval: ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname),
    ...(parsed.searchParams.get("sslaccept") === "strict" ? { ssl: { rejectUnauthorized: true } } : {}),
  }) });
}
const globalDb = globalThis as unknown as { portfolioDb?: PrismaClient };
export const db = globalDb.portfolioDb ?? await createClient();
if (process.env.NODE_ENV !== "production") globalDb.portfolioDb = db;
