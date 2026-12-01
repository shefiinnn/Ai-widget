import { z } from "zod";
import { cart, catalogue, changeCart, details } from "./commerce";
import type { Product } from "../../../packages/contracts";
const item = z.object({ productId: z.string().max(60) }).strict();
const schemas = {
  search_products: z
    .object({
      query: z.string().max(100),
      maxPricePaise: z.number().int().nonnegative().optional(),
    })
    .strict(),
  get_product_details: item,
  get_cart: z.object({}).strict(),
  add_to_cart: item.extend({ quantity: z.number().int().min(1).max(20) }),
  set_cart_quantity: item.extend({ quantity: z.number().int().min(1).max(20) }),
  remove_from_cart: item,
};
const descriptions = {
  search_products:
    "Search catalogue by short keyword and optional maximum INR paise.",
  get_product_details: "Look up a catalogue product by its exact id.",
  get_cart: "Read the current shopping bag.",
  add_to_cart: "Add an explicitly requested product and quantity.",
  set_cart_quantity: "Set the requested absolute quantity.",
  remove_from_cart: "Remove the requested product.",
};
export const definitions = Object.entries(schemas).map(([name, schema]) => ({
  type: "function",
  function: {
    name,
    description: descriptions[name as keyof typeof schemas],
    parameters: z.toJSONSchema(schema, { target: "draft-7" }),
  },
}));
export async function runTool(
  name: string,
  args: unknown,
  session: string,
  action: string,
): Promise<{ text: string; products: Product[]; changed?: boolean }> {
  if (name === "search_products") {
    const { query, maxPricePaise } = schemas.search_products.parse(args);
    const products = await catalogue(query, maxPricePaise);
    return {
      text: products.length
        ? "Here are the matching products."
        : "No products matched that search.",
      products,
    };
  }
  if (name === "get_product_details") {
    const product = await details(item.parse(args).productId);
    return { text: product.description, products: [product] };
  }
  if (name === "get_cart") {
    schemas.get_cart.parse(args);
    const bag = await cart(session);
    return {
      text: bag.items.length
        ? "Your bag: " +
          bag.items.map((x) => x.quantity + " × " + x.product.name).join(", ") +
          ". Total ₹" +
          bag.total / 100
        : "Your bag is empty.",
      products: [],
    };
  }
  if (
    name !== "add_to_cart" &&
    name !== "set_cart_quantity" &&
    name !== "remove_from_cart"
  )
    throw Error("Unknown tool");
  const input = schemas[name].parse(args);
  const quantity = "quantity" in input ? Number(input.quantity) : 0;
  const bag = await changeCart(
    session,
    input.productId,
    quantity,
    name === "add_to_cart" ? "add" : "set",
    action,
  );
  return {
    text: "Bag updated. Total ₹" + bag.total / 100 + ".",
    products: [],
    changed: true,
  };
}
