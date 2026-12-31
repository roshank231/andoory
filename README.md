<img src="frontend/src/assets/bunny-android-onesie.webp" align="right" width="88" alt="Andoory mascot in an Android onesie">

# Andoory

Andoory is a touch-first Android port of the open-source [Doory design editor](https://github.com/shaongitbd/doory). Make a poster, story, or animated social post on your phone. The React and Fabric.js editor runs locally in Capacitor, so you can work offline.

## Install

Download the debug APK from [Releases](https://github.com/roshank231/andoory/releases/latest) and open it on a device running Android 7.0 or later with an up-to-date Android System WebView. If you have Doory Android installed, install Andoory over it to keep your local designs.

## Create and edit

- Swipe the **Social media sizes** wheel on Home to browse presets across 16 platforms. Select **Custom design** below the wheel for a square, story, landscape, or custom-size canvas.
- Turn on **Dark mode** from the home screen or the editor’s **View** menu. The editor groups its top-bar actions under **File**, **Edit**, and **View**.
- Use the bottom toolbar to add text, shapes, and images. Swipe either toolbar to see more controls. Hold a size button to step faster, and watch the distance guides as you move or resize an object.
- Tap an object to select it for editing and dragging. Newly added images are already selected and can be dragged immediately. Drag from an unselected object or blank space to pan, and use two fingers to zoom. Hold an image or GIF to duplicate, lock, mirror, rotate, or delete it.
- Upload images and GIFs up to 25 MiB in **Images → Uploads**. Hold a thumbnail to pin or delete it. Deleting a design leaves its uploads in the gallery. The upscaler makes a separate copy marked **2×** or **4×** and keeps uploaded GIFs animated.
- **Images → GIFs** shows local and KLIPY GIFs you’ve used in designs. Hold a thumbnail to pin it or open its online link. Open **Search GIFs** to browse trending clips or search using an app key from the [KLIPY Partner Dashboard](https://partner.klipy.com/). Android Back closes search and returns to your recent GIFs.
- KLIPY results are linked to the design. Reopening or exporting a design with linked GIFs requires internet access. Your own uploads work offline.
- Use the three quality settings in **Download** to see estimated file size and dimensions for **Quick export** and **Export and post**. **Low** saves space. **Default** starts at canvas size and reduces it for large exports. **Highest** attempts the full canvas without upscaling or a GIF file-size target.
- **Quick export** saves to Downloads on Android 10 and later. The preview shows the saved file size and offers **Open folder**. **All formats and options** plays animated GIFs in the motion preview. Choose an image format to save a still.
- Choose **Export and post** to render at the same quality and pass the file to Android’s share sheet.
- Android Back clears the editor selection first. Press it again to save and return Home. Pressing Back on Home minimizes the app.
- Home keeps your last used social platform and shows up to four designs, with pinned designs first. **View all designs** opens the full library. Hold a design and choose **Create template** to save it under **Templates**. Tap a template to make a new design from it, or hold it and choose **Edit template** to update the original.
- Hold a design or template and choose **Select** to back up or delete several items from that library. Use **File → Export project backup** in the editor or back up a library from the **Settings** gear. **Restore project** is in Settings, along with file locations, plugin file import, and confirmed data deletion.
- When a selected photo or GIF extends off the page, the **Crop** tool offers **Crop to canvas**. The crop is undoable.

Designs autosave to the app’s local storage. Cloud accounts, live collaboration, the hosted template and asset catalogs, and server-side rendering are outside this initial release. Export a project backup before uninstalling or clearing app data.

## Build the APK

Install Node.js 22 and Android Studio with Android SDK 36. Use JDK 21 and point `ANDROID_HOME` at your SDK when building from a terminal.

```sh
cd frontend
npm ci
npm run android:sync
cd android
./gradlew assembleDebug
```

On Windows, run `.\gradlew.bat assembleDebug` for the last step. The APK is written to `frontend/android/app/build/outputs/apk/debug/app-debug.apk`. From `frontend`, run `npm run android:open` to open the project in Android Studio.

See [Android development](docs/development/android.md) for the native/web boundary and smoke checks. The [upstream Doory documentation](https://github.com/shaongitbd/doory) covers the browser app and self-hosting the Django services.

## Credit and license

Doory by Siam, creator and maintainer of Doory, [shaongitbd/doory](https://github.com/shaongitbd/doory).

This repository retains Doory’s upstream history, [license](LICENSE), [NOTICE](NOTICE), [contributors](AUTHORS.md), and [third-party credits](THIRD_PARTY.md). Doory is distributed under the Attribution Assurance License.
