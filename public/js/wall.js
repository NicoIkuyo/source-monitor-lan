/* 多画面监视墙渲染 */
(function () {
  'use strict';

  const TILES = window.SourceModel.TILES;
  const CCTV1_TILES = new Set([
    'main1', 'main1Hd', 'backup1', 'backup1Hd', 'sat1',
    'programMini', 'mainCenter', 'program', 'backupCenter'
  ]);
  const mediaItems = [];
  const mediaByKey = new Map();
  let container = null;
  const elements = {};
  let built = false;

  function createTile(def, index) {
    const el = document.createElement('div');
    el.className = 'tile';
    el.style.setProperty('--i', String(index));
    el.dataset.key = def.key;
    el.dataset.name = def.label;

    if (def.lg) el.classList.add('tile--lg');
    if (def.dense) el.classList.add('tile--dense');

    if (def.kind === 'monitor') {
      el.classList.add('tile--monitor');
      el.innerHTML =
        '<span class="tile-dot"></span>' +
        '<span class="tile-label">' + def.label + '</span>' +
        '<svg class="monitor-wave" viewBox="0 0 100 18" preserveAspectRatio="none" aria-hidden="true">' +
        '<polyline points="0,9 10,9 13,3 17,15 21,9 33,9 37,6 41,12 45,9 58,9 62,2 67,16 72,9 100,9" ' +
        'fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
    } else if (def.kind === 'switch') {
      el.classList.add('tile--switch');
      el.innerHTML =
        '<span class="switch-cap">倒换状态</span>' +
        '<span class="switch-val">通道1</span>' +
        '<span class="switch-sub">当前输出 · 主路</span>';
    } else {
      const media = CCTV1_TILES.has(def.key)
        ? '<canvas class="tile-media" width="568" height="320" aria-hidden="true"></canvas>'
        : '';
      if (media) el.classList.add('tile--media');
      el.innerHTML =
        media +
        '<span class="tile-dot"></span>' +
        '<span class="tile-label"><span class="tile-name"></span><span class="tile-suffix" hidden></span></span>' +
        (def.sub ? '<span class="tile-sub">' + def.sub + '</span>' : '');
      const nameEl = el.querySelector('.tile-name');
      nameEl.textContent = def.lines ? def.lines.join('\n') : def.label;

      if (media) {
        const canvas = el.querySelector('.tile-media');
        canvas.dataset.playing = '1';
        const item = {
          key: def.key,
          canvas,
          ctx: canvas.getContext('2d'),
          playing: true
        };
        mediaItems.push(item);
        mediaByKey.set(def.key, item);
      }
    }
    return el;
  }

  function build(root) {
    if (built) return;
    container = root;
    TILES.forEach((def, index) => {
      const el = createTile(def, index);
      el.style.gridArea = def.area;
      container.appendChild(el);
      elements[def.key] = el;
    });
    built = true;
    if (mediaItems.length) initCctv1();
  }

  async function initCctv1() {
    if (typeof ImageDecoder !== 'function') return;
    try {
      const data = await (await fetch('assets/cctv1.gif')).arrayBuffer();
      const decoder = new ImageDecoder({ data, type: 'image/gif' });
      await decoder.tracks.ready;
      const track = decoder.tracks.selectedTrack;
      const frameCount = track.frameCount || 0;
      if (!frameCount) return;

      const width = track.frameWidth || 568;
      const height = track.frameHeight || 320;
      const shared = document.createElement('canvas');
      shared.width = width;
      shared.height = height;
      const sharedCtx = shared.getContext('2d');

      let index = 0;
      const tick = async () => {
        try {
          const result = await decoder.decode({ frameIndex: index });
          const image = result.image;
          const duration = Math.max(40, Math.round((image.duration || 100000) / 1000));
          sharedCtx.clearRect(0, 0, width, height);
          sharedCtx.drawImage(image, 0, 0, width, height);
          image.close();

          for (const item of mediaItems) {
            if (!item.playing) continue;
            const cw = Math.max(1, Math.round(item.canvas.clientWidth || width));
            const ch = Math.max(1, Math.round(item.canvas.clientHeight || height));
            if (item.canvas.width !== cw || item.canvas.height !== ch) {
              item.canvas.width = cw;
              item.canvas.height = ch;
            }
            const scale = Math.max(cw / width, ch / height);
            const dw = width * scale;
            const dh = height * scale;
            item.ctx.clearRect(0, 0, cw, ch);
            item.ctx.drawImage(shared, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
          }

          index = (index + 1) % frameCount;
          setTimeout(tick, duration);
        } catch (err) {
          console.warn('CCTV-1 GIF 解码失败', err);
          setTimeout(tick, 500);
        }
      };
      tick();
    } catch (err) {
      console.warn('CCTV-1 GIF 加载失败', err);
    }
  }

  function render(state, options) {
    const flash = !!(options && options.flash);

    TILES.forEach((def) => {
      const el = elements[def.key];
      if (!el || def.kind === 'monitor') return;

      if (def.kind === 'switch') {
        const isBackup = state.output === 'backup';
        el.classList.toggle('is-backup', isBackup);
        el.querySelector('.switch-val').textContent = isBackup ? '通道2' : '通道1';
        el.querySelector('.switch-sub').textContent = '当前输出 · ' + (isBackup ? '备路' : '主路');
        return;
      }

      const status = window.SourceModel.computeTile(state, def);
      const signature = (status.bad ? '1' : '0') + '|' + status.suffix + '|' + (status.fill ? '1' : '0');
      const changed = el.dataset.signature !== signature;

      el.classList.toggle('is-bad', status.bad);
      el.classList.toggle('has-fill', status.fill);
      el.dataset.signature = signature;

      const media = mediaByKey.get(def.key);
      if (media) {
        media.playing = !status.bad;
        media.canvas.dataset.playing = status.bad ? '0' : '1';
      }

      const suffixEl = el.querySelector('.tile-suffix');
      if (suffixEl) {
        suffixEl.textContent = status.suffix;
        suffixEl.hidden = !status.suffix;
      }

      if (flash && changed && el.dataset.rendered === '1' && typeof el.animate === 'function') {
        el.animate(
          [{ filter: 'brightness(2.05)' }, { filter: 'brightness(1)' }],
          { duration: 550, easing: 'ease-out' }
        );
      }
      el.dataset.rendered = '1';
    });
  }

  window.SourceWall = { build, render };
})();
