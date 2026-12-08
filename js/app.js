/**
 * 《澄怀阁夜雨》 - Main Galgame Controller & Offline Fallback Engine (v2)
 * Compatible with FastAPI Backend (/api/*) and standalone offline mode (localStorage + window.OFFLINE_GALGAME_DATA)
 */
(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    SAVES: 'chenghuai_gal_saves_v1',
    UNLOCKED_CGS: 'chenghuai_gal_unlocked_cgs_v1',
    UNLOCKED_ENDINGS: 'chenghuai_gal_unlocked_endings_v1',
    VISITED_NODES: 'chenghuai_gal_visited_nodes_v1',
    CONFIG: 'chenghuai_gal_config_v1',
  };

  const SPRITE_LABEL_MAP = {
    cool: '高冷银框',
    tease: '挑眉掌控',
    blush: '摘镜微醺',
    cold: '冷脸疏离',
    smile: '知性微笑',
    close: '俯身试探',
    smirk: '毒舌坏笑',
    default: '标准立绘',
  };

  const DEFAULT_CGS_CATALOG = [
    {
      id: 'cg_lamp_note',
      title: '澄怀灯下 · 便笺初递',
      chapter: '第一章 · 澄怀夜雨',
      url: 'assets/cgs/cg_lamp_note.png',
      description: '无影台灯的冷白光晕里，她接过那方写满考证的小楷便笺，镜片后的霜雪微融。',
    },
    {
      id: 'cg_blackout_ladder',
      title: '暗阁停电 · 扶梯定心',
      chapter: '第二章 · 紫光与暗阁',
      url: 'assets/cgs/cg_blackout_ladder.png',
      description: '惊雷骤暗的藏书夹层里，他稳稳扣住晃动的杉木梯柱，黑暗中只听得见彼此呼吸。',
    },
    {
      id: 'cg_ferry_hands',
      title: '瓯江秋渡 · 十秒暖意',
      chapter: '第三章 · 朔门晨渡',
      url: 'assets/cgs/cg_ferry_hands.png',
      description: '江雾与冷雨扑打着渡轮铁栏，干燥滚烫的掌心干脆利落地裹住她冻僵的手指。',
    },
    {
      id: 'cg_office_mentor',
      title: '师兄书室 · 午后试探',
      chapter: '第三章 · 分歧暗流',
      url: 'assets/cgs/cg_office_mentor.png',
      description: '午后书室的茶烟袅袅，李晗书倾身递来一盏白茶，话语温润却藏着未明深意。',
    },
    {
      id: 'cg_darkroom_collar',
      title: '传拓暗室 · 领口与脉搏',
      chapter: '第四章 · 地下暗室',
      url: 'assets/cgs/cg_darkroom_collar.png',
      description: '暖黄罩灯下热气蒙住镜片，她反手扣住微敞的衬衫领口，指尖触到颈侧滚烫脉搏。',
    },
    {
      id: 'cg_uv_whisper',
      title: '紫光微尘 · 耳畔低语',
      chapter: '第五章 · 听证前夜',
      url: 'assets/cgs/cg_uv_whisper.png',
      description: '365nm紫光束外一片幽暗，她摘下眼镜凑近耳畔，低声念出足以定鼎乾坤的破绽。',
    },
    {
      id: 'cg_rooftop_seal',
      title: '桂雨私印 · 澄怀长明',
      chapter: '终章 · 桂落鉴湖',
      url: 'assets/cgs/cg_rooftop_seal.png',
      description: '百十校庆烟花绽放鉴湖上空，金桂落满露台，洁白袖口蹭上一抹松雪斋朱砂红。',
    },
    {
      id: 'cg_mentor_rain',
      title: '夜雨回廊 · 师道歧路',
      chapter: '终章 · 雨夜师门',
      url: 'assets/cgs/cg_mentor_rain.png',
      description: '滂沱秋雨敲打着旧连廊的青砖，伞檐倾垂之间，两代文人守住各自不肯退让的执念。',
    },
  ];

  const DEFAULT_ENDINGS_CATALOG = [
    {
      id: 'true_end',
      title: 'TRUE END · 朱砂私印与澄怀春晓',
      subtitle: '长雨已歇，旧纸生新',
      condition: '极高羁绊与全线索破局',
      description: '五环证据链彻底钉死学术共谋，两人在百十校庆烟花与桂花雨中坦陈心迹，携手走向澄怀春晓。',
    },
    {
      id: 'sweet_extra',
      title: 'SWEET EXTRA · 闭馆后的专属助教',
      subtitle: '灯下墨香与专属余温',
      condition: '达成 TRUE END 后解锁番外',
      description: '特展喧嚣散去后的周末夜晚，澄怀阁二楼修复室暖灯独亮，专属于徐师姐的契约悄然延续。',
    },
    {
      id: 'partner_end',
      title: 'PARTNER END · 紫光同盟与暗室余温',
      subtitle: '并肩拆墙的默契共犯',
      condition: '高羁绊并查明核心真相',
      description: '虽未在烟花下说出所有炙热字眼，却已成了彼此最信任的后背与最锋利的刀。',
    },
    {
      id: 'mentor_end',
      title: 'MENTOR END · 雨夜师门与暗流妥协',
      subtitle: '金丝镜后的三分余地',
      condition: '倾向师兄立场或留三分体面',
      description: '在师门情谊与学术名声之间选择暂且封存真相，夜雨里那盏白茶始终温热却难掩波澜。',
    },
    {
      id: 'normal_end',
      title: 'NORMAL END · 秋雨擦肩',
      subtitle: '礼貌并肩的学术搭档',
      condition: '线索或心意未至圆满',
      description: '特展虽已收官，彼此间冷竹与春风的边界却未曾越过，烟花落尽后各自归于清冷案头。',
    },
    {
      id: 'cold_end',
      title: 'COLD END · 寒阁孤灯',
      subtitle: '门锁之外的雨声渐远',
      condition: '屡次推开彼此或线索中断',
      description: '澄怀阁二楼的灯依旧亮至深夜，只是再无人站在门槛外三寸递上一杯恰到好处的热茶。',
    },
  ];

  // Built-in fallback metadata & playable story arc if offline_data.js & backend are unavailable
  const BUILTIN_OFFLINE_DATA = {
    meta: {
      title: '《澄怀阁夜雨》',
      subtitle: '文州大学纪事 · 徐茗池 × 鲍亦程',
      credits: {
        backend: 'Gemini 4 Carbon (High)',
        frontend: 'Gemini 4 Neon',
      },
      characters: [
        {
          id: 'xumingchi',
          name: '徐茗池',
          role: '文学院研一 · 古籍修复师',
          age: 22,
          color: '#7EA8BE',
          poem: '孤竹立寒雨，素心鉴旧纸。',
          tagline: '“纸页不会撒谎——真就是真，假就是假。”',
          sprites: [
            { id: 'cool', label: '高冷银框', url: 'assets/characters/xumingchi_cool.png' },
            { id: 'tease', label: '挑眉掌控', url: 'assets/characters/xumingchi_tease.png' },
            { id: 'blush', label: '摘镜微醺', url: 'assets/characters/xumingchi_blush.png' },
            { id: 'cold', label: '冷脸疏离', url: 'assets/characters/xumingchi_cold.png' },
          ],
        },
        {
          id: 'lihanshu',
          name: '李晗书',
          role: '文学院研二 · 《文州风物》主编',
          age: 24,
          color: '#C76D66',
          poem: '锦袍藏俗骨，利字压风雅。',
          tagline: '“凡事留三分余地。百十校庆特刊的头版，不能砸在你手里。”',
          sprites: [
            { id: 'smile', label: '知性微笑', url: 'assets/characters/lihanshu.png' },
            { id: 'close', label: '俯身试探', url: 'assets/characters/lihanshu_close.png' },
          ],
        },
        {
          id: 'qiuqiuqiu',
          name: '仇楸楸',
          role: '化学材料跨修文献保护 · 大三挚友',
          age: 21,
          color: '#9C89B8',
          poem: '紫光破虚妄，谱线定乾坤。',
          tagline: '“别拿‘肉眼看神韵’糊弄人，先扫完拉曼光谱再说话。”',
          sprites: [
            { id: 'smirk', label: '毒舌坏笑', url: 'assets/characters/qiuqiuqiu.png' },
            { id: 'blush', label: '傲娇脸红', url: 'assets/characters/qiuqiuqiu_blush.png' },
          ],
        },
        {
          id: 'baoyicheng',
          name: '鲍亦程',
          role: '汉语言文学大二 · 语文班第一',
          age: 20,
          color: '#E5B55C',
          poem: '藏锋于春风，蓄谋赴夜雨。',
          tagline: '“她不需要有人在旁心疼她冷不冷。我是来给她递刀的。”',
          sprites: [{ id: 'default', label: '标准立绘', url: 'assets/characters/baoyicheng.png' }],
        },
        {
          id: 'xuyouchen',
          name: '徐有辰',
          role: '建筑系大二 · 徐茗池堂弟',
          age: 20,
          color: '#6BB39B',
          poem: '暗房定光影，底片留真章。',
          tagline: '“靠，语文班第一都是这种狠角色吗？我姐这回真遇上对手了。”',
          sprites: [{ id: 'default', label: '标准立绘', url: 'assets/characters/xuyouchen.png' }],
        },
        {
          id: 'panbocan',
          name: '潘博灿',
          role: '语文班体委 · 民间曲艺社社长',
          age: 20,
          color: '#E89B6C',
          poem: '江湖旧市寻秘谱，义字当先两肋温。',
          tagline: '“老鲍眼光也太高了，直接瞄准咱们澄怀阁的高岭之花！”',
          sprites: [{ id: 'default', label: '标准立绘', url: 'assets/characters/panbocan.png' }],
        },
      ],
      cgs: DEFAULT_CGS_CATALOG,
      endings: DEFAULT_ENDINGS_CATALOG,
    },
    start_node_id: 'ch1_01',
    chapters: [
      {
        id: 'ch1',
        title: '第一章 · 澄怀夜雨',
        milestones: [
          { node_id: 'ch1_01', label: '夜雨初遇', kind: 'scene', lock_hint: '' },
          { node_id: 'ch1_03', label: '澄怀抉择', kind: 'choice', lock_hint: '' },
        ],
      },
      {
        id: 'ch2',
        title: '第二章 · 朔门晨渡',
        milestones: [
          { node_id: 'ch2_01', label: '古玩早市', kind: 'scene', lock_hint: '' },
          { node_id: 'ch2_cg', label: '渡口执手', kind: 'cg', lock_hint: '推进第二章即可解锁' },
        ],
      },
      {
        id: 'ch3',
        title: '第三章 · 紫光暗室',
        milestones: [
          { node_id: 'ch3_01', label: '365nm紫光', kind: 'scene', lock_hint: '' },
          { node_id: 'ch3_cg', label: '暗室心动', kind: 'cg', lock_hint: '在暗房选择护住她' },
        ],
      },
      {
        id: 'ch4',
        title: '终章 · 桂落鉴湖',
        milestones: [
          { node_id: 'ch4_01', label: '天台听证', kind: 'scene', lock_hint: '' },
          { node_id: 'end_true', label: '真结局：桂落印成', kind: 'ending', lock_hint: '收集全线索并倾心回应' },
          { node_id: 'end_normal', label: '通常结局：秋雨留白', kind: 'ending', lock_hint: '心意或证据略有不足' },
        ],
      },
    ],
    nodes: {
      ch1_01: {
        id: 'ch1_01',
        chapter_id: 'ch1',
        chapter_title: '第一章 · 澄怀夜雨',
        bg: 'assets/backgrounds/bg_chenghuai.png',
        cg: null,
        weather: 'rain',
        bgm: 'rain_ink',
        camera: 'normal',
        heartbeat: false,
        speaker_id: 'thought',
        speaker: '',
        text: '十月的晚雨敲打着澄怀阁的雕花木窗，檐角铜铃在湿润的桂香里轻晃。我收拢滴水的黑伞，推开古画修复室的门。',
        sprites: [
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'center', active: false, zoom: false },
        ],
        next: 'ch1_02',
      },
      ch1_02: {
        id: 'ch1_02',
        chapter_id: 'ch1',
        chapter_title: '第一章 · 澄怀夜雨',
        bg: 'assets/backgrounds/bg_chenghuai.png',
        cg: null,
        weather: 'rain',
        bgm: 'rain_ink',
        camera: 'normal',
        heartbeat: false,
        speaker_id: 'xumingchi',
        speaker: '徐茗池',
        text: '「语文班第一也喜欢挑暴雨夜来翻旧账吗？脚下踩的青砖刚除过潮，请站在门槛外三寸。」',
        sprites: [
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'center', active: true, zoom: false },
        ],
        next: 'ch1_03',
      },
      ch1_03: {
        id: 'ch1_03',
        chapter_id: 'ch1',
        chapter_title: '第一章 · 澄怀夜雨',
        bg: 'assets/backgrounds/bg_chenghuai.png',
        cg: null,
        weather: 'rain',
        bgm: 'rain_ink',
        camera: 'normal',
        heartbeat: false,
        speaker_id: 'baoyicheng',
        speaker: '鲍亦程',
        text: '桌面摊开着争议手札《晚钟集》，她镜片后的目光冷得像鉴湖夜水。我该如何开口？',
        sprites: [
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'center', active: false, zoom: false },
        ],
        choices: [
          { id: 'c1_gentle', text: '递上热茶，轻声说明只为替真迹正名', next: 'ch1_04_a', affectionDelta: 20, evidenceDelta: 1, toast: '【线索收录】澄怀残札' },
          { id: 'c1_direct', text: '直截了当亮出词源考据便笺', next: 'ch1_04_b', affectionDelta: 8, evidenceDelta: 1, toast: '【线索收录】方言异体字考据' },
        ],
      },
      ch1_04_a: {
        id: 'ch1_04_a',
        chapter_id: 'ch1',
        chapter_title: '第一章 · 澄怀夜雨',
        bg: 'assets/backgrounds/bg_chenghuai.png',
        cg: null,
        weather: 'warm_lamp',
        bgm: 'intimate_pulse',
        camera: 'whisper',
        heartbeat: true,
        speaker_id: 'xumingchi',
        speaker: '徐茗池',
        text: '她接过纸杯时指腹轻轻擦过我的手背，耳尖掠过一抹极淡的绯色：「……下不为例。明天卯时，去朔门早市。」',
        sprites: [
          { id: 'xumingchi', url: 'assets/characters/xumingchi_blush.png', position: 'center', active: true, zoom: true },
        ],
        next: 'ch2_01',
      },
      ch1_04_b: {
        id: 'ch1_04_b',
        chapter_id: 'ch1',
        chapter_title: '第一章 · 澄怀夜雨',
        bg: 'assets/backgrounds/bg_chenghuai.png',
        cg: null,
        weather: 'rain',
        bgm: 'tension_debate',
        camera: 'normal',
        heartbeat: false,
        speaker_id: 'xumingchi',
        speaker: '徐茗池',
        text: '「既然你查到了这一步，明天卯时去朔门早市吧。真相从来不在纸面上，而在当年经手人的口风里。」',
        sprites: [
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'center', active: true, zoom: false },
        ],
        next: 'ch2_01',
      },
      ch2_01: {
        id: 'ch2_01',
        chapter_id: 'ch2',
        chapter_title: '第二章 · 朔门晨渡',
        bg: 'assets/backgrounds/bg_shuomen.png',
        cg: null,
        weather: 'mist',
        bgm: 'market_morning',
        camera: 'normal',
        heartbeat: false,
        speaker_id: 'qiuqiuqiu',
        speaker: '仇楸楸',
        text: '「早呀学弟！你们看我从材料院实验室带来了什么——便携式显微拉曼光谱仪！」',
        sprites: [
          { id: 'qiuqiuqiu', url: 'assets/characters/qiuqiuqiu.png', position: 'left', active: true, zoom: false },
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'right', active: false, zoom: false },
        ],
        next: 'ch2_cg',
      },
      ch2_cg: {
        id: 'ch2_cg',
        chapter_id: 'ch2',
        chapter_title: '第二章 · 朔门晨渡',
        bg: 'assets/backgrounds/bg_shuomen.png',
        cg: 'assets/cgs/cg_ferry_hands.png',
        unlock_cg: 'cg_ferry_hands',
        weather: 'rain',
        bgm: 'intimate_pulse',
        camera: 'closeup',
        heartbeat: true,
        speaker_id: 'baoyicheng',
        speaker: '鲍亦程',
        text: '渡口骤起细雨，青石阶湿滑。我下意识稳住她的手腕，十指相扣的十秒之间，她没有抽手，只是低声笑了笑。',
        sprites: [],
        affectionDelta: 25,
        evidenceDelta: 1,
        toast: '解锁事件 CG《瓯江秋渡 · 十秒暖意》',
        next: 'ch3_01',
      },
      ch3_01: {
        id: 'ch3_01',
        chapter_id: 'ch3',
        chapter_title: '第三章 · 紫光暗室',
        bg: 'assets/backgrounds/bg_darkroom.png',
        cg: null,
        weather: 'uv_light',
        bgm: 'tension_debate',
        camera: 'normal',
        heartbeat: false,
        speaker_id: 'xuyouchen',
        speaker: '徐有辰',
        text: '「365nm紫外灯一照，补笔处的荧光反应无所遁形。姐，这卷银盐胶片也能作证。」',
        sprites: [
          { id: 'xuyouchen', url: 'assets/characters/xuyouchen.png', position: 'left', active: true, zoom: false },
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'right', active: false, zoom: false },
        ],
        next: 'ch3_02',
      },
      ch3_02: {
        id: 'ch3_02',
        chapter_id: 'ch3',
        chapter_title: '第三章 · 紫光暗室',
        bg: 'assets/backgrounds/bg_darkroom.png',
        cg: null,
        weather: 'blackout',
        bgm: 'tension_debate',
        camera: 'normal',
        heartbeat: true,
        speaker_id: 'thought',
        speaker: '',
        text: '话音未落，旧楼线路跳闸，暗室陷入伸手不见五指的黑沉。雷声滚过天际，窗外闪过一瞬惨白的电光。',
        sprites: [
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'center', active: true, zoom: false },
        ],
        choices: [
          { id: 'c3_shield', text: '一步上前把她护进怀里，轻声安抚她的呼吸', next: 'ch3_cg', affectionDelta: 30, evidenceDelta: 1, toast: '【线索收录】荧光补笔记录' },
          { id: 'c3_torch', text: '立刻打开手机手电筒检查画轴封印', next: 'ch3_03_b', affectionDelta: 10, evidenceDelta: 1, toast: '【线索收录】暗室封印照' },
        ],
      },
      ch3_cg: {
        id: 'ch3_cg',
        chapter_id: 'ch3',
        chapter_title: '第三章 · 紫光暗室',
        bg: 'assets/backgrounds/bg_darkroom.png',
        cg: 'assets/cgs/cg_darkroom_collar.png',
        unlock_cg: 'cg_darkroom_collar',
        weather: 'warm_lamp',
        bgm: 'whisper_intimate',
        camera: 'whisper',
        heartbeat: true,
        speaker_id: 'xumingchi',
        speaker: '徐茗池',
        text: '黑暗里她的银边眼镜滑落进掌心，温热的指尖攥住我的衣领。「鲍亦程……原来你心跳比我还吵。」',
        sprites: [],
        toast: '解锁事件 CG《传拓暗室 · 领口与脉搏》',
        next: 'ch4_01',
      },
      ch3_03_b: {
        id: 'ch3_03_b',
        chapter_id: 'ch3',
        chapter_title: '第三章 · 紫光暗室',
        bg: 'assets/backgrounds/bg_darkroom.png',
        cg: null,
        weather: 'uv_light',
        bgm: 'rain_ink',
        camera: 'normal',
        heartbeat: false,
        speaker_id: 'panbocan',
        speaker: '潘博灿',
        text: '「灯修好了。老鲍，我在朔门老陈伯那儿淘到了民国《松雪斋印色记》，足够当庭对质了。」',
        sprites: [
          { id: 'panbocan', url: 'assets/characters/panbocan.png', position: 'left', active: true, zoom: false },
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'right', active: false, zoom: false },
        ],
        next: 'ch4_01',
      },
      ch4_01: {
        id: 'ch4_01',
        chapter_id: 'ch4',
        chapter_title: '终章 · 桂落鉴湖',
        bg: 'assets/backgrounds/bg_rooftop.png',
        cg: null,
        weather: 'fireworks_osmanthus',
        bgm: 'tension_debate',
        camera: 'normal',
        heartbeat: false,
        speaker_id: 'lihanshu',
        speaker: '李晗书',
        text: '「凡事留三分余地。你们年轻人，真要把这层遮羞布掀开在鉴湖校庆的烟花底下吗？」',
        sprites: [
          { id: 'lihanshu', url: 'assets/characters/lihanshu.png', position: 'left', active: true, zoom: false },
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'right', active: false, zoom: false },
        ],
        choices: [
          { id: 'c4_truth', text: '公开全部物证与报道，还学界一个公道', next: 'check_ending', evidenceDelta: 1, affectionDelta: 25, toast: '五环铁证合围！' },
          { id: 'c4_preserve', text: '暂作封闭存档，留一分师门体面', next: 'end_normal', mentorAffectionDelta: 15, affectionDelta: -10, evidenceDelta: 0 },
        ],
      },
      end_true: {
        id: 'end_true',
        chapter_id: 'ch4',
        chapter_title: '终章 · 桂落鉴湖',
        bg: 'assets/backgrounds/bg_rooftop.png',
        cg: 'assets/cgs/cg_rooftop_seal.png',
        unlock_cg: 'cg_rooftop_seal',
        weather: 'fireworks_osmanthus',
        bgm: 'finale_fireworks',
        camera: 'closeup',
        heartbeat: true,
        speaker_id: 'xumingchi',
        speaker: '徐茗池',
        text: '万千桂花瓣随鉴湖烟火一同落满天台。她摘下眼镜，把松雪斋朱砂私印稳稳落在袖口：「下一个雨夜，还一起听铃吗？」',
        sprites: [],
        toast: '解锁终章 CG《桂雨私印 · 澄怀长明》',
        ending: {
          id: 'true_end',
          title: 'TRUE END · 朱砂私印与澄怀春晓',
          summary: '真迹重归澄怀阁，流言随秋雨散尽。在文州大学的桂香与烟火中，徐茗池终于向你展露了毫无保留的温柔。',
        },
      },
      end_normal: {
        id: 'end_normal',
        chapter_id: 'ch4',
        chapter_title: '终章 · 桂落鉴湖',
        bg: 'assets/backgrounds/bg_rooftop.png',
        cg: null,
        weather: 'mist',
        bgm: 'rain_ink',
        camera: 'normal',
        heartbeat: false,
        speaker_id: 'xumingchi',
        speaker: '徐茗池',
        text: '「事情总算告一段落。谢谢你这段时间的奔走……若有空，欢迎常来澄怀阁喝茶。」',
        sprites: [
          { id: 'xumingchi', url: 'assets/characters/xumingchi_cool.png', position: 'center', active: true, zoom: false },
        ],
        ending: {
          id: 'normal_end',
          title: 'NORMAL END · 秋雨擦肩',
          summary: '风波暂息，却仍有隐秘留于卷帙之中。或许重新翻阅流程图、收集齐全部铁证与心意契机，能触及属于你们的完美终章。',
        },
      },
    },
  };

  /* ========================================================================
     Helper Utilities
     ======================================================================== */
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, Number(val) || 0));
  }

  function sanitizeToast(msg) {
    if (!msg) return null;
    // Never surface crude raw +20/-10 affection popups during gameplay
    const cleaned = String(msg)
      .replace(/(?:心动值|好感度|师兄好感)\s*[+-]?\d+\s*[·,，、]?\s*/g, '')
      .replace(/^[·\s]+|[·\s]+$/g, '')
      .trim();
    return cleaned || null;
  }

  function computePoeticBondSummary(state, ending) {
    if (ending && (ending.bond_summary || ending.bond_label)) {
      return ending.bond_summary || ending.bond_label;
    }
    const endId = (ending && ending.id) || '';
    const aff = Number(state?.affection ?? 35);
    const mentor = Number(state?.mentor_affection ?? 10);

    if (endId.includes('mentor')) return '羁绊印记 · 雨夜师门';
    if (endId.includes('sweet')) return '羁绊印记 · 灯下长约';
    if (endId.includes('cold') || endId.includes('bad')) return '羁绊印记 · 寒阁孤影';
    if (aff >= 80) return '羁绊印记 · 桂影相印';
    if (aff >= 60) return '羁绊印记 · 澄怀同心';
    if (mentor >= 35 && mentor > aff) return '羁绊印记 · 暗流微澜';
    if (aff >= 40) return '羁绊印记 · 素雨微澜';
    return '羁绊印记 · 秋雨留白';
  }

  /* ========================================================================
     Offline Engine (mirrors FastAPI v2 Backend contract in browser)
     ======================================================================== */
  class OfflineEngine {
    constructor() {
      this.data = global.OFFLINE_GALGAME_DATA || BUILTIN_OFFLINE_DATA;
      this.sessions = {};
    }

    getMeta() {
      return this.data.meta || BUILTIN_OFFLINE_DATA.meta;
    }

    getUnlockedCgs() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.UNLOCKED_CGS) || '[]');
      } catch {
        return [];
      }
    }

    saveUnlockedCgs(list) {
      const unique = Array.from(new Set(list));
      localStorage.setItem(STORAGE_KEYS.UNLOCKED_CGS, JSON.stringify(unique));
      return unique;
    }

    getUnlockedEndings() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.UNLOCKED_ENDINGS) || '[]');
      } catch {
        return [];
      }
    }

    saveUnlockedEndings(list) {
      const unique = Array.from(new Set(list));
      localStorage.setItem(STORAGE_KEYS.UNLOCKED_ENDINGS, JSON.stringify(unique));
      return unique;
    }

    getVisitedNodes() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.VISITED_NODES) || '[]');
      } catch {
        return [];
      }
    }

    recordVisitedNode(nodeId) {
      const visited = this.getVisitedNodes();
      if (!visited.includes(nodeId)) {
        visited.push(nodeId);
        localStorage.setItem(STORAGE_KEYS.VISITED_NODES, JSON.stringify(visited));
      }
      return visited;
    }

    resolveBranchRule(rule, session, nodesMap) {
      if (!rule) return null;
      const aff = Number(session.affection ?? 35);
      const mentor = Number(session.mentor_affection ?? 10);
      const ev = Number(session.evidence ?? 0);

      if (rule.type === 'multi_ending') {
        const list = rule.rules || rule.branches || rule.cases || rule.endings;
        if (Array.isArray(list)) {
          for (const item of list) {
            if (!item) continue;
            if (item.min_affection !== undefined && aff < Number(item.min_affection)) continue;
            if (item.max_affection !== undefined && aff > Number(item.max_affection)) continue;
            if (item.min_mentor_affection !== undefined && mentor < Number(item.min_mentor_affection)) continue;
            if (item.max_mentor_affection !== undefined && mentor > Number(item.max_mentor_affection)) continue;
            if (item.min_evidence !== undefined && ev < Number(item.min_evidence)) continue;
            if (item.max_evidence !== undefined && ev > Number(item.max_evidence)) continue;
            const target = item.next_id || item.next || item.node_id || item.ending_node_id;
            if (target) return target;
          }
          return rule.fallback_next_id || rule.default_next_id || rule.normal_next_id || null;
        }

        // Named thresholds fallback for 6-ending multi_ending rule
        if (rule.mentor_next_id && mentor >= Number(rule.min_mentor_affection ?? 35) && mentor >= aff) {
          return rule.mentor_next_id;
        }
        if (rule.true_next_id && aff >= Number(rule.min_affection ?? 75) && ev >= Number(rule.min_evidence ?? 4)) {
          return rule.true_next_id;
        }
        if (rule.partner_next_id && aff >= Number(rule.partner_min_affection ?? 60) && ev >= Number(rule.partner_min_evidence ?? 3)) {
          return rule.partner_next_id;
        }
        if (rule.sweet_next_id && aff >= Number(rule.sweet_min_affection ?? 70) && ev >= Number(rule.sweet_min_evidence ?? 4)) {
          return rule.sweet_next_id;
        }
        if (rule.bad_next_id && (aff < Number(rule.bad_max_affection ?? 25) || ev < Number(rule.bad_max_evidence ?? 1))) {
          return rule.bad_next_id;
        }
        if (rule.cold_next_id && aff < Number(rule.cold_max_affection ?? 25)) {
          return rule.cold_next_id;
        }
        return rule.normal_next_id || rule.fallback_next_id || rule.default_next_id || null;
      }

      // Standard 2-way branch rule
      const minAff = Number(rule.min_affection ?? 60);
      const minEv = Number(rule.min_evidence ?? 4);
      const trueNext = rule.true_next_id;
      const fallbackNext = rule.fallback_next_id || rule.normal_next_id;
      return (aff >= minAff && ev >= minEv && (!trueNext || nodesMap[trueNext]))
        ? trueNext
        : fallbackNext;
    }

    createPayload(session, toast = null) {
      const nodesMap = this.data.nodes || BUILTIN_OFFLINE_DATA.nodes;
      const node = nodesMap[session.current_node_id] || nodesMap[Object.keys(nodesMap)[0]];

      const unlocked = this.getUnlockedCgs();
      if (node.cg || node.unlock_cg) {
        const cgMeta = (this.getMeta().cgs || []).find(
          (c) => (node.unlock_cg && c.id === node.unlock_cg) || (node.cg && (node.cg.includes(c.id) || c.url === node.cg))
        );
        const cgId = node.unlock_cg || (cgMeta ? cgMeta.id : node.cg);
        if (cgId && !unlocked.includes(cgId)) {
          unlocked.push(cgId);
          this.saveUnlockedCgs(unlocked);
        }
      }

      if (node.ending && node.ending.id) {
        const endings = this.getUnlockedEndings();
        if (!endings.includes(node.ending.id)) {
          endings.push(node.ending.id);
          this.saveUnlockedEndings(endings);
        }
      }

      const visited = this.recordVisitedNode(node.id);
      session.visited_nodes = Array.from(new Set([...(session.visited_nodes || []), ...visited]));
      session.unlocked_cgs = this.getUnlockedCgs();
      session.unlocked_endings = this.getUnlockedEndings();
      session.chapter_id = node.chapter_id;
      session.chapter_title = node.chapter_title;

      // Append to history if not duplicate tail
      const last = session.history[session.history.length - 1];
      if (!last || last.node_id !== node.id || last.text !== node.text) {
        session.history.push({
          node_id: node.id,
          speaker: node.speaker,
          speaker_id: node.speaker_id,
          text: node.text,
        });
      }

      return {
        session_id: session.session_id,
        state: {
          current_node_id: session.current_node_id,
          chapter_id: session.chapter_id,
          chapter_title: session.chapter_title,
          affection: session.affection,
          mentor_affection: session.mentor_affection ?? 10,
          max_affection: 100,
          evidence: session.evidence,
          max_evidence: 5,
          visited_nodes: session.visited_nodes,
          unlocked_cgs: session.unlocked_cgs,
          unlocked_endings: session.unlocked_endings,
          history: session.history.slice(-120),
        },
        node: {
          id: node.id,
          chapter_id: node.chapter_id,
          chapter_title: node.chapter_title,
          bg: node.bg,
          cg: node.cg || null,
          weather: node.weather || 'none',
          bgm: node.bgm || 'rain_ink',
          camera: node.camera || 'normal',
          heartbeat: Boolean(node.heartbeat),
          speaker_id: node.speaker_id || 'narrator',
          speaker: node.speaker ?? '',
          text: node.text || '',
          sprites: node.sprites || [],
          // Pure blind choices — strip any hints
          choices: (node.choices || []).map((c) => ({ id: c.id, text: c.text })),
          ending: node.ending || null,
        },
        toast: sanitizeToast(toast || node.toast || null),
      };
    }

    newGame() {
      const sid = 'offline-' + Date.now();
      const startId = this.data.start_node_id || 'ch1_01';
      const session = {
        session_id: sid,
        current_node_id: startId,
        affection: 35,
        mentor_affection: 10,
        evidence: 0,
        visited_nodes: [],
        unlocked_cgs: this.getUnlockedCgs(),
        unlocked_endings: this.getUnlockedEndings(),
        history: [],
      };
      this.sessions[sid] = session;
      return this.createPayload(session);
    }

    advance(sessionId, choiceId = null) {
      const session = this.sessions[sessionId];
      if (!session) return this.newGame();

      const nodesMap = this.data.nodes || BUILTIN_OFFLINE_DATA.nodes;
      const curNode = nodesMap[session.current_node_id];
      if (!curNode) return this.createPayload(session);

      let nextId = curNode.next || curNode.next_id || null;
      let toast = null;

      if (choiceId && Array.isArray(curNode.choices) && curNode.choices.length > 0) {
        const picked = curNode.choices.find((c) => c.id === choiceId);
        if (picked) {
          nextId = picked.next || picked.next_id;
          const affDelta = Number(picked.affectionDelta ?? picked.affection_delta ?? 0);
          const mentorDelta = Number(picked.mentorAffectionDelta ?? picked.mentor_affection_delta ?? 0);
          const evDelta = Number(picked.evidenceDelta ?? picked.evidence_delta ?? 0);
          if (affDelta !== 0) session.affection = clamp(session.affection + affDelta, 0, 100);
          if (mentorDelta !== 0) session.mentor_affection = clamp((session.mentor_affection ?? 10) + mentorDelta, 0, 100);
          if (evDelta !== 0) session.evidence = clamp(session.evidence + evDelta, 0, 5);
          toast = picked.toast || null;
        }
      } else if (curNode.branch_rule) {
        nextId = this.resolveBranchRule(curNode.branch_rule, session, nodesMap);
      }

      if (nextId === 'check_ending') {
        nextId = session.affection >= 65 && session.evidence >= 3 ? 'end_true' : 'end_normal';
      }

      if (nextId && nodesMap[nextId]) {
        const nextNode = nodesMap[nextId];
        const firstVisit = !(session.visited_nodes || []).includes(nextId);
        if (!choiceId) {
          const nodeAffDelta = Number(nextNode.affectionDelta ?? nextNode.affection_delta ?? 0);
          const nodeMentorDelta = Number(nextNode.mentorAffectionDelta ?? nextNode.mentor_affection_delta ?? 0);
          if (nodeAffDelta !== 0) session.affection = clamp(session.affection + nodeAffDelta, 0, 100);
          if (nodeMentorDelta !== 0) session.mentor_affection = clamp((session.mentor_affection ?? 10) + nodeMentorDelta, 0, 100);
        }
        const evGain = Number(nextNode.evidenceDelta ?? nextNode.evidence_delta ?? nextNode.evidence_gain ?? 0);
        if (evGain !== 0 && (firstVisit || !choiceId)) {
          session.evidence = clamp(session.evidence + evGain, 0, 5);
        }
        session.current_node_id = nextId;
      }

      return this.createPayload(session, toast);
    }

    jump(sessionId, nodeId) {
      let session = this.sessions[sessionId];
      if (!session) {
        const p = this.newGame();
        session = this.sessions[p.session_id];
      }
      const nodesMap = this.data.nodes || BUILTIN_OFFLINE_DATA.nodes;
      if (nodesMap[nodeId]) {
        session.current_node_id = nodeId;
      }
      return this.createPayload(session, '已跃迁至选定剧情节点');
    }

    getFlowchart(sessionId) {
      const session = this.sessions[sessionId];
      const visited = new Set([
        ...this.getVisitedNodes(),
        ...(session ? session.visited_nodes : []),
      ]);
      const curId = session ? session.current_node_id : null;
      const chapters = (this.data.chapters || BUILTIN_OFFLINE_DATA.chapters).map((ch) => ({
        id: ch.id,
        title: ch.title,
        milestones: (ch.milestones || ch.nodes || []).map((m) => ({
          ...m,
          visited: visited.has(m.node_id),
          current: m.node_id === curId,
        })),
      }));
      return { chapters };
    }

    getSavesMap() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.SAVES) || '{}');
      } catch {
        return {};
      }
    }

    getSavesList() {
      const map = this.getSavesMap();
      return Object.values(map);
    }

    saveSlot(slotId, sessionId) {
      const session = this.sessions[sessionId];
      if (!session) return null;
      const nodesMap = this.data.nodes || BUILTIN_OFFLINE_DATA.nodes;
      const node = nodesMap[session.current_node_id];
      const map = this.getSavesMap();
      const speakerPrefix = node && node.speaker ? `${node.speaker}：` : '';
      const record = {
        slot_id: String(slotId),
        session_snapshot: JSON.parse(JSON.stringify(session)),
        chapter_title: node ? node.chapter_title : '',
        snippet: node ? `${speakerPrefix}${node.text}` : '',
        bg: node ? (node.cg || node.bg) : 'assets/backgrounds/bg_chenghuai.png',
        affection: session.affection,
        mentor_affection: session.mentor_affection ?? 10,
        evidence: session.evidence,
        timestamp: new Date().toLocaleString('zh-CN', { hour12: false }),
      };
      map[String(slotId)] = record;
      localStorage.setItem(STORAGE_KEYS.SAVES, JSON.stringify(map));
      return record;
    }

    loadSlot(slotId) {
      const map = this.getSavesMap();
      const rec = map[String(slotId)];
      if (!rec || !rec.session_snapshot) return null;
      const snap = JSON.parse(JSON.stringify(rec.session_snapshot));
      snap.session_id = 'offline-' + Date.now();
      snap.affection = snap.affection ?? 35;
      snap.mentor_affection = snap.mentor_affection ?? 10;
      snap.evidence = snap.evidence ?? 0;
      this.sessions[snap.session_id] = snap;
      return this.createPayload(snap, `已读取存档位 ${slotId === '0' ? 'Q.SAVE' : slotId === '99' ? 'AUTO' : slotId}`);
    }

    deleteSlot(slotId) {
      const map = this.getSavesMap();
      delete map[String(slotId)];
      localStorage.setItem(STORAGE_KEYS.SAVES, JSON.stringify(map));
      return { ok: true };
    }

    getGallery() {
      const meta = this.getMeta();
      const unlockedCgs = this.getUnlockedCgs();
      const unlockedEndings = this.getUnlockedEndings();
      const unlockedCgSet = new Set(unlockedCgs);
      const unlockedEndSet = new Set(unlockedEndings);

      const cgs = (meta.cgs && meta.cgs.length >= 8 ? meta.cgs : DEFAULT_CGS_CATALOG).map((c) => ({
        ...c,
        unlocked: unlockedCgSet.has(c.id),
      }));
      const endings = (meta.endings && meta.endings.length >= 6 ? meta.endings : DEFAULT_ENDINGS_CATALOG).map((e) => ({
        ...e,
        unlocked: unlockedEndSet.has(e.id),
      }));

      return {
        unlocked_cgs: unlockedCgs,
        unlocked_endings: unlockedEndings,
        cgs,
        endings,
        characters: meta.characters || BUILTIN_OFFLINE_DATA.meta.characters,
        unlocked_cg_count: cgs.filter((c) => c.unlocked).length,
        total_cg_count: cgs.length,
        unlocked_ending_count: endings.filter((e) => e.unlocked).length,
        total_ending_count: endings.length,
      };
    }
  }

  /* ========================================================================
     Main Application Controller
     ======================================================================== */
  class GalgameApp {
    constructor() {
      this.offline = new OfflineEngine();
      this.isOfflineMode = global.location.protocol === 'file:';
      this.meta = null;
      this.payload = null;
      this.sessionId = null;

      // UI & playback state
      this.isTyping = false;
      this.fullText = '';
      this.typeTimer = null;
      this.autoMode = false;
      this.autoTimer = null;
      this.skipMode = false;
      this.skipTimer = null;
      this.activeBgSlot = 'a';
      this.toastTimer = null;
      this.savesModalMode = 'save'; // 'save' | 'load'
      this.galleryTab = 'cgs'; // 'cgs' | 'chars' | 'endings'
      this.selectedCharId = 'xumingchi';
      this.selectedCharSpriteIdx = 0;
      this.charZoomTier = 'normal'; // 'normal' | 'closeup' | 'whisper'

      // Config
      this.config = this.loadConfig();

      // Canvas engines
      this.titleWeather = new global.WeatherCanvasEngine(document.getElementById('title-canvas'), 'osmanthus');
      this.stageWeather = new global.WeatherCanvasEngine(document.getElementById('effects-canvas'), 'none');

      this.cacheElements();
      this.bindEvents();
      this.applyConfigToUI();
      this.init();
    }

    loadConfig() {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.CONFIG) || '{}');
        return {
          textSpeedMs: saved.textSpeedMs || 26,
          autoDelayMs: saved.autoDelayMs || 2000,
          bgmVolume: saved.bgmVolume ?? 0.5,
          sfxEnabled: saved.sfxEnabled ?? true,
        };
      } catch {
        return { textSpeedMs: 26, autoDelayMs: 2000, bgmVolume: 0.5, sfxEnabled: true };
      }
    }

    saveConfig() {
      localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(this.config));
    }

    cacheElements() {
      this.el = {
        titleScreen: document.getElementById('title-screen'),
        gameStage: document.getElementById('game-stage'),
        connPill: document.getElementById('connection-mode-pill'),
        metaTitle: document.getElementById('meta-title'),
        metaSubtitle: document.getElementById('meta-subtitle'),
        creditsBadge: document.getElementById('credits-badge'),
        btnStart: document.getElementById('btn-start'),
        btnContinue: document.getElementById('btn-continue'),
        btnTitleLoad: document.getElementById('btn-title-load'),
        btnTitleFlow: document.getElementById('btn-title-flow'),
        btnTitleGallery: document.getElementById('btn-title-gallery'),
        btnTitleConfig: document.getElementById('btn-title-config'),

        bgLayer: document.getElementById('bg-layer'),
        bgA: document.getElementById('bg-img-a'),
        bgB: document.getElementById('bg-img-b'),
        slotLeft: document.getElementById('slot-left'),
        slotCenter: document.getElementById('slot-center'),
        slotRight: document.getElementById('slot-right'),
        cgLayer: document.getElementById('cg-layer'),
        cgImage: document.getElementById('cg-image'),
        whisperVignette: document.getElementById('whisper-vignette'),
        heartbeat: document.getElementById('heartbeat-vignette'),

        hudChapter: document.getElementById('hud-chapter-title'),
        hudEvPips: document.getElementById('hud-evidence-pips'),
        hudEvNum: document.getElementById('hud-evidence-num'),
        toast: document.getElementById('toast-banner'),

        choiceOverlay: document.getElementById('choice-overlay'),
        dialogueContainer: document.getElementById('dialogue-container'),
        protagAvatar: document.getElementById('protag-avatar'),
        protagAvatarImg: document.getElementById('protag-avatar-img'),
        dialogueBox: document.getElementById('dialogue-box'),
        speakerBadge: document.getElementById('speaker-badge'),
        dialogueText: document.getElementById('dialogue-text'),
        dockAuto: document.getElementById('dock-auto'),
        dockSkip: document.getElementById('dock-skip'),
        dockBgm: document.getElementById('dock-bgm'),

        endingOverlay: document.getElementById('ending-overlay'),
        endingTitle: document.getElementById('ending-title'),
        endingSummary: document.getElementById('ending-summary'),
        endingStatAff: document.getElementById('ending-stat-affection'),
        endingStatEv: document.getElementById('ending-stat-evidence'),

        modalFlowchart: document.getElementById('modal-flowchart'),
        flowchartContainer: document.getElementById('flowchart-container'),
        modalSaves: document.getElementById('modal-saves'),
        savesGrid: document.getElementById('saves-grid'),
        savesTabSave: document.getElementById('saves-tab-save'),
        savesTabLoad: document.getElementById('saves-tab-load'),
        modalGallery: document.getElementById('modal-gallery'),
        galleryTabCgs: document.getElementById('gallery-tab-cgs'),
        galleryTabChars: document.getElementById('gallery-tab-chars'),
        galleryTabEndings: document.getElementById('gallery-tab-endings'),
        galleryCgsPanel: document.getElementById('gallery-cgs-panel'),
        galleryCharsPanel: document.getElementById('gallery-chars-panel'),
        galleryEndingsPanel: document.getElementById('gallery-endings-panel'),
        charList: document.getElementById('char-list'),
        charSpriteBox: document.getElementById('char-sprite-box'),
        charViewerImg: document.getElementById('char-viewer-img'),
        charViewerName: document.getElementById('char-viewer-name'),
        charViewerRole: document.getElementById('char-viewer-role'),
        charViewerTagline: document.getElementById('char-viewer-tagline'),
        charViewerPoem: document.getElementById('char-viewer-poem'),
        charViewerControls: document.getElementById('char-viewer-controls'),
        cgLightbox: document.getElementById('cg-lightbox'),
        cgLightboxImg: document.getElementById('cg-lightbox-img'),
        cgLightboxCaption: document.getElementById('cg-lightbox-caption'),

        modalLog: document.getElementById('modal-log'),
        logList: document.getElementById('log-list'),
        modalConfig: document.getElementById('modal-config'),
        cfgTextSpeed: document.getElementById('cfg-text-speed'),
        cfgTextSpeedVal: document.getElementById('cfg-text-speed-val'),
        cfgAutoDelay: document.getElementById('cfg-auto-delay'),
        cfgAutoDelayVal: document.getElementById('cfg-auto-delay-val'),
        cfgBgmVolume: document.getElementById('cfg-bgm-volume'),
        cfgBgmVolumeVal: document.getElementById('cfg-bgm-volume-val'),
        cfgSfxToggle: document.getElementById('cfg-sfx-toggle'),
      };
    }

    normalizeAssetUrl(url) {
      if (!url) return '';
      if (url.startsWith('/assets/')) return url.slice(1);
      return url;
    }

    async apiRequest(path, options = {}) {
      if (this.isOfflineMode) throw new Error('Offline mode active');
      const res = await fetch(path, {
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
        ...options,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }

    async init() {
      // Unlock audio on first gesture anywhere
      const unlockOnce = () => {
        global.GalAudioSynth.unlock();
        global.GalAudioSynth.setMood(this.payload ? this.payload.node.bgm : 'title_osmanthus');
        document.removeEventListener('pointerdown', unlockOnce);
        document.removeEventListener('keydown', unlockOnce);
      };
      document.addEventListener('pointerdown', unlockOnce);
      document.addEventListener('keydown', unlockOnce);

      // Try FastAPI /api/meta first, seamlessly fall back to offline engine
      try {
        if (global.location.protocol === 'file:') throw new Error('file protocol');
        const meta = await this.apiRequest('/api/meta');
        this.meta = meta;
        this.isOfflineMode = false;
        this.el.connPill.textContent = '在线模式 · FastAPI 已连接';
      } catch {
        this.isOfflineMode = true;
        this.meta = this.offline.getMeta();
        this.el.connPill.textContent = '离线典藏模式 · 本地直开可玩';
      }

      this.renderMeta();
      await this.refreshContinueButton();
    }

    renderMeta() {
      if (!this.meta) return;
      if (this.meta.title) this.el.metaTitle.textContent = this.meta.title;
      if (this.meta.subtitle) this.el.metaSubtitle.textContent = this.meta.subtitle;
      if (this.meta.credits) {
        this.el.creditsBadge.innerHTML = `<span class="dot"></span><span>Backend: ${this.meta.credits.backend || 'Gemini 4 Carbon (High)'} &nbsp;|&nbsp; Frontend: ${this.meta.credits.frontend || 'Gemini 4 Neon'}</span>`;
      }
      // Update protagonist bust portrait url if customized in meta
      const protag = (this.meta.characters || []).find((c) => c.id === 'baoyicheng');
      if (protag && this.el.protagAvatarImg) {
        const list = this.normalizeSpritesList(protag);
        if (list[0]?.url) {
          this.el.protagAvatarImg.src = list[0].url;
        }
      }
    }

    async fetchSavesList() {
      if (!this.isOfflineMode) {
        try {
          const res = await this.apiRequest('/api/saves');
          return Array.isArray(res) ? res : (res.slots || res.saves || []);
        } catch {
          this.isOfflineMode = true;
        }
      }
      return this.offline.getSavesList();
    }

    async refreshContinueButton() {
      const saves = await this.fetchSavesList();
      const nonEmpty = saves.filter((s) => Boolean(s && s.exists !== false && !s.empty && (s.saved_at || s.timestamp || s.chapter_title || s.session_snapshot)));
      this.el.btnContinue.disabled = nonEmpty.length === 0;
    }

    bindEvents() {
      // Title buttons
      this.el.btnStart.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.startNewGame();
      });
      this.el.btnContinue.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.continueLatestSave();
      });
      this.el.btnTitleLoad.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.openSavesModal('load');
      });
      this.el.btnTitleFlow.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.openFlowchartModal();
      });
      this.el.btnTitleGallery.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.openGalleryModal();
      });
      this.el.btnTitleConfig.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.openModal(this.el.modalConfig);
      });

      // Dialogue advance click
      this.el.dialogueBox.addEventListener('click', (e) => {
        if (e.target.closest('.quick-dock')) return;
        global.GalAudioSynth.playClick();
        this.handleAdvanceClick();
      });

      // Quick Dock actions
      document.getElementById('quick-dock').addEventListener('click', (e) => {
        const btn = e.target.closest('.dock-btn');
        if (!btn) return;
        e.stopPropagation();
        global.GalAudioSynth.playClick();
        this.handleDockAction(btn.dataset.action);
      });

      // Right-click & click-to-unhide
      this.el.gameStage.addEventListener('contextmenu', (e) => {
        if (!this.el.gameStage.classList.contains('is-hidden') && !this.hasOpenModal()) {
          e.preventDefault();
          this.toggleHideUI();
        }
      });

      this.el.gameStage.addEventListener('click', (e) => {
        if (document.body.classList.contains('ui-hidden')) {
          e.stopPropagation();
          this.toggleHideUI(false);
        }
      });

      // Ending overlay buttons
      document.getElementById('btn-ending-flow').addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.openFlowchartModal();
      });
      document.getElementById('btn-ending-gallery').addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.openGalleryModal();
      });
      document.getElementById('btn-ending-title').addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.returnToTitle();
      });

      // Modal close buttons & backdrop click
      document.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => {
          global.GalAudioSynth.playClick();
          this.closeAllModals();
        });
      });
      document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
        backdrop.addEventListener('click', (e) => {
          if (e.target === backdrop) this.closeAllModals();
        });
      });

      // Saves mode switch
      this.el.savesTabSave.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.openSavesModal('save');
      });
      this.el.savesTabLoad.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.openSavesModal('load');
      });

      // Gallery 3 tabs & Lightbox
      this.el.galleryTabCgs.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.switchGalleryTab('cgs');
      });
      this.el.galleryTabChars.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.switchGalleryTab('chars');
      });
      this.el.galleryTabEndings.addEventListener('click', () => {
        global.GalAudioSynth.playClick();
        this.switchGalleryTab('endings');
      });
      this.el.cgLightbox.addEventListener('click', () => {
        this.el.cgLightbox.classList.add('hidden');
      });

      // Config controls
      this.el.cfgTextSpeed.addEventListener('input', (e) => {
        this.config.textSpeedMs = Number(e.target.value);
        this.el.cfgTextSpeedVal.textContent = this.config.textSpeedMs;
        this.saveConfig();
      });
      this.el.cfgAutoDelay.addEventListener('input', (e) => {
        this.config.autoDelayMs = Number(e.target.value);
        this.el.cfgAutoDelayVal.textContent = (this.config.autoDelayMs / 1000).toFixed(1);
        this.saveConfig();
      });
      this.el.cfgBgmVolume.addEventListener('input', (e) => {
        const pct = Number(e.target.value);
        this.config.bgmVolume = pct / 100;
        this.el.cfgBgmVolumeVal.textContent = pct;
        global.GalAudioSynth.setVolume(this.config.bgmVolume);
        this.saveConfig();
      });
      this.el.cfgSfxToggle.addEventListener('click', () => {
        this.config.sfxEnabled = !this.config.sfxEnabled;
        global.GalAudioSynth.setSfxEnabled(this.config.sfxEnabled);
        this.el.cfgSfxToggle.textContent = this.config.sfxEnabled ? '已开启' : '已关闭';
        this.saveConfig();
      });

      // Keyboard shortcuts & Wheel up for Backlog
      document.addEventListener('keydown', (e) => this.handleKeydown(e));
      this.el.gameStage.addEventListener('wheel', (e) => {
        if (e.deltaY < -35 && !this.hasOpenModal() && this.payload) {
          this.openLogModal();
        }
      }, { passive: true });
    }

    applyConfigToUI() {
      this.el.cfgTextSpeed.value = this.config.textSpeedMs;
      this.el.cfgTextSpeedVal.textContent = this.config.textSpeedMs;
      this.el.cfgAutoDelay.value = this.config.autoDelayMs;
      this.el.cfgAutoDelayVal.textContent = (this.config.autoDelayMs / 1000).toFixed(1);
      const pct = Math.round(this.config.bgmVolume * 100);
      this.el.cfgBgmVolume.value = pct;
      this.el.cfgBgmVolumeVal.textContent = pct;
      this.el.cfgSfxToggle.textContent = this.config.sfxEnabled ? '已开启' : '已关闭';
      global.GalAudioSynth.setVolume(this.config.bgmVolume);
      global.GalAudioSynth.setSfxEnabled(this.config.sfxEnabled);
    }

    hasOpenModal() {
      return (
        !this.el.cgLightbox.classList.contains('hidden') ||
        Boolean(document.querySelector('.modal-backdrop:not(.hidden)'))
      );
    }

    openModal(modalEl) {
      this.stopAutoAndSkip();
      modalEl.classList.remove('hidden');
    }

    closeAllModals() {
      document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
      this.el.cgLightbox.classList.add('hidden');
    }

    handleKeydown(e) {
      if (e.key === 'Escape') {
        if (!this.el.cgLightbox.classList.contains('hidden')) {
          this.el.cgLightbox.classList.add('hidden');
          return;
        }
        if (this.hasOpenModal()) {
          this.closeAllModals();
          return;
        }
        if (document.body.classList.contains('ui-hidden')) {
          this.toggleHideUI(false);
        }
        return;
      }

      if (this.hasOpenModal() || this.el.gameStage.classList.contains('is-hidden')) return;

      if (e.key === ' ' || e.key === 'Enter') {
        if (!this.el.endingOverlay.classList.contains('hidden')) return;
        e.preventDefault();
        if (document.body.classList.contains('ui-hidden')) {
          this.toggleHideUI(false);
          return;
        }
        this.handleAdvanceClick();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.openLogModal();
      }
    }

    /* --------------------------------------------------------------------
       Gameplay Actions
       -------------------------------------------------------------------- */
    enterGameStage() {
      this.el.titleScreen.classList.add('is-hidden');
      this.el.gameStage.classList.remove('is-hidden');
      this.el.endingOverlay.classList.add('hidden');
      this.toggleHideUI(false);
    }

    returnToTitle() {
      this.stopAutoAndSkip();
      this.closeAllModals();
      this.el.endingOverlay.classList.add('hidden');
      this.el.gameStage.classList.add('is-hidden');
      this.el.titleScreen.classList.remove('is-hidden');
      global.GalAudioSynth.setHeartbeat(false);
      global.GalAudioSynth.setMood('title_osmanthus');
      this.refreshContinueButton();
    }

    async startNewGame() {
      this.stopAutoAndSkip();
      let payload;
      if (!this.isOfflineMode) {
        try {
          payload = await this.apiRequest('/api/game/new', { method: 'POST', body: '{}' });
        } catch {
          this.isOfflineMode = true;
        }
      }
      if (!payload) {
        payload = this.offline.newGame();
      }
      this.enterGameStage();
      this.applyPayload(payload);
    }

    async continueLatestSave() {
      const saves = await this.fetchSavesList();
      const nonEmpty = saves.filter((s) => Boolean(s && s.exists !== false && !s.empty && (s.saved_at || s.timestamp || s.chapter_title || s.session_snapshot)));
      if (nonEmpty.length === 0) return;
      const sorted = nonEmpty.slice().sort((a, b) => String(b.saved_at || b.timestamp || '').localeCompare(String(a.saved_at || a.timestamp || '')));
      await this.loadFromSlot(sorted[0].slot_id);
    }

    handleAdvanceClick() {
      if (!this.payload) return;
      if (this.isTyping) {
        this.finishTypingImmediately();
        return;
      }
      const node = this.payload.node;
      if (node.choices && node.choices.length > 0) return;
      if (node.ending) return;
      this.advanceStory(null);
    }

    async advanceStory(choiceId) {
      if (!this.sessionId) return;
      let payload;
      if (!this.isOfflineMode) {
        try {
          payload = await this.apiRequest('/api/game/advance', {
            method: 'POST',
            body: JSON.stringify({ session_id: this.sessionId, choice_id: choiceId }),
          });
        } catch {
          this.isOfflineMode = true;
        }
      }
      if (!payload) {
        payload = this.offline.advance(this.sessionId, choiceId);
      }
      this.applyPayload(payload, Boolean(choiceId));
    }

    async jumpToNode(nodeId) {
      let payload;
      if (!this.isOfflineMode) {
        try {
          payload = await this.apiRequest('/api/game/jump', {
            method: 'POST',
            body: JSON.stringify({ session_id: this.sessionId || '', node_id: nodeId }),
          });
        } catch {
          this.isOfflineMode = true;
        }
      }
      if (!payload) {
        payload = this.offline.jump(this.sessionId, nodeId);
      }
      this.closeAllModals();
      this.enterGameStage();
      this.applyPayload(payload, true);
    }

    /* --------------------------------------------------------------------
       Render PlayPayload onto Stage (Senren*Banka First-Person POV)
       -------------------------------------------------------------------- */
    applyPayload(payload, triggerAutosave = false) {
      this.payload = payload;
      this.sessionId = payload.session_id;
      const { state, node, toast } = payload;
      const cameraMode = node.camera || 'normal';

      // Auto-save quietly on major choices or chapter change
      if (triggerAutosave || (node.chapter_id && this._lastChapterId && node.chapter_id !== this._lastChapterId)) {
        this.performSave('99', true);
      }
      this._lastChapterId = node.chapter_id;

      // 1. Background crossfade + 3-tier camera zoom & shake
      this.updateBackground(this.normalizeAssetUrl(node.bg), cameraMode);

      // 2. CG or Sprites
      if (node.cg) {
        this.el.cgImage.src = this.normalizeAssetUrl(node.cg);
        this.el.cgLayer.classList.add('visible');
        this.hideAllSprites();
      } else {
        this.el.cgLayer.classList.remove('visible');
        this.updateSprites(node.sprites || [], cameraMode);
      }

      // 3. Weather, Whisper Vignette, Heartbeat & BGM
      this.stageWeather.setMode(node.weather || 'none');
      this.el.whisperVignette.classList.toggle('active', cameraMode === 'whisper');
      this.el.heartbeat.classList.toggle('active', Boolean(node.heartbeat));
      global.GalAudioSynth.setHeartbeat(Boolean(node.heartbeat));
      global.GalAudioSynth.setMood(node.bgm || 'rain_ink');

      // 4. Top HUD (Minimalist Chapter Ribbon + Evidence Seal Pips Only; NO numeric affection!)
      this.el.hudChapter.textContent = node.chapter_title || state.chapter_title || '澄怀阁夜雨';

      const maxEv = state.max_evidence || 5;
      const ev = Math.max(0, state.evidence || 0);
      this.el.hudEvNum.textContent = `${ev}/${maxEv}`;
      this.el.hudEvPips.innerHTML = Array.from({ length: maxEv }, (_, i) =>
        `<span class="ev-pip ${i < ev ? 'filled' : ''}"></span>`
      ).join('');

      const cleanToast = sanitizeToast(toast);
      if (cleanToast) {
        this.showToast(cleanToast);
        global.GalAudioSynth.playChime();
      }

      // 5. First-Person Protagonist Bust Portrait (#protag-avatar), Speaker Badge & Inner Monologue
      const speakerId = node.speaker_id || 'narrator';
      const speakerName = (node.speaker || '').trim();
      const isProtag = speakerId === 'baoyicheng';
      const isMonologue = speakerId === 'thought' || speakerId === 'narrator' || !speakerName || speakerName === '旁白';

      this.el.protagAvatar.classList.toggle('visible', isProtag);
      this.el.dialogueContainer.classList.toggle('has-protag', isProtag);
      this.el.speakerBadge.classList.toggle('hidden-badge', isMonologue);
      this.el.dialogueText.classList.toggle('is-monologue', isMonologue);

      if (!isMonologue) {
        this.el.speakerBadge.textContent = speakerName;
        const charInfo = (this.meta?.characters || []).find((c) => c.id === speakerId);
        const speakerColor = charInfo?.color || '#E5B55C';
        this.el.speakerBadge.style.setProperty('--speaker-color', speakerColor);
        this.el.speakerBadge.style.borderColor = speakerColor;
      }

      // 6. Choices vs Dialogue
      this.el.choiceOverlay.classList.add('hidden');
      this.el.choiceOverlay.innerHTML = '';

      if (node.ending) {
        this.stopAutoAndSkip();
        this.startTypewriter(node.text || '', () => {
          setTimeout(() => this.showEndingCurtain(node.ending, state), 750);
        });
      } else {
        this.startTypewriter(node.text || '', () => {
          if (node.choices && node.choices.length > 0) {
            this.stopAutoAndSkip();
            this.renderChoices(node.choices);
          } else if (this.skipMode) {
            this.skipTimer = setTimeout(() => this.advanceStory(null), 160);
          } else if (this.autoMode) {
            this.autoTimer = setTimeout(() => this.advanceStory(null), this.config.autoDelayMs);
          }
        });
      }
    }

    updateBackground(url, cameraMode) {
      this.el.bgLayer.classList.toggle('camera-closeup', cameraMode === 'closeup');
      this.el.bgLayer.classList.toggle('camera-whisper', cameraMode === 'whisper');

      if (cameraMode === 'shake') {
        this.el.gameStage.classList.remove('camera-shake');
        void this.el.gameStage.offsetWidth;
        this.el.gameStage.classList.add('camera-shake');
      } else {
        this.el.gameStage.classList.remove('camera-shake');
      }

      if (!url) return;
      const currentImg = this.activeBgSlot === 'a' ? this.el.bgA : this.el.bgB;
      const nextImg = this.activeBgSlot === 'a' ? this.el.bgB : this.el.bgA;
      if (currentImg.getAttribute('data-url') === url) return;

      nextImg.src = url;
      nextImg.setAttribute('data-url', url);
      nextImg.classList.add('active');
      currentImg.classList.remove('active');
      this.activeBgSlot = this.activeBgSlot === 'a' ? 'b' : 'a';
    }

    hideAllSprites() {
      [this.el.slotLeft, this.el.slotCenter, this.el.slotRight].forEach((slot) => {
        slot.classList.add('hidden');
        slot.classList.remove('is-active', 'is-dim', 'is-zoom', 'is-whisper');
      });
    }

    updateSprites(sprites, cameraMode) {
      const slotMap = {
        left: this.el.slotLeft,
        center: this.el.slotCenter,
        right: this.el.slotRight,
      };
      // First-person POV: baoyicheng is never rendered as a giant stage sprite
      const stageSprites = (sprites || []).filter((sp) => sp && sp.id !== 'baoyicheng');
      const usedPositions = new Set();

      stageSprites.forEach((sp) => {
        const defaultPos = stageSprites.length === 1 ? 'center' : 'center';
        const pos = slotMap[sp.position] ? sp.position : defaultPos;
        usedPositions.add(pos);
        const slot = slotMap[pos];
        const img = slot.querySelector('.sprite-img');
        const url = this.normalizeAssetUrl(sp.url);
        if (img.getAttribute('data-url') !== url) {
          img.src = url;
          img.setAttribute('data-url', url);
        }

        const isFocused = Boolean(sp.active) || stageSprites.length === 1;
        const isWhisper = sp.camera === 'whisper' || (cameraMode === 'whisper' && isFocused);
        const isCloseup = !isWhisper && (Boolean(sp.zoom) || sp.camera === 'closeup' || (cameraMode === 'closeup' && isFocused));

        slot.classList.remove('hidden');
        slot.classList.toggle('is-active', Boolean(sp.active));
        slot.classList.toggle('is-dim', !sp.active);
        slot.classList.toggle('is-zoom', isCloseup);
        slot.classList.toggle('is-whisper', isWhisper);
      });

      Object.keys(slotMap).forEach((pos) => {
        if (!usedPositions.has(pos)) {
          slotMap[pos].classList.add('hidden');
          slotMap[pos].classList.remove('is-active', 'is-dim', 'is-zoom', 'is-whisper');
        }
      });
    }

    startTypewriter(text, onComplete) {
      if (this.typeTimer) {
        clearInterval(this.typeTimer);
        this.typeTimer = null;
      }
      clearTimeout(this.autoTimer);
      clearTimeout(this.skipTimer);

      this.fullText = text;
      this.onTypeComplete = onComplete;

      if (this.skipMode) {
        this.finishTypingImmediately();
        return;
      }

      this.isTyping = true;
      let idx = 0;
      this.el.dialogueText.textContent = '';

      this.typeTimer = setInterval(() => {
        idx += 1;
        this.el.dialogueText.textContent = this.fullText.slice(0, idx);
        if (idx >= this.fullText.length) {
          this.finishTypingImmediately();
        }
      }, this.config.textSpeedMs);
    }

    finishTypingImmediately() {
      if (this.typeTimer) {
        clearInterval(this.typeTimer);
        this.typeTimer = null;
      }
      this.isTyping = false;
      this.el.dialogueText.innerHTML = '';
      this.el.dialogueText.appendChild(document.createTextNode(this.fullText));
      const cursor = document.createElement('span');
      cursor.className = 'seal-cursor';
      this.el.dialogueText.appendChild(cursor);

      if (typeof this.onTypeComplete === 'function') {
        const cb = this.onTypeComplete;
        this.onTypeComplete = null;
        cb();
      }
    }

    renderChoices(choices) {
      // Blind Choices: ONLY pure choice text, NEVER .choice-hint or affection numbers
      this.el.choiceOverlay.innerHTML = '';
      choices.forEach((choice, idx) => {
        const btn = document.createElement('button');
        btn.className = 'choice-card';
        btn.style.animationDelay = `${idx * 0.08}s`;
        btn.innerHTML = `<div class="choice-text">${this.escapeHtml(choice.text)}</div>`;
        btn.addEventListener('mouseenter', () => global.GalAudioSynth.playHover());
        btn.addEventListener('click', () => {
          global.GalAudioSynth.playClick();
          this.el.choiceOverlay.classList.add('hidden');
          this.advanceStory(choice.id);
        });
        this.el.choiceOverlay.appendChild(btn);
      });
      this.el.choiceOverlay.classList.remove('hidden');
    }

    showEndingCurtain(ending, state) {
      this.el.endingTitle.textContent = ending.title || '澄怀夜雨 · 终章';
      this.el.endingSummary.textContent = ending.summary || '';
      this.el.endingStatAff.textContent = computePoeticBondSummary(state, ending);
      this.el.endingStatEv.textContent = `线索 ◆ ${state.evidence || 0}/${state.max_evidence || 5}`;

      let bonusBtn = document.getElementById('btn-ending-bonus');
      if (ending.bonus_node_id) {
        if (!bonusBtn) {
          bonusBtn = document.createElement('button');
          bonusBtn.id = 'btn-ending-bonus';
          bonusBtn.className = 'btn-oriental';
          bonusBtn.textContent = '✦ 进入隐藏番外：闭馆后的专属助教';
          const btnContainer = document.getElementById('btn-ending-flow').parentElement;
          btnContainer.prepend(bonusBtn);
        }
        bonusBtn.style.display = 'inline-block';
        bonusBtn.onclick = () => {
          global.GalAudioSynth.playClick();
          this.el.endingOverlay.classList.add('hidden');
          this.jumpToNode(ending.bonus_node_id);
        };
      } else if (bonusBtn) {
        bonusBtn.style.display = 'none';
      }
      this.el.endingOverlay.classList.remove('hidden');
    }

    showToast(msg) {
      const clean = sanitizeToast(msg);
      if (!clean) return;
      clearTimeout(this.toastTimer);
      this.el.toast.textContent = clean;
      this.el.toast.classList.add('show');
      this.toastTimer = setTimeout(() => {
        this.el.toast.classList.remove('show');
      }, 3200);
    }

    /* --------------------------------------------------------------------
       Dock Actions (Q.SAVE, Q.LOAD, AUTO, SKIP, HIDE, etc.)
       -------------------------------------------------------------------- */
    handleDockAction(action) {
      switch (action) {
        case 'qsave':
          this.performSave('0', false);
          break;
        case 'qload':
          this.loadFromSlot('0');
          break;
        case 'save':
          this.openSavesModal('save');
          break;
        case 'load':
          this.openSavesModal('load');
          break;
        case 'auto':
          this.toggleAutoMode();
          break;
        case 'skip':
          this.toggleSkipMode();
          break;
        case 'log':
          this.openLogModal();
          break;
        case 'flow':
          this.openFlowchartModal();
          break;
        case 'gallery':
          this.openGalleryModal();
          break;
        case 'bgm': {
          const on = global.GalAudioSynth.toggleMute();
          this.el.dockBgm.classList.toggle('is-on', on);
          this.showToast(on ? '琴音已开启' : '琴音已静音');
          break;
        }
        case 'hide':
          this.toggleHideUI(true);
          break;
        case 'title':
          this.returnToTitle();
          break;
      }
    }

    toggleAutoMode() {
      this.autoMode = !this.autoMode;
      if (this.autoMode) this.skipMode = false;
      this.el.dockAuto.classList.toggle('is-on', this.autoMode);
      this.el.dockSkip.classList.toggle('is-on', this.skipMode);
      clearTimeout(this.autoTimer);
      if (this.autoMode && !this.isTyping && this.payload && !(this.payload.node.choices?.length)) {
        this.autoTimer = setTimeout(() => this.advanceStory(null), this.config.autoDelayMs);
      }
    }

    toggleSkipMode() {
      this.skipMode = !this.skipMode;
      if (this.skipMode) this.autoMode = false;
      this.el.dockSkip.classList.toggle('is-on', this.skipMode);
      this.el.dockAuto.classList.toggle('is-on', this.autoMode);
      clearTimeout(this.skipTimer);
      if (this.skipMode && this.payload && !(this.payload.node.choices?.length) && !this.payload.node.ending) {
        this.finishTypingImmediately();
      }
    }

    stopAutoAndSkip() {
      this.autoMode = false;
      this.skipMode = false;
      clearTimeout(this.autoTimer);
      clearTimeout(this.skipTimer);
      this.el.dockAuto.classList.remove('is-on');
      this.el.dockSkip.classList.remove('is-on');
    }

    toggleHideUI(force) {
      const next = typeof force === 'boolean' ? force : !document.body.classList.contains('ui-hidden');
      document.body.classList.toggle('ui-hidden', next);
    }

    /* --------------------------------------------------------------------
       Modals: Flowchart, Saves, Gallery (3 Tabs), Backlog
       -------------------------------------------------------------------- */
    async openFlowchartModal() {
      let data;
      if (!this.isOfflineMode) {
        try {
          const qs = this.sessionId ? `?session_id=${encodeURIComponent(this.sessionId)}` : '';
          data = await this.apiRequest(`/api/flowchart${qs}`);
        } catch {
          this.isOfflineMode = true;
        }
      }
      if (!data) {
        data = this.offline.getFlowchart(this.sessionId);
      }

      this.el.flowchartContainer.innerHTML = '';
      (data.chapters || []).forEach((ch) => {
        const block = document.createElement('div');
        block.className = 'flow-chapter';
        block.innerHTML = `<h4 class="flow-chapter-title">${this.escapeHtml(ch.title || ch.chapter_title)}</h4>`;

        const row = document.createElement('div');
        row.className = 'flow-nodes';
        (ch.milestones || ch.nodes || []).forEach((m, idx) => {
          if (idx > 0) {
            const conn = document.createElement('span');
            conn.className = 'flow-connector';
            row.appendChild(conn);
          }
          const isVisited = Boolean(m.visited || m.unlocked);
          const isCurrent = Boolean(m.current || m.is_current);
          const nodeBtn = document.createElement('button');
          nodeBtn.className = `flow-node ${isVisited ? 'visited' : ''} ${isCurrent ? 'current' : ''}`;
          nodeBtn.disabled = !isVisited;
          nodeBtn.innerHTML = `
            <div class="flow-node-kind">${this.escapeHtml(m.kind || 'scene')}</div>
            <div class="flow-node-label">${isVisited ? this.escapeHtml(m.label) : '？？？'}</div>
            ${!isVisited && m.lock_hint ? `<div class="flow-node-hint">🔒 ${this.escapeHtml(m.lock_hint)}</div>` : ''}
          `;
          if (isVisited) {
            nodeBtn.addEventListener('click', () => {
              global.GalAudioSynth.playClick();
              this.jumpToNode(m.node_id);
            });
          }
          row.appendChild(nodeBtn);
        });
        block.appendChild(row);
        this.el.flowchartContainer.appendChild(block);
      });

      this.openModal(this.el.modalFlowchart);
    }

    async openSavesModal(mode = 'save') {
      if (mode === 'save' && !this.sessionId) {
        mode = 'load';
      }
      this.savesModalMode = mode;
      this.el.savesTabSave.classList.toggle('secondary', mode !== 'save');
      this.el.savesTabLoad.classList.toggle('secondary', mode !== 'load');
      this.el.savesTabSave.style.display = this.sessionId ? 'inline-block' : 'none';

      const saves = await this.fetchSavesList();
      const saveMap = {};
      saves.forEach((s) => {
        if (s && s.slot_id !== undefined) saveMap[String(s.slot_id)] = s;
      });

      const slotIds = ['0', '99', ...Array.from({ length: 12 }, (_, i) => String(i + 1))];
      this.el.savesGrid.innerHTML = '';

      slotIds.forEach((slotId) => {
        const rawRec = saveMap[slotId];
        const isFilled = Boolean(rawRec && rawRec.exists !== false && !rawRec.empty && (rawRec.saved_at || rawRec.timestamp || rawRec.chapter_title || rawRec.session_snapshot));
        const rec = isFilled ? rawRec : null;
        const tag = slotId === '0' ? '快速存档 Q.SAVE' : slotId === '99' ? '自动存档 AUTO' : `存档位 ${slotId.padStart(2, '0')}`;
        const card = document.createElement('div');
        card.className = 'save-card';

        const thumbUrl = (rec && (rec.thumb_url || rec.bg)) ? this.normalizeAssetUrl(rec.thumb_url || rec.bg) : 'assets/backgrounds/bg_chenghuai.png';
        const snippet = rec ? (rec.preview_text || rec.snippet || '') : '暂无记录';
        const timeStr = rec ? (rec.saved_at || rec.timestamp || '') : '';
        card.innerHTML = `
          <div class="save-card-top">
            <div class="save-thumb">
              ${rec ? `<img src="${this.escapeHtml(thumbUrl)}" alt="存档缩略图" />` : ''}
            </div>
            <div class="save-meta">
              <div class="save-slot-tag">${tag}</div>
              <div class="save-chapter">${rec ? this.escapeHtml(rec.chapter_title || '已记录进度') : '空存档位'}</div>
              <div class="save-snippet">${this.escapeHtml(snippet)}</div>
            </div>
          </div>
          <div class="save-card-bottom">
            <span>${rec ? `${this.escapeHtml(timeStr)} · 线索 ◆ ${rec.evidence ?? 0}/5` : '—'}</span>
            <div class="save-actions"></div>
          </div>
        `;

        const actions = card.querySelector('.save-actions');
        if (mode === 'save' && this.sessionId && slotId !== '99') {
          const btnSave = document.createElement('button');
          btnSave.className = 'btn-oriental';
          btnSave.style.padding = '5px 10px';
          btnSave.style.fontSize = '12px';
          btnSave.textContent = '保存';
          btnSave.addEventListener('click', async () => {
            global.GalAudioSynth.playClick();
            await this.performSave(slotId, false);
            this.openSavesModal('save');
          });
          actions.appendChild(btnSave);
        }
        if (rec) {
          const btnLoad = document.createElement('button');
          btnLoad.className = 'btn-oriental secondary';
          btnLoad.style.padding = '5px 10px';
          btnLoad.style.fontSize = '12px';
          btnLoad.textContent = '读取';
          btnLoad.addEventListener('click', () => {
            global.GalAudioSynth.playClick();
            this.loadFromSlot(slotId);
          });
          actions.appendChild(btnLoad);

          const btnDel = document.createElement('button');
          btnDel.className = 'btn-oriental danger';
          btnDel.style.padding = '5px 10px';
          btnDel.style.fontSize = '12px';
          btnDel.textContent = '删';
          btnDel.addEventListener('click', async () => {
            global.GalAudioSynth.playClick();
            await this.deleteSlot(slotId);
            this.openSavesModal(this.savesModalMode);
          });
          actions.appendChild(btnDel);
        }

        this.el.savesGrid.appendChild(card);
      });

      this.openModal(this.el.modalSaves);
    }

    async performSave(slotId, silent = false) {
      if (!this.sessionId) return;
      if (!this.isOfflineMode) {
        try {
          await this.apiRequest(`/api/saves/${encodeURIComponent(slotId)}`, {
            method: 'POST',
            body: JSON.stringify({ session_id: this.sessionId }),
          });
          if (!silent) this.showToast(slotId === '0' ? '快速存档成功' : `已保存至存档位 ${slotId}`);
          this.refreshContinueButton();
          return;
        } catch {
          this.isOfflineMode = true;
        }
      }
      this.offline.saveSlot(slotId, this.sessionId);
      if (!silent) this.showToast(slotId === '0' ? '快速存档成功' : `已保存至存档位 ${slotId}`);
      this.refreshContinueButton();
    }

    async loadFromSlot(slotId) {
      let payload;
      if (!this.isOfflineMode) {
        try {
          payload = await this.apiRequest(`/api/saves/${encodeURIComponent(slotId)}/load`, { method: 'POST', body: '{}' });
        } catch {
          this.isOfflineMode = true;
        }
      }
      if (!payload) {
        payload = this.offline.loadSlot(slotId);
      }
      if (!payload) {
        this.showToast('该存档位为空');
        return;
      }
      this.closeAllModals();
      this.enterGameStage();
      this.applyPayload(payload);
    }

    async deleteSlot(slotId) {
      if (!this.isOfflineMode) {
        try {
          await this.apiRequest(`/api/saves/${encodeURIComponent(slotId)}`, { method: 'DELETE' });
          this.refreshContinueButton();
          return;
        } catch {
          this.isOfflineMode = true;
        }
      }
      this.offline.deleteSlot(slotId);
      this.refreshContinueButton();
    }

    async openGalleryModal() {
      let data;
      if (!this.isOfflineMode) {
        try {
          data = await this.apiRequest('/api/gallery');
        } catch {
          this.isOfflineMode = true;
        }
      }
      if (!data) {
        data = this.offline.getGallery();
      }
      this._galleryData = data;
      this.switchGalleryTab(this.galleryTab);
      this.openModal(this.el.modalGallery);
    }

    switchGalleryTab(tab) {
      this.galleryTab = tab;
      this.el.galleryTabCgs.classList.toggle('secondary', tab !== 'cgs');
      this.el.galleryTabChars.classList.toggle('secondary', tab !== 'chars');
      this.el.galleryTabEndings.classList.toggle('secondary', tab !== 'endings');

      this.el.galleryCgsPanel.classList.toggle('hidden', tab !== 'cgs');
      this.el.galleryCharsPanel.classList.toggle('hidden', tab !== 'chars');
      this.el.galleryEndingsPanel.classList.toggle('hidden', tab !== 'endings');

      if (tab === 'cgs') {
        this.renderGalleryCgs();
      } else if (tab === 'chars') {
        this.renderGalleryCharacters();
      } else {
        this.renderGalleryEndings();
      }
    }

    buildMergedCgsList(data) {
      const incoming = data.cgs || this.meta?.cgs || [];
      if (incoming.length >= 8) return incoming;
      const byId = new Map(incoming.map((c) => [c.id, c]));
      const merged = DEFAULT_CGS_CATALOG.map((def) => byId.get(def.id) || def);
      incoming.forEach((c) => {
        if (!merged.some((m) => m.id === c.id)) merged.push(c);
      });
      return merged;
    }

    renderGalleryCgs() {
      const data = this._galleryData || this.offline.getGallery();
      const unlockedSet = new Set([
        ...(data.unlocked_cgs || []),
        ...(this.payload?.state?.unlocked_cgs || []),
        ...this.offline.getUnlockedCgs(),
      ]);
      const cgs = this.buildMergedCgsList(data);
      this.el.galleryCgsPanel.innerHTML = '';

      cgs.forEach((cg) => {
        const isUnlocked = Boolean(cg.unlocked || unlockedSet.has(cg.id) || unlockedSet.has(cg.url));
        const imgUrl = this.normalizeAssetUrl(cg.url);
        const card = document.createElement('div');
        card.className = `cg-card ${isUnlocked ? '' : 'locked'}`;
        card.innerHTML = `
          <img src="${this.escapeHtml(imgUrl)}" alt="${this.escapeHtml(cg.title)}" onerror="this.onerror=null;this.src='assets/backgrounds/bg_chenghuai.png';" />
          <div class="cg-card-info">
            <div class="cg-card-title">${isUnlocked ? this.escapeHtml(cg.title) : `未解锁 · ${this.escapeHtml(cg.chapter || '')}`}</div>
            <div class="cg-card-desc">${isUnlocked ? this.escapeHtml(cg.description || '') : '推进对应剧情分支即可解锁此事件 CG'}</div>
          </div>
        `;
        if (isUnlocked) {
          card.addEventListener('click', () => {
            global.GalAudioSynth.playClick();
            this.el.cgLightboxImg.src = imgUrl;
            this.el.cgLightboxCaption.textContent = `${cg.title} — ${cg.description || ''}`;
            this.el.cgLightbox.classList.remove('hidden');
          });
        }
        this.el.galleryCgsPanel.appendChild(card);
      });
    }

    normalizeSpritesList(charObj) {
      const resolveLabel = (key, explicitLabel) => {
        if (explicitLabel) return explicitLabel;
        if (charObj.id === 'qiuqiuqiu' && key === 'blush') return '傲娇脸红';
        return SPRITE_LABEL_MAP[key] || key || '标准立绘';
      };

      const raw = charObj.sprites;
      if (Array.isArray(raw) && raw.length > 0) {
        return raw.map((item, idx) => {
          if (typeof item === 'string') {
            const key = item.includes('blush') ? 'blush'
              : item.includes('tease') ? 'tease'
              : item.includes('cold') ? 'cold'
              : item.includes('close') ? 'close'
              : item.includes('smirk') ? 'smirk'
              : item.includes('smile') ? 'smile'
              : item.includes('cool') ? 'cool'
              : (charObj.id === 'xumingchi' ? 'cool' : 'default');
            return {
              id: key || `v${idx}`,
              label: resolveLabel(key, null),
              url: this.normalizeAssetUrl(item),
            };
          }
          const key = item.id || `v${idx}`;
          return {
            id: key,
            label: resolveLabel(key, item.label || item.name),
            url: this.normalizeAssetUrl(item.url),
          };
        });
      }
      if (raw && typeof raw === 'object' && Object.keys(raw).length > 0) {
        return Object.entries(raw).map(([k, v]) => ({
          id: k,
          label: resolveLabel(k, null),
          url: this.normalizeAssetUrl(v),
        }));
      }
      return [{ id: 'default', label: SPRITE_LABEL_MAP.default, url: `assets/characters/${charObj.id}.png` }];
    }

    renderGalleryCharacters() {
      const data = this._galleryData || this.offline.getGallery();
      const chars = (data.characters && data.characters.length > 0)
        ? data.characters
        : (this.meta?.characters || BUILTIN_OFFLINE_DATA.meta.characters);

      this.el.charList.innerHTML = '';

      chars.forEach((ch) => {
        const btn = document.createElement('button');
        btn.className = `char-list-item ${ch.id === this.selectedCharId ? 'active' : ''}`;
        btn.innerHTML = `<div style="font-family:var(--font-serif);font-size:16px;">${this.escapeHtml(ch.name)}</div><div style="font-size:11px;color:var(--gold);margin-top:2px;">${this.escapeHtml(ch.role || '')}</div>`;
        btn.addEventListener('click', () => {
          global.GalAudioSynth.playClick();
          this.selectedCharId = ch.id;
          this.selectedCharSpriteIdx = 0;
          this.renderGalleryCharacters();
        });
        this.el.charList.appendChild(btn);
      });

      const currentChar = chars.find((c) => c.id === this.selectedCharId) || chars[0];
      if (!currentChar) return;
      const spriteList = this.normalizeSpritesList(currentChar);
      const safeIdx = this.selectedCharSpriteIdx % spriteList.length;
      const activeSprite = spriteList[safeIdx];
      const fallbackUrl = currentChar.id === 'xumingchi'
        ? 'assets/characters/xumingchi_cool.png'
        : `assets/characters/${currentChar.id}.png`;

      this.el.charViewerImg.onerror = () => {
        if (this.el.charViewerImg.getAttribute('src') !== fallbackUrl) {
          this.el.charViewerImg.src = fallbackUrl;
        }
      };
      this.el.charViewerImg.src = activeSprite.url;
      this.el.charViewerName.textContent = `${currentChar.name}${currentChar.age ? ` (${currentChar.age})` : ''}`;
      this.el.charViewerRole.textContent = currentChar.role || '';
      this.el.charViewerTagline.textContent = currentChar.tagline || currentChar.description || '';
      this.el.charViewerPoem.textContent = currentChar.poem || '';

      this.el.charSpriteBox.classList.remove('zoom-normal', 'zoom-closeup', 'zoom-whisper');
      this.el.charSpriteBox.classList.add(`zoom-${this.charZoomTier}`);

      this.el.charViewerControls.innerHTML = '';

      // 3-tier Zoom buttons: 中景 / 近景 / 耳语特写
      const zoomTiers = [
        { key: 'normal', label: '中景' },
        { key: 'closeup', label: '近景' },
        { key: 'whisper', label: '耳语特写' },
      ];
      zoomTiers.forEach((tier) => {
        const zBtn = document.createElement('button');
        zBtn.className = `btn-oriental ${this.charZoomTier === tier.key ? '' : 'secondary'}`;
        zBtn.textContent = tier.label;
        zBtn.addEventListener('click', () => {
          global.GalAudioSynth.playClick();
          this.charZoomTier = tier.key;
          this.renderGalleryCharacters();
        });
        this.el.charViewerControls.appendChild(zBtn);
      });

      // Expression differential buttons
      if (spriteList.length > 0) {
        spriteList.forEach((sp, idx) => {
          const spBtn = document.createElement('button');
          spBtn.className = `btn-oriental ${idx === safeIdx ? '' : 'secondary'}`;
          spBtn.textContent = sp.label;
          spBtn.addEventListener('click', () => {
            global.GalAudioSynth.playClick();
            this.selectedCharSpriteIdx = idx;
            this.renderGalleryCharacters();
          });
          this.el.charViewerControls.appendChild(spBtn);
        });
      }
    }

    buildMergedEndingsList(data) {
      const incoming = data.endings || this.meta?.endings || [];
      if (incoming.length >= 6) return incoming;
      const byId = new Map(incoming.map((e) => [e.id, e]));
      const merged = DEFAULT_ENDINGS_CATALOG.map((def) => byId.get(def.id) || def);
      incoming.forEach((e) => {
        if (!merged.some((m) => m.id === e.id)) merged.push(e);
      });
      return merged;
    }

    renderGalleryEndings() {
      const data = this._galleryData || this.offline.getGallery();
      const unlockedSet = new Set([
        ...(data.unlocked_endings || []),
        ...(this.meta?.unlocked_endings || []),
        ...(this.payload?.state?.unlocked_endings || []),
        ...this.offline.getUnlockedEndings(),
      ]);

      const endings = this.buildMergedEndingsList(data);
      const enriched = endings.map((e) => ({
        ...e,
        isUnlocked: Boolean(e.unlocked || unlockedSet.has(e.id)),
      }));
      const unlockedCount = enriched.filter((e) => e.isUnlocked).length;
      const totalCount = enriched.length;
      const pct = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

      this.el.galleryEndingsPanel.innerHTML = `
        <div class="endings-summary-bar">
          <div class="endings-progress-count">多结局解锁进度：${unlockedCount} / ${totalCount}</div>
          <div class="endings-progress-track">
            <div class="endings-progress-fill" style="width: ${pct}%;"></div>
          </div>
        </div>
        <div class="endings-grid" id="endings-grid-inner"></div>
      `;

      const grid = this.el.galleryEndingsPanel.querySelector('#endings-grid-inner');
      enriched.forEach((end) => {
        const card = document.createElement('div');
        card.className = `ending-ach-card ${end.isUnlocked ? '' : 'locked'}`;
        card.innerHTML = `
          <div>
            <div class="ending-ach-top">
              <div>
                <h4 class="ending-ach-title">${end.isUnlocked ? this.escapeHtml(end.title) : '？？？ · 未解锁结局'}</h4>
                <div class="ending-ach-sub">${end.isUnlocked ? this.escapeHtml(end.subtitle || '') : '继续探索不同抉择分支'}</div>
              </div>
              <span class="ending-stamp ${end.isUnlocked ? 'unlocked' : 'locked'}">${end.isUnlocked ? '已达成' : '未解锁'}</span>
            </div>
            <p class="ending-ach-desc" style="margin-top: 10px;">${end.isUnlocked ? this.escapeHtml(end.description || end.summary || '') : '达成对应羁绊与关键线索路线即可揭开此终章。'}</p>
          </div>
          <div class="ending-ach-cond">触发契机：${this.escapeHtml(end.condition || '探索分支剧情')}</div>
        `;
        grid.appendChild(card);
      });
    }

    openLogModal() {
      const history = this.payload?.state?.history || [];
      this.el.logList.innerHTML = '';
      if (history.length === 0) {
        this.el.logList.innerHTML = '<p style="color:var(--text-muted);">暂无对话履历。</p>';
      } else {
        history.forEach((entry) => {
          const item = document.createElement('div');
          item.className = 'log-entry';
          const charInfo = (this.meta?.characters || []).find((c) => c.id === entry.speaker_id);
          const color = charInfo?.color || '#E5B55C';
          const speakerLabel = entry.speaker_id === 'thought' ? '内心独白' : (entry.speaker || '旁白');
          item.innerHTML = `
            <span class="log-speaker" style="border-color:${color};color:${color};">${this.escapeHtml(speakerLabel)}</span>
            <p class="log-text">${this.escapeHtml(entry.text || '')}</p>
          `;
          this.el.logList.appendChild(item);
        });
      }
      this.openModal(this.el.modalLog);
      const body = this.el.modalLog.querySelector('.modal-body');
      body.scrollTop = body.scrollHeight;
    }

    escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    global.galApp = new GalgameApp();
  });
})(window);
