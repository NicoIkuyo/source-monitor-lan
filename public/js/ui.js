/* 页面公共 UI 工具 */
(function () {
  'use strict';

  const ACTOR_LABELS = {
    fault: '故障端',
    switch: '切换端',
    system: '系统',
    launcher: '导航页',
    other: '客户端'
  };

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatTime(ts) {
    const date = new Date(ts);
    if (Number.isNaN(date.getTime())) return '--:--:--';
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds());
  }

  function formatDateTime(ts) {
    const date = new Date(ts);
    if (Number.isNaN(date.getTime())) return '—';
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) +
      ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds());
  }

  function setConnection(chip, online, text) {
    if (!chip) return;
    chip.classList.toggle('is-alarm', !online);
    const label = chip.querySelector('[data-conn-text]') || chip.querySelector('#connText');
    if (label) label.textContent = text || (online ? '同步正常' : '连接中断');
    chip.setAttribute('data-online', online ? 'true' : 'false');
  }

  function renderLog(listEl, log) {
    if (!listEl) return;
    const entries = Array.isArray(log) ? log.slice(0, 8) : [];
    if (!entries.length) {
      listEl.innerHTML = '<li class="log-empty">暂无操作记录</li>';
      return;
    }
    listEl.innerHTML = entries.map((item) => {
      const actor = ACTOR_LABELS[item.actor] || ACTOR_LABELS.other;
      return '<li class="log-item">' +
        '<span class="log-time">' + escapeHtml(formatTime(item.ts)) + '</span>' +
        '<span class="log-actor ' + escapeHtml(item.actor || 'other') + '">' + escapeHtml(actor) + '</span>' +
        '<span class="log-text">' + escapeHtml(item.text) + '</span>' +
        '</li>';
    }).join('');
  }

  function renderPresence(el, presence) {
    if (!el) return;
    if (!presence) {
      el.textContent = '等待连接…';
      return;
    }
    el.textContent = '在线：故障端 ' + (presence.fault || 0) + ' · 切换端 ' + (presence.switch || 0);
  }

  function peerOnline(presence, role) {
    if (!presence) return false;
    if (role === 'fault') return (presence.switch || 0) > 0;
    if (role === 'switch') return (presence.fault || 0) > 0;
    return (presence.fault || 0) + (presence.switch || 0) > 0;
  }

  function renderFaultChips(el, state) {
    if (!el || !state) return;
    const labels = window.SourceModel.activeFaultLabels(state);
    if (!labels.length) {
      el.innerHTML = '<span class="chip ok">无故障</span>';
      return;
    }
    el.innerHTML = labels.map((label) => {
      const isFreq = label.indexOf('频点') >= 0;
      return '<span class="chip' + (isFreq ? ' chip-freq' : '') + '">' + escapeHtml(label) + '</span>';
    }).join('');
  }

  let toastTimer = null;
  function toast(message, type) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.toggle('is-error', type === 'error');
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function startClock(timeEl, dateEl) {
    function tick() {
      const now = new Date();
      if (timeEl) {
        timeEl.textContent = pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());
      }
      if (dateEl) {
        const week = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][now.getDay()];
        dateEl.textContent = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate()) + ' ' + week;
      }
    }
    tick();
    return setInterval(tick, 1000);
  }

  window.SourceUI = {
    $,
    escapeHtml,
    formatTime,
    formatDateTime,
    setConnection,
    renderLog,
    renderPresence,
    peerOnline,
    renderFaultChips,
    toast,
    startClock
  };
})();
