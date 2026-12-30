# Android development

The [README](../../README.md#build-the-apk) has the SDK requirements and build commands.

The Android build uses Vite’s `android` mode. Capacitor bundles `frontend/dist-android` into the application. Its WebView stays on the bundled origin and uses the existing guest design database and Fabric editor. The web build continues to use its web routes and Django services.

Android picks the save location through the Storage Access Framework. The filesystem plugin stages the export in private cache, then the native activity copies the file to the chosen location. Users can cancel the picker or choose a local folder or a provider installed on their device.

The social size picker bundles selected entries from `backend/data/size_presets.json`, including the same safe zones and export suggestions. Animated image playback uses WebView’s `ImageDecoder` on live pages. The original GIF remains in the project. Static rendering and the separate video export pipeline use the still image.

## Smoke check

1. Launch the APK and put the emulator offline. Open **Social media sizes**, choose a platform, and confirm the editor opens at the listed dimensions.
2. Add a shape and drag it while unselected. Drag from blank space on and off the artboard to pan. Start a pinch with one finger over the shape and confirm it keeps its position. Upload an animated GIF through **Images**, add it to the page, and confirm it plays there.
3. Return to **My designs** and open the saved design. Force-stop and relaunch the app, then check that the design is still there.
4. Tap **Download** and pick **PNG**. Cancel the picker once, then try again and save into **Downloads**. Open the PNG.
5. Use **Menu → Export project backup**. Return to **My designs**, select **Restore project**, and open the exported `.doory` file.

Increment Android’s `versionCode` and `versionName` in `frontend/android/app/build.gradle` for each release. Tag the private repository after a smoke check and attach the APK and change notes to the corresponding GitHub release.

From `frontend`, use `npm run e2e:android` for the offline catalogue, animated upload, and touch regression checks in Chromium.
