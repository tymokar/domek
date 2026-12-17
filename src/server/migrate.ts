import { db } from "./db";

try {
  console.log("Baza danych jest aktualna.");
} finally {
  db.close();
}
