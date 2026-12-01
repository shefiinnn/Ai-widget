import { catalogue } from "./commerce";
import { runTool } from "./tools";
import type { Reply } from "../../../packages/contracts";

export async function catalogueGuide(
  prompt: string,
  session: string,
  action: string,
): Promise<{ reply: Reply; changed?: boolean }> {
  const normalized = prompt
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "");
  const wrap = (
    text: string,
    products: Reply["products"] = [],
    changed = false,
  ) => ({ reply: { mode: "catalogue" as const, text, products }, changed });
  if (/^(?:show|view|open) (?:my |the )?(?:bag|cart)$/.test(normalized)) {
    const result = await runTool("get_cart", {}, session, action);
    return wrap(result.text);
  }
  // Only exact, single-product commands can change a bag in catalogue mode.
  const add = normalized.match(
    /^add (?:(\d{1,2}) (?:x )?)?([a-z][a-z0-9 ]*?)(?: to (?:my |the )?(?:bag|cart))?$/,
  );
  const remove = normalized.match(
    /^remove ([a-z][a-z0-9 ]*?)(?: from (?:my |the )?(?:bag|cart))?$/,
  );
  const set = normalized.match(/^set (.+?) quantity to (\d{1,2})$/);
  const detail = normalized.match(
    /^(?:details (?:for|of)|tell me about) (.+)$/,
  );
  const name = add?.[2] || remove?.[1] || set?.[1] || detail?.[1];
  if (name) {
    const matches = (await catalogue(name)).filter(
      (p) => p.name.toLowerCase() === name,
    );
    if (matches.length !== 1)
      return wrap("Choose an exact product name from the catalogue.", matches);
    const product = matches[0];
    if (detail) return wrap(product.description, [product]);
    const quantity = Number(add?.[1] || set?.[2] || 1);
    if (quantity < 1 || quantity > 20)
      return wrap("Choose a quantity from 1 to 20.");
    const tool = add
      ? "add_to_cart"
      : remove
        ? "remove_from_cart"
        : "set_cart_quantity";
    try {
      const result = await runTool(
        tool,
        { productId: product.id, ...(!remove && { quantity }) },
        session,
        action,
      );
      return wrap(result.text, [], true);
    } catch {
      return wrap(
        "Your bag could not be updated. Check its current quantities and try again.",
      );
    }
  }
  const category =
    normalized.match(/headphones?|earbuds?|speakers?/i)?.[0] || "";
  const budget = normalized
    .replace(/,/g, "")
    .match(/(?:under|below|less than|budget)\s*(?:rs\.?|₹)?\s*(\d+)/i);
  const products = (
    await catalogue(category, budget ? Number(budget[1]) * 100 : undefined)
  ).slice(0, 4);
  return wrap(
    products.length
      ? "Live AI is unavailable. Here are catalogue matches. You can also type “Add” followed by an exact product name."
      : "No products match that budget. Try a different amount or browse the catalogue.",
    products,
  );
}
