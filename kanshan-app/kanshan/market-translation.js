(function () {
  'use strict';

  const languages = { sourceLanguage: 'en', targetLanguage: 'zh' };
  const fieldSelector = '[data-market-translate]';
  const translatedText = new Map();

  function looksEnglish(text) {
    const latin = text.match(/[A-Za-z]/g)?.length || 0;
    const han = text.match(/\p{Script=Han}/gu)?.length || 0;
    return latin >= 6 && latin > han * 4 && /\s/.test(text) && /[A-Za-z]{2,}\W+[A-Za-z]{2,}/.test(text);
  }

  function mount(host, signal) {
    const controls = document.createElement('div');
    controls.className = 'market-translation-controls';
    controls.hidden = true;
    controls.innerHTML = '<span role="status"></span><button type="button" class="wb-button wb-button-secondary" hidden>启用中文翻译</button>';
    host.querySelector('.market-intro').after(controls);
    const status = controls.querySelector('span');
    const button = controls.querySelector('button');
    const api = window.Translator;
    const scanned = new WeakSet();
    const waiting = new Set();
    let phase = 'initial';
    let translator;
    let flushing = false;
    let incomplete = false;

    function message(text = '', action = '') {
      controls.hidden = !text && !action;
      status.textContent = text;
      button.hidden = !action;
      if (action) button.textContent = action;
    }

    async function translate(text) {
      if (translatedText.has(text)) return translatedText.get(text);
      const result = (await translator.translate(text, { signal })).trim();
      if (!/\p{Script=Han}/u.test(result)) throw new Error('Chinese translation unavailable');
      if (translatedText.size >= 384) translatedText.delete(translatedText.keys().next().value);
      translatedText.set(text, result);
      return result;
    }

    async function flush() {
      if (flushing || phase !== 'ready') return;
      flushing = true;
      try {
        for (const field of waiting) {
          waiting.delete(field);
          if (signal.aborted || !host.contains(field)) continue;
          const original = field.textContent.trim();
          try {
            const result = await translate(original);
            if (signal.aborted || !host.contains(field)) continue;
            field.textContent = result;
            field.lang = 'zh-CN';
            const evidence = field.closest('.market-evidence');
            if (evidence) {
              evidence.querySelector('[data-machine-translation]').hidden = false;
              evidence.querySelector('[data-evidence-original]').hidden = false;
            } else {
              field.title = original;
            }
          } catch (error) {
            if (!signal.aborted) incomplete = true;
          }
        }
        if (!signal.aborted) message(incomplete ? '部分英文资料暂未译出，可查看原文。' : '');
      } finally {
        flushing = false;
      }
    }

    async function start() {
      phase = 'starting';
      message('正在启用本地中文翻译…');
      try {
        const model = await api.create({
          ...languages, signal,
          monitor(monitor) {
            monitor.addEventListener('downloadprogress', (event) => {
              if (!signal.aborted && phase === 'starting' && typeof event.loaded === 'number') {
                message('正在下载英译中语言包 ' + Math.round(event.loaded * 100) + '%…');
              }
            });
          }
        });
        if (signal.aborted) { model.destroy(); return; }
        translator = model;
        phase = 'ready';
        await flush();
      } catch (error) {
        if (signal.aborted) return;
        phase = 'retry';
        message('本地翻译暂不可用，当前显示原文。', '重试中文翻译');
      }
    }

    async function checkAvailability() {
      phase = 'checking';
      if (api) {
        let state;
        try { state = await api.availability(languages); }
        catch (error) { state = 'unavailable'; }
        if (signal.aborted) return;
        if (state === 'available') return start();
        if (['downloadable', 'downloading'].includes(state)) {
          phase = 'download';
          message('首次使用需要下载英译中语言包。', '启用中文翻译');
          return;
        }
      }
      phase = 'unavailable';
      message('当前浏览器无法使用本地英译中。可用桌面版 Chrome 或 Edge 打开此页面。');
    }

    function scan() {
      if (phase === 'unavailable') return;
      for (const field of host.querySelectorAll(fieldSelector)) {
        if (scanned.has(field)) continue;
        scanned.add(field);
        if (looksEnglish(field.textContent)) waiting.add(field);
      }
      if (!waiting.size) return;
      if (phase === 'initial') checkAvailability();
      else if (phase === 'ready') flush();
    }

    button.addEventListener('click', start, { signal });
    const observer = new MutationObserver((records) => {
      if (records.some((record) => Array.from(record.addedNodes).some((node) =>
        node.nodeType === Node.ELEMENT_NODE && (node.matches(fieldSelector) || node.querySelector(fieldSelector))))) scan();
    });
    observer.observe(host, { childList: true, subtree: true });
    signal.addEventListener('abort', () => { observer.disconnect(); translator?.destroy(); }, { once: true });
    scan();
  }

  window.KanshanMarketTranslation = { mount };
})();
