# Andoory development

The [README](../../README.md#build-the-apk) has the SDK requirements and build commands.

The Android build uses Vite’s `android` mode. Capacitor bundles `frontend/dist-android` into the application. Its WebView stays on the bundled origin and uses the existing guest design database and Fabric editor. The web build continues to use its web routes and Django services.

The filesystem plugin stages exports in private cache. With an export folder selected in Settings, the Android bridge writes the file into its Storage Access Framework tree. Otherwise Quick export publishes to Android’s Downloads collection on Android 10 or later, and other exports use the Android document picker. **Export and post** passes the rendered file through a read-only FileProvider URI to Android’s share sheet.

Settings can also select a starting folder for the image picker. Bulk backups write individual project archives with their local assets. Template backups restore as templates. Linked KLIPY media stays online. Plugin imports are stored as opaque files in private app storage. Factory reset lets Android clear Andoory’s app data and leaves externally saved exports and backups alone.

The social size picker bundles selected entries from `backend/data/size_presets.json`, including the same safe zones and export suggestions. Live playback and the motion exporter use WebView’s `ImageDecoder`. Quick export picks GIF for animated images within GIF’s duration limit and adjusts resolution to the canvas size and estimated file size. Android accepts local GIFs up to 25 MiB.

**Images → GIFs** uses the [KLIPY search API](https://docs.klipy.com/gifs-api/gifs-search-api) with a user-supplied app key. A trending request validates a new key before replacing a working one. The Android plugin encrypts the key using Android Keystore. The app sends a random installation identifier, language and search query to KLIPY. Designs and backups store the selected media URL. KLIPY media stays online under the [provider’s API terms](https://klipy.com/support/api-terms). Local GIF uploads come from the on-device asset library.

## Smoke check

1. Launch the APK and put the emulator offline. Swipe the **Social media sizes** wheel on Home through the wrap point and check that a preset opens at the listed dimensions. Open **Custom design**, select a suggested size, and check that the dimensions update. Toggle **Dark mode** and confirm it persists after relaunching.
2. Drag across an unselected object and confirm the canvas pans. Tap the object, then drag it and check the gap guide against an adjacent object. Pinch over text and images and confirm their positions are unchanged. Hold the font-size plus and minus buttons and check that the steps speed up and stop on release.
3. Return to **My designs** and open the saved design. Force-stop and relaunch the app, then check that the design is still there.
4. Add an animated GIF and drag it immediately. Check that **Download** offers both still and motion formats. Open **All formats and options** and confirm the GIF plays in the preview. Use **Quick export** and verify the output plays in the finished preview and **Open folder** shows the file in Downloads.
5. Touch and hold a card in **My designs**. Check that it moves slightly and a small menu opens beside it. Releasing should keep the menu open without selecting text or activating an action. Duplicate and rename the design, pin it ahead of newer edits, and check that Delete asks for confirmation. Use **Download → Export project backup**, then open the exported `.doory` file with **Restore project** in Settings.
6. Snap an image to the bottom and right edges of the canvas. Hold the image to open its compact action menu. Mirror, rotate and lock the image. Hold the locked image to unlock it, then duplicate and delete one copy.
7. Choose **Export and post** and verify the Android share sheet includes the rendered file. Use Android Back to dismiss the sheet, clear the object selection, return Home after saving, and minimize the app from Home.
8. Open **Images → GIFs** offline and add a GIF already used in a design. Reconnect, expand **Search GIFs**, save your KLIPY app key, then search and add an animated result. Hold it in **Recent GIFs** and pin it, reopen the app and verify the pin. Press Android Back with search open to return to the gallery.
9. Check the three Quick export settings and compare the estimates. Export a short GIF on a canvas greater than 1,080 px on its longest edge. Check the downloaded dimensions and displayed file size at Highest.
10. Create a template from a design. Open it to make a copy, then edit the original using the hold menu. Reopen both to verify they save independently. Delete the template and its designs and check that the original upload remains in the library.

Increment Android’s `versionCode` and `versionName` in `frontend/android/app/build.gradle` for each release. Tag the repository after a smoke check and attach the APK and change notes to the corresponding GitHub release.

From `frontend`, use `npm run e2e:android` for the offline catalogue, animated upload, and touch regression checks in Chromium.
