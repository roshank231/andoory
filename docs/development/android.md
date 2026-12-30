# Android development

The [README](../../README.md#build-the-apk) has the SDK requirements and build commands.

The Android build uses Vite’s `android` mode. Capacitor bundles `frontend/dist-android` into the application. Its WebView stays on the bundled origin and uses the existing guest design database and Fabric editor. The web build continues to use its web routes and Django services.

The filesystem plugin stages exports in private cache. Quick export publishes the file to Android’s Downloads collection on Android 10 or later. The full export workflow uses the Storage Access Framework. Quick export uses that picker too on Android 7 through 9.

The social size picker bundles selected entries from `backend/data/size_presets.json`, including the same safe zones and export suggestions. The original GIF remains in the project. Live playback and the motion exporter use WebView’s `ImageDecoder`. Quick export picks GIF for animated images within GIF’s duration limit and adjusts resolution to the canvas size and estimated file size.

## Smoke check

1. Launch the APK and put the emulator offline. Swipe the **Social media sizes** wheel on Home through the wrap point and check that a preset opens at the listed dimensions. Open **Custom design**, select a suggested size, and check that the dimensions update. Toggle **Dark mode** and confirm it persists after relaunching.
2. Drag across an unselected object and confirm the canvas pans. Tap the object, then drag it and check the gap guide against an adjacent object. Pinch over text and images and confirm their positions are unchanged. Hold the font-size plus and minus buttons and check that the steps speed up and stop on release.
3. Return to **My designs** and open the saved design. Force-stop and relaunch the app, then check that the design is still there.
4. Add an animated GIF and drag it immediately. Check that **Download** offers both still and motion formats. Open **All formats and options** and confirm the GIF plays in the preview. Use **Quick export** and verify the output plays in the finished preview and **Open folder** shows the file in Downloads.
5. Touch and hold a card in **My designs**. Check that it moves slightly and a small menu opens beside it. Releasing should keep the menu open without selecting text or activating an action. Duplicate and rename the design, pin it ahead of newer edits, and check that Delete asks for confirmation. Use **File → Export project backup**, then use the **Restore project** icon to open the exported `.doory` file.

Increment Android’s `versionCode` and `versionName` in `frontend/android/app/build.gradle` for each release. Tag the private repository after a smoke check and attach the APK and change notes to the corresponding GitHub release.

From `frontend`, use `npm run e2e:android` for the offline catalogue, animated upload, and touch regression checks in Chromium.
