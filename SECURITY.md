# Security policy

Security fixes target the latest release. Use [GitHub private vulnerability reporting](https://github.com/Geek-Cheth/photo-to-camera/security/advisories/new) for suspected vulnerabilities. Include the extension version, browser version, operating system and steps to reproduce using synthetic images and a local test site. Do not publish a security report in Issues or attach private photos, credentials, recording links or personal data.

## Trust model

An enabled website is a recipient of the image. Its scripts can read or retain the processed JPEG, replace page APIs and bypass the wrapper. Camera access must be controlled through browser or device permissions. The toolbar badge indicates an enabled origin, not a guarantee about what a site is transmitting.

The service worker checks the browser-provided sender origin and top frame before returning an image. The page cannot change the selected site through the bridge. Only packaged code runs. Treat every page message as untrusted. Keep all extension storage restricted to trusted extension contexts.

If something looks wrong, turn off the switch, remove the image, close affected tabs and review site permissions. Report unintended access from a different origin privately.
