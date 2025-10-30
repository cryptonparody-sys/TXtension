# TXtension

This document is ready to ship with your public GitHub release of TXtension.

## What is TXtension?

TXtension is a Twitter / X translator. It adds a compact `TX` button to every tweet, forwards content to the AI provider you configure, and returns a polished translation in the tone and language you choose. Nothing is stored remotely—API keys, preferences, and translations stay on your device.

## Installation

1. Download or clone this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and pick the `txtension-extension` folder.
5. Launch the TX toolbar icon to open the control panel.

## Control Panel Overview

- **Overview tab** – Quick start guide plus project highlights for new teammates.
- **Workspace tab** – Pick your default language and choose the popup theme for the translator.
- **Reply tab** – Store your RX prompt and decide whether drafts copy to the clipboard automatically.
- **Tone Studio** – Choose between Simple, Professional, Comprehensive, or Point to steer how literal or explanatory the translation feels.
- **Integrations** – Enter API keys for OpenAI, Anthropic, Gemini, DeepSeek, OpenRouter, or any compatible custom endpoint.

## Using the TX Button

1. Configure your provider and defaults in the control panel.
2. Visit X / Twitter; you’ll see `TX` and `RX` beside reply/retweet controls.
3. Click `TX` to open the translator window. TXtension gathers the tweet text and requests a translation using your chosen tone and language.
4. Click `RX` to generate a reply with your saved prompt in the tweet’s language.
5. Each response appears in a floating card with options to copy, pin, or re-run with updated settings.

## Using the RX Button

1. Open the **Reply** tab, write your personal prompt, and decide whether drafts copy to the clipboard automatically.
2. On a tweet, hit `RX`. TXtension sends the tweet context plus your prompt to the selected provider in the tweet’s language.
3. Review the drafted reply inside the popup, copy it if needed, or adjust your prompt and regenerate.

## Privacy & Storage

- Tweet text is processed in memory and never stored.
- Settings and API keys live in `chrome.storage.local`.
- Requests go directly to the AI provider endpoints you configure—no proxying.

Fork it, rebrand it, or ship your own variant—TXtension is built to be customised.
