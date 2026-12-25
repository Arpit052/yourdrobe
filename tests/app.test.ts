import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { colorInName } from "../src/lib/types";
import type { Garment, Person, PersonPhoto } from "../src/lib/types";
import { layerOrder, lookWarnings, recommendLooks } from "../src/lib/suggest";
import { suggestOccasions } from "../src/lib/occasions";
import { pickPhoto } from "../src/lib/pick";
import { attemptId, endAttempt, garmentTitle } from "../src/lib/tryon";
import { labelAsAi } from "../src/lib/ailabel";
import { changeMask } from "../src/lib/restore";

let n = 0;
const g = (x: Partial<Garment>): Garment => ({ id: `g${n++}`, title: "Plain tee", category: "top", kind: "T-shirt", color: "white", occasions: ["casual", "college"], image: "", wearCount: 0, lastWorn: null, addedAt: 0, ...x });
const photo = (id: string, full: boolean, score: number): PersonPhoto => ({ id, src: id, addedAt: 0, meta: { full, score, avatar: null, checks: [] } });
const person = (photos: PersonPhoto[], wears?: Person["wears"]): Person => ({ id: "p", name: "Riya", hue: 1, photos, wears, consent: true, createdAt: 0 });

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
  configurable: true,
});
beforeEach(() => store.clear());

describe("what Clothsy is told about a garment", () => {
  test("adds the colour and type when the name leaves them out", () => {
    assert.equal(garmentTitle(g({ title: "Zara striped", kind: "Sweater", color: "cream" })), "Cream zara striped sweater");
  });
  test("doesn't repeat a type the name already has", () => {
    assert.equal(garmentTitle(g({ title: "Plain tee", color: "white" })), "White plain tee");
  });
  test("trusts a colour in the name over the one detected from the photo", () => {
    assert.equal(garmentTitle(g({ title: "Blue wide jeans", kind: "Jeans", category: "bottom", color: "grey" })), "Blue wide jeans");
    assert.equal(colorInName("Sky blue linen shirt"), "sky blue");
    assert.equal(colorInName("Tank top"), null);
  });
  test("adds the fit and how it is worn", () => {
    const t = garmentTitle(g({ title: "Blue jeans", kind: "Jeans", category: "bottom", color: "blue", fit: "Wide-leg", wear: "Full length" }));
    assert.match(t, /wide-leg/i);
    assert.match(t, /reaching down to the shoes$/);
  });
  test("fits the 120 character limit without losing how it is worn", () => {
    const t = garmentTitle(g({ title: "x".repeat(80), kind: "Sweatshirt", color: "sky blue", fit: "Oversized", wear: "Both shoulders" }));
    assert.ok(t.length <= 120, String(t.length));
    assert.match(t, /covering both shoulders$/);
  });
});

describe("order and photo", () => {
  test("pieces go on in the order you get dressed", () => {
    const order = layerOrder([g({ category: "accessory" }), g({ category: "layer" }), g({ category: "shoes" }), g({ category: "top" }), g({ category: "bottom" })]).map((x) => x.category);
    assert.deepEqual(order, ["bottom", "top", "layer", "shoes", "accessory"]);
  });
  test("trousers use a full-length photo even when another scores higher", () => {
    const p = person([photo("close", false, 60), photo("full", true, 40)]);
    assert.equal(pickPhoto(p, [g({ category: "bottom" })])?.photo.id, "full");
    assert.equal(pickPhoto(p, [g({})])?.photo.id, "close");
  });
  test("no photo, no pick", () => assert.equal(pickPhoto(person([]), [g({})]), null));
});

describe("stylist", () => {
  const chinos = g({ title: "Beige chinos", kind: "Chinos", category: "bottom", color: "beige", occasions: ["college", "work"] });
  const shirt = g({ title: "Navy shirt", kind: "Shirt", color: "navy", occasions: ["college", "work"] });
  test("recommends a classic pair and says why", () => {
    const [first] = recommendLooks([chinos, shirt]);
    assert.equal(first.garments.length, 2);
    assert.ok(first.reason.length > 10);
  });
  test("never pairs pieces that share no occasion", () => {
    assert.equal(recommendLooks([g({ occasions: ["casual"] }), g({ category: "bottom", kind: "Trousers", title: "Trousers", occasions: ["work"] })]).length, 0);
  });
  test("warns when pieces are for different occasions", () => {
    assert.ok(lookWarnings([g({ occasions: ["casual"] }), g({ category: "bottom", kind: "Trousers", title: "Trousers", occasions: ["work"] })]).length > 0);
  });
  test("an empty closet has no ideas", () => assert.deepEqual(recommendLooks([]), []));
  test("graphic tees aren't suggested for work", () => {
    assert.ok(!suggestOccasions({ kind: "T-shirt", category: "top", color: "black", title: "Graphic tee" }).includes("work"));
  });
});

describe("credits", () => {
  test("a try-on that was cut off keeps its id, so it is never paid for twice", () => {
    const a = attemptId("k");
    assert.equal(attemptId("k"), a);
    assert.notEqual(attemptId("other"), a);
  });
  test("a finished try-on gets a new id next time", () => {
    const a = attemptId("k");
    endAttempt("k");
    assert.notEqual(attemptId("k"), a);
  });
  test("an id that keeps failing is given up after three tries", () => {
    const a = attemptId("k");
    attemptId("k");
    attemptId("k");
    assert.notEqual(attemptId("k"), a);
  });
});

describe("AI label", () => {
  test("is written into the JPEG and leaves the picture untouched", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xda, 9, 8, 7, 0xff, 0xd9]);
    const out = Buffer.from(labelAsAi(`data:image/jpeg;base64,${jpeg.toString("base64")}`).split(",")[1], "base64");
    assert.deepEqual([...out.subarray(0, 4)], [0xff, 0xd8, 0xff, 0xe1]);
    const len = out.readUInt16BE(4);
    assert.match(out.toString("latin1"), /compositeWithTrainedAlgorithmicMedia/);
    assert.deepEqual(out.subarray(4 + len), jpeg.subarray(2));
  });
  test("leaves other files alone", () => assert.equal(labelAsAi("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA"));
});

describe("keeping the original face and background", () => {
  const W = 240, H = 320;
  /** A textured photo with a "garment" block; `shade` paints the block. */
  const picture = (shade: ((x: number, y: number) => number) | null, soft = 0) => {
    const px = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const cloth = x > 80 && x < 160 && y > 100 && y < 220;
        const v = shade && cloth ? shade(x, y) : 120 + 40 * Math.sin(x / 5) * Math.cos(y / 6) + soft * ((x * 7 + y * 3) % 3);
        px.set([v, v, v, 255], (y * W + x) * 4);
      }
    return px;
  };
  test("keeps all of the new clothes and none of the background", () => {
    const m = changeMask(picture(null), picture(() => 20, 2), W, H)!;
    assert.ok(m);
    for (let y = 101; y < 220; y += 3) for (let x = 81; x < 160; x += 3) assert.ok(m[y * W + x] > 0.99, `${x},${y}`);
    for (const [x, y] of [[10, 10], [230, 300], [120, 20], [20, 160]]) assert.equal(m[y * W + x], 0);
  });
  test("keeps the result as it came when nothing clearly changed", () => assert.equal(changeMask(picture(null), picture(null, 2), W, H), null));
  test("keeps the result as it came when the photo was reframed", () => {
    const a = picture(null), b = new Uint8ClampedArray(a.length);
    for (let i = 0; i < b.length; i += 4) b.set([255 - a[i] + (i % 97), 30, 200, 255], i);
    assert.equal(changeMask(a, b, W, H), null);
  });
});
