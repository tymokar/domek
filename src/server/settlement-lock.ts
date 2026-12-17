import { ValidationError } from "../shared/types";
import { db } from "./db";

export function checkPendingSettlement(): void {
  if (db.query("SELECT id FROM settlements WHERE confirmed_at IS NULL").get()) {
    throw new ValidationError("Najpierw potwierdź lub anuluj oczekujące rozliczenie.");
  }
}
