import type { User } from "@/shared/types";
import { Button } from "../components/Button";
import { Card } from "../components/Card";

export function UserPicker(props: {
  users: User[];
  onSelect: (user: User) => void;
}) {
  return (
    <main className="centered-layout">
      <Card className="stack account-picker">
        <h1 className="page-title">Wybierz konto</h1>
        <div className="stack stack-compact">
          {props.users.map((user) => (
            <Button
              key={user.id}
              onClick={() => props.onSelect(user)}
              variant="secondary"
              className="w-full"
            >
              {user.name}
            </Button>
          ))}
        </div>
      </Card>
    </main>
  );
}
