import { Database } from "bun:sqlite";
import { migrateDatabase } from "./migrations";

const dbPath =
  process.env.DATABASE_PATH ??
  new URL("../../expenses.sqlite", import.meta.url).pathname;

export const db = new Database(dbPath, { create: true });

db.run("PRAGMA foreign_keys = ON");
migrateDatabase(db);
