# Feedboard

Turn a spare Android phone into a private, one-browser camera station. The spare phone runs the Android app. Your viewing phone only opens the GitHub Pages site. Pair once, compare the verification code on both screens, and use the same browser profile to view again.

## Try it before traveling

1. On the spare Android phone, open the site and download Feedboard. Allow installation from the browser if Android prompts. Open Feedboard and allow camera and notifications.
2. Tap **Open station**, then **Show one-time code**. Enter that code on the new phone's browser. Compare the displayed check codes on both phones, confirm on the new phone, then approve on the old phone.
3. Tap **Arm camera** on the old phone, then **Open live view** on the new phone. The camera only captures when the approved viewer connects. **Stop station** stops the feed. **Remove paired browser** also revokes saved access.
4. Put the old phone on its home Wi-Fi and charger and lock it. Turn off Wi-Fi on the new phone to check using mobile data. Test again after 30–60 minutes and after your viewer switches networks. If your phone force-stops the app or reboots, reopen and arm it yourself.

The site uses the free PeerJS Cloud signaling service used by Flashcard Games and direct WebRTC. No new account is needed. Some routers and cellular networks block direct connections; no reliable relay fallback is included. Browser access persists in the approved browser profile while its site data is kept. A new profile or cleared site data requires pairing again. Only video is sent; the app does not capture audio, record video, or store frames. The signaling service may see connection metadata; it does not carry video frames in this build.

## Source and build

The viewer is static HTML/CSS/JS. `Feedboard-source.zip` contains the native Android source and reproducible build instructions. PeerJS is bundled locally, with its MIT license. The APK's SHA-256 can be checked using `Feedboard.apk.sha256`. Device reliability is not claimed without testing the actual camera phone and networks.
