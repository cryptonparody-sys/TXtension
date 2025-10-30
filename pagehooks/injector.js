(async () => {
  if (typeof chrome === 'undefined' || !chrome.runtime?.id) return;
  if (window.__TXTENSION_INITIALISED__) return;
  window.__TXTENSION_INITIALISED__ = true;

  let configResponse;
  try {
    configResponse = await chrome.runtime.sendMessage({ type: 'getTxConfig' });
  } catch (error) {
    console.error('[TXtension] Failed to request config', error);
    return;
  }

  if (!configResponse?.success || !configResponse.config) {
    console.error('[TXtension] Config unavailable', configResponse?.error);
    return;
  }

  const controller = new TXTimelineController(configResponse.config, configResponse.settingsKey || 'txSettings');
  controller.init().catch((error) => console.error('[TXtension] init failed', error));
})();

class TXTimelineController {
  constructor(config, storageKey) {
    this.config = config;
    this.storageKey = storageKey;
    this.settings = clone(config.defaultSettings);
    this.buttons = new WeakMap();
    this.overlays = new Map();
    this.observer = null;
    this.boundReposition = this.repositionOverlays.bind(this);
    this.listenersBound = false;
    this.rtlLanguages = new Set(config.rtlLanguages || []);
    this.buttonTimers = new WeakMap();
    this.selectors = {
      tweetArticle: 'article[data-testid="tweet"]',
      replyButton: '[data-testid="reply"], button[aria-label*="Reply"], button[data-testid="reply"]'
    };
  }

  async init() {
    await this.loadSettings();
    this.registerStorageListener();
    this.injectStyles();
    this.observeTimeline();
    this.scanExistingTweets();
  }

  async loadSettings() {
    try {
      const { [this.storageKey]: saved } = await chrome.storage.local.get([this.storageKey]);
      if (saved && typeof saved === 'object') {
        this.settings = deepMerge(clone(this.config.defaultSettings), saved);
      }
    } catch (error) {
      console.warn('[TXtension] Failed to load settings, using defaults', error);
      this.settings = clone(this.config.defaultSettings);
    }
  }

  registerStorageListener() {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes[this.storageKey]) return;
      const next = changes[this.storageKey].newValue || {};
      this.settings = deepMerge(clone(this.config.defaultSettings), next);
    });
  }

  injectStyles() {
    if (document.getElementById('txtension-styles')) return;
    const style = document.createElement('style');
    style.id = 'txtension-styles';
    style.textContent = `
      .tx-injection-surface {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-left: 4px;
      }
      .tx-trigger {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        border-radius: 999px;
        border: none;
        background: transparent;
        color: #e2e8ff;
        font-family: ${this.config.theme.fontStack};
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        transition: background 0.18s ease, color 0.18s ease, transform 0.18s ease;
      }
      .tx-trigger:hover {
        background: rgba(255, 255, 255, 0.09);
        color: #ffffff;
        transform: translateY(-1px);
      }
      .tx-trigger:focus-visible {
        outline: 2px solid rgba(29, 211, 248, 0.6);
        outline-offset: 2px;
      }
      .tx-trigger.tx-loading {
        background: rgba(255, 255, 255, 0.06);
        color: #9ca7bd;
        cursor: progress;
      }
      .tx-trigger-label {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
      }
      .tx-overlay {
        position: fixed;
        z-index: 2147483644;
        opacity: 0;
        transform: translate3d(0, 16px, 0) scale(0.96);
        pointer-events: none;
        transition: opacity 0.28s ease, transform 0.34s cubic-bezier(0.18, 0.89, 0.32, 1.28);
      }
      .tx-overlay.tx-visible {
        opacity: 1;
        transform: translate3d(0, 0, 0) scale(1);
        pointer-events: auto;
      }
      .tx-overlay.tx-overlay-fading {
        opacity: 0;
        transform: translate3d(0, 14px, 0) scale(0.97);
        pointer-events: none;
      }
      .tx-overlay-card {
        position: relative;
        min-width: 320px;
        max-width: 420px;
        background: var(--tx-popup-bg, rgba(9, 13, 22, 0.95));
        border: 1px solid var(--tx-popup-border, rgba(255, 255, 255, 0.08));
        border-radius: 20px;
        box-shadow: var(--tx-popup-shadow, 0 28px 64px rgba(0, 0, 0, 0.42));
        padding: 20px 24px 24px;
        font-family: var(--tx-popup-font, ${this.config.theme.fontStack});
        color: var(--tx-popup-text, #f2f6ff);
        backdrop-filter: blur(22px);
        transition: transform 0.32s ease, box-shadow 0.32s ease;
      }
      .tx-overlay-card::before {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
        background: radial-gradient(140% 120% at 50% 0%, rgba(29, 211, 248, 0.16), rgba(29, 211, 248, 0));
        opacity: 0;
        transition: opacity 0.3s ease;
        pointer-events: none;
      }
      .tx-overlay-card:hover::before {
        opacity: 0.12;
      }
      .tx-overlay-card:hover {
        box-shadow: var(--tx-popup-shadow, 0 28px 64px rgba(0, 0, 0, 0.42)), 0 14px 34px rgba(0, 0, 0, 0.18);
      }
      .tx-overlay-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        margin-bottom: 14px;
      }
      .tx-overlay-title {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .tx-overlay-title strong {
        font-size: 15px;
        font-weight: 600;
        color: var(--tx-popup-text, #f2f6ff);
      }
      .tx-overlay-title span {
        font-size: 12px;
        color: var(--tx-popup-subtext, #8d98b1);
      }
      .tx-overlay-close {
        border: none;
        background: transparent;
        color: var(--tx-popup-subtext, #8f9ab4);
        font-size: 18px;
        cursor: pointer;
        line-height: 1;
        padding: 4px;
        border-radius: 8px;
      }
      .tx-overlay-close:hover {
        color: #dfe7ff;
        background: rgba(255, 255, 255, 0.08);
      }
      .tx-output {
        min-height: 110px;
        color: var(--tx-popup-text, #e3ebff);
        font-size: 14px;
        line-height: 1.65;
        white-space: pre-wrap;
        transition: color 0.22s ease;
      }
      .tx-output.placeholder {
        color: var(--tx-popup-subtext, #7d889f);
        font-style: italic;
      }
      .tx-output[dir='rtl'] {
        direction: rtl;
        text-align: right;
      }
      .tx-output[dir='ltr'] {
        direction: ltr;
        text-align: left;
      }
      .tx-toast-stack {
        position: fixed;
        bottom: 24px;
        right: 24px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        z-index: 2147483646;
      }
      .tx-toast {
        min-width: 220px;
        max-width: 320px;
        padding: 12px 16px;
        border-radius: 14px;
        background: rgba(10, 14, 21, 0.94);
        color: #f5f7fa;
        font-size: 12px;
        line-height: 1.5;
        box-shadow: 0 16px 34px rgba(0, 0, 0, 0.32);
        transform: translateY(12px);
        opacity: 0;
        transition: transform 0.24s ease, opacity 0.24s ease;
      }
      .tx-toast strong {
        display: block;
        font-weight: 600;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        font-size: 11px;
        margin-bottom: 4px;
      }
      .tx-toast span {
        display: block;
      }
      .tx-toast.tx-visible {
        transform: translateY(0);
        opacity: 1;
      }
    `;
    document.head.appendChild(style);
  }

  observeTimeline() {
    if (this.observer) return;
    this.observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        mutation.addedNodes?.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches?.(this.selectors.tweetArticle)) {
            this.attachButton(node);
          } else {
            node.querySelectorAll?.(this.selectors.tweetArticle).forEach((article) => this.attachButton(article));
          }
        });
        mutation.removedNodes?.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches?.(this.selectors.tweetArticle)) {
            this.cleanupArticle(node);
          } else {
            node.querySelectorAll?.(this.selectors.tweetArticle).forEach((article) => this.cleanupArticle(article));
          }
        });
      }
    });
    this.observer.observe(document.body, { childList: true, subtree: true });
  }

  scanExistingTweets() {
    document.querySelectorAll(this.selectors.tweetArticle).forEach((article) => this.attachButton(article));
  }

  attachButton(article) {
    if (!article || this.buttons.has(article)) return;

    const replyButton = article.querySelector(this.selectors.replyButton);
    if (!replyButton) return;

    const container = replyButton.closest('[role="group"]') || replyButton.parentElement;
    if (!container) return;

    let surface = container.querySelector('[data-tx-surface="true"]');
    if (!surface) {
      surface = document.createElement('div');
      surface.className = 'tx-injection-surface';
      surface.dataset.txSurface = 'true';
      container.appendChild(surface);
    }

    const translateButton = this.createActionButton({
      idle: this.config.buttonStates?.idle || 'TX',
      loading: this.config.buttonStates?.loading || '…',
      success: this.config.buttonStates?.success || 'done',
      error: this.config.buttonStates?.error || 'retry',
      aria: 'Translate tweet',
      testId: 'tx-button'
    });

    translateButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.handleTriggerClick(article, translateButton, 'translate');
    });

    translateButton.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        translateButton.click();
      }
    });

    const replyTrigger = this.createActionButton({
      idle: 'RX',
      loading: this.config.buttonStates?.loading || '…',
      success: this.config.buttonStates?.success || 'done',
      error: this.config.buttonStates?.error || 'retry',
      aria: 'Generate reply with RX',
      testId: 'rx-button'
    });

    replyTrigger.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.handleTriggerClick(article, replyTrigger, 'reply');
    });

    replyTrigger.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        replyTrigger.click();
      }
    });

    surface.appendChild(translateButton);
    surface.appendChild(replyTrigger);
    this.setButtonState(translateButton, 'idle');
    this.setButtonState(replyTrigger, 'idle');
    this.buttons.set(article, { surface, txButton: translateButton, rxButton: replyTrigger });
  }

  cleanupArticle(article) {
    const buttonEntry = this.buttons.get(article);
    if (buttonEntry) {
      if (buttonEntry.txButton) {
        this.clearButtonReset(buttonEntry.txButton);
        buttonEntry.txButton.remove();
      }
      if (buttonEntry.rxButton) {
        this.clearButtonReset(buttonEntry.rxButton);
        buttonEntry.rxButton.remove();
      }
      if (buttonEntry.surface && buttonEntry.surface.childElementCount === 0) {
        buttonEntry.surface.remove();
      }
      this.buttons.delete(article);
    }

    this.dismissOverlay(article, { immediate: true });
  }

  async handleTriggerClick(article, button, mode) {
    const modeLabel = this.getModeLabel(mode);
    const activeOverlay = this.overlays.get(article);
    if (activeOverlay) {
      this.dismissOverlay(article);
      this.clearButtonReset(button);
      this.setButtonState(button, 'idle');
      return;
    }

    this.dismissAllOverlays(article);
    this.clearButtonReset(button);
    this.setButtonState(button, 'loading');
    this.toast(modeLabel, mode === 'reply' ? 'Drafting reply…' : 'Translating tweet…');

    try {
      const tweetContent = this.extractTweet(article);
      const isReply = mode === 'reply';
      const toneId = isReply ? null : this.settings.tonePreset;
      const languageCode = isReply
        ? tweetContent.language || this.settings.targetLanguage
        : this.settings.targetLanguage;

      let contentResponse;
      if (isReply) {
        contentResponse = await chrome.runtime.sendMessage({
          type: 'generateReply',
          tweetContent
        });
        if (!contentResponse?.success) {
          throw new Error(contentResponse?.error || 'Reply unavailable.');
        }
      } else {
        contentResponse = await chrome.runtime.sendMessage({
          type: 'translateTweet',
          tweetContent,
          targetLanguage: languageCode,
          toneId: toneId || this.settings.tonePreset
        });
        if (!contentResponse?.success) {
          throw new Error(contentResponse?.error || 'Translation unavailable.');
        }
      }

      const contentText = isReply ? contentResponse.reply : contentResponse.translation;
      const overlay = this.buildOverlay({
        mode,
        article,
        button,
        content: contentText,
        languageCode,
        toneId,
        tweetLanguage: tweetContent.language
      });
      document.body.appendChild(overlay.wrapper);
      requestAnimationFrame(() => overlay.wrapper.classList.add('tx-visible'));
      this.overlays.set(article, overlay);
      this.repositionOverlay(overlay, button);
      this.setupOverlayLifecycle(article, overlay);
      this.ensureGlobalOverlayListeners();

      this.setButtonState(button, 'success');
      this.scheduleButtonReset(button);

      const cleanedContent = (contentText || '').trim();
      const autoCopy = isReply ? !!this.settings.reply?.autoCopy : !!this.settings.autoCopy;
      if (autoCopy && cleanedContent) {
        try {
          await navigator.clipboard.writeText(cleanedContent);
          this.toast(modeLabel, 'Copied to clipboard.');
        } catch (copyError) {
          console.warn('[TXtension] Clipboard copy failed', copyError);
          this.toast(modeLabel, 'Clipboard unavailable — check permissions.');
        }
      }
    } catch (error) {
      console.error(`[TXtension] ${mode === 'reply' ? 'Reply' : 'Translation'} failed`, error);
      this.toast(modeLabel, error.message || (mode === 'reply' ? 'Unable to generate a reply right now.' : 'Unable to translate this tweet right now.'));
      this.setButtonState(button, 'error');
      this.scheduleButtonReset(button);
    }
  }

  buildOverlay({ mode, article, button, content, languageCode, toneId, tweetLanguage }) {
    const wrapper = document.createElement('div');
    wrapper.className = 'tx-overlay';
    wrapper.dataset.txtensionOverlay = 'true';

    const theme = this.resolvePopupTheme();
    const fontStack = this.resolvePopupFont();
    if (theme) {
      wrapper.style.setProperty('--tx-popup-bg', theme.background);
      wrapper.style.setProperty('--tx-popup-border', theme.border);
      wrapper.style.setProperty('--tx-popup-text', theme.text);
      wrapper.style.setProperty('--tx-popup-subtext', theme.subtext);
      wrapper.style.setProperty('--tx-popup-shadow', theme.shadow);
    }
    if (fontStack) {
      wrapper.style.setProperty('--tx-popup-font', fontStack);
    }

    const card = document.createElement('div');
    card.className = 'tx-overlay-card';

    const header = document.createElement('div');
    header.className = 'tx-overlay-header';

    const title = document.createElement('div');
    title.className = 'tx-overlay-title';
    title.innerHTML = `<strong>${mode === 'reply' ? 'Reply Draft' : 'Translation'}</strong><span>${this.getOverlaySubtitle(mode, {
      toneId,
      languageCode,
      tweetLanguage
    })}</span>`;

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'tx-overlay-close';
    close.textContent = '×';
    close.addEventListener('click', () => this.dismissOverlay(article));

    header.appendChild(title);
    header.appendChild(close);

    const output = document.createElement('div');
    output.className = 'tx-output';
    const text = typeof content === 'string' ? content.trim() : '';
    const languageAttr = mode === 'reply' ? tweetLanguage || languageCode : languageCode;
    const rtl = this.isRTLLanguage(languageAttr, text);
    if (languageAttr) {
      output.setAttribute('lang', languageAttr);
    }
    output.setAttribute('dir', rtl ? 'rtl' : 'ltr');
    output.textContent = text || this.getEmptyMessage(mode);

    card.appendChild(header);
    card.appendChild(output);
    wrapper.appendChild(card);

    return {
      mode,
      wrapper,
      card,
      button,
      article,
      languageCode,
      toneId,
      output,
      hoverCounter: 0,
      dismissTimer: null,
      leaveTimer: null,
      cleanupLifecycle: null
    };
  }

  repositionOverlays() {
    this.overlays.forEach((overlay, article) => {
      const targetButton = overlay.button;
      if (!targetButton || !document.body.contains(targetButton)) {
        this.dismissOverlay(article, { immediate: true });
        return;
      }
      this.repositionOverlay(overlay, targetButton);
    });
  }

  repositionOverlay(overlay, button) {
    const rect = button.getBoundingClientRect();
    const cardRect = overlay.card.getBoundingClientRect();
    const width = cardRect.width || 360;
    const height = cardRect.height || 180;

    let left = rect.right + 14;
    if (left + width > window.innerWidth - 12) {
      left = Math.max(12, rect.left - width - 14);
    }

    let top = rect.top - height / 2 + rect.height / 2;
    if (top < 12) top = 12;
    if (top + height > window.innerHeight - 12) {
      top = window.innerHeight - height - 12;
    }

    overlay.wrapper.style.left = `${Math.round(left)}px`;
    overlay.wrapper.style.top = `${Math.round(top)}px`;
  }

  dismissOverlay(article, { immediate = false } = {}) {
    const overlay = this.overlays.get(article);
    if (!overlay) return;
    this.overlays.delete(article);

    if (overlay.cleanupLifecycle) {
      overlay.cleanupLifecycle();
    }
    clearTimeout(overlay.dismissTimer);
    clearTimeout(overlay.leaveTimer);

    if (overlay.button) {
      this.clearButtonReset(overlay.button);
      this.setButtonState(overlay.button, 'idle');
    }

    const finalize = () => {
      overlay.wrapper.remove();
      if (!this.overlays.size && this.listenersBound) {
        window.removeEventListener('resize', this.boundReposition);
        window.removeEventListener('scroll', this.boundReposition);
        this.listenersBound = false;
      }
    };

    if (immediate) {
      finalize();
      return;
    }

    overlay.wrapper.classList.add('tx-overlay-fading');
    const handleTransitionEnd = (event) => {
      if (event.target === overlay.wrapper) {
        finalize();
      }
    };
    overlay.wrapper.addEventListener('transitionend', handleTransitionEnd, { once: true });
    setTimeout(finalize, 380);
  }

  dismissAllOverlays(exceptArticle = null) {
    Array.from(this.overlays.keys()).forEach((article) => {
      if (article === exceptArticle) return;
      this.dismissOverlay(article);
    });
  }

  ensureGlobalOverlayListeners() {
    if (this.listenersBound) return;
    window.addEventListener('resize', this.boundReposition, { passive: true });
    window.addEventListener('scroll', this.boundReposition, { passive: true });
    this.listenersBound = true;
  }

  setupOverlayLifecycle(article, overlay) {
    const pinEnabled = !!this.settings.pinWindow;
    const targets = [overlay.wrapper, article];

    const scheduleAutoDismiss = () => {
      if (pinEnabled) return;
      clearTimeout(overlay.dismissTimer);
      overlay.dismissTimer = setTimeout(() => {
        if (!this.overlays.has(article)) return;
        if (overlay.hoverCounter === 0) {
          this.dismissOverlay(article);
        }
      }, 10000);
    };

    const handleEnter = () => {
      overlay.hoverCounter += 1;
      clearTimeout(overlay.leaveTimer);
      clearTimeout(overlay.dismissTimer);
    };

    const handleLeave = () => {
      overlay.hoverCounter = Math.max(0, overlay.hoverCounter - 1);
      clearTimeout(overlay.leaveTimer);
      if (pinEnabled) return;
      overlay.leaveTimer = setTimeout(() => {
        if (!this.overlays.has(article)) return;
        if (overlay.hoverCounter === 0) {
          scheduleAutoDismiss();
        }
      }, 220);
    };

    targets.forEach((target) => {
      if (!target) return;
      target.addEventListener('pointerenter', handleEnter);
      target.addEventListener('pointerleave', handleLeave);
    });

    overlay.cleanupLifecycle = () => {
      targets.forEach((target) => {
        if (!target) return;
        target.removeEventListener('pointerenter', handleEnter);
        target.removeEventListener('pointerleave', handleLeave);
      });
      clearTimeout(overlay.leaveTimer);
      clearTimeout(overlay.dismissTimer);
    };

    if (!pinEnabled) {
      scheduleAutoDismiss();
    }
  }

  createActionButton({ idle, loading, success, error, aria, testId }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tx-trigger';
    button.setAttribute('role', 'button');
    button.setAttribute('tabindex', '0');
    if (aria) button.setAttribute('aria-label', aria);
    if (testId) button.dataset.testid = testId;
    button.dataset.labelIdle = idle;
    button.dataset.labelLoading = loading;
    button.dataset.labelSuccess = success;
    button.dataset.labelError = error;

    const labelNode = document.createElement('span');
    labelNode.className = 'tx-trigger-label';
    labelNode.textContent = idle;
    button.appendChild(labelNode);
    return button;
  }

  getModeLabel(mode) {
    return mode === 'reply' ? 'RXtension' : 'TXtension';
  }

  getOverlaySubtitle(mode, { toneId, languageCode, tweetLanguage }) {
    const languageLabel = this.getLanguageLabel(mode === 'reply' ? tweetLanguage || languageCode : languageCode);
    if (mode === 'reply') {
      return `Reply · ${languageLabel}`;
    }
    const toneLabel = this.getToneLabel(toneId);
    return `${toneLabel} · ${languageLabel}`;
  }

  getToneLabel(toneId) {
    const tone = this.config.tonePresets.find((preset) => preset.id === toneId) ||
      this.config.tonePresets.find((preset) => preset.id === this.settings.tonePreset);
    return tone?.label || 'Simple';
  }

  getLanguageLabel(languageCode) {
    if (!languageCode) return 'Original language';
    const entry = this.config.languages.find((lang) => lang.code === languageCode);
    return entry?.label || languageCode.toUpperCase();
  }

  getEmptyMessage(mode) {
    return mode === 'reply' ? 'No reply generated yet.' : 'No translation returned.';
  }

  resolvePopupTheme() {
    const themes = this.config.popupThemes || [];
    if (!themes.length) {
      return {
        background: 'rgba(9, 13, 22, 0.95)',
        border: 'rgba(255, 255, 255, 0.08)',
        text: '#f2f6ff',
        subtext: '#8d98b1',
        shadow: '0 28px 64px rgba(0, 0, 0, 0.42)'
      };
    }
    const themeId = this.settings.popupStyle?.theme;
    return themes.find((theme) => theme.id === themeId) || themes[0];
  }

  resolvePopupFont() {
    return this.config.theme?.fontStack || `'Inter', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif`;
  }

  setButtonState(button, state) {
    if (!button) return;
    const label = button.querySelector('.tx-trigger-label');
    const datasetKey = `label${capitalize(state)}`;
    const fallbackIdle = button.dataset.labelIdle || this.config.buttonStates?.idle || 'TX';
    const next = button.dataset[datasetKey] || this.config.buttonStates?.[state] || fallbackIdle;
    if (label) {
      label.textContent = next;
    }
    button.classList.remove('tx-state-idle', 'tx-state-loading', 'tx-state-success', 'tx-state-error');
    const nextState = ['idle', 'loading', 'success', 'error'].includes(state) ? state : 'idle';
    button.classList.add(`tx-state-${nextState}`);
  }

  clearButtonReset(button) {
    const timer = this.buttonTimers.get(button);
    if (timer) {
      clearTimeout(timer);
      this.buttonTimers.delete(button);
    }
  }

  scheduleButtonReset(button) {
    this.clearButtonReset(button);
    const timer = setTimeout(() => {
      this.setButtonState(button, 'idle');
      this.buttonTimers.delete(button);
    }, 2200);
    this.buttonTimers.set(button, timer);
  }

  isRTLLanguage(languageCode, sampleText = '') {
    if (languageCode && this.rtlLanguages.has(languageCode.toLowerCase())) {
      return true;
    }
    const rtlPattern = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
    return rtlPattern.test(sampleText);
  }

  extractTweet(article) {
    const segments = [];
    article.querySelectorAll('[data-testid="tweetText"]').forEach((node) => {
      const text = node.innerText?.trim();
      if (text) segments.push(text);
    });
    const author = article.querySelector('div[data-testid="User-Name"] a[href*="/"]')?.getAttribute('href') || '';
    const language = article.querySelector('[lang]')?.getAttribute('lang') || '';
    let authorDisplay = '';
    const nameSpans = article.querySelectorAll('div[data-testid="User-Name"] span');
    for (const span of nameSpans) {
      const value = span?.textContent?.trim();
      if (value && !value.includes('@')) {
        authorDisplay = value;
        break;
      }
    }
    return {
      text: segments.join('\n').trim(),
      author: author.replace('/', '@'),
      authorDisplay,
      language
    };
  }

  toast(title, message) {
    if (!this.toastStack) {
      this.toastStack = document.createElement('div');
      this.toastStack.className = 'tx-toast-stack';
      document.body.appendChild(this.toastStack);
    }

    const toast = document.createElement('div');
    toast.className = 'tx-toast';
    const titleNode = document.createElement('strong');
    titleNode.textContent = title;
    const messageNode = document.createElement('span');
    messageNode.textContent = message;
    toast.appendChild(titleNode);
    toast.appendChild(messageNode);
    this.toastStack.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('tx-visible'));
    setTimeout(() => {
      toast.classList.remove('tx-visible');
      setTimeout(() => toast.remove(), 240);
    }, 2200);
  }
}

function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function deepMerge(target, source) {
  if (!source) return target;
  const output = Array.isArray(target) ? [...target] : { ...target };
  Object.keys(source).forEach((key) => {
    if (Array.isArray(source[key])) {
      output[key] = source[key].slice();
    } else if (source[key] && typeof source[key] === 'object') {
      output[key] = deepMerge(target[key] || {}, source[key]);
    } else {
      output[key] = source[key];
    }
  });
  return output;
}

function capitalize(value) {
  if (!value) return '';
  return value.charAt(0).toUpperCase() + String(value).slice(1);
}
