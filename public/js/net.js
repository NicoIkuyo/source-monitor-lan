/* 设备与联机服务之间的状态同步客户端 */
(function () {
  'use strict';

  function createClient(role, handlers) {
    const callbacks = handlers || {};
    let source = null;
    let state = null;
    let presence = null;
    let connected = false;

    function notifyStatus(ok, text) {
      connected = ok;
      if (typeof callbacks.onStatus === 'function') callbacks.onStatus(ok, text);
    }

    function connect() {
      if (source) source.close();
      notifyStatus(false, '正在连接…');
      source = new EventSource('/api/events?role=' + encodeURIComponent(role));

      source.addEventListener('state', (event) => {
        try {
          state = JSON.parse(event.data);
          if (typeof callbacks.onState === 'function') callbacks.onState(state);
        } catch (err) {
          console.error('state parse failed', err);
        }
      });

      source.addEventListener('presence', (event) => {
        try {
          presence = JSON.parse(event.data);
          if (typeof callbacks.onPresence === 'function') callbacks.onPresence(presence);
        } catch (err) {
          console.error('presence parse failed', err);
        }
      });

      source.onopen = () => notifyStatus(true, '同步正常');
      source.onerror = () => notifyStatus(false, '连接中断，正在重连');
    }

    async function post(pathname, body) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      let response;
      try {
        response = await fetch(pathname, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          signal: controller.signal,
          body: JSON.stringify(Object.assign({}, body, { role }))
        });
      } catch (err) {
        throw new Error(err.name === 'AbortError' ? '请求超时，请检查服务是否在线' : '无法连接联机服务');
      } finally {
        clearTimeout(timer);
      }

      const data = await response.json().catch(() => ({ ok: false, error: '响应解析失败' }));
      if (!response.ok || data.ok === false) {
        throw new Error(data.error || ('操作失败（' + response.status + '）'));
      }
      if (data.state) {
        state = data.state;
        if (typeof callbacks.onState === 'function') callbacks.onState(state);
      }
      return data;
    }

    return {
      role,
      connect,
      post,
      close: () => { if (source) source.close(); },
      get state() { return state; },
      get presence() { return presence; },
      get connected() { return connected; }
    };
  }

  window.SourceNet = { createClient };
})();
