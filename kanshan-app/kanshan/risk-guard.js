/* =====================================================================
 * 出海风险管家 · 上架前 / 发货前合规、清关、物流核查工具
 * 入口：/workbench.html#risk
 * 接口：POST /api/risk/check（Gemini 服务端联网检索，按次展示不存历史）
 *       GET/POST/PATCH/DELETE /api/risk/checklist（仅持久化用户核查清单）
 * ===================================================================== */
(function () {
  'use strict';

  const MARKETS = [
    { value: 'US', label: '美国 (US)' },
    { value: 'EU', label: '欧盟 (EU)' },
    { value: 'DE', label: '德国 (DE / EU)' },
    { value: 'UK', label: '英国 (UK)' },
    { value: 'JP', label: '日本 (JP)' },
    { value: 'SEA', label: '东南亚 (SEA)' },
    { value: 'OTHER', label: '其他国家或地区' }
  ];

  const PLATFORMS = [
    { value: 'TikTok Shop', label: 'TikTok Shop' },
    { value: 'Amazon', label: 'Amazon' },
    { value: 'Temu', label: 'Temu' },
    { value: 'SHEIN', label: 'SHEIN' },
    { value: 'Independent', label: '独立站 (DTC)' }
  ];

  const ATTRIBUTES = [
    { value: 'usb_powered', label: 'USB 供电 / 含电机' },
    { value: 'ac_plug', label: '插电 / 含电源适配器' },
    { value: 'lithium_battery', label: '含锂电池 / 充电宝' },
    { value: 'liquid_paste', label: '含液体 / 膏体 / 粉末' },
    { value: 'magnet', label: '含磁铁 / 强磁' },
    { value: 'food_pet_contact', label: '接触食品 / 饮水 / 宠物口腔' },
    { value: 'child_product', label: '12 岁以下儿童使用' },
    { value: 'none', label: '普货（无以上敏感属性）' }
  ];

  const EXAMPLES = [
    {
      id: 'ex-pet-fountain',
      label: 'USB 供电宠物饮水机 · TikTok Shop 美国站',
      data: {
        product: 'USB 供电宠物饮水机',
        market: 'US',
        marketCustom: '',
        platform: 'TikTok Shop',
        question: '准备在 TikTok Shop 美国站上架，核查平台准入与宣称限制、电器与饮水接触合规资料、美国清关关税及发货要求',
        origin: '中国大陆',
        material: 'ABS 塑料 + 304 不锈钢水盘 + 活性炭滤芯',
        audience: '宠物（猫/犬）',
        attributes: ['usb_powered', 'food_pet_contact'],
        shippingMethod: 'TikTok FBT / 美国海外仓'
      }
    },
    {
      id: 'ex-neck-fan',
      label: '含锂电池便携颈挂风扇 · Amazon 德国站',
      data: {
        product: '含锂电池便携颈挂风扇',
        market: 'DE',
        marketCustom: '',
        platform: 'Amazon',
        question: '核查欧盟 CE、德国 WEEE/LUCID 包装法、锂电池空运与 FBA 入仓限制以及清关申报要点',
        origin: '中国大陆',
        material: 'ABS 外壳 + 2000mAh 锂离子电池',
        audience: '成人日常使用',
        attributes: ['lithium_battery'],
        shippingMethod: '空派 / 海派头程入 FBA 仓'
      }
    },
    {
      id: 'ex-baby-tableware',
      label: '儿童硅胶餐具（待补材质/原产地）· TikTok Shop 美国站',
      data: {
        product: '儿童硅胶辅食餐具套装',
        market: 'US',
        marketCustom: '',
        platform: 'TikTok Shop',
        question: '准备在 TikTok Shop 美国站上架，核查儿童产品安全认证、平台类目准入和清关前必须补齐哪些资料',
        origin: '',
        material: '',
        audience: '6 个月–3 岁婴幼儿',
        attributes: ['child_product', 'food_pet_contact'],
        shippingMethod: ''
      }
    }
  ];

  const CHECKLIST_STATUS_LABELS = {
    pending: '待核查',
    contacted: '已联系',
    verified: '已核实'
  };

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function safeHref(url) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : '';
  }

  function formatTime(iso) {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date(iso)) + ' 北京时间';
    } catch {
      return String(iso).slice(0, 16);
    }
  }

  function statusClass(status) {
    if (status === '优先核查') return 'is-priority';
    if (status === '补资料') return 'is-missing';
    return 'is-unconfirmed';
  }

  function checklistStatusClass(status) {
    if (status === 'verified') return 'is-verified';
    if (status === 'contacted') return 'is-contacted';
    return 'is-pending';
  }

  function dimensionLabel(dim) {
    return {
      platform: '平台准入',
      compliance: '产品合规',
      customs: '关税清关',
      logistics: '物流履约'
    }[dim] || '合规核查';
  }

  function shouldAutoExpandExtras(form) {
    if (form.origin || form.material || form.audience || form.shippingMethod || form.attributes.length) return true;
    return /电|USB|电池|充|液|膏|磁|童|婴|宠|餐|水|税|清关|HS|海运|空运|FBA|FBT/i.test(
      (form.product || '') + ' ' + (form.question || '')
    );
  }

  function mount(host, helpers) {
    if (!host) return function () {};
    const toast = helpers && typeof helpers.toast === 'function' ? helpers.toast : function () {};

    const state = {
      form: {
        product: '',
        market: 'US',
        marketCustom: '',
        platform: 'TikTok Shop',
        question: '',
        origin: '',
        material: '',
        audience: '',
        attributes: [],
        shippingMethod: ''
      },
      extrasOpen: false,
      loading: false,
      error: null,
      result: null,
      activeDimension: 'all',
      checklist: [],
      checklistLoading: true,
      checklistError: null,
      checklistFilter: 'all',
      editingId: null,
      manualOpen: false,
      abortController: null
    };

    let destroyed = false;

    async function apiJson(url, options) {
      const res = await fetch(url, options);
      const payload = await res.json().catch(function () { return null; });
      if (!res.ok) {
        const message = (payload && payload.error && payload.error.message) || ('接口请求失败（HTTP ' + res.status + '）');
        const err = new Error(message);
        err.code = payload && payload.error && payload.error.code;
        err.status = res.status;
        err.retryable = payload && payload.error ? payload.error.retryable !== false : res.status >= 500;
        throw err;
      }
      return payload && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
    }

    async function loadChecklist() {
      state.checklistLoading = true;
      state.checklistError = null;
      renderChecklist();
      try {
        const list = await apiJson('/api/risk/checklist', { method: 'GET' });
        if (destroyed) return;
        state.checklist = Array.isArray(list) ? list : [];
      } catch (err) {
        if (destroyed) return;
        state.checklistError = err.message || '读取核查清单失败';
      } finally {
        if (!destroyed) {
          state.checklistLoading = false;
          renderChecklist();
          syncAddedButtons();
        }
      }
    }

    function readFormFromDom() {
      const formEl = host.querySelector('#rg-query-form');
      if (!formEl) return;
      state.form.product = (formEl.elements.product.value || '').trim();
      state.form.market = formEl.elements.market.value || 'US';
      state.form.marketCustom = formEl.elements.marketCustom ? (formEl.elements.marketCustom.value || '').trim() : '';
      state.form.platform = formEl.elements.platform.value || 'TikTok Shop';
      state.form.question = (formEl.elements.question.value || '').trim();
      state.form.origin = formEl.elements.origin ? (formEl.elements.origin.value || '').trim() : '';
      state.form.material = formEl.elements.material ? (formEl.elements.material.value || '').trim() : '';
      state.form.audience = formEl.elements.audience ? (formEl.elements.audience.value || '').trim() : '';
      state.form.shippingMethod = formEl.elements.shippingMethod ? (formEl.elements.shippingMethod.value || '').trim() : '';
      const checkedAttrs = [];
      formEl.querySelectorAll('input[name="attributes"]:checked').forEach(function (el) {
        checkedAttrs.push(el.value);
      });
      state.form.attributes = checkedAttrs;
    }

    function applyFormToDom() {
      const formEl = host.querySelector('#rg-query-form');
      if (!formEl) return;
      formEl.elements.product.value = state.form.product;
      formEl.elements.market.value = state.form.market;
      if (formEl.elements.marketCustom) {
        formEl.elements.marketCustom.value = state.form.marketCustom;
        const wrap = host.querySelector('#rg-custom-market-wrap');
        if (wrap) wrap.hidden = state.form.market !== 'OTHER';
      }
      formEl.elements.platform.value = state.form.platform;
      formEl.elements.question.value = state.form.question;
      if (formEl.elements.origin) formEl.elements.origin.value = state.form.origin;
      if (formEl.elements.material) formEl.elements.material.value = state.form.material;
      if (formEl.elements.audience) formEl.elements.audience.value = state.form.audience;
      if (formEl.elements.shippingMethod) formEl.elements.shippingMethod.value = state.form.shippingMethod;
      formEl.querySelectorAll('input[name="attributes"]').forEach(function (el) {
        el.checked = state.form.attributes.indexOf(el.value) >= 0;
      });
      updateExtrasVisibility();
    }

    function updateExtrasVisibility() {
      const panel = host.querySelector('#rg-extras-panel');
      const toggle = host.querySelector('#rg-extras-toggle');
      if (panel) panel.hidden = !state.extrasOpen;
      if (toggle) {
        toggle.setAttribute('aria-expanded', state.extrasOpen ? 'true' : 'false');
        const filledCount = [
          state.form.origin,
          state.form.material,
          state.form.audience,
          state.form.shippingMethod,
          state.form.attributes.length ? '1' : ''
        ].filter(Boolean).length;
        toggle.textContent = (state.extrasOpen ? '收起补充字段' : '展开补充字段（原产地 / 材质 / 带电 / 发货方式）') +
          (filledCount ? ' · 已填 ' + filledCount + ' 项' : '');
      }
    }

    async function runRiskQuery() {
      readFormFromDom();
      if (!state.form.product) {
        state.error = { message: '请先填写商品名称或品类，再发起联网核查。', retryable: false };
        renderResults();
        const prodInput = host.querySelector('#rg-product');
        if (prodInput) prodInput.focus();
        return;
      }

      if (state.abortController) {
        try { state.abortController.abort(); } catch {}
      }
      const controller = new AbortController();
      state.abortController = controller;
      state.loading = true;
      state.error = null;
      renderFormBusy();
      renderResults();

      try {
        const data = await apiJson('/api/risk/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product: state.form.product,
            market: state.form.market,
            marketCustom: state.form.marketCustom,
            platform: state.form.platform,
            question: state.form.question,
            origin: state.form.origin,
            material: state.form.material,
            audience: state.form.audience,
            attributes: state.form.attributes,
            shippingMethod: state.form.shippingMethod,
            scopes: ['platform', 'compliance', 'customs', 'logistics']
          }),
          signal: controller.signal
        });
        if (destroyed) return;
        state.result = data;
        state.activeDimension = 'all';
        state.error = null;
      } catch (err) {
        if (destroyed) return;
        if (err && err.name === 'AbortError') {
          state.error = { message: '已取消本次联网查询，表单输入已保留。', retryable: true };
        } else {
          state.error = {
            message: (err && err.message) || '联网核查失败，请稍后重试。',
            code: err && err.code,
            retryable: err ? err.retryable !== false : true
          };
        }
      } finally {
        if (!destroyed) {
          state.loading = false;
          if (state.abortController === controller) state.abortController = null;
          renderFormBusy();
          renderResults();
        }
      }
    }

    function renderFormBusy() {
      const submitBtn = host.querySelector('#rg-submit-btn');
      const cancelBtn = host.querySelector('#rg-cancel-btn');
      if (submitBtn) {
        submitBtn.disabled = state.loading;
        submitBtn.textContent = state.loading ? '正在联网核查…' : '发起联网核查';
      }
      if (cancelBtn) {
        cancelBtn.hidden = !state.loading;
      }
    }

    function isInChecklist(sourceKey) {
      if (!sourceKey) return false;
      return state.checklist.some(function (item) { return item.sourceKey === sourceKey; });
    }

    function makeSourceKey(dim, id, title) {
      const echo = state.result && state.result.queryEcho;
      return [
        echo ? echo.product : state.form.product,
        echo ? echo.market : state.form.market,
        echo ? echo.platform : state.form.platform,
        dim,
        id || title
      ].join('|').slice(0, 150);
    }

    function resolveSources(indices) {
      if (!state.result || !Array.isArray(state.result.sources) || !Array.isArray(indices)) return [];
      return indices
        .map(function (idx) { return state.result.sources[idx]; })
        .filter(Boolean);
    }

    function renderInlineSources(indices) {
      const list = resolveSources(indices);
      if (!list.length) {
        return '<span class="rg-muted-note">来源：待确认（未匹配到直接原文链接）</span>';
      }
      return '<div class="rg-inline-sources">' + list.map(function (src) {
        const href = safeHref(src.url);
        if (!href) return '';
        return '<a class="rg-source-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' +
          esc(src.authority || src.title) +
          (src.date && src.date !== '以原文页面为准' ? ' · ' + esc(src.date) : '') +
          ' ↗</a>';
      }).join('') + '</div>';
    }

    function renderAddButton(payload) {
      const added = isInChecklist(payload.sourceKey);
      return '<button type="button" class="wb-button wb-button-sm ' +
        (added ? 'wb-button-ghost rg-added-btn' : 'wb-button-secondary rg-add-btn') + '" ' +
        'data-rg-add="1" data-source-key="' + esc(payload.sourceKey) + '" ' +
        'data-title="' + esc(payload.title) + '" ' +
        'data-priority-tag="' + esc(payload.priorityTag) + '" ' +
        'data-rule-type="' + esc(payload.ruleType) + '" ' +
        'data-dimension="' + esc(payload.dimension) + '" ' +
        'data-finding="' + esc(payload.finding) + '" ' +
        'data-next-step="' + esc(payload.nextStep) + '" ' +
        'data-owner="' + esc(payload.owner) + '" ' +
        'data-doc="' + esc(payload.requiredDoc) + '" ' +
        'data-source-indices="' + esc((payload.sourceIndices || []).join(',')) + '"' +
        (added ? ' disabled' : '') + '>' +
        (added ? '已在核查清单' : '加入核查清单') + '</button>';
    }

    function syncAddedButtons() {
      host.querySelectorAll('[data-rg-add="1"]').forEach(function (btn) {
        const key = btn.getAttribute('data-source-key') || '';
        const added = isInChecklist(key);
        btn.disabled = added;
        btn.textContent = added ? '已在核查清单' : '加入核查清单';
        btn.classList.toggle('wb-button-ghost', added);
        btn.classList.toggle('rg-added-btn', added);
        btn.classList.toggle('wb-button-secondary', !added);
        btn.classList.toggle('rg-add-btn', !added);
      });
    }

    async function handleAddChecklist(btn) {
      const echo = (state.result && state.result.queryEcho) || {};
      const indices = (btn.getAttribute('data-source-indices') || '')
        .split(',')
        .map(function (s) { return Number(s); })
        .filter(function (n) { return Number.isInteger(n) && n >= 0; });
      const sources = resolveSources(indices).map(function (s) {
        return { title: s.title, authority: s.authority, url: s.url, ruleType: s.ruleType };
      });
      const body = {
        sourceKey: btn.getAttribute('data-source-key') || '',
        title: btn.getAttribute('data-title') || '',
        priorityTag: btn.getAttribute('data-priority-tag') || '优先核查',
        ruleType: btn.getAttribute('data-rule-type') || '法规',
        dimension: btn.getAttribute('data-dimension') || 'compliance',
        product: echo.product || state.form.product,
        marketLabel: echo.marketLabel || state.form.market,
        platformLabel: echo.platformLabel || state.form.platform,
        finding: btn.getAttribute('data-finding') || '',
        nextStep: btn.getAttribute('data-next-step') || '',
        owner: btn.getAttribute('data-owner') || '供应商 / 货代',
        requiredDoc: btn.getAttribute('data-doc') || '',
        sources: sources
      };
      btn.disabled = true;
      btn.textContent = '加入中…';
      try {
        const created = await apiJson('/api/risk/checklist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (destroyed) return;
        state.checklist.unshift(created);
        state.editingId = created.id;
        renderChecklist();
        syncAddedButtons();
        toast('已加入核查清单，可补充确认人和所需文件', 'success');
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '加入核查清单';
        toast((err && err.message) || '加入清单失败', 'error');
      }
    }

    function renderResults() {
      const container = host.querySelector('#rg-result-area');
      if (!container) return;

      if (state.loading) {
        container.innerHTML =
          '<section class="wb-card rg-loading-card" aria-live="polite">' +
            '<div class="rg-loading-head">' +
              '<strong>正在实时联网检索官方规则、法规与海关文件…</strong>' +
              '<span>围绕平台准入、产品合规、关税清关和物流履约 4 项逐一核对，约需 8–20 秒</span>' +
            '</div>' +
            '<div class="rg-skeleton-grid">' +
              '<div class="wb-skeleton rg-skeleton-box"></div>' +
              '<div class="wb-skeleton rg-skeleton-box"></div>' +
              '<div class="wb-skeleton rg-skeleton-box"></div>' +
            '</div>' +
          '</section>';
        return;
      }

      if (state.error) {
        container.innerHTML =
          '<section class="wb-card rg-error-card" role="alert">' +
            '<div class="rg-error-copy">' +
              '<strong>本次联网核查未能完成</strong>' +
              '<p>' + esc(state.error.message) + '</p>' +
              '<small>你填写的商品和补充条件均已完整保留，页面不使用演示样本替代真实联网结论。</small>' +
            '</div>' +
            '<div class="rg-error-actions">' +
              '<button type="button" class="wb-button wb-button-primary" data-rg-retry="1">重新发起联网核查</button>' +
            '</div>' +
          '</section>';
        return;
      }

      if (!state.result) {
        container.innerHTML =
          '<section class="wb-card rg-empty-card">' +
            '<h3>填写商品、目标市场与销售平台，开始上架前 / 发货前核查</h3>' +
            '<p>提交后会通过服务端 Gemini 联网检索 CPSC、CBP、USITC、欧盟 Access2Markets 及对应平台卖家中心等官方公开文件。结果按次展示，仅把你主动点击「加入核查清单」的任务持久化保存。</p>' +
            '<div class="rg-empty-steps">' +
              '<div><strong>1. 平台准入</strong><span>禁限售、类目审批、详情页与宣称红线</span></div>' +
              '<div><strong>2. 产品合规</strong><span>检测报告、标签认证、召回与供应商索要清单</span></div>' +
              '<div><strong>3. 关税清关</strong><span>归类方向、待补资料与有据可查的税率条件</span></div>' +
              '<div><strong>4. 物流履约</strong><span>带电/液体/磁性承运限制及平台发货退货规范</span></div>' +
            '</div>' +
          '</section>';
        return;
      }

      const data = state.result;
      const echo = data.queryEcho || {};
      const dim = state.activeDimension;
      const topCards = Array.isArray(data.topChecks) ? data.topChecks.slice(0, 3) : [];
      const sources = Array.isArray(data.sources) ? data.sources : [];
      const missingInfo = Array.isArray(data.missingInfo) ? data.missingInfo : [];

      let html = '';

      // Result meta bar
      html += '<div class="rg-result-meta">' +
        '<span>核查对象：<strong>' + esc(echo.product) + '</strong></span>' +
        '<span aria-hidden="true">·</span>' +
        '<span>' + esc(echo.marketLabel) + '</span>' +
        '<span aria-hidden="true">·</span>' +
        '<span>' + esc(echo.platformLabel) + '</span>' +
        '<span aria-hidden="true">·</span>' +
        '<span class="rg-tabular">' + esc(formatTime(data.checkedAt)) + '</span>' +
        '<span aria-hidden="true">·</span>' +
        '<span class="rg-evidence-state is-' + esc(data.evidenceStatus || 'grounded') + '">' +
          (data.evidenceStatus === 'no_sources' ? '未检索到可核验官方链接' :
            data.evidenceStatus === 'limited_sources' ? '来源有限（' + sources.length + ' 条）' :
              '已联网核验（' + sources.length + ' 条来源）') +
        '</span>' +
      '</div>';

      // Evidence warning when no_sources or limited_sources
      if (data.evidenceStatus === 'no_sources' || data.evidenceStatus === 'limited_sources') {
        html += '<div class="rg-banner ' + (data.evidenceStatus === 'no_sources' ? 'is-warn' : 'is-info') + '">' +
          '<div><strong>' + (data.evidenceStatus === 'no_sources' ? '查不到可直接引用的官方来源' : '本次检索覆盖来源有限') + '</strong>' +
          '<p>' + esc(data.evidenceNote) + '</p></div>' +
          '<button type="button" class="wb-button wb-button-secondary wb-button-sm" data-rg-retry="1">调整条件重查</button>' +
        '</div>';
      }

      // Missing key info banner
      if (missingInfo.length) {
        html += '<section class="wb-card rg-missing-panel">' +
          '<div class="rg-missing-head">' +
            '<div><strong>以下商品信息未填写，影响归类与合规判定（建议补齐后重查）</strong>' +
            '<span>缺省项均已标为「补资料」或「待确认」，系统不会替你猜测原产地、材质或税率。</span></div>' +
            '<button type="button" class="wb-button wb-button-secondary wb-button-sm" data-rg-open-missing="' + esc(missingInfo[0].field) + '">去补充字段</button>' +
          '</div>' +
          '<ul class="rg-missing-list">' + missingInfo.map(function (m) {
            return '<li><strong>' + esc(m.label) + '</strong><span>' + esc(m.whyNeeded) + '</span></li>';
          }).join('') + '</ul>' +
        '</section>';
      }

      // First screen: 「先核对这几件事」 (up to 3 cards)
      html += '<section class="rg-top-section" aria-labelledby="rg-top-heading">' +
        '<div class="rg-section-head">' +
          '<div><h2 id="rg-top-heading">先核对这几件事</h2><p>按上架前与发货前的紧迫程度筛出最多 3 项核心风险或资料缺口</p></div>' +
          '<span class="rg-section-meta rg-tabular">共 ' + topCards.length + ' 项 · 按次实时生成</span>' +
        '</div>';

      if (topCards.length) {
        html += '<div class="rg-top-grid">' + topCards.map(function (card) {
          const sourceKey = makeSourceKey(card.dimension, card.id, card.title);
          return '<article class="wb-card rg-priority-card">' +
            '<div class="rg-card-kicker">' +
              '<span class="rg-status-text ' + statusClass(card.status) + '">' + esc(card.status) + '</span>' +
              '<span aria-hidden="true">·</span>' +
              '<span>' + esc(card.ruleType) + '</span>' +
              '<span aria-hidden="true">·</span>' +
              '<span>' + esc(dimensionLabel(card.dimension)) + '</span>' +
            '</div>' +
            '<h3>' + esc(card.title) + '</h3>' +
            '<dl class="rg-card-dl">' +
              '<div><dt>风险 / 缺口</dt><dd>' + esc(card.finding) + '</dd></div>' +
              '<div><dt>为什么适用</dt><dd>' + esc(card.whyApplies) + '</dd></div>' +
              '<div><dt>下一步</dt><dd>' + esc(card.nextStep) + '</dd></div>' +
            '</dl>' +
            renderInlineSources(card.sourceIndices) +
            '<div class="rg-card-foot">' +
              '<span class="rg-owner-hint">确认方：' + esc(card.suggestedOwner) + '</span>' +
              renderAddButton({
                sourceKey: sourceKey,
                title: card.title,
                priorityTag: card.status,
                ruleType: card.ruleType,
                dimension: card.dimension,
                finding: card.finding,
                nextStep: card.nextStep,
                owner: card.suggestedOwner,
                requiredDoc: card.suggestedDoc,
                sourceIndices: card.sourceIndices
              }) +
            '</div>' +
          '</article>';
        }).join('') + '</div>';
      } else {
        html += '<div class="wb-card rg-empty-sub">本次未生成重点卡片，请查看下方 4 个维度的逐项核查明细。</div>';
      }
      html += '</section>';

      // Dimension Filter Bar
      const tabs = [
        { id: 'all', label: '全部 4 项核查' },
        { id: 'platform', label: '1. 平台准入' },
        { id: 'compliance', label: '2. 产品合规与资料' },
        { id: 'customs', label: '3. 关税与清关' },
        { id: 'logistics', label: '4. 物流与履约' }
      ];
      html += '<div class="rg-dim-bar" role="tablist" aria-label="核查维度筛选">' +
        tabs.map(function (t) {
          return '<button type="button" role="tab" aria-selected="' + (dim === t.id ? 'true' : 'false') + '" ' +
            'class="rg-dim-tab' + (dim === t.id ? ' is-active' : '') + '" data-rg-dim="' + t.id + '">' + esc(t.label) + '</button>';
        }).join('') +
      '</div>';

      const sec = data.sections || {};

      // 1. Platform
      if (dim === 'all' || dim === 'platform') {
        html += renderStandardSection('platform', '1. 平台准入与上架规则', sec.platform);
      }
      // 2. Compliance
      if (dim === 'all' || dim === 'compliance') {
        html += renderComplianceSection(sec.compliance);
      }
      // 3. Customs
      if (dim === 'all' || dim === 'customs') {
        html += renderCustomsSection(sec.customs);
      }
      // 4. Logistics
      if (dim === 'all' || dim === 'logistics') {
        html += renderStandardSection('logistics', '4. 物流与履约要求', sec.logistics);
      }

      // Sources Table
      html += '<section class="wb-card rg-detail-section" id="rg-sources-section">' +
        '<div class="rg-detail-head">' +
          '<div><h3>官方与公开来源证据（' + sources.length + ' 条）</h3>' +
          '<p>逐条标明规则类型（平台规则 / 法规 / 承运商要求）、适用市场及更新或生效日期，请点击原文核对最终条文</p></div>' +
        '</div>';

      if (sources.length) {
        html += '<div class="rg-table-wrap"><table class="rg-table"><thead><tr>' +
          '<th>来源与原文链接</th><th>规则类型</th><th>适用市场</th><th>更新 / 生效日期</th>' +
          '</tr></thead><tbody>' +
          sources.map(function (src, idx) {
            const href = safeHref(src.url);
            return '<tr>' +
              '<td><div class="rg-src-cell">' +
                '<span class="rg-src-idx rg-tabular">[' + (idx + 1) + ']</span>' +
                '<div>' +
                  (href
                    ? '<a class="rg-src-title" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(src.title) + ' ↗</a>'
                    : '<span class="rg-src-title">' + esc(src.title) + '</span>') +
                  '<div class="rg-src-sub">' + esc(src.authority) + '</div>' +
                '</div>' +
              '</div></td>' +
              '<td class="rg-nowrap">' + esc(src.ruleType) + '</td>' +
              '<td class="rg-nowrap">' + esc(src.market) + '</td>' +
              '<td class="rg-nowrap rg-tabular">' + esc(src.date || '以原文页面为准') + '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>';
      } else {
        html += '<div class="rg-empty-sub">本次检索未返回可核验的官方来源 URL。建议补充商品英文关键词、材质或品牌型号后重新查询，或直接前往 CPSC / CBP / USITC / Access2Markets / 平台卖家中心核实。</div>';
      }

      if (Array.isArray(data.searchQueries) && data.searchQueries.length) {
        html += '<details class="rg-expand-box"><summary>查看本次联网使用的检索词（' + data.searchQueries.length + ' 条）</summary>' +
          '<ul class="rg-query-list">' + data.searchQueries.map(function (q) {
            return '<li>' + esc(q) + '</li>';
          }).join('') + '</ul></details>';
      }

      html += '</section>';

      container.innerHTML = html;
      syncAddedButtons();
    }

    function renderStandardSection(dimKey, heading, section) {
      const items = (section && Array.isArray(section.items)) ? section.items : [];
      let html = '<section class="wb-card rg-detail-section">' +
        '<div class="rg-detail-head">' +
          '<div><h3>' + esc(heading) + '</h3><p>' + esc((section && section.summary) || '') + '</p></div>' +
          '<span class="rg-section-meta rg-tabular">' + items.length + ' 项</span>' +
        '</div>';
      if (!items.length) {
        html += '<div class="rg-empty-sub">暂无明确条文，当前状态：待确认。</div></section>';
        return html;
      }
      html += '<div class="rg-table-wrap"><table class="rg-table"><thead><tr>' +
        '<th>核查项与状态</th><th>核心要求与适用原因</th><th>下一步动作</th><th>操作</th>' +
        '</tr></thead><tbody>' +
        items.map(function (item) {
          const sourceKey = makeSourceKey(dimKey, item.id, item.topic);
          return '<tr>' +
            '<td class="rg-col-topic">' +
              '<div class="rg-topic-name">' + esc(item.topic) + '</div>' +
              '<div class="rg-cell-meta"><span class="rg-status-text ' + statusClass(item.status) + '">' + esc(item.status) + '</span>' +
              ' · <span>' + esc(item.ruleType) + '</span></div>' +
            '</td>' +
            '<td>' +
              '<div class="rg-cell-main">' + esc(item.requirement) + '</div>' +
              (item.whyApplies ? '<div class="rg-cell-sub">适用：' + esc(item.whyApplies) + '</div>' : '') +
              renderInlineSources(item.sourceIndices) +
              (item.detail ? '<details class="rg-inline-detail"><summary>展开说明</summary><p>' + esc(item.detail) + '</p></details>' : '') +
            '</td>' +
            '<td class="rg-col-step">' +
              '<div class="rg-cell-main">' + esc(item.nextStep || '按官方规则逐项复核') + '</div>' +
              '<div class="rg-cell-sub">找谁：' + esc(item.suggestedOwner) + '</div>' +
            '</td>' +
            '<td class="rg-col-act">' +
              renderAddButton({
                sourceKey: sourceKey,
                title: item.topic,
                priorityTag: item.status,
                ruleType: item.ruleType,
                dimension: dimKey,
                finding: item.requirement,
                nextStep: item.nextStep,
                owner: item.suggestedOwner,
                requiredDoc: item.suggestedDoc,
                sourceIndices: item.sourceIndices
              }) +
            '</td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div></section>';
      return html;
    }

    function renderComplianceSection(section) {
      const items = (section && Array.isArray(section.items)) ? section.items : [];
      let html = '<section class="wb-card rg-detail-section">' +
        '<div class="rg-detail-head">' +
          '<div><h3>2. 产品合规与供应商资料清单</h3><p>' + esc((section && section.summary) || '') + '</p></div>' +
          '<span class="rg-section-meta rg-tabular">' + items.length + ' 项</span>' +
        '</div>';
      if (!items.length) {
        html += '<div class="rg-empty-sub">暂无明确合规条目，当前状态：待确认。</div></section>';
        return html;
      }
      html += '<div class="rg-table-wrap"><table class="rg-table"><thead><tr>' +
        '<th>合规项与状态</th><th>法规要求与适用原因</th><th>向供应商索取资料</th><th>操作</th>' +
        '</tr></thead><tbody>' +
        items.map(function (item) {
          const sourceKey = makeSourceKey('compliance', item.id, item.topic);
          return '<tr>' +
            '<td class="rg-col-topic">' +
              '<div class="rg-topic-name">' + esc(item.topic) + '</div>' +
              '<div class="rg-cell-meta"><span class="rg-status-text ' + statusClass(item.status) + '">' + esc(item.status) + '</span>' +
              ' · <span>' + esc(item.ruleType) + '</span></div>' +
            '</td>' +
            '<td>' +
              '<div class="rg-cell-main">' + esc(item.requirement) + '</div>' +
              (item.whyApplies ? '<div class="rg-cell-sub">适用：' + esc(item.whyApplies) + '</div>' : '') +
              renderInlineSources(item.sourceIndices) +
              (item.detail ? '<details class="rg-inline-detail"><summary>展开说明</summary><p>' + esc(item.detail) + '</p></details>' : '') +
            '</td>' +
            '<td class="rg-col-supplier">' +
              '<div class="rg-cell-main">' + esc(item.askSupplier) + '</div>' +
              (item.nextStep ? '<div class="rg-cell-sub">下一步：' + esc(item.nextStep) + '</div>' : '') +
            '</td>' +
            '<td class="rg-col-act">' +
              renderAddButton({
                sourceKey: sourceKey,
                title: item.topic,
                priorityTag: item.status,
                ruleType: item.ruleType,
                dimension: 'compliance',
                finding: item.requirement,
                nextStep: item.nextStep || item.askSupplier,
                owner: item.suggestedOwner || '供应商 / 工厂',
                requiredDoc: item.suggestedDoc || item.askSupplier,
                sourceIndices: item.sourceIndices
              }) +
            '</td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div></section>';
      return html;
    }

    function renderCustomsSection(section) {
      const missing = (section && Array.isArray(section.missingForClassification)) ? section.missingForClassification : [];
      const rows = (section && Array.isArray(section.classification)) ? section.classification : [];
      let html = '<section class="wb-card rg-detail-section">' +
        '<div class="rg-detail-head">' +
          '<div><h3>3. 关税与清关核查</h3><p>' + esc((section && section.summary) || '') + '</p></div>' +
          '<span class="rg-section-meta rg-tabular">' + rows.length + ' 项</span>' +
        '</div>';

      if (missing.length) {
        html += '<div class="rg-customs-missing">' +
          '<strong>归类前待补资料：</strong>' +
          '<span>' + esc(missing.join('、')) + '（缺少这些参数时，不猜测最终 10 位税则号或具体税率）</span>' +
        '</div>';
      }

      if (!rows.length) {
        html += '<div class="rg-empty-sub">当前缺少足够商品参数或官方税则来源，清关归类与税率均为「待确认」。</div></section>';
        return html;
      }

      html += '<div class="rg-table-wrap"><table class="rg-table"><thead><tr>' +
        '<th>分类线索与状态</th><th>税率与适用条件</th><th>清关申报要求</th><th>操作</th>' +
        '</tr></thead><tbody>' +
        rows.map(function (item) {
          const sourceKey = makeSourceKey('customs', item.id, item.hsHint);
          return '<tr>' +
            '<td class="rg-col-topic">' +
              '<div class="rg-topic-name rg-tabular">' + esc(item.hsHint) + '</div>' +
              '<div class="rg-cell-meta"><span class="rg-status-text ' + statusClass(item.status) + '">' + esc(item.status) + '</span>' +
              ' · <span>' + esc(item.ruleType) + '</span></div>' +
            '</td>' +
            '<td>' +
              '<div class="rg-cell-main rg-tabular"><strong>税率：</strong>' + esc(item.dutyRate) + '</div>' +
              '<div class="rg-cell-sub">条件：' + esc(item.conditions) + '</div>' +
              renderInlineSources(item.sourceIndices) +
              (item.detail ? '<details class="rg-inline-detail"><summary>展开清关细节</summary><p>' + esc(item.detail) + '</p></details>' : '') +
            '</td>' +
            '<td class="rg-col-step">' +
              '<div class="rg-cell-main">' + esc(item.declarationRequirements) + '</div>' +
              (item.nextStep ? '<div class="rg-cell-sub">下一步：' + esc(item.nextStep) + '</div>' : '') +
            '</td>' +
            '<td class="rg-col-act">' +
              renderAddButton({
                sourceKey: sourceKey,
                title: '清关归类与申报：' + item.hsHint,
                priorityTag: item.status,
                ruleType: item.ruleType,
                dimension: 'customs',
                finding: '税率：' + item.dutyRate + '；' + item.conditions,
                nextStep: item.nextStep || item.declarationRequirements,
                owner: item.suggestedOwner || '清关行 / 货代',
                requiredDoc: item.suggestedDoc || '商业发票、装箱单与材质成分说明',
                sourceIndices: item.sourceIndices
              }) +
            '</td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div></section>';
      return html;
    }

    function renderChecklist() {
      const aside = host.querySelector('#rg-checklist-panel');
      if (!aside) return;

      const counts = { all: state.checklist.length, pending: 0, contacted: 0, verified: 0 };
      state.checklist.forEach(function (item) {
        if (counts[item.status] !== undefined) counts[item.status] += 1;
      });

      const visible = state.checklist.filter(function (item) {
        return state.checklistFilter === 'all' || item.status === state.checklistFilter;
      });

      let html =
        '<div class="rg-checklist-head">' +
          '<div>' +
            '<h2>我的核查清单</h2>' +
            '<p class="rg-tabular">待核查 ' + counts.pending + ' · 已联系 ' + counts.contacted + ' · 已核实 ' + counts.verified + '</p>' +
          '</div>' +
          '<button type="button" class="wb-button wb-button-secondary wb-button-sm" data-rg-toggle-manual="1">' +
            (state.manualOpen ? '取消新增' : '+ 手动新增') +
          '</button>' +
        '</div>';

      if (state.manualOpen) {
        html +=
          '<form class="rg-manual-form" id="rg-manual-form">' +
            '<label>核查项标题<input class="wb-input" name="title" required maxlength="120" placeholder="例如：确认水泵 UL/FCC 认证报告编号"></label>' +
            '<div class="rg-manual-row">' +
              '<label>找谁确认<input class="wb-input" name="owner" maxlength="60" placeholder="供应商 / 货代 / 清关行"></label>' +
              '<label>要拿哪份文件<input class="wb-input" name="requiredDoc" maxlength="120" placeholder="测试报告 / 标签样稿"></label>' +
            '</div>' +
            '<label>备注<textarea class="wb-textarea" name="notes" rows="2" maxlength="800" placeholder="记录确认要点或供应商回复"></textarea></label>' +
            '<div class="rg-manual-actions">' +
              '<button type="submit" class="wb-button wb-button-primary wb-button-sm">保存到清单</button>' +
            '</div>' +
          '</form>';
      }

      html += '<div class="rg-checklist-filters" role="tablist" aria-label="核查清单状态筛选">' +
        [
          { id: 'all', label: '全部 (' + counts.all + ')' },
          { id: 'pending', label: '待核查 (' + counts.pending + ')' },
          { id: 'contacted', label: '已联系 (' + counts.contacted + ')' },
          { id: 'verified', label: '已核实 (' + counts.verified + ')' }
        ].map(function (f) {
          return '<button type="button" role="tab" aria-selected="' + (state.checklistFilter === f.id ? 'true' : 'false') + '" ' +
            'class="rg-filter-btn' + (state.checklistFilter === f.id ? ' is-active' : '') + '" data-rg-chk-filter="' + f.id + '">' +
            esc(f.label) + '</button>';
        }).join('') +
      '</div>';

      if (state.checklistLoading) {
        html += '<div class="rg-empty-sub">正在读取已保存的核查清单…</div>';
      } else if (state.checklistError) {
        html += '<div class="rg-empty-sub">' + esc(state.checklistError) +
          ' <button type="button" class="wb-link-button" data-rg-reload-chk="1">重试</button></div>';
      } else if (!visible.length) {
        html += '<div class="rg-empty-sub">' +
          (state.checklist.length
            ? '当前状态下没有核查项，可切换「全部」查看。'
            : '还没有加入核查项。点击左侧任意风险发现旁的「加入核查清单」，记录确认人、所需文件与供应商回复，刷新页面后仍会保留。') +
        '</div>';
      } else {
        html += '<div class="rg-checklist-items">' + visible.map(function (item) {
          const isEditing = state.editingId === item.id;
          const isDone = item.status === 'verified';
          const ctx = [item.product, item.marketLabel, item.platformLabel, item.ruleType].filter(Boolean).join(' · ');
          const evUrl = safeHref(item.evidenceUrl);

          let card = '<article class="rg-chk-item' + (isDone ? ' is-done' : '') + '" data-chk-id="' + esc(item.id) + '">' +
            '<div class="rg-chk-top">' +
              '<div class="rg-chk-meta">' +
                '<span class="rg-chk-status ' + checklistStatusClass(item.status) + '">' + esc(CHECKLIST_STATUS_LABELS[item.status] || '待核查') + '</span>' +
                (ctx ? '<span> · ' + esc(ctx) + '</span>' : '') +
              '</div>' +
              '<div class="rg-chk-quick">' +
                (isDone
                  ? '<button type="button" class="wb-link-button" data-rg-reopen="' + esc(item.id) + '">重新打开</button>'
                  : '<button type="button" class="wb-link-button" data-rg-complete="' + esc(item.id) + '">标记已核实</button>') +
                '<button type="button" class="wb-link-button" data-rg-edit="' + esc(item.id) + '">' + (isEditing ? '收起' : '编辑/补证据') + '</button>' +
              '</div>' +
            '</div>' +
            '<h3 class="rg-chk-title">' + esc(item.title) + '</h3>' +
            '<div class="rg-chk-kv">' +
              '<div><span>找谁确认：</span><strong>' + esc(item.owner || '未指定') + '</strong></div>' +
              '<div><span>要拿文件：</span><strong>' + esc(item.requiredDoc || '待填写') + '</strong></div>' +
            '</div>' +
            (item.notes ? '<p class="rg-chk-note">备注 / 回复：' + esc(item.notes) + '</p>' : '') +
            (item.evidenceNote || evUrl
              ? '<div class="rg-chk-evidence"><span>核实证据：</span>' +
                  (item.evidenceNote ? esc(item.evidenceNote) + ' ' : '') +
                  (evUrl ? '<a href="' + esc(evUrl) + '" target="_blank" rel="noopener noreferrer">查看证据链接 ↗</a>' : '') +
                '</div>'
              : '');

          if (isEditing) {
            card += '<form class="rg-chk-edit-form" data-rg-save-form="' + esc(item.id) + '">' +
              '<div class="rg-edit-grid">' +
                '<label>状态<select class="wb-select" name="status">' +
                  '<option value="pending"' + (item.status === 'pending' ? ' selected' : '') + '>待核查</option>' +
                  '<option value="contacted"' + (item.status === 'contacted' ? ' selected' : '') + '>已联系</option>' +
                  '<option value="verified"' + (item.status === 'verified' ? ' selected' : '') + '>已核实</option>' +
                '</select></label>' +
                '<label>找谁确认<input class="wb-input" name="owner" maxlength="60" value="' + esc(item.owner || '') + '" placeholder="如：深圳水泵工厂李经理"></label>' +
              '</div>' +
              '<label>要拿哪份文件<input class="wb-input" name="requiredDoc" maxlength="120" value="' + esc(item.requiredDoc || '') + '" placeholder="如：UL 1081 / FCC sDoC 报告与包装英文标签"></label>' +
              '<label>备注与供应商回复<textarea class="wb-textarea" name="notes" rows="2" maxlength="800" placeholder="记录已沟通时间、对方回复、缺口说明">' + esc(item.notes || '') + '</textarea></label>' +
              '<label>补充证据说明<input class="wb-input" name="evidenceNote" maxlength="400" value="' + esc(item.evidenceNote || '') + '" placeholder="如：已收到测试报告编号 #2026-8841，有效期至 2027-11"></label>' +
              '<label>证据链接（可选 https://）<input class="wb-input" name="evidenceUrl" maxlength="300" value="' + esc(item.evidenceUrl || '') + '" placeholder="https://..."></label>' +
              '<div class="rg-edit-actions">' +
                '<button type="submit" class="wb-button wb-button-primary wb-button-sm">保存核查记录</button>' +
                '<button type="button" class="wb-button wb-button-danger wb-button-sm" data-rg-delete="' + esc(item.id) + '">移除</button>' +
              '</div>' +
            '</form>';
          }

          const logs = Array.isArray(item.logs) ? item.logs : [];
          const refs = Array.isArray(item.sources) ? item.sources : [];
          if (logs.length || refs.length) {
            card += '<details class="rg-chk-logs"><summary>查看进度记录（' + logs.length + '）' +
              (refs.length ? ' · 关联来源（' + refs.length + '）' : '') + '</summary>' +
              (refs.length
                ? '<div class="rg-chk-ref-links">' + refs.map(function (s) {
                    const href = safeHref(s.url);
                    return href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(s.authority || s.title) + ' ↗</a>' : '';
                  }).join('') + '</div>'
                : '') +
              '<ul class="rg-log-list">' + logs.slice(0, 8).map(function (l) {
                return '<li><span class="rg-tabular">' + esc(formatTime(l.at)) + '</span> · <strong>' +
                  esc(CHECKLIST_STATUS_LABELS[l.status] || l.status) + '</strong> · ' + esc(l.note) + '</li>';
              }).join('') + '</ul>' +
            '</details>';
          }

          card += '</article>';
          return card;
        }).join('') + '</div>';
      }

      aside.innerHTML = html;
    }

    async function patchChecklistItem(id, patch, successMsg) {
      try {
        const updated = await apiJson('/api/risk/checklist/' + encodeURIComponent(id), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch)
        });
        if (destroyed) return;
        const idx = state.checklist.findIndex(function (item) { return item.id === id; });
        if (idx >= 0) state.checklist[idx] = updated;
        renderChecklist();
        toast(successMsg || '核查记录已保存', 'success');
      } catch (err) {
        toast((err && err.message) || '更新核查项失败', 'error');
      }
    }

    async function removeChecklistItem(id) {
      try {
        await apiJson('/api/risk/checklist/' + encodeURIComponent(id), { method: 'DELETE' });
        if (destroyed) return;
        state.checklist = state.checklist.filter(function (item) { return item.id !== id; });
        if (state.editingId === id) state.editingId = null;
        renderChecklist();
        syncAddedButtons();
        toast('已移除该核查项', 'info');
      } catch (err) {
        toast((err && err.message) || '移除失败', 'error');
      }
    }

    let briefTimer = null;
    function scheduleBrief() {
      if (briefTimer) clearTimeout(briefTimer);
      briefTimer = setTimeout(loadBrief, 280);
    }

    function levelText(level) {
      return { high: '高', medium: '中', low: '低', info: '线索' }[level] || '线索';
    }

    function renderRadarItem(row) {
      const href = safeHref(row.sourceUrl || row.url);
      return '<article class="rg-radar-item is-' + esc(row.level || 'info') + '">' +
        '<div class="rg-radar-top"><span class="rg-level">' + esc(levelText(row.level)) + '</span><strong>' + esc(row.title) + '</strong></div>' +
        (row.detail ? '<p>' + esc(row.detail) + '</p>' : '') +
        '<p class="rg-radar-meta">' + esc(row.source || '来源') +
          (row.publishedAt ? ' · ' + esc(row.publishedAt) : '') +
          ' · ' + (row.dataMode === 'live' ? '实时检索' : '参考资料') +
        '</p>' +
        (row.action ? '<p class="rg-radar-action">' + esc(row.action) + '</p>' : '') +
        (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">打开来源</a>' : '') +
      '</article>';
    }

    function renderBrief(radarData, tariffData) {
      const box = host.querySelector('#rg-brief');
      if (!box) return;
      const categories = (radarData && radarData.categories) || [];
      const radarHtml = categories.map(function (group) {
        const rows = group.items || [];
        return '<section class="rg-radar-group"><h3>' + esc(group.label) + '</h3>' +
          (rows.length ? rows.map(renderRadarItem).join('') : '<p class="rg-brief-note">这一类目前没有条目。</p>') +
        '</section>';
      }).join('');
      const live = (radarData && radarData.live) || {};
      const row = tariffData && tariffData.row;
      let tariffHtml = '';
      if (tariffData && tariffData.status === 'ok' && row) {
        const lines = [
          ['MFN 参考税率', row.mfnRate],
          ['加征 / 301', row.section301 || '参考资料未列'],
          ['FTA / RCEP', row.rcepRate || '未列优惠税率'],
          ['反倾销', row.antiDumping || '参考资料未列活跃措施'],
          ['反补贴', row.countervailing || '参考资料未列活跃措施'],
          ['认证', (row.certifications || []).join('、') || '未列'],
          ['标签', (row.labeling || []).join('、') || '未列']
        ];
        tariffHtml = '<dl class="rg-tariff-grid">' + lines.map(function (pair) {
          return '<div><dt>' + esc(pair[0]) + '</dt><dd>' + esc(pair[1]) + '</dd></div>';
        }).join('') + '</dl>' +
          '<p class="rg-radar-meta">HS 前缀 ' + esc(tariffData.hsPrefix || '未列') + ' · 参考日期 ' + esc(tariffData.referenceDate || '未标') + '</p>' +
          (row.notes ? '<p>' + esc(row.notes) + '</p>' : '') +
          '<p><a href="' + esc(safeHref(row.officialUrl)) + '" target="_blank" rel="noopener noreferrer">打开 ' + esc(row.officialName) + '</a>' +
            ' · <a href="http://fta.mofcom.gov.cn/" target="_blank" rel="noopener noreferrer">商务部 FTA 服务网</a></p>';
      } else {
        tariffHtml = '<p class="rg-brief-note">' + esc((tariffData && tariffData.note) || '填写品类后再查关税。') + '</p>' +
          ((tariffData && tariffData.officialSources) || []).slice(0, 4).map(function (source) {
            const href = safeHref(source.url);
            return href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(source.name) + '</a>' : '';
          }).join(' · ');
      }
      const tax = tariffData && tariffData.consumptionTax;
      const taxHtml = tax ? '<section class="rg-tax"><h3>目的地消费税（参考，不是关税）</h3><p><strong>' + esc(tax.name) + '</strong> · ' + esc(tax.rate) + '</p><p>' + esc(tax.note) + '</p>' +
        (safeHref(tax.url) ? '<a href="' + esc(safeHref(tax.url)) + '" target="_blank" rel="noopener noreferrer">打开官方说明</a>' : '') + '</section>' : '';
      const liveItems = (tariffData && tariffData.live && tariffData.live.items) || [];
      box.innerHTML =
        '<div class="rg-brief-head"><div><h2>风险雷达</h2><p>' + esc((radarData && radarData.caveat) || '') + '</p></div>' +
          '<button type="button" class="wb-button wb-button-ghost" id="rg-live-brief">补充实时检索</button></div>' +
        '<p class="rg-brief-note">实时检索：' + esc(live.status || 'skipped') + '。' + esc(live.note || '') + '</p>' +
        '<div class="rg-radar">' + radarHtml + '</div>' +
        '<div class="rg-tariff"><h2>关税与市场准入速查</h2><p>' + esc((tariffData && tariffData.caveat) || '') + '</p>' + tariffHtml + taxHtml +
          (liveItems.length ? '<div class="rg-live-list"><h3>实时补充（未覆盖上面的参考税率）</h3>' + liveItems.map(renderRadarItem).join('') + '</div>' : '') +
        '</div>';
      const button = box.querySelector('#rg-live-brief');
      if (button) button.addEventListener('click', function () { loadBrief(true); });
    }

    async function loadBrief(withLive) {
      readFormFromDom();
      const params = new URLSearchParams({
        market: state.form.market || 'US',
        product: state.form.product || '',
        platform: state.form.platform || '',
        live: withLive ? '1' : '0'
      });
      try {
        const pair = await Promise.all([
          apiJson('/api/risk/radar?' + params.toString()),
          apiJson('/api/risk/tariff?' + params.toString())
        ]);
        if (!destroyed) renderBrief(pair[0], pair[1]);
      } catch (err) {
        const box = host.querySelector('#rg-brief');
        if (box && !destroyed) box.innerHTML = '<p class="rg-brief-note">' + esc((err && err.message) || '风险雷达暂时读不到。') + '</p>';
      }
    }

    // Initial Shell Render
    host.innerHTML =
      '<div class="rg-workspace">' +
        '<div class="rg-main-col">' +
          '<section class="wb-card rg-form-card">' +
            '<div class="rg-form-head">' +
              '<div>' +
                '<h2>上架前 / 发货前风险核查</h2>' +
                '<p>下方风险雷达和关税速查来自参考资料，可直接打开官方来源。联网核查需要 GEMINI_API_KEY，未配置时不会用样本分数填空。</p>' +
              '</div>' +
            '</div>' +
            '<div class="rg-examples" role="group" aria-label="一键填入示例问题">' +
              '<span class="rg-examples-label">一键填表示例（提交后走真实联网查询）：</span>' +
              '<div class="rg-examples-btns">' +
                EXAMPLES.map(function (ex) {
                  return '<button type="button" class="rg-example-btn" data-rg-example="' + ex.id + '">' + esc(ex.label) + '</button>';
                }).join('') +
              '</div>' +
            '</div>' +
            '<form id="rg-query-form" class="rg-form" novalidate>' +
              '<div class="rg-primary-grid">' +
                '<label class="rg-field rg-field-product"><span>商品名称 / 品类 *</span>' +
                  '<input class="wb-input" id="rg-product" name="product" required maxlength="120" placeholder="例如：USB 供电宠物饮水机、无线直发梳、硅胶辅食碗">' +
                '</label>' +
                '<label class="rg-field"><span>目标国家或地区 *</span>' +
                  '<select class="wb-select" id="rg-market" name="market">' +
                    MARKETS.map(function (m) { return '<option value="' + m.value + '">' + esc(m.label) + '</option>'; }).join('') +
                  '</select>' +
                '</label>' +
                '<label class="rg-field"><span>销售平台 *</span>' +
                  '<select class="wb-select" id="rg-platform" name="platform">' +
                    PLATFORMS.map(function (p) { return '<option value="' + p.value + '">' + esc(p.label) + '</option>'; }).join('') +
                  '</select>' +
                '</label>' +
              '</div>' +
              '<div class="rg-field" id="rg-custom-market-wrap" hidden>' +
                '<label><span>具体目标国家或地区</span>' +
                  '<input class="wb-input" name="marketCustom" maxlength="40" placeholder="例如：加拿大、澳大利亚、墨西哥">' +
                '</label>' +
              '</div>' +
              '<label class="rg-field"><span>想核查的问题</span>' +
                '<input class="wb-input" id="rg-question" name="question" maxlength="320" placeholder="例如：准备上架美国站，重点查平台准入、安全认证、清关关税和发货要求（留空则默认查全部 4 项）">' +
              '</label>' +
              '<div class="rg-extras-bar">' +
                '<button type="button" class="wb-link-button" id="rg-extras-toggle" aria-expanded="false">展开补充字段（原产地 / 材质 / 带电 / 发货方式）</button>' +
                '<span class="rg-extras-hint">填写越完整，归类与物流核查越准确</span>' +
              '</div>' +
              '<div class="rg-extras-panel" id="rg-extras-panel" hidden>' +
                '<div class="rg-extras-grid">' +
                  '<label class="rg-field"><span>原产地</span>' +
                    '<input class="wb-input" id="rg-origin" name="origin" maxlength="60" placeholder="例如：中国大陆、越南">' +
                  '</label>' +
                  '<label class="rg-field"><span>主要材质</span>' +
                    '<input class="wb-input" id="rg-material" name="material" maxlength="100" placeholder="例如：ABS 塑料 + 304 不锈钢">' +
                  '</label>' +
                  '<label class="rg-field"><span>适用对象 / 年龄</span>' +
                    '<input class="wb-input" id="rg-audience" name="audience" maxlength="60" placeholder="例如：宠物、成人、3 岁以下儿童">' +
                  '</label>' +
                  '<label class="rg-field"><span>发货与履约方式</span>' +
                    '<input class="wb-input" id="rg-shippingMethod" name="shippingMethod" maxlength="60" placeholder="例如：TikTok FBT / FBA / 跨境直邮小包">' +
                  '</label>' +
                '</div>' +
                '<fieldset class="rg-attr-fieldset"><legend>是否带电 / 液体 / 磁性 / 特殊接触</legend>' +
                  '<div class="rg-attr-grid">' +
                    ATTRIBUTES.map(function (attr) {
                      return '<label class="rg-check-item"><input type="checkbox" name="attributes" value="' + attr.value + '"><span>' + esc(attr.label) + '</span></label>';
                    }).join('') +
                  '</div>' +
                '</fieldset>' +
              '</div>' +
              '<div class="rg-form-actions">' +
                '<button type="submit" class="wb-button wb-button-primary" id="rg-submit-btn">发起联网核查</button>' +
                '<button type="button" class="wb-button wb-button-secondary" id="rg-cancel-btn" hidden>取消本次查询</button>' +
                '<button type="button" class="wb-button wb-button-ghost" id="rg-clear-extras">重置补充字段</button>' +
              '</div>' +
            '</form>' +
          '</section>' +
          '<section class="wb-card rg-brief" id="rg-brief" aria-live="polite"><p class="rg-brief-note">正在读取风险雷达与关税参考…</p></section>' +
          '<div id="rg-result-area"></div>' +
        '</div>' +
        '<aside class="wb-card rg-checklist-col" id="rg-checklist-panel" aria-label="我的核查清单"></aside>' +
      '</div>';

    // Event bindings
    const formEl = host.querySelector('#rg-query-form');
    formEl.addEventListener('submit', function (event) {
      event.preventDefault();
      runRiskQuery();
    });

    formEl.elements.market.addEventListener('change', function () {
      const wrap = host.querySelector('#rg-custom-market-wrap');
      if (wrap) wrap.hidden = formEl.elements.market.value !== 'OTHER';
      scheduleBrief();
    });
    formEl.elements.product.addEventListener('input', scheduleBrief);
    formEl.elements.platform.addEventListener('change', scheduleBrief);
    loadBrief(false);

    const autoExpandTrigger = function () {
      readFormFromDom();
      if (!state.extrasOpen && shouldAutoExpandExtras(state.form)) {
        state.extrasOpen = true;
        updateExtrasVisibility();
      }
    };
    formEl.elements.product.addEventListener('change', autoExpandTrigger);
    formEl.elements.question.addEventListener('change', autoExpandTrigger);

    host.querySelector('#rg-extras-toggle').addEventListener('click', function () {
      readFormFromDom();
      state.extrasOpen = !state.extrasOpen;
      updateExtrasVisibility();
    });

    host.querySelector('#rg-cancel-btn').addEventListener('click', function () {
      if (state.abortController) {
        try { state.abortController.abort(); } catch {}
      }
    });

    host.querySelector('#rg-clear-extras').addEventListener('click', function () {
      readFormFromDom();
      state.form.origin = '';
      state.form.material = '';
      state.form.audience = '';
      state.form.shippingMethod = '';
      state.form.attributes = [];
      applyFormToDom();
      toast('已清空补充字段，保留了商品、市场与问题', 'info');
    });

    host.addEventListener('click', function (event) {
      const target = event.target.closest('button');
      if (!target) return;

      const exampleId = target.getAttribute('data-rg-example');
      if (exampleId) {
        const ex = EXAMPLES.find(function (item) { return item.id === exampleId; });
        if (!ex) return;
        state.form = Object.assign({}, ex.data, { attributes: ex.data.attributes.slice() });
        state.extrasOpen = true;
        applyFormToDom();
        scheduleBrief();
        toast('已填入示例「' + ex.data.product + '」。风险雷达和关税速查已按品类更新；联网核查仍需单独发起。', 'info');
        const submitBtn = host.querySelector('#rg-submit-btn');
        if (submitBtn) submitBtn.focus();
        return;
      }

      if (target.getAttribute('data-rg-retry') === '1') {
        runRiskQuery();
        return;
      }

      const missingField = target.getAttribute('data-rg-open-missing');
      if (missingField) {
        state.extrasOpen = true;
        updateExtrasVisibility();
        const el = host.querySelector('#rg-' + missingField) || host.querySelector('#rg-extras-panel input');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
        return;
      }

      const dim = target.getAttribute('data-rg-dim');
      if (dim) {
        state.activeDimension = dim;
        renderResults();
        return;
      }

      if (target.getAttribute('data-rg-add') === '1') {
        handleAddChecklist(target);
        return;
      }

      const chkFilter = target.getAttribute('data-rg-chk-filter');
      if (chkFilter) {
        state.checklistFilter = chkFilter;
        renderChecklist();
        return;
      }

      if (target.getAttribute('data-rg-toggle-manual') === '1') {
        state.manualOpen = !state.manualOpen;
        renderChecklist();
        return;
      }

      if (target.getAttribute('data-rg-reload-chk') === '1') {
        loadChecklist();
        return;
      }

      const completeId = target.getAttribute('data-rg-complete');
      if (completeId) {
        patchChecklistItem(completeId, { status: 'verified', logNote: '标记为已核实' }, '已标记为「已核实」');
        return;
      }

      const reopenId = target.getAttribute('data-rg-reopen');
      if (reopenId) {
        patchChecklistItem(reopenId, { status: 'pending', logNote: '重新打开核查项以补充证据' }, '已重新打开为「待核查」');
        state.editingId = reopenId;
        renderChecklist();
        return;
      }

      const editId = target.getAttribute('data-rg-edit');
      if (editId) {
        state.editingId = state.editingId === editId ? null : editId;
        renderChecklist();
        return;
      }

      const deleteId = target.getAttribute('data-rg-delete');
      if (deleteId) {
        removeChecklistItem(deleteId);
      }
    });

    host.addEventListener('submit', async function (event) {
      const form = event.target;
      if (form && form.id === 'rg-manual-form') {
        event.preventDefault();
        const title = (form.elements.title.value || '').trim();
        if (!title) return;
        const echo = (state.result && state.result.queryEcho) || {};
        try {
          const created = await apiJson('/api/risk/checklist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: title,
              owner: (form.elements.owner.value || '').trim() || '待指定',
              requiredDoc: (form.elements.requiredDoc.value || '').trim(),
              notes: (form.elements.notes.value || '').trim(),
              product: echo.product || state.form.product,
              marketLabel: echo.marketLabel || '',
              platformLabel: echo.platformLabel || '',
              ruleType: '法规'
            })
          });
          if (destroyed) return;
          state.checklist.unshift(created);
          state.manualOpen = false;
          renderChecklist();
          toast('已手动新增核查任务', 'success');
        } catch (err) {
          toast((err && err.message) || '新增核查任务失败', 'error');
        }
        return;
      }

      const saveId = form && form.getAttribute('data-rg-save-form');
      if (saveId) {
        event.preventDefault();
        const notesVal = (form.elements.notes.value || '').trim();
        const evNoteVal = (form.elements.evidenceNote.value || '').trim();
        const patch = {
          status: form.elements.status.value,
          owner: (form.elements.owner.value || '').trim(),
          requiredDoc: (form.elements.requiredDoc.value || '').trim(),
          notes: notesVal,
          evidenceNote: evNoteVal,
          evidenceUrl: (form.elements.evidenceUrl.value || '').trim(),
          logNote: evNoteVal ? '补充证据：' + evNoteVal.slice(0, 120) : (notesVal ? '记录回复：' + notesVal.slice(0, 120) : '更新核查信息')
        };
        await patchChecklistItem(saveId, patch, '核查记录与进度已保存');
        if (!destroyed) {
          state.editingId = null;
          renderChecklist();
        }
      }
    });

    renderResults();
    loadChecklist();

    return function unmount() {
      destroyed = true;
      if (state.abortController) {
        try { state.abortController.abort(); } catch {}
      }
    };
  }

  window.KanshanRiskGuard = { mount: mount };
})();
