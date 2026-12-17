import { Card } from "../components/Card";

export function SetupNotice() {
  return (
    <main className="centered-layout">
      <Card className="account-picker">
        <h1 className="page-title">
          Uruchom komendę bun setup aby utworzyć konta!
        </h1>
      </Card>
    </main>
  );
}
