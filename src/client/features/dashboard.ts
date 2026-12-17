import type { Dashboard } from "../../shared/types";
import { api } from "../lib/api";

export async function getDashboard(): Promise<Dashboard> {
  const response = await api("/api/dashboard");
  return response.json();
}
