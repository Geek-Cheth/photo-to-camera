# Photo to Camera privacy policy

Effective December 23, 2026 · Version 1.3.0 · Published by Geek-Cheth

Photo to Camera lets you share a still image as your video on one website at a time. There is no developer-operated server, account, advertising, analytics, tracking or telemetry. The developer receives no photos or browsing records through the extension.

## What the extension handles

| Information | Purpose and retention |
| --- | --- |
| Image you choose | The popup decodes the file on your device, flattens transparency onto white and saves one JPEG. Photos larger than 16 megapixels or 8192 pixels on either side are reduced proportionally. The stored copy remains until replaced, removed or uninstalled. The original file stays unchanged. |
| Website | Opening the popup gives the extension access to the active tab's URL. It uses the scheme, host and port to show and select a site. Only the enabled origin is saved. The extension checks open tabs to attach on that site. While Chrome shows the permission prompt, the extension also holds a tab identifier, origin and expiry in temporary session storage. The request expires after two minutes and is discarded on approval, cancellation from an open popup, disabling, or browser shutdown. It keeps no browsing history, page text, query strings or list of visited sites. |
| Photo orientation | The extension remembers rotation and flips for the current photo until you reset its orientation, replace or remove the photo, or uninstall the extension. |
| Appearance and framing | The theme and camera framing choice are kept until changed or uninstalled. |
| Camera and microphone requests | On the selected site, the extension reads capture settings to size a video made from your photo. It passes microphone requests to the browser and site under normal browser permissions. The extension does not record microphone audio or webcam footage. |

Settings and the JPEG are stored in the browser profile using local extension storage, without Chrome Sync. Files in the profile are subject to normal device access and backup practices.

## Who can see the photo

**Turn on the switch only for a trusted site.** Your choice authorizes that site's scripts to read the processed image without a separate webcam prompt. Cropping, rotating and flipping change only the video output and preview. Scripts on the site can still access the whole saved photo. This includes all matching top-level tabs and future visits until you turn it off. Replacing a photo while enabled shares the replacement immediately. A website can save the image or transmit it to others, including call participants, under its own privacy practices. The extension cannot erase copies the website has received.

The extension does not itself upload files. It does not sell or rent data, use data for advertising or credit decisions, or transfer data for unrelated purposes. It shares the photo with the site you select to provide the camera feature. Photo to Camera's use and transfer of user data comply with the [Chrome Web Store User Data Policy and its Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use).

## Permissions and controls

- **Active tab** identifies the site when you open the popup. **Scripting** attaches the camera adapter there and on later page loads.
- **Optional site access** is requested for that host when you enable it. Chrome grants host access across ports. The photo is available only when the scheme, host and port match the chosen origin. HTTPS and local development on HTTP localhost or 127.0.0.1 are supported.
- **Storage** keeps your selections on this device. Use the switch to stop photo sharing and release the optional site grant. Use the trash button to stop sharing and delete the saved image. Uninstall to remove the extension's local data.
- The extension cannot prevent a website from using another route to a physical camera. Use your browser's camera settings to block hardware access.

## Support and changes

For privacy questions, use [project support](https://github.com/Geek-Cheth/photo-to-camera/issues). Public issues are visible to everyone. Never include private photos, meeting links or identifying details. Use [private security reporting](https://github.com/Geek-Cheth/photo-to-camera/security/advisories/new) for security issues. GitHub handles information you submit there under its own privacy policy.

Changes to this policy will appear here with an updated effective date.
