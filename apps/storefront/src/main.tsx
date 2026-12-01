import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ShoppingBag } from "lucide-react";
import { Brand } from "@frequency/ui/Brand";
import { FeaturedCarousel } from "./FeaturedCarousel";
import { Collection } from "./Collection";
import { install, openWidget } from "./embed";
import "./style.css";
const client = new QueryClient();
function Shop() {
  const [category, setCategory] = useState("All audio");
  useEffect(() => install(), []);
  return (
    <>
      <header className="topbar" id="top">
        <div className="navInner">
          <a href="#top" aria-label="Frequency home">
            <Brand />
          </a>
          <nav aria-label="Storefront">
            <a href="#collection">Shop audio</a>
          </nav>
          <button
            className="bagLink"
            aria-label="Open shopping bag"
            onClick={() => openWidget({ view: "bag" })}
          >
            <ShoppingBag size={17} /> <span>Bag</span>
          </button>
        </div>
      </header>
      <main className="shopMain">
        <FeaturedCarousel onBrowse={setCategory} />
        <Collection selection={category} onSelect={setCategory} />
      </main>
      <footer>
        <a href="#top" aria-label="Back to the top">
          <Brand />
        </a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <Shop />
  </QueryClientProvider>,
);
