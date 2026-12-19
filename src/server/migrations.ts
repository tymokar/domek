import type { Database } from "bun:sqlite";

export function migrateDatabase(db: Database) {
  const migrations = [
    () => {
      db.run(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE CHECK (length(trim(name)) > 0)
        )
      `);

      db.run(`
        CREATE TABLE IF NOT EXISTS expenses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          paid_by INTEGER NOT NULL REFERENCES users(id),
          amount_cents INTEGER NOT NULL
            CHECK (typeof(amount_cents) = 'integer' AND amount_cents > 0),
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          date TEXT NOT NULL
        )
      `);

      db.run(`
        CREATE TABLE IF NOT EXISTS expense_shares (
          expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id),
          amount_cents INTEGER NOT NULL
            CHECK (typeof(amount_cents) = 'integer' AND amount_cents >= 0),
          PRIMARY KEY (expense_id, user_id)
        )
      `);
    },
    () => {
      db.run(`
          CREATE TABLE IF NOT EXISTS settlements (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              requested_by INTEGER NOT NULL REFERENCES users(id),
              amount_cents INTEGER NOT NULL
                CHECK (typeof(amount_cents) = 'integer' AND amount_cents >= 0),
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              confirmed_at TEXT
          );
        `);
      db.run(`ALTER TABLE expenses
              ADD COLUMN settlement_id INTEGER REFERENCES settlements(id);`);
      db.run(
        `CREATE UNIQUE INDEX one_pending_settlement ON settlements((1)) WHERE confirmed_at IS NULL;`,
      );
    },
    () => {
      db.run(`CREATE INDEX expenses_settlement_date ON expenses(settlement_id, date DESC, id DESC)`);
      db.run(`CREATE INDEX expenses_unsettled_payer ON expenses(paid_by) WHERE settlement_id IS NULL`);
      db.run(`CREATE INDEX shares_user_expense ON expense_shares(user_id, expense_id)`);
    },
    () => {
      db.run(`CREATE TABLE recurring_expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        paid_by INTEGER NOT NULL REFERENCES users(id),
        amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents > 0),
        title TEXT NOT NULL CHECK (length(trim(title)) > 0),
        first_date TEXT NOT NULL,
        next_date TEXT,
        active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
      )`);
      db.run(`CREATE TABLE recurring_expense_shares (
        recurring_expense_id INTEGER NOT NULL REFERENCES recurring_expenses(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id),
        amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer' AND amount_cents >= 0),
        PRIMARY KEY (recurring_expense_id, user_id)
      )`);
      db.run(`CREATE TABLE recurring_occurrences (
        recurring_expense_id INTEGER NOT NULL REFERENCES recurring_expenses(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        generated INTEGER NOT NULL DEFAULT 0 CHECK (generated IN (0, 1)),
        expense_id INTEGER REFERENCES expenses(id) ON DELETE SET NULL,
        PRIMARY KEY (recurring_expense_id, date)
      )`);
      db.run(`CREATE INDEX recurring_occurrences_pending ON recurring_occurrences(recurring_expense_id, date) WHERE generated = 0`);
      db.run(`CREATE INDEX recurring_occurrences_expense ON recurring_occurrences(expense_id)`);
    },
    () => {
      db.run(`CREATE TABLE categories (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE CHECK (length(trim(name)) > 0)
      )`);
      db.run(`ALTER TABLE expenses ADD COLUMN category_id INTEGER REFERENCES categories(id)`);
      db.run(`ALTER TABLE recurring_expenses ADD COLUMN category_id INTEGER REFERENCES categories(id)`);
      const insert = db.query("INSERT INTO categories (name) VALUES (?)");
      for (const name of [
        "Żywność", "Rozrywka", "Rachunki", "Subskrypcje", "Dom", "Kosmetyki",
        "Sport", "Ubrania", "Zdrowie", "Zwierzęta", "Transport", "Podróże", "Inne",
      ]) {
        insert.run(name);
      }
    },
    () => {
      db.run("ALTER TABLE expenses ADD COLUMN version INTEGER NOT NULL DEFAULT 1");
      db.run("ALTER TABLE recurring_expenses ADD COLUMN version INTEGER NOT NULL DEFAULT 1");
    },
    () => {
      db.run("CREATE INDEX IF NOT EXISTS expenses_date_stats ON expenses(date, category_id, amount_cents, paid_by)");
      db.run("CREATE INDEX IF NOT EXISTS recurring_expenses_active_due ON recurring_expenses(next_date, id) WHERE active = 1");
      db.run("CREATE INDEX IF NOT EXISTS recurring_occurrences_due_order ON recurring_occurrences(date, recurring_expense_id) WHERE generated = 0");
      db.run("CREATE INDEX IF NOT EXISTS settlements_confirmed_order ON settlements(confirmed_at DESC, id ASC) WHERE confirmed_at IS NOT NULL");
    },
  ];

  db.transaction(() => {
    const { user_version } = db
      .query<{ user_version: number }, []>("PRAGMA user_version")
      .get()!;

    if (user_version > migrations.length) {
      throw new Error("Baza ma nowszą wersję niż dostępne migracje.");
    }

    for (let i = user_version; i < migrations.length; i++) {
      migrations[i]!();
      db.run(`PRAGMA user_version = ${i + 1}`);
    }
  })();
}
