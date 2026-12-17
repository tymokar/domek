import { getCategoryAppearance } from "./category-appearance";

export function CategoryIcon(props: { categoryId: number | null; categoryName: string | null }) {
  const { icon: Icon, color } = getCategoryAppearance(props.categoryId, props.categoryName);

  return (
    <span
      className="expense-icon category-icon"
      aria-hidden="true"
      style={{
        color,
        backgroundColor: `color-mix(in srgb, ${color} 22%, var(--card))`,
      }}
    >
      <Icon size={26} strokeWidth={1.75} />
    </span>
  );
}
