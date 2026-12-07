/* 共享画面模型：按《布局示意.xlsx》的 30×15 单元格布局与状态判定 */
(function () {
  'use strict';

  const TILES = [
    // 来自《布局示意.xlsx》：30 列 × 15 行，单元格宽高比 16:9
    { key: 'main1',        label: '中一主路信源',       area: '1 / 1 / 2 / 3',   group: 'main' },
    { key: 'main2',        label: '江苏卫视主路信源',   area: '1 / 3 / 2 / 6',   group: 'main' },
    { key: 'backup1',      label: '中一备路信源',       area: '2 / 1 / 3 / 3',   group: 'backup' },
    { key: 'backup2',      label: '江苏卫视备路信源',   area: '2 / 3 / 3 / 6',   group: 'backup' },
    { key: 'lsMain',       label: '涟水综合主路信源',   area: '3 / 1 / 4 / 3',   group: 'main' },
    { key: 'lsBackup',     label: '涟水综合备路信源',   area: '3 / 3 / 4 / 6',   group: 'backup' },
    { key: 'stb1',         label: '机顶盒中一',         area: '4 / 1 / 5 / 2',   group: 'stb', dense: true },
    { key: 'stb2',         label: '机顶盒江苏卫视',     area: '4 / 2 / 5 / 3',   group: 'stb', dense: true },
    { key: 'stb3',         label: '机顶盒涟水综合',     area: '4 / 3 / 5 / 4',   group: 'stb', dense: true },
    { key: 'stbIp',        label: 'IP机顶盒中一',       area: '4 / 4 / 5 / 6',   group: 'stb', dense: true },
    { key: 'sat1',         label: '中一卫星',           area: '5 / 1 / 6 / 2',   group: 'sat' },
    { key: 'sat2',         label: '江苏卫视卫星',       area: '5 / 2 / 6 / 3',   group: 'sat' },
    { key: 'monitor',      label: '信源监控',           area: '5 / 3 / 6 / 6',   kind: 'monitor' },
    { key: 'programMini',  label: '中一',               area: '6 / 1 / 7 / 2',   group: 'mini' },
    { key: 'cctv1',        label: '播出路其他CCTV',     area: '6 / 2 / 7 / 6',   group: 'delivery' },
    { key: 'cctv2',        label: '播出路其他CCTV',     area: '7 / 1 / 8 / 6',   group: 'delivery' },
    { key: 'other1',       label: '播出路其他频道',     area: '8 / 1 / 11 / 6',  group: 'delivery', sub: 'OTHER CH' },
    { key: 'other2',       label: '播出路其他频道',     area: '6 / 6 / 11 / 11', group: 'delivery' },
    { key: 'mainCenter',   label: '主路中一',           area: '1 / 6 / 6 / 11',  group: 'main', lg: true, sub: 'MAIN SIGNAL' },
    { key: 'program',      label: '播出路中一',         area: '1 / 11 / 11 / 21', group: 'fill', lg: true, sub: 'CH-01 · MAIN OUT' },
    { key: 'backupCenter', label: '备路中一',           area: '1 / 21 / 6 / 26', group: 'backup', lg: true, sub: 'BACKUP SIGNAL' },
    { key: 'backupMosaic', label: '备路多画面',         area: '1 / 26 / 6 / 31', group: 'backup', lg: true, sub: 'BACKUP MOSAIC' },
    { key: 'hd',           label: '播出路高清频道',     area: '6 / 21 / 11 / 26', group: 'delivery', sub: 'HD CHANNELS' },
    { key: 'otherSat',     label: '播出路其他卫视',     area: '6 / 26 / 11 / 31', group: 'delivery', sub: 'OTHER SATELLITE' },
    { key: 'pay',          label: '播出路付费频道',     area: '11 / 1 / 16 / 6',  group: 'delivery', sub: 'PAY TV' },
    { key: 'huaian',       label: '播出路淮安综合',     area: '11 / 6 / 16 / 11', group: 'delivery', sub: 'HUAIAN' },
    { key: 'lianshuiOut',  label: '播出路涟水综合',     area: '11 / 11 / 16 / 16', group: 'delivery', sub: 'LIANSHUI' },
    { key: 'switch',       label: '倒换状态',           area: '11 / 16 / 16 / 21', kind: 'switch' },
    { key: 'jiangsuOut',   label: '播出路江苏卫视',     area: '11 / 21 / 16 / 26', group: 'fill', sub: 'JIANGSU TV' },
    { key: 'backhaul',     label: '市公司回传',         area: '11 / 26 / 16 / 31', group: 'delivery', sub: 'RETURN FEED' }
  ];

  const FAULT_LABELS = {
    main: '主路中断',
    backup: '备路中断',
    satellite: '卫星信号中断'
  };

  function isOutputBroken(state) {
    return state.output === 'main' ? state.faults.main : state.faults.backup;
  }

  function computeTile(state, def) {
    const f = state.faults;
    let bad = false;
    let suffix = '';
    let fill = false;

    switch (def.group) {
      case 'main':
        bad = f.main;
        break;
      case 'backup':
        bad = f.backup;
        break;
      case 'sat':
        bad = f.satellite;
        break;
      case 'delivery':
        bad = isOutputBroken(state);
        break;
      case 'fill':
        // 播出路中一 / 播出路江苏卫视：主路异常优先备路垫播，其次卫星垫播
        if (state.output === 'main') {
          if (f.main) {
            if (!f.backup) {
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
        } else if (f.backup) {
          bad = true;
          suffix = f.main ? '（无卫星垫播）' : '（无垫播）';
        }
        break;
      case 'stb':
        // 机顶盒画面：支持备路垫播；涟水仅支持备路垫播
        if (state.output === 'main') {
          if (f.main) {
            if (!f.backup) {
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
        } else if (f.backup) {
          bad = true;
        }
        break;
      case 'mini':
        // 中一综合指示：跟随当前输出路，主路输出时可使用垫播
        if (state.output === 'main') {
          bad = f.main && f.backup && f.satellite;
        } else {
          bad = f.backup;
        }
        break;
      default:
        break;
    }

    return { bad, suffix, fill };
  }

  function activeFaultLabels(state) {
    return Object.keys(FAULT_LABELS)
      .filter((key) => state.faults[key])
      .map((key) => FAULT_LABELS[key]);
  }

  function outputStatus(state) {
    const f = state.faults;
    if (state.output === 'main') {
      if (!f.main) return { text: '输出正常 · 通道1', tone: 'ok' };
      if (!f.backup) return { text: '备路垫播 · 通道1', tone: 'warn' };
      if (!f.satellite) return { text: '卫星垫播 · 通道1', tone: 'warn' };
      return { text: '信号中断 · 通道1', tone: 'bad' };
    }
    if (!f.backup) return { text: '输出正常 · 通道2', tone: 'ok' };
    return { text: '信号中断 · 通道2', tone: 'bad' };
  }

  function impactText(state) {
    const f = state.faults;
    const isMain = state.output === 'main';
    const any = f.main || f.backup || f.satellite;

    if (!any) {
      return isMain
        ? '主路、备路、卫星信号均正常，当前输出主路（通道1）。'
        : '主路、备路、卫星信号均正常，当前输出备路（通道2）。';
    }

    const parts = [];
    if (isMain) {
      if (!f.main) {
        parts.push('主路输出正常。');
        if (f.backup) parts.push('备路中断，当前不影响主路输出。');
        if (f.satellite) parts.push('卫星信号中断，当前未启用卫星垫播。');
      } else if (!f.backup) {
        parts.push('主路中断，中一、江苏卫视及机顶盒启用备路垫播；其他频道信号中断。');
        if (f.satellite) parts.push('卫星信号中断，本次使用备路垫播。');
      } else if (!f.satellite) {
        parts.push('主路、备路中断，中一、江苏卫视及部分机顶盒启用卫星垫播；机顶盒涟水备路垫播异常，其他频道信号中断。');
      } else {
        parts.push('主路、备路、卫星信号均中断，无可用垫播，播出信号中断。');
      }
    } else {
      if (!f.backup) {
        parts.push(f.main ? '主路中断，已由备路承担输出。' : '备路输出正常。');
        if (f.satellite) parts.push('卫星信号中断，仅影响垫播源。');
      } else {
        parts.push(f.main
          ? '主路、备路中断，当前输出备路，无卫星垫播，播出信号中断。'
          : '备路中断，当前输出备路，无可用垫播，播出信号中断。');
        if (f.satellite) parts.push('卫星信号中断。');
      }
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
    computeTile,
    activeFaultLabels,
    outputStatus,
    impactText,
    summary,
    fillMode
  };
})();
