export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if ((process.env.DATABASE_URL ?? "").trim() === "") {
    console.error("DATABASE_URL is not set: production requires Postgres and will not fall back to a local database");
    process.exit(1);
  }
}
