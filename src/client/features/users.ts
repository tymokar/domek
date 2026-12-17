import { api } from "../lib/api";
import type { User } from "../../shared/types";

export async function getUsers(): Promise<User[]> {
  const response = await api("/api/users");
  return response.json();
}
