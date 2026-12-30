# Unicorn Farm

Keep unicorns. Spread hummus on their rugbrød with your finger, watch them jump rainbows, hose off the mud.

```bash
npm install
npm run dev        # http://localhost:5173
npm test
npm run build
```

## Install on Android, and stay up to date

1. On the phone, open
   **https://github.com/JacobKjaerulffFurberg/unicorn-farm/releases/download/android-latest/unicorn-farm.apk**
   and allow the browser to install apps when Android asks.
2. After that the game updates itself: a **New version** button appears at the top when there is one
   (or look under the settings button). It downloads in seconds and restarts; the farm is kept.

Every push to `main` runs two workflows:

| Workflow | Does |
| --- | --- |
| `android.yml` | Builds the APK and replaces the one at the link above |
| `deploy.yml` | Publishes the game to GitHub Pages, with `app/version.json` and a zip the app updates from |

Both stamp the build with the commit's time, which is how the app knows what is newer.
**Bump `versionCode` in `android/app/build.gradle`** whenever a native plugin or permission is added: the app then
fetches the new APK instead of just the web files. `android/app/sideload.p12` is a testing key, committed on purpose so
updates install over each other. Don't use it for a store.

New repository: *Settings → Pages → Source* must be **GitHub Actions**.

## How it fits together

| Path | What |
| --- | --- |
| `src/main.ts` | The game: farm, kitchen, hose, touch, camera |
| `src/horse/body.ts` | The horse, sculpted from blended round shapes into one skinned mesh |
| `src/horse/hair.ts` | Mane and tail: locks that swing with springs |
| `src/horse/details.ts` | Eyes, smile, horn, wings |
| `src/horse/breeds.ts` | Who lives here: colours, favourite spread, price in stars. Add a new one here |
| `src/horse/horse.ts` | Movement, jumping, eating, mud and washing |
| `src/kitchen/sim.ts` | The spreading: a height map the finger ploughs through |
| `src/kitchen/bread.ts` | The slice, the paste, the toppings, bite marks |
| `src/world/` | Meadow, rainbows and sparkles, garden hose |
| `src/app-update.ts` | In-app updates |

Dev pages: `/viewer.html?b=rosa,nat&p=jump` (horses up close), `/icon.html` (the app icon).
