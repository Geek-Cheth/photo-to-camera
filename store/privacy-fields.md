# Dashboard privacy practices

## Single purpose

Let the user present one chosen still image as a camera video stream on a website they explicitly enable.

## Permission justifications

### storage

Store the processed photo, theme, framing preference, photo orientation and one enabled origin in the local browser profile. A short-lived session entry identifies the target tab and site while Chrome requests permission. This lets the extension finish the switch action if the popup closes.

### activeTab

Read the current site's origin when the user opens the popup so they can see which site will receive the photo. The extension does not request unrestricted tab history.

### scripting

Inject the packaged camera adapter and isolated bridge into the selected site's top-level tabs. Register them at document start for future visits so sites that initialize camera access early can use the photo. Remove the registration when disabled.

### Optional host access

The user can choose an HTTPS website or a local development page on HTTP localhost or 127.0.0.1. The target is unknown at install time. The extension requests the individual host when enabled, checks the exact origin including port before returning a photo and releases its site grant when disabled. No scripts are registered on install.

## Remote code

No. All executable code is packaged with the extension. The user-selected image is decoded as data. Development dependencies and screenshots are excluded from the upload ZIP.

## Data use

Disclose local handling and sharing with the selected site. Use the following conservative mapping when the dashboard presents these categories.

- **Website content** covers the user-selected image made available to the enabled website. If a dedicated user-generated content or image category is offered, disclose the photo there too.
- **Web history** covers the active site and the single enabled origin. The extension does not retain a browsing log.
- **Personally identifiable information** covers the possibility of identifying details in a user-supplied photo. The extension never performs facial recognition or extracts identity information.

The extension does not collect messages, payment data, health records, authentication data, location or activity analytics as separate features. It does not capture microphone recordings. There is no transmission to the developer. Do not claim that data never reaches another party. The site the user enables can read and redistribute the photo.

Review the current definitions and confirm the three certifications for no unauthorized sale or transfer, no unrelated use and no use for creditworthiness or lending. The publisher must personally confirm the statements apply to the submitted version.

Privacy policy URL: https://github.com/Geek-Cheth/photo-to-camera/blob/main/PRIVACY.md
