<img src="docs/logo.svg" alt="yourdrobe logo: a y shaped like a clothes hanger, inside a mirror" width="112">

# yourdrobe

**See your own clothes on you before you get dressed.**

yourdrobe is a personal fitting room for the clothes you already own. Everyone in the house gets a profile, adds their wardrobe, and sees any piece or full outfit on their own photo in seconds, powered by the Clothsy AI virtual try-on API.

**Live app: [yourdrobe.vercel.app](https://yourdrobe.vercel.app)**

Built for **HackTheFashion Global'26**.

---

## Contents

1. [The problem](#the-problem)
2. [What yourdrobe does](#what-yourdrobe-does)
3. [Try it](#try-it)
4. [How a try-on works](#how-a-try-on-works)
5. [Getting an accurate result](#getting-an-accurate-result)
6. [Full outfits, layer by layer](#full-outfits-layer-by-layer)
7. [Speed and credits](#speed-and-credits)
8. [Profiles](#profiles)
9. [Outfit ideas from your own closet](#outfit-ideas-from-your-own-closet)
10. [Privacy and safety](#privacy-and-safety)
11. [Design](#design)
12. [How it is built](#how-it-is-built)
13. [Run it yourself](#run-it-yourself)
14. [Limits and what comes next](#limits-and-what-comes-next)
15. [Licence](#licence)

---

## The problem

Most people regularly wear only a small part of what they own. The rest stays in the cupboard because it is hard to picture how it would look, or what it would go with.

So the morning goes the same way: try on three things, give up, wear the usual. And when nothing feels right, the answer is often something new. The clothes that are never worn are eventually thrown away.

Virtual try-on is usually built for shops, to sell you the next thing. yourdrobe points it at the clothes you already have. **If you can see an outfit on yourself before putting it on, you are far more likely to wear it.**

## What yourdrobe does

| Section | What it is for |
|---|---|
| **Who's trying on?** | Pick your profile, like on a streaming app. Each person has their own photos, closet, saved looks and try-on history. |
| **Try on** | Your name and photo sit at the top, and your clothes float below as cards. Swipe to a piece or an outfit and press **Try on**. The card flips over to show it on you. |
| **Closet** | Add clothes, shoes and accessories from a photo. Colour, type and occasions are suggested for you, and you can say how it fits and how to wear it. |
| **Looks** | Every try-on you save, ready to compare. Log a look as worn today. |
| **Profile** | Up to three photos of you, each checked for try-on quality, and your try-on consent. |
| **Settings** | Try-on service status, motion preferences, and your data. |

## Try it

1. Open [the live app](https://yourdrobe.vercel.app) and press **Get started**.
2. Make a profile: a name, a colour and one clear photo of yourself. Upload one, or use the guided camera, which tells you when your pose is right.
3. Go to **Closet** and add a garment photo, or start with the sample closet.
4. Open **Try on**, pick a piece and press **Try on**. In about half a minute the card flips over to show the result and how long it took.
5. Press and hold the result to compare it with your original photo. Save it to **Looks** or try again.

On the hosted site, real try-ons ask for an **access code**, so that the limited API credits are not used up by anyone who finds the link. Judges get the code in the submission notes. Without it, the whole app works in demo mode, where the try-on step returns your own photo.

For the best result, use a full-length photo in daylight against a plain wall, facing the camera with your arms slightly away from your body, and a garment photographed on its own on a plain background.

## How a try-on works

```mermaid
flowchart LR
    A["Your photo<br/>(best one picked)"] --> C["Checks and<br/>preparation<br/>in the browser"]
    B["Garment photo<br/>+ descriptive title"] --> C
    C --> S["yourdrobe server<br/>/api/tryon"]
    S -- "images.upload<br/>tryons.run" --> K["Clothsy AI"]
    K -- "result image" --> S
    S -- "result link,<br/>time taken" --> R["Card flips<br/>to the result"]
    R --> F["Your own face and<br/>background put back"]
    F --> L["Saved on your device<br/>for instant replay"]
```

1. The browser picks the best photo of you for this outfit and prepares both images.
2. The server receives them, checks the format and size, and calls Clothsy through the official `clothsy-ai` SDK: `images.upload` for both photos, then `tryons.run` with the garment's title and `consent: true`.
3. Clothsy's result is shown straight from its link. That link only lasts 24 hours, so the app then fetches its own high-quality JPEG copy through the server.
4. The browser puts your original face and background back into that copy and stores it, so the same look opens instantly the next time, even after the link has expired.

The API key is used only on the server. It never reaches the browser.

## Getting an accurate result

The result can only be as good as the two photos that go in, so most of the accuracy work happens before the API is called.

**Your photo is checked when you add it.** yourdrobe runs MediaPipe Pose and simple image measurements in the browser and checks that:

- there is exactly one person in the photo,
- the body is visible from head to knees, and whether it is full length,
- the person is facing the camera with arms slightly away from the body,
- the photo is sharp enough and well lit.

Each problem comes with a plain fix ("Step back so your knees are in the frame"). Every photo gets a score, and the face is cropped automatically for the profile picture.

**The right photo is picked for each outfit.** Trousers, skirts and dresses need your legs in the frame, so they use a full-length photo. Tops use your highest-scoring photo. The app shows which photo it chose and why, and you can always pick another.

**The guided camera helps you take a good photo.** It checks your pose live (whole body in frame, distance, centred, facing the camera, light) and shows a green outline when everything is right. Raise your hand or tap to start a timer.

**Garment photos are checked too:** resolution, a plain background, light, and that no person is wearing the garment in the photo.

**The garment's title describes it properly.** Clothsy uses the title to improve the result, so yourdrobe sends a title that names the colour and the type of garment. "Zara striped" with the type Sweater and the colour Cream is sent as "Cream zara striped sweater". Words the name already contains are not repeated, so "Plain tee" is not sent as "plain tee t-shirt". There are nearly 40 garment types, from T-shirts and jeans to kurtas, sarees, lehengas and blazers. An optional fit (oversized, slim, wide-leg, cropped and so on) is added too, so a loose tee isn't drawn as a fitted one.

**The original photos are always sent.** Cards in the app show a cleaned-up cut-out of each garment, but the try-on always uses the original garment photo, so nothing is lost by the display clean-up.

**Images are prepared to the API's limits.** Every image, garments included, is sent as a high-quality JPEG of up to 1600 pixels, under the 4 MB limit, so prints and logos stay sharp. Results passed between layers are kept at high quality, so detail isn't lost from one layer to the next.

**Only your clothes change.** A try-on redraws the whole photo, so faces, hands and backgrounds come back a little softer than the original. yourdrobe compares the result with your photo in the browser, finds the area that really changed, and puts your own pixels back everywhere else. On our test photos, face detail came back from about 67–70% of the original's sharpness to about 97%, and the new clothes are left exactly as Clothsy made them. If the photos don't line up, or the change is too subtle to find reliably, the result is kept as it came.

## Full outfits, layer by layer

An outfit is put on the way you would get dressed: bottoms first, then the top, then the jacket. Each step sends the previous result back to Clothsy as the new photo of you.

When you press **Try again**, only the last layer is redone. The layers underneath are reused, so a retry costs one credit, not three.

## Speed and credits

- **Uploads happen before you press Try on.** As soon as a card is in focus, your photo and that card's clothes are uploaded to Clothsy in the background (uploads are free and last 24 hours). Pressing **Try on** then only waits for the try-on itself.
- **Nothing is sent twice.** An uploaded photo is reused for 24 hours, and in a layered outfit each layer hands Clothsy the previous result's link instead of uploading it again.
- **Connections are opened early.** Pressing **Try on** starts a one-second window in which you can still cancel for free. Meanwhile the server function and its connection to Clothsy are woken up, so the request goes out without a cold start.
- **The result shows first, then gets sharper.** Clothsy's image appears the moment it is ready. Your original face and background are put back a moment later, so this adds no waiting.
- **Time on screen.** While Clothsy works, a band of light scans your photo, with a live timer, the garment being added ("Dressing Riya in Blue jeans") and a progress bar for each layer. The result shows how long it took in total and how much of that was Clothsy itself ("Ready in 24.1s · Clothsy 22.8s").
- **Instant replays.** Every step of every try-on is saved in your browser, keyed by a fingerprint of the exact photos used. Opening a look you have already tried is instant and costs nothing.
- **Smaller responses.** Results are converted to JPEG on the server before they are sent to the browser, so they arrive faster.
- **Never charged twice.** Every try-on has its own id, kept until it finishes. If the page is reloaded, the connection drops or you press Stop, pressing **Try on** again picks up the same try-on. It also keeps running while you look at another section of the app.
- **Credits on screen.** The header shows the credits left on the API account, an outfit's button shows what it will cost, and a credit is only used when a try-on succeeds. Failed try-ons are not charged.

## Profiles

Like the profile screen on a streaming app, yourdrobe starts with **Who's trying on?**

- Each person has a name, a colour and up to three photos. The profile picture is cut from their best photo.
- Each profile has its own closet, saved looks and try-on history, so one person's clothes never mix with another's.
- Switch profiles from the menu next to your name, or manage them all from one screen.
- Deleting a profile deletes all of its photos, clothes, looks and saved try-ons.

## Outfit ideas from your own closet

**Stylist's picks.** The Outfits tab shows only the few best outfits in the closet, not every possible pair. Each top-and-bottom pair (or dress) is scored like a stylist would:

- **Colour:** classic pairs (navy and beige, white and denim, olive and cream…), one bold colour against neutrals, colours next to each other on the colour wheel; clashing bold colours and two patterns together are avoided.
- **How dressy each piece is:** a hoodie and tailored trousers, or a blazer and joggers, are never suggested together.
- **Style:** pairs that don't belong together are ruled out, and combinations like a kurta with straight trousers or a cropped top with wide legs get a lift.
- **Fit:** a loose top balanced by slim bottoms scores higher.
- **Rewear:** pieces that haven't been worn for a while come first.

A jacket or shoes are added only when they make the outfit better. Each pick says why it works ("Work. Navy and beige, a classic pair. Your chinos haven't been worn in 34 days."). Pieces cut for a different body than the profile's "Usually wears" setting are left out.

**Build a look.** Pick any top, bottom or dress, a jacket, shoes and up to two accessories (cap, watch, bag…) and add them to Outfits. The stylist warns as you go if pieces don't go together, are meant for different occasions, or are cut for a different body. Layers go on in the order you get dressed.

Each time you log a look as worn, the app updates when each piece was last worn, and future picks change to match.

## Privacy and safety

- **No accounts and no database.** Profiles, photos, clothes and looks are saved only in your own browser.
- Once a person has agreed, their photo and the piece in focus are sent to Clothsy when they open **Try on**, so results start faster. They pass through the yourdrobe server, which stores nothing.
- **Labelled as AI.** Every result is shown as an AI-generated try-on, and the standard AI marker (IPTC, in the file's XMP data) is written into every image the app keeps or downloads.
- Before a person's first try-on, the app asks to confirm that they are 18 or older and agree to their photo being sent to Clothsy AI.
- Settings can clear a person's try-on history, delete a profile, or clear everything, at any time.

## Design

The app is made of soft glass panels floating over a blurred copy of the current person's photo. Motion follows what you do: the cards spring as you swipe, a band of light scans you while the try-on runs, and the card flips to reveal the result. It works with touch, mouse or keyboard (arrow keys to browse, Enter to try on), on phones and desktops. If your system asks for reduced motion, or you turn it on in Settings, the animations are toned down.

## How it is built

| Part | Technology |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript |
| Styling and motion | Tailwind CSS 4, Motion, Geist and Instrument Serif fonts, lucide icons |
| Virtual try-on | Clothsy AI through the `clothsy-ai` SDK, called only from the server |
| Image processing | sharp on the server; canvas in the browser for resizing, colour detection and garment cut-outs |
| Pose and photo checks | MediaPipe Pose Landmarker, in the browser |
| Storage | IndexedDB in the browser (idb-keyval) |

### Where things are

```
src/
  app/
    page.tsx              app shell: welcome, profile picker, sections
    api/tryon/route.ts    where try-ons are made
    api/upload/route.ts   sends photos to Clothsy ahead of time
    api/result/route.ts   the app's own copy of a result
    api/status/route.ts   connection status and credits left
  components/
    Studio.tsx            Try on: cards, try-on, flip to result
    Closet.tsx            closet and the add-a-garment form
    CameraCapture.tsx     guided camera with live pose checks
    ProfilePicker.tsx     Who's trying on?
    ...
  lib/
    tryon.ts              garment titles, image preparation, layered try-ons, caching
    quality.ts            photo checks and scores
    pick.ts               best photo for each outfit
    suggest.ts            outfit ideas and colour rules
    cutout.ts             garment cut-outs for the cards
    color.ts              colour detection from a photo
    restore.ts            puts your own face and background back into a result
    store.ts              per-profile storage
```

## Run it yourself

You need Node.js 20 or newer and a Clothsy AI API key.

```bash
git clone https://github.com/Arpit052/yourdrobe.git
cd yourdrobe
npm install
```

Create a file named `.env.local` in the project folder:

```bash
CLOTHSY_API_KEY=your_clothsy_key
# Optional: ask for this code before a real try-on
APP_PASSCODE=
```

Then start the app:

```bash
npm run dev
```

Open http://localhost:3000. Without a key, the app runs in demo mode and everything except the try-on image itself works.

Run the automated tests with:

```bash
npm test
```

They cover the garment titles sent to Clothsy, layer order, photo choice, the stylist, the double-charge protection, the AI label, and the step that keeps your face and background.

To host it, deploy the repository to any Next.js host (it runs on Vercel as it is) and add the same two environment variables there.

## Limits and what comes next

- Results depend on the photos. A side-on pose, a busy background or a garment photographed on a person gives weaker results, which is why the app checks photos first.
- Data lives in one browser, so it does not follow you to another device yet.
- Next: adding clothes from an online order or a shop link, a weekly plan of outfits, and wear statistics that show which pieces deserve a new home.

## Licence

MIT. See [LICENSE](LICENSE).
