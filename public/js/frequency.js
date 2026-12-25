/* 重要频点故障模式（来源：《重要频点故障模式.xlsx》）
   每个频点中断会影响该频点承载的频道，从而影响对应的播出画面格。 */
(function (root) {
  'use strict';

  const DEFS = [
    {
      id: '371',
      name: '371MHz',
      label: '371MHz 频点中断',
      channels: ['CCTV-1', 'CCTV-2', 'CCTV-3', 'CCTV-4', 'CCTV-5', 'CCTV-6', 'CCTV-7'],
      tiles: ['中一标清信源', '播出路中一', '播出路其他CCTV', '市公司回传']
    },
    {
      id: '379',
      name: '379MHz',
      label: '379MHz 频点中断',
      channels: ['CCTV-8', 'CGTN', 'CCTV-10', 'CCTV-11', 'CCTV-12', 'CCTV-15', 'CCTV-14'],
      tiles: ['播出路其他CCTV', '市公司回传']
    },
    {
      id: '387',
      name: '387MHz',
      label: '387MHz 频点中断',
      channels: ['CCTV-13', 'CETV-1', 'CCTV-17', 'CCTV-16高清', '淮安新闻综合', '淮安公共', '淮安影视娱乐'],
      tiles: ['播出路其他CCTV', '播出路淮安综合', '播出路其他频道', '市公司回传']
    },
    {
      id: '395',
      name: '395MHz',
      label: '395MHz 频点中断',
      channels: ['江苏卫视', '江苏城市', '江苏综艺', '江苏影视', '江苏教育', '江苏新闻频道', '江苏体育.休闲', '优漫卡通'],
      tiles: ['江苏卫视标清信源', '播出路江苏卫视', '播出路其他频道', '市公司回传']
    },
    {
      id: '403',
      name: '403MHz',
      label: '403MHz 频点中断',
      channels: ['涟水综合', '涟水综合高清'],
      tiles: ['涟水综合标清信源', '播出路涟水综合', '市公司回传']
    },
    {
      id: '283',
      name: '283MHz',
      label: '283MHz 频点中断',
      channels: ['湖北卫视高清', '江苏卫视高清', '北京卫视高清'],
      tiles: ['江苏卫视高清信源']
    },
    {
      id: '482',
      name: '482MHz',
      label: '482MHz 频点中断',
      channels: ['CCTV5+高清', 'CCTV-1高清', '中国之声', '经济之声', '音乐之声', '华夏之声', '国际广播电台', '中华之声', '民族之声'],
      tiles: ['中一高清信源', '播出路高清频道']
    }
  ];

  const IDS = DEFS.map((item) => item.id);

  function normalize(source) {
    if (!source) return [];
    const list = Array.isArray(source) ? source : String(source).split(/[,，\s]+/);
    const result = [];
    for (const item of list) {
      const id = String(item == null ? '' : item).trim().replace(/mhz/gi, '');
      if (id && IDS.indexOf(id) >= 0 && result.indexOf(id) < 0) result.push(id);
    }
    return result;
  }

  function label(id) {
    const def = DEFS.find((item) => item.id === id);
    return def ? def.label : id + 'MHz 频点中断';
  }

  function short(id) {
    const def = DEFS.find((item) => item.id === id);
    return def ? def.name : id + 'MHz';
  }

  const api = { DEFS, IDS, normalize, label, short };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SourceFrequency = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
