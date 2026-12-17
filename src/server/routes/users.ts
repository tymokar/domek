import { db } from "../db";
import { type User, ValidationError } from "../../shared/types";

export function parseUserName(input: unknown): string {
  if (typeof input !== "string") {
    throw new ValidationError("Imię musi być tekstem.");
  }

  const name = input.trim();
  if (!name) throw new ValidationError("Imię nie może być puste.");

  return name;
}

export function getUsers() {
  return db.query<User, []>("SELECT * FROM users ORDER BY id").all();
}

export function createUser(input: unknown) {
  const trimmedName = parseUserName(input);

  const existingUser = db
    .query<User, [string]>("SELECT id, name FROM users WHERE name = ?")
    .get(trimmedName);
  if (existingUser) return existingUser;

  return db
    .query<User, [string]>("INSERT INTO users(name) VALUES (?) RETURNING id, name")
    .get(trimmedName)!;
}
