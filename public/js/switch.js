/* 信号切换端 */
(function () {
  'use strict';

  const U = window.SourceUI;
  const M = window.SourceModel;
  const $ = (sel) => document.querySelector(sel);

  const wall = $('#wall');
  const connChip = $('#connChip');
  const outStatus = $('#outStatus');
  const outDot = $('#outDot');
  const keypad = $('#keypad');
  const keypadKeys = Array.from(document.querySelectorAll('.key[data-channel]'));
  const switchState = $('#switchState');
  const lockBtn = $('#lockBtn');
  const lockText = $('#lockText');
  const lockHint = $('#lockHint');
  const outageEls = {
    zhongyi: {
      time: $('#zhongyiTime'),
      state: $('#zhongyiState'),
      last: $('#zhongyiLast'),
      lastDuration: $('#zhongyiLastDuration'),
      duration: $('#zhongyiDuration')
    },
    others: {
      time: $('#othersTime'),
      state: $('#othersState'),
      last: $('#othersLast'),
      lastDuration: $('#othersLastDuration'),
      duration: $('#othersDuration')
    }
  };
  const switchLogList = $('#switchLogList');

  let currentState = null;
  let currentPresence = null;
  let lastSignature = '';
  let firstState = true;
  let locked = true;
  let switching = false;

  window.SourceWall.build(wall);

  const tileTip = $('#tileTip');
  let tipTarget = null;

  const faultSound = $('#faultSound');
  let previousFaults = null;
  let lastScreenFaultAt = 0;
  let audioUnlocked = false;
  let pendingFaultSound = false;

  function latestScreenFaultAt(state) {
    return (state.screenLog || []).reduce(
      (max, item) => (item.type === 'fault' && item.ts > max ? item.ts : max),
      0
    );
  }

  function playFaultSound() {
    if (!faultSound) return;
    pendingFaultSound = false;
    try {
      faultSound.currentTime = 0;
      const result = faultSound.play();
      if (result && typeof result.catch === 'function') {
        result.catch(() => { pendingFaultSound = true; });
      }
    } catch (err) {
      pendingFaultSound = true;
    }
  }

  function armFaultSound() {
    audioUnlocked = true;
    if (pendingFaultSound) playFaultSound();
  }

  window.addEventListener('pointerdown', armFaultSound, true);
  window.addEventListener('keydown', armFaultSound, true);

  function placeTileTip(x, y) {
    if (!tileTip) return;
    const gap = 14;
    const pad = 8;
    let left = x + gap;
    let top = y + gap;
    const width = tileTip.offsetWidth;
    const height = tileTip.offsetHeight;
    if (left + width > window.innerWidth - pad) left = x - width - gap;
    if (top + height > window.innerHeight - pad) top = y - height - gap;
    tileTip.style.left = Math.max(pad, left) + 'px';
    tileTip.style.top = Math.max(pad, top) + 'px';
  }

  function showTileTip(tile, x, y) {
    if (!tileTip) return;
    tipTarget = tile;
    tileTip.textContent = tile.dataset.name || '';
    tileTip.classList.add('is-visible');
    tileTip.setAttribute('aria-hidden', 'false');
    placeTileTip(x, y);
  }

  function hideTileTip() {
    if (!tileTip) return;
    tipTarget = null;
    tileTip.classList.remove('is-visible');
    tileTip.setAttribute('aria-hidden', 'true');
  }

  wall.addEventListener('pointerover', (event) => {
    const tile = event.target.closest('.tile');
    if (!tile || tile === tipTarget) return;
    showTileTip(tile, event.clientX, event.clientY);
  });
  wall.addEventListener('pointermove', (event) => {
    if (!tipTarget) return;
    placeTileTip(event.clientX, event.clientY);
  });
  wall.addEventListener('pointerout', (event) => {
    if (!tipTarget) return;
    const next = event.relatedTarget;
    if (next && tipTarget.contains(next)) return;
    hideTileTip();
  });
  wall.addEventListener('pointerleave', hideTileTip);
  wall.addEventListener('pointerdown', hideTileTip);
  window.addEventListener('scroll', hideTileTip, { passive: true });
  window.addEventListener('resize', hideTileTip);

  function label(path) {
    return path === 'main' ? '主路' : '备路';
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function durationText(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  }

  function syncLockUI() {
    keypad.classList.toggle('is-locked', locked);
    keypadKeys.forEach((key) => { key.disabled = locked || switching; });
    lockBtn.classList.toggle('is-locked', locked);
    lockBtn.classList.toggle('is-unlocked', !locked);
    lockBtn.setAttribute('aria-pressed', locked ? 'true' : 'false');
    lockBtn.setAttribute('aria-label', locked ? '主备路切换已锁定，点击解锁' : '主备路切换已解锁，点击锁定');
    lockBtn.title = locked ? '点击解锁 A/B 双键切换' : '点击锁定 A/B 双键切换';
    lockText.textContent = locked ? '解锁' : '锁定';
    lockHint.textContent = locked ? '已锁定，主/备路切换不可用' : '已解锁，A/B 双键同步后切换';
    lockHint.classList.toggle('is-unlocked', !locked);
  }

  syncLockUI();

  const net = window.SourceNet.createClient('switch', {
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

    const screenFaultAt = latestScreenFaultAt(state);
    if (firstState) {
      lastScreenFaultAt = screenFaultAt;
      previousFaults = { ...(state.faults || {}) };
    } else {
      const currentFaults = state.faults || {};
      const hasNewFault = ['main', 'backup', 'satellite'].some(
        (key) => currentFaults[key] && !previousFaults[key]
      );
      const hasNewScreenFault = screenFaultAt > lastScreenFaultAt;
      if (hasNewFault || hasNewScreenFault) playFaultSound();
      lastScreenFaultAt = Math.max(lastScreenFaultAt, screenFaultAt);
      previousFaults = { ...currentFaults };
    }

    window.SourceWall.render(state, { flash: !firstState });
    firstState = false;

    renderSwitches(state);
    syncLockUI();

    const status = M.outputStatus(state);
    outStatus.textContent = status.text;
    outDot.className = 'out-dot' + (status.tone === 'warn' ? ' warn' : status.tone === 'bad' ? ' bad' : '');

    renderOutage(state);
    renderSwitchLog(state);
  }

  function renderSwitches(state) {
    const switches = state.switches || { a: state.output, b: state.output };
    keypadKeys.forEach((key) => {
      const on = switches[key.dataset.channel] === key.dataset.path;
      key.classList.toggle('is-on', on);
      key.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    if (switches.a === switches.b) {
      switchState.textContent = 'A/B 已同步 · ' + label(switches.a);
      switchState.className = 'switch-state is-synced';
    } else {
      switchState.textContent = 'A：' + label(switches.a) + ' / B：' + label(switches.b) +
        ' · 播出保持' + label(state.output);
      switchState.className = 'switch-state is-pending';
    }
  }

  function renderOutageCard(key, data) {
    const els = outageEls[key];
    if (!els) return;
    const outage = data || { interrupted: false, since: null, last: null };
    if (outage.interrupted) {
      els.time.textContent = U.formatDateTime(outage.since);
      els.state.textContent = '中断中';
      els.state.className = 'outage-state is-bad';
      els.last.hidden = true;
      els.lastDuration.hidden = true;
      els.duration.hidden = false;
    } else {
      els.time.textContent = '—';
      els.state.textContent = '正常';
      els.state.className = 'outage-state is-ok';
      els.last.hidden = false;
      els.lastDuration.hidden = false;
      els.last.textContent = outage.last
        ? '最近中断：' + U.formatDateTime(outage.last)
        : '最近中断：—';
      els.lastDuration.textContent = outage.last
        ? '上次中断时长：' + durationText(outage.lastDuration || 0)
        : '上次中断时长：—';
      els.duration.hidden = true;
    }
  }

  function renderOutage(state) {
    renderOutageCard('zhongyi', state.outages && state.outages.zhongyi);
    renderOutageCard('others', state.outages && state.outages.others);
  }

  function updateDuration() {
    if (!currentState || !currentState.outages) return;
    ['zhongyi', 'others'].forEach((key) => {
      const outage = currentState.outages[key];
      const els = outageEls[key];
      if (!els) return;
      if (outage && outage.interrupted && outage.since) {
        const seconds = Math.max(0, Math.floor((Date.now() - outage.since) / 1000));
        els.duration.hidden = false;
        els.duration.textContent = '已中断 ' + durationText(seconds);
      } else {
        els.duration.hidden = true;
      }
    });
  }

  function renderSwitchLog(state) {
    const switchEntries = (state.log || [])
      .filter((item) => item.actor === 'switch')
      .map((item) => ({ ts: item.ts, text: item.text, kind: 'switch' }));
    const screenEntries = (state.screenLog || [])
      .map((item) => ({ ts: item.ts, text: item.text, kind: item.type || 'screen' }));
    const entries = switchEntries.concat(screenEntries).sort((a, b) => b.ts - a.ts);
    if (!entries.length) {
      switchLogList.innerHTML = '<li class="log-empty">暂无记录</li>';
      return;
    }
    switchLogList.innerHTML = entries.map((item) => {
      const cls = item.kind === 'fault' ? ' is-fault' : item.kind === 'recover' ? ' is-recover' : '';
      return '<li class="switch-log-item' + cls + '">' +
        '<span class="switch-log-time">' + U.escapeHtml(U.formatTime(item.ts)) + '</span>' +
        '<span class="switch-log-text">' + U.escapeHtml(item.text) + '</span>' +
      '</li>';
    }).join('');
  }

  function applyPresence(presence) {
    currentPresence = presence;
    U.renderPresence($('#presenceText'), presence);
  }

  async function handleKey(key) {
    if (locked || switching || !currentState) return;
    const channel = key.dataset.channel;
    const path = key.dataset.path;
    const switches = currentState.switches || { a: currentState.output, b: currentState.output };
    if (switches[channel] === path) return;

    const previousOutput = currentState.output;
    switching = true;
    syncLockUI();

    try {
      const data = await net.post('/api/switch', { channel, path });
      if (data.state.output !== previousOutput) {
        U.toast(data.message);
      } else {
        U.toast((channel === 'a' ? 'A' : 'B') + ' 路已设为' + label(path) + '，等待另一路同步');
      }
    } catch (err) {
      U.toast(err.message, 'error');
    } finally {
      switching = false;
      syncLockUI();
    }
  }

  keypadKeys.forEach((key) => {
    key.addEventListener('click', () => handleKey(key));
  });

  lockBtn.addEventListener('click', () => {
    locked = !locked;
    syncLockUI();
    U.toast(locked ? '已锁定，A/B 切换已禁用' : '已解锁，A/B 双键同步后切换播出路');
  });

  U.startClock($('#clockTime'), $('#clockDate'));
  setInterval(updateDuration, 1000);
  net.connect();
})();
