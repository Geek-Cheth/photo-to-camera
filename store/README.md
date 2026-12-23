# Photo to Camera · Chrome Web Store submission

The package and listing materials are ready for publisher review. This project does not upload to the Chrome Web Store automatically.

## 1. Account and package

Use the intended publisher's [Developer Dashboard](https://chrome.google.com/webstore/devconsole). Confirm [developer registration](https://developer.chrome.com/docs/webstore/register), any required one-time fee, two-step verification, contact email verification and the account's applicable identity or trader declarations. Only the publisher can make those declarations.

Download [photo-to-camera-1.2.0.zip](https://github.com/Geek-Cheth/photo-to-camera/releases/download/v1.2.0/photo-to-camera-1.2.0.zip) and verify it against [SHA256SUMS](https://github.com/Geek-Cheth/photo-to-camera/releases/download/v1.2.0/SHA256SUMS). Alternatively, run `npm ci`, `npm test` and `npm run build` after [setting up Chromium](../CONTRIBUTING.md). The ZIP contains the extension at its root. Upload this ZIP alone. Do not upload the repository archive or the listing materials as the extension.

For a first listing, use **New item**. For an update, use the existing item's Package tab and a higher manifest version. See [Google's publishing workflow](https://developer.chrome.com/docs/webstore/publish).

## 2. Store listing

| Field | Value |
| --- | --- |
| Name from manifest | Photo to Camera |
| Summary from manifest | Choose a photo to use as your camera on one website at a time. |
| Language | English |
| Category | Communication |
| Detailed description | Copy [listing.txt](listing.txt) |
| Homepage | https://github.com/Geek-Cheth/photo-to-camera |
| Support | https://github.com/Geek-Cheth/photo-to-camera/issues |
| Privacy policy | https://github.com/Geek-Cheth/photo-to-camera/blob/main/PRIVACY.md |
| Mature content | No |
| Paid features | None |
| Suggested distribution | Free, public. Confirm the intended regions and publisher eligibility in the dashboard. |

Leave the verified official URL unset unless the publisher controls a verified domain. No promotional video is required.

Use the [128 × 128 icon](artwork/store-icon.png) included in the manifest, then upload these 1280 × 800 screenshots in order.

1. [Photo and camera output](screenshots/01-camera-preview.png)
2. [Photo picker](screenshots/02-choose-photo.png)
3. [Framing settings in dark mode](screenshots/03-dark-theme.png)

Optional artwork includes a [440 × 280 small tile](artwork/small-tile.png) and a [1400 × 560 marquee](artwork/marquee.png). The preview website in the screenshots is a local demonstration. The popup and video are captured from the extension using original illustrations.

## 3. Privacy practices

Use the [field-by-field answers](privacy-fields.md). Compare them with the current [public policy](../PRIVACY.md) before certifying. Confirm the linked page loads without signing in. No credentials, OAuth client, remote executable code or paid service are needed.

## 4. Reviewer test

Copy [reviewer-instructions.txt](reviewer-instructions.txt) into the dashboard if requested. Use a synthetic image and a fresh profile. Deny access first and confirm the extension remains off. Then enable it, grant only the sample host, start the preview and replace the photo. Verify that switching off ends the photo track and clears the badge. Remove the image, reopen the popup and confirm it is empty.

## 5. Submission

Check the preview and resolve dashboard validation warnings. Confirm distribution and data-use certifications. Select deferred publication if the release needs a separate launch decision. Submit for review only when authorized. Save the assigned item ID and review outcome. Never check credentials, signing keys or publisher identity documents into this repository.

Google's references cover the [listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), [images](https://developer.chrome.com/docs/webstore/images), [privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy), [permissions](https://developer.chrome.com/docs/webstore/program-policies/permissions) and [Limited Use](https://developer.chrome.com/docs/webstore/program-policies/limited-use).
