export type Product = {
  id: string;
  name: string;
  category: string;
  finish: string;
  price: number;
  description: string;
  image: string;
};
export type CartLine = { product: Product; quantity: number };
export type Cart = { items: CartLine[]; total: number };
export type Reply = {
  text: string;
  products: Product[];
  mode: "openrouter" | "groq" | "catalogue" | "simulator";
};
export type Turn = { id: string; prompt: string; reply: Reply | null };
export type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "products"; products: Product[] }
  | { type: "cart" }
  | { type: "done"; reply: Reply }
  | { type: "error"; text: string };
