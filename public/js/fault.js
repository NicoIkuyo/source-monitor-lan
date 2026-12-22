/* 故障注入端 */
(function () {
  'use strict';

  const U = window.SourceUI;
  const M = window.SourceModel;
  const $ = (sel) => document.querySelector(sel);

  const connChip = $('#connChip');
  const outPath = $('#outPath');
  const outChannel = $('#outChannel');
  const outStatus = $('#outStatus');
  const outDot = $('#outDot');
  const faultPill = $('#faultPill');
  const faultChips = $('#faultChips');
  const impact = $('#impact');
  const peerHint = $('#peerHint');
  const logList = $('#logList');
  const modalLayer = $('#modalLayer');
  const modalOut = $('#modalOut');
  const modalCh = $('#modalCh');
  const modalApply = $('#modalApply');
  const modalTip = $('#modalTip');
  const faultCheckboxes = Array.from(document.querySelectorAll('#faultOptions input'));
  const freqKeys = {
    main: $('#freqKeysMain'),
    backup: $('#freqKeysBackup')
  };
  const freqLegend = $('#freqLegend');
  const freqDefs = window.SourceFrequency ? window.SourceFrequency.DEFS : [];

  let currentState = null;
  let currentPresence = null;
  let lastSignature = '';
  let lastFocused = null;

  const net = window.SourceNet.createClient('fault', {
    onState: applyState,
    onPresence: applyPresence,
    onStatus: (online, text) => U.setConnection(connChip, online, text)
  });

  function signatureOf(state) {
    return state.version + ':' + state.updatedAt;
  }

  function applyState(state) {
    if (!state) return;
    const signature = signatureOf(state);
    if (signature === lastSignature) return;
    lastSignature = signature;
    currentState = state;

    const status = M.outputStatus(state);
    outPath.textContent = state.output === 'main' ? '主路' : '备路';
    outChannel.textContent = state.output === 'main' ? '通道1' : '通道2';
    outStatus.textContent = status.text;
    outDot.className = 'out-dot' + (status.tone === 'warn' ? ' warn' : status.tone === 'bad' ? ' bad' : '');

    const faultCount = M.activeFaultLabels(state).length;
    faultPill.textContent = faultCount ? '告警 ' + faultCount + ' 项' : '系统正常';
    faultPill.classList.toggle('is-alert', faultCount > 0);

    U.renderFaultChips(faultChips, state);
    impact.textContent = M.impactText(state);
    U.renderLog(logList, state.log);
    syncFreqKeys(state);

    if (!modalLayer.hidden) syncModalMeta();
    updatePeerHint();
  }

  function applyPresence(presence) {
    currentPresence = presence;
    U.renderPresence($('#presenceText'), presence);
    updatePeerHint();
  }

  function updatePeerHint() {
    const online = currentPresence ? (currentPresence.switch || 0) > 0 : false;
    if (!peerHint) return;
    peerHint.textContent = online ? '信号切换端已连接，可实时联动' : '信号切换端未连接';
    peerHint.classList.toggle('is-warn', !online);
  }

  function syncModalMeta() {
    const state = currentState;
    modalOut.textContent = state && state.output === 'backup' ? '备路' : '主路';
    modalCh.textContent = state && state.output === 'backup' ? '通道2' : '通道1';
  }

  function freqList(state, path) {
    const list = state && state.frequencies ? state.frequencies[path] : null;
    return Array.isArray(list) ? list : [];
  }

  function syncFreqKeys(state) {
    for (const path of ['main', 'backup']) {
      const box = freqKeys[path];
      if (!box) continue;
      const active = freqList(state, path);
      box.querySelectorAll('.freq-key').forEach((btn) => {
        const on = active.indexOf(btn.dataset.freq) >= 0;
        btn.classList.toggle('is-on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
  }

  function buildFreqKeys() {
    for (const path of ['main', 'backup']) {
      const box = freqKeys[path];
      if (!box) continue;
      box.innerHTML = freqDefs.map((def) =>
        '<button class="freq-key" type="button" data-path="' + path + '" data-freq="' + def.id + '"' +
          ' aria-pressed="false" title="' + def.channels.join('、') + ' → ' + def.tiles.join('、') + '">' +
          '<span class="freq-key-name">' + def.name + '</span>' +
          '<span class="freq-key-count">' + def.channels.length + ' 个频道</span>' +
        '</button>'
      ).join('');
      box.addEventListener('click', (event) => {
        const btn = event.target.closest('.freq-key');
        if (btn) toggleFreq(btn.dataset.path, btn.dataset.freq);
      });
    }
    if (freqLegend) {
      freqLegend.innerHTML = freqDefs.map((def) =>
        '<div class="freq-legend-item">' +
          '<span class="freq-legend-name">' + def.name + '</span>' +
          '<span class="freq-legend-channels">频道：' + def.channels.join('、') + '</span>' +
          '<span class="freq-legend-tiles">画面格：' + def.tiles.join('、') + '</span>' +
        '</div>'
      ).join('');
    }
  }

  async function toggleFreq(path, id) {
    if (!currentState) return;
    const active = freqList(currentState, path);
    const next = active.indexOf(id) >= 0
      ? active.filter((item) => item !== id)
      : active.concat(id);
    try {
      const data = await net.post('/api/fault/frequency', { path, frequencies: next });
      U.toast(data.message);
    } catch (err) {
      U.toast(err.message, 'error');
    }
  }

  buildFreqKeys();

  function openModal() {
    lastFocused = document.activeElement;
    const faults = currentState ? currentState.faults : { main: false, backup: false, satellite: false };
    faultCheckboxes.forEach((cb) => { cb.checked = !!faults[cb.value]; });
    syncModalMeta();
    updateModalApply();
    modalLayer.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('#modalClose').focus(), 30);
  }

  function closeModal() {
    modalLayer.hidden = true;
    document.body.style.overflow = '';
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  function updateModalApply() {
    const any = faultCheckboxes.some((cb) => cb.checked);
    modalApply.disabled = !any;
    modalTip.hidden = any;
  }

  async function withBusy(button, task) {
    if (button.disabled) return;
    button.disabled = true;
    try {
      await task();
    } finally {
      button.disabled = false;
    }
  }

  $('#randomBtn').addEventListener('click', () => {
    withBusy($('#randomBtn'), async () => {
      try {
        const data = await net.post('/api/fault/random');
        U.toast('随机故障已下发：' + data.message);
      } catch (err) {
        U.toast(err.message, 'error');
      }
    });
  });

  $('#resetBtn').addEventListener('click', () => {
    if (!window.confirm('确定要全部复位吗？故障将清除，输出恢复主路。')) return;
    withBusy($('#resetBtn'), async () => {
      try {
        await net.post('/api/reset');
        U.toast('已全部复位');
      } catch (err) {
        U.toast(err.message, 'error');
      }
    });
  });

  $('#specBtn').addEventListener('click', openModal);
  $('#modalClose').addEventListener('click', closeModal);
  $('#modalCancel').addEventListener('click', closeModal);

  modalLayer.addEventListener('click', (event) => {
    if (event.target === modalLayer) closeModal();
  });

  faultCheckboxes.forEach((cb) => cb.addEventListener('change', updateModalApply));

  modalApply.addEventListener('click', async () => {
    const faults = {
      main: faultCheckboxes.find((cb) => cb.value === 'main').checked,
      backup: faultCheckboxes.find((cb) => cb.value === 'backup').checked,
      satellite: faultCheckboxes.find((cb) => cb.value === 'satellite').checked
    };
    if (!faults.main && !faults.backup && !faults.satellite) return;
    modalApply.disabled = true;
    try {
      const data = await net.post('/api/fault/custom', { faults });
      closeModal();
      U.toast('指定故障已下发：' + data.message);
    } catch (err) {
      U.toast(err.message, 'error');
      modalApply.disabled = false;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modalLayer.hidden) closeModal();
  });

  $('#serverHost').textContent = location.host;
  U.startClock($('#clockTime'), $('#clockDate'));
  net.connect();
})();
