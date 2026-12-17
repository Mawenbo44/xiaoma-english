const vocab = [
  ["Actually", "实际上", "日常"],
  ["It turns out", "结果发现；原来如此", "口语"],
  ["Eventually", "最终", "日常"],
  ["Make sense", "有道理；讲得通", "口语"],
  ["Reasoning model", "推理模型", "AI"],
  ["Context window", "上下文窗口", "AI"],
  ["Supply chain", "供应链", "商业"],
  ["Anthropic", "AI 公司名称 · Claude 的开发公司", "实体"],
  ["Claude Code", "AI 编程工具", "实体"],
  ["OpenAI", "AI 公司名称", "实体"],
  ["Gemini", "模型系列名称", "实体"],
];
const nav = [
  ["today", "今日"],
  ["read", "阅读"],
  ["vocab", "词库"],
  ["coach", "AI 教练"],
  ["me", "我的"],
];
const cards = [
  [
    "Improve",
    "改善、提升",
    "AI can improve your workflow.",
    "AI 能改善你的工作流程。",
  ],
  [
    "Workflow",
    "工作流程",
    "Can you show me your workflow?",
    "你能给我看看你的工作流程吗？",
  ],
  [
    "It turns out",
    "原来、结果发现",
    "It turns out I was wrong.",
    "原来是我错了。",
  ],
  [
    "Actually",
    "其实、实际上",
    "I actually like this idea.",
    "其实我喜欢这个想法。",
  ],
  [
    "Save time",
    "节省时间",
    "We can save time by working together.",
    "我们可以通过合作节省时间。",
  ],
];
vocab.unshift(
  ...cards
    .filter((c) => !vocab.some((v) => v[0] === c[0]))
    .map((c, i) => [c[0], c[1], i === 1 ? "AI" : "日常"]),
);
vocab.push(
  ["AI agent", "AI 智能体", "AI"],
  ["Claude", "模型系列 · Anthropic", "实体"],
  ["Codex", "AI 编程工具 · OpenAI", "实体"],
  ["Cursor", "AI 编程工作台", "实体"],
  ["Fair enough", "有道理、可以理解", "口语"],
  ["Partnership", "合作关系", "商业"],
  ["Culture", "文化", "文化"],
  ["Automate", "使自动化", "AI"],
);
const dict = Object.fromEntries(vocab.map((v) => [v[0].toLowerCase(), v[1]]));
Object.assign(dict, {
  ai: "人工智能",
  agents: "智能体（复数）",
  can: "能、可以",
  your: "你的",
  repetitive: "重复的",
  tasks: "任务",
  and: "和、并且",
  help: "帮助",
  teams: "团队",
  focus: "集中注意力",
  on: "在……上",
  creative: "有创造力的",
  work: "工作",
  i: "我",
  was: "是（过去式）",
  wrong: "错误的",
  we: "我们",
  time: "时间",
  it: "它",
  like: "喜欢",
  this: "这个",
  idea: "想法",
  save: "节省",
  by: "通过",
  working: "工作",
  together: "一起",
  how: "如何",
  does: "助动词",
  turns: "转变",
  out: "向外",
  "focus on": "专注于",
  "repetitive tasks": "重复性任务",
  "creative work": "创造性工作",
});
const topics = [
  [
    "What can AI do for your work?",
    "AI 能为你的工作做什么？",
    "AI can improve my workflow.",
  ],
  [
    "What do you like to do after work?",
    "下班后你喜欢做什么？",
    "I like to read after work.",
  ],
  ["How can we save time?", "我们怎样才能节省时间？", "We can work together."],
];
topics.push([
  "What is the main idea of the post?",
  "试着用一句英文说出帖子的主旨。",
  "The post is about …",
]);

const sample =
  "I thought AI was hard to use. It turns out an AI agent can help me save time. I use it to check orders.";
Object.assign(dict, {
  thought: "以为",
  hard: "困难的",
  use: "使用",
  check: "核对",
  orders: "订单",
  me: "我",
  to: "到；用于引出动作",
  agent: "智能体",
  an: "一个",
  "check orders": "核对订单",
  show: "展示",
  you: "你",
  my: "我的",
});
const plan = [
  ["词汇唤醒", "today", 4],
  ["短帖精读", "read", 10],
  ["听力跟读", "today", 6],
  ["主动表达", "coach", 8],
  ["复盘记录", "me", 2],
];
export { cards, vocab, nav, topics, dict, sample, plan };
