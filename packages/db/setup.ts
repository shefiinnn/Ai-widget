import { readFile } from "node:fs/promises";
import { db, pool } from "./index";
import { products } from "./schema";
const catalogue = [
  [
    "studio",
    "Studio One",
    "Headphones",
    "Graphite",
    279900,
    "Wireless over-ear headphones with soft cushions, USB-C charging and a 32-hour battery.",
  ],
  [
    "buds",
    "Pocket Air",
    "Earbuds",
    "Chalk",
    189900,
    "Lightweight wireless earbuds with a pocket charging case and up to 20 hours of combined play.",
  ],
  [
    "speaker",
    "Room Mini",
    "Speakers",
    "Carbon",
    329900,
    "Compact Bluetooth speaker with a warm bass response and an 8-hour battery.",
  ],
  [
    "arc",
    "Arc Monitor",
    "Headphones",
    "Midnight",
    429900,
    "Closed-back wired studio headphones with a detachable cable and replaceable ear pads.",
  ],
  [
    "wave",
    "Daybreak",
    "Headphones",
    "Sunflower",
    229900,
    "Everyday on-ear wireless headphones with a folding headband and a 24-hour battery.",
  ],
  [
    "desk",
    "Desk Stereo",
    "Speakers",
    "Slate",
    549900,
    "A compact desktop speaker with Bluetooth and a 3.5 mm input.",
  ],
] as const;
async function setup() {
  for (const name of ["001_initial.sql", "002_checkout_revision.sql"])
    await pool.query(await readFile("packages/db/" + name, "utf8"));
  for (const [id, name, category, finish, price, description] of catalogue) {
    await db
      .insert(products)
      .values({
        id,
        name,
        category,
        finish,
        price,
        description,
        image: "/photos/" + id + ".jpg",
      })
      .onConflictDoNothing();
  }
  console.log("Schema ready. Six demo products seeded.");
}
setup()
  .finally(() => pool.end())
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
