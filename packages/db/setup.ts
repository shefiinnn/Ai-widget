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
  [
    "night-shift",
    "Night Shift",
    "Headphones",
    "Black",
    349900,
    "Wireless over-ear headphones with memory foam cushions and up to 40 hours of playback.",
  ],
  [
    "canopy",
    "Canopy",
    "Headphones",
    "Sage",
    499900,
    "Over-ear wireless headphones with active noise cancellation and a transparency mode.",
  ],
  [
    "aperture",
    "Aperture",
    "Headphones",
    "Silver",
    749900,
    "Open-back wired headphones with breathable pads and a detachable cable for desktop listening.",
  ],
  [
    "transit",
    "Transit",
    "Headphones",
    "Navy",
    599900,
    "Fold-flat wireless over-ear headphones with active noise cancellation and a travel case.",
  ],
  [
    "linen",
    "Linen",
    "Headphones",
    "Ivory",
    319900,
    "Lightweight wireless on-ear headphones with a padded headband and USB-C charging.",
  ],
  [
    "cue",
    "Cue",
    "Headphones",
    "Black",
    359900,
    "Closed-back wired headphones with a 3.5 mm plug and swivel ear cups for monitoring.",
  ],
  [
    "ember",
    "Ember",
    "Headphones",
    "Rust",
    389900,
    "Foldable wireless on-ear headphones with tactile controls and a compact carry pouch.",
  ],
  [
    "hush",
    "Hush",
    "Earbuds",
    "Graphite",
    399900,
    "Wireless stem earbuds with active noise cancellation and adjustable ambient listening.",
  ],
  [
    "cloudline",
    "Cloudline",
    "Earbuds",
    "White",
    259900,
    "Wireless stem earbuds with dual microphones and a pocket-sized USB-C charging case.",
  ],
  [
    "lilac-mini",
    "Lilac Mini",
    "Earbuds",
    "Lilac",
    159900,
    "Compact wireless earbuds with low-profile housings and three sizes of silicone tips.",
  ],
  [
    "stride",
    "Stride",
    "Earbuds",
    "Black",
    329900,
    "Wireless sports earbuds with flexible ear hooks, splash resistance and physical controls.",
  ],
  [
    "open-loop",
    "Open Loop",
    "Earbuds",
    "Cream",
    449900,
    "Wireless open-ear earbuds let you hear your surroundings on walks and commutes.",
  ],
  [
    "signal",
    "Signal",
    "Earbuds",
    "Silver",
    219900,
    "Wired in-ear monitors with a braided 3.5 mm cable and replaceable silicone tips.",
  ],
  [
    "ruby",
    "Ruby",
    "Earbuds",
    "Crimson",
    279900,
    "Wireless earbuds with touch controls, a low-latency mode and a matching charging case.",
  ],
  [
    "harbor",
    "Harbor",
    "Speakers",
    "Black",
    379900,
    "A compact water-resistant Bluetooth speaker with covered USB-C charging.",
  ],
  [
    "field-column",
    "Field Column",
    "Speakers",
    "Forest",
    479900,
    "A portable Bluetooth speaker with wraparound sound and up to 14 hours of playback.",
  ],
  [
    "mantle",
    "Mantle",
    "Speakers",
    "Cream",
    699900,
    "A tabletop speaker with a woven grille, separate bass and treble controls, and a wired input.",
  ],
  [
    "walnut-duo",
    "Walnut Duo",
    "Speakers",
    "Walnut",
    899900,
    "A powered desktop stereo pair with wood cabinets and line-in connectivity.",
  ],
  [
    "trail-clip",
    "Trail Clip",
    "Speakers",
    "Navy",
    249900,
    "A palm-sized Bluetooth speaker with a clip for a bag strap and easy-access controls.",
  ],
  [
    "lowline",
    "Lowline",
    "Speakers",
    "Ivory",
    649900,
    "A slim desktop soundbar with USB audio, Bluetooth and a front-facing volume control.",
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
  console.log(`Schema ready. ${catalogue.length} demo products seeded.`);
}
setup()
  .finally(() => pool.end())
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
