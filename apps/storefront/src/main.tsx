import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Activity,
  ArrowDown,
  ArrowUpRight,
  AudioLines,
  Headphones,
  ShoppingBag,
} from "lucide-react";
import { Brand } from "@frequency/ui/Brand";
import { Collection } from "./Collection";
import { ScaleSummary } from "./ScaleSummary";
import { Capacity } from "./Capacity";
import { install, openWidget } from "./embed";
import "./style.css";
const client = new QueryClient();
function Shop() {
  const [capacity, setCapacity] = useState(location.hash === "#capacity"),
    [category, setCategory] = useState("All audio");
  useEffect(() => {
    install();
    const update = () => setCapacity(location.hash === "#capacity");
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  function collection() {
    setCapacity(false);
    location.hash = "collection";
    requestAnimationFrame(() =>
      document.getElementById("collection")?.scrollIntoView(),
    );
  }
  return (
    <>
      <header className="topbar">
        <div className="navInner">
          <a href="#" aria-label="Frequency home">
            <Brand />
          </a>
          <nav>
            <button onClick={collection}>Collection</button>
            <a className={capacity ? "active" : ""} href="#capacity">
              <Activity size={15} /> System capacity
            </a>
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
      {capacity ? (
        <Capacity />
      ) : (
        <main className="shopMain">
          <section className="hero">
            <img
              className="heroPhoto"
              src="/photos/studio.jpg"
              alt="Graphite wireless over-ear headphones"
            />
            <div className="heroShade" />
            <div className="heroCopy">
              <div className="heroKicker">
                <AudioLines size={20} /> Personal audio
              </div>
              <h1>
                Find your
                <br />
                <em>frequency.</em>
              </h1>
              <p>Headphones, earbuds and speakers for the way you listen.</p>
              <button className="pill" onClick={collection}>
                Shop the collection <ArrowDown size={16} />
              </button>
            </div>
            <div className="heroTag">
              <Headphones size={16} /> Studio One <span>/ Graphite</span>
            </div>
          </section>
          <ScaleSummary />
          <section className="assistantStrip">
            <div className="assistantMark">
              <AudioLines size={24} />
            </div>
            <div>
              <h2>Meet your listening assistant</h2>
              <p>Compare audio gear, ask by voice, or build your bag.</p>
            </div>
            <button onClick={() => openWidget({ view: "chat" })}>
              Ask Frequency <ArrowUpRight size={17} />
            </button>
          </section>
          <Collection selection={category} onSelect={setCategory} />
        </main>
      )}
      <footer>
        <Brand />
        <span>Personal audio · Demo storefront</span>
        <a href="#capacity">System capacity ↗</a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <Shop />
  </QueryClientProvider>,
);
