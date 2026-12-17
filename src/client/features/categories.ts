import type { Category } from "@/shared/types";
import { api } from "../lib/api";

export async function getCategories(): Promise<Category[]> {
  const response = await api("/api/categories");
  return response.json();
}
