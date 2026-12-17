import type { Category } from "../../shared/types";
import { db } from "../db";

export function getCategories(): Category[] {
  return db.query<Category, []>("SELECT id, name FROM categories ORDER BY id").all();
}
