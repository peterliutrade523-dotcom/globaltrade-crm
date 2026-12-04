import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Users,
  Bell,
  Plus,
  Search,
  FileSpreadsheet,
  Upload,
  Download,
  Globe,
  X,
  Trash2,
  Award,
  UserPlus,
  Sliders,
  KeyRound,
  Lock,
} from 'lucide-react';

// ============================================================================
// 1. 常量与基础业务配置
// ============================================================================

const STORAGE_KEYS = {
  CUSTOMERS: 'crm_v2_customers',
  TEAM_MEMBERS: 'crm_v2_team_members',
  CURRENT_USER_ID: 'crm_v2_current_user_id',
  TRANSFER_REQUESTS: 'crm_v2_transfer_requests',
  SCORING_CONFIG: 'crm_v2_scoring_config',
  CODE_RULES: 'crm_v2_customer_code_rules',
  USED_CODES_HISTORY: 'crm_v2_used_codes_history',
  CUSTOM_FIELDS_CONFIG: 'crm_v2_custom_fields_config',
  FOLLOWUP_METHODS: 'crm_v2_followup_methods',
};

const DEFAULT_FORM_FIELD_ORDER = [
  'customerCode',
  'companyName',
  'contactName',
  'jobTitle',
  'phone',
  'email',
  'country',
  'productInterest',
  'estimatedQuantity',
  'source',
  'stage',
  'nextFollowup',
];

const DEFAULT_CUSTOM_FIELDS_CONFIG = {
  fieldOrder: DEFAULT_FORM_FIELD_ORDER,
  builtInOverrides: {},
  customFields: [],
};

// 全球国家与地区标准 ISO 二字代码库（支持中文常用名、别名、英文名与代码直接匹配）
const WORLD_COUNTRY_ENTRIES = [
  { code: 'CN', name: '中国', aliases: ['China', 'PRC', '中国大陆'] },
  { code: 'HK', name: '中国香港', aliases: ['香港', 'Hong Kong'] },
  { code: 'MO', name: '中国澳门', aliases: ['澳门', 'Macau', 'Macao'] },
  { code: 'TW', name: '中国台湾', aliases: ['台湾', 'Taiwan'] },
  { code: 'US', name: '美国', aliases: ['USA', 'United States', 'America', '美利坚合众国'] },
  { code: 'SA', name: '沙特阿拉伯', aliases: ['沙特', 'Saudi Arabia', 'KSA'] },
  { code: 'VN', name: '越南', aliases: ['Vietnam', 'Viet Nam'] },
  { code: 'AE', name: '阿联酋', aliases: ['阿拉伯联合酋长国', 'UAE', 'United Arab Emirates', '迪拜', 'Dubai'] },
  { code: 'IN', name: '印度', aliases: ['India'] },
  { code: 'RU', name: '俄罗斯', aliases: ['Russia', 'Russian Federation'] },
  { code: 'CL', name: '智利', aliases: ['Chile'] },
  { code: 'IR', name: '伊朗', aliases: ['Iran', 'Islamic Republic of Iran'] },
  { code: 'IQ', name: '伊拉克', aliases: ['Iraq'] },
  { code: 'TR', name: '土耳其', aliases: ['Turkey', 'Turkiye', 'Türkiye'] },
  { code: 'EG', name: '埃及', aliases: ['Egypt'] },
  { code: 'BR', name: '巴西', aliases: ['Brazil'] },
  { code: 'MX', name: '墨西哥', aliases: ['Mexico'] },
  { code: 'DE', name: '德国', aliases: ['Germany'] },
  { code: 'GB', name: '英国', aliases: ['UK', 'United Kingdom', 'Britain', 'England'] },
  { code: 'FR', name: '法国', aliases: ['France'] },
  { code: 'IT', name: '意大利', aliases: ['Italy'] },
  { code: 'ES', name: '西班牙', aliases: ['Spain'] },
  { code: 'PT', name: '葡萄牙', aliases: ['Portugal'] },
  { code: 'NL', name: '荷兰', aliases: ['Netherlands', 'Holland'] },
  { code: 'BE', name: '比利时', aliases: ['Belgium'] },
  { code: 'CH', name: '瑞士', aliases: ['Switzerland'] },
  { code: 'AT', name: '奥地利', aliases: ['Austria'] },
  { code: 'SE', name: '瑞典', aliases: ['Sweden'] },
  { code: 'NO', name: '挪威', aliases: ['Norway'] },
  { code: 'FI', name: '芬兰', aliases: ['Finland'] },
  { code: 'DK', name: '丹麦', aliases: ['Denmark'] },
  { code: 'PL', name: '波兰', aliases: ['Poland'] },
  { code: 'CZ', name: '捷克', aliases: ['Czechia', 'Czech Republic'] },
  { code: 'SK', name: '斯洛伐克', aliases: ['Slovakia'] },
  { code: 'HU', name: '匈牙利', aliases: ['Hungary'] },
  { code: 'RO', name: '罗马尼亚', aliases: ['Romania'] },
  { code: 'BG', name: '保加利亚', aliases: ['Bulgaria'] },
  { code: 'GR', name: '希腊', aliases: ['Greece'] },
  { code: 'UA', name: '乌克兰', aliases: ['Ukraine'] },
  { code: 'BY', name: '白俄罗斯', aliases: ['Belarus'] },
  { code: 'KZ', name: '哈萨克斯坦', aliases: ['Kazakhstan'] },
  { code: 'UZ', name: '乌兹别克斯坦', aliases: ['Uzbekistan'] },
  { code: 'TM', name: '土库曼斯坦', aliases: ['Turkmenistan'] },
  { code: 'KG', name: '吉尔吉斯斯坦', aliases: ['Kyrgyzstan'] },
  { code: 'TJ', name: '塔吉克斯坦', aliases: ['Tajikistan'] },
  { code: 'MN', name: '蒙古', aliases: ['蒙古国', 'Mongolia'] },
  { code: 'JP', name: '日本', aliases: ['Japan'] },
  { code: 'KR', name: '韩国', aliases: ['南韩', 'Korea', 'South Korea', 'Republic of Korea'] },
  { code: 'KP', name: '朝鲜', aliases: ['North Korea'] },
  { code: 'TH', name: '泰国', aliases: ['Thailand'] },
  { code: 'MY', name: '马来西亚', aliases: ['大马', 'Malaysia'] },
  { code: 'SG', name: '新加坡', aliases: ['Singapore'] },
  { code: 'ID', name: '印度尼西亚', aliases: ['印尼', 'Indonesia'] },
  { code: 'PH', name: '菲律宾', aliases: ['Philippines'] },
  { code: 'MM', name: '缅甸', aliases: ['Myanmar', 'Burma'] },
  { code: 'KH', name: '柬埔寨', aliases: ['Cambodia'] },
  { code: 'LA', name: '老挝', aliases: ['Laos'] },
  { code: 'BN', name: '文莱', aliases: ['Brunei'] },
  { code: 'TL', name: '东帝汶', aliases: ['Timor-Leste', 'East Timor'] },
  { code: 'PK', name: '巴基斯坦', aliases: ['Pakistan'] },
  { code: 'BD', name: '孟加拉国', aliases: ['孟加拉', 'Bangladesh'] },
  { code: 'LK', name: '斯里兰卡', aliases: ['Sri Lanka'] },
  { code: 'NP', name: '尼泊尔', aliases: ['Nepal'] },
  { code: 'BT', name: '不丹', aliases: ['Bhutan'] },
  { code: 'MV', name: '马尔代夫', aliases: ['Maldives'] },
  { code: 'AF', name: '阿富汗', aliases: ['Afghanistan'] },
  { code: 'IL', name: '以色列', aliases: ['Israel'] },
  { code: 'JO', name: '约旦', aliases: ['Jordan'] },
  { code: 'LB', name: '黎巴嫩', aliases: ['Lebanon'] },
  { code: 'SY', name: '叙利亚', aliases: ['Syria'] },
  { code: 'KW', name: '科威特', aliases: ['Kuwait'] },
  { code: 'QA', name: '卡塔尔', aliases: ['Qatar'] },
  { code: 'BH', name: '巴林', aliases: ['Bahrain'] },
  { code: 'OM', name: '阿曼', aliases: ['Oman'] },
  { code: 'YE', name: '也门', aliases: ['Yemen'] },
  { code: 'GE', name: '格鲁吉亚', aliases: ['Georgia'] },
  { code: 'AM', name: '亚美尼亚', aliases: ['Armenia'] },
  { code: 'AZ', name: '阿塞拜疆', aliases: ['Azerbaijan'] },
  { code: 'CY', name: '塞浦路斯', aliases: ['Cyprus'] },
  { code: 'AU', name: '澳大利亚', aliases: ['澳洲', 'Australia'] },
  { code: 'NZ', name: '新西兰', aliases: ['New Zealand'] },
  { code: 'PG', name: '巴布亚新几内亚', aliases: ['Papua New Guinea'] },
  { code: 'FJ', name: '斐济', aliases: ['Fiji'] },
  { code: 'SB', name: '所罗门群岛', aliases: ['Solomon Islands'] },
  { code: 'VU', name: '瓦努阿图', aliases: ['Vanuatu'] },
  { code: 'WS', name: '萨摩亚', aliases: ['Samoa'] },
  { code: 'TO', name: '汤加', aliases: ['Tonga'] },
  { code: 'CA', name: '加拿大', aliases: ['Canada'] },
  { code: 'AR', name: '阿根廷', aliases: ['Argentina'] },
  { code: 'PE', name: '秘鲁', aliases: ['Peru'] },
  { code: 'CO', name: '哥伦比亚', aliases: ['Colombia'] },
  { code: 'VE', name: '委内瑞拉', aliases: ['Venezuela'] },
  { code: 'EC', name: '厄瓜多尔', aliases: ['Ecuador'] },
  { code: 'BO', name: '玻利维亚', aliases: ['Bolivia'] },
  { code: 'PY', name: '巴拉圭', aliases: ['Paraguay'] },
  { code: 'UY', name: '乌拉圭', aliases: ['Uruguay'] },
  { code: 'GY', name: '圭亚那', aliases: ['Guyana'] },
  { code: 'SR', name: '苏里南', aliases: ['Suriname'] },
  { code: 'CR', name: '哥斯达黎加', aliases: ['Costa Rica'] },
  { code: 'PA', name: '巴拿马', aliases: ['Panama'] },
  { code: 'GT', name: '危地马拉', aliases: ['Guatemala'] },
  { code: 'HN', name: '洪都拉斯', aliases: ['Honduras'] },
  { code: 'SV', name: '萨尔瓦多', aliases: ['El Salvador'] },
  { code: 'NI', name: '尼加拉瓜', aliases: ['Nicaragua'] },
  { code: 'BZ', name: '伯利兹', aliases: ['Belize'] },
  { code: 'CU', name: '古巴', aliases: ['Cuba'] },
  { code: 'DO', name: '多米尼加', aliases: ['多米尼加共和国', 'Dominican Republic'] },
  { code: 'HT', name: '海地', aliases: ['Haiti'] },
  { code: 'JM', name: '牙买加', aliases: ['Jamaica'] },
  { code: 'TT', name: '特立尼达和多巴哥', aliases: ['Trinidad and Tobago'] },
  { code: 'BS', name: '巴哈马', aliases: ['Bahamas'] },
  { code: 'BB', name: '巴巴多斯', aliases: ['Barbados'] },
  { code: 'PR', name: '波多黎各', aliases: ['Puerto Rico'] },
  { code: 'ZA', name: '南非', aliases: ['South Africa'] },
  { code: 'NG', name: '尼日利亚', aliases: ['Nigeria'] },
  { code: 'KE', name: '肯尼亚', aliases: ['Kenya'] },
  { code: 'ET', name: '埃塞俄比亚', aliases: ['Ethiopia'] },
  { code: 'GH', name: '加纳', aliases: ['Ghana'] },
  { code: 'TZ', name: '坦桑尼亚', aliases: ['Tanzania'] },
  { code: 'UG', name: '乌干达', aliases: ['Uganda'] },
  { code: 'DZ', name: '阿尔及利亚', aliases: ['Algeria'] },
  { code: 'MA', name: '摩洛哥', aliases: ['Morocco'] },
  { code: 'TN', name: '突尼斯', aliases: ['Tunisia'] },
  { code: 'LY', name: '利比亚', aliases: ['Libya'] },
  { code: 'SD', name: '苏丹', aliases: ['Sudan'] },
  { code: 'SS', name: '南苏丹', aliases: ['South Sudan'] },
  { code: 'AO', name: '安哥拉', aliases: ['Angola'] },
  { code: 'MZ', name: '莫桑比克', aliases: ['Mozambique'] },
  { code: 'ZM', name: '赞比亚', aliases: ['Zambia'] },
  { code: 'ZW', name: '津巴布韦', aliases: ['Zimbabwe'] },
  { code: 'BW', name: '博茨瓦纳', aliases: ['Botswana'] },
  { code: 'NA', name: '纳米比亚', aliases: ['Namibia'] },
  { code: 'SN', name: '塞内加尔', aliases: ['Senegal'] },
  { code: 'CI', name: '科特迪瓦', aliases: ['象牙海岸', "Cote d'Ivoire", 'Ivory Coast'] },
  { code: 'CM', name: '喀麦隆', aliases: ['Cameroon'] },
  { code: 'CD', name: '刚果（金）', aliases: ['刚果民主共和国', 'DRC', 'Congo-Kinshasa'] },
  { code: 'CG', name: '刚果（布）', aliases: ['刚果共和国', 'Congo-Brazzaville'] },
  { code: 'GA', name: '加蓬', aliases: ['Gabon'] },
  { code: 'GQ', name: '赤道几内亚', aliases: ['Equatorial Guinea'] },
  { code: 'GN', name: '几内亚', aliases: ['Guinea'] },
  { code: 'ML', name: '马里', aliases: ['Mali'] },
  { code: 'BF', name: '布基纳法索', aliases: ['Burkina Faso'] },
  { code: 'NE', name: '尼日尔', aliases: ['Niger'] },
  { code: 'TD', name: '乍得', aliases: ['Chad'] },
  { code: 'MR', name: '毛里塔尼亚', aliases: ['Mauritania'] },
  { code: 'BJ', name: '贝宁', aliases: ['Benin'] },
  { code: 'TG', name: '多哥', aliases: ['Togo'] },
  { code: 'SL', name: '塞拉利昂', aliases: ['Sierra Leone'] },
  { code: 'LR', name: '利比里亚', aliases: ['Liberia'] },
  { code: 'GM', name: '冈比亚', aliases: ['Gambia'] },
  { code: 'GW', name: '几内亚比绍', aliases: ['Guinea-Bissau'] },
  { code: 'CV', name: '佛得角', aliases: ['Cape Verde', 'Cabo Verde'] },
  { code: 'RW', name: '卢旺达', aliases: ['Rwanda'] },
  { code: 'BI', name: '布隆迪', aliases: ['Burundi'] },
  { code: 'SO', name: '索马里', aliases: ['Somalia'] },
  { code: 'DJ', name: '吉布提', aliases: ['Djibouti'] },
  { code: 'ER', name: '厄立特里亚', aliases: ['Eritrea'] },
  { code: 'MW', name: '马拉维', aliases: ['Malawi'] },
  { code: 'MG', name: '马达加斯加', aliases: ['Madagascar'] },
  { code: 'MU', name: '毛里求斯', aliases: ['Mauritius'] },
  { code: 'SC', name: '塞舌尔', aliases: ['Seychelles'] },
  { code: 'KM', name: '科摩罗', aliases: ['Comoros'] },
  { code: 'LS', name: '莱索托', aliases: ['Lesotho'] },
  { code: 'SZ', name: '斯威士兰', aliases: ['埃斯瓦蒂尼', 'Eswatini', 'Swaziland'] },
  { code: 'CF', name: '中非', aliases: ['中非共和国', 'Central African Republic'] },
  { code: 'ST', name: '圣多美和普林西比', aliases: ['Sao Tome and Principe'] },
  { code: 'IE', name: '爱尔兰', aliases: ['Ireland'] },
  { code: 'IS', name: '冰岛', aliases: ['Iceland'] },
  { code: 'LU', name: '卢森堡', aliases: ['Luxembourg'] },
  { code: 'MC', name: '摩纳哥', aliases: ['Monaco'] },
  { code: 'LI', name: '列支敦士登', aliases: ['Liechtenstein'] },
  { code: 'AD', name: '安道尔', aliases: ['Andorra'] },
  { code: 'SM', name: '圣马力诺', aliases: ['San Marino'] },
  { code: 'VA', name: '梵蒂冈', aliases: ['Vatican'] },
  { code: 'MT', name: '马耳他', aliases: ['Malta'] },
  { code: 'EE', name: '爱沙尼亚', aliases: ['Estonia'] },
  { code: 'LV', name: '拉脱维亚', aliases: ['Latvia'] },
  { code: 'LT', name: '立陶宛', aliases: ['Lithuania'] },
  { code: 'MD', name: '摩尔多瓦', aliases: ['Moldova'] },
  { code: 'HR', name: '克罗地亚', aliases: ['Croatia'] },
  { code: 'SI', name: '斯洛文尼亚', aliases: ['Slovenia'] },
  { code: 'RS', name: '塞尔维亚', aliases: ['Serbia'] },
  { code: 'BA', name: '波黑', aliases: ['波斯尼亚和黑塞哥维那', 'Bosnia and Herzegovina'] },
  { code: 'ME', name: '黑山', aliases: ['Montenegro'] },
  { code: 'MK', name: '北马其顿', aliases: ['马其顿', 'North Macedonia'] },
  { code: 'AL', name: '阿尔巴尼亚', aliases: ['Albania'] },
  { code: 'XK', name: '科索沃', aliases: ['Kosovo'] },
  { code: 'PS', name: '巴勒斯坦', aliases: ['Palestine'] },
  { code: 'KI', name: '基里巴斯', aliases: ['Kiribati'] },
  { code: 'FM', name: '密克罗尼西亚', aliases: ['Micronesia'] },
  { code: 'MH', name: '马绍尔群岛', aliases: ['Marshall Islands'] },
  { code: 'PW', name: '帕劳', aliases: ['Palau'] },
  { code: 'NR', name: '瑙鲁', aliases: ['Nauru'] },
  { code: 'TV', name: '图瓦卢', aliases: ['Tuvalu'] },
  { code: 'AG', name: '安提瓜和巴布达', aliases: ['Antigua and Barbuda'] },
  { code: 'DM', name: '多米尼克', aliases: ['Dominica'] },
  { code: 'GD', name: '格林纳达', aliases: ['Grenada'] },
  { code: 'KN', name: '圣基茨和尼维斯', aliases: ['Saint Kitts and Nevis'] },
  { code: 'LC', name: '圣卢西亚', aliases: ['Saint Lucia'] },
  { code: 'VC', name: '圣文森特和格林纳丁斯', aliases: ['Saint Vincent and the Grenadines'] },
];

// 构建全球国家快速查询索引（支持中文全称、常见简称、英文名、二字国家码）
const WORLD_COUNTRY_LOOKUP = (() => {
  const map = new Map();
  WORLD_COUNTRY_ENTRIES.forEach((entry) => {
    const codeKey = entry.code.toLowerCase();
    map.set(codeKey, entry);
    map.set(entry.name.toLowerCase(), entry);
    (entry.aliases || []).forEach((alias) => {
      map.set(String(alias).trim().toLowerCase(), entry);
    });
  });
  return map;
})();

function mergeWorldCountriesIntoRules(baseRules) {
  const safeDigits = Math.max(2, Math.min(8, Number(baseRules?.digits) || 4));
  const safeDefaultCode = sanitizeCountryCode(baseRules?.defaultCode || 'GL', 'GL');
  const existingList = Array.isArray(baseRules?.countries) ? baseRules.countries : [];

  const merged = existingList.map((item, idx) => ({
    id: item.id || `c_${idx}_${sanitizeCountryCode(item.code, 'GL').toLowerCase()}`,
    country: String(item.country || '').trim(),
    code: sanitizeCountryCode(item.code, safeDefaultCode),
    nextSeq: Math.max(1, Number(item.nextSeq) || 1),
  }));

  const existingKeys = new Set();
  merged.forEach((item) => {
    existingKeys.add(normalizeCountryKey(item.country));
    const entry = WORLD_COUNTRY_LOOKUP.get(normalizeCountryKey(item.country));
    if (entry) {
      existingKeys.add(entry.name.toLowerCase());
      (entry.aliases || []).forEach((a) => existingKeys.add(String(a).trim().toLowerCase()));
    }
  });

  WORLD_COUNTRY_ENTRIES.forEach((entry) => {
    if (!existingKeys.has(entry.name.toLowerCase())) {
      merged.push({
        id: `c_iso_${entry.code.toLowerCase()}`,
        country: entry.name,
        code: entry.code,
        nextSeq: 1,
      });
      existingKeys.add(entry.name.toLowerCase());
    }
  });

  return {
    digits: safeDigits,
    defaultCode: safeDefaultCode,
    countries: merged,
  };
}

// 默认国家 / 地区编号规则（内置全球全部国家/地区，按实际顺序从 0001 开始顺延，序号不回收、不复用）
const DEFAULT_CODE_RULES_CONFIG = mergeWorldCountriesIntoRules({
  digits: 4,
  defaultCode: 'GL',
  countries: [],
});

function normalizeCountryKey(countryName) {
  return String(countryName || '').trim().toLowerCase();
}

function sanitizeCountryCode(rawCode, fallback = 'GL') {
  const cleaned = String(rawCode || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return cleaned || fallback;
}

function formatCustomerCode(prefix, seq, digits = 4) {
  const safePrefix = sanitizeCountryCode(prefix, 'GL');
  const safeDigits = Math.max(2, Math.min(8, Number(digits) || 4));
  const safeSeq = Math.max(1, Number(seq) || 1);
  return `${safePrefix}-${String(safeSeq).padStart(safeDigits, '0')}`;
}

function resolveCountryRule(countryName, codeRulesConfig = DEFAULT_CODE_RULES_CONFIG) {
  const rawName = String(countryName || '').trim();
  const key = normalizeCountryKey(rawName);
  const list = Array.isArray(codeRulesConfig?.countries) ? codeRulesConfig.countries : [];

  const directMatched = list.find((item) => normalizeCountryKey(item.country) === key);
  if (directMatched) {
    return {
      matchedRule: directMatched,
      country: directMatched.country,
      code: sanitizeCountryCode(directMatched.code, codeRulesConfig?.defaultCode || 'GL'),
      nextSeq: Math.max(1, Number(directMatched.nextSeq) || 1),
    };
  }

  const worldEntry = WORLD_COUNTRY_LOOKUP.get(key);
  if (worldEntry) {
    const matchedByIso = list.find(
      (item) =>
        sanitizeCountryCode(item.code, '') === worldEntry.code ||
        normalizeCountryKey(item.country) === normalizeCountryKey(worldEntry.name)
    );
    if (matchedByIso) {
      return {
        matchedRule: matchedByIso,
        country: matchedByIso.country,
        code: sanitizeCountryCode(matchedByIso.code, worldEntry.code),
        nextSeq: Math.max(1, Number(matchedByIso.nextSeq) || 1),
      };
    }
    return {
      matchedRule: null,
      country: worldEntry.name,
      code: worldEntry.code,
      nextSeq: 1,
    };
  }

  const fallbackCode = sanitizeCountryCode(codeRulesConfig?.defaultCode || 'GL', 'GL');
  return {
    matchedRule: null,
    country: rawName,
    code: fallbackCode,
    nextSeq: 1,
  };
}

function getAllAllocatedCodes(customersList = [], usedCodesHistory = []) {
  const set = new Set();
  (customersList || []).forEach((c) => {
    const val = String(c?.customerCode || '').trim().toUpperCase();
    if (val) set.add(val);
  });
  (usedCodesHistory || []).forEach((code) => {
    const val = String(code || '').trim().toUpperCase();
    if (val) set.add(val);
  });
  return set;
}

function findNextAvailableCode(prefix, startSeq, digits, allocatedSet) {
  let seq = Math.max(1, Number(startSeq) || 1);
  let candidate = formatCustomerCode(prefix, seq, digits);
  while (allocatedSet.has(candidate.toUpperCase())) {
    seq += 1;
    candidate = formatCustomerCode(prefix, seq, digits);
  }
  return { code: candidate, seq, nextSeqAfterAllocation: seq + 1 };
}

const STAGES = [
  { id: '新线索', label: '新线索' },
  { id: '初次触达', label: '初次触达' },
  { id: '有效回复', label: '有效回复' },
  { id: '确认需求', label: '确认需求' },
  { id: '制作方案', label: '制作方案' },
  { id: '已报价', label: '已报价' },
  { id: '已成交', label: '已成交' },
];

const SOURCES = [
  '谷歌搜索',
  'LinkedIn',
  'Facebook',
  '海关数据',
  '独立站询盘',
  '展会',
  '转介绍',
];

const FOLLOWUP_METHODS = [
  'Email',
  'WhatsApp',
  '微信',
  '电话',
  'LinkedIn消息',
  'Facebook消息',
  '面谈',
];

const DEFAULT_SCORING_DIMENSIONS = [
  {
    id: 'customerType',
    title: '客户类型',
    options: [
      { id: 'ct_factory', label: '终端制造商/工厂', points: 20 },
      { id: 'ct_contractor', label: '工程承包商', points: 15 },
      { id: 'ct_trader', label: '贸易商/代理', points: 10 },
      { id: 'ct_individual', label: '个人/中间商', points: 5 },
    ],
  },
  {
    id: 'contactRole',
    title: '联系人职位',
    options: [
      { id: 'cr_ceo', label: '老板/创始人/CEO', points: 20 },
      { id: 'cr_director', label: '采购/技术总监', points: 15 },
      { id: 'cr_engineer', label: '普通采购/工程师', points: 10 },
      { id: 'cr_unknown', label: '职位待确认', points: 5 },
    ],
  },
  {
    id: 'requirementClarity',
    title: '需求明确度',
    options: [
      { id: 'rc_drawing', label: '有图纸/具体规格', points: 20 },
      { id: 'rc_clear', label: '明确产品与数量', points: 15 },
      { id: 'rc_inquiry', label: '仅初步询价', points: 10 },
      { id: 'rc_unknown', label: '需求未知', points: 5 },
    ],
  },
  {
    id: 'engagement',
    title: '沟通活跃度',
    options: [
      { id: 'en_deep', label: '已加WhatsApp/深聊', points: 20 },
      { id: 'en_active', label: '邮件/社媒有来回', points: 15 },
      { id: 'en_reply', label: '有效回复', points: 10 },
      { id: 'en_none', label: '尚未回复', points: 5 },
    ],
  },
  {
    id: 'purchaseVolume',
    title: '采购体量',
    options: [
      { id: 'pv_multi', label: '多条整线设备', points: 20 },
      { id: 'pv_single_line', label: '单条整线设备', points: 15 },
      { id: 'pv_unit', label: '单机设备', points: 10 },
      { id: 'pv_unknown', label: '体量未知', points: 5 },
    ],
  },
];

const INITIAL_TEAM_MEMBERS = [
  { id: 'u_admin', name: 'Peter Liu', role: 'ADMIN', password: '', email: 'peter@globaltrade.com', region: '' },
  { id: 'u_sales1', name: 'Lanette', role: 'SALES', password: '', email: 'lanette@globaltrade.com', region: '' },
  { id: 'u_sales2', name: 'Alex Chen', role: 'SALES', password: '', email: 'alex@globaltrade.com', region: '' },
  { id: 'u_sales3', name: 'Mei Lin', role: 'SALES', password: '', email: 'mei@globaltrade.com', region: '' },
];

function getRoleLabel(role) {
  return role === 'ADMIN' ? '管理员' : '业务员';
}

function getTodayStr() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getOffsetDateStr(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getCurrentDateTimeLocalStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ============================================================================
// 2. 评分与评级计算引擎
// ============================================================================

function computeScoreFromSelections(selectedOptionsByDim = {}, dimensions = DEFAULT_SCORING_DIMENSIONS) {
  let total = 0;
  (dimensions || []).forEach((dim) => {
    const chosenOptionId = selectedOptionsByDim?.[dim.id];
    const matched = (dim.options || []).find((opt) => opt.id === chosenOptionId);
    if (matched) {
      total += Number(matched.points) || 0;
    }
  });
  return Math.max(0, Math.min(100, Math.round(total)));
}

function getDefaultSelectionsForDimensions(dimensions = DEFAULT_SCORING_DIMENSIONS) {
  const selections = {};
  (dimensions || []).forEach((dim) => {
    if (Array.isArray(dim.options) && dim.options.length > 0) {
      selections[dim.id] = dim.options[dim.options.length - 1].id;
    }
  });
  return selections;
}

function calculateTierFromScore(score) {
  const num = Number(score) || 0;
  if (num >= 90) return 'S';
  if (num >= 75) return 'A';
  if (num >= 50) return 'B';
  return 'C';
}

function getTierBadgeStyle(tier) {
  switch (tier) {
    case 'S':
      return 'bg-stone-800 text-stone-50 border-stone-800';
    case 'A':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'B':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    default:
      return 'bg-stone-100 text-stone-600 border-stone-200';
  }
}

function getFollowupStatus(nextFollowupStr, stage) {
  if (stage === '已成交') return 'completed';
  if (!nextFollowupStr) return 'none';
  const today = getTodayStr();
  if (nextFollowupStr < today) return 'overdue';
  if (nextFollowupStr === today) return 'today';

  const dToday = new Date(`${today}T00:00:00`);
  const dNext = new Date(`${nextFollowupStr}T00:00:00`);
  const diffDays = Math.round((dNext - dToday) / (1000 * 60 * 60 * 24));
  if (diffDays >= 1 && diffDays <= 3) return 'upcoming3';
  return 'future';
}

const INITIAL_CUSTOMERS = [
  {
    id: 'cust_101',
    customerCode: 'RU-0001',
    companyName: 'StroyMetall Engineering LLC',
    contactName: 'Alexei Morozov',
    jobTitle: 'Purchasing Director',
    phone: '+79164829104',
    email: 'a.morozov@stroymetall.ru',
    country: '俄罗斯',
    estimatedQuantity: '2套生产线',
    productInterest: '全自动电缆桥架冷弯成型线',
    source: 'LinkedIn',
    stage: '已报价',
    score: 95,
    tier: 'S',
    scoringSelections: {
      customerType: 'ct_factory',
      contactRole: 'cr_director',
      requirementClarity: 'rc_drawing',
      engagement: 'en_deep',
      purchaseVolume: 'pv_multi',
    },
    ownerId: 'u_sales1',
    ownerName: 'Lanette',
    lastContact: getOffsetDateStr(-1),
    nextFollowup: getTodayStr(),
    notes: '客户对设备节拍要求较高，已发送第二版技术方案与CIF报价单，今天需确认工厂考察时间。',
    customValues: {},
    followups: [
      {
        id: 'f_1',
        date: `${getOffsetDateStr(-3)} 15:20`,
        method: 'WhatsApp',
        stageAfter: '制作方案',
        summary: '与采购总监沟通车间场地尺寸与电压标准(380V/50Hz)，对方发来厂房布局图。',
        nextDate: getOffsetDateStr(-1),
      },
      {
        id: 'f_2',
        date: `${getOffsetDateStr(-1)} 17:05`,
        method: 'Email',
        stageAfter: '已报价',
        summary: '发送详细配置清单与报价单，客户表示正在与技术部核对参数。',
        nextDate: getTodayStr(),
      },
    ],
  },
  {
    id: 'cust_102',
    customerCode: 'CL-0001',
    companyName: 'Andes Solar & Grid SpA',
    contactName: 'Felipe Rojas',
    jobTitle: 'Head of Procurement',
    phone: '+56984512230',
    email: 'frojas@andessolar.cl',
    country: '智利',
    estimatedQuantity: '1条整线',
    productInterest: '光伏支架型钢连续冲孔轧制线',
    source: '展会',
    stage: '确认需求',
    score: 80,
    tier: 'A',
    scoringSelections: {
      customerType: 'ct_contractor',
      contactRole: 'cr_director',
      requirementClarity: 'rc_clear',
      engagement: 'en_active',
      purchaseVolume: 'pv_single_line',
    },
    ownerId: 'u_sales2',
    ownerName: 'Alex Chen',
    lastContact: getOffsetDateStr(-4),
    nextFollowup: getOffsetDateStr(-1),
    notes: '智利本地新能源工程商，近期有光伏支架项目招标，需尽快推进技术规格确认。',
    customValues: {},
    followups: [
      {
        id: 'f_3',
        date: `${getOffsetDateStr(-4)} 10:15`,
        method: 'LinkedIn消息',
        stageAfter: '确认需求',
        summary: '确认了材料厚度范围(1.5mm-3.0mm)及年产能目标，待对方回传孔型图纸。',
        nextDate: getOffsetDateStr(-1),
      },
    ],
  },
  {
    id: 'cust_103',
    customerCode: 'VN-0001',
    companyName: 'Mekong Precision Metal Co., Ltd',
    contactName: 'Nguyen Minh Tuan',
    jobTitle: 'General Manager',
    phone: '+84903118892',
    email: 'tuan.nguyen@mekongmetal.vn',
    country: '越南',
    estimatedQuantity: '3台单机',
    productInterest: '高速精密校平送料开卷线',
    source: '海关数据',
    stage: '已成交',
    score: 90,
    tier: 'S',
    scoringSelections: {
      customerType: 'ct_factory',
      contactRole: 'cr_ceo',
      requirementClarity: 'rc_clear',
      engagement: 'en_deep',
      purchaseVolume: 'pv_unit',
    },
    ownerId: 'u_sales1',
    ownerName: 'Lanette',
    lastContact: getOffsetDateStr(-2),
    nextFollowup: getOffsetDateStr(15),
    notes: '已完成合同签署与首付款到账，安排生产排期与海运订舱节点回访。',
    customValues: {},
    followups: [
      {
        id: 'f_4',
        date: `${getOffsetDateStr(-2)} 14:40`,
        method: '微信',
        stageAfter: '已成交',
        summary: '老板确认30%定金水单已发出，同步启动生产工单与质检计划。',
        nextDate: getOffsetDateStr(15),
      },
    ],
  },
  {
    id: 'cust_104',
    customerCode: 'SA-0001',
    companyName: 'Riyadh Industrial Steel Co.',
    contactName: 'Tariq Al-Qahtani',
    jobTitle: 'Project Manager',
    phone: '+966501129981',
    email: 'tariq@riyadhsteel.sa',
    country: '沙特阿拉伯',
    estimatedQuantity: '500吨/批',
    productInterest: '轻钢龙骨及C型钢成套设备',
    source: '谷歌搜索',
    stage: '初次触达',
    score: 55,
    tier: 'B',
    scoringSelections: {
      customerType: 'ct_factory',
      contactRole: 'cr_engineer',
      requirementClarity: 'rc_inquiry',
      engagement: 'en_reply',
      purchaseVolume: 'pv_unknown',
    },
    ownerId: 'u_sales3',
    ownerName: 'Mei Lin',
    lastContact: getTodayStr(),
    nextFollowup: getOffsetDateStr(2),
    notes: '通过谷歌搜索找到我们，已发送产品手册与视频链接，2天后跟进确认需求。',
    customValues: {},
    followups: [
      {
        id: 'f_5',
        date: `${getTodayStr()} 09:30`,
        method: 'Email',
        stageAfter: '初次触达',
        summary: '发送C型钢设备宣传册及运行视频，预约周四进一步沟通。',
        nextDate: getOffsetDateStr(2),
      },
    ],
  },
];

// ============================================================================
// 3. 本地优先数据层：IndexedDB 主存储 + localStorage 兼容迁移/兜底
// ============================================================================

const LOCAL_DB_NAME = 'GlobalTradeCRM_LocalDB';
const LOCAL_DB_VERSION = 1;
const LOCAL_DB_STORE = 'app_data';

function openLocalDatabase() {
  return new Promise((resolve, reject) => {
    try {
      if (!('indexedDB' in window)) {
        reject(new Error('当前浏览器不支持 IndexedDB'));
        return;
      }
      const request = window.indexedDB.open(LOCAL_DB_NAME, LOCAL_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(LOCAL_DB_STORE)) {
          db.createObjectStore(LOCAL_DB_STORE, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('打开本地数据库失败'));
    } catch (err) {
      reject(err);
    }
  });
}

function readLocalStorageSafe(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (err) {
    return null;
  }
}

function writeLocalStorageSafe(key, serialized) {
  try {
    window.localStorage.setItem(key, serialized);
  } catch (err) {
    console.warn('localStorage 镜像写入失败：', err);
  }
}

async function readPersistentItem(key) {
  try {
    const db = await openLocalDatabase();
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction(LOCAL_DB_STORE, 'readonly');
      const req = tx.objectStore(LOCAL_DB_STORE).get(key);
      req.onsuccess = () => resolve(req.result?.value ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (value !== null && value !== undefined) return JSON.stringify(value);
  } catch (error) {
    console.warn('IndexedDB 读取失败，尝试兼容旧数据：', error);
  }
  const legacy = readLocalStorageSafe(key);
  if (legacy !== null) {
    try {
      const parsed = JSON.parse(legacy);
      await writePersistentItem(key, parsed);
    } catch (error) {
      console.warn('旧数据迁移到 IndexedDB 失败：', error);
    }
  }
  return legacy;
}

async function writePersistentItem(key, value) {
  const serialized = JSON.stringify(value);
  writeLocalStorageSafe(key, serialized);
  try {
    const db = await openLocalDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(LOCAL_DB_STORE, 'readwrite');
      tx.objectStore(LOCAL_DB_STORE).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB 写入失败'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB 写入已中止'));
    });
    db.close();
  } catch (err) {
    console.warn('IndexedDB 写入跳过，已保留内存与 localStorage 状态：', err);
  }
}

function notifyStorageFailure(message) {
  window.dispatchEvent(new CustomEvent('crm-storage-error', { detail: message }));
}

const LocalStoreAdapter = {
  async loadInitialData() {
    try {
      const rawScoring = await readPersistentItem(STORAGE_KEYS.SCORING_CONFIG);
      let scoringDimensions = DEFAULT_SCORING_DIMENSIONS;
      if (rawScoring) {
        const parsedScoring = JSON.parse(rawScoring);
        if (Array.isArray(parsedScoring) && parsedScoring.length > 0) {
          scoringDimensions = parsedScoring;
        }
      }

      const rawMembers = await readPersistentItem(STORAGE_KEYS.TEAM_MEMBERS);
      let teamMembers = INITIAL_TEAM_MEMBERS;
      if (rawMembers) {
        const parsedMembers = JSON.parse(rawMembers);
        if (Array.isArray(parsedMembers) && parsedMembers.length > 0) {
          teamMembers = parsedMembers.map((m) => ({
            ...m,
            name:
              String(m.name || '')
                .replace(/\s*\(管理员\)\s*/g, '')
                .replace(/\s*\(业务员\)\s*/g, '')
                .trim() || '未命名成员',
            password: typeof m.password === 'string' ? m.password : '',
          }));
        }
      }

      const rawCustomers = await readPersistentItem(STORAGE_KEYS.CUSTOMERS);
      let hasSavedCustomers = false;
      let customers = INITIAL_CUSTOMERS;
      if (rawCustomers !== null) {
        const parsedCustomers = JSON.parse(rawCustomers);
        if (Array.isArray(parsedCustomers)) {
          hasSavedCustomers = true;
          customers = parsedCustomers.map((c) => {
            const score = Number.isFinite(Number(c.score)) ? Number(c.score) : 0;
            return {
              ...c,
              customerCode: c.customerCode ?? '',
              estimatedQuantity:
                c.estimatedQuantity ?? (c.estimatedValue ? String(c.estimatedValue) : ''),
              source: c.source || SOURCES[0],
              stage: c.stage || STAGES[0].id,
              score,
              tier: c.tier || calculateTierFromScore(score),
              scoringSelections: c.scoringSelections || {},
              customValues: c.customValues && typeof c.customValues === 'object' ? c.customValues : {},
              followups: Array.isArray(c.followups) ? c.followups : [],
            };
          });
        }
      }

      const rawUserId = await readPersistentItem(STORAGE_KEYS.CURRENT_USER_ID);
      const currentUserId =
        rawUserId && teamMembers.some((m) => m.id === rawUserId) ? rawUserId : teamMembers[0].id;

      const rawTransfers = await readPersistentItem(STORAGE_KEYS.TRANSFER_REQUESTS);
      const transferRequests = rawTransfers ? JSON.parse(rawTransfers) : [];

      const rawUsedHistory = await readPersistentItem(STORAGE_KEYS.USED_CODES_HISTORY);
      const historyList = rawUsedHistory ? JSON.parse(rawUsedHistory) : [];
      const mergedUsedCodes = Array.from(
        getAllAllocatedCodes(customers, Array.isArray(historyList) ? historyList : [])
      );

      let customFieldsConfig = JSON.parse(JSON.stringify(DEFAULT_CUSTOM_FIELDS_CONFIG));
      try {
        const rawCustomFields = await readPersistentItem(STORAGE_KEYS.CUSTOM_FIELDS_CONFIG);
        if (rawCustomFields) {
          const parsedCustom = JSON.parse(rawCustomFields);
          const savedCustomFields = Array.isArray(parsedCustom?.customFields)
            ? parsedCustom.customFields.filter((f) => f && f.id && f.label)
            : [];
          const validIds = new Set([
            ...DEFAULT_FORM_FIELD_ORDER,
            ...savedCustomFields.map((f) => f.id),
          ]);
          const mergedOrder = Array.isArray(parsedCustom?.fieldOrder)
            ? parsedCustom.fieldOrder.filter((id) => validIds.has(id))
            : [];
          validIds.forEach((id) => {
            if (!mergedOrder.includes(id)) mergedOrder.push(id);
          });
          customFieldsConfig = {
            fieldOrder: mergedOrder,
            builtInOverrides:
              parsedCustom?.builtInOverrides && typeof parsedCustom.builtInOverrides === 'object'
                ? parsedCustom.builtInOverrides
                : {},
            customFields: savedCustomFields,
          };
        }
      } catch (e) {
        console.warn('读取自定义字段配置失败:', e);
      }

      return {
        customers,
        hasSavedCustomers,
        teamMembers,
        currentUserId,
        transferRequests,
        scoringDimensions,
        usedCodesHistory: mergedUsedCodes,
        customFieldsConfig,
      };
    } catch (err) {
      console.error('读取本地存储失败:', err);
      return {
        customers: INITIAL_CUSTOMERS,
        hasSavedCustomers: false,
        teamMembers: INITIAL_TEAM_MEMBERS,
        currentUserId: INITIAL_TEAM_MEMBERS[0].id,
        transferRequests: [],
        scoringDimensions: DEFAULT_SCORING_DIMENSIONS,
        usedCodesHistory: Array.from(getAllAllocatedCodes(INITIAL_CUSTOMERS, [])),
        customFieldsConfig: JSON.parse(JSON.stringify(DEFAULT_CUSTOM_FIELDS_CONFIG)),
      };
    }
  },

  saveCustomFieldsConfig(config) {
    try {
      writePersistentItem(STORAGE_KEYS.CUSTOM_FIELDS_CONFIG, config).catch((e) => {
        console.error('保存自定义字段配置失败:', e);
      });
    } catch (e) {
      console.error('保存自定义字段配置失败:', e);
    }
  },

  async loadCodeRules() {
    try {
      const raw = await readPersistentItem(STORAGE_KEYS.CODE_RULES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.countries)) {
          return mergeWorldCountriesIntoRules(parsed);
        }
      }
    } catch (err) {
      console.error('读取客户编号规则失败:', err);
    }
    return mergeWorldCountriesIntoRules(DEFAULT_CODE_RULES_CONFIG);
  },

  saveCodeRules(config) {
    try {
      writePersistentItem(STORAGE_KEYS.CODE_RULES, config).catch((e) => {
        console.error('保存编号规则失败:', e);
        notifyStorageFailure('编号规则保存失败，请立即导出备份。');
      });
    } catch (e) {
      console.error('保存编号规则失败:', e);
    }
  },

  saveUsedCodesHistory(historyList) {
    try {
      writePersistentItem(STORAGE_KEYS.USED_CODES_HISTORY, historyList).catch((e) => {
        console.error('保存已分配编号台账失败:', e);
      });
    } catch (e) {
      console.error('保存已分配编号台账失败:', e);
    }
  },

  saveCustomers(customers) {
    try {
      writePersistentItem(STORAGE_KEYS.CUSTOMERS, customers).catch((e) => {
        console.error('保存客户数据失败:', e);
        notifyStorageFailure('客户数据保存失败，请立即导出备份。');
      });
    } catch (e) {
      console.error('保存客户数据失败:', e);
    }
  },

  saveTeamMembers(members) {
    try {
      writePersistentItem(STORAGE_KEYS.TEAM_MEMBERS, members).catch((e) => {
        console.error('保存团队成员失败:', e);
        notifyStorageFailure('团队成员保存失败，请立即导出备份。');
      });
    } catch (e) {
      console.error('保存团队成员失败:', e);
    }
  },

  saveCurrentUserId(userId) {
    try {
      writePersistentItem(STORAGE_KEYS.CURRENT_USER_ID, userId).catch((e) => {
        console.error('保存当前用户失败:', e);
        notifyStorageFailure('当前账号设置保存失败。');
      });
    } catch (e) {
      console.error('保存当前用户失败:', e);
    }
  },

  saveTransferRequests(requests) {
    try {
      writePersistentItem(STORAGE_KEYS.TRANSFER_REQUESTS, requests).catch((e) => {
        console.error('保存审批单失败:', e);
        notifyStorageFailure('审批数据保存失败，请立即导出备份。');
      });
    } catch (e) {
      console.error('保存审批单失败:', e);
    }
  },

  saveScoringConfig(dimensions) {
    try {
      writePersistentItem(STORAGE_KEYS.SCORING_CONFIG, dimensions).catch((e) => {
        console.error('保存评分规则失败:', e);
        notifyStorageFailure('评分规则保存失败，请立即导出备份。');
      });
    } catch (e) {
      console.error('保存评分规则失败:', e);
    }
  },
};

// ============================================================================
// 4. 主应用组件
// ============================================================================

export function ForeignTradeCRM() {
  const [loadingData, setLoadingData] = useState(true);
  const [customers, setCustomers] = useState([]);
  const [teamMembers, setTeamMembers] = useState(INITIAL_TEAM_MEMBERS);
  const [currentUserId, setCurrentUserId] = useState(INITIAL_TEAM_MEMBERS[0].id);
  const [transferRequests, setTransferRequests] = useState([]);
  const [scoringDimensions, setScoringDimensions] = useState(DEFAULT_SCORING_DIMENSIONS);
  const [codeRules, setCodeRules] = useState(() =>
    mergeWorldCountriesIntoRules(DEFAULT_CODE_RULES_CONFIG)
  );
  const [usedCodesHistory, setUsedCodesHistory] = useState([]);
  const [customFieldsConfig, setCustomFieldsConfig] = useState(() =>
    JSON.parse(JSON.stringify(DEFAULT_CUSTOM_FIELDS_CONFIG))
  );
  const [followupMethods, setFollowupMethods] = useState([...FOLLOWUP_METHODS]);
  const [xlsxReady, setXlsxReady] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState('LOCAL_ONLY');
  const backupInputRef = useRef(null);
  const [storageWarning, setStorageWarning] = useState('');

  const [activeTab, setActiveTab] = useState('dashboard');
  const [toast, setToast] = useState(null);
  const [notifPermission, setNotifPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTier, setFilterTier] = useState('ALL');
  const [filterStage, setFilterStage] = useState('ALL');
  const [filterSource, setFilterSource] = useState('ALL');
  const [filterFollowup, setFilterFollowup] = useState('ALL');
  const [filterOwner, setFilterOwner] = useState('ALL');
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [selectedCustomerDrawer, setSelectedCustomerDrawer] = useState(null);
  const [transferModalCustomer, setTransferModalCustomer] = useState(null);
  const [isSwitchAccountModalOpen, setIsSwitchAccountModalOpen] = useState(false);
  const [passwordPromptTarget, setPasswordPromptTarget] = useState(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [isScoringConfigModalOpen, setIsScoringConfigModalOpen] = useState(false);
  const [isCodeRulesModalOpen, setIsCodeRulesModalOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  const supabaseConfig = useMemo(() => {
    try {
      const viteEnv =
        typeof import.meta !== 'undefined' && import.meta && import.meta.env
          ? import.meta.env
          : {};
      const url = String(viteEnv.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
      const key = String(viteEnv.VITE_SUPABASE_ANON_KEY || '').trim();
      return {
        enabled: Boolean(url && key),
        url,
        key,
      };
    } catch (e) {
      return { enabled: false, url: '', key: '' };
    }
  }, []);

  const supabaseRestRequest = async (path, { method = 'GET', body = null, params = '' } = {}) => {
    if (!supabaseConfig.enabled) {
      throw new Error('未配置 Supabase 环境变量');
    }
    const endpoint = `${supabaseConfig.url}/rest/v1/${path}${params ? `?${params}` : ''}`;
    const headers = {
      apikey: supabaseConfig.key,
      Authorization: `Bearer ${supabaseConfig.key}`,
      'Content-Type': 'application/json',
    };
    if (method === 'POST') {
      headers.Prefer = 'resolution=merge-duplicates,return=minimal';
    } else if (method === 'DELETE') {
      headers.Prefer = 'return=minimal';
    }

    const response = await fetch(endpoint, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Supabase 请求失败 (${response.status})：${errText || response.statusText}`);
    }

    if (response.status === 204 || method !== 'GET') {
      return null;
    }
    return response.json();
  };

  const upsertCustomerToCloud = async (customerObj) => {
    if (!supabaseConfig.enabled || !customerObj?.id) return;
    try {
      setCloudSyncStatus('SYNCING');
      await supabaseRestRequest('customers', {
        method: 'POST',
        params: 'on_conflict=id',
        body: [
          {
            id: customerObj.id,
            customer_code: customerObj.customerCode || '',
            company_name: customerObj.companyName || '',
            contact_name: customerObj.contactName || '',
            owner_id: customerObj.ownerId || '',
            owner_name: customerObj.ownerName || '',
            stage: customerObj.stage || '',
            tier: customerObj.tier || '',
            score: Number(customerObj.score) || 0,
            next_followup: customerObj.nextFollowup || '',
            payload: customerObj,
            updated_at: new Date().toISOString(),
          },
        ],
      });
      setCloudSyncStatus('SYNCED');
    } catch (err) {
      console.warn('同步客户到 Supabase 失败（已保留本地存储）：', err);
      setCloudSyncStatus('ERROR');
    }
  };

  const deleteCustomerFromCloud = async (customerId) => {
    if (!supabaseConfig.enabled || !customerId) return;
    try {
      setCloudSyncStatus('SYNCING');
      await supabaseRestRequest('customers', {
        method: 'DELETE',
        params: `id=eq.${encodeURIComponent(customerId)}`,
      });
      setCloudSyncStatus('SYNCED');
    } catch (err) {
      console.warn('从 Supabase 删除客户失败：', err);
      setCloudSyncStatus('ERROR');
    }
  };

  const upsertMetaToCloud = async (metaKey, payloadObj) => {
    if (!supabaseConfig.enabled || !metaKey) return;
    try {
      await supabaseRestRequest('crm_meta', {
        method: 'POST',
        params: 'on_conflict=meta_key',
        body: [
          {
            meta_key: metaKey,
            payload: payloadObj,
            updated_at: new Date().toISOString(),
          },
        ],
      });
    } catch (err) {
      console.warn(`同步配置 ${metaKey} 到 Supabase 失败：`, err);
    }
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onStorageError = (event) => {
      const message = event.detail || '本地数据保存失败，请导出备份。';
      setStorageWarning(message);
      showToast(message, 'error');
    };
    window.addEventListener('crm-storage-error', onStorageError);
    return () => window.removeEventListener('crm-storage-error', onStorageError);
  }, []);

  useEffect(() => {
    if (window.XLSX) {
      setXlsxReady(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
    script.async = true;
    script.onload = () => setXlsxReady(true);
    script.onerror = () => setXlsxReady(false);
    document.head.appendChild(script);
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      LocalStoreAdapter.loadInitialData(),
      LocalStoreAdapter.loadCodeRules(),
      readPersistentItem(STORAGE_KEYS.FOLLOWUP_METHODS),
    ]).then(async ([data, loadedCodeRules, rawFollowupMethods]) => {
      if (!mounted) return;
      setCustomers(data.customers);
      setTeamMembers(data.teamMembers);
      setCurrentUserId(data.currentUserId);
      setTransferRequests(data.transferRequests);
      setScoringDimensions(data.scoringDimensions);
      setUsedCodesHistory(data.usedCodesHistory || []);
      setCustomFieldsConfig(
        data.customFieldsConfig || JSON.parse(JSON.stringify(DEFAULT_CUSTOM_FIELDS_CONFIG))
      );
      setCodeRules(loadedCodeRules);
      if (rawFollowupMethods) {
        try {
          const parsedMethods = JSON.parse(rawFollowupMethods);
          if (Array.isArray(parsedMethods) && parsedMethods.length > 0) {
            const merged = Array.from(
              new Set([
                ...FOLLOWUP_METHODS,
                ...parsedMethods.map((m) => String(m || '').trim()).filter(Boolean),
              ])
            );
            setFollowupMethods(merged);
          }
        } catch (err) {
          console.warn('读取自定义跟进方式失败：', err);
        }
      }
      setLoadingData(false);

      if (supabaseConfig.enabled) {
        setCloudSyncStatus('SYNCING');
        try {
          const [cloudCustomers, cloudMeta] = await Promise.all([
            supabaseRestRequest('customers', {
              method: 'GET',
              params: 'select=id,payload,updated_at&order=updated_at.desc',
            }),
            supabaseRestRequest('crm_meta', {
              method: 'GET',
              params: 'select=meta_key,payload',
            }),
          ]);

          if (!mounted) return;

          const metaMap = {};
          (Array.isArray(cloudMeta) ? cloudMeta : []).forEach((row) => {
            if (row?.meta_key) metaMap[row.meta_key] = row.payload;
          });

          const parsedCloudCustomers = (Array.isArray(cloudCustomers) ? cloudCustomers : [])
            .map((row) => row?.payload)
            .filter((item) => item && item.id);

          if (!data.hasSavedCustomers && parsedCloudCustomers.length > 0) {
            setCustomers(parsedCloudCustomers);
            LocalStoreAdapter.saveCustomers(parsedCloudCustomers);
          } else if (Array.isArray(data.customers) && data.customers.length > 0) {
            const localIds = new Set(data.customers.map((c) => c.id));
            for (const c of data.customers) {
              await upsertCustomerToCloud(c);
            }
            for (const cloudItem of parsedCloudCustomers) {
              if (!localIds.has(cloudItem.id)) {
                await deleteCustomerFromCloud(cloudItem.id);
              }
            }
          }

          if (Array.isArray(metaMap.team_members) && metaMap.team_members.length > 0) {
            setTeamMembers(metaMap.team_members);
          } else if (Array.isArray(data.teamMembers) && data.teamMembers.length > 0) {
            await upsertMetaToCloud('team_members', data.teamMembers);
          }

          if (Array.isArray(metaMap.transfer_requests)) {
            setTransferRequests(metaMap.transfer_requests);
          } else {
            await upsertMetaToCloud('transfer_requests', data.transferRequests || []);
          }

          if (Array.isArray(metaMap.scoring_dimensions) && metaMap.scoring_dimensions.length > 0) {
            setScoringDimensions(metaMap.scoring_dimensions);
          } else {
            await upsertMetaToCloud('scoring_dimensions', data.scoringDimensions);
          }

          if (metaMap.code_rules && Array.isArray(metaMap.code_rules.countries)) {
            setCodeRules(mergeWorldCountriesIntoRules(metaMap.code_rules));
          } else {
            await upsertMetaToCloud('code_rules', loadedCodeRules);
          }

          if (Array.isArray(metaMap.used_codes_history)) {
            setUsedCodesHistory((prev) =>
              Array.from(new Set([...(prev || []), ...metaMap.used_codes_history]))
            );
          } else if (Array.isArray(data.usedCodesHistory)) {
            await upsertMetaToCloud('used_codes_history', data.usedCodesHistory);
          }

          if (metaMap.custom_fields_config) {
            setCustomFieldsConfig(metaMap.custom_fields_config);
          } else if (data.customFieldsConfig) {
            await upsertMetaToCloud('custom_fields_config', data.customFieldsConfig);
          }

          if (Array.isArray(metaMap.followup_methods) && metaMap.followup_methods.length > 0) {
            setFollowupMethods(Array.from(new Set([...FOLLOWUP_METHODS, ...metaMap.followup_methods])));
          }

          setCloudSyncStatus('SYNCED');
        } catch (err) {
          console.warn('初始化同步 Supabase 失败，当前使用本地数据：', err);
          setCloudSyncStatus('ERROR');
        }
      } else {
        setCloudSyncStatus('LOCAL_ONLY');
      }
    });
    return () => {
      mounted = false;
    };
  }, [supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) LocalStoreAdapter.saveCustomers(customers);
  }, [customers, loadingData]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveTeamMembers(teamMembers);
      if (supabaseConfig.enabled) upsertMetaToCloud('team_members', teamMembers);
    }
  }, [teamMembers, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) LocalStoreAdapter.saveCurrentUserId(currentUserId);
  }, [currentUserId, loadingData]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveTransferRequests(transferRequests);
      if (supabaseConfig.enabled) upsertMetaToCloud('transfer_requests', transferRequests);
    }
  }, [transferRequests, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveScoringConfig(scoringDimensions);
      if (supabaseConfig.enabled) upsertMetaToCloud('scoring_dimensions', scoringDimensions);
    }
  }, [scoringDimensions, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveCodeRules(codeRules);
      if (supabaseConfig.enabled) upsertMetaToCloud('code_rules', codeRules);
    }
  }, [codeRules, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveUsedCodesHistory(usedCodesHistory);
      if (supabaseConfig.enabled) upsertMetaToCloud('used_codes_history', usedCodesHistory);
    }
  }, [usedCodesHistory, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveCustomFieldsConfig(customFieldsConfig);
      if (supabaseConfig.enabled) upsertMetaToCloud('custom_fields_config', customFieldsConfig);
    }
  }, [customFieldsConfig, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      writePersistentItem(STORAGE_KEYS.FOLLOWUP_METHODS, followupMethods).catch((e) => {
        console.error('保存跟进方式失败：', e);
      });
      if (supabaseConfig.enabled) upsertMetaToCloud('followup_methods', followupMethods);
    }
  }, [followupMethods, loadingData, supabaseConfig.enabled]);

  const handleAddFollowupMethod = (newMethodName) => {
    const cleaned = String(newMethodName || '').trim();
    if (!cleaned) return '';
    setFollowupMethods((prev) => {
      if (prev.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
        return prev;
      }
      return [...prev, cleaned];
    });
    showToast(`已添加跟进方式「${cleaned}」`);
    return cleaned;
  };

  const handleExportBackup = () => {
    const backup = {
      app: 'GlobalTrade CRM',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      data: {
        customers,
        teamMembers,
        currentUserId,
        transferRequests,
        scoringDimensions,
        codeRules,
        usedCodesHistory,
        customFieldsConfig,
        followupMethods,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `GlobalTradeCRM_完整备份_${getTodayStr()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast('完整数据备份已导出');
  };

  const applyRestoredBackupData = async (parsed, data) => {
    const restoredUsedHistory = Array.from(
      getAllAllocatedCodes(data.customers, Array.isArray(data.usedCodesHistory) ? data.usedCodesHistory : [])
    );
    const nextUserId = data.currentUserId || data.teamMembers[0]?.id || INITIAL_TEAM_MEMBERS[0].id;
    const nextCodeRules = mergeWorldCountriesIntoRules(data.codeRules || DEFAULT_CODE_RULES_CONFIG);
    const nextCustomFields =
      data.customFieldsConfig || JSON.parse(JSON.stringify(DEFAULT_CUSTOM_FIELDS_CONFIG));
    const nextFollowupMethods = Array.isArray(data.followupMethods) && data.followupMethods.length > 0
      ? Array.from(new Set([...FOLLOWUP_METHODS, ...data.followupMethods]))
      : [...FOLLOWUP_METHODS];

    await Promise.all([
      writePersistentItem(STORAGE_KEYS.CUSTOMERS, data.customers),
      writePersistentItem(STORAGE_KEYS.TEAM_MEMBERS, data.teamMembers),
      writePersistentItem(STORAGE_KEYS.CURRENT_USER_ID, nextUserId),
      writePersistentItem(STORAGE_KEYS.TRANSFER_REQUESTS, data.transferRequests),
      writePersistentItem(STORAGE_KEYS.SCORING_CONFIG, data.scoringDimensions),
      writePersistentItem(STORAGE_KEYS.USED_CODES_HISTORY, restoredUsedHistory),
      writePersistentItem(STORAGE_KEYS.CODE_RULES, nextCodeRules),
      writePersistentItem(STORAGE_KEYS.CUSTOM_FIELDS_CONFIG, nextCustomFields),
      writePersistentItem(STORAGE_KEYS.FOLLOWUP_METHODS, nextFollowupMethods),
    ]);

    setCustomers(data.customers);
    if (supabaseConfig.enabled) {
      data.customers.forEach((c) => upsertCustomerToCloud(c));
    }
    setTeamMembers(data.teamMembers);
    setCurrentUserId(nextUserId);
    setTransferRequests(data.transferRequests);
    setScoringDimensions(data.scoringDimensions);
    setUsedCodesHistory(restoredUsedHistory);
    setCodeRules(nextCodeRules);
    setCustomFieldsConfig(nextCustomFields);
    setFollowupMethods(nextFollowupMethods);
    showToast(`备份恢复成功（${parsed.exportedAt ? parsed.exportedAt.slice(0, 10) : '已同步'}）`);
  };

  const handleRestoreBackupFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const data = parsed?.data || parsed;
      const valid =
        Array.isArray(data.customers) &&
        Array.isArray(data.teamMembers) &&
        Array.isArray(data.transferRequests) &&
        Array.isArray(data.scoringDimensions);
      if (!valid) throw new Error('备份文件缺少必要数据，未执行恢复。');
      setConfirmDialog({
        title: '确认从备份恢复数据',
        description: `备份时间：${parsed.exportedAt || '未知'} · 客户数量：${data.customers.length} 条。恢复将替换当前浏览器内的客户、成员、审批与规则配置，建议先导出当前备份。`,
        confirmText: '确认恢复',
        onConfirm: async () => {
          setConfirmDialog(null);
          await applyRestoredBackupData(parsed, data);
        },
      });
    } catch (error) {
      console.error('恢复备份失败：', error);
      showToast(error.message || '备份文件无法读取', 'error');
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  const currentProfile = useMemo(() => {
    return teamMembers.find((m) => m.id === currentUserId) || teamMembers[0];
  }, [teamMembers, currentUserId]);

  const isAdmin = currentProfile?.role === 'ADMIN';

  const visibleCustomers = useMemo(() => {
    if (isAdmin) return customers;
    return customers.filter((c) => c.ownerId === currentProfile.id);
  }, [customers, isAdmin, currentProfile]);

  const dashboardStats = useMemo(() => {
    let todayCount = 0;
    let overdueCount = 0;
    let upcoming3Count = 0;
    let highTierCount = 0;
    let quotedOrDealCount = 0;
    const sourceCounts = {};
    SOURCES.forEach((src) => {
      sourceCounts[src] = 0;
    });

    visibleCustomers.forEach((c) => {
      const status = getFollowupStatus(c.nextFollowup, c.stage);
      if (status === 'today') todayCount++;
      if (status === 'overdue') overdueCount++;
      if (status === 'upcoming3') upcoming3Count++;
      if (c.tier === 'S' || c.tier === 'A') highTierCount++;
      if (c.stage === '制作方案' || c.stage === '已报价' || c.stage === '已成交') {
        quotedOrDealCount++;
      }
      const srcKey = SOURCES.includes(c.source) ? c.source : SOURCES[0];
      sourceCounts[srcKey] = (sourceCounts[srcKey] || 0) + 1;
    });

    return {
      total: visibleCustomers.length,
      today: todayCount,
      overdue: overdueCount,
      upcoming3: upcoming3Count,
      highTier: highTierCount,
      quotedOrDealCount,
      sourceCounts,
    };
  }, [visibleCustomers]);

  const dailyTasks = useMemo(() => {
    return visibleCustomers
      .filter((c) => {
        const st = getFollowupStatus(c.nextFollowup, c.stage);
        return st === 'today' || st === 'overdue';
      })
      .sort((a, b) => {
        const stA = getFollowupStatus(a.nextFollowup, a.stage);
        const stB = getFollowupStatus(b.nextFollowup, b.stage);
        if (stA === 'overdue' && stB !== 'overdue') return -1;
        if (stA !== 'overdue' && stB === 'overdue') return 1;
        return (a.nextFollowup || '').localeCompare(b.nextFollowup || '');
      });
  }, [visibleCustomers]);

  const upcoming3Tasks = useMemo(() => {
    return visibleCustomers
      .filter((c) => getFollowupStatus(c.nextFollowup, c.stage) === 'upcoming3')
      .sort((a, b) => (a.nextFollowup || '').localeCompare(b.nextFollowup || ''));
  }, [visibleCustomers]);

  const filteredCustomers = useMemo(() => {
    return visibleCustomers.filter((c) => {
      if (filterTier !== 'ALL' && c.tier !== filterTier) return false;
      if (filterStage !== 'ALL' && c.stage !== filterStage) return false;
      if (filterSource !== 'ALL' && (c.source || SOURCES[0]) !== filterSource) return false;
      if (isAdmin && filterOwner !== 'ALL' && c.ownerId !== filterOwner) return false;

      if (filterFollowup !== 'ALL') {
        const st = getFollowupStatus(c.nextFollowup, c.stage);
        if (filterFollowup === 'TODAY_OR_OVERDUE' && st !== 'today' && st !== 'overdue') return false;
        if (filterFollowup === 'overdue' && st !== 'overdue') return false;
        if (filterFollowup === 'today' && st !== 'today') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = [
          c.customerCode,
          c.companyName,
          c.contactName,
          c.jobTitle,
          c.country,
          c.productInterest,
          c.estimatedQuantity,
          c.source,
          c.email,
          c.phone,
          c.ownerName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    visibleCustomers,
    filterTier,
    filterStage,
    filterSource,
    filterOwner,
    filterFollowup,
    searchQuery,
    isAdmin,
  ]);

  const handleRequestNotificationPermission = async () => {
    if (typeof Notification === 'undefined') {
      showToast('当前浏览器不支持桌面通知', 'warning');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      showToast('已开启桌面跟进提醒');
    } else {
      showToast('未授予桌面通知权限', 'warning');
    }
  };

  const handleWhatsAppContact = (customer) => {
    const cleanPhone = String(customer.phone || '').replace(/[^\d]/g, '');
    if (!cleanPhone) {
      showToast('该客户尚未填写有效的 WhatsApp 号码', 'warning');
      return;
    }
    const text = encodeURIComponent(
      `Hi ${customer.contactName || 'there'}, following up on ${
        customer.productInterest || 'our equipment proposal'
      } for ${customer.companyName || 'your company'}.`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const handleSnoozeFollowup = (customerId, days = 1) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== customerId) return c;
        const baseDate = c.nextFollowup && c.nextFollowup >= getTodayStr() ? c.nextFollowup : getTodayStr();
        const d = new Date(`${baseDate}T00:00:00`);
        d.setDate(d.getDate() + days);
        const nextStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        const updated = { ...c, nextFollowup: nextStr };
        if (supabaseConfig.enabled) upsertCustomerToCloud(updated);
        return updated;
      })
    );
    showToast(`已将下次跟进日期延后 ${days} 天`);
  };

  const handleSaveCustomer = (formState) => {
    const score = computeScoreFromSelections(formState.scoringSelections, scoringDimensions);
    const tier = calculateTierFromScore(score);

    if (editingCustomer) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== editingCustomer.id) return c;
          const updated = {
            ...c,
            customerCode: c.customerCode,
            companyName: formState.companyName,
            contactName: formState.contactName,
            jobTitle: formState.jobTitle,
            phone: formState.phone,
            email: formState.email,
            country: formState.country,
            estimatedQuantity: formState.estimatedQuantity,
            productInterest: formState.productInterest,
            source: formState.source,
            stage: formState.stage,
            nextFollowup: formState.nextFollowup,
            notes: formState.notes,
            customValues: formState.customValues || {},
            scoringSelections: formState.scoringSelections,
            score,
            tier,
          };
          if (supabaseConfig.enabled) upsertCustomerToCloud(updated);
          return updated;
        })
      );
      setEditingCustomer(null);
      setIsCustomerModalOpen(false);
      showToast('已更新客户档案（原客户编号保持不变）');
      return;
    }

    const allocatedSet = getAllAllocatedCodes(customers, usedCodesHistory);
    const resolved = resolveCountryRule(formState.country, codeRules);
    const allocation = findNextAvailableCode(
      resolved.code,
      resolved.nextSeq,
      codeRules.digits,
      allocatedSet
    );

    const newCustomer = {
      id: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      customerCode: allocation.code,
      companyName: formState.companyName,
      contactName: formState.contactName,
      jobTitle: formState.jobTitle,
      phone: formState.phone,
      email: formState.email,
      country: resolved.country || formState.country,
      estimatedQuantity: formState.estimatedQuantity,
      productInterest: formState.productInterest,
      source: formState.source || SOURCES[0],
      stage: formState.stage || STAGES[0].id,
      score,
      tier,
      scoringSelections: formState.scoringSelections,
      ownerId: currentProfile.id,
      ownerName: currentProfile.name,
      lastContact: getTodayStr(),
      nextFollowup: formState.nextFollowup || getOffsetDateStr(2),
      notes: formState.notes,
      customValues: formState.customValues || {},
      followups: [],
    };

    setCustomers((prev) => [newCustomer, ...prev]);
    if (supabaseConfig.enabled) upsertCustomerToCloud(newCustomer);
    setUsedCodesHistory((prev) => Array.from(new Set([...prev, allocation.code.toUpperCase()])));

    if (resolved.matchedRule) {
      setCodeRules((prev) => ({
        ...prev,
        countries: (prev.countries || []).map((item) =>
          item.id === resolved.matchedRule.id
            ? { ...item, nextSeq: Math.max(Number(item.nextSeq) || 1, allocation.nextSeqAfterAllocation) }
            : item
        ),
      }));
    } else if (resolved.country && resolved.code !== sanitizeCountryCode(codeRules.defaultCode, 'GL')) {
      setCodeRules((prev) => ({
        ...prev,
        countries: [
          ...(prev.countries || []),
          {
            id: `c_auto_${Date.now()}`,
            country: resolved.country,
            code: resolved.code,
            nextSeq: allocation.nextSeqAfterAllocation,
          },
        ],
      }));
    }

    setIsCustomerModalOpen(false);
    showToast(`已创建客户并分配编号 ${allocation.code}`);
  };

  const handleDeleteCustomer = (customer) => {
    setConfirmDialog({
      title: '确认删除客户档案',
      description: `确认删除客户「${
        customer.companyName || customer.contactName || '未命名客户'
      }」吗？已分配编号（${customer.customerCode || '无'}）将保留在永久台账中，不会回收或重复使用。`,
      confirmText: '确认删除',
      onConfirm: () => {
        setConfirmDialog(null);
        if (customer.customerCode) {
          setUsedCodesHistory((prev) =>
            Array.from(new Set([...prev, String(customer.customerCode).toUpperCase()]))
          );
        }
        setCustomers((prev) => prev.filter((c) => c.id !== customer.id));
        if (supabaseConfig.enabled) deleteCustomerFromCloud(customer.id);
        if (selectedCustomerDrawer?.id === customer.id) {
          setSelectedCustomerDrawer(null);
        }
        showToast('已删除客户，原编号不会重复使用');
      },
    });
  };

  const handleAddFollowup = (customerId, { followupDateTime, method, stageAfter, summary, nextDate }) => {
    const displayDate = followupDateTime ? followupDateTime.replace('T', ' ') : `${getTodayStr()} 09:00`;
    const newEntry = {
      id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      date: displayDate,
      method,
      stageAfter,
      summary: summary.trim(),
      nextDate: nextDate || '',
    };

    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== customerId) return c;
        const updated = {
          ...c,
          stage: stageAfter || c.stage,
          lastContact: (followupDateTime || getTodayStr()).slice(0, 10),
          nextFollowup: nextDate !== undefined ? nextDate : c.nextFollowup,
          followups: [newEntry, ...(c.followups || [])],
        };
        if (supabaseConfig.enabled) upsertCustomerToCloud(updated);
        if (selectedCustomerDrawer?.id === customerId) {
          setSelectedCustomerDrawer(updated);
        }
        return updated;
      })
    );
    showToast('已保存跟进记录');
  };

  const handleTransferSubmit = (customer, targetMemberId, reason) => {
    const targetMember = teamMembers.find((m) => m.id === targetMemberId);
    if (!targetMember) return;

    if (isAdmin) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== customer.id) return c;
          const updated = { ...c, ownerId: targetMember.id, ownerName: targetMember.name };
          if (supabaseConfig.enabled) upsertCustomerToCloud(updated);
          return updated;
        })
      );
      setTransferModalCustomer(null);
      showToast(`已将客户归属调整为 ${targetMember.name}`);
      return;
    }

    const requestItem = {
      id: `tr_${Date.now()}`,
      customerId: customer.id,
      customerName: customer.companyName || customer.contactName || '未命名客户',
      fromOwnerId: customer.ownerId,
      fromOwnerName: customer.ownerName,
      toOwnerId: targetMember.id,
      toOwnerName: targetMember.name,
      reason: reason.trim(),
      status: 'PENDING',
      createdAt: getTodayStr(),
    };
    setTransferRequests((prev) => [requestItem, ...prev]);
    setTransferModalCustomer(null);
    showToast('归属转移申请已提交，等待管理员审批');
  };

  const handleApproveTransfer = (requestId) => {
    const req = transferRequests.find((r) => r.id === requestId);
    if (!req) return;
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== req.customerId) return c;
        const updated = { ...c, ownerId: req.toOwnerId, ownerName: req.toOwnerName };
        if (supabaseConfig.enabled) upsertCustomerToCloud(updated);
        return updated;
      })
    );
    setTransferRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'APPROVED' } : r))
    );
    showToast(`已批准并将「${req.customerName}」转移给 ${req.toOwnerName}`);
  };

  const handleRejectTransfer = (requestId) => {
    setTransferRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'REJECTED' } : r))
    );
    showToast('已驳回该归属转移申请');
  };

  const handleImportRows = (rows) => {
    if (!Array.isArray(rows) || rows.length === 0) {
      showToast('表格中没有可导入的客户数据', 'warning');
      return;
    }
    const allocatedSet = getAllAllocatedCodes(customers, usedCodesHistory);
    const seqTracker = {};
    (codeRules.countries || []).forEach((item) => {
      seqTracker[item.id] = Math.max(1, Number(item.nextSeq) || 1);
    });
    const fallbackSeqByCode = {};

    const newlyAllocatedCodes = [];
    const imported = rows
      .map((row, idx) => {
        const companyName = String(row['公司名称'] || row['客户公司名称'] || row.companyName || '').trim();
        const contactName = String(row['联系人'] || row['联系人姓名'] || row.contactName || '').trim();
        if (!companyName && !contactName) return null;

        const country = String(row['国家/地区'] || row['国家'] || row.country || '').trim();
        const existingCode = String(row['客户编号'] || row.customerCode || '').trim().toUpperCase();
        let assignedCode = existingCode;
        const resolved = resolveCountryRule(country, codeRules);

        if (!assignedCode || allocatedSet.has(assignedCode)) {
          const startSeq = resolved.matchedRule
            ? seqTracker[resolved.matchedRule.id] || resolved.nextSeq
            : fallbackSeqByCode[resolved.code] || 1;
          const alloc = findNextAvailableCode(resolved.code, startSeq, codeRules.digits, allocatedSet);
          assignedCode = alloc.code;
          if (resolved.matchedRule) {
            seqTracker[resolved.matchedRule.id] = alloc.nextSeqAfterAllocation;
          } else {
            fallbackSeqByCode[resolved.code] = alloc.nextSeqAfterAllocation;
          }
        }

        allocatedSet.add(assignedCode.toUpperCase());
        newlyAllocatedCodes.push(assignedCode.toUpperCase());

        const rawScore = Number(row['客户评分'] || row.score || 60);
        const safeScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, rawScore)) : 60;

        return {
          id: `cust_imp_${Date.now()}_${idx}`,
          customerCode: assignedCode,
          companyName,
          contactName,
          jobTitle: String(row['职位'] || row['联系人职位'] || row.jobTitle || '').trim(),
          phone: String(row['WhatsApp / 电话'] || row['电话'] || row.phone || '').trim(),
          email: String(row['邮箱'] || row['电子邮箱'] || row.email || '').trim(),
          country: resolved.country || country,
          productInterest: String(row['意向产品'] || row.productInterest || '').trim(),
          estimatedQuantity: String(row['预估采购数量'] || row.estimatedQuantity || '').trim(),
          source: SOURCES.includes(row['客户来源']) ? row['客户来源'] : SOURCES[0],
          stage: STAGES.some((s) => s.id === row['跟进阶段']) ? row['跟进阶段'] : STAGES[0].id,
          score: safeScore,
          tier: calculateTierFromScore(safeScore),
          scoringSelections: getDefaultSelectionsForDimensions(scoringDimensions),
          ownerId: currentProfile.id,
          ownerName: currentProfile.name,
          lastContact: getTodayStr(),
          nextFollowup: String(row['下次跟进日期'] || row.nextFollowup || getOffsetDateStr(2)).trim(),
          notes: String(row['备注'] || row.notes || '').trim(),
          customValues: {},
          followups: [],
        };
      })
      .filter(Boolean);

    if (imported.length === 0) {
      showToast('未识别到有效的客户公司名称或联系人', 'warning');
      return;
    }

    setCustomers((prev) => [...imported, ...prev]);
    if (supabaseConfig.enabled) {
      imported.forEach((item) => {
        upsertCustomerToCloud(item);
      });
    }
    if (newlyAllocatedCodes.length > 0) {
      setUsedCodesHistory((prev) => Array.from(new Set([...prev, ...newlyAllocatedCodes])));
      setCodeRules((prev) => ({
        ...prev,
        countries: (prev.countries || []).map((item) =>
          seqTracker[item.id]
            ? { ...item, nextSeq: Math.max(Number(item.nextSeq) || 1, seqTracker[item.id]) }
            : item
        ),
      }));
    }
    showToast(`成功导入 ${imported.length} 条客户档案`);
    setActiveTab('customers');
  };

  const requestSwitchAccount = (targetUserId) => {
    if (targetUserId === currentUserId) {
      setIsSwitchAccountModalOpen(false);
      return;
    }
    const target = teamMembers.find((m) => m.id === targetUserId);
    if (!target) return;
    if (target.password) {
      setPasswordPromptTarget(target);
      setPasswordInput('');
      return;
    }
    setCurrentUserId(target.id);
    setFilterOwner('ALL');
    setIsSwitchAccountModalOpen(false);
    showToast(`已切换至 ${target.name}（${getRoleLabel(target.role)}）`);
  };

  const handleConfirmPasswordSwitch = (e) => {
    e.preventDefault();
    if (!passwordPromptTarget) return;
    if (passwordInput !== passwordPromptTarget.password) {
      showToast('密码错误，请重试', 'error');
      return;
    }
    setCurrentUserId(passwordPromptTarget.id);
    setFilterOwner('ALL');
    setPasswordPromptTarget(null);
    setPasswordInput('');
    setIsSwitchAccountModalOpen(false);
    showToast(`已切换至 ${passwordPromptTarget.name}（${getRoleLabel(passwordPromptTarget.role)}）`);
  };

  const handleUpdateMemberPassword = (memberId, nextPassword) => {
    setTeamMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, password: nextPassword } : m))
    );
    showToast('已更新成员密码');
  };

  const handleUpdateMemberRegion = (memberId, nextRegion) => {
    setTeamMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, region: nextRegion } : m))
    );
  };

  const handleAddSalesperson = ({ name, region, password }) => {
    if (!isAdmin) {
      showToast('仅管理员可添加业务员', 'warning');
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) return;
    const newMember = {
      id: `u_sales_${Date.now()}`,
      name: cleanName,
      role: 'SALES',
      password: password || '',
      email: '',
      region: region.trim(),
    };
    setTeamMembers((prev) => [...prev, newMember]);
    showToast(`已添加业务员 ${cleanName}`);
  };

  const handleDeleteSalesperson = (memberId) => {
    if (!isAdmin) {
      showToast('仅管理员可删除业务员', 'warning');
      return;
    }
    const target = teamMembers.find((m) => m.id === memberId);
    if (!target || target.role === 'ADMIN') return;
    setTeamMembers((prev) => prev.filter((m) => m.id !== memberId));
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.ownerId !== memberId) return c;
        const updated = { ...c, ownerId: currentProfile.id, ownerName: currentProfile.name };
        if (supabaseConfig.enabled) upsertCustomerToCloud(updated);
        return updated;
      })
    );
    showToast(`已移除业务员 ${target.name}，名下客户已交接给 ${currentProfile.name}`);
  };

  if (loadingData) {
    return (
      <div className="min-h-screen bg-[#f6f5f2] flex items-center justify-center text-stone-600 text-sm">
        正在加载本地客户档案与工作台...
      </div>
    );
  }

  const pendingTransferCount = transferRequests.filter((r) => r.status === 'PENDING').length;

  return (
    <div className="min-h-screen bg-[#f6f5f2] text-stone-800 flex flex-col">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[60] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white transition-all ${
            toast.type === 'error'
              ? 'bg-rose-700'
              : toast.type === 'warning'
              ? 'bg-amber-700'
              : 'bg-stone-800'
          }`}
        >
          {toast.message}
        </div>
      )}

      {storageWarning && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span>{storageWarning}</span>
          <button
            type="button"
            onClick={handleExportBackup}
            className="px-2.5 py-1 rounded bg-amber-800 text-white font-semibold shrink-0"
          >
            立即导出备份
          </button>
        </div>
      )}

      <header className="bg-white/95 backdrop-blur border-b border-stone-200/90 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-stone-800 text-stone-50 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="truncate">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-stone-900 tracking-tight truncate">
                  GlobalTrade CRM
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 text-stone-700 border border-stone-200/80">
                  外贸跟进工作台
                </span>
              </div>
              <p className="text-[11px] text-stone-400 truncate">
                每日跟进提醒 · 客户评分分级 · Excel 双向流转 · 多业务员协同
              </p>
            </div>
            <span
              className={`hidden lg:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${
                cloudSyncStatus === 'SYNCED' || cloudSyncStatus === 'READY'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : cloudSyncStatus === 'SYNCING'
                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                  : cloudSyncStatus === 'ERROR'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-stone-100 text-stone-500 border-stone-200'
              }`}
              title="数据存储与云端同步状态"
            >
              {cloudSyncStatus === 'SYNCED' || cloudSyncStatus === 'READY'
                ? 'Supabase 云同步已连接'
                : cloudSyncStatus === 'SYNCING'
                ? '云端同步中...'
                : cloudSyncStatus === 'ERROR'
                ? '云端连接异常·本地缓存中'
                : '本地存储模式'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsSwitchAccountModalOpen(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 flex items-center gap-1.5 transition-colors"
              title="系统设置与账号切换"
            >
              <Award className="w-3.5 h-3.5 text-stone-600" />
              <span>{currentProfile?.name}</span>
              <span className="text-stone-400">·</span>
              <span className="text-stone-600">{getRoleLabel(currentProfile?.role)}</span>
            </button>

            <button
              type="button"
              onClick={handleExportBackup}
              className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-emerald-200/90 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-900 transition-colors"
              title="导出完整本地数据备份（JSON）"
            >
              <Download className="w-3.5 h-3.5" />
              <span>数据备份</span>
            </button>

            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleRestoreBackupFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 transition-colors"
              title="从本地备份文件恢复数据"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>恢复备份</span>
            </button>

            <button
              type="button"
              onClick={() => setIsScoringConfigModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 transition-colors"
              title="自定义客户评分维度与分值"
            >
              <Sliders className="w-3.5 h-3.5 text-stone-500" />
              <span>评分规则</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCodeRulesModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 transition-colors"
              title="查看或管理国家/地区客户编号规则"
            >
              <KeyRound className="w-3.5 h-3.5 text-stone-500" />
              <span>编号规则</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingCustomer(null);
                setIsCustomerModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-stone-800 hover:bg-stone-900 text-white shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>录入新客户</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 flex flex-col md:flex-row gap-6 items-start">
        <aside className="w-full md:w-56 shrink-0 bg-white rounded-2xl border border-stone-200/90 p-2.5 space-y-1 md:sticky md:top-22">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'dashboard'
                ? 'bg-stone-800 text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
            }`}
          >
            <span className="flex items-center gap-2">
              <Bell className="w-4 h-4 shrink-0" />
              <span>跟进工作台</span>
            </span>
            {dashboardStats.today + dashboardStats.overdue > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === 'dashboard'
                    ? 'bg-white text-stone-900'
                    : 'bg-stone-800 text-white'
                }`}
              >
                {dashboardStats.today + dashboardStats.overdue}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'customers'
                ? 'bg-stone-800 text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
            }`}
          >
            <span className="flex items-center gap-2">
              <Users className="w-4 h-4 shrink-0" />
              <span>客户列表</span>
            </span>
            <span
              className={`text-[11px] ${
                activeTab === 'customers' ? 'text-stone-300' : 'text-stone-400'
              }`}
            >
              {visibleCustomers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('excel')}
            className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'excel'
                ? 'bg-stone-800 text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
            }`}
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Excel 导入导出</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('permissions')}
            className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'permissions'
                ? 'bg-stone-800 text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
            }`}
          >
            <span className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>成员与归属审批</span>
            </span>
            {isAdmin && pendingTransferCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-700 text-white">
                {pendingTransferCount}
              </span>
            )}
          </button>
        </aside>

        <main className="flex-1 min-w-0 w-full">
          {activeTab === 'dashboard' && (
            <DashboardView
              stats={dashboardStats}
              dailyTasks={dailyTasks}
              upcoming3Tasks={upcoming3Tasks}
              isAdmin={isAdmin}
              currentProfile={currentProfile}
              notifPermission={notifPermission}
              onRequestNotif={handleRequestNotificationPermission}
              onOpenCustomer={(c) => setSelectedCustomerDrawer(c)}
              onWhatsApp={handleWhatsAppContact}
              onSnooze={handleSnoozeFollowup}
              onNavigateCustomers={(followupFilter, stageFilter, tierFilter) => {
                setFilterFollowup(followupFilter);
                setFilterStage(stageFilter);
                setFilterTier(tierFilter);
                setActiveTab('customers');
              }}
            />
          )}

          {activeTab === 'customers' && (
            <CustomersView
              customers={filteredCustomers}
              totalVisibleCount={visibleCustomers.length}
              isAdmin={isAdmin}
              teamMembers={teamMembers}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              filterTier={filterTier}
              setFilterTier={setFilterTier}
              filterStage={filterStage}
              setFilterStage={setFilterStage}
              filterSource={filterSource}
              setFilterSource={setFilterSource}
              filterFollowup={filterFollowup}
              setFilterFollowup={setFilterFollowup}
              filterOwner={filterOwner}
              setFilterOwner={setFilterOwner}
              onOpenDrawer={(c) => setSelectedCustomerDrawer(c)}
              onEditCustomer={(c) => {
                setEditingCustomer(c);
                setIsCustomerModalOpen(true);
              }}
              onDeleteCustomer={handleDeleteCustomer}
              onWhatsApp={handleWhatsAppContact}
              onTransfer={(c) => setTransferModalCustomer(c)}
            />
          )}

          {activeTab === 'excel' && (
            <ExcelCenterView
              customers={visibleCustomers}
              currentProfile={currentProfile}
              xlsxReady={xlsxReady}
              onImportRows={handleImportRows}
              showToast={showToast}
            />
          )}

          {activeTab === 'permissions' && (
            <PermissionsCenterView
              isAdmin={isAdmin}
              currentProfile={currentProfile}
              teamMembers={teamMembers}
              customers={customers}
              transferRequests={transferRequests}
              onApprove={handleApproveTransfer}
              onReject={handleRejectTransfer}
              onSwitchUser={requestSwitchAccount}
              onOpenRegister={() => setIsSwitchAccountModalOpen(true)}
            />
          )}
        </main>
      </div>

      {confirmDialog && (
        <div className="fixed inset-0 z-[70] bg-stone-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900">{confirmDialog.title}</h3>
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-stone-600 leading-relaxed">{confirmDialog.description}</p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-1.5 rounded-xl text-stone-600 hover:bg-stone-100 font-medium"
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className="px-3.5 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-900 text-white font-semibold"
              >
                {confirmDialog.confirmText || '确认'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isCustomerModalOpen && (
        <CustomerFormModal
          customer={editingCustomer}
          currentProfile={currentProfile}
          scoringDimensions={scoringDimensions}
          codeRules={codeRules}
          customFieldsConfig={customFieldsConfig}
          existingCustomers={customers}
          usedCodesHistory={usedCodesHistory}
          zIndexClass="z-[60]"
          onClose={() => {
            setIsCustomerModalOpen(false);
            setEditingCustomer(null);
          }}
          onSave={handleSaveCustomer}
        />
      )}

      {selectedCustomerDrawer && (
        <CustomerDetailDrawer
          customer={customers.find((c) => c.id === selectedCustomerDrawer.id) || selectedCustomerDrawer}
          followupMethods={followupMethods}
          onAddFollowupMethod={handleAddFollowupMethod}
          onClose={() => setSelectedCustomerDrawer(null)}
          onEdit={(c) => {
            setEditingCustomer(c);
            setIsCustomerModalOpen(true);
          }}
          onDelete={handleDeleteCustomer}
          onWhatsApp={handleWhatsAppContact}
          onTransfer={(c) => setTransferModalCustomer(c)}
          onAddFollowup={handleAddFollowup}
        />
      )}

      {transferModalCustomer && (
        <TransferCustomerModal
          customer={transferModalCustomer}
          teamMembers={teamMembers}
          isAdmin={isAdmin}
          onClose={() => setTransferModalCustomer(null)}
          onSubmit={handleTransferSubmit}
        />
      )}

      {isSwitchAccountModalOpen && (
        <SwitchOrRegisterAccountModal
          teamMembers={teamMembers}
          currentUserId={currentUserId}
          currentProfile={currentProfile}
          customFieldsConfig={customFieldsConfig}
          onUpdateCustomFieldsConfig={(nextConfig) => {
            if (!isAdmin) return;
            setCustomFieldsConfig(nextConfig);
          }}
          onClose={() => setIsSwitchAccountModalOpen(false)}
          onSelectAccount={requestSwitchAccount}
          onUpdatePassword={handleUpdateMemberPassword}
          onUpdateRegion={handleUpdateMemberRegion}
          onAddSalesperson={handleAddSalesperson}
          onDeleteSalesperson={handleDeleteSalesperson}
        />
      )}

      {passwordPromptTarget && (
        <div className="fixed inset-0 z-[60] bg-stone-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmPasswordSwitch}
            className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-sm p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900">
                切换至 {passwordPromptTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPasswordPromptTarget(null);
                  setPasswordInput('');
                }}
                className="p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">请输入账号密码</label>
              <input
                type="password"
                autoFocus
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full px-3 py-2 border border-stone-200 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPasswordPromptTarget(null);
                  setPasswordInput('');
                }}
                className="px-3.5 py-1.5 rounded-xl text-stone-600 hover:bg-stone-100 font-medium"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-900 text-white font-semibold"
              >
                确认切换
              </button>
            </div>
          </form>
        </div>
      )}

      {isScoringConfigModalOpen && (
        <ScoringConfigModal
          dimensions={scoringDimensions}
          onClose={() => setIsScoringConfigModalOpen(false)}
          onSave={(nextDims) => {
            setScoringDimensions(nextDims);
            setIsScoringConfigModalOpen(false);
            showToast('已保存评分规则（仅对后续新建或手动编辑的客户生效）');
          }}
          onReset={() => {
            const resetDims = JSON.parse(JSON.stringify(DEFAULT_SCORING_DIMENSIONS));
            setScoringDimensions(resetDims);
            showToast('已恢复默认评分规则');
          }}
        />
      )}

      {isCodeRulesModalOpen && (
        <CodeRulesModal
          isAdmin={isAdmin}
          codeRules={codeRules}
          customers={customers}
          usedCodesHistory={usedCodesHistory}
          onClose={() => setIsCodeRulesModalOpen(false)}
          onSave={(nextRules) => {
            if (!isAdmin) {
              showToast('仅管理员可修改编号规则', 'warning');
              return;
            }
            setCodeRules(nextRules);
            setIsCodeRulesModalOpen(false);
            showToast('已保存客户编号规则（仅对后续新建客户生效）');
          }}
          showToast={showToast}
        />
      )}
    </div>
  );
}

// ============================================================================
// 视图 1：工作台与每日跟进提醒
// ============================================================================

function DashboardView({
  stats,
  dailyTasks,
  upcoming3Tasks,
  isAdmin,
  currentProfile,
  notifPermission,
  onRequestNotif,
  onOpenCustomer,
  onWhatsApp,
  onSnooze,
  onNavigateCustomers,
}) {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200/90 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            {isAdmin ? '全局跟进工作台' : `${currentProfile?.name || ''} 的跟进工作台`}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            优先处理逾期与今日待跟进客户，保持节奏推进
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestNotif}
          className="px-3 py-1.5 rounded-xl text-xs font-medium border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 flex items-center gap-1.5"
        >
          <Bell className="w-3.5 h-3.5 text-stone-500" />
          <span>{notifPermission === 'granted' ? '桌面提醒已开启' : '开启桌面提醒'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigateCustomers('TODAY_OR_OVERDUE', 'ALL', 'ALL')}
          className="text-left bg-white rounded-2xl border border-stone-200/90 p-4 hover:border-stone-300 transition-colors"
        >
          <div className="text-xs text-stone-500">今日及逾期跟进</div>
          <div className="text-2xl font-bold text-stone-900 mt-1">{stats.today + stats.overdue}</div>
          <div className="text-[11px] text-rose-600 mt-1">
            逾期 {stats.overdue} · 今日 {stats.today}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateCustomers('ALL', 'ALL', 'ALL')}
          className="text-left bg-white rounded-2xl border border-stone-200/90 p-4 hover:border-stone-300 transition-colors"
        >
          <div className="text-xs text-stone-500">可见客户总数</div>
          <div className="text-2xl font-bold text-stone-900 mt-1">{stats.total}</div>
          <div className="text-[11px] text-stone-400 mt-1">点击查看全部档案</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateCustomers('ALL', 'ALL', 'HIGH_SA')}
          className="text-left bg-white rounded-2xl border border-stone-200/90 p-4 hover:border-stone-300 transition-colors"
        >
          <div className="text-xs text-stone-500">S / A 级高意向</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{stats.highTier}</div>
          <div className="text-[11px] text-stone-400 mt-1">重点推进转化</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateCustomers('ALL', 'ALL', 'ALL')}
          className="text-left bg-white rounded-2xl border border-stone-200/90 p-4 hover:border-stone-300 transition-colors"
        >
          <div className="text-xs text-stone-500">未来 3 天待跟进</div>
          <div className="text-2xl font-bold text-stone-900 mt-1">{stats.upcoming3}</div>
          <div className="text-[11px] text-stone-400 mt-1">提前准备沟通要点</div>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200/90 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900">今日及逾期跟进清单</h3>
            <span className="text-xs text-stone-400">{dailyTasks.length} 位客户</span>
          </div>

          {dailyTasks.length === 0 ? (
            <div className="py-10 text-center text-xs text-stone-400">
              当前没有逾期或今日待跟进的客户
            </div>
          ) : (
            <div className="space-y-2">
              {dailyTasks.map((c) => {
                const isOverdue = getFollowupStatus(c.nextFollowup, c.stage) === 'overdue';
                return (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl border border-stone-200/80 bg-stone-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {c.customerCode && (
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-stone-200/80 text-stone-700">
                            {c.customerCode}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenCustomer(c)}
                          className="font-semibold text-sm text-stone-900 hover:underline truncate"
                        >
                          {c.companyName || c.contactName || '未命名客户'}
                        </button>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                            isOverdue
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isOverdue ? `已逾期 · ${c.nextFollowup}` : `今日 · ${c.nextFollowup}`}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500 mt-1 truncate">
                        {[c.contactName, c.country, c.productInterest, `归属：${c.ownerName}`]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onWhatsApp(c)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                      >
                        WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => onSnooze(c.id, 1)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white text-stone-700 border border-stone-200 hover:bg-stone-100"
                      >
                        延后1天
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(c)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-stone-800 text-white hover:bg-stone-900"
                      >
                        跟进
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-stone-200/90 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900">未来 3 天待跟进</h3>
            <span className="text-xs text-stone-400">{upcoming3Tasks.length} 位</span>
          </div>
          {upcoming3Tasks.length === 0 ? (
            <div className="py-10 text-center text-xs text-stone-400">暂无未来 3 天计划</div>
          ) : (
            <div className="space-y-2">
              {upcoming3Tasks.map((c) => (
                <div
                  key={c.id}
                  onClick={() => onOpenCustomer(c)}
                  className="p-2.5 rounded-xl border border-stone-200/80 hover:bg-stone-50 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-stone-800 truncate">
                      {c.companyName || c.contactName || '未命名客户'}
                    </span>
                    <span className="text-[11px] text-stone-500 shrink-0">{c.nextFollowup}</span>
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5 truncate">
                    {c.stage} · {c.ownerName}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 视图 2：客户列表与筛选
// ============================================================================

function CustomersView({
  customers,
  totalVisibleCount,
  isAdmin,
  teamMembers,
  searchQuery,
  setSearchQuery,
  filterTier,
  setFilterTier,
  filterStage,
  setFilterStage,
  filterSource,
  setFilterSource,
  filterFollowup,
  setFilterFollowup,
  filterOwner,
  setFilterOwner,
  onOpenDrawer,
  onEditCustomer,
  onDeleteCustomer,
  onWhatsApp,
  onTransfer,
}) {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-stone-900">客户档案库</h2>
            <p className="text-xs text-stone-500">
              当前显示 {customers.length} / {totalVisibleCount} 位客户
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索编号、公司、联系人、国家..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-stone-200 rounded-xl bg-stone-50/70 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={filterTier}
            onChange={(e) => setFilterTier(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-700"
          >
            <option value="ALL">全部评级</option>
            <option value="S">S 级</option>
            <option value="A">A 级</option>
            <option value="B">B 级</option>
            <option value="C">C 级</option>
          </select>

          <select
            value={filterStage}
            onChange={(e) => setFilterStage(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-700"
          >
            <option value="ALL">全部跟进阶段</option>
            {STAGES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </select>

          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-700"
          >
            <option value="ALL">全部来源渠道</option>
            {SOURCES.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>

          <select
            value={filterFollowup}
            onChange={(e) => setFilterFollowup(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-700"
          >
            <option value="ALL">全部跟进状态</option>
            <option value="TODAY_OR_OVERDUE">今日及逾期</option>
            <option value="overdue">已逾期</option>
            <option value="today">今日跟进</option>
          </select>

          {isAdmin && (
            <select
              value={filterOwner}
              onChange={(e) => setFilterOwner(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white text-stone-700"
            >
              <option value="ALL">全部业务员</option>
              {teamMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {customers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200/90 py-14 text-center text-xs text-stone-400">
          没有符合当前筛选条件的客户
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200/90 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[780px]">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/80 text-stone-500">
                <th className="py-3 px-4 font-semibold">编号</th>
                <th className="py-3 px-4 font-semibold">客户公司 / 联系人</th>
                <th className="py-3 px-4 font-semibold">国家 / 意向产品</th>
                <th className="py-3 px-4 font-semibold">阶段 / 评级</th>
                <th className="py-3 px-4 font-semibold">下次跟进</th>
                <th className="py-3 px-4 font-semibold">归属</th>
                <th className="py-3 px-4 font-semibold text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-stone-50/70">
                  <td className="py-3 px-4 font-mono font-semibold text-stone-700 whitespace-nowrap">
                    {c.customerCode || '—'}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onOpenDrawer(c)}
                      className="font-semibold text-stone-900 hover:underline text-left block"
                    >
                      {c.companyName || '未填写公司'}
                    </button>
                    <div className="text-stone-500 mt-0.5">{c.contactName || '未填写联系人'}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-stone-800">{c.country || '—'}</div>
                    <div className="text-stone-500 truncate max-w-[220px]">
                      {c.productInterest || '—'}
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200">
                        {c.stage}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold border ${getTierBadgeStyle(c.tier)}`}
                      >
                        {c.tier} · {c.score}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-stone-700">
                    {c.nextFollowup || '—'}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-stone-600">{c.ownerName}</td>
                  <td className="py-3 px-4 whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onWhatsApp(c)}
                        className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      >
                        WA
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditCustomer(c)}
                        className="px-2 py-1 rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => onTransfer(c)}
                        className="px-2 py-1 rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200"
                      >
                        转移
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomer(c)}
                        className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50"
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 视图 3：Excel 导入导出
// ============================================================================

function ExcelCenterView({ customers, currentProfile, xlsxReady, onImportRows, showToast }) {
  const fileInputRef = useRef(null);

  const buildExportRows = () =>
    customers.map((c) => ({
      客户编号: c.customerCode || '',
      公司名称: c.companyName || '',
      联系人: c.contactName || '',
      职位: c.jobTitle || '',
      'WhatsApp / 电话': c.phone || '',
      邮箱: c.email || '',
      '国家/地区': c.country || '',
      意向产品: c.productInterest || '',
      预估采购数量: c.estimatedQuantity || '',
      客户来源: c.source || '',
      跟进阶段: c.stage || '',
      客户评级: c.tier || '',
      客户评分: c.score ?? '',
      下次跟进日期: c.nextFollowup || '',
      归属人: c.ownerName || '',
      备注: c.notes || '',
    }));

  const handleExportExcel = () => {
    const rows = buildExportRows();
    const XLSX = window.XLSX;
    if (XLSX && xlsxReady) {
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, '客户列表');
      XLSX.writeFile(wb, `GlobalTradeCRM_客户导出_${getTodayStr()}.xlsx`);
      showToast(`已导出 ${rows.length} 条客户到 Excel`);
      return;
    }

    const headers = Object.keys(rows[0] || { 公司名称: '', 联系人: '', '国家/地区': '' });
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvContent = [
      headers.map(escapeCsv).join(','),
      ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(',')),
    ].join('\n');
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GlobalTradeCRM_客户导出_${getTodayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已导出 ${rows.length} 条客户表格`);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const XLSX = window.XLSX;
      if (XLSX && xlsxReady) {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
        onImportRows(jsonRows);
      } else {
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter((l) => l.trim());
        if (lines.length < 2) {
          showToast('文件内容为空', 'warning');
          return;
        }
        const splitCsvLine = (line) => {
          const result = [];
          let cur = '';
          let inQuotes = false;
          for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
              if (inQuotes && line[i + 1] === '"') {
                cur += '"';
                i++;
              } else {
                inQuotes = !inQuotes;
              }
            } else if (ch === ',' && !inQuotes) {
              result.push(cur.trim());
              cur = '';
            } else {
              cur += ch;
            }
          }
          result.push(cur.trim());
          return result;
        };
        const headers = splitCsvLine(lines[0]);
        const rows = lines.slice(1).map((line) => {
          const vals = splitCsvLine(line);
          const obj = {};
          headers.forEach((h, idx) => {
            obj[h] = vals[idx] ?? '';
          });
          return obj;
        });
        onImportRows(rows);
      }
    } catch (err) {
      console.error('导入表格失败:', err);
      showToast('无法解析该表格文件', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200/90 p-5 space-y-4">
      <div>
        <h2 className="text-base font-bold text-stone-900">Excel 导入与导出</h2>
        <p className="text-xs text-stone-500 mt-0.5">
          支持导出当前可见客户（共 {customers.length} 条），或导入表格批量建档（默认归属：{currentProfile?.name}）
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleExportExcel}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-stone-800 hover:bg-stone-900 text-white flex items-center gap-1.5"
        >
          <Download className="w-4 h-4" />
          <span>导出当前客户表格</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 flex items-center gap-1.5"
        >
          <Upload className="w-4 h-4" />
          <span>导入 Excel / CSV 客户</span>
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 视图 4：团队成员与归属转移审批
// ============================================================================

function PermissionsCenterView({
  isAdmin,
  currentProfile,
  teamMembers,
  customers,
  transferRequests,
  onApprove,
  onReject,
  onSwitchUser,
  onOpenRegister,
}) {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200/90 p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-stone-900">团队成员与归属审批</h2>
          <p className="text-xs text-stone-500">
            当前视角：{currentProfile?.name}（{getRoleLabel(currentProfile?.role)}）
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenRegister}
          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-stone-800 hover:bg-stone-900 text-white"
        >
          管理成员与模板
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-stone-200/90 p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-stone-900">团队成员</h3>
          {teamMembers.map((m) => {
            const count = customers.filter((c) => c.ownerId === m.id).length;
            return (
              <div
                key={m.id}
                className="p-3 rounded-xl border border-stone-200/80 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-stone-900">
                    {m.name} ·{' '}
                    <span className="text-stone-500 font-normal">{getRoleLabel(m.role)}</span>
                  </div>
                  <div className="text-stone-500 mt-0.5">
                    {m.region ? `${m.region} · ` : ''}在册客户 {count} 位
                  </div>
                </div>
                {m.id !== currentProfile?.id && (
                  <button
                    type="button"
                    onClick={() => onSwitchUser(m.id)}
                    className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium"
                  >
                    切换
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl border border-stone-200/90 p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-stone-900">归属转移申请记录</h3>
          {transferRequests.length === 0 ? (
            <div className="py-8 text-center text-xs text-stone-400">暂无归属转移申请</div>
          ) : (
            <div className="space-y-2">
              {transferRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3 rounded-xl border border-stone-200/80 bg-stone-50/50 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-stone-900">{req.customerName}</span>
                    <span className="px-2 py-0.5 rounded bg-stone-200/80 text-stone-700 font-medium">
                      {req.status === 'PENDING'
                        ? '待审批'
                        : req.status === 'APPROVED'
                        ? '已通过'
                        : '已驳回'}
                    </span>
                  </div>
                  <div className="text-stone-600">
                    {req.fromOwnerName} → {req.toOwnerName}（{req.createdAt}）
                  </div>
                  {req.reason && <div className="text-stone-500">说明：{req.reason}</div>}
                  {isAdmin && req.status === 'PENDING' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onApprove(req.id)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-semibold"
                      >
                        批准
                      </button>
                      <button
                        type="button"
                        onClick={() => onReject(req.id)}
                        className="px-2.5 py-1 rounded-lg bg-stone-200 text-stone-700 font-semibold"
                      >
                        驳回
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 弹窗 1：新建 / 编辑客户档案
// ============================================================================

const BUILT_IN_FIELD_DEFAULTS = {
  customerCode: { label: '客户编号', placeholder: '' },
  companyName: { label: '客户公司名称', placeholder: '例如：Global Steel Co.' },
  contactName: { label: '联系人姓名', placeholder: '例如：David Miller' },
  jobTitle: { label: '联系人职位', placeholder: '例如：采购总监' },
  phone: { label: 'WhatsApp / 电话', placeholder: '含国家区号，如 +8613800138000' },
  email: { label: '电子邮箱', placeholder: 'name@company.com' },
  country: { label: '国家 / 地区', placeholder: '例如：伊朗 / 美国 / 沙特阿拉伯 / 越南 / 阿联酋' },
  productInterest: { label: '意向产品', placeholder: '例如：全自动成型生产线' },
  estimatedQuantity: { label: '预估采购数量', placeholder: '例如：2条整线 / 500吨' },
  source: { label: '客户来源', placeholder: '' },
  stage: { label: '跟进阶段', placeholder: '' },
  nextFollowup: { label: '下次跟进日期', placeholder: '' },
};

function CustomerFormModal({
  customer,
  currentProfile,
  scoringDimensions,
  codeRules,
  customFieldsConfig,
  existingCustomers,
  usedCodesHistory,
  zIndexClass = 'z-50',
  onClose,
  onSave,
}) {
  const buildInitialFormState = () => {
    const baseSelections = getDefaultSelectionsForDimensions(scoringDimensions);
    if (customer) {
      const mergedSelections = {
        ...baseSelections,
        ...(customer.scoringSelections || {}),
      };
      return {
        companyName: customer.companyName || '',
        contactName: customer.contactName || '',
        jobTitle: customer.jobTitle || '',
        phone: customer.phone || '',
        email: customer.email || '',
        country: customer.country || '',
        estimatedQuantity: customer.estimatedQuantity || '',
        productInterest: customer.productInterest || '',
        source: customer.source || SOURCES[0],
        stage: customer.stage || STAGES[0].id,
        nextFollowup: customer.nextFollowup || getOffsetDateStr(2),
        notes: customer.notes || '',
        customValues:
          customer.customValues && typeof customer.customValues === 'object'
            ? { ...customer.customValues }
            : {},
        scoringSelections: mergedSelections,
        score: computeScoreFromSelections(mergedSelections, scoringDimensions),
      };
    }

    return {
      companyName: '',
      contactName: '',
      jobTitle: '',
      phone: '',
      email: '',
      country: '',
      estimatedQuantity: '',
      productInterest: '',
      source: SOURCES[0],
      stage: STAGES[0].id,
      nextFollowup: getOffsetDateStr(2),
      notes: '',
      customValues: {},
      scoringSelections: baseSelections,
      score: computeScoreFromSelections(baseSelections, scoringDimensions),
    };
  };

  const [formState, setFormState] = useState(buildInitialFormState);

  const previewCodeInfo = useMemo(() => {
    if (customer) {
      return {
        code: customer.customerCode || '未分配',
        prefix: sanitizeCountryCode(customer.customerCode?.split('-')?.[0], 'GL'),
        isLocked: true,
      };
    }
    const allocatedSet = getAllAllocatedCodes(existingCustomers, usedCodesHistory);
    const resolved = resolveCountryRule(formState.country, codeRules);
    const nextAlloc = findNextAvailableCode(
      resolved.code,
      resolved.nextSeq,
      codeRules?.digits || 4,
      allocatedSet
    );
    return {
      code: nextAlloc.code,
      prefix: resolved.code,
      isLocked: false,
    };
  }, [customer, formState.country, codeRules, existingCustomers, usedCodesHistory]);

  const handleSelectOption = (dimId, optionId) => {
    setFormState((prev) => {
      const nextSelections = {
        ...prev.scoringSelections,
        [dimId]: optionId,
      };
      const nextScore = computeScoreFromSelections(nextSelections, scoringDimensions);
      return {
        ...prev,
        scoringSelections: nextSelections,
        score: nextScore,
      };
    });
  };

  const resolveFieldMeta = (fieldId) => {
    const customList = Array.isArray(customFieldsConfig?.customFields)
      ? customFieldsConfig.customFields
      : [];
    const customMatched = customList.find((f) => f.id === fieldId);
    if (customMatched) {
      return {
        id: customMatched.id,
        isCustom: true,
        label: customMatched.label,
        placeholder: customMatched.placeholder || '',
        hidden: Boolean(customMatched.hidden),
      };
    }
    const builtInDef = BUILT_IN_FIELD_DEFAULTS[fieldId] || {
      label: fieldId,
      placeholder: '',
    };
    const override = customFieldsConfig?.builtInOverrides?.[fieldId] || {};
    return {
      id: fieldId,
      isCustom: false,
      label: String(override.label ?? builtInDef.label).trim() || builtInDef.label,
      placeholder:
        override.placeholder !== undefined ? String(override.placeholder) : builtInDef.placeholder,
      hidden: Boolean(override.hidden),
    };
  };

  const orderedFieldIds = useMemo(() => {
    const customIds = (customFieldsConfig?.customFields || []).map((f) => f.id);
    const allIds = [...DEFAULT_FORM_FIELD_ORDER, ...customIds];
    const baseOrder = Array.isArray(customFieldsConfig?.fieldOrder)
      ? customFieldsConfig.fieldOrder.filter((id) => allIds.includes(id))
      : [];
    allIds.forEach((id) => {
      if (!baseOrder.includes(id)) baseOrder.push(id);
    });
    return baseOrder;
  }, [customFieldsConfig]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formState);
  };

  const previewTier = calculateTierFromScore(formState.score);

  const renderFormField = (fieldId) => {
    const meta = resolveFieldMeta(fieldId);
    if (meta.hidden) return null;

    if (fieldId === 'customerCode') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1 flex items-center gap-1">
            <Lock className="w-3 h-3 text-stone-400" />
            <span>
              {meta.label}{' '}
              {previewCodeInfo.isLocked ? '（永久锁定，不可修改）' : '（预计编号 · 保存后分配）'}
            </span>
          </label>
          <input
            type="text"
            readOnly
            disabled
            value={previewCodeInfo.code}
            className="w-full px-3 py-2 text-xs font-mono font-semibold border border-stone-200 rounded-xl bg-stone-100 text-stone-700 cursor-not-allowed"
          />
        </div>
      );
    }
    if (fieldId === 'companyName') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <input
            type="text"
            value={formState.companyName}
            onChange={(e) => setFormState((prev) => ({ ...prev, companyName: e.target.value }))}
            placeholder={meta.placeholder}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
        </div>
      );
    }
    if (fieldId === 'contactName') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <input
            type="text"
            value={formState.contactName}
            onChange={(e) => setFormState((prev) => ({ ...prev, contactName: e.target.value }))}
            placeholder={meta.placeholder}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
        </div>
      );
    }
    if (fieldId === 'jobTitle') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <input
            type="text"
            value={formState.jobTitle}
            onChange={(e) => setFormState((prev) => ({ ...prev, jobTitle: e.target.value }))}
            placeholder={meta.placeholder}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
        </div>
      );
    }
    if (fieldId === 'phone') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <input
            type="text"
            value={formState.phone}
            onChange={(e) => setFormState((prev) => ({ ...prev, phone: e.target.value }))}
            placeholder={meta.placeholder}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
        </div>
      );
    }
    if (fieldId === 'email') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <input
            type="text"
            value={formState.email}
            onChange={(e) => setFormState((prev) => ({ ...prev, email: e.target.value }))}
            placeholder={meta.placeholder}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
        </div>
      );
    }
    if (fieldId === 'country') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">
            {meta.label} {!customer && `（编号前缀：${previewCodeInfo.prefix}）`}
          </label>
          <input
            type="text"
            list="crm-configured-countries"
            value={formState.country}
            onChange={(e) => setFormState((prev) => ({ ...prev, country: e.target.value }))}
            placeholder={meta.placeholder}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
          <datalist id="crm-configured-countries">
            {(codeRules?.countries || []).map((item) => (
              <option key={item.id} value={item.country} />
            ))}
          </datalist>
        </div>
      );
    }
    if (fieldId === 'productInterest') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <input
            type="text"
            value={formState.productInterest}
            onChange={(e) => setFormState((prev) => ({ ...prev, productInterest: e.target.value }))}
            placeholder={meta.placeholder}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
        </div>
      );
    }
    if (fieldId === 'estimatedQuantity') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <input
            type="text"
            value={formState.estimatedQuantity}
            onChange={(e) => setFormState((prev) => ({ ...prev, estimatedQuantity: e.target.value }))}
            placeholder={meta.placeholder}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
        </div>
      );
    }
    if (fieldId === 'source') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <select
            value={formState.source}
            onChange={(e) => setFormState((prev) => ({ ...prev, source: e.target.value }))}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white"
          >
            {SOURCES.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
        </div>
      );
    }
    if (fieldId === 'stage') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <select
            value={formState.stage}
            onChange={(e) => setFormState((prev) => ({ ...prev, stage: e.target.value }))}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white"
          >
            {STAGES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </select>
        </div>
      );
    }
    if (fieldId === 'nextFollowup') {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <input
            type="date"
            value={formState.nextFollowup}
            onChange={(e) => setFormState((prev) => ({ ...prev, nextFollowup: e.target.value }))}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
        </div>
      );
    }

    if (meta.isCustom) {
      return (
        <div key={fieldId}>
          <label className="block text-xs font-medium text-stone-600 mb-1">{meta.label}</label>
          <input
            type="text"
            value={formState.customValues?.[fieldId] || ''}
            onChange={(e) =>
              setFormState((prev) => ({
                ...prev,
                customValues: {
                  ...(prev.customValues || {}),
                  [fieldId]: e.target.value,
                },
              }))
            }
            placeholder={meta.placeholder}
            className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
          />
        </div>
      );
    }

    return null;
  };

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} bg-stone-900/50 flex items-center justify-center p-4`}
    >
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-base font-bold text-stone-900">
              {customer ? '编辑客户档案' : '录入新客户'}
            </h3>
            <p className="text-xs text-stone-400">
              归属：{customer ? customer.ownerName : currentProfile?.name} · 客户编号由系统自动分配
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-400 hover:text-stone-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {orderedFieldIds.map((fieldId) => renderFormField(fieldId))}
          </div>

          <div className="p-4 rounded-xl bg-stone-50/90 border border-stone-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-800">客户意向评分（自动计算）</span>
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${getTierBadgeStyle(
                  previewTier
                )}`}
              >
                {previewTier}级 · {formState.score}分
              </span>
            </div>

            {scoringDimensions.map((dim) => (
              <div key={dim.id} className="space-y-1.5">
                <div className="text-xs font-medium text-stone-600">{dim.title}</div>
                <div className="flex flex-wrap gap-1.5">
                  {(dim.options || []).map((opt) => {
                    const active = formState.scoringSelections?.[dim.id] === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectOption(dim.id, opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                          active
                            ? 'bg-stone-800 text-white border-stone-800 font-semibold'
                            : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {opt.label} +{opt.points}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">备注</label>
            <textarea
              rows={2}
              value={formState.notes}
              onChange={(e) => setFormState((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="补充记录客户特殊需求（选填）"
              className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded-xl"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-stone-800 hover:bg-stone-900 rounded-xl"
            >
              保存客户档案
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 抽屉：客户详情与跟进记录
// ============================================================================

function CustomerDetailDrawer({
  customer,
  followupMethods = FOLLOWUP_METHODS,
  onAddFollowupMethod,
  onClose,
  onEdit,
  onDelete,
  onWhatsApp,
  onTransfer,
  onAddFollowup,
}) {
  const [followupDateTime, setFollowupDateTime] = useState(getCurrentDateTimeLocalStr());
  const [method, setMethod] = useState(followupMethods[0] || FOLLOWUP_METHODS[0]);
  const [isAddingMethod, setIsAddingMethod] = useState(false);
  const [newMethodInput, setNewMethodInput] = useState('');
  const [stageAfter, setStageAfter] = useState(customer.stage || STAGES[0].id);
  const [summary, setSummary] = useState('');
  const [nextDate, setNextDate] = useState(customer.nextFollowup || getOffsetDateStr(2));

  useEffect(() => {
    setStageAfter(customer.stage || STAGES[0].id);
    setNextDate(customer.nextFollowup || getOffsetDateStr(2));
  }, [customer]);

  useEffect(() => {
    if (followupMethods.length > 0 && !followupMethods.includes(method)) {
      setMethod(followupMethods[0]);
    }
  }, [followupMethods, method]);

  const handleConfirmAddMethod = () => {
    const cleaned = newMethodInput.trim();
    if (!cleaned) return;
    if (typeof onAddFollowupMethod === 'function') {
      const added = onAddFollowupMethod(cleaned);
      if (added) setMethod(added);
    }
    setNewMethodInput('');
    setIsAddingMethod(false);
  };

  const handleFollowupSubmit = (e) => {
    e.preventDefault();
    if (!summary.trim()) return;
    onAddFollowup(customer.id, {
      followupDateTime,
      method,
      stageAfter,
      summary,
      nextDate,
    });
    setSummary('');
    setFollowupDateTime(getCurrentDateTimeLocalStr());
  };

  const customEntries = Object.entries(customer.customValues || {}).filter(([, val]) =>
    String(val || '').trim()
  );

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/40 flex justify-end">
      <div className="bg-white w-full max-w-xl h-full shadow-2xl border-l border-stone-200 flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {customer.customerCode && (
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200 font-semibold">
                  {customer.customerCode}
                </span>
              )}
              <h3 className="text-base font-bold text-stone-900 truncate">
                {customer.companyName || customer.contactName || '未命名客户'}
              </h3>
            </div>
            <p className="text-xs text-stone-400 mt-0.5 truncate">
              归属：{customer.ownerName} · {customer.stage} · {customer.tier}级 ({customer.score}分)
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-400 hover:text-stone-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 bg-stone-50/80 border-b border-stone-100 flex flex-wrap items-center gap-2 text-xs shrink-0">
          <button
            type="button"
            onClick={() => onWhatsApp(customer)}
            className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 font-medium"
          >
            WhatsApp 联系
          </button>
          <button
            type="button"
            onClick={() => onEdit(customer)}
            className="px-3 py-1.5 rounded-xl bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 font-medium"
          >
            编辑档案
          </button>
          <button
            type="button"
            onClick={() => onTransfer(customer)}
            className="px-3 py-1.5 rounded-xl bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 font-medium"
          >
            归属转移
          </button>
          <button
            type="button"
            onClick={() => onDelete(customer)}
            className="px-3 py-1.5 rounded-xl bg-white text-rose-600 border border-rose-200 hover:bg-rose-50 font-medium"
          >
            删除客户
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-stone-50/60 border border-stone-200/80">
            <div>
              <span className="text-stone-400">联系人：</span>
              <span className="font-medium text-stone-800">
                {customer.contactName || '—'} {customer.jobTitle ? `(${customer.jobTitle})` : ''}
              </span>
            </div>
            <div>
              <span className="text-stone-400">国家/地区：</span>
              <span className="font-medium text-stone-800">{customer.country || '—'}</span>
            </div>
            <div>
              <span className="text-stone-400">电话/WA：</span>
              <span className="font-medium text-stone-800">{customer.phone || '—'}</span>
            </div>
            <div>
              <span className="text-stone-400">邮箱：</span>
              <span className="font-medium text-stone-800">{customer.email || '—'}</span>
            </div>
            <div>
              <span className="text-stone-400">意向产品：</span>
              <span className="font-medium text-stone-800">{customer.productInterest || '—'}</span>
            </div>
            <div>
              <span className="text-stone-400">下次跟进：</span>
              <span className="font-semibold text-stone-800">{customer.nextFollowup || '—'}</span>
            </div>
            {customEntries.map(([key, val]) => (
              <div key={key} className="sm:col-span-2">
                <span className="text-stone-400">{key}：</span>
                <span className="font-medium text-stone-800">{String(val)}</span>
              </div>
            ))}
            {customer.notes && (
              <div className="sm:col-span-2 text-stone-600 leading-relaxed pt-1 border-t border-stone-200/70">
                备注：{customer.notes}
              </div>
            )}
          </div>

          <form
            onSubmit={handleFollowupSubmit}
            className="p-4 rounded-xl border border-stone-200 bg-white space-y-3"
          >
            <div className="font-bold text-stone-800">新增跟进记录</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div className="space-y-1.5">
                <label className="block text-[11px] text-stone-500">跟进时间</label>
                <input
                  type="datetime-local"
                  value={followupDateTime}
                  onChange={(e) => setFollowupDateTime(e.target.value)}
                  className="w-full h-9 px-2.5 border border-stone-200 rounded-lg bg-white text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] text-stone-500">跟进方式</label>
                <select
                  value={isAddingMethod ? '__ADD_NEW_METHOD__' : method}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_NEW_METHOD__') {
                      setIsAddingMethod(true);
                      setNewMethodInput('');
                      return;
                    }
                    setIsAddingMethod(false);
                    setMethod(e.target.value);
                  }}
                  aria-label="跟进方式"
                  className="w-full h-9 px-2.5 border border-stone-200 rounded-lg bg-white text-xs"
                >
                  {followupMethods.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  <option value="__ADD_NEW_METHOD__">+ 添加联系方式</option>
                </select>
                {isAddingMethod && (
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <input
                      type="text"
                      autoFocus
                      value={newMethodInput}
                      onChange={(e) => setNewMethodInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleConfirmAddMethod();
                        }
                      }}
                      placeholder="输入新的跟进方式，如 Zalo"
                      className="flex-1 min-w-0 h-8 px-2.5 border border-stone-200 rounded-lg bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleConfirmAddMethod}
                      className="h-8 px-2.5 rounded-lg bg-stone-800 hover:bg-stone-900 text-white font-semibold shrink-0"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingMethod(false);
                        setNewMethodInput('');
                      }}
                      className="h-8 px-2.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600 shrink-0"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div className="space-y-1.5">
                <label className="block text-[11px] text-stone-500">跟进后阶段</label>
                <select
                  value={stageAfter}
                  onChange={(e) => setStageAfter(e.target.value)}
                  className="w-full h-9 px-2.5 border border-stone-200 rounded-lg bg-white text-xs"
                >
                  {STAGES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] text-stone-500">下次跟进日期</label>
                <input
                  type="date"
                  value={nextDate}
                  onChange={(e) => setNextDate(e.target.value)}
                  className="w-full h-9 px-2.5 border border-stone-200 rounded-lg bg-white text-xs"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="记录本次沟通要点、客户反馈或下一步行动..."
              className="w-full px-3 py-2 border border-stone-200 rounded-lg"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-900 text-white font-semibold"
              >
                保存跟进
              </button>
            </div>
          </form>

          <div className="space-y-2.5">
            <h4 className="font-bold text-stone-800">
              历史跟进记录（{(customer.followups || []).length}）
            </h4>
            {(customer.followups || []).length === 0 ? (
              <div className="py-6 text-center text-stone-400">暂无跟进记录</div>
            ) : (
              (customer.followups || []).map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-stone-200/80 bg-stone-50/50 space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-stone-500">
                    <span className="font-semibold text-stone-700">{item.method}</span>
                    <span>{item.date}</span>
                  </div>
                  <p className="text-stone-700 leading-relaxed">{item.summary}</p>
                  <div className="text-[11px] text-stone-400">
                    阶段：{item.stageAfter} {item.nextDate ? `· 下次跟进：${item.nextDate}` : ''}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 弹窗 2：客户归属转移 / 申请审批
// ============================================================================

function TransferCustomerModal({ customer, teamMembers, isAdmin, onClose, onSubmit }) {
  const candidates = teamMembers.filter((m) => m.id !== customer.ownerId);
  const [targetId, setTargetId] = useState(candidates[0]?.id || '');
  const [reason, setReason] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!targetId) return;
    onSubmit(customer, targetId, reason);
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-stone-900">
              {isAdmin ? '直接调整客户归属' : '申请转移客户归属'}
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">
              客户：{customer.companyName || customer.contactName} · 当前归属：{customer.ownerName}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-400 hover:text-stone-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-medium text-stone-700 mb-1">目标业务员</label>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            >
              {candidates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({getRoleLabel(m.role)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">
              {isAdmin ? '调整说明（选填）' : '转移申请原因'}
            </label>
            <textarea
              rows={3}
              required={!isAdmin}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isAdmin
                  ? '可填写调配备注...'
                  : '请说明转移原因，例如：区域分工调整、语种匹配或协同跟进...'
              }
              className="w-full px-3 py-2 border border-stone-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-medium text-stone-600 hover:bg-stone-100 rounded-xl"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-semibold text-white bg-stone-800 hover:bg-stone-900 rounded-xl"
            >
              {isAdmin ? '确认转移' : '提交审批申请'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 弹窗 3：系统设置 · 切换账号 / 成员管理 / 通用客户录入模板
// ============================================================================

function SwitchOrRegisterAccountModal({
  teamMembers,
  currentUserId,
  currentProfile,
  customFieldsConfig,
  onUpdateCustomFieldsConfig,
  onClose,
  onSelectAccount,
  onUpdatePassword,
  onUpdateRegion,
  onAddSalesperson,
  onDeleteSalesperson,
}) {
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');
  const [password, setPassword] = useState('');
  const [passwordDrafts, setPasswordDrafts] = useState(() => {
    const map = {};
    (teamMembers || []).forEach((m) => {
      map[m.id] = m.password || '';
    });
    return map;
  });

  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldPlaceholder, setNewFieldPlaceholder] = useState('');

  const isAdmin = currentProfile?.role === 'ADMIN';

  const currentFieldOrder = useMemo(() => {
    const customIds = (customFieldsConfig?.customFields || []).map((f) => f.id);
    const allIds = [...DEFAULT_FORM_FIELD_ORDER, ...customIds];
    const base = Array.isArray(customFieldsConfig?.fieldOrder)
      ? customFieldsConfig.fieldOrder.filter((id) => allIds.includes(id))
      : [];
    allIds.forEach((id) => {
      if (!base.includes(id)) base.push(id);
    });
    return base;
  }, [customFieldsConfig]);

  const getFieldDisplayInfo = (fieldId) => {
    const custom = (customFieldsConfig?.customFields || []).find((f) => f.id === fieldId);
    if (custom) {
      return {
        id: fieldId,
        isCustom: true,
        label: custom.label,
        placeholder: custom.placeholder || '',
        hidden: Boolean(custom.hidden),
      };
    }
    const def = BUILT_IN_FIELD_DEFAULTS[fieldId] || { label: fieldId, placeholder: '' };
    const ov = customFieldsConfig?.builtInOverrides?.[fieldId] || {};
    return {
      id: fieldId,
      isCustom: false,
      label: ov.label !== undefined ? ov.label : def.label,
      placeholder: ov.placeholder !== undefined ? ov.placeholder : def.placeholder,
      hidden: Boolean(ov.hidden),
    };
  };

  const handleMoveField = (index, direction) => {
    if (!isAdmin) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= currentFieldOrder.length) return;
    const nextOrder = [...currentFieldOrder];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);
    onUpdateCustomFieldsConfig({
      ...customFieldsConfig,
      fieldOrder: nextOrder,
    });
  };

  const handleUpdateFieldMeta = (fieldId, key, value) => {
    if (!isAdmin) return;
    const isCustom = (customFieldsConfig?.customFields || []).some((f) => f.id === fieldId);
    if (isCustom) {
      onUpdateCustomFieldsConfig({
        ...customFieldsConfig,
        customFields: (customFieldsConfig.customFields || []).map((f) =>
          f.id === fieldId ? { ...f, [key]: value } : f
        ),
      });
      return;
    }
    const prevOv = customFieldsConfig?.builtInOverrides?.[fieldId] || {};
    onUpdateCustomFieldsConfig({
      ...customFieldsConfig,
      builtInOverrides: {
        ...(customFieldsConfig?.builtInOverrides || {}),
        [fieldId]: {
          ...prevOv,
          [key]: value,
        },
      },
    });
  };

  const handleAddCustomField = (presetLabel, presetPlaceholder) => {
    if (!isAdmin) return;
    const cleanLabel = String(presetLabel ?? newFieldLabel).trim();
    if (!cleanLabel) return;
    const cleanPlaceholder = String(presetPlaceholder ?? newFieldPlaceholder).trim();
    const newId = `cf_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const nextCustomFields = [
      ...(customFieldsConfig?.customFields || []),
      {
        id: newId,
        label: cleanLabel,
        placeholder: cleanPlaceholder,
        hidden: false,
      },
    ];
    onUpdateCustomFieldsConfig({
      ...customFieldsConfig,
      fieldOrder: [...currentFieldOrder, newId],
      customFields: nextCustomFields,
    });
    if (presetLabel === undefined) {
      setNewFieldLabel('');
      setNewFieldPlaceholder('');
    }
  };

  const handleRemoveCustomField = (fieldId) => {
    if (!isAdmin) return;
    onUpdateCustomFieldsConfig({
      ...customFieldsConfig,
      fieldOrder: currentFieldOrder.filter((id) => id !== fieldId),
      customFields: (customFieldsConfig?.customFields || []).filter((f) => f.id !== fieldId),
    });
  };

  const handleCreate = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddSalesperson({ name, region, password });
    setName('');
    setRegion('');
    setPassword('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-base font-bold text-stone-900">系统设置 · 账号与通用录入模板</h3>
            <p className="text-xs text-stone-400">
              当前账号：{currentProfile?.name}（{getRoleLabel(currentProfile?.role)}）· 修改模板仅影响新建客户，不改写已有客户档案
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-400 hover:text-stone-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-xs">
          <div className="space-y-2.5 p-4 rounded-xl border border-stone-200/90 bg-stone-50/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-stone-800">录入新客户通用模板（全员统一）</h4>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  可新增如“客户网址”、“领英”、“Facebook”，也可调整顺序、修改原有字段名称与提示或隐藏字段
                </p>
              </div>
              {isAdmin && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddCustomField('客户网址', 'https://www.company.com')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-medium"
                  >
                    + 客户网址
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddCustomField('领英', 'https://www.linkedin.com/in/...')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-medium"
                  >
                    + 领英
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddCustomField('Facebook', 'https://www.facebook.com/...')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 font-medium"
                  >
                    + Facebook
                  </button>
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <input
                  type="text"
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  placeholder="自定义字段名称，如：客户网址"
                  className="px-3 py-1.5 bg-white border border-stone-200 rounded-xl"
                />
                <input
                  type="text"
                  value={newFieldPlaceholder}
                  onChange={(e) => setNewFieldPlaceholder(e.target.value)}
                  placeholder="提示示例（选填）"
                  className="px-3 py-1.5 bg-white border border-stone-200 rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => handleAddCustomField()}
                  className="px-3 py-1.5 bg-stone-800 hover:bg-stone-900 text-white font-semibold rounded-xl"
                >
                  + 添加到通用模板
                </button>
              </div>
            )}

            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1 pt-1">
              {currentFieldOrder.map((fieldId, idx) => {
                const info = getFieldDisplayInfo(fieldId);
                return (
                  <div
                    key={fieldId}
                    className="p-2 rounded-xl bg-white border border-stone-200/80 flex flex-wrap items-center gap-2"
                  >
                    <span className="w-5 text-stone-400 font-mono">{idx + 1}.</span>
                    <input
                      type="text"
                      disabled={!isAdmin}
                      value={info.label}
                      onChange={(e) => handleUpdateFieldMeta(fieldId, 'label', e.target.value)}
                      className="w-32 px-2 py-1 border border-stone-200 rounded-lg font-medium text-stone-800 disabled:bg-stone-50"
                      title="修改字段显示名称"
                    />
                    {fieldId !== 'customerCode' &&
                      fieldId !== 'source' &&
                      fieldId !== 'stage' &&
                      fieldId !== 'nextFollowup' && (
                        <input
                          type="text"
                          disabled={!isAdmin}
                          value={info.placeholder}
                          onChange={(e) =>
                            handleUpdateFieldMeta(fieldId, 'placeholder', e.target.value)
                          }
                          placeholder="输入提示示例..."
                          className="flex-1 min-w-[120px] px-2 py-1 border border-stone-200 rounded-lg text-stone-600 disabled:bg-stone-50"
                          title="修改输入提示"
                        />
                      )}
                    <label className="inline-flex items-center gap-1 text-[11px] text-stone-600">
                      <input
                        type="checkbox"
                        disabled={!isAdmin}
                        checked={!info.hidden}
                        onChange={(e) =>
                          handleUpdateFieldMeta(fieldId, 'hidden', !e.target.checked)
                        }
                      />
                      <span>显示</span>
                    </label>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveField(idx, -1)}
                          className="px-2 py-0.5 rounded border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-35"
                        >
                          上移
                        </button>
                        <button
                          type="button"
                          disabled={idx === currentFieldOrder.length - 1}
                          onClick={() => handleMoveField(idx, 1)}
                          className="px-2 py-0.5 rounded border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-35"
                        >
                          下移
                        </button>
                        {info.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomField(fieldId)}
                            className="px-2 py-0.5 rounded text-rose-600 hover:bg-rose-50"
                          >
                            移除
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-stone-800">切换视角 / 成员区域与密码设置</h4>
            {teamMembers.map((m) => {
              const isCurrent = m.id === currentUserId;
              const canEditPwd = isAdmin || isCurrent;
              const canEditRegion = isAdmin || isCurrent;
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    isCurrent ? 'border-stone-800 bg-stone-50' : 'border-stone-200'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-stone-900">
                      {m.name} ·{' '}
                      <span className="text-stone-500 font-normal">{getRoleLabel(m.role)}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-stone-500">
                      {canEditRegion ? (
                        <input
                          type="text"
                          value={m.region || ''}
                          onChange={(e) => onUpdateRegion(m.id, e.target.value)}
                          placeholder="填写区域（选填）"
                          className="px-2 py-0.5 border border-stone-200 rounded-lg bg-white text-stone-700 w-36"
                        />
                      ) : (
                        <span>{m.region || '未设置区域'}</span>
                      )}
                      <span>· {m.password ? '已设密码' : '无密码'}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canEditPwd && (
                      <>
                        <input
                          type="password"
                          value={passwordDrafts[m.id] ?? ''}
                          onChange={(e) =>
                            setPasswordDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          placeholder="设置密码（留空则免密）"
                          className="px-2.5 py-1 border border-stone-200 rounded-lg bg-white w-36"
                        />
                        <button
                          type="button"
                          onClick={() => onUpdatePassword(m.id, passwordDrafts[m.id] ?? '')}
                          className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium"
                        >
                          保存密码
                        </button>
                      </>
                    )}
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => onSelectAccount(m.id)}
                        className="px-3 py-1 rounded-lg bg-stone-800 hover:bg-stone-900 text-white font-semibold"
                      >
                        切换
                      </button>
                    )}
                    {isAdmin && m.role !== 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() => onDeleteSalesperson(m.id)}
                        className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50"
                        title="删除业务员"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {isAdmin && (
            <form
              onSubmit={handleCreate}
              className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3"
            >
              <div className="font-bold text-stone-800">添加新业务员</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="业务员姓名"
                  className="px-3 py-2 bg-white border border-stone-200 rounded-xl"
                />
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="负责区域（选填）"
                  className="px-3 py-2 bg-white border border-stone-200 rounded-xl"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="登录密码（选填）"
                  className="px-3 py-2 bg-white border border-stone-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-stone-800 hover:bg-stone-900 text-white font-semibold rounded-xl"
                >
                  添加业务员
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 弹窗 4：动态自定义评分维度与选项分值
// ============================================================================

function ScoringConfigModal({ dimensions, onClose, onSave, onReset }) {
  const [draftDims, setDraftDims] = useState(() =>
    JSON.parse(JSON.stringify(dimensions || DEFAULT_SCORING_DIMENSIONS))
  );
  const [newDimTitle, setNewDimTitle] = useState('');
  const [newOptionLabels, setNewOptionLabels] = useState({});
  const [newOptionPoints, setNewOptionPoints] = useState({});

  const handleAddDimension = (e) => {
    e.preventDefault();
    const title = newDimTitle.trim();
    if (!title) return;
    setDraftDims((prev) => [
      ...prev,
      {
        id: `dim_${Date.now()}`,
        title,
        options: [{ id: `opt_${Date.now()}`, label: '高意向', points: 15 }],
      },
    ]);
    setNewDimTitle('');
  };

  const handleRemoveDimension = (dimId) => {
    setDraftDims((prev) => prev.filter((d) => d.id !== dimId));
  };

  const handleOptionChange = (dimId, optId, field, value) => {
    setDraftDims((prev) =>
      prev.map((d) => {
        if (d.id !== dimId) return d;
        return {
          ...d,
          options: d.options.map((o) => {
            if (o.id !== optId) return o;
            return {
              ...o,
              [field]: field === 'points' ? Number(value) || 0 : value,
            };
          }),
        };
      })
    );
  };

  const handleAddOption = (dimId) => {
    const label = (newOptionLabels[dimId] || '').trim();
    if (!label) return;
    const pts = Number(newOptionPoints[dimId] ?? 10) || 0;
    setDraftDims((prev) =>
      prev.map((d) => {
        if (d.id !== dimId) return d;
        return {
          ...d,
          options: [
            ...d.options,
            {
              id: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              label,
              points: pts,
            },
          ],
        };
      })
    );
    setNewOptionLabels((prev) => ({ ...prev, [dimId]: '' }));
    setNewOptionPoints((prev) => ({ ...prev, [dimId]: 10 }));
  };

  const handleDeleteOption = (dimId, optId) => {
    setDraftDims((prev) =>
      prev.map((d) => {
        if (d.id !== dimId) return d;
        return {
          ...d,
          options: d.options.filter((o) => o.id !== optId),
        };
      })
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-bold text-stone-900">自定义客户评分维度与选项</h3>
            <p className="text-xs text-stone-400">
              评级标准：S级 90–100分 · A级 75–89分 · B级 50–74分 · C级 0–49分
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-400 hover:text-stone-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <form onSubmit={handleAddDimension} className="flex items-center gap-2">
            <input
              type="text"
              value={newDimTitle}
              onChange={(e) => setNewDimTitle(e.target.value)}
              placeholder="新增评分维度名称，例如：付款方式 / 工厂规模"
              className="flex-1 px-3 py-2 text-xs border border-stone-200 rounded-xl"
            />
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-semibold text-white bg-stone-800 hover:bg-stone-900 rounded-xl"
            >
              添加维度
            </button>
          </form>

          <div className="space-y-3">
            {draftDims.map((dim) => (
              <div
                key={dim.id}
                className="p-3.5 rounded-xl border border-stone-200 bg-stone-50/60 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-800">{dim.title}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveDimension(dim.id)}
                    className="text-xs text-rose-600 hover:underline"
                  >
                    删除维度
                  </button>
                </div>

                <div className="space-y-1.5">
                  {(dim.options || []).map((opt) => (
                    <div key={opt.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={opt.label}
                        onChange={(e) => handleOptionChange(dim.id, opt.id, 'label', e.target.value)}
                        className="flex-1 px-2.5 py-1 text-xs bg-white border border-stone-200 rounded-lg"
                      />
                      <input
                        type="number"
                        value={opt.points}
                        onChange={(e) =>
                          handleOptionChange(dim.id, opt.id, 'points', e.target.value)
                        }
                        className="w-20 px-2 py-1 text-xs bg-white border border-stone-200 rounded-lg text-center"
                      />
                      <span className="text-[11px] text-stone-400">分</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteOption(dim.id, opt.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newOptionLabels[dim.id] || ''}
                    onChange={(e) =>
                      setNewOptionLabels((prev) => ({ ...prev, [dim.id]: e.target.value }))
                    }
                    placeholder="新选项名称..."
                    className="flex-1 px-2.5 py-1 text-xs bg-white border border-dashed border-stone-300 rounded-lg"
                  />
                  <input
                    type="number"
                    value={newOptionPoints[dim.id] ?? 10}
                    onChange={(e) =>
                      setNewOptionPoints((prev) => ({ ...prev, [dim.id]: e.target.value }))
                    }
                    className="w-20 px-2 py-1 text-xs bg-white border border-dashed border-stone-300 rounded-lg text-center"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddOption(dim.id)}
                    className="px-2.5 py-1 text-xs font-semibold text-stone-800 bg-stone-200/80 hover:bg-stone-300/80 rounded-lg"
                  >
                    + 加选项
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-stone-100 flex items-center justify-between gap-2 shrink-0 bg-white">
          <button
            type="button"
            onClick={() => {
              const resetCopy = JSON.parse(JSON.stringify(DEFAULT_SCORING_DIMENSIONS));
              setDraftDims(resetCopy);
              onReset();
            }}
            className="text-xs font-medium text-stone-500 hover:text-stone-800"
          >
            恢复默认
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded-xl"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => onSave(draftDims)}
              className="px-4 py-2 text-xs font-semibold text-white bg-stone-800 hover:bg-stone-900 rounded-xl"
            >
              保存评分规则
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 弹窗 5：客户编号规则管理窗口
// ============================================================================

function CodeRulesModal({ isAdmin, codeRules, customers, usedCodesHistory, onClose, onSave, showToast }) {
  const [digits, setDigits] = useState(Number(codeRules?.digits) || 4);
  const [defaultCode, setDefaultCode] = useState(codeRules?.defaultCode || 'GL');
  const [countries, setCountries] = useState(() =>
    JSON.parse(JSON.stringify(codeRules?.countries || []))
  );
  const [countrySearch, setCountrySearch] = useState('');
  const [newCountryName, setNewCountryName] = useState('');
  const [newCountryCode, setNewCountryCode] = useState('');
  const [newCountryStartSeq, setNewCountryStartSeq] = useState(1);

  const allocatedSet = useMemo(
    () => getAllAllocatedCodes(customers, usedCodesHistory),
    [customers, usedCodesHistory]
  );

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (item) =>
        String(item.country || '').toLowerCase().includes(q) ||
        String(item.code || '').toLowerCase().includes(q)
    );
  }, [countries, countrySearch]);

  const getCountryStats = (item) => {
    const cleanCode = sanitizeCountryCode(item.code, defaultCode || 'GL');
    let usedCount = 0;
    allocatedSet.forEach((code) => {
      if (code.startsWith(`${cleanCode}-`)) usedCount += 1;
    });
    const nextPreview = findNextAvailableCode(cleanCode, item.nextSeq, digits, allocatedSet);
    return { usedCount, nextPreviewCode: nextPreview.code, suggestedSeq: nextPreview.seq };
  };

  const handleAddCountry = (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    const name = newCountryName.trim();
    const code = sanitizeCountryCode(newCountryCode, '');
    if (!name || !code) {
      showToast('请填写国家/地区名称与国家代码（字母/数字）', 'warning');
      return;
    }
    const exists = countries.some(
      (c) => normalizeCountryKey(c.country) === normalizeCountryKey(name)
    );
    if (exists) {
      showToast('该国家/地区已存在，可直接修改其代码或序号', 'warning');
      return;
    }
    const seq = Math.max(1, Number(newCountryStartSeq) || 1);
    setCountries((prev) => [
      {
        id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        country: name,
        code,
        nextSeq: seq,
      },
      ...prev,
    ]);
    setNewCountryName('');
    setNewCountryCode('');
    setNewCountryStartSeq(1);
  };

  const handleUpdateCountryField = (id, field, rawVal) => {
    if (!isAdmin) return;
    setCountries((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (field === 'country') {
          return { ...item, country: rawVal };
        }
        if (field === 'code') {
          return {
            ...item,
            code: String(rawVal || '')
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, ''),
          };
        }
        if (field === 'nextSeq') {
          const seq = Math.max(1, Number(rawVal) || 1);
          return { ...item, nextSeq: seq };
        }
        return item;
      })
    );
  };

  const handleSaveRules = () => {
    if (!isAdmin) {
      showToast('仅管理员可修改编号规则', 'warning');
      return;
    }
    const safeDigits = Math.max(2, Math.min(8, Number(digits) || 4));
    const safeDefaultCode = sanitizeCountryCode(defaultCode, 'GL');

    const normalizedCountries = countries
      .filter((item) => String(item.country || '').trim())
      .map((item) => {
        const cleanCode = sanitizeCountryCode(item.code, safeDefaultCode);
        const rawSeq = Math.max(1, Number(item.nextSeq) || 1);
        const check = findNextAvailableCode(cleanCode, rawSeq, safeDigits, allocatedSet);
        if (check.seq !== rawSeq) {
          showToast(
            `${item.country} 序号 ${rawSeq} 已被占用，已自动顺延至 ${check.seq}（${check.code}）`,
            'warning'
          );
        }
        return {
          ...item,
          country: String(item.country || '').trim(),
          code: cleanCode,
          nextSeq: check.seq,
        };
      });

    onSave({
      digits: safeDigits,
      defaultCode: safeDefaultCode,
      countries: normalizedCountries,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-bold text-stone-900">
              客户编号规则管理（已内置全球 {countries.length} 个国家/地区）
            </h3>
            <p className="text-xs text-stone-400">
              {isAdmin
                ? '管理员配置：国家代码 + 连字符 + 序号（已分配编号永久固定、删除不复用、仅影响新建客户）'
                : '当前为普通业务员视角：仅可查看编号规则，无法修改配置'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-400 hover:text-stone-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-stone-50 border border-stone-200/80">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">编号数字位数（默认 4 位）</label>
              <select
                disabled={!isAdmin}
                value={digits}
                onChange={(e) => setDigits(Number(e.target.value) || 4)}
                className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white disabled:bg-stone-100"
              >
                <option value={3}>3 位（如 US-001）</option>
                <option value={4}>4 位（默认，如 US-0035）</option>
                <option value={5}>5 位（如 US-00035）</option>
                <option value={6}>6 位（如 US-000035）</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">未识别国家默认前缀</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={defaultCode}
                onChange={(e) =>
                  setDefaultCode(
                    String(e.target.value || '')
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, '')
                  )
                }
                placeholder="例如：GL"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white disabled:bg-stone-100 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">快速搜索国家 / 代码</label>
              <input
                type="text"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="搜：伊朗、IR、巴西、US..."
                className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
              />
            </div>
          </div>

          {isAdmin && (
            <form
              onSubmit={handleAddCountry}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 rounded-xl bg-stone-50/70 border border-stone-200/80"
            >
              <input
                type="text"
                value={newCountryName}
                onChange={(e) => setNewCountryName(e.target.value)}
                placeholder="补充国家/地区名称"
                className="px-3 py-2 bg-white border border-stone-200 rounded-xl"
              />
              <input
                type="text"
                value={newCountryCode}
                onChange={(e) =>
                  setNewCountryCode(
                    String(e.target.value || '')
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, '')
                  )
                }
                placeholder="国家代码（如 IR）"
                className="px-3 py-2 bg-white border border-stone-200 rounded-xl font-mono"
              />
              <input
                type="number"
                min={1}
                value={newCountryStartSeq}
                onChange={(e) => setNewCountryStartSeq(Math.max(1, Number(e.target.value) || 1))}
                placeholder="起始序号"
                className="px-3 py-2 bg-white border border-stone-200 rounded-xl"
              />
              <button
                type="submit"
                className="px-3.5 py-2 font-semibold text-white bg-stone-800 hover:bg-stone-900 rounded-xl"
              >
                + 新增国家规则
              </button>
            </form>
          )}

          <div className="border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-stone-100/80 font-semibold text-stone-700 grid grid-cols-12 gap-2">
              <div className="col-span-3">国家 / 地区</div>
              <div className="col-span-2">国家代码</div>
              <div className="col-span-2">下一序号</div>
              <div className="col-span-2">累计已占号</div>
              <div className="col-span-3">下一可用编号</div>
            </div>
            <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto">
              {filteredCountries.map((item) => {
                const stats = getCountryStats(item);
                const previewConflict = allocatedSet.has(
                  formatCustomerCode(item.code || defaultCode, item.nextSeq, digits).toUpperCase()
                );
                return (
                  <div
                    key={item.id}
                    className="px-4 py-2.5 grid grid-cols-12 gap-2 items-center bg-white"
                  >
                    <div className="col-span-3">
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={item.country}
                        onChange={(e) => handleUpdateCountryField(item.id, 'country', e.target.value)}
                        className="w-full px-2 py-1 border border-stone-200 rounded-lg disabled:bg-stone-50"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={item.code}
                        onChange={(e) => handleUpdateCountryField(item.id, 'code', e.target.value)}
                        className="w-full px-2 py-1 border border-stone-200 rounded-lg font-mono disabled:bg-stone-50"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        min={1}
                        disabled={!isAdmin}
                        value={item.nextSeq}
                        onChange={(e) => handleUpdateCountryField(item.id, 'nextSeq', e.target.value)}
                        className="w-full px-2 py-1 border border-stone-200 rounded-lg font-mono disabled:bg-stone-50"
                      />
                    </div>
                    <div className="col-span-2 text-stone-600 font-medium">{stats.usedCount} 个</div>
                    <div className="col-span-3 flex items-center gap-1.5">
                      <span className="font-mono font-semibold text-stone-800">
                        {stats.nextPreviewCode}
                      </span>
                      {previewConflict && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                          已占用·自动顺延
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-stone-100 flex items-center justify-end gap-2 shrink-0 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded-xl"
          >
            关闭
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleSaveRules}
              className="px-4 py-2 text-xs font-semibold text-white bg-stone-800 hover:bg-stone-900 rounded-xl"
            >
              保存编号规则
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default ForeignTradeCRM;