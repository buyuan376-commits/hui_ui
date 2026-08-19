/* 原型交互桥接：用 localStorage 作为单一数据源，跨页面共享工单与消息（仅用于设计演示，非生产实现）
 * 数据结构与 PRD A5 一致：
 *   Ticket{ id, author, title, status, category, updated_at, source, messages:[Message] }
 *   Message{ sender:'author'|'ai'|'agent', text, refs? }
 *   status: ai_processing | pending_agent | agent_processing | closed
 */
(function (global) {
  'use strict';
  var KEY = 'mangaCS.tickets.v2';
  var SEQ = 'mangaCS.seq.v2';

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; }
    catch (e) { return []; }
  }
  function write(list) { localStorage.setItem(KEY, JSON.stringify(list)); }

  function nextId() {
    var n = parseInt(localStorage.getItem(SEQ) || '1050', 10) + 1;
    localStorage.setItem(SEQ, String(n));
    return n;
  }

  function nowLabel() {
    var d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function touch(t) { t.updated_at = '刚刚 ' + nowLabel(); }

  var Store = {
    KEY: KEY,
    list: read,

    // 首次进入时灌入演示数据
    seedIfEmpty: function (seed) {
      if (read().length === 0) {
        write(seed);
        var maxId = seed.reduce(function (m, t) { return Math.max(m, parseInt(t.id, 10) || 0); }, 1050);
        localStorage.setItem(SEQ, String(maxId));
      }
    },

    getById: function (id) {
      return read().filter(function (t) { return String(t.id) === String(id); })[0] || null;
    },

    // 作者发起新会话
    create: function (title) {
      var list = read();
      var t = {
        id: nextId(), author: '林清欢', title: title || '新的咨询',
        status: 'ai_processing', category: '待分类',
        updated_at: '刚刚 ' + nowLabel(), source: '作者发起', messages: []
      };
      list.unshift(t);
      write(list);
      return t;
    },

    addMessage: function (id, msg) {
      var list = read();
      list.forEach(function (t) {
        if (String(t.id) === String(id)) { t.messages.push(msg); touch(t); }
      });
      write(list);
    },

    update: function (id, patch) {
      var list = read();
      list.forEach(function (t) {
        if (String(t.id) === String(id)) { Object.keys(patch).forEach(function (k) { t[k] = patch[k]; }); touch(t); }
      });
      write(list);
    },

    transferToAgent: function (id) {
      this.update(id, { status: 'pending_agent', source: 'AI 转人工' });
    },
    accept: function (id) { this.update(id, { status: 'agent_processing' }); },
    close: function (id) { this.update(id, { status: 'closed' }); },

    remove: function (id) {
      write(read().filter(function (t) { return String(t.id) !== String(id); }));
    },

    pendingCount: function () {
      return read().filter(function (t) { return t.status === 'pending_agent'; }).length;
    },

    // 状态 → 标签渲染
    tagHtml: function (status) {
      switch (status) {
        case 'pending_agent': return '<span class="tag pending">待接单</span>';
        case 'agent_processing': return '<span class="tag processing">座席处理中</span>';
        case 'closed': return '<span class="tag closed">已结束</span>';
        default: return '<span class="tag ai">AI处理中</span>';
      }
    }
  };

  // 演示种子数据（作者端默认 3 条工单，含完整对话）
  global.MANGA_SEED = [
    {
      id: 1042, author: '林清欢', title: '交稿格式问题', status: 'ai_processing',
      category: '合同/交稿', updated_at: '刚刚', source: '作者发起',
      messages: [
        { sender: 'author', text: '请问彩漫的交稿分辨率有什么要求？' },
        { sender: 'ai', text: '彩色漫画交稿要求：分辨率不低于 350 DPI，色彩模式 CMYK，单页尺寸建议 210×285mm（含 3mm 出血）。文件格式提交 PSD 或 TIFF。', refs: '📎 引用：《交稿规则手册 v3》第 2.1 节 · 命中相似度 0.92（QA 库直答）' },
        { sender: 'author', text: '那如果是黑白稿呢？要分开提交线稿吗？' },
        { sender: 'ai', text: '你的问题里"分开提交"指的是？为更准确回答，请补充：①是否需要保留分层 PSD ②是否同时交线稿+网点稿。（意图待澄清，已为你反问）' }
      ]
    },
    {
      id: 1031, author: '林清欢', title: '稿费结算周期', status: 'agent_processing',
      category: '流程指引', updated_at: '2小时前', source: 'AI 转人工',
      messages: [
        { sender: 'author', text: '我这个月的稿费什么时候结？上次说是次月15号，但还没到账。' },
        { sender: 'ai', text: '稿费结算周期为次月 15 日（遇节假日顺延至下一工作日）。如未到账可能涉及发票或银行信息问题。', refs: '📎 引用《结算流程说明》1.3 · 相似度 0.74，已转人工核实' },
        { sender: 'agent', text: '你好，已帮你查询，本月稿费因发票未提交暂挂，请在「作者中心-发票」补开后将于 3 个工作日内到账。' }
      ]
    },
    {
      id: 1009, author: '林清欢', title: '独家条款解约', status: 'closed',
      category: '合同问答', updated_at: '昨天', source: 'AI 转人工',
      messages: [
        { sender: 'author', text: '独家签约期内可以提前解约吗？需要赔偿吗？' },
        { sender: 'agent', text: '独家期内单方解约需依合同第 7 条支付违约金，建议先与责编沟通转为非独家。本工单已为你记录，如需法务协助可再次发起咨询。' }
      ]
    },
    // —— 座席队列演示工单（其他作者）——
    {
      id: 1018, author: '苏萤', title: '番外篇排期确认', status: 'pending_agent',
      category: '流程指引', updated_at: '5小时前', source: 'AI 转人工',
      messages: [
        { sender: 'author', text: '番外篇的上线排期能帮我确认下吗？' },
        { sender: 'ai', text: '番外排期需责编确认，已为你转人工。', refs: '📎 相似度 0.61，转人工' }
      ]
    },
    {
      id: 1044, author: '周野', title: '海外授权范围', status: 'pending_agent',
      category: '合同问答', updated_at: '10分钟前', source: 'AI 转人工',
      messages: [
        { sender: 'author', text: '我的作品海外授权包含繁体和日文版吗？' },
        { sender: 'ai', text: '海外授权范围以合同附件为准，已为你转人工核实。', refs: '📎 相似度 0.58，转人工' }
      ]
    },
    {
      id: 1029, author: '何夕', title: '分镜模板下载', status: 'agent_processing',
      category: '流程指引', updated_at: '昨天', source: 'AI 转人工',
      messages: [
        { sender: 'author', text: '分镜模板在哪里下载？' },
        { sender: 'agent', text: '稍等，我把最新模板链接发你。' }
      ]
    }
  ];

  global.MangaCS = Store;

  /* —— 知识库文件管理（同 localStorage，演示用）——
   * KnowledgeFile{ id, filename, chunks, stores:{vector,keyword,meta,qa}, qaCount, status, uploaded_at }
   *   每个 store 状态：'ok' | 'wait' | 'fail'
   *   文件 status：'ingesting' | 'done' | 'failed'
   */
  var KKEY = 'mangaCS.kb.v4';
  function kread() { try { return JSON.parse(localStorage.getItem(KKEY)) || []; } catch (e) { return []; } }
  function kwrite(l) { localStorage.setItem(KKEY, JSON.stringify(l)); }

  var KB = {
    list: kread,
    seedIfEmpty: function (seed) { if (kread().length === 0) kwrite(seed); },
    getById: function (id) { return kread().filter(function (f) { return String(f.id) === String(id); })[0] || null; },
    remove: function (id) { kwrite(kread().filter(function (f) { return String(f.id) !== String(id); })); },
    // 新增文件：进入入库中
    add: function (filename) {
      var l = kread();
      var f = {
        id: Date.now(), filename: filename, chunks: 0,
        stores: { vector: 'wait', keyword: 'wait', meta: 'wait', qa: 'wait' },
        qaCount: 0, status: 'ingesting', uploaded_at: '刚刚 ' + nowLabel()
      };
      l.unshift(f);
      kwrite(l);
      return f;
    },
    update: function (id, patch) {
      var l = kread();
      l.forEach(function (f) { if (String(f.id) === String(id)) Object.keys(patch).forEach(function (k) { f[k] = patch[k]; }); });
      kwrite(l);
    },
    // 模拟分步入库：vector→keyword→meta→qa
    ingestStep: function (id) {
      var f = this.getById(id); if (!f || f.status !== 'ingesting') return false;
      var order = ['vector', 'keyword', 'meta', 'qa'];
      var base = f.filename.replace(/\.md$/i, '');
      for (var i = 0; i < order.length; i++) {
        if (f.stores[order[i]] !== 'ok') {
          f.stores[order[i]] = 'ok';
          if (order[i] === 'vector') {
            f.chunks = Math.floor(Math.random() * 30) + 12;
            f.chunkList = [];
            for (var c = 1; c <= 4; c++) {
              f.chunkList.push({ idx: c, title: base + ' · 第 ' + c + ' 段', text: '（演示切片）这是从《' + base + '》自动切分出的第 ' + c + ' 个文本块，用于向量化与关键词检索。实际内容来自上传的 md 文档分段。' });
            }
            f.meta = { size: (Math.floor(Math.random() * 120) + 40) + ' KB', tokens: f.chunks * 220, lang: '中文', section: base };
          }
          if (order[i] === 'qa') {
            f.qaCount = Math.floor(Math.random() * 20) + 8;
            f.qaList = [
              { q: '《' + base + '》主要讲什么？', a: '（演示）系统已从该文档自动提取问答对，供 QA 库直答使用。',
                sims: [base + ' 讲的是什么内容？', base + ' 大概说了啥？', base + ' 的核心内容是？', '能概括下 ' + base + ' 吗？', base + ' 主要包含哪些？'] },
              { q: '在哪里查看相关规定？', a: '（演示）可在「作者中心」对应栏目查看，或直接向 AI 提问命中本文档。',
                sims: ['这个规定在哪看？', '相关说明去哪里找？', '怎么查到具体条款？', '在哪能看到详细内容？', '哪里有这份文档的入口？'] }
            ];
            f.status = 'done';
          }
          this.update(id, f);
          return f.status !== 'done';
        }
      }
      return false;
    },
    retry: function (id) {
      this.update(id, { stores: { vector: 'wait', keyword: 'wait', meta: 'wait', qa: 'wait' }, status: 'ingesting', chunks: 0, qaCount: 0 });
    }
  };

  global.MANGA_KB_SEED = [
    {
      id: 9001, filename: '交稿规则手册_v3.md', chunks: 42,
      stores: { vector: 'ok', keyword: 'ok', meta: 'ok', qa: 'ok' }, qaCount: 18, status: 'done', uploaded_at: '今天 10:12',
      meta: { size: '128 KB', tokens: 9120, lang: '中文', section: '交稿规范', version: 'v3' },
      chunkList: [
        { idx: 1, title: '2.1 彩色漫画交稿', text: '彩色漫画分辨率不低于 350 DPI，色彩模式 CMYK，单页尺寸建议 210×285mm（含 3mm 出血）。文件格式提交 PSD 或 TIFF，图层须命名规范。' },
        { idx: 2, title: '2.2 黑白漫画交稿', text: '黑白稿分辨率不低于 600 DPI，灰度或位图模式。线稿与网点稿可合并提交，如需保留分层请提交 PSD。' },
        { idx: 3, title: '2.3 命名与目录', text: '文件命名格式：作品名_话数_页码。每话单独建文件夹，封面单独存放于 cover 目录。' },
        { idx: 4, title: '3.1 提交渠道', text: '统一通过「作者中心 → 稿件提交」上传，单文件不超过 500MB，超出请拆分或联系责编。' }
      ],
      qaList: [
        { q: '彩漫交稿分辨率要求是多少？', a: '不低于 350 DPI，CMYK 模式，建议 210×285mm 含 3mm 出血。',
          sims: ['彩色漫画要多少 dpi？', '彩漫交稿的分辨率标准是？', '上传彩稿对清晰度有什么要求？', '彩色稿件需要 350dpi 吗？', '彩漫尺寸和分辨率怎么设置？'] },
        { q: '黑白稿需要分开提交线稿吗？', a: '可合并提交；如需保留分层请提交 PSD。分辨率不低于 600 DPI。',
          sims: ['黑白漫画线稿要单独交吗？', '网点稿和线稿能合在一起交吗？', '黑白稿要不要分图层提交？', '线稿网点稿分开还是合并？', '黑白稿分辨率多少合适？'] },
        { q: '稿件文件怎么命名？', a: '作品名_话数_页码，每话单独文件夹，封面放 cover 目录。',
          sims: ['交稿的文件名有规范吗？', '稿件命名格式是什么？', '上传文件要怎么取名？', '每话稿子要分文件夹吗？', '封面文件放哪个目录？'] },
        { q: '单个稿件文件大小有限制吗？', a: '单文件不超过 500MB，超出需拆分或联系责编。',
          sims: ['上传文件最大能多大？', '稿件超过 500M 怎么办？', '一个文件大小上限是多少？', '文件太大传不上去怎么处理？', '单个文件体积限制是多少？'] }
      ]
    },
    {
      id: 9002, filename: '签约合同条款FAQ.md', chunks: 30,
      stores: { vector: 'ok', keyword: 'ok', meta: 'ok', qa: 'ok' }, qaCount: 25, status: 'done', uploaded_at: '昨天 17:40',
      meta: { size: '96 KB', tokens: 6840, lang: '中文', section: '合同条款', version: 'v2' },
      chunkList: [
        { idx: 1, title: '独家与非独家', text: '独家签约期内作品授权方享有独家发行权；非独家可在约定平台外另行授权，具体以合同附件为准。' },
        { idx: 2, title: '稿费结算', text: '稿费按次月 15 日结算（遇节假日顺延），需先在「作者中心 → 发票」提交发票，逾期顺延至下一结算周期。' },
        { idx: 3, title: '解约与违约', text: '独家期内单方解约需依合同第 7 条支付违约金；建议先与责编沟通转为非独家。' }
      ],
      qaList: [
        { q: '稿费什么时候结算？', a: '次月 15 日结算，遇节假日顺延；需先提交发票。',
          sims: ['稿费几号到账？', '这个月的稿费什么时候发？', '结算日是哪天？', '稿酬多久结一次？', '没收到稿费是不是要先开发票？'] },
        { q: '独家签约可以提前解约吗？', a: '可，但独家期内单方解约需依合同第 7 条支付违约金。',
          sims: ['独家合同能中途退出吗？', '提前解约要赔钱吗？', '独家期内想解约怎么办？', '违约金是按哪条算的？', '签了独家还能反悔吗？'] },
        { q: '独家和非独家有什么区别？', a: '独家由授权方独家发行；非独家可在约定平台外另行授权。',
          sims: ['独家约和非独家约差别在哪？', '非独家能在别的平台发吗？', '独家是不是只能一家平台？', '选独家还是非独家好？', '非独家授权范围是什么？'] }
      ]
    },
    {
      id: 9003, filename: '海外授权指引.md', chunks: 0,
      stores: { vector: 'fail', keyword: 'fail', meta: 'fail', qa: 'fail' }, qaCount: 0, status: 'failed', uploaded_at: '今天 09:30',
      meta: { error: '文档编码异常，解析失败（演示）' }, chunkList: [], qaList: []
    }
  ];

  global.MangaKB = KB;
})(window);
