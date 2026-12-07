/* 启动导航页 */
(function () {
  'use strict';

  const U = window.SourceUI;
  const M = window.SourceModel;
  const $ = (sel) => document.querySelector(sel);

  const connChip = $('#connChip');
  const onlineCount = $('#onlineCount');
  const versionEl = $('#version');
  const stateSummary = $('#stateSummary');
  const originEl = $('#origin');
  const lanList = $('#lanList');
  const presenceText = $('#presenceText');

  let currentPresence = null;

  originEl.textContent = location.origin;

  const net = window.SourceNet.createClient('launcher', {
    onStatus: (online, text) => U.setConnection(connChip, online, text),
    onState: (state) => {
      versionEl.textContent = state.version;
      const faults = M.activeFaultLabels(state);
      stateSummary.textContent = (state.output === 'main' ? '主路' : '备路') +
        (faults.length ? ' · 告警 ' + faults.length + ' 项' : ' · 正常');
    },
    onPresence: (presence) => {
      currentPresence = presence;
      onlineCount.textContent = (presence.fault || 0) + (presence.switch || 0);
      U.renderPresence(presenceText, presence);
    }
  });

  net.connect();
  U.startClock($('#clockTime'), $('#clockDate'));

  fetch('/api/info')
    .then((res) => res.json())
    .then((info) => {
      if (!info || !info.ok) throw new Error('info failed');
      const addresses = Array.isArray(info.addresses) ? info.addresses : [];
      if (!addresses.length) {
        lanList.innerHTML = '<p class="url-empty">未检测到局域网地址，请使用本机地址访问。</p>';
        return;
      }
      const port = info.port || location.port;
      lanList.innerHTML = addresses.map((ip) => {
        const base = 'http://' + ip + ':' + port;
        return '<div class="url-row">' +
          '<code>' + U.escapeHtml(base) + '</code>' +
          '<span class="url-links">' +
          '<a href="' + U.escapeHtml(base + '/fault') + '">故障端</a>' +
          '<a href="' + U.escapeHtml(base + '/switch') + '">切换端</a>' +
          '</span>' +
          '</div>';
      }).join('');
    })
    .catch(() => {
      lanList.innerHTML = '<p class="url-empty">无法获取局域网地址，请使用当前访问地址。</p>';
    });
})();
