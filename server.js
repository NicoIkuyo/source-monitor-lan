'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const FREQ = require('./public/js/frequency.js');

const PORT = Number.parseInt(process.env.PORT || '8080', 10) || 8080;
const HOST = '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const BODY_LIMIT = 64 * 1024;
const MAX_LOG = 30;
const MAX_SCREEN_LOG = 1000;

const FAULT_LABELS = {
  main: '主路中断',
  backup: '备路中断',
  satellite: '卫星信号中断'
};

/* 频点 → 画面格分组（与 public/js/model.js 保持一致） */
const FREQ_TILE_GROUPS = {
  main1: 'zhongyiSd',
  backup1: 'zhongyiSd',
  program: 'zhongyiSd',
  programMini: 'zhongyiSd',
  main1Hd: 'zhongyiHd',
  backup1Hd: 'zhongyiHd',
  hd: 'zhongyiHd',
  main2: 'jiangsuSd',
  backup2: 'jiangsuSd',
  jiangsuOut: 'jiangsuSd',
  main2Hd: 'jiangsuHd',
  backup2Hd: 'jiangsuHd',
  lsMain: 'lianshuiSd',
  lsBackup: 'lianshuiSd',
  lianshuiOut: 'lianshuiSd',
  cctv1: 'cctv',
  cctv2: 'cctv',
  other1: 'other',
  other2: 'other',
  huaian: 'huaian',
  backhaul: 'backhaul'
};

const FREQ_GROUP_IDS = {
  zhongyiSd: ['371'],
  zhongyiHd: ['482'],
  jiangsuSd: ['395'],
  jiangsuHd: ['283'],
  lianshuiSd: ['403'],
  cctv: ['371', '379', '387'],
  other: ['387', '395'],
  huaian: ['387'],
  backhaul: ['371', '379', '387', '395', '403']
};

/* 画面格定义：与 public/js/model.js 的 32 个格子保持一致（《布局示意.xlsx》Sheet2） */
const TILE_DEFS = [
  { key: 'main1', label: '中一标清主路信源', group: 'main' },
  { key: 'main1Hd', label: '中一高清主路信源', group: 'main' },
  { key: 'main2', label: '江苏卫视标清主路信源', group: 'main' },
  { key: 'main2Hd', label: '江苏卫视高清主路信源', group: 'main' },
  { key: 'mainCenter', label: '中一主路', group: 'main' },
  { key: 'program', label: '播出路中一', group: 'fill' },
  { key: 'backupCenter', label: '备路中一', group: 'backup' },
  { key: 'backupMosaic', label: '备路多画面', group: 'backup' },
  { key: 'backup1', label: '中一标清备路信源', group: 'backup' },
  { key: 'backup1Hd', label: '中一高清备路信源', group: 'backup' },
  { key: 'backup2', label: '江苏卫视标清备路信源', group: 'backup' },
  { key: 'backup2Hd', label: '江苏卫视高清备路信源', group: 'backup' },
  { key: 'lsMain', label: '涟水综合标清主路信源', group: 'main' },
  { key: 'lsMainHd', label: '涟水综合高清主路信源', group: 'main' },
  { key: 'lsBackup', label: '涟水综合标清备路信源', group: 'backup' },
  { key: 'lsBackupHd', label: '涟水综合高清备路信源', group: 'backup' },
  { key: 'sat1', label: '中一卫星', group: 'sat' },
  { key: 'sat2', label: '江苏卫视卫星', group: 'sat' },
  { key: 'monitor', label: '信源监控', group: 'monitor' },
  { key: 'programMini', label: '播出路中一', group: 'fill' },
  { key: 'cctv1', label: '播出路其他CCTV', group: 'delivery' },
  { key: 'other1', label: '播出路其他频道', group: 'delivery' },
  { key: 'hd', label: '播出路高清频道', group: 'delivery' },
  { key: 'otherSat', label: '播出路其他卫视', group: 'delivery' },
  { key: 'cctv2', label: '播出路其他CCTV', group: 'delivery' },
  { key: 'other2', label: '播出路其他频道', group: 'delivery' },
  { key: 'pay', label: '播出路付费频道', group: 'delivery' },
  { key: 'huaian', label: '播出路淮安综合', group: 'delivery' },
  { key: 'lianshuiOut', label: '播出路涟水综合', group: 'delivery' },
  { key: 'switch', label: '倒换状态 通道1', group: 'switch' },
  { key: 'jiangsuOut', label: '播出路江苏卫视', group: 'fill' },
  { key: 'backhaul', label: '市公司回传', group: 'delivery' }
];

const tileState = Object.create(null);
const tileSince = Object.create(null);
const tileFreqCaused = Object.create(null);
const freqSince = { main: Object.create(null), backup: Object.create(null) };

const RANDOM_SETS = [
  { main: true, backup: false, satellite: false },
  { main: false, backup: true, satellite: false },
  { main: false, backup: false, satellite: true },
  { main: true, backup: true, satellite: false },
  { main: true, backup: true, satellite: true }
];

const state = {
  faults: { main: false, backup: false, satellite: false },
  frequencies: { main: [], backup: [] },
  output: 'main',
  switches: { a: 'main', b: 'main' },
  outages: {
    zhongyi: { interrupted: false, since: null, last: null, lastDuration: 0 },
    others: { interrupted: false, since: null, last: null, lastDuration: 0 }
  },
  version: 0,
  updatedAt: Date.now(),
  log: [
    { ts: Date.now(), actor: 'system', text: '系统启动，等待设备接入' }
  ],
  screenLog: []
};

const clients = new Map();
let nextClientId = 1;

/* --------------------------------------------------------------------------
   基础工具
   -------------------------------------------------------------------------- */

function publicState() {
  return {
    faults: { ...state.faults },
    frequencies: {
      main: [...state.frequencies.main],
      backup: [...state.frequencies.backup]
    },
    output: state.output,
    switches: { ...state.switches },
    outages: {
      zhongyi: { ...state.outages.zhongyi },
      others: { ...state.outages.others }
    },
    version: state.version,
    updatedAt: state.updatedAt,
    log: state.log.slice(0, MAX_LOG),
    screenLog: state.screenLog.slice(0, MAX_SCREEN_LOG),
    serverTime: Date.now()
  };
}

function activeFaultLabels(faults) {
  return Object.keys(FAULT_LABELS)
    .filter((key) => faults[key])
    .map((key) => FAULT_LABELS[key]);
}

function freqListOf(path) {
  const list = state.frequencies[path];
  return Array.isArray(list) ? list : [];
}

function freqHit(list, group) {
  if (!group) return false;
  const ids = FREQ_GROUP_IDS[group];
  if (!ids) return false;
  return ids.some((id) => list.indexOf(id) >= 0);
}

function freqGroupOf(def) {
  return FREQ_TILE_GROUPS[def.key] || null;
}

function pushLog(actor, text) {
  state.log.unshift({ ts: Date.now(), actor, text });
  if (state.log.length > MAX_LOG) state.log.length = MAX_LOG;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function clockText(ts) {
  const d = new Date(ts);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
}

function durationText(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
}

function pushScreenLog(entry) {
  state.screenLog.unshift(entry);
  if (state.screenLog.length > MAX_SCREEN_LOG) state.screenLog.length = MAX_SCREEN_LOG;
}

function frequencyChannelsForId(id) {
  const def = FREQ.DEFS.find((item) => item.id === id);
  return def ? def.channels : [];
}

/* 频点故障在切换端按“具体频道”记录；恢复时沿用频点开始故障的时间 */
function applyFrequencies(next) {
  const now = Date.now();
  for (const pathKey of ['main', 'backup']) {
    const previous = state.frequencies[pathKey] || [];
    const nextList = Array.isArray(next[pathKey]) ? next[pathKey] : [];
    for (const id of previous) {
      if (nextList.indexOf(id) >= 0) continue;
      const since = freqSince[pathKey][id] || null;
      delete freqSince[pathKey][id];
      const channels = frequencyChannelsForId(id);
      const seconds = since ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
      /* 倒序入栈，让 screenLog 中频道按表格从上到下的顺序显示 */
      for (let index = channels.length - 1; index >= 0; index -= 1) {
        const channel = channels[index];
        pushScreenLog({
          ts: now,
          actor: 'screen',
          type: 'recover',
          key: 'freq:' + pathKey + ':' + id + ':' + channel,
          frequency: id,
          path: pathKey,
          channel,
          text: channel + ' 恢复' + (since
            ? '（故障 ' + clockText(since) + '，持续 ' + durationText(seconds) + '）'
            : '')
        });
      }
    }
    for (const id of nextList) {
      if (previous.indexOf(id) >= 0) continue;
      freqSince[pathKey][id] = now;
      const channels = frequencyChannelsForId(id);
      for (let index = channels.length - 1; index >= 0; index -= 1) {
        const channel = channels[index];
        pushScreenLog({
          ts: now,
          actor: 'screen',
          type: 'fault',
          key: 'freq:' + pathKey + ':' + id + ':' + channel,
          frequency: id,
          path: pathKey,
          channel,
          text: channel + ' 故障'
        });
      }
    }
    state.frequencies[pathKey] = nextList.slice();
  }
}

function isOutputBroken() {
  return state.output === 'main' ? !!state.faults.main : !!state.faults.backup;
}

function tileBad(def) {
  const f = state.faults;
  const outPath = state.output === 'backup' ? 'backup' : 'main';
  const outFreq = freqListOf(outPath);
  const mainFreq = freqListOf('main');
  const backupFreq = freqListOf('backup');
  const group = freqGroupOf(def);
  const outBroken = outPath === 'main' ? !!f.main : !!f.backup;
  const mainBroken = !!f.main;
  const backupBroken = !!f.backup;
  const outSourceOk = !outBroken && !freqHit(outFreq, group);
  const mainSourceOk = !mainBroken && !freqHit(mainFreq, group);
  const backupSourceOk = !backupBroken && !freqHit(backupFreq, group);
  const anyFreqHit = freqHit(mainFreq, group) || freqHit(backupFreq, group);

  switch (def.group) {
    case 'main':
      return !mainSourceOk;
    case 'backup':
      return !backupSourceOk;
    case 'sat':
      return !!f.satellite;
    case 'delivery':
      // 市公司回传：主路或备路任一“影响画面格含市公司回传”的频点故障即异常
      return !outSourceOk || (group === 'backhaul' && anyFreqHit);
    case 'fill':
      if (outSourceOk) return false;
      if (outPath === 'main') return !backupSourceOk && !!f.satellite;
      return true;
    case 'stb':
      if (outSourceOk) return false;
      if (outPath !== 'main') return true;
      if (def.key === 'stb3') return !backupSourceOk;
      return !backupSourceOk && !!f.satellite;
    case 'mini':
      if (outSourceOk) return false;
      if (outPath === 'main') return !backupSourceOk && !!f.satellite;
      return true;
    default:
      return false;
  }
}

/* 当前频点故障中，命中该画面格所在频点分组的频点 id */
function activeFrequencyIdsForTile(def) {
  const group = freqGroupOf(def);
  if (!group) return [];
  const allowed = FREQ_GROUP_IDS[group] || [];
  const outPath = state.output === 'backup' ? 'backup' : 'main';
  const mainFreq = freqListOf('main');
  const backupFreq = freqListOf('backup');
  const outFreq = outPath === 'main' ? mainFreq : backupFreq;
  let pool;
  if (def.group === 'main') pool = mainFreq;
  else if (def.group === 'backup') pool = backupFreq;
  else if (def.group === 'delivery') pool = group === 'backhaul' ? mainFreq.concat(backupFreq) : outFreq;
  else if (def.group === 'fill' || def.group === 'stb' || def.group === 'mini') pool = outFreq;
  else return [];
  const ids = [];
  for (const id of pool) {
    if (allowed.indexOf(id) >= 0 && ids.indexOf(id) < 0) ids.push(id);
  }
  return ids;
}

/* 每次故障/输出变化后，按每个画面格的最终状态记录故障、恢复 */
function syncScreenEvents() {
  const now = Date.now();
  for (const def of TILE_DEFS) {
    if (def.group === 'monitor' || def.group === 'switch') continue;
    const bad = tileBad(def);
    const previous = !!tileState[def.key];
    if (bad && !previous) {
      tileState[def.key] = true;
      tileSince[def.key] = now;
      const freqIds = activeFrequencyIdsForTile(def);
      if (freqIds.length) {
        /* 频点故障的故障/恢复由 applyFrequencies 按频道记录，画面格记录不再重复 */
        tileFreqCaused[def.key] = true;
      } else {
        delete tileFreqCaused[def.key];
        pushScreenLog({
          ts: now,
          actor: 'screen',
          type: 'fault',
          key: def.key,
          text: def.label + ' 故障'
        });
      }
    } else if (!bad && previous) {
      const since = tileSince[def.key];
      const seconds = since ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
      tileState[def.key] = false;
      delete tileSince[def.key];
      const wasFreqCaused = !!tileFreqCaused[def.key];
      delete tileFreqCaused[def.key];
      if (!wasFreqCaused) {
        pushScreenLog({
          ts: now,
          actor: 'screen',
          type: 'recover',
          key: def.key,
          text: def.label + ' 恢复'
            + (since ? '（故障 ' + clockText(since) + '，持续 ' + durationText(seconds) + '）' : '')
        });
      }
    }
  }
}

function touchState() {
  state.version += 1;
  state.updatedAt = Date.now();
}

function computeOutages() {
  const f = state.faults;
  const outPath = state.output === 'backup' ? 'backup' : 'main';
  const outFreq = freqListOf(outPath);
  const mainFreq = freqListOf('main');
  const backupFreq = freqListOf('backup');
  const outBroken = outPath === 'main' ? !!f.main : !!f.backup;
  const zhongyiOutBroken = outBroken || freqHit(outFreq, 'zhongyiSd');
  const mainZhongyiBroken = !!f.main || freqHit(mainFreq, 'zhongyiSd');
  const backupZhongyiBroken = !!f.backup || freqHit(backupFreq, 'zhongyiSd');
  return {
    zhongyi: outPath === 'main'
      ? mainZhongyiBroken && backupZhongyiBroken && !!f.satellite
      : zhongyiOutBroken,
    others: outBroken || outFreq.length > 0
  };
}

function refreshOutages() {
  const next = computeOutages();
  const now = Date.now();
  ['zhongyi', 'others'].forEach((key) => {
    const item = state.outages[key];
    if (next[key]) {
      if (!item.interrupted) {
        item.since = now;
        item.last = now;
      }
      item.interrupted = true;
    } else {
      if (item.interrupted) {
        item.last = item.since;
        item.lastDuration = item.since
          ? Math.max(0, Math.floor((now - item.since) / 1000))
          : 0;
        item.since = null;
      }
      item.interrupted = false;
    }
  });
}

function sendJson(res, code, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        reject(Object.assign(new Error('请求体过大'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(Object.assign(new Error('请求体不是合法 JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function sanitizeRole(role) {
  return ['fault', 'switch', 'launcher'].includes(role) ? role : 'other';
}

function sameFaults(a, b) {
  return a.main === b.main && a.backup === b.backup && a.satellite === b.satellite;
}

/* --------------------------------------------------------------------------
   SSE 推送
   -------------------------------------------------------------------------- */

function sendEvent(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch (err) {
    /* 断开的连接会在 close 事件中清理 */
  }
}

function broadcast(event, data) {
  for (const client of clients.values()) {
    sendEvent(client.res, event, data);
  }
}

function broadcastState() {
  broadcast('state', publicState());
}

function presenceSnapshot() {
  const snapshot = { total: clients.size, fault: 0, switch: 0, launcher: 0, other: 0, updatedAt: Date.now() };
  for (const client of clients.values()) {
    snapshot[client.role] = (snapshot[client.role] || 0) + 1;
  }
  return snapshot;
}

function broadcastPresence() {
  broadcast('presence', presenceSnapshot());
}

/* --------------------------------------------------------------------------
   API 处理
   -------------------------------------------------------------------------- */

function randomFaultSet() {
  const current = state.faults;
  const candidates = RANDOM_SETS.filter((item) => !sameFaults(item, current));
  const pool = candidates.length ? candidates : RANDOM_SETS;
  return pool[Math.floor(Math.random() * pool.length)];
}

async function handleApi(req, res, pathname) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/api/state') {
    sendJson(res, 200, { ok: true, state: publicState() });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/info') {
    sendJson(res, 200, {
      ok: true,
      port: PORT,
      hostname: os.hostname(),
      addresses: getLanAddresses(),
      state: publicState()
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/events') {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const role = sanitizeRole(url.searchParams.get('role'));
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*'
    });
    res.write('retry: 1500\n\n');

    const client = { id: nextClientId++, res, role };
    clients.set(client.id, client);

    sendEvent(res, 'state', publicState());
    broadcastPresence();

    const cleanup = () => {
      if (clients.delete(client.id)) {
        broadcastPresence();
      }
    };
    req.on('close', cleanup);
    req.on('error', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: '不支持的请求方法' });
    return;
  }

  let body;
  try {
    body = await readJson(req);
  } catch (err) {
    sendJson(res, err.status || 400, { ok: false, error: err.message || '请求解析失败' });
    return;
  }

  const actor = sanitizeRole(body.role);
  const logActor = actor === 'other' ? 'system' : actor;

  if (pathname === '/api/fault/frequency') {
    const target = body.path === 'backup' ? 'backup' : body.path === 'main' ? 'main' : null;
    if (!target) {
      sendJson(res, 400, { ok: false, error: '请选择主路或备路' });
      return;
    }
    const list = FREQ.normalize(body.frequencies);
    const next = { main: [...state.frequencies.main], backup: [...state.frequencies.backup] };
    next[target] = list;
    applyFrequencies(next);
    refreshOutages();
    syncScreenEvents();
    const pathName = target === 'main' ? '主路' : '备路';
    const text = list.length
      ? pathName + '频点故障：' + list.map((id) => FREQ.short(id)).join('、')
      : '清除' + pathName + '频点故障';
    pushLog(logActor, text);
    touchState();
    broadcastState();
    sendJson(res, 200, { ok: true, state: publicState(), message: text });
    return;
  }

  if (pathname === '/api/fault/random') {
    const next = randomFaultSet();
    state.faults = { ...next };
    applyFrequencies({ main: [], backup: [] });
    refreshOutages();
    syncScreenEvents();
    const labels = activeFaultLabels(next);
    pushLog(logActor, '生成随机故障：' + labels.join('、'));
    touchState();
    broadcastState();
    sendJson(res, 200, { ok: true, state: publicState(), message: labels.join('、') });
    return;
  }

  if (pathname === '/api/fault/custom') {
    const source = body && body.faults ? body.faults : {};
    const next = {
      main: !!source.main,
      backup: !!source.backup,
      satellite: !!source.satellite
    };
    if (!next.main && !next.backup && !next.satellite) {
      sendJson(res, 400, { ok: false, error: '请至少选择一项故障' });
      return;
    }
    state.faults = next;
    applyFrequencies({ main: [], backup: [] });
    refreshOutages();
    syncScreenEvents();
    pushLog(logActor, '设置指定故障：' + activeFaultLabels(next).join('、'));
    touchState();
    broadcastState();
    sendJson(res, 200, { ok: true, state: publicState(), message: activeFaultLabels(next).join('、') });
    return;
  }

  if (pathname === '/api/switch') {
    const channel = body.channel;
    const path = body.path;
    if (!['a', 'b'].includes(channel) || !['main', 'backup'].includes(path)) {
      sendJson(res, 400, { ok: false, error: 'A/B 通道或目标路参数无效' });
      return;
    }
    if (state.switches[channel] === path) {
      sendJson(res, 200, { ok: true, state: publicState(), switched: false });
      return;
    }

    state.switches[channel] = path;
    let switched = false;

    if (state.switches.a === state.switches.b && state.output !== state.switches.a) {
      state.output = state.switches.a;
      switched = true;
      refreshOutages();
      syncScreenEvents();
      pushLog(logActor, '输出切换至' + (state.output === 'main' ? '主路（通道1）' : '备路（通道2）'));
    } else {
      refreshOutages();
    }

    touchState();
    broadcastState();
    sendJson(res, 200, {
      ok: true,
      switched,
      state: publicState(),
      message: switched
        ? '输出切换至' + (state.output === 'main' ? '主路（通道1）' : '备路（通道2）')
        : 'A/B 未同步，播出路保持不变'
    });
    return;
  }

  if (pathname === '/api/output') {
    if (body.output !== 'main' && body.output !== 'backup') {
      sendJson(res, 400, { ok: false, error: '输出路参数无效' });
      return;
    }
    const outputChanged = state.output !== body.output;
    const switchesChanged = state.switches.a !== body.output || state.switches.b !== body.output;
    state.output = body.output;
    state.switches = { a: body.output, b: body.output };
    refreshOutages();
    syncScreenEvents();
    if (outputChanged) {
      pushLog(logActor, '输出切换至' + (body.output === 'main' ? '主路（通道1）' : '备路（通道2）'));
    }
    if (outputChanged || switchesChanged) {
      touchState();
      broadcastState();
    }
    sendJson(res, 200, { ok: true, state: publicState() });
    return;
  }

  if (pathname === '/api/reset') {
    state.faults = { main: false, backup: false, satellite: false };
    applyFrequencies({ main: [], backup: [] });
    state.output = 'main';
    state.switches = { a: 'main', b: 'main' };
    state.outages = {
      zhongyi: { interrupted: false, since: null, last: null, lastDuration: 0 },
      others: { interrupted: false, since: null, last: null, lastDuration: 0 }
    };
    syncScreenEvents();
    pushLog(logActor, '全部复位：故障清除，输出恢复主路');
    touchState();
    broadcastState();
    sendJson(res, 200, { ok: true, state: publicState() });
    return;
  }

  sendJson(res, 404, { ok: false, error: '接口不存在' });
}

/* --------------------------------------------------------------------------
   静态文件
   -------------------------------------------------------------------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const ROUTES = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/fault': 'fault.html',
  '/fault.html': 'fault.html',
  '/switch': 'switch.html',
  '/switch.html': 'switch.html'
};

function serveStatic(req, res, pathname) {
  let route = pathname;
  if (route.length > 1) route = route.replace(/\/+$/, '');
  const relative = ROUTES[route] || route.replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, relative);

  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><meta charset="utf-8"><title>404</title><body style="background:#06090a;color:#e4efed;font-family:sans-serif;padding:40px"><h1>404</h1><p>页面不存在。</p><p><a style="color:#46b6f2" href="/">返回导航页</a></p></body>');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const isAsset = relative.startsWith('assets/');
    fs.readFile(filePath, (readErr, data) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('500 Internal Server Error');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': data.length,
        'Cache-Control': isAsset ? 'public, max-age=86400' : 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(data);
    });
  });
}

/* --------------------------------------------------------------------------
   启动
   -------------------------------------------------------------------------- */

function getLanAddresses() {
  const result = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        result.push(net.address);
      }
    }
  }
  return [...new Set(result)];
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname);
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Bad Request');
    return;
  }

  if (pathname.startsWith('/api/')) {
    handleApi(req, res, pathname).catch((err) => {
      console.error('[API]', err);
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: '服务器内部错误' });
      } else {
        try { res.end(); } catch (e) { /* ignore */ }
      }
    });
    return;
  }

  serveStatic(req, res, pathname);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n[启动失败] 端口 ${PORT} 已被占用。`);
    console.error(`可以换一个端口启动，例如：`);
    console.error(`  set PORT=8081 && node server.js`);
    console.error(`  (PowerShell: $env:PORT=8081; node server.js)\n`);
  } else {
    console.error('[启动失败]', err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const addresses = getLanAddresses();
  console.log('');
  console.log('============================================================');
  console.log('  信源监控系统 · 双设备联机版');
  console.log('  一台设备生成故障，另一台设备切换信号');
  console.log('============================================================');
  console.log(`  本机导航页:  http://localhost:${PORT}/`);
  console.log(`  故障注入端:  http://localhost:${PORT}/fault`);
  console.log(`  信号切换端:  http://localhost:${PORT}/switch`);
  console.log('');
  if (addresses.length) {
    console.log('  局域网访问地址（另一台设备请使用以下地址）:');
    for (const ip of addresses) {
      console.log(`    http://${ip}:${PORT}/`);
    }
  } else {
    console.log('  未检测到局域网 IPv4 地址，请检查网络连接。');
  }
  console.log('');
  console.log('  提示: 两台设备需在同一局域网；如被防火墙拦截，请允许 Node.js 访问专用网络。');
  console.log('  按 Ctrl+C 停止服务。');
  console.log('============================================================');
  console.log('');
});

const heartbeat = setInterval(() => {
  let removed = false;
  for (const client of clients.values()) {
    if (client.res.destroyed || client.res.writableEnded) {
      clients.delete(client.id);
      removed = true;
      continue;
    }
    try {
      client.res.write(': ping\n\n');
    } catch (err) {
      clients.delete(client.id);
      removed = true;
    }
  }
  if (removed) broadcastPresence();
}, 20000);
heartbeat.unref();

function shutdown() {
  console.log('\n正在关闭服务...');
  for (const client of clients.values()) {
    try { client.res.end(); } catch (err) { /* ignore */ }
  }
  clients.clear();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1200).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
