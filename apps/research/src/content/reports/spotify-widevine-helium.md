---
title: "Why does Spotify want to install Widevine in Helium?"
description: "What the web player can check before you press Play, what Allow changes, and why Helium mentions fingerprinting."
date: "2026-12-16"
tags: ["browsers", "helium", "spotify", "drm", "privacy"]
draft: false
---

> “open.spotify.com wants to install Widevine to play protected content.”

Spotify can show you your library without being able to play a song. To play protected audio, the web player needs a way to decrypt it. **Widevine is Google’s software for doing that.** Spotify asks for the capability. Helium decides whether to install the software and which sites can use it.

## Which button should I press?

For Spotify playback with other sites blocked by default, tick **Block on other sites by default**, then choose **Allow**. The checkbox applies to *other sites*. Spotify gets its own exception.

[Helium's permission handler](https://github.com/imputnet/helium/blob/d1bd40d63a9d884bf2597812be13bebaea370002/chromium/chrome/browser/media/helium_widevine_permission.cc#L242-L359) records two decisions. You agree to install Widevine for the browser, and you grant `open.spotify.com` permission to use it in this profile. Leaving the box clear means other sites can **ask**, not that they automatically get access. Ticking it preserves any exceptions you've already made.

If you only opened a link to see a playlist, **Block** is a reasonable choice. Protected tracks may fail to play in that browser. [Spotify suggests its desktop app](https://support.spotify.com/us/article/web-player-help/) if you don't want to use the web player.

There's a wrinkle in Spotify's help page. It says enabling the plugin requires no download. That's possible when a browser already has the component. Helium [downloads it the first time you allow a site to use it](https://github.com/imputnet/helium/blob/d1bd40d63a9d884bf2597812be13bebaea370002/patches/helium/settings/drm-settings.patch#L13-L18). Its [install prompt](https://github.com/imputnet/helium/blob/d1bd40d63a9d884bf2597812be13bebaea370002/patches/helium/ui/drm-permission-prompt.patch#L8-L24) says Widevine is closed source, Helium can't inspect its contents, and installation means accepting Google's terms.

### How to undo it

Search Helium's settings for [**Protected content**](https://github.com/imputnet/helium/blob/d1bd40d63a9d884bf2597812be13bebaea370002/patches/helium/settings/drm-settings.patch#L7-L30).

- To undo the checkbox, select **Sites can ask to use Widevine**.
- To revoke Spotify's exception, remove `open.spotify.com` from **Allowed to use Widevine**. The profile's default applies again.
- To delete the component, switch off **Allow sites to play protected content**. This affects **all profiles**. Helium will ask before downloading it again.

## Why ask before I press Play?

A player can check whether the browser can handle protected audio while the page loads. The web standard for that conversation is [Encrypted Media Extensions (EME)](https://www.w3.org/TR/encrypted-media/#dom-navigator-requestmediakeysystemaccess). JavaScript calls `navigator.requestMediaKeySystemAccess()` with a protection system and a list of formats it can play.

The [W3C example](https://www.w3.org/TR/encrypted-media/#example-mediakeys-before-source) sets up the keys before it even gives the player a media URL. [Spotify's playback SDK](https://developer.spotify.com/documentation/web-playback-sdk/reference#initialization_error) likewise lists missing EME support as a likely reason a player fails to start. That explains how a visit alone can trigger the question. The prompt doesn't tell us which line of Spotify's code ran.

## What happens when a song plays?

Widevine implements digital rights management (DRM). The part in the browser is called a **content decryption module** (CDM). A useful way to understand its job is to follow the two things the player needs: the audio and a licence to decrypt it.

```text
Music service
  └─ encrypted audio ──────────┐
                               ↓
                         Browser player → sound
                               ↑
Licence service                │
  └─ licence → Widevine ───────┘
```

The player passes a request from the CDM to a licence server, then hands the response back to the CDM. With a valid key, the browser can play the encrypted audio. **Allow** lets the site use the component. The service still decides whether to issue a licence.

This is a simplified [EME playback flow](https://www.w3.org/TR/encrypted-media/#example-selecting-key-system). [Google documents several licence arrangements](https://developers.google.com/widevine/drm/overview), including a service the provider can host itself. Seeing Google's name in the prompt doesn't tell us who runs Spotify's licence server or which listening data reaches Google.

## Could this identify me?

Suppose a site asks whether the browser supports a particular encrypted audio format. Plenty of browsers give the same answer. But a site can ask about several formats and combine the answers with other details to narrow down which browser it's seeing. That's the fingerprinting risk.

The [W3C privacy section](https://www.w3.org/TR/encrypted-media/#privacy) distinguishes these clues from an identifier that directly singles out a device. It notes that some answers, such as which encryption schemes Widevine supports, add little information once a site already knows you're using Widevine.

The warning describes a possibility. It doesn't show that Spotify collected a fingerprint. And if you're signed in, Spotify already knows which account is listening. The checkbox matters most for what **other sites** can learn.

*Agent-written research note. Evidence checked 16 December 2026 against the supplied prompt, [Helium's 15 December source snapshot](https://github.com/imputnet/helium/commit/d1bd40d63a9d884bf2597812be13bebaea370002) and the linked primary sources. The installed build wasn't checked. No browser settings were changed and no Spotify network traffic was captured.*
