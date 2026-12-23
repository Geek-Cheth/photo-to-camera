<img src="assets/icon.svg" width="64" height="64" alt="">

# Photo to Camera

Use a still photo as your camera on one website at a time. Choose an image, flip the switch, then start the camera on the site. Replace your photo during a call without interrupting your microphone.

<img src="assets/light.png" width="360" alt="Light theme with the photo picker and site switch"> <img src="assets/dark.png" width="360" alt="Dark theme with the same controls">

[Download v1.3.0](https://github.com/Geek-Cheth/photo-to-camera/releases/download/v1.3.0/photo-to-camera-1.3.0.zip) · [Checksums](https://github.com/Geek-Cheth/photo-to-camera/releases/download/v1.3.0/SHA256SUMS) · [Privacy policy](PRIVACY.md) · [Support](https://github.com/Geek-Cheth/photo-to-camera/issues) · [Release notes](CHANGELOG.md)

## Install on Windows or Linux

Use Chrome 123 or later, or a compatible Chromium browser. Installation is currently through GitHub. The [Chrome Web Store submission materials](store/README.md) are available for review.

1. Download [the extension ZIP](https://github.com/Geek-Cheth/photo-to-camera/releases/download/v1.3.0/photo-to-camera-1.3.0.zip) and extract it into a folder you will keep. From a checkout, use the `extension` folder directly.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Turn on **Developer mode**.
3. Select **Load unpacked** and choose the folder containing `manifest.json`. Pin **Photo to Camera** from the extensions menu.
4. Reload any website that was open during installation. After an update, reload the extension and the website.

## Use it

- On the website, open the extension and select **Choose photo**, or drop a file onto the landscape. The picker accepts JPEG, PNG, WebP and AVIF up to 25 MB.
- Check the displayed site and switch **Photo camera** on. Allow access to that host when Chrome asks. Start video on the site. If your webcam was already running, stop and restart video there. The toolbar badge shows **ON** while a site is enabled.
- Select **Replace photo** for a live update. Use the gear beside the theme controls to change framing, rotate or flip the photo.
- Switch off to end the photo feed. Restart video on the site to use your webcam. The trash button also clears the saved photo. Both actions leave any microphone running under the site's controls.
- The switch always shows the enabled site, even in another tab. Turn it off before enabling another site. The theme follows the system by default and supports manual light and dark modes.

## Frame, rotate and flip a photo

Open the **gear** beside the theme controls. With a photo loaded, use the arrows to turn it left or right in 90° steps. The two mirror buttons flip the displayed image horizontally or vertically. **Reset** clears rotation and flips without changing framing.

Changes update the preview and running video immediately. Orientation stays with this photo until you replace or remove it. The original file stays untouched. The framing mode carries over to future uploads.

| Mode | What the website receives |
| --- | --- |
| **Original** (default) | The complete photo at the saved pixel dimensions shown below the preview. A quarter turn swaps width and height. |
| **Fit** | The full photo centered inside the requested camera frame, with black bars where needed. Try this if a website expects widescreen video. |
| **Crop** | The camera frame filled edge to edge. The image stays centered and the excess edges are cropped, as in version 1.1. |

Fit and Crop use a 16:9 preview in the popup. The actual frame depends on the site's request. Some sites crop their own video preview or lock the initial resolution. Restart video on the site if it has not picked up a change. Framing controls the video output. It does not hide any part of the saved photo from scripts on the enabled site.

## Privacy and compatibility

The extension saves one re-encoded JPEG, the enabled origin, framing, orientation and theme in local browser storage. There is no server, analytics or image upload by the extension. The settings persist across browser restarts. Photos above 16 megapixels or 8192 pixels on either side are scaled down proportionally. JPEG quality may be reduced to fit local storage.

**Enable only on a site you trust.** Scripts on that site can read, save or send the selected photo without a webcam permission prompt. This applies to all tabs with the same scheme, host and port, including future visits until you switch it off. Removing the photo cannot revoke copies the site already obtained.

This extension modifies the standard `navigator.mediaDevices.getUserMedia` method in top-level HTTPS pages, plus HTTP on localhost and 127.0.0.1. The extension requests the selected host when you switch on. Switching off removes the script registration and releases the optional site grant. Only the selected origin can retrieve the photo from the extension. Microphone requests use the normal browser permissions.

The extension does **not** block access to your physical webcam. Check your video preview before joining. Sites using embedded frames, direct native calls, hardware checks or restricted browser pages may bypass the extension. Desktop apps and system camera devices are unaffected.

## Troubleshooting

- **The switch is unavailable.** Pick a photo and open a supported HTTPS page. Browser settings and extension stores restrict injection. If another site is active, turn it off first.
- **The preview shows a webcam or the previous frame.** Stop the camera on the page, reload it and check the enabled hostname. Restart video after verifying the switch. Some sites use unsupported capture methods.
- **The first grant closed the popup.** Check for the ON badge. Reopen the extension to verify your choice. If you declined, you can try again.
- **Updating from 1.1.0.** Reload the extension and refresh the website. Original is the new default. Re-select a large source file to restore detail lost to the previous 1920-pixel limit.
- **Updating from 1.0.0.** Reload the extension, refresh the site and enable it again to grant site access.

## Development

The extension uses Manifest V3 with plain JavaScript and no runtime dependencies. Use Node.js 22 or later for development.

```sh
npm ci
npx playwright install chromium --no-shell
npm test
npm run build
```

On Linux hosts missing browser libraries, run `npx playwright install-deps chromium`. The tests run a disposable extension copy in Chromium with the fixture host pre-granted and synthetic video and microphone devices. They check captured pixels, rotation, flips, cropping, live swaps, isolation between sites, disabling, clone cleanup, invalid files, theme persistence and the popup controls. The build verifies the ZIP in `dist/` against the extension files.

- `extension/popup.js` handles local image conversion and settings.
- `extension/worker.js` checks the requesting document's origin and updates the toolbar badge.
- `extension/bridge.js` connects the isolated extension context to the page.
- `extension/camera.js` supplies a canvas video track, preserves requested audio and stops photo tracks on disable.
- `node scripts/icons.js` regenerates toolbar sizes from `assets/icon.svg`.

## License and support

Copyright © 2026 Geek-Cheth and contributors. Distributed under the [GNU General Public License version 3 only](LICENSE) without warranty. See [credits](NOTICE.md), [contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md). The extension's use and transfer of user data follow the Chrome Web Store Limited Use requirements as described in the [privacy policy](PRIVACY.md).
