(() => {
  const server = 'http://localhost:4173';
  const K = window.Kanshan;
  const hostId = 'kanshan-zhihu-root';
  const previous = document.getElementById(hostId) || document.getElementById('kanshan-root');
  if (previous?.shadowRoot?.querySelector('.ks-pet')) previous.remove();

  async function openWorkbench(url, message) {
    const report = message && {
      id: message.id, skill: message.skill, status: message.status, at: message.at,
      steps: message.steps, result: message.result, mock: message.mock,
      request: { text: message.request?.text || '' }
    };
    const reply = await chrome.runtime.sendMessage({ type: 'kanshan-open-workbench', url, report });
    if (!reply?.ok) throw new Error(reply?.error || '未能打开工作台，请重新加载扩展。');
  }

  K.mount({
    defaultPack: 'export',
    hostId,
    hostParent: document.documentElement,
    position: { right: 124, bottom: 20 },
    inlineStyles: true,
    petOptions: {
      storageKey: 'kanshan.zhihu.pet.v1',
      stylesheetText: K.petStyles,
      bottomGap: 76,
      assetBase: chrome.runtime.getURL('assets/pet/')
    },
    workbenchBase: server,
    workbenchLink: server + '/workbench.html?live=1#overview',
    openWorkbench,
    persist: false,
    verifyThreshold: 2,
    selectionActions: [
      { label: '调研这个话题', skill: 'research' },
      { label: '问当地人', skill: 'ask_local' },
      { label: '问看山', skill: null }
    ]
  });

  globalThis.restoreKanshanPet = () => {
    if (!document.getElementById(hostId)) {
      K.unmount();
      K.mount();
    }
    K.showPet();
    return Boolean(document.getElementById(hostId)?.shadowRoot?.querySelector('.ks-pet:not([hidden])'));
  };

  if (/出海|跨境|外贸/.test(document.title)) {
    setTimeout(() => {
      if (!K.getState().open) {
        K.push({ tag: '出海问答', title: '这页在聊出海，试试出海问答？', summary: '有专业的人讲，有当地的人证。', pack: 'export' });
      }
    }, 2500);
  }
})();
