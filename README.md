# TXtension

TXtension is a Chrome extension that brings instant, tone-aware translations to every tweet on X / Twitter. It reuses the proven RXtension control panel, swaps the drafting engine for a translation engine, and adds a compact `TX` button beside the standard reply / retweet controls. One click opens a floating window with the translated text rendered in the tone and language you chose.

## Quick start

1. **Download the project** — Clone or copy this repository so you have the full `txtension-extension` folder locally.
2. **Load it into Chrome** — Visit `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and pick the `txtension-extension` directory.
3. **Open the control panel** — Click the TX toolbar icon; the dashboard mirrors the RX look but is tuned for translation.
4. **Connect your model** — In **Integrations**, paste the API key for the provider you own (defaults to Google Gemini `gemini-2.0-flash`). Every provider card shows the default and premium models for quick selection.
5. **Choose defaults** — In **Workspace**, select the language you want translations in, decide whether the floating window should stay pinned, and enable auto-copy if you’d like each result placed on the clipboard.
6. **Select a tone** — The **Tone Studio** tab contains four presets that shape how literal, polished, or expansive the translation feels. Pick your favourite— you can switch again from the overlay while browsing.
7. **Start translating** — Visit X, hover over any tweet, and click the new `TX` button. The translator slides in next to the timeline and shows the converted text immediately.

## What TXtension adds

- **Inline TX button** — A minimalist `TX` chip renders inside the tweet action bar. It appears alongside RX, so both extensions can run together.
- **Custom RX button** — Save a personal prompt and click `RX` to draft a reply in the tweet’s language inside the same popup experience.
- **Floating translator window** — Clicking `TX` opens a glassmorphism card anchored to the action bar. It respects your pin preference and closes via the × icon or by clicking the button again.
- **Tone-aware output** — Presets tailor the rewrite: conversational, formal, comprehensive, or “Point” mode, which emphasises the author’s intent.
- **Smart language switcher** — Choose a default language in Workspace; change languages mid-session from the overlay using the chips at the top.
- **Clipboard automation** — Optional auto-copy drops each translation onto the clipboard so you can paste anywhere instantly.
- **Familiar integrations** — OpenAI, Anthropic, Google Gemini, DeepSeek, OpenRouter, and any OpenAI-compatible custom endpoint are supported out of the box.

## Tone presets

- **Simple** — Conversational, short sentences that stay faithful to the original meaning.
- **Professional** — Polished phrasing, careful terminology, and smooth grammar for formal posts.
- **Comprehensive** — Expands on implied context and clarifies nuance while keeping the writing readable.
- **Point** — Condenses the tweet into a crisp summary that spells out intent and the key takeaways.

## Control panel guide

- **Overview tab** — Recaps what TXtension does and gives a quick how-to so teammates can onboard in seconds.
- **Workspace tab** — Set the default language, choose the popup theme, and manage translation auto-copy defaults. These settings apply every time you click `TX`.
- **Reply tab** — Store your personal prompt and decide whether RX copies drafts automatically.
- **Tone Studio tab** — Displays the four presets. Clicking a card saves it immediately and highlights it so you know which tone will be used.
- **Integrations tab** — Pick a provider from the dropdown to reveal its form. Enter your API key, override the model or base URL if needed, adjust temperature and max tokens, then press **Save provider settings**. Credentials stay on your device inside `chrome.storage.local`.

## Provider catalog

| Provider   | Default model             | Notes                                                      |
|------------|---------------------------|------------------------------------------------------------|
| OpenAI     | `gpt-4.1-mini`           | Works with ChatGPT Plus / Enterprise keys.                 |
| Anthropic  | `claude-3-5-sonnet-20241022` | Ideal when you need Claude’s tone control.                |
| Gemini     | `gemini-2.0-flash`       | Set as the global default for quick setup.                 |
| DeepSeek   | `deepseek-chat`          | Fast, affordable OpenAI-compatible endpoint.               |
| OpenRouter | `openrouter/deepseek-chat` | Aggregates multiple premium models under one API.        |
| Custom REST| —                         | Supply any OpenAI-compatible endpoint plus optional headers. |

## Using the translator overlay

1. Click `TX` beneath a tweet to request a translation.
2. TXtension gathers the tweet text, author handle, and detected language, then builds a translation prompt in the tone you selected.
3. The background service worker calls your configured provider. A subtle toast appears to show progress.
4. The floating card slides in with the translated text. Use the chips in the header to switch tone or language and rerun instantly.
5. Hit the copy icon (if enabled) or manually copy the output. Close the card with × or re-click the `TX` button.

## Using the reply overlay

1. Open the **Reply** tab in the control panel and save your personal prompt. Toggle auto-copy if you want drafts placed on the clipboard automatically.
2. On Twitter, click `RX` below a tweet. TXtension detects the tweet language and sends both the tweet and your prompt to the configured provider.
3. The popup returns a ready-to-post reply in the tweet’s language. Edit, copy, or regenerate as needed, then close the card or click `RX` again.

## Troubleshooting tips

- **Nothing happens when clicking TX** — Make sure API credentials are saved. The overlay reports “No provider credentials configured” when keys are missing.
- **TX button missing** — Ensure TXtension is enabled in `chrome://extensions`. If you also run RXtension, both can sit side-by-side; reload the Twitter tab after installing.
- **Slow responses** — Most models respond quickly, but heavy loads may take a few seconds. The toast remains visible until a response or error arrives.
- **Clipboard not copying** — Auto-copy relies on the Chrome clipboard API. If you have clipboard permissions disabled, turn them back on in browser settings.

## Project notes

TXtension is maintained by the community. You are free to fork, adapt, and publish your own builds. If you run into issues, open a ticket in your own repository or share fixes directly with your team.

## License

MIT — see `LICENSE`.
