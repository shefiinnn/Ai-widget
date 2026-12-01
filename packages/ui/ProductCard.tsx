import type { Product } from "@frequency/contracts";
import { money, productImageOrigin } from "@frequency/api-client";
import { ArrowUpRight, Plus } from "lucide-react";
export function ProductCard({
  product,
  onDetails,
  onAdd,
  small = false,
}: {
  product: Product;
  onDetails?: (p: Product) => void;
  onAdd: (p: Product) => void;
  small?: boolean;
}) {
  return (
    <article className={small ? "miniProduct" : "productCard"}>
      <button
        className="productImage"
        aria-label={"View " + product.name}
        onClick={() => (onDetails ? onDetails(product) : onAdd(product))}
      >
        <img
          loading="lazy"
          src={productImageOrigin + product.image}
          alt={product.name + " in " + product.finish}
        />
        {!small && (
          <span className="roundArrow">
            <ArrowUpRight size={17} />
          </span>
        )}
      </button>
      <div className="productBody">
        <small>
          {product.category} · {product.finish}
        </small>
        <h3>{product.name}</h3>
        <strong>{money(product.price)}</strong>
      </div>
      <button
        className="addButton"
        title={"Add " + product.name + " to bag"}
        aria-label={"Add " + product.name + " to bag"}
        onClick={() => onAdd(product)}
      >
        <Plus size={18} />
      </button>
    </article>
  );
}
