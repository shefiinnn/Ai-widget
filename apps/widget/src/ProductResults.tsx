import type { Product } from "@frequency/contracts";
import { ProductCard } from "@frequency/ui/ProductCard";
export type ProductActions = {
  onDetails: (product: Product) => void;
  onAdd: (product: Product) => void;
};
export function ProductResults({
  items,
  onDetails,
  onAdd,
}: { items: Product[] } & ProductActions) {
  return items.map((product) => (
    <ProductCard
      key={product.id}
      product={product}
      small
      onDetails={onDetails}
      onAdd={onAdd}
    />
  ));
}
