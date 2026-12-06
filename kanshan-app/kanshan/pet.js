/* Dynamic launcher for the existing Kanshan assistant. */
(function () {
  'use strict';

  const K = window.Kanshan;
  const scriptURL = document.currentScript?.src;
  const EDGE = 8;
  const DRAG_DISTANCE = 6;

  function readSettings(storageKey) {
    try { return JSON.parse(localStorage.getItem(storageKey)) || {}; }
    catch (error) { return {}; }
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(value, Math.max(min, max)));
  }

  K.Pet = {
    mount({ root, launcher, panel, toastSlot, clearToast }) {
      const options = K.config.petOptions || {};
      const storageKey = options.storageKey || 'kanshan.pet.v1';
      const saved = readSettings(storageKey);
      let position = saved.position && Number.isFinite(saved.position.x) && Number.isFinite(saved.position.y)
        ? saved.position : null;
      let mode = ['collapsed', 'hidden'].includes(saved.mode) ? saved.mode : 'visible';
      let muted = saved.muted === true;
      let drag = null;
      let suppressClick = false;
      let lastInput = 0;
      let ready = false;
      let imageVersion = 0;
      let animation = 'idle';

      const controller = new AbortController();
      const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
      const { signal } = controller;
      const subscriptions = [];
      const h = (name, className) => {
        const element = document.createElement(name);
        element.className = className;
        return element;
      };

      function button(className, label, handler) {
        const element = h('button', className);
        element.type = 'button';
        element.textContent = label;
        element.addEventListener('click', handler, { signal });
        return element;
      }

      const dock = h('div', 'ks-pet');
      dock.hidden = true;
      const art = h('span', 'ks-pet-art');
      art.setAttribute('aria-hidden', 'true');
      launcher.type = 'button';
      launcher.prepend(art);
      const originalAvatar = art.nextElementSibling;
      // The original launcher is available if the pet stylesheet fails to load.
      originalAvatar.hidden = true;
      const chip = button('ks-pet-chip', '', () => {
        setMode('visible');
        launcher.focus({ preventScroll: true });
      });
      const menu = h('div', 'ks-pet-menu');
      menu.id = 'kanshan-pet-options';
      menu.setAttribute('aria-label', '看山宠物选项');
      menu.setAttribute('role', 'group');
      const menuToggle = button('ks-pet-menu-toggle', '⋯', () => toggleMenu(menu.hidden));
      menuToggle.setAttribute('aria-label', '看山宠物选项');
      menuToggle.setAttribute('aria-controls', menu.id);
      const playButton = button('', '和看山运球', () => {
        toggleMenu(false, true);
        state.play('playing');
      });
      const muteButton = button('', '', () => {
        muted = !muted;
        if (muted) clearToast();
        updateControls();
        save();
        toggleMenu(false, true);
      });
      menu.append(playButton, muteButton,
        button('', '收起宠物', () => setMode('collapsed', true)),
        button('', '隐藏宠物', () => setMode('hidden', true)));
      dock.append(launcher, menuToggle, chip, menu);
      root.append(dock);
      toastSlot.classList.add('ks-pet-toast-slot');
      toggleMenu(false);

      if (options.stylesheetText) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(options.stylesheetText);
        const shadow = root.getRootNode();
        shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, sheet];
        ready = true;
        dock.hidden = false;
      } else {
        const stylesheet = h('link', '');
        stylesheet.rel = 'stylesheet';
        stylesheet.href = new URL('pet.css', scriptURL).href;
        stylesheet.addEventListener('load', () => {
          ready = true;
          dock.hidden = false;
          place();
        }, { signal });
        stylesheet.addEventListener('error', () => {
          dock.before(launcher);
          art.remove();
          dock.remove();
          toastSlot.classList.remove('ks-pet-toast-slot');
          originalAvatar.hidden = false;
          destroy();
        }, { signal });
        root.prepend(stylesheet);
      }

      function save() {
        try { localStorage.setItem(storageKey, JSON.stringify({ position, mode, muted })); }
        catch (error) { /* Settings remain available for this page. */ }
      }

      function imageURL(name) {
        const base = options.assetBase || new URL('../assets/pet/', scriptURL);
        return new URL(name + '.gif', base).href;
      }

      function paint(name) {
        animation = name;
        dock.dataset.state = name;
        const version = ++imageVersion;
        if (mode !== 'visible' || document.hidden) {
          art.replaceChildren();
          return;
        }
        const image = new Image();
        image.className = 'ks-pet-image';
        image.alt = '';
        image.draggable = false;
        image.addEventListener('load', () => {
          if (signal.aborted || version !== imageVersion) return;
          originalAvatar.hidden = true;
          let rendered = image;
          if (reducedMotion.matches) {
            const canvas = h('canvas', 'ks-pet-image');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            canvas.getContext('2d').drawImage(image, 0, 0);
            rendered = canvas;
          }
          art.replaceChildren(rendered);
        }, { once: true, signal });
        image.addEventListener('error', () => {
          if (!signal.aborted && version === imageVersion && !art.firstChild) originalAvatar.hidden = false;
        }, { once: true, signal });
        image.src = imageURL(name);
      }

      const state = window.KanshanPetState(paint);
      // Fetch each upcoming animation once so state changes can reuse the browser cache.
      for (const name of ['greeting', 'working', 'wandering', 'playing', 'sleeping']) {
        const preload = new Image();
        preload.src = imageURL(name);
      }

      function bounds() {
        const width = document.documentElement.clientWidth || innerWidth;
        const height = document.documentElement.clientHeight || innerHeight;
        return {
          width, height,
          maxX: Math.max(EDGE, width - dock.offsetWidth - EDGE),
          maxY: Math.max(EDGE, height - dock.offsetHeight - EDGE)
        };
      }

      function placePopup(popup) {
        if (!ready || popup.hidden) return;
        const anchor = dock.getBoundingClientRect();
        const { width, height } = bounds();
        const w = popup.offsetWidth;
        const h = popup.offsetHeight;
        const top = anchor.top - h - EDGE >= EDGE ? anchor.top - h - EDGE : anchor.bottom + EDGE;
        popup.style.left = clamp(anchor.right - w, EDGE, width - w - EDGE) + 'px';
        popup.style.top = clamp(top, EDGE, height - h - EDGE) + 'px';
        popup.style.right = 'auto';
        popup.style.bottom = 'auto';
      }

      function place() {
        if (!ready) return;
        const { maxX, maxY } = bounds();
        let x = position ? EDGE + position.x * (maxX - EDGE) : maxX - 12;
        let y = position ? EDGE + position.y * (maxY - EDGE) : maxY - (options.bottomGap ?? 12);
        const opened = !panel.hidden;
        if (drag && drag.moved) {
          x = drag.x;
          y = drag.y;
        } else if (!position && opened && mode === 'visible') {
          const box = panel.getBoundingClientRect();
          const w = dock.offsetWidth;
          const h = dock.offsetHeight;
          if (x + w > box.left && x < box.right && y + h > box.top && y < box.bottom) {
            if (box.left >= w + 2 * EDGE) x = box.left - w - EDGE;
            else if (box.right + w + 2 * EDGE <= maxX + w + EDGE) x = box.right + EDGE;
            else y = Math.max(EDGE, box.top + 58);
          }
        }
        dock.style.left = clamp(x, EDGE, maxX) + 'px';
        dock.style.top = clamp(y, EDGE, maxY) + 'px';
        placePopup(menu);
        const toast = toastSlot.firstElementChild;
        if (toast) placePopup(toast);
      }

      function toggleMenu(open, restoreFocus) {
        menu.hidden = !open;
        menuToggle.setAttribute('aria-expanded', String(open));
        if (open) {
          placePopup(menu);
          playButton.focus({ preventScroll: true });
        } else if (restoreFocus) {
          menuToggle.focus({ preventScroll: true });
        }
      }

      function updateControls() {
        dock.dataset.mode = mode;
        launcher.hidden = menuToggle.hidden = mode !== 'visible';
        chip.hidden = mode === 'visible';
        chip.textContent = mode === 'hidden' ? '恢复看山' : '展开看山';
        muteButton.textContent = muted ? '取消静音' : '静音提醒';
      }

      function syncAnimation() {
        if (!state.setEnabled(mode === 'visible' && !document.hidden)) paint(animation);
      }

      function setMode(next, focusChip) {
        mode = next;
        toggleMenu(false);
        if (mode !== 'visible') {
          clearToast();
          K.close();
        }
        updateControls();
        syncAnimation();
        save();
        place();
        if (focusChip) chip.focus({ preventScroll: true });
      }

      function onPanelChange() {
        const opened = !panel.hidden;
        dock.dataset.panelOpen = String(opened);
        launcher.setAttribute('aria-label', opened ? '关闭看山助手' : '打开看山助手');
        launcher.setAttribute('aria-expanded', String(opened));
        place();
      }

      function onInput(event) {
        const now = Date.now();
        if (event.type === 'pointermove' && now - lastInput < 200) return;
        lastInput = now;
        state.activity();
      }

      launcher.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !event.isPrimary || drag) return;
        suppressClick = false;
        const rect = dock.getBoundingClientRect();
        drag = { id: event.pointerId, originX: event.clientX, originY: event.clientY, startX: rect.left, startY: rect.top };
      }, { signal });

      function moveDrag(event) {
        const dx = event.clientX - drag.originX;
        const dy = event.clientY - drag.originY;
        if (!drag.moved && Math.hypot(dx, dy) < DRAG_DISTANCE) return;
        drag.moved = true;
        const { maxX, maxY } = bounds();
        drag.x = clamp(drag.startX + dx, EDGE, maxX);
        drag.y = clamp(drag.startY + dy, EDGE, maxY);
        dock.classList.add('is-dragging');
        place();
      }

      function finishDrag() {
        if (!drag) return;
        suppressClick = Boolean(drag.moved);
        if (drag.moved) {
          const { maxX, maxY } = bounds();
          position = { x: (drag.x - EDGE) / (maxX - EDGE || 1), y: (drag.y - EDGE) / (maxY - EDGE || 1) };
          save();
        }
        drag = null;
        dock.classList.remove('is-dragging');
        place();
      }

      const dragListeners = { signal, capture: true };
      window.addEventListener('pointermove', (event) => {
        if (drag?.id !== event.pointerId) return;
        if (event.pointerType === 'mouse' && !event.buttons) finishDrag();
        else moveDrag(event);
      }, dragListeners);
      window.addEventListener('pointerup', (event) => {
        if (drag?.id !== event.pointerId) return;
        moveDrag(event);
        finishDrag();
      }, dragListeners);
      window.addEventListener('pointercancel', (event) => {
        if (drag?.id === event.pointerId) finishDrag();
      }, dragListeners);
      window.addEventListener('blur', finishDrag, { signal });

      for (const type of ['pointerdown', 'pointermove', 'keydown']) {
        window.addEventListener(type, onInput, { signal, capture: true, passive: true });
      }
      window.addEventListener('resize', place, { signal });
      document.addEventListener('visibilitychange', syncAnimation, { signal });
      reducedMotion.addEventListener('change', () => paint(animation), { signal });
      document.addEventListener('pointerdown', (event) => {
        if (!event.composedPath().includes(dock)) toggleMenu(false);
      }, { signal });
      dock.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || menu.hidden) return;
        event.stopPropagation();
        toggleMenu(false, true);
      }, { signal });

      const observer = new ResizeObserver(place);
      observer.observe(panel);
      observer.observe(dock);

      function connectTaskEvents(prefix, key, label) {
        subscriptions.push(
          K.on(prefix + ':start', (event) => state.start(prefix + event[key])),
          K.on(prefix + ':stop', (event) => state.finish(prefix + event[key])),
          K.on(prefix + ':error', (event) => state.finish(prefix + event[key])),
          K.on(prefix + ':done', (event) => {
            if (state.finish(prefix + event[key]) && !muted && mode !== 'hidden') {
              K.push({ tag: label, title: label + '已完成', summary: '结果已就绪，可以查看。', whileOpen: true, transient: true });
            }
          })
        );
      }
      connectTaskEvents('skill', 'messageId', '看山任务');
      connectTaskEvents('workflow', 'runId', '工作流');
      subscriptions.push(K.on('open', onPanelChange), K.on('close', onPanelChange));

      function destroy() {
        controller.abort();
        state.destroy();
        observer.disconnect();
        subscriptions.forEach((unsubscribe) => unsubscribe());
      }

      updateControls();
      onPanelChange();
      state.setEnabled(mode === 'visible' && !document.hidden);

      return {
        restore() {
          setMode('visible');
        },
        activate(event) {
          if (signal.aborted) { K.open(); return; }
          if (suppressClick && event.detail !== 0) { suppressClick = false; return; }
          toggleMenu(false);
          state.play('greeting');
          K.toggle();
        },
        isActive() { return !signal.aborted; },
        canNotify() { return signal.aborted || (mode !== 'hidden' && !muted); },
        positionToast: placePopup,
        destroy
      };
    }
  };
})();
