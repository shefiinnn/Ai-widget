import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Search, X } from "lucide-react";
import { ProductCard } from "../../../packages/ui/ProductCard";
import { apiOrigin, money, productQuery } from "../../../packages/api-client";
import type { Product } from "../../../packages/contracts";
import { openWidget } from "./embed";
export function Collection({
  selection,
  onSelect,
}: {
  selection: string;
  onSelect: (s: string) => void;
}) {
  const query = useQuery(productQuery),
    [term, setTerm] = useState(""),
    [detail, setDetail] = useState<Product | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (detail) modal.current?.showModal();
  }, [detail]);
  const filtered =
    query.data?.filter(
      (p) =>
        (selection === "All audio" || p.category === selection) &&
        (p.name + " " + p.category).toLowerCase().includes(term.toLowerCase()),
    ) || [];
  const add = (p: Product) => {
    modal.current?.close();
    openWidget({ view: "add", productId: p.id });
  };
  return (
    <section className="collection" id="collection">
      <div className="collectionTop">
        <div>
          <p className="overline">Product catalogue</p>
          <h2>
            The collection<span>.</span>
          </h2>
        </div>
        <label className="search">
          <Search size={16} />
          <input
            aria-label="Search products"
            value={term}
            placeholder="Search audio"
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
      </div>
      <div className="filters">
        {["All audio", "Headphones", "Earbuds", "Speakers"].map((c) => (
          <button
            key={c}
            aria-pressed={selection === c}
            onClick={() => onSelect(c)}
          >
            {c}
          </button>
        ))}
      </div>
      {query.isError ? (
        <p className="notice">
          The catalogue is unavailable.{" "}
          <button className="link" onClick={() => query.refetch()}>
            Try again
          </button>
        </p>
      ) : query.isPending ? (
        <p>Loading the collection…</p>
      ) : filtered.length ? (
        <div className="productGrid">
          {filtered.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onDetails={setDetail}
              onAdd={add}
            />
          ))}
        </div>
      ) : (
        <p>No matching products. Try another search.</p>
      )}
      <dialog ref={modal} onClose={() => setDetail(null)}>
        {detail && (
          <div className="detail">
            <button
              className="iconButton closeDetail"
              aria-label="Close details"
              onClick={() => modal.current?.close()}
            >
              <X size={18} />
            </button>
            <img src={apiOrigin + detail.image} alt={detail.name} />
            <div>
              <p className="overline">
                {detail.category} / {detail.finish}
              </p>
              <h2>{detail.name}</h2>
              <p>{detail.description}</p>
              <strong>{money(detail.price)}</strong>
              <button className="pill" onClick={() => add(detail)}>
                Add to bag <ArrowUpRight size={17} />
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
