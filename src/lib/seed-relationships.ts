import type { RelType } from "./types";

export type SeedRelationship = {
  from: string;
  to: string;
  relType: RelType;
  label: string;
  attitude: string;
  isKey: boolean;
};

export const SAMPLE_RELATIONSHIPS: SeedRelationship[] = [
  { from: "heroine", to: "萧承渊", relType: "love", label: "未说破", attitude: "互相托付，情意压在礼法之下", isKey: true },
  { from: "heroine", to: "顾清晏", relType: "trust", label: "同僚知己", attitude: "彼此交底，可共查档", isKey: true },
  { from: "heroine", to: "裴照", relType: "trust", label: "听令", attitude: "裴照先听沈晚，再听世子", isKey: true },
  { from: "heroine", to: "柳氏", relType: "trust", label: "母女", attitude: "亲近，但柳氏仍有隐瞒", isKey: true },
  { from: "heroine", to: "谢临川", relType: "secret", label: "试探欣赏", attitude: "互相打量，尚未结盟", isKey: true },
  { from: "heroine", to: "沈侯爷", relType: "trust", label: "父女", attitude: "敬重，也在查他的旧伤", isKey: true },
  { from: "heroine", to: "宁贵妃", relType: "hostile", label: "朝中对峙", attitude: "宁贵妃欲夺勘合印", isKey: true },
  { from: "heroine", to: "陆怀瑾", relType: "secret", label: "求证", attitude: "陆怀瑾怀疑侯府，却认可她的能力", isKey: false },
  { from: "heroine", to: "霍长风", relType: "trust", label: "求粮", attitude: "霍长风来求勘合放行冬粮", isKey: false },
  { from: "heroine", to: "耶律明", relType: "secret", label: "谨慎敬意", attitude: "质子观察她是否把他当人看", isKey: false },
  { from: "萧承渊", to: "谢临川", relType: "secret", label: "亦敌亦友", attitude: "旧怨未消，今夜或需联手", isKey: true },
  { from: "萧承渊", to: "裴照", relType: "secret", label: "互相试探", attitude: "都在护宴，效忠对象并不完全相同", isKey: true },
  { from: "萧承渊", to: "柳氏", relType: "trust", label: "长辈观察", attitude: "柳氏满意他的分寸，仍在看", isKey: false },
  { from: "萧承渊", to: "萧承瑾", relType: "trust", label: "兄弟", attitude: "护弟，也防他惹事", isKey: false },
  { from: "萧承渊", to: "霍长风", relType: "trust", label: "旧部", attitude: "军中过命的交情", isKey: false },
  { from: "顾清晏", to: "陆怀瑾", relType: "hostile", label: "防查档", attitude: "清晏提防他把矛头对准沈晚", isKey: false },
  { from: "顾清晏", to: "谢临川", relType: "trust", label: "同科旧识", attitude: "能说上话，尚未深交", isKey: false },
  { from: "裴照", to: "夜鸦", relType: "hostile", label: "交过手", attitude: "认得对方步法，尚未照面", isKey: true },
  { from: "裴照", to: "曹公公", relType: "hostile", label: "防拉拢", attitude: "曹公公想买通暗卫", isKey: false },
  { from: "柳氏", to: "阿蘅", relType: "trust", label: "庇护", attitude: "阿蘅只把伤口真相告诉过柳氏", isKey: true },
  { from: "柳氏", to: "沈侯爷", relType: "trust", label: "相敬", attitude: "夫妻同心，各有隐瞒", isKey: false },
  { from: "宁贵妃", to: "曹公公", relType: "trust", label: "驱使", attitude: "曹公公奉命取印，也在自留后路", isKey: true },
  { from: "宁贵妃", to: "苏半夏", relType: "secret", label: "商路", attitude: "苏记背后有贵妃母族的股", isKey: true },
  { from: "萧承瑾", to: "苏半夏", relType: "secret", label: "人情债", attitude: "承瑾答应告知西角门空隙", isKey: true },
  { from: "苏半夏", to: "陆怀瑾", relType: "hostile", label: "防查账", attitude: "苏半夏怕御史把账翻到商会", isKey: false },
  { from: "苏半夏", to: "夜鸦", relType: "secret", label: "引路", attitude: "有人借苏记把刺客引到西角门", isKey: false },
  { from: "霍长风", to: "耶律明", relType: "hostile", label: "互相警惕", attitude: "边将与质子彼此不放心", isKey: false },
  { from: "沈侯爷", to: "萧承渊", relType: "trust", label: "半子", attitude: "侯爷把世子当自己人", isKey: false },
  { from: "谢临川", to: "陆怀瑾", relType: "trust", label: "清流", attitude: "同路，但临川更想保住沈晚勘合权", isKey: false },
  { from: "阿蘅", to: "裴照", relType: "trust", label: "救命", attitude: "阿蘅曾救过裴照一命", isKey: false },
];
