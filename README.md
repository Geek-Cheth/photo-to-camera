<img src="assets/icon.svg" width="64" height="64" alt="">

# Photo to Camera

Use a still photo as your camera on one website at a time. Choose an image, flip the switch, then start the camera on the site. Replace your photo during a call without interrupting your microphone.

<img src="assets/light.png" width="360" alt="Light theme with the photo picker and site switch"> <img src="assets/dark.png" width="360" alt="Dark theme with the same controls">

## Install on Windows or Linux

1. Download [the extension ZIP](https://github.com/Geek-Cheth/photo-to-camera/releases/latest/download/photo-to-camera-1.0.0.zip) and extract it into a folder you will keep. From a checkout, use the `extension` folder directly.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Turn on **Developer mode**.
3. Select **Load unpacked** and choose the folder containing `manifest.json`. Pin **Photo to Camera** from the extensions menu.
4. Reload any website that was open during installation. After an update, reload the extension and the website.

## Use it

- On the website, open the extension and select **Choose photo**, or drop a file onto the landscape. The picker accepts JPEG, PNG, WebP and AVIF up to 25 MB.
- Check the displayed site and switch **Photo camera** on. Start video on the site. If your webcam was already running, stop and restart video there. The toolbar badge shows **ON** while a site is enabled.
- Select **Replace photo** for a live update. The preview uses 16:9. Other video shapes crop the center of the photo to fill the requested frame.
- Switch off to end the photo feed. Restart video on the site to use your webcam. The trash button also clears the saved photo. Both actions leave any microphone running under the site's controls.
- The switch always shows the enabled site, even in another tab. Turn it off before enabling another site. The theme follows the system by default and supports manual light and dark modes.

## Privacy and compatibility

The extension saves one re-encoded JPEG (up to 1920 pixels on the longest edge), the enabled origin and your theme in local browser storage. There is no server, analytics or image upload by the extension. The settings persist across browser restarts.

**Enable only on a site you trust.** Scripts on that site can read, save or send the selected photo without a webcam permission prompt. This applies to all tabs with the same scheme, host and port, including future visits until you switch it off. Removing the photo cannot revoke copies the site already obtained.

This extension modifies the standard `navigator.mediaDevices.getUserMedia` method in top-level HTTPS pages, plus HTTP on localhost and 127.0.0.1. The browser requests site access so the scripts can run before sites initialize video. Only the selected origin can retrieve the photo from the extension. Microphone requests use the normal browser permissions.

The extension does **not** block access to your physical webcam. Check your video preview before joining. Sites using embedded frames, direct native calls, hardware checks or restricted browser pages may bypass the extension. Desktop apps and system camera devices are unaffected.

## Development

The extension uses Manifest V3 with plain JavaScript and no runtime dependencies. Use Node.js 22 or later for development.

```sh
npm ci
npx playwright install chromium --no-shell
npm test
npm run build
```

On Linux hosts missing browser libraries, run `npx playwright install-deps chromium`. The tests load the unpacked extension in Chromium with synthetic video and microphone devices. They check captured pixels, cropping, live swaps, isolation between sites, disabling, clone cleanup, invalid files, theme persistence and the popup controls. The build verifies the ZIP in `dist/` against the extension files.

- `extension/popup.js` handles local image conversion and settings.
- `extension/worker.js` checks the requesting document's origin and updates the toolbar badge.
- `extension/bridge.js` connects the isolated extension context to the page.
- `extension/camera.js` supplies a canvas video track, preserves requested audio and stops photo tracks on disable.
- `node scripts/icons.js` regenerates toolbar sizes from `assets/icon.svg`.
