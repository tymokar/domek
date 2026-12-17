import {
  Apple,
  Bus,
  Cat,
  CreditCard,
  Dumbbell,
  HeartPulse,
  House,
  Martini,
  Plane,
  ReceiptText,
  Shapes,
  Shirt,
  SoapDispenserDroplet,
  type LucideIcon,
} from "lucide-react";

const categoryAppearance = {
  "Żywność": { icon: Apple, color: "var(--category-food)" },
  "Rozrywka": { icon: Martini, color: "var(--category-entertainment)" },
  "Rachunki": { icon: ReceiptText, color: "var(--category-bills)" },
  "Subskrypcje": { icon: CreditCard, color: "var(--category-subscriptions)" },
  "Dom": { icon: House, color: "var(--category-home)" },
  "Kosmetyki": { icon: SoapDispenserDroplet, color: "var(--category-cosmetics)" },
  "Sport": { icon: Dumbbell, color: "var(--category-sport)" },
  "Ubrania": { icon: Shirt, color: "var(--category-clothing)" },
  "Zdrowie": { icon: HeartPulse, color: "var(--category-health)" },
  "Zwierzęta": { icon: Cat, color: "var(--category-pets)" },
  "Transport": { icon: Bus, color: "var(--category-transport)" },
  "Podróże": { icon: Plane, color: "var(--category-travel)" },
  "Inne": { icon: Shapes, color: "var(--category-other)" },
} satisfies Record<string, { icon: LucideIcon; color: string }>;

const uncategorizedAppearance = { icon: ReceiptText, color: categoryAppearance.Inne.color };

export function getCategoryAppearance(id: number | null, name: string | null) {
  if (name !== null && Object.hasOwn(categoryAppearance, name)) {
    return categoryAppearance[name as keyof typeof categoryAppearance];
  }
  // The original seed assigned ID 10 to the pet category, including on older installations.
  if (id === 10) return categoryAppearance.Zwierzęta;
  return uncategorizedAppearance;
}
