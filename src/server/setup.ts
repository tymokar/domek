import { db } from "./db";
import { createUser, getUsers, parseUserName } from "./routes/users";

const names = [1, 2].map((i) => parseUserName(prompt(`Imię osoby ${i}: `)));
if (names[0] === names[1]) {
  throw new Error("Imiona użytkowników muszą być różne.");
}

db.transaction(() => {
  if (getUsers().length) throw new Error("Konta już istnieją.");
  names.forEach((name) => createUser(name));
})();

console.log("Udało się stworzyć konta! Możesz uruchomić aplikację!");
