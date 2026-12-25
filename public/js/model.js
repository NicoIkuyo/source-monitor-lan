/* 共享画面模型：按《布局示意.xlsx》Sheet2 的 48×24 单元格布局与状态判定 */
(function () {
  'use strict';

  const TILES = [
    // 来自《布局示意.xlsx》Sheet2：48 列 × 24 行，单元格宽高比 16:9
    { key: 'main1',         label: '中一标清主路信源',     area: '1 / 1 / 3 / 3',     group: 'main', lines: ['中一标清', '主路信源'] },
    { key: 'main1Hd',       label: '中一高清主路信源',     area: '1 / 3 / 3 / 5',     group: 'main', lines: ['中一高清', '主路信源'] },
    { key: 'main2',         label: '江苏卫视标清主路信源', area: '1 / 5 / 3 / 7',     group: 'main', lines: ['江苏卫视标清', '主路信源'] },
    { key: 'main2Hd',       label: '江苏卫视高清主路信源', area: '1 / 7 / 3 / 9',     group: 'main', lines: ['江苏卫视高清', '主路信源'] },
    { key: 'mainCenter',    label: '中一主路',             area: '1 / 9 / 9 / 17',    group: 'main', lg: true, sub: 'MAIN SIGNAL' },
    { key: 'program',       label: '播出路中一',           area: '1 / 17 / 17 / 33',  group: 'fill', lg: true, sub: 'CH-01 · MAIN OUT' },
    { key: 'backupCenter',  label: '备路中一',             area: '1 / 33 / 9 / 41',   group: 'backup', lg: true, sub: 'BACKUP SIGNAL' },
    { key: 'backupMosaic',  label: '备路多画面',           area: '1 / 41 / 9 / 49',   group: 'backup', lg: true, sub: 'BACKUP MOSAIC' },
    { key: 'backup1',       label: '中一标清备路信源',     area: '3 / 1 / 5 / 3',     group: 'backup', lines: ['中一标清', '备路信源'] },
    { key: 'backup1Hd',     label: '中一高清备路信源',     area: '3 / 3 / 5 / 5',     group: 'backup', lines: ['中一高清', '备路信源'] },
    { key: 'backup2',       label: '江苏卫视标清备路信源', area: '3 / 5 / 5 / 7',     group: 'backup', lines: ['江苏卫视标清', '备路信源'] },
    { key: 'backup2Hd',     label: '江苏卫视高清备路信源', area: '3 / 7 / 5 / 9',     group: 'backup', lines: ['江苏卫视高清', '备路信源'] },
    { key: 'lsMain',        label: '涟水综合标清主路信源', area: '5 / 1 / 7 / 3',     group: 'main', lines: ['涟水综合标清', '主路信源'] },
    { key: 'lsMainHd',      label: '涟水综合高清主路信源', area: '5 / 3 / 7 / 5',     group: 'main',   lines: ['涟水综合高清', '主路信源'] },
    { key: 'lsBackup',      label: '涟水综合标清备路信源', area: '5 / 5 / 7 / 7',     group: 'backup', lines: ['涟水综合标清', '备路信源'] },
    { key: 'lsBackupHd',    label: '涟水综合高清备路信源', area: '5 / 7 / 7 / 9',     group: 'backup', lines: ['涟水综合高清', '备路信源'] },
    { key: 'sat1',          label: '中一卫星',             area: '7 / 1 / 9 / 3',     group: 'sat' },
    { key: 'sat2',          label: '江苏卫视卫星',         area: '7 / 3 / 9 / 5',     group: 'sat' },
    { key: 'monitor',       label: '信源监控',             area: '7 / 5 / 9 / 9',     kind: 'monitor' },
    { key: 'programMini',   label: '播出路中一',           area: '9 / 1 / 10 / 3',    group: 'fill' },
    { key: 'cctv1',         label: '播出路其他CCTV',       area: '9 / 3 / 10 / 9',    group: 'delivery' },
    { key: 'other1',        label: '播出路其他频道',       area: '9 / 9 / 17 / 17',   group: 'delivery', sub: 'OTHER CH' },
    { key: 'hd',            label: '播出路高清频道',       area: '9 / 33 / 17 / 41',  group: 'delivery', sub: 'HD CHANNELS' },
    { key: 'otherSat',      label: '播出路其他卫视',       area: '9 / 41 / 17 / 49',  group: 'delivery', sub: 'OTHER SATELLITE' },
    { key: 'cctv2',         label: '播出路其他CCTV',       area: '10 / 1 / 11 / 9',   group: 'delivery' },
    { key: 'other2',        label: '播出路其他频道',       area: '11 / 1 / 17 / 9',   group: 'delivery' },
    { key: 'pay',           label: '播出路付费频道',       area: '17 / 1 / 25 / 9',   group: 'delivery', sub: 'PAY TV' },
    { key: 'huaian',        label: '播出路淮安综合',       area: '17 / 9 / 25 / 17',  group: 'delivery', sub: 'HUAIAN' },
    { key: 'lianshuiOut',   label: '播出路涟水综合',       area: '17 / 17 / 25 / 25', group: 'delivery', sub: 'LIANSHUI' },
    { key: 'switch',        label: '倒换状态 通道1',        area: '17 / 25 / 25 / 33', kind: 'switch' },
    { key: 'jiangsuOut',    label: '播出路江苏卫视',       area: '17 / 33 / 25 / 41', group: 'fill', sub: 'JIANGSU TV' },
    { key: 'backhaul',      label: '市公司回传',           area: '17 / 41 / 25 / 49', group: 'delivery', sub: 'RETURN FEED' }
  ];

  const FAULT_LABELS = {
    main: '主路中断',
    backup: '备路中断',
    satellite: '卫星信号中断'
  };

  /* 频点 → 画面格分组（《重要频点故障模式.xlsx》） */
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

  function freqListOf(state, path) {
    const all = state.frequencies || {};
    const list = all[path];
    return Array.isArray(list) ? list : [];
  }

  function freqHit(list, group) {
    if (!group) return false;
    const ids = FREQ_GROUP_IDS[group];
    if (!ids) return false;
    for (const id of ids) {
      if (list.indexOf(id) >= 0) return true;
    }
    return false;
  }

  function freqGroupOf(def) {
    return FREQ_TILE_GROUPS[def.key] || null;
  }

  function freqShort(id) {
    return window.SourceFrequency ? window.SourceFrequency.short(id) : id + 'MHz';
  }

  function isOutputBroken(state) {
    return state.output === 'main' ? state.faults.main : state.faults.backup;
  }

  function computeTile(state, def) {
    const f = state.faults;
    let bad = false;
    let suffix = '';
    let fill = false;
    const freqGroup = freqGroupOf(def);
    const mainFreqHit = freqGroup ? freqHit(freqListOf(state, 'main'), freqGroup) : false;
    const backupFreqHit = freqGroup ? freqHit(freqListOf(state, 'backup'), freqGroup) : false;
    const outFreqHit = state.output === 'main' ? mainFreqHit : backupFreqHit;
    const anyFreqHit = mainFreqHit || backupFreqHit;

    switch (def.group) {
      case 'main':
        bad = f.main || mainFreqHit;
        break;
      case 'backup':
        bad = f.backup || backupFreqHit;
        break;
      case 'sat':
        bad = f.satellite;
        break;
      case 'delivery':
        // 播出路频道：输出路整体中断，或该频道所在频点在输出路中断
        // 市公司回传：任一频点（主路或备路）故障即显示异常
        bad = isOutputBroken(state) || outFreqHit || (freqGroup === 'backhaul' && anyFreqHit);
        break;
      case 'fill':
        // 播出路中一 / 播出路江苏卫视：主路异常优先备路垫播，其次卫星垫播
        if (state.output === 'main') {
          if (f.main || mainFreqHit) {
            if (!f.backup && !backupFreqHit) {
              fill = true;
              suffix = '（备路垫播）';
            } else if (!f.satellite) {
              fill = true;
              suffix = '（卫星垫播）';
            } else {
              bad = true;
              suffix = '（卫星垫播异常）';
            }
          }
        } else if (f.backup || backupFreqHit) {
          bad = true;
          suffix = (f.main || mainFreqHit) ? '（无卫星垫播）' : '（无垫播）';
        }
        break;
      case 'stb':
        // 机顶盒画面：支持备路垫播；涟水仅支持备路垫播
        if (state.output === 'main') {
          if (f.main || mainFreqHit) {
            if (!f.backup && !backupFreqHit) {
              fill = true;
              suffix = '（备路垫播）';
            } else if (!f.satellite) {
              if (def.key === 'stb3') {
                bad = true;
                suffix = '（备路垫播异常）';
              } else {
                fill = true;
                suffix = '（卫星垫播）';
              }
            } else {
              bad = true;
            }
          }
        } else if (f.backup || backupFreqHit) {
          bad = true;
        }
        break;
      case 'mini':
        // 中一综合指示：跟随当前输出路，主路输出时可使用垫播
        if (state.output === 'main') {
          bad = (f.main || mainFreqHit) && (f.backup || backupFreqHit) && f.satellite;
        } else {
          bad = f.backup || backupFreqHit;
        }
        break;
      default:
        break;
    }

    return { bad, suffix, fill };
  }

  function activeFaultLabels(state) {
    const labels = Object.keys(FAULT_LABELS)
      .filter((key) => state.faults[key])
      .map((key) => FAULT_LABELS[key]);
    freqListOf(state, 'main').forEach((id) => labels.push('主路 ' + freqShort(id) + ' 频点中断'));
    freqListOf(state, 'backup').forEach((id) => labels.push('备路 ' + freqShort(id) + ' 频点中断'));
    return labels;
  }

  function outputStatus(state) {
    const f = state.faults;
    const outFreq = freqListOf(state, state.output);
    if (state.output === 'main') {
      if (!f.main) {
        if (outFreq.length) return { text: '部分频点中断 · 通道1', tone: 'warn' };
        return { text: '输出正常 · 通道1', tone: 'ok' };
      }
      if (!f.backup) return { text: '备路垫播 · 通道1', tone: 'warn' };
      if (!f.satellite) return { text: '卫星垫播 · 通道1', tone: 'warn' };
      return { text: '信号中断 · 通道1', tone: 'bad' };
    }
    if (!f.backup) {
      if (outFreq.length) return { text: '部分频点中断 · 通道2', tone: 'warn' };
      return { text: '输出正常 · 通道2', tone: 'ok' };
    }
    return { text: '信号中断 · 通道2', tone: 'bad' };
  }

  function impactText(state) {
    const f = state.faults;
    const isMain = state.output === 'main';
    const mainFreq = freqListOf(state, 'main');
    const backupFreq = freqListOf(state, 'backup');
    const freqParts = [];
    if (mainFreq.length) freqParts.push('主路频点中断：' + mainFreq.map(freqShort).join('、') + '。');
    if (backupFreq.length) freqParts.push('备路频点中断：' + backupFreq.map(freqShort).join('、') + '。');
    const any = f.main || f.backup || f.satellite || mainFreq.length || backupFreq.length;

    if (!any) {
      return isMain
        ? '主路、备路、卫星信号均正常，当前输出主路（通道1）。'
        : '主路、备路、卫星信号均正常，当前输出备路（通道2）。';
    }

    const parts = [];
    if (isMain) {
      if (!f.main) {
        parts.push(mainFreq.length ? '主路部分频点中断。' : '主路输出正常。');
        if (f.backup) parts.push('备路中断，当前不影响主路输出。');
        if (f.satellite) parts.push('卫星信号中断，当前未启用卫星垫播。');
      } else if (!f.backup) {
        parts.push('主路中断，中一、江苏卫视启用备路垫播；其他频道信号中断。');
        if (f.satellite) parts.push('卫星信号中断，本次使用备路垫播。');
      } else if (!f.satellite) {
        parts.push('主路、备路中断，中一、江苏卫视启用卫星垫播；其他频道信号中断。');
      } else {
        parts.push('主路、备路、卫星信号均中断，无可用垫播，播出信号中断。');
      }
    } else {
      if (!f.backup) {
        parts.push(f.main
          ? '主路中断，已由备路承担输出。'
          : (backupFreq.length ? '备路部分频点中断。' : '备路输出正常。'));
        if (f.satellite) parts.push('卫星信号中断，仅影响垫播源。');
      } else {
        parts.push(f.main
          ? '主路、备路中断，当前输出备路，无卫星垫播，播出信号中断。'
          : '备路中断，当前输出备路，无可用垫播，播出信号中断。');
        if (f.satellite) parts.push('卫星信号中断。');
      }
    }
    if (freqParts.length) {
      parts.push(freqParts.join(''));
      parts.push('受影响画面格按所在频点显示中断；中一可用时按备路/卫星垫播显示。');
    }
    return parts.join('');
  }

  function summary(state) {
    let bad = 0;
    let fill = 0;
    let total = 0;
    for (const def of TILES) {
      if (def.kind === 'monitor' || def.kind === 'switch') continue;
      total += 1;
      const status = computeTile(state, def);
      if (status.bad) bad += 1;
      if (status.fill) fill += 1;
    }
    return { bad, fill, total, faultCount: activeFaultLabels(state).length };
  }

  function fillMode(state) {
    const f = state.faults;
    if (state.output === 'main') {
      if (!f.main) return '—';
      if (!f.backup) return '备路垫播';
      if (!f.satellite) return '卫星垫播';
      return '无可用垫播';
    }
    if (!f.backup) return '—';
    return f.main ? '无卫星垫播' : '无垫播';
  }

  window.SourceModel = {
    TILES,
    FAULT_LABELS,
    FREQ_TILE_GROUPS,
    freqGroupOf,
    freqListOf,
    freqHit,
    computeTile,
    activeFaultLabels,
    outputStatus,
    impactText,
    summary,
    fillMode
  };
})();
