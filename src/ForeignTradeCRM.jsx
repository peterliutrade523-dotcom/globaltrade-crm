import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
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
  Edit3,
  MessageSquare,
  ArrowRightLeft,
  Calendar,
  LogOut,
  Paperclip,
  Eye,
  Mail,
} from 'lucide-react';
import {
  MetaSyncGuard,
  serializeMeta,
  mergeCustomers,
  pruneOutboxAgainstCloud,
  fetchAllPages,
  chunkArray,
  dedupeImportedCustomers,
  findDuplicateMatches,
  findHardDuplicateMatches,
  mergeCustomerRecords,
  buildAutoBackupSnapshot,
  shouldWriteAutoBackup,
  escapeCsvCell,
  stripMemberPasswords,
  profileToMember,
  canHardDelete,
  classifyVersionedWrite,
  normalizeLoginIdentifier,
  newId,
  decodeCsvBuffer,
  parseCsvText,
  summarizeFollowups,
  FOLLOWUP_METHOD_CATEGORIES,
  isUniqueCodeError,
  tempCodeFor,
  freedTrashCode,
  isAuthExpiredError,
  syncBackoffDelay,
  syncStatusFor,
} from './syncUtils.js';
import {
  ATTACHMENTS_BUCKET, ATTACHMENT_ACCEPT, ATTACHMENTS_SETUP_HINT,
  validateAttachmentFile, buildAttachmentPath, formatFileSize,
  isAttachmentsBackendMissing, attachmentPreviewKind, ATTACHMENT_PREVIEW_URL_SECONDS,
} from './customerAttachments.js';
import {
  getTodayStr, getOffsetDateStr, getCurrentDateTimeLocalStr,
  getFollowupStatus, defaultNextFollowupDate,
  applyNextFollowupDate, snoozeNextFollowupDate,
  normalizeFollowupMethod, mergeFollowupMethods,
} from './followupUtils.js';
import { CUSTOMER_LINK_FIELDS, filledCustomerLinks, zohoComposeUrl, zohoRecipient } from './customerLinks.js';
import { allocateNextCode, normalizeDefaultCountryCode, UNKNOWN_COUNTRY_CODE, isUnknownCountryCode, withCodeAlias } from './codeUtils.js';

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
  'website',
  'linkedin',
  'whatsapp',
  'facebook',
  'instagram',
  'country',
  'productInterest',
  'estimatedQuantity',
  'source',
  'stage',
  'createdAt',
  'nextFollowup',
];

const DEFAULT_CUSTOM_FIELDS_CONFIG = {
  fieldOrder: DEFAULT_FORM_FIELD_ORDER,
  builtInOverrides: {},
  customFields: [],
};

const BUILTIN_FIELD_DEFAULTS = {
  customerCode: { label: '客户编号（系统自动生成）', placeholder: '自动生成' },
  companyName: { label: '客户公司名称', placeholder: '例如：Global Steel Co.' },
  contactName: { label: '联系人姓名', placeholder: '例如：David Miller' },
  jobTitle: { label: '职位', placeholder: '例如：Procurement Director' },
  phone: { label: 'WhatsApp / 电话', placeholder: '含国家区号，如 +84903118892' },
  email: { label: '电子邮箱', placeholder: 'name@company.com' },
  website: { label: '官网', placeholder: 'www.example.com' },
  linkedin: { label: 'LinkedIn', placeholder: 'linkedin.com/company/... 或个人主页链接' },
  whatsapp: { label: 'WhatsApp', placeholder: '号码含区号，如 +9665xxxxxxxx，或 wa.me 链接' },
  facebook: { label: 'Facebook', placeholder: 'facebook.com/...' },
  instagram: { label: 'Instagram', placeholder: 'instagram.com/...' },
  country: { label: '国家 / 地区', placeholder: '输入或选择国家，如 越南 / 沙特阿拉伯' },
  productInterest: { label: '意向产品', placeholder: '例如：全自动冷弯成型生产线' },
  estimatedQuantity: { label: '预估采购数量', placeholder: '例如：2套整线' },
  source: { label: '客户来源', placeholder: '' },
  stage: { label: '跟进阶段', placeholder: '' },
  createdAt: { label: '添加日期', placeholder: '' },
  nextFollowup: { label: '下次跟进日期', placeholder: '' },
};

const WORLD_COUNTRY_ENTRIES = [
  { code: 'CN', name: '中国', aliases: ['China', 'PRC', '中国大陆'] },
  { code: 'HK', name: '中国香港', aliases: ['香港', 'Hong Kong'] },
  { code: 'MO', name: '中国澳门', aliases: ['澳门', 'Macau', 'Macao'] },
  { code: 'TW', name: '中国台湾', aliases: ['台湾', 'Taiwan'] },
  { code: 'US', name: '美国', aliases: ['USA', 'United States', 'America'] },
  { code: 'SA', name: '沙特阿拉伯', aliases: ['沙特', 'Saudi Arabia', 'KSA'] },
  { code: 'VN', name: '越南', aliases: ['Vietnam', 'Viet Nam'] },
  { code: 'AE', name: '阿联酋', aliases: ['UAE', 'United Arab Emirates', '迪拜', 'Dubai'] },
  { code: 'IN', name: '印度', aliases: ['India'] },
  { code: 'RU', name: '俄罗斯', aliases: ['Russia', 'Russian Federation'] },
  { code: 'CL', name: '智利', aliases: ['Chile'] },
  { code: 'TR', name: '土耳其', aliases: ['Turkey', 'Turkiye'] },
  { code: 'EG', name: '埃及', aliases: ['Egypt'] },
  { code: 'BR', name: '巴西', aliases: ['Brazil'] },
  { code: 'MX', name: '墨西哥', aliases: ['Mexico'] },
  { code: 'DE', name: '德国', aliases: ['Germany'] },
  { code: 'GB', name: '英国', aliases: ['UK', 'United Kingdom', 'Britain'] },
  { code: 'FR', name: '法国', aliases: ['France'] },
  { code: 'IT', name: '意大利', aliases: ['Italy'] },
  { code: 'ES', name: '西班牙', aliases: ['Spain'] },
  { code: 'JP', name: '日本', aliases: ['Japan'] },
  { code: 'KR', name: '韩国', aliases: ['Korea', 'South Korea'] },
  { code: 'TH', name: '泰国', aliases: ['Thailand'] },
  { code: 'MY', name: '马来西亚', aliases: ['Malaysia'] },
  { code: 'SG', name: '新加坡', aliases: ['Singapore'] },
  { code: 'ID', name: '印度尼西亚', aliases: ['印尼', 'Indonesia'] },
  { code: 'PH', name: '菲律宾', aliases: ['Philippines'] },
  { code: 'AU', name: '澳大利亚', aliases: ['澳洲', 'Australia'] },
  { code: 'CA', name: '加拿大', aliases: ['Canada'] },
  { code: 'ZA', name: '南非', aliases: ['South Africa'] },
  { code: 'NG', name: '尼日利亚', aliases: ['Nigeria'] },
  { code: 'KE', name: '肯尼亚', aliases: ['Kenya'] },
  { code: 'AF', name: '阿富汗', aliases: ['Afghanistan'] },
  { code: 'AL', name: '阿尔巴尼亚', aliases: ['Albania'] },
  { code: 'DZ', name: '阿尔及利亚', aliases: ['Algeria'] },
  { code: 'AD', name: '安道尔', aliases: ['Andorra'] },
  { code: 'AO', name: '安哥拉', aliases: ['Angola'] },
  { code: 'AG', name: '安提瓜和巴布达', aliases: ['Antigua and Barbuda'] },
  { code: 'AR', name: '阿根廷', aliases: ['Argentina'] },
  { code: 'AM', name: '亚美尼亚', aliases: ['Armenia'] },
  { code: 'AT', name: '奥地利', aliases: ['Austria'] },
  { code: 'AZ', name: '阿塞拜疆', aliases: ['Azerbaijan'] },
  { code: 'BS', name: '巴哈马', aliases: ['Bahamas'] },
  { code: 'BH', name: '巴林', aliases: ['Bahrain'] },
  { code: 'BD', name: '孟加拉国', aliases: ['孟加拉', 'Bangladesh'] },
  { code: 'BB', name: '巴巴多斯', aliases: ['Barbados'] },
  { code: 'BY', name: '白俄罗斯', aliases: ['Belarus'] },
  { code: 'BE', name: '比利时', aliases: ['Belgium'] },
  { code: 'BZ', name: '伯利兹', aliases: ['Belize'] },
  { code: 'BJ', name: '贝宁', aliases: ['Benin'] },
  { code: 'BT', name: '不丹', aliases: ['Bhutan'] },
  { code: 'BO', name: '玻利维亚', aliases: ['Bolivia'] },
  { code: 'BA', name: '波黑', aliases: ['波斯尼亚和黑塞哥维那', 'Bosnia and Herzegovina'] },
  { code: 'BW', name: '博茨瓦纳', aliases: ['Botswana'] },
  { code: 'BN', name: '文莱', aliases: ['Brunei'] },
  { code: 'BG', name: '保加利亚', aliases: ['Bulgaria'] },
  { code: 'BF', name: '布基纳法索', aliases: ['Burkina Faso'] },
  { code: 'BI', name: '布隆迪', aliases: ['Burundi'] },
  { code: 'CV', name: '佛得角', aliases: ['Cabo Verde', 'Cape Verde'] },
  { code: 'KH', name: '柬埔寨', aliases: ['Cambodia'] },
  { code: 'CM', name: '喀麦隆', aliases: ['Cameroon'] },
  { code: 'CF', name: '中非', aliases: ['Central African Republic'] },
  { code: 'TD', name: '乍得', aliases: ['Chad'] },
  { code: 'CO', name: '哥伦比亚', aliases: ['Colombia'] },
  { code: 'KM', name: '科摩罗', aliases: ['Comoros'] },
  { code: 'CG', name: '刚果（布）', aliases: ['刚果共和国', 'Congo'] },
  { code: 'CD', name: '刚果（金）', aliases: ['刚果民主共和国', 'DR Congo', 'DRC'] },
  { code: 'CR', name: '哥斯达黎加', aliases: ['Costa Rica'] },
  { code: 'CI', name: '科特迪瓦', aliases: ['Ivory Coast', "Cote d'Ivoire"] },
  { code: 'HR', name: '克罗地亚', aliases: ['Croatia'] },
  { code: 'CU', name: '古巴', aliases: ['Cuba'] },
  { code: 'CY', name: '塞浦路斯', aliases: ['Cyprus'] },
  { code: 'CZ', name: '捷克', aliases: ['Czechia', 'Czech Republic'] },
  { code: 'DK', name: '丹麦', aliases: ['Denmark'] },
  { code: 'DJ', name: '吉布提', aliases: ['Djibouti'] },
  { code: 'DM', name: '多米尼克', aliases: ['Dominica'] },
  { code: 'DO', name: '多米尼加', aliases: ['Dominican Republic'] },
  { code: 'EC', name: '厄瓜多尔', aliases: ['Ecuador'] },
  { code: 'SV', name: '萨尔瓦多', aliases: ['El Salvador'] },
  { code: 'GQ', name: '赤道几内亚', aliases: ['Equatorial Guinea'] },
  { code: 'ER', name: '厄立特里亚', aliases: ['Eritrea'] },
  { code: 'EE', name: '爱沙尼亚', aliases: ['Estonia'] },
  { code: 'SZ', name: '斯威士兰', aliases: ['Eswatini', 'Swaziland'] },
  { code: 'ET', name: '埃塞俄比亚', aliases: ['Ethiopia'] },
  { code: 'FJ', name: '斐济', aliases: ['Fiji'] },
  { code: 'FI', name: '芬兰', aliases: ['Finland'] },
  { code: 'GA', name: '加蓬', aliases: ['Gabon'] },
  { code: 'GM', name: '冈比亚', aliases: ['Gambia'] },
  { code: 'GE', name: '格鲁吉亚', aliases: ['Georgia'] },
  { code: 'GH', name: '加纳', aliases: ['Ghana'] },
  { code: 'GR', name: '希腊', aliases: ['Greece'] },
  { code: 'GD', name: '格林纳达', aliases: ['Grenada'] },
  { code: 'GT', name: '危地马拉', aliases: ['Guatemala'] },
  { code: 'GN', name: '几内亚', aliases: ['Guinea'] },
  { code: 'GW', name: '几内亚比绍', aliases: ['Guinea-Bissau'] },
  { code: 'GY', name: '圭亚那', aliases: ['Guyana'] },
  { code: 'HT', name: '海地', aliases: ['Haiti'] },
  { code: 'HN', name: '洪都拉斯', aliases: ['Honduras'] },
  { code: 'HU', name: '匈牙利', aliases: ['Hungary'] },
  { code: 'IS', name: '冰岛', aliases: ['Iceland'] },
  { code: 'IR', name: '伊朗', aliases: ['Iran'] },
  { code: 'IQ', name: '伊拉克', aliases: ['Iraq'] },
  { code: 'IE', name: '爱尔兰', aliases: ['Ireland'] },
  { code: 'IL', name: '以色列', aliases: ['Israel'] },
  { code: 'JM', name: '牙买加', aliases: ['Jamaica'] },
  { code: 'JO', name: '约旦', aliases: ['Jordan'] },
  { code: 'KZ', name: '哈萨克斯坦', aliases: ['Kazakhstan'] },
  { code: 'KI', name: '基里巴斯', aliases: ['Kiribati'] },
  { code: 'KP', name: '朝鲜', aliases: ['North Korea'] },
  { code: 'KW', name: '科威特', aliases: ['Kuwait'] },
  { code: 'KG', name: '吉尔吉斯斯坦', aliases: ['Kyrgyzstan'] },
  { code: 'LA', name: '老挝', aliases: ['Laos'] },
  { code: 'LV', name: '拉脱维亚', aliases: ['Latvia'] },
  { code: 'LB', name: '黎巴嫩', aliases: ['Lebanon'] },
  { code: 'LS', name: '莱索托', aliases: ['Lesotho'] },
  { code: 'LR', name: '利比里亚', aliases: ['Liberia'] },
  { code: 'LY', name: '利比亚', aliases: ['Libya'] },
  { code: 'LI', name: '列支敦士登', aliases: ['Liechtenstein'] },
  { code: 'LT', name: '立陶宛', aliases: ['Lithuania'] },
  { code: 'LU', name: '卢森堡', aliases: ['Luxembourg'] },
  { code: 'MG', name: '马达加斯加', aliases: ['Madagascar'] },
  { code: 'MW', name: '马拉维', aliases: ['Malawi'] },
  { code: 'MV', name: '马尔代夫', aliases: ['Maldives'] },
  { code: 'ML', name: '马里', aliases: ['Mali'] },
  { code: 'MT', name: '马耳他', aliases: ['Malta'] },
  { code: 'MH', name: '马绍尔群岛', aliases: ['Marshall Islands'] },
  { code: 'MR', name: '毛里塔尼亚', aliases: ['Mauritania'] },
  { code: 'MU', name: '毛里求斯', aliases: ['Mauritius'] },
  { code: 'FM', name: '密克罗尼西亚', aliases: ['Micronesia'] },
  { code: 'MD', name: '摩尔多瓦', aliases: ['Moldova'] },
  { code: 'MC', name: '摩纳哥', aliases: ['Monaco'] },
  { code: 'MN', name: '蒙古', aliases: ['Mongolia'] },
  { code: 'ME', name: '黑山', aliases: ['Montenegro'] },
  { code: 'MA', name: '摩洛哥', aliases: ['Morocco'] },
  { code: 'MZ', name: '莫桑比克', aliases: ['Mozambique'] },
  { code: 'MM', name: '缅甸', aliases: ['Myanmar', 'Burma'] },
  { code: 'NA', name: '纳米比亚', aliases: ['Namibia'] },
  { code: 'NR', name: '瑙鲁', aliases: ['Nauru'] },
  { code: 'NP', name: '尼泊尔', aliases: ['Nepal'] },
  { code: 'NL', name: '荷兰', aliases: ['Netherlands', 'Holland'] },
  { code: 'NZ', name: '新西兰', aliases: ['New Zealand'] },
  { code: 'NI', name: '尼加拉瓜', aliases: ['Nicaragua'] },
  { code: 'NE', name: '尼日尔', aliases: ['Niger'] },
  { code: 'MK', name: '北马其顿', aliases: ['North Macedonia'] },
  { code: 'NO', name: '挪威', aliases: ['Norway'] },
  { code: 'OM', name: '阿曼', aliases: ['Oman'] },
  { code: 'PK', name: '巴基斯坦', aliases: ['Pakistan'] },
  { code: 'PW', name: '帕劳', aliases: ['Palau'] },
  { code: 'PS', name: '巴勒斯坦', aliases: ['Palestine'] },
  { code: 'PA', name: '巴拿马', aliases: ['Panama'] },
  { code: 'PG', name: '巴布亚新几内亚', aliases: ['Papua New Guinea'] },
  { code: 'PY', name: '巴拉圭', aliases: ['Paraguay'] },
  { code: 'PE', name: '秘鲁', aliases: ['Peru'] },
  { code: 'PL', name: '波兰', aliases: ['Poland'] },
  { code: 'PT', name: '葡萄牙', aliases: ['Portugal'] },
  { code: 'QA', name: '卡塔尔', aliases: ['Qatar'] },
  { code: 'RO', name: '罗马尼亚', aliases: ['Romania'] },
  { code: 'RW', name: '卢旺达', aliases: ['Rwanda'] },
  { code: 'KN', name: '圣基茨和尼维斯', aliases: ['Saint Kitts and Nevis'] },
  { code: 'LC', name: '圣卢西亚', aliases: ['Saint Lucia'] },
  { code: 'VC', name: '圣文森特和格林纳丁斯', aliases: ['Saint Vincent and the Grenadines'] },
  { code: 'WS', name: '萨摩亚', aliases: ['Samoa'] },
  { code: 'SM', name: '圣马力诺', aliases: ['San Marino'] },
  { code: 'ST', name: '圣多美和普林西比', aliases: ['Sao Tome and Principe'] },
  { code: 'SN', name: '塞内加尔', aliases: ['Senegal'] },
  { code: 'RS', name: '塞尔维亚', aliases: ['Serbia'] },
  { code: 'SC', name: '塞舌尔', aliases: ['Seychelles'] },
  { code: 'SL', name: '塞拉利昂', aliases: ['Sierra Leone'] },
  { code: 'SK', name: '斯洛伐克', aliases: ['Slovakia'] },
  { code: 'SI', name: '斯洛文尼亚', aliases: ['Slovenia'] },
  { code: 'SB', name: '所罗门群岛', aliases: ['Solomon Islands'] },
  { code: 'SO', name: '索马里', aliases: ['Somalia'] },
  { code: 'SS', name: '南苏丹', aliases: ['South Sudan'] },
  { code: 'LK', name: '斯里兰卡', aliases: ['Sri Lanka'] },
  { code: 'SD', name: '苏丹', aliases: ['Sudan'] },
  { code: 'SR', name: '苏里南', aliases: ['Suriname'] },
  { code: 'SE', name: '瑞典', aliases: ['Sweden'] },
  { code: 'CH', name: '瑞士', aliases: ['Switzerland'] },
  { code: 'SY', name: '叙利亚', aliases: ['Syria'] },
  { code: 'TJ', name: '塔吉克斯坦', aliases: ['Tajikistan'] },
  { code: 'TZ', name: '坦桑尼亚', aliases: ['Tanzania'] },
  { code: 'TL', name: '东帝汶', aliases: ['Timor-Leste', 'East Timor'] },
  { code: 'TG', name: '多哥', aliases: ['Togo'] },
  { code: 'TO', name: '汤加', aliases: ['Tonga'] },
  { code: 'TT', name: '特立尼达和多巴哥', aliases: ['Trinidad and Tobago'] },
  { code: 'TN', name: '突尼斯', aliases: ['Tunisia'] },
  { code: 'TM', name: '土库曼斯坦', aliases: ['Turkmenistan'] },
  { code: 'TV', name: '图瓦卢', aliases: ['Tuvalu'] },
  { code: 'UG', name: '乌干达', aliases: ['Uganda'] },
  { code: 'UA', name: '乌克兰', aliases: ['Ukraine'] },
  { code: 'UY', name: '乌拉圭', aliases: ['Uruguay'] },
  { code: 'UZ', name: '乌兹别克斯坦', aliases: ['Uzbekistan'] },
  { code: 'VU', name: '瓦努阿图', aliases: ['Vanuatu'] },
  { code: 'VA', name: '梵蒂冈', aliases: ['Vatican City'] },
  { code: 'VE', name: '委内瑞拉', aliases: ['Venezuela'] },
  { code: 'YE', name: '也门', aliases: ['Yemen'] },
  { code: 'ZM', name: '赞比亚', aliases: ['Zambia'] },
  { code: 'ZW', name: '津巴布韦', aliases: ['Zimbabwe'] },
];

const WORLD_COUNTRY_LOOKUP = (() => {
  const map = new Map();
  WORLD_COUNTRY_ENTRIES.forEach((entry) => {
    map.set(entry.code.toLowerCase(), entry);
    map.set(entry.name.toLowerCase(), entry);
    (entry.aliases || []).forEach((alias) => {
      map.set(String(alias).trim().toLowerCase(), entry);
    });
  });
  return map;
})();

function normalizeCountryKey(countryName) {
  return String(countryName || '').trim().toLowerCase();
}

function sanitizeCountryCode(rawCode, fallback = UNKNOWN_COUNTRY_CODE) {
  const cleaned = String(rawCode || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return cleaned || fallback;
}

function formatCustomerCode(prefix, seq, digits = 4) {
  const safePrefix = sanitizeCountryCode(prefix, UNKNOWN_COUNTRY_CODE);
  const safeDigits = Math.max(2, Math.min(8, Number(digits) || 4));
  const safeSeq = Math.max(1, Number(seq) || 1);
  return `${safePrefix}-${String(safeSeq).padStart(safeDigits, '0')}`;
}

function mergeWorldCountriesIntoRules(baseRules) {
  const safeDigits = Math.max(2, Math.min(8, Number(baseRules?.digits) || 4));
  const safeDefaultCode = normalizeDefaultCountryCode(baseRules?.defaultCode);
  const existingList = Array.isArray(baseRules?.countries) ? baseRules.countries : [];

  const merged = existingList.map((item, idx) => {
    const country = String(item.country || '').trim();
    // 防呆：国家能匹配 ISO 简写时强制用正确简写，纠正历史错前缀（如 GC）。
    const isoEntry = WORLD_COUNTRY_LOOKUP.get(normalizeCountryKey(country));
    return {
      id: item.id || `c_${idx}_${sanitizeCountryCode(item.code, UNKNOWN_COUNTRY_CODE).toLowerCase()}`,
      country,
      code: isoEntry ? isoEntry.code : sanitizeCountryCode(item.code, safeDefaultCode),
      nextSeq: Math.max(1, Number(item.nextSeq) || 1),
    };
  });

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

const DEFAULT_CODE_RULES_CONFIG = mergeWorldCountriesIntoRules({
  digits: 4,
  defaultCode: UNKNOWN_COUNTRY_CODE,
  countries: [],
});

function resolveCountryRule(countryName, codeRulesConfig = DEFAULT_CODE_RULES_CONFIG) {
  const rawName = String(countryName || '').trim();
  const key = normalizeCountryKey(rawName);
  const list = Array.isArray(codeRulesConfig?.countries) ? codeRulesConfig.countries : [];

  const directMatched = list.find((item) => normalizeCountryKey(item.country) === key);
  if (directMatched) {
    // 防呆：ISO 简写优先于规则表里可能写错的前缀。
    const isoEntry = WORLD_COUNTRY_LOOKUP.get(key);
    return {
      matchedRule: directMatched,
      country: directMatched.country,
      code: isoEntry
        ? isoEntry.code
        : sanitizeCountryCode(directMatched.code, normalizeDefaultCountryCode(codeRulesConfig?.defaultCode)),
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

  const fallbackCode = normalizeDefaultCountryCode(codeRulesConfig?.defaultCode);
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
    (Array.isArray(c?.codeAliases) ? c.codeAliases : []).forEach((alias) => {
      const a = String(alias || '').trim().toUpperCase();
      if (a) set.add(a);
    });
  });
  (usedCodesHistory || []).forEach((code) => {
    const val = String(code || '').trim().toUpperCase();
    if (val) set.add(val);
  });
  return set;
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
  'WhatsApp',
  'LinkedIn',
  'Facebook',
  '海关数据',
  '独立站询盘',
  '展会',
  '转介绍',
  '邮箱开发',
];

const FOLLOWUP_METHODS = [
  'Email跟进',
  'WhatsApp跟进',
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
  { id: 'u_admin', name: 'Peter Liu', role: 'ADMIN', email: 'peter@gangchuangmachine.com', region: '', isActive: true },
];

function getCustomerCreatedDateStr(customer) {
  if (!customer) return '';
  const direct = String(customer.createdAt || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(direct)) {
    return direct.slice(0, 10);
  }
  const idMatch = String(customer.id || '').match(/(\d{13})/);
  if (idMatch) {
    const ts = Number(idMatch[1]);
    if (Number.isFinite(ts) && ts > 946684800000 && ts < 4102444800000) {
      const d = new Date(ts);
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }
  }
  if (Array.isArray(customer.followups) && customer.followups.length > 0) {
    const dates = customer.followups
      .map((f) => String(f?.date || '').trim().slice(0, 10))
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s))
      .sort();
    if (dates.length > 0) return dates[0];
  }
  const lastContact = String(customer.lastContact || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(lastContact)) {
    return lastContact.slice(0, 10);
  }
  return '';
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
    case 'S+':
      return 'bg-gradient-to-r from-amber-500 to-rose-600 text-white border-rose-600 shadow-sm';
    case 'S':
      return 'bg-[#146b7d] text-stone-50 border-stone-800';
    case 'A':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'B':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    default:
      return 'bg-stone-100 text-stone-600 border-stone-200';
  }
}

const DEMO_CUSTOMER_IDS = new Set(['cust_101', 'cust_102', 'cust_103', 'cust_104']);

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
  } catch {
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
          teamMembers = parsedMembers.map((m) => {
            const { password: _legacyPassword, ...rest } = m || {};
            return {
            ...rest,
            name:
              String(m.name || '')
                .replace(/\s*\(管理员\)\s*/g, '')
                .replace(/\s*\(业务员\)\s*/g, '')
                .trim() || '未命名成员',
            isActive: m.isActive !== false,
            };
          });
        }
      }

      const rawCustomers = await readPersistentItem(STORAGE_KEYS.CUSTOMERS);
      let hasSavedCustomers = false;
      let customers = [];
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
        customers: [],
        hasSavedCustomers: false,
        teamMembers: INITIAL_TEAM_MEMBERS,
        currentUserId: INITIAL_TEAM_MEMBERS[0].id,
        transferRequests: [],
        scoringDimensions: DEFAULT_SCORING_DIMENSIONS,
        usedCodesHistory: [],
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
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastSyncError, setLastSyncError] = useState('');
  const backupInputRef = useRef(null);
  const isCloudHydratedRef = useRef(false);
  const cloudSyncInFlightRef = useRef(false);
  const customersRef = useRef([]);
  // Phase-0: meta echo guard + persistent customer outbox (see syncUtils.js).
  const metaGuardRef = useRef(new MetaSyncGuard());
  const metaUploadRef = useRef({ timers: {}, inFlight: {}, pending: {}, baseline: {} });
  const outboxRef = useRef((() => {
    try {
      const raw = localStorage.getItem('crm_v2_customer_outbox');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  })());
  const outboxFlushRef = useRef(null);
  const syncErrorToastAtRef = useRef(0);
  const syncFailuresRef = useRef(0);
  const conflictedIdsRef = useRef((() => {
    try { return new Set(JSON.parse(localStorage.getItem('crm_v3_conflicted_ids') || '[]')); }
    catch { return new Set(); }
  })());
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
  const [filterCreatedDate, setFilterCreatedDate] = useState('');
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [selectedCustomerDrawer, setSelectedCustomerDrawer] = useState(null);
  const [transferModalCustomer, setTransferModalCustomer] = useState(null);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  // Phase 1+2: real Supabase Auth session. No session = login page only,
  // no customer data is loaded or rendered.
  const [authSession, setAuthSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [profilesReady, setProfilesReady] = useState(false);
  const syncFromCloudRef = useRef(null);
  const sessionRef = useRef(null);
  // Which phase-1+2 schema pieces exist in the cloud yet. The new frontend
  // is deployed BEFORE the migration SQL runs, so every new table/column is
  // probed and the legacy path is used until the SQL has been applied.
  const schemaRef = useRef({ profiles: false, transfers: false, customerVersion: false, metaVersion: false });
  const tombstonesRef = useRef((() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('crm_v3_hard_deleted_ids') || '[]');
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch { return new Set(); }
  })());
  const [isScoringConfigModalOpen, setIsScoringConfigModalOpen] = useState(false);
  const [isCodeRulesModalOpen, setIsCodeRulesModalOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [mergeSourceCustomer, setMergeSourceCustomer] = useState(null);
  const [lastAutoBackupAt, setLastAutoBackupAt] = useState('');
  const autoBackupAttemptRef = useRef(0);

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
    } catch {
      return { enabled: false, url: '', key: '' };
    }
  }, []);

  const supabaseClient = useMemo(() => {
    if (!supabaseConfig.enabled) return null;
    return createClient(supabaseConfig.url, supabaseConfig.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }, [supabaseConfig.enabled, supabaseConfig.url, supabaseConfig.key]);

  const clearLocalCaches = () => {
    outboxRef.current = {};
    try {
      Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem('crm_v2_customer_outbox');
      localStorage.removeItem('crm_v2_verified_auth');
      localStorage.removeItem('crm_v2_deleted_customer_ids');
    } catch { /* ignore */ }
    writePersistentItem(STORAGE_KEYS.CUSTOMERS, []).catch(() => {});
    writePersistentItem(STORAGE_KEYS.TEAM_MEMBERS, []).catch(() => {});
    writePersistentItem(STORAGE_KEYS.TRANSFER_REQUESTS, []).catch(() => {});
    setCustomers([]);
    setTransferRequests([]);
    setPendingSyncCount(0);
  };

  useEffect(() => {
    if (!supabaseClient) { setAuthLoading(false); return; }
    let mounted = true;
    supabaseClient.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      sessionRef.current = data.session || null;
      setAuthSession(data.session || null);
      setAuthLoading(false);
    }).catch(() => { if (mounted) setAuthLoading(false); });
    const { data: listener } = supabaseClient.auth.onAuthStateChange((_event, session) => {
      sessionRef.current = session || null;
      setAuthSession(session || null);
      setAuthLoading(false);
      if (!session) {
        try { localStorage.removeItem('crm_v3_cache_owner'); } catch { /* ignore */ }
      }
    });
    return () => { mounted = false; listener?.subscription?.unsubscribe(); };
  }, [supabaseClient]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!supabaseClient) { setLoginError('系统未配置 Supabase，无法登录，请联系管理员检查部署环境变量。'); return; }
    const identifier = normalizeLoginIdentifier(loginEmail);
    if (identifier.type === 'invalid') {
      setLoginError('请输入正确的 11 位手机号。');
      return;
    }
    setLoginBusy(true); setLoginError('');
    const { error } = await supabaseClient.auth.signInWithPassword({
      email: identifier.authEmail, password: loginPassword,
    });
    setLoginBusy(false);
    if (error) {
      setLoginError('登录失败：手机号或密码不正确，或账号已被停用。如忘记密码，请联系管理员在 Supabase 后台重置。');
    } else {
      setLoginPassword('');
    }
  };

  const handleLogout = async () => {
    if (Object.keys(outboxRef.current).length > 0) {
      const ok = window.confirm('还有客户数据未同步到云端，退出登录将清除本机缓存，未同步数据会丢失。确定退出吗？');
      if (!ok) return;
    }
    clearLocalCaches();
    try { localStorage.removeItem('crm_v3_cache_owner'); } catch { /* ignore */ }
    if (supabaseClient) await supabaseClient.auth.signOut();
    sessionRef.current = null;
    setAuthSession(null);
    setIsAccountModalOpen(false);
  };

  const notifySyncError = (message) => {
    const now = Date.now();
    if (now - syncErrorToastAtRef.current < 60000) return;
    syncErrorToastAtRef.current = now;
    showToast(message, 'error');
  };

  const refreshSessionOnce = async () => {
    if (!supabaseClient) return false;
    try {
      const { data, error } = await supabaseClient.auth.refreshSession();
      if (error || !data?.session) return false;
      sessionRef.current = data.session;
      setAuthSession(data.session);
      return true;
    } catch { return false; }
  };

  const supabaseRestRequest = async (path, opts = {}, retried = false) => {
    // Proactively refresh a token expiring within 60s (background tabs
    // throttle supabase-js auto-refresh timers, causing JWT expired).
    const exp = sessionRef.current?.expires_at;
    if (!retried && exp && exp * 1000 - Date.now() < 60000) await refreshSessionOnce();
    try {
      return await supabaseRestRequestInner(path, opts);
    } catch (err) {
      if (!retried && isAuthExpiredError(err) && await refreshSessionOnce()) {
        return supabaseRestRequest(path, opts, true);
      }
      throw err;
    }
  };

  const supabaseRestRequestInner = async (path, { method = 'GET', body = null, params = '', prefer = null } = {}) => {
    if (!supabaseConfig.enabled) {
      throw new Error('未配置 Supabase 环境变量');
    }
    const endpoint = `${supabaseConfig.url}/rest/v1/${path}${params ? `?${params}` : ''}`;
    const accessToken = sessionRef.current?.access_token;
    if (!accessToken) throw new Error('未登录或会话已过期，请重新登录');
    const headers = {
      apikey: supabaseConfig.key,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    };
    if (prefer) {
      headers.Prefer = prefer;
    } else if (method === 'POST') {
      headers.Prefer = 'resolution=merge-duplicates,return=minimal';
    } else if (method !== 'GET') {
      headers.Prefer = 'return=minimal';
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 20000) : null;
    let response;
    try {
      response = await fetch(endpoint, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
        signal: controller ? controller.signal : undefined,
      });
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Supabase 请求失败 (${response.status})：${errText || response.statusText}`);
    }

    if (response.status === 204) return null;
    const text = await response.text().catch(() => '');
    if (!text) return null;
    try { return JSON.parse(text); } catch { return null; }
  };

  // PostgREST caps each response (usually 1000 rows): page until a short page.
  const fetchAllCloudCustomers = () =>
    fetchAllPages((limit, offset) =>
      supabaseRestRequest('customers', {
        method: 'GET',
        params: `select=*&order=updated_at.desc&limit=${limit}&offset=${offset}`,
      })
    );

  const buildCloudCustomerRow = (customerObj) => {
    const nowIso = customerObj.updatedAt || new Date().toISOString();
    const normalized = customerObj.updatedAt ? customerObj : { ...customerObj, updatedAt: nowIso };
    return {
      id: normalized.id,
      customer_code: normalized.customerCode || '',
      company_name: normalized.companyName || '',
      contact_name: normalized.contactName || '',
      owner_id: /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(normalized.ownerId || '')
        ? normalized.ownerId
        : (sessionRef.current?.user?.id || normalized.ownerId || ''),
      owner_name: normalized.ownerName || '',
      stage: normalized.stage || '',
      tier: normalized.tier || '',
      score: Number(normalized.score) || 0,
      next_followup: normalized.nextFollowup || '',
      payload: normalized,
      updated_at: nowIso,
    };
  };

  const persistOutbox = () => {
    setPendingSyncCount(Object.keys(outboxRef.current).length);
    try {
      localStorage.setItem('crm_v2_customer_outbox', JSON.stringify(outboxRef.current));
    } catch (err) {
      console.warn('保存待同步队列失败：', err);
    }
  };

  // Discard queued edits the cloud has already superseded, so stale local
  // copies neither display over nor overwrite newer cloud records.
  const pruneStaleOutbox = (cloudRows) => {
    const { outbox, droppedStale, droppedSynced } = pruneOutboxAgainstCloud(outboxRef.current, cloudRows);
    if (droppedStale.length === 0 && droppedSynced.length === 0) return 0;
    outboxRef.current = outbox;
    persistOutbox();
    if (droppedStale.length > 0) {
      showToast(`有 ${droppedStale.length} 条本机旧编辑已被云端更新版本取代，已丢弃并刷新为云端最新版`, 'warning');
    }
    return droppedStale.length;
  };

  // Every customer write goes through the persistent outbox first, stamped
  // with a fresh updatedAt. Entries leave the outbox only after the cloud
  // confirms, so a failed/offline write is retried instead of being wiped
  // by the next 15s sync.
  const enqueueOutbox = (customerList) => {
    const stamped = (Array.isArray(customerList) ? customerList : [])
      .filter((c) => c && c.id)
      .map((c) => ({ ...c, updatedAt: new Date().toISOString() }));
    stamped.forEach((customer) => {
      outboxRef.current[customer.id] = {
        customer,
        queuedAt: new Date().toISOString(),
        attempts: outboxRef.current[customer.id]?.attempts || 0,
      };
    });
    if (stamped.length > 0) persistOutbox();
    return stamped;
  };

  const flushOutbox = async () => {
    if (!supabaseConfig.enabled) return { ok: true, failed: 0, localOnly: true };
    if (!sessionRef.current?.access_token) return { ok: false, failed: Object.keys(outboxRef.current).length };
    if (outboxFlushRef.current) return outboxFlushRef.current;
    const run = (async () => {
      const entries = Object.values(outboxRef.current).filter(
        (e) => !tombstonesRef.current.has(e.customer.id)
      );
      if (entries.length === 0) return { ok: true, failed: 0 };
      setCloudSyncStatus('SYNCING');
      let failed = 0;
      let conflicts = 0;
      const applyServerRow = (entry, row) => {
        if (!row) return;
        setCustomers((prev) => prev.map((c) => (c.id === entry.customer.id
          ? { ...c, version: row.version ?? c.version, updatedAt: row.updated_at || c.updatedAt }
          : c)));
      };
      const dropEntry = (entry) => {
        const current = outboxRef.current[entry.customer.id];
        if (current && current.customer.updatedAt === entry.customer.updatedAt) {
          delete outboxRef.current[entry.customer.id];
        }
      };
      const dropConflict = (entry) => {
        // Cloud already superseded this edit: discard for good and never
        // let local-cache recovery re-enqueue it (the 4-conflict loop).
        delete outboxRef.current[entry.customer.id];
        conflictedIdsRef.current.add(entry.customer.id);
        try { localStorage.setItem('crm_v3_conflicted_ids', JSON.stringify([...conflictedIdsRef.current].slice(-200))); } catch { /* ignore */ }
        persistOutbox();
      };
      if (!schemaRef.current.customerVersion) {
        // Legacy schema: batch upsert only brand-new records. Versioned
        // records must never be blindly upserted -- a failed schema probe
        // would otherwise let stale local copies overwrite the cloud.
        const versioned = entries.filter((e) => Number(e.customer.version) >= 1);
        failed += versioned.length;
        versioned.forEach((entry) => {
          const cur = outboxRef.current[entry.customer.id];
          if (cur) cur.attempts = (cur.attempts || 0) + 1;
        });
        for (const chunk of chunkArray(entries.filter((e) => !(Number(e.customer.version) >= 1)), 100)) {
          try {
            await supabaseRestRequest('customers', {
              method: 'POST', params: 'on_conflict=id',
              body: chunk.map((entry) => buildCloudCustomerRow(entry.customer)),
            });
            chunk.forEach(dropEntry);
          } catch (err) {
            failed += chunk.length;
            chunk.forEach((entry) => {
              const cur = outboxRef.current[entry.customer.id];
              if (cur) cur.attempts = (cur.attempts || 0) + 1;
            });
            console.warn('客户同步失败，已保留待重试：', err); setLastSyncError(String(err?.message || err));
          }
          persistOutbox();
        }
      } else {
        // Renumber pre-pass: customer_code has a full-table unique index
        // (recycle bin included), so shifting codes one by one collides
        // with the next record / a trashed row still holding the number,
        // and every write 409s forever. Free trashed holders and move
        // code-changing records to temp codes first, then write finals.
        try {
          const codeRows = await supabaseRestRequest('customers', {
            method: 'GET',
            params: 'select=id,customer_code,version,deleted_at:payload->>deletedAt',
          });
          if (Array.isArray(codeRows)) {
            const byId = new Map(codeRows.map((r) => [r.id, r]));
            const byCode = new Map(codeRows.map((r) => [String(r.customer_code || '').toUpperCase(), r]));
            const entryIds = new Set(entries.map((e) => e.customer.id));
            for (const entry of entries) {
              const target = String(entry.customer.customerCode || '').toUpperCase();
              const holder = target ? byCode.get(target) : null;
              if (holder && holder.id !== entry.customer.id && holder.deleted_at && !entryIds.has(holder.id)) {
                await supabaseRestRequest('customers', {
                  method: 'PATCH',
                  params: `id=eq.${encodeURIComponent(holder.id)}&version=eq.${Number(holder.version)}`,
                  body: { customer_code: freedTrashCode(holder.customer_code, holder.id) },
                  prefer: 'return=minimal',
                }).catch((e) => console.warn('释放回收站编号失败：', e));
              }
            }
            for (const entry of entries) {
              const cloud = byId.get(entry.customer.id);
              if (!cloud || Number(entry.customer.version) < 1) continue;
              if (String(cloud.customer_code || '').toUpperCase() ===
                  String(entry.customer.customerCode || '').toUpperCase()) continue;
              const tmp = tempCodeFor(entry.customer.id);
              const rows = await supabaseRestRequest('customers', {
                method: 'PATCH',
                params: `id=eq.${encodeURIComponent(entry.customer.id)}&version=eq.${Number(entry.customer.version)}`,
                body: { customer_code: tmp },
                prefer: 'return=representation',
              });
              if (Array.isArray(rows) && rows[0]) {
                entry.customer = { ...entry.customer, version: rows[0].version };
                const cur = outboxRef.current[entry.customer.id];
                if (cur) cur.customer = { ...cur.customer, version: rows[0].version };
              }
            }
            persistOutbox();
          }
        } catch (err) {
          console.warn('编号顺延预处理失败：', err);
          setLastSyncError(String(err?.message || err));
        }
        // Phase 1+2: per-record optimistic-lock writes. A version mismatch
        // never silently overwrites: the entry is dropped, the user is told,
        // and the next sync pulls the cloud version.
        for (const entry of entries) {
          const customer = entry.customer;
          try {
            let rows;
            if (Number(customer.version) >= 1) {
              rows = await supabaseRestRequest('customers', {
                method: 'PATCH',
                params: `id=eq.${encodeURIComponent(customer.id)}&version=eq.${Number(customer.version)}`,
                body: buildCloudCustomerRow(customer),
                prefer: 'return=representation',
              });
              if (classifyVersionedWrite(rows) === 'conflict') {
                conflicts += 1; dropConflict(entry); continue;
              }
            } else {
              try {
                rows = await supabaseRestRequest('customers', {
                  method: 'POST', body: [buildCloudCustomerRow(customer)],
                  prefer: 'return=representation',
                });
              } catch (insertErr) {
                // Row already exists (recovered local record): fetch its
                // version and retry as a versioned update once.
                const existing = await supabaseRestRequest('customers', {
                  method: 'GET',
                  params: `select=id,version,updated_at&id=eq.${encodeURIComponent(customer.id)}`,
                }).catch(() => null);
                if (!Array.isArray(existing) || existing.length === 0) throw insertErr;
                if (Number(existing[0].version) > (Number(customer.version) || 0)) {
                  conflicts += 1; dropConflict(entry); continue;
                }
                rows = await supabaseRestRequest('customers', {
                  method: 'PATCH',
                  params: `id=eq.${encodeURIComponent(customer.id)}&version=eq.${Number(existing[0].version)}`,
                  body: buildCloudCustomerRow(customer),
                  prefer: 'return=representation',
                });
                if (classifyVersionedWrite(rows) === 'conflict') {
                  conflicts += 1; dropConflict(entry); continue;
                }
              }
            }
            applyServerRow(entry, Array.isArray(rows) ? rows[0] : null);
            dropEntry(entry);
          } catch (err) {
            failed += 1;
            const cur = outboxRef.current[customer.id];
            if (cur) cur.attempts = (cur.attempts || 0) + 1;
            console.warn('客户同步失败，已保留待重试：', err); setLastSyncError(String(err?.message || err));
          }
          persistOutbox();
        }
      }
      if (conflicts > 0) {
        showToast(`有 ${conflicts} 条客户已被其他人修改，你的旧版本未覆盖云端，已刷新为云端最新版，请核对后重新编辑`, 'warning');
        setTimeout(() => syncFromCloudRef.current?.(false), 300);
      }
      if (failed > 0) {
        syncFailuresRef.current += 1;
        setCloudSyncStatus('ERROR');
        notifySyncError(`有 ${Object.keys(outboxRef.current).length} 条客户数据未能同步到云端，已保存在本机并将自动重试，请勿清除浏览器数据`);
      } else {
        setCloudSyncStatus('SYNCED');
        setLastSyncError('');
      }
      return { ok: failed === 0 && conflicts === 0, failed, conflicts };
    })();
    outboxFlushRef.current = run;
    try { return await run; } finally { outboxFlushRef.current = null; }
  };

  const upsertCustomersBatchToCloud = async (customerList) => {
    const valid = (Array.isArray(customerList) ? customerList : []).filter((c) => c && c.id);
    if (!supabaseConfig.enabled || valid.length === 0) {
      return { ok: true, failed: 0, localOnly: !supabaseConfig.enabled };
    }
    const stamped = enqueueOutbox(valid);
    await flushOutbox();
    const failed = stamped.filter((c) => outboxRef.current[c.id]).length;
    return { ok: failed === 0, failed };
  };

  const upsertCustomerToCloud = async (customerObj) => {
    if (!customerObj?.id) return { ok: false, failed: 1 };
    return upsertCustomersBatchToCloud([customerObj]);
  };


  // Merge instead of replace: dirty (outbox) records and newer local edits
  // survive the cloud snapshot. Local-only records that predate the outbox
  // (created by an older version whose write failed) are recovered into the
  // outbox instead of being silently dropped; bundled demo rows are not.
  const mergeCustomersWithCloud = (localList, cloudRows) => {
    const cloudIds = new Set(
      (Array.isArray(cloudRows) ? cloudRows : [])
        .map((row) => row?.payload?.id || row?.id)
        .filter(Boolean)
    );
    const recoverable = (Array.isArray(localList) ? localList : []).filter(
      (c) => c && c.id && !cloudIds.has(c.id) && !DEMO_CUSTOMER_IDS.has(c.id) && !outboxRef.current[c.id] && !tombstonesRef.current.has(c.id) && !conflictedIdsRef.current.has(c.id)
    );
    if (recoverable.length > 0 && supabaseConfig.enabled) {
      enqueueOutbox(recoverable);
    }
    return mergeCustomers(localList, cloudRows, new Set(Object.keys(outboxRef.current)), tombstonesRef.current);
  };

  const upsertMetaToCloud = async (metaKey, payloadObj, options = {}) => {
    const silent = Boolean(options.silent);
    if (!supabaseConfig.enabled || !metaKey) return false;
    try {
      const knownVersion = metaGuardRef.current.versionOf(metaKey);
      if (schemaRef.current.metaVersion && knownVersion !== null) {
        const rows = await supabaseRestRequest('crm_meta', {
          method: 'PATCH',
          params: `meta_key=eq.${encodeURIComponent(metaKey)}&version=eq.${knownVersion}`,
          body: { payload: payloadObj, updated_at: new Date().toISOString() },
          prefer: 'return=representation',
        });
        if (classifyVersionedWrite(rows) === 'conflict') {
          metaGuardRef.current.markDirty(metaKey);
          if (!silent) {
            showToast('配置已被其他人修改，你的旧版本未覆盖云端，正在刷新最新配置', 'warning');
            setTimeout(() => syncFromCloudRef.current?.(false), 300);
          }
          return false;
        }
        metaGuardRef.current.markUploaded(metaKey, payloadObj, rows[0]?.version);
        return true;
      }
      const rows = await supabaseRestRequest('crm_meta', {
        method: 'POST', params: 'on_conflict=meta_key',
        body: [{ meta_key: metaKey, payload: payloadObj, updated_at: new Date().toISOString() }],
        prefer: 'resolution=merge-duplicates,return=representation',
      });
      metaGuardRef.current.markUploaded(metaKey, payloadObj, Array.isArray(rows) ? rows[0]?.version : undefined);
      return true;
    } catch (err) {
      metaGuardRef.current.markDirty(metaKey);
      console.warn(`同步配置 ${metaKey} 到 Supabase 失败：`, err);
      if (!silent) {
        setCloudSyncStatus('ERROR');
        notifySyncError('配置未能同步到云端，已保留本机修改并将自动重试');
      }
      return false;
    }
  };

  // Probe which phase-1+2 schema pieces exist; tolerant of the legacy schema
  // so the new frontend works before the migration SQL is applied.
  const probeSchema = async () => {
    const check = async (path) => {
      try { await supabaseRestRequest(path, { method: 'GET', params: 'select=id&limit=1' }); return true; }
      catch { return false; }
    };
    const checkCol = async (table, col) => {
      try { await supabaseRestRequest(table, { method: 'GET', params: `select=${col}&limit=1` }); return true; }
      catch { return false; }
    };
    const [profiles, transfers, customerVersion, metaVersion] = await Promise.all([
      check('profiles'), check('transfer_requests'),
      checkCol('customers', 'version'), checkCol('crm_meta', 'version'),
    ]);
    schemaRef.current = { profiles, transfers, customerVersion, metaVersion };
    setProfilesReady(profiles);
    return schemaRef.current;
  };

  const fetchProfiles = async () => {
    if (!schemaRef.current.profiles) return null;
    const rows = await supabaseRestRequest('profiles', {
      method: 'GET', params: 'select=*&order=created_at.asc',
    });
    const members = (Array.isArray(rows) ? rows : []).map(profileToMember).filter(Boolean);
    if (members.length > 0) {
      setTeamMembers(members);
      LocalStoreAdapter.saveTeamMembers(members);
    }
    return members;
  };

  const fetchTransferRequests = async () => {
    if (!schemaRef.current.transfers) return null;
    const rows = await supabaseRestRequest('transfer_requests', {
      method: 'GET', params: 'select=*&order=created_at.desc',
    });
    const list = (Array.isArray(rows) ? rows : []).map((row) => ({
      ...(row.payload || {}),
      id: row.id,
      customerId: row.customer_id || row.payload?.customerId,
      status: row.status || row.payload?.status || 'PENDING',
      version: row.version,
    }));
    setTransferRequests(list);
    LocalStoreAdapter.saveTransferRequests(list);
    return list;
  };

  const persistTransferRequest = async (req) => {
    if (!schemaRef.current.transfers) return true; // legacy: meta package effect handles it
    const uuidOrNull = (v) => (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(v || '') ? v : null);
    try {
      await supabaseRestRequest('transfer_requests', {
        method: 'POST', params: 'on_conflict=id',
        body: [{
          id: req.id,
          customer_id: req.customerId,
          from_owner_id: uuidOrNull(req.fromOwnerId),
          to_owner_id: uuidOrNull(req.toOwnerId),
          requested_by: sessionRef.current?.user?.id || null,
          status: req.status,
          payload: req,
          updated_at: new Date().toISOString(),
        }],
        prefer: 'resolution=merge-duplicates,return=minimal',
      });
      return true;
    } catch (err) {
      console.warn('同步归属转移申请失败：', err);
      showToast('归属转移申请未能同步到云端，请检查网络后刷新重试', 'error');
      return false;
    }
  };

  // Debounced, serialized meta upload. Values equal to the last cloud
  // snapshot (i.e. just pulled from cloud) are never uploaded back: this is
  // what kills the sync echo that overwrote teammates' member changes.
  const scheduleMetaUpload = (metaKey, value, options = {}) => {
    if (!supabaseConfig.enabled || !isCloudHydratedRef.current) return;
    const state = metaUploadRef.current;
    if (!state.silent) state.silent = {};
    if (!state.callbacks) state.callbacks = {};
    if (options.silent) state.silent[metaKey] = true;
    if (options.onUploaded) state.callbacks[metaKey] = options.onUploaded;
    if (!metaGuardRef.current.hasSnapshot(metaKey)) {
      // No cloud snapshot seen yet (init failed or key absent in cloud):
      // never upload the local package blindly -- it may be stale cache or
      // bundled demo data. Remember the baseline; only a later change from
      // that baseline counts as a genuine local edit, uploaded once a cloud
      // snapshot is known (see applyCloudMeta / sync seeding).
      if (!(metaKey in state.baseline)) {
        state.baseline[metaKey] = value;
        return;
      }
      if (serializeMeta(value) === serializeMeta(state.baseline[metaKey])) {
        metaGuardRef.current.clearDirty(metaKey);
        delete state.pending[metaKey];
        return;
      }
      state.pending[metaKey] = value;
      metaGuardRef.current.markDirty(metaKey);
      return;
    }
    state.pending[metaKey] = value;
    if (!metaGuardRef.current.shouldUpload(metaKey, value)) {
      metaGuardRef.current.clearDirty(metaKey);
      delete state.pending[metaKey];
      return;
    }
    metaGuardRef.current.markDirty(metaKey);
    if (state.timers[metaKey]) clearTimeout(state.timers[metaKey]);
    state.timers[metaKey] = setTimeout(async () => {
      delete state.timers[metaKey];
      if (state.inFlight[metaKey]) {
        scheduleMetaUpload(metaKey, state.pending[metaKey], {
          silent: Boolean(state.silent?.[metaKey]),
        });
        return;
      }
      const payload = state.pending[metaKey];
      if (payload === undefined || !metaGuardRef.current.shouldUpload(metaKey, payload)) return;
      state.inFlight[metaKey] = true;
      try {
        const uploaded = await upsertMetaToCloud(metaKey, payload, {
          silent: Boolean(state.silent?.[metaKey]),
        });
        if (uploaded && state.callbacks?.[metaKey]) {
          const callback = state.callbacks[metaKey];
          delete state.callbacks[metaKey];
          callback(payload);
        }
      } finally {
        state.inFlight[metaKey] = false;
      }
      const latest = state.pending[metaKey];
      if (latest !== undefined && metaGuardRef.current.shouldUpload(metaKey, latest)) {
        scheduleMetaUpload(metaKey, latest, {
          silent: Boolean(state.silent?.[metaKey]),
        });
      } else {
        delete state.pending[metaKey];
      }
    }, 500);
  };

  // Apply a cloud meta value unless this browser has an unsynced local edit
  // for the same key; in that case keep local and retry the upload.
  const applyCloudMeta = (metaKey, value, setter, saveLocal, version) => {
    if (metaGuardRef.current.isDirty(metaKey)) {
      // Record the cloud snapshot first so the pending local edit can now
      // be uploaded against a known baseline instead of blindly.
      metaGuardRef.current.markCloud(metaKey, value, version);
      const pending = metaUploadRef.current.pending[metaKey];
      if (pending !== undefined) scheduleMetaUpload(metaKey, pending);
      return false;
    }
    metaGuardRef.current.markCloud(metaKey, value, version);
    setter(value);
    if (saveLocal) saveLocal(value);
    return true;
  };

  // Record the cloud auto-backup snapshot (or its absence) so the daily
  // backup effect can decide whether today's snapshot still needs writing.
  // Absent key: seed a null snapshot, otherwise scheduleMetaUpload would
  // treat the first backup as an unbased local package and never upload it.
  const noteAutoBackupMeta = (metaMap, metaVersions, seedAbsent = false) => {
    if (metaGuardRef.current.isDirty('auto_backup_latest')) return;
    if ('auto_backup_latest' in metaMap) {
      const existing = metaMap.auto_backup_latest;
      metaGuardRef.current.markCloud(
        'auto_backup_latest',
        existing,
        metaVersions.auto_backup_latest
      );
      if (existing?.exportedAt) setLastAutoBackupAt(existing.exportedAt);
    } else if (seedAbsent && !metaGuardRef.current.hasSnapshot('auto_backup_latest')) {
      metaGuardRef.current.markCloud('auto_backup_latest', null);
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
    script.integrity = 'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT';
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onload = () => setXlsxReady(true);
    script.onerror = () => setXlsxReady(false);
    document.head.appendChild(script);
  }, []);

  const authUserId = authSession?.user?.id || '';
  useEffect(() => {
    if (authLoading) return;
    if (!authUserId) { setLoadingData(false); return; }
    // A different account on this browser must not see the previous cache.
    try {
      const cacheOwner = localStorage.getItem('crm_v3_cache_owner');
      if (cacheOwner && cacheOwner !== authUserId) clearLocalCaches();
      localStorage.setItem('crm_v3_cache_owner', authUserId);
      localStorage.removeItem('crm_v2_verified_auth');
    } catch { /* ignore */ }
    setLoadingData(true);
    let mounted = true;
    Promise.all([
      LocalStoreAdapter.loadInitialData(),
      LocalStoreAdapter.loadCodeRules(),
      readPersistentItem(STORAGE_KEYS.FOLLOWUP_METHODS),
    ]).then(async ([data, loadedCodeRules, rawFollowupMethods]) => {
      if (!mounted) return;
      // When cloud sync is configured, do not display bundled demo customers
      // as if they were real records if this browser has no saved customer cache.
      // Unsynced outbox records must be visible immediately after a reload.
      const outboxCustomers = Object.values(outboxRef.current).map((entry) => entry.customer);
      const localCustomerMap = new Map(
        (supabaseConfig.enabled && !data.hasSavedCustomers ? [] : data.customers).map((c) => [c.id, c])
      );
      outboxCustomers.forEach((c) => localCustomerMap.set(c.id, c));
      const localCustomers = Array.from(localCustomerMap.values());
      setCustomers(localCustomers);
      setPendingSyncCount(outboxCustomers.length);
      setTeamMembers(data.teamMembers);
      setCurrentUserId(authUserId);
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
            const merged = mergeFollowupMethods(FOLLOWUP_METHODS, parsedMethods);
            setFollowupMethods(merged);
          }
        } catch (err) {
          console.warn('读取自定义跟进方式失败：', err);
        }
      }
      if (supabaseConfig.enabled) {
        setCloudSyncStatus('SYNCING');
        cloudSyncInFlightRef.current = true;
        try {
          await probeSchema();
          const [cloudCustomers, cloudMeta] = await Promise.all([
            fetchAllCloudCustomers(),
            supabaseRestRequest('crm_meta', {
              method: 'GET',
              params: 'select=*',
            }),
          ]);
          await fetchProfiles().catch((e) => console.warn('读取成员资料失败：', e));
          await fetchTransferRequests().catch((e) => console.warn('读取转移申请失败：', e));

          if (!mounted) return;

          const metaMap = {};
          const metaVersions = {};
          (Array.isArray(cloudMeta) ? cloudMeta : []).forEach((row) => {
            if (row?.meta_key) { metaMap[row.meta_key] = row.payload; metaVersions[row.meta_key] = row.version; }
          });

          pruneStaleOutbox(cloudCustomers);
          const cloudCustomerList = mergeCustomersWithCloud(localCustomers, cloudCustomers);
          if (cloudCustomerList.length > 0) {
            setCustomers(cloudCustomerList);
            LocalStoreAdapter.saveCustomers(cloudCustomerList);
          } else if (data.hasSavedCustomers && localCustomers.length > 0) {
            // An unexpectedly empty cloud table must not silently erase the local
            // cache. Stop customer hydration and require a deliberate recovery.
            throw new Error('Supabase 客户表返回空数据，但本地存在客户缓存；为防止误覆盖，已暂停同步。');
          } else {
            setCustomers([]);
            LocalStoreAdapter.saveCustomers([]);
          }
          // Upload anything recovered into the outbox during the merge.
          if (Object.keys(outboxRef.current).length > 0) flushOutbox();

          // applyCloudMeta records the cloud snapshot so the upload effects
          // below do not echo these values straight back to the cloud.
          // Seeding only happens when the cloud has no value yet, and never
          // with the bundled demo member list.
          if (Array.isArray(metaMap.scoring_dimensions) && metaMap.scoring_dimensions.length > 0) {
            applyCloudMeta('scoring_dimensions', metaMap.scoring_dimensions, setScoringDimensions, (v) =>
              LocalStoreAdapter.saveScoringConfig(v), metaVersions.scoring_dimensions
            );
          } else {
            await upsertMetaToCloud('scoring_dimensions', data.scoringDimensions);
          }

          if (metaMap.code_rules && Array.isArray(metaMap.code_rules.countries)) {
            applyCloudMeta(
              'code_rules',
              mergeWorldCountriesIntoRules(metaMap.code_rules),
              setCodeRules,
              (v) => LocalStoreAdapter.saveCodeRules(v), metaVersions.code_rules
            );
          } else {
            await upsertMetaToCloud('code_rules', loadedCodeRules);
          }

          if (Array.isArray(metaMap.used_codes_history)) {
            applyCloudMeta('used_codes_history', metaMap.used_codes_history, setUsedCodesHistory, (v) =>
              LocalStoreAdapter.saveUsedCodesHistory(v), metaVersions.used_codes_history
            );
          } else if (Array.isArray(data.usedCodesHistory)) {
            await upsertMetaToCloud('used_codes_history', data.usedCodesHistory);
          }

          if (metaMap.custom_fields_config) {
            applyCloudMeta('custom_fields_config', metaMap.custom_fields_config, setCustomFieldsConfig, (v) =>
              LocalStoreAdapter.saveCustomFieldsConfig(v), metaVersions.custom_fields_config
            );
          } else if (data.customFieldsConfig) {
            await upsertMetaToCloud('custom_fields_config', data.customFieldsConfig);
          }

          if (Array.isArray(metaMap.followup_methods) && metaMap.followup_methods.length > 0) {
            applyCloudMeta(
              'followup_methods',
              mergeFollowupMethods(FOLLOWUP_METHODS, metaMap.followup_methods),
              setFollowupMethods, null, metaVersions.followup_methods
            );
          }

          noteAutoBackupMeta(metaMap, metaVersions, true);

          isCloudHydratedRef.current = true;
          setCloudSyncStatus(syncStatusFor({ failed: false, pending: Object.keys(outboxRef.current).length }));
        } catch (err) {
          console.warn('初始化同步 Supabase 失败，已保留本地数据并暂停覆盖：', err);
          setCloudSyncStatus('ERROR');
          notifySyncError('云端同步失败：当前显示的是本机缓存数据，修改会保存在本机并在联网后自动重试');
          // Allow local edits to queue for upload once the cloud is back.
          isCloudHydratedRef.current = true;
        } finally {
          cloudSyncInFlightRef.current = false;
        }
      } else {
        isCloudHydratedRef.current = true;
        setCloudSyncStatus('LOCAL_ONLY');
      }
      setLoadingData(false);
    });
    return () => {
      mounted = false;
    };
  }, [supabaseConfig.enabled, authUserId, authLoading]);

  const syncFromCloud = async (showNotice = false) => {
    if (!supabaseConfig.enabled || cloudSyncInFlightRef.current) return;
    cloudSyncInFlightRef.current = true;
    try {
      setCloudSyncStatus('SYNCING');
      // Pull cloud first and prune superseded queued edits; flushing stale
      // entries first is what let old local copies fight the cloud.
      if (!schemaRef.current.profiles || !schemaRef.current.customerVersion) await probeSchema();
      const [cloudCustomers, cloudMeta] = await Promise.all([
        fetchAllCloudCustomers(),
        supabaseRestRequest('crm_meta', {
          method: 'GET',
          // The daily auto-backup snapshot is large; only the initial load
          // fetches it, the 15s polling sync skips it.
          params: 'select=*&meta_key=neq.auto_backup_latest',
        }),
      ]);
      await fetchProfiles().catch(() => {});
      await fetchTransferRequests().catch(() => {});

      pruneStaleOutbox(cloudCustomers);
      const cloudCustomerList = mergeCustomersWithCloud(customersRef.current, cloudCustomers);
      if (cloudCustomerList.length === 0 && customersRef.current.length > 0) {
        throw new Error('Supabase 客户表返回空数据，但本地存在客户；为防止误清空，已暂停同步。');
      }

      const metaMap = {};
      const metaVersions = {};
      (Array.isArray(cloudMeta) ? cloudMeta : []).forEach((row) => {
        if (row?.meta_key) { metaMap[row.meta_key] = row.payload; metaVersions[row.meta_key] = row.version; }
      });

      setCustomers(cloudCustomerList);
      LocalStoreAdapter.saveCustomers(cloudCustomerList);
      if (Array.isArray(metaMap.scoring_dimensions) && metaMap.scoring_dimensions.length > 0) {
        applyCloudMeta('scoring_dimensions', metaMap.scoring_dimensions, setScoringDimensions, (v) =>
          LocalStoreAdapter.saveScoringConfig(v), metaVersions.scoring_dimensions
        );
      }
      if (metaMap.code_rules && Array.isArray(metaMap.code_rules.countries)) {
        applyCloudMeta(
          'code_rules',
          mergeWorldCountriesIntoRules(metaMap.code_rules),
          setCodeRules,
          (v) => LocalStoreAdapter.saveCodeRules(v), metaVersions.code_rules
        );
      }
      if (Array.isArray(metaMap.used_codes_history)) {
        applyCloudMeta('used_codes_history', metaMap.used_codes_history, setUsedCodesHistory, (v) =>
          LocalStoreAdapter.saveUsedCodesHistory(v), metaVersions.used_codes_history
        );
      }
      if (metaMap.custom_fields_config) {
        applyCloudMeta('custom_fields_config', metaMap.custom_fields_config, setCustomFieldsConfig, (v) =>
          LocalStoreAdapter.saveCustomFieldsConfig(v), metaVersions.custom_fields_config
        );
      }
      if (Array.isArray(metaMap.followup_methods) && metaMap.followup_methods.length > 0) {
        applyCloudMeta(
          'followup_methods',
          mergeFollowupMethods(FOLLOWUP_METHODS, metaMap.followup_methods),
          setFollowupMethods, null, metaVersions.followup_methods
        );
      }
      noteAutoBackupMeta(metaMap, metaVersions);

      // Keys absent in cloud: seed from a pending edit or the local baseline
      // (but never the bundled demo member list).
      Object.keys({ ...metaUploadRef.current.baseline, ...metaUploadRef.current.pending }).forEach(
        (metaKey) => {
          if (metaKey in metaMap) return;
          const candidate =
            metaUploadRef.current.pending[metaKey] ?? metaUploadRef.current.baseline[metaKey];
          if (candidate === undefined) return;
          metaGuardRef.current.markCloud(metaKey, null);
          scheduleMetaUpload(metaKey, candidate);
        }
      );

      if (Object.keys(outboxRef.current).length > 0) flushOutbox();
      isCloudHydratedRef.current = true;
      const pending = Object.keys(outboxRef.current).length;
      syncFailuresRef.current = 0;
      setCloudSyncStatus(syncStatusFor({ failed: false, pending }));
      if (showNotice) {
        if (pending > 0) {
          showToast(`已同步云端数据，仍有 ${pending} 条本机数据待上传（将自动重试）`, 'warning');
        } else {
          showToast('已从云端同步最新数据');
        }
      }
    } catch (err) {
      console.warn('自动同步 Supabase 失败，已保留本地客户缓存：', err);
      syncFailuresRef.current += 1;
      setLastSyncError(String(err?.message || err));
      setCloudSyncStatus('ERROR');
      if (showNotice) {
        showToast('云端同步失败，已暂停覆盖本地数据', 'error');
      } else {
        notifySyncError('云端同步失败：当前显示本机缓存，修改会保存在本机并自动重试');
      }
    } finally {
      cloudSyncInFlightRef.current = false;
    }
  };

  useEffect(() => { syncFromCloudRef.current = syncFromCloud; });
  useEffect(() => {
    if (!supabaseConfig.enabled || !authUserId) return;
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      syncFromCloud(false);
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    let timer = null;
    let stopped = false;
    const schedule = () => {
      timer = setTimeout(async () => {
        if (stopped) return;
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          await syncFromCloud(false);
        }
        if (!stopped) schedule();
      }, syncBackoffDelay(syncFailuresRef.current));
    };
    schedule();
    return () => {
      stopped = true;
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearTimeout(timer);
    };
  }, [supabaseConfig.enabled]);

  useEffect(() => {
    customersRef.current = customers;
    if (!loadingData) LocalStoreAdapter.saveCustomers(customers);
  }, [customers, loadingData]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveTeamMembers(stripMemberPasswords(teamMembers));
    }
  }, [teamMembers, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) LocalStoreAdapter.saveCurrentUserId(currentUserId);
  }, [currentUserId, loadingData]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveTransferRequests(transferRequests);
      if (!schemaRef.current.transfers) scheduleMetaUpload('transfer_requests', transferRequests);
    }
  }, [transferRequests, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveScoringConfig(scoringDimensions);
      scheduleMetaUpload('scoring_dimensions', scoringDimensions);
    }
  }, [scoringDimensions, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveCodeRules(codeRules);
      scheduleMetaUpload('code_rules', codeRules);
    }
  }, [codeRules, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveUsedCodesHistory(usedCodesHistory);
      scheduleMetaUpload('used_codes_history', usedCodesHistory);
    }
  }, [usedCodesHistory, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      LocalStoreAdapter.saveCustomFieldsConfig(customFieldsConfig);
      scheduleMetaUpload('custom_fields_config', customFieldsConfig);
    }
  }, [customFieldsConfig, loadingData, supabaseConfig.enabled]);

  useEffect(() => {
    if (!loadingData) {
      writePersistentItem(STORAGE_KEYS.FOLLOWUP_METHODS, followupMethods).catch((e) => {
        console.error('保存跟进方式失败：', e);
      });
      scheduleMetaUpload('followup_methods', followupMethods);
    }
  }, [followupMethods, loadingData, supabaseConfig.enabled]);

  const handleAddFollowupMethod = (newMethodName) => {
    const cleaned = normalizeFollowupMethod(newMethodName);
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

  const currentProfile = useMemo(() => {
    const found = teamMembers.find((m) => m.id === authUserId);
    if (found) return found;
    if (!authUserId) return null;
    const user = authSession?.user;
    return {
      id: authUserId,
      name: user?.user_metadata?.name || user?.email || 'Peter Liu',
      email: user?.email || '',
      // Before the migration SQL creates profiles, the only Auth account is
      // Peter (per migration manual); afterwards role comes from profiles.
      role: profilesReady ? 'SALES' : 'ADMIN',
      region: '',
      isActive: true,
    };
  }, [teamMembers, authUserId, authSession, profilesReady]);

  const isAdmin = currentProfile?.role === 'ADMIN' && currentProfile?.isActive !== false;
  const currentProfileId = currentProfile?.id || '';


  // Success toast only after cloud confirms; otherwise say plainly that the
  // record is saved locally and queued for automatic retry.
  const reportCustomerWrite = async (writePromise, successMessage) => {
    const result = await writePromise;
    if (!supabaseConfig.enabled || result?.ok) {
      showToast(successMessage);
    } else {
      showToast(`${successMessage}（云端未确认，已保存在本机并将自动同步）`, 'warning');
    }
    return result;
  };

  const handleExportBackup = () => {
    if (!isAdmin) {
      showToast('仅管理员可导出完整数据备份', 'warning');
      return;
    }
    const backup = {
      app: 'GlobalTrade CRM',
      schemaVersion: 3,
      exportedAt: new Date().toISOString(),
      passwordsStripped: true,
      data: {
        customers,
        teamMembers: stripMemberPasswords(teamMembers),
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

  // Daily auto backup: once per day, an admin session writes a full
  // snapshot to crm_meta (auto_backup_latest) through the same guarded
  // meta-upload path as config packages. Silent on failure (throttled
  // retry), never blocks or interrupts normal use.
  useEffect(() => {
    if (!isAdmin || loadingData || !supabaseConfig.enabled) return;
    if (cloudSyncStatus !== 'SYNCED' && cloudSyncStatus !== 'READY') return;
    if (!metaGuardRef.current.hasSnapshot('auto_backup_latest')) return;
    if (!shouldWriteAutoBackup({ exportedAt: lastAutoBackupAt }, getTodayStr())) return;
    const now = Date.now();
    if (now - autoBackupAttemptRef.current < 10 * 60 * 1000) return;
    autoBackupAttemptRef.current = now;
    const snapshot = buildAutoBackupSnapshot(
      {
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
      new Date().toISOString()
    );
    scheduleMetaUpload('auto_backup_latest', snapshot, {
      silent: true,
      onUploaded: (payload) => setLastAutoBackupAt(payload.exportedAt),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isAdmin,
    loadingData,
    supabaseConfig.enabled,
    cloudSyncStatus,
    lastAutoBackupAt,
    customers,
    teamMembers,
    currentUserId,
    transferRequests,
    scoringDimensions,
    codeRules,
    usedCodesHistory,
    customFieldsConfig,
    followupMethods,
  ]);

  const applyRestoredBackupData = async (parsed, data) => {
    const restoredUsedHistory = Array.from(
      getAllAllocatedCodes(data.customers, Array.isArray(data.usedCodesHistory) ? data.usedCodesHistory : [])
    );
    // Members/passwords are managed by Supabase Auth + profiles and are
    // never restored from a backup file. Customers whose owner is a legacy
    // id (u_admin / deleted salespeople) are reassigned to the admin.
    const restoredCustomers = data.customers.map((c) => ({
      ...c,
      ownerId: /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(c.ownerId || '') ? c.ownerId : currentProfileId,
      ownerName: /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(c.ownerId || '') ? c.ownerName : (currentProfile?.name || c.ownerName),
      version: undefined,
    }));
    const nextCodeRules = mergeWorldCountriesIntoRules(data.codeRules || DEFAULT_CODE_RULES_CONFIG);
    const nextCustomFields =
      data.customFieldsConfig || JSON.parse(JSON.stringify(DEFAULT_CUSTOM_FIELDS_CONFIG));
    const nextFollowupMethods = Array.isArray(data.followupMethods) && data.followupMethods.length > 0
      ? Array.from(new Set([...FOLLOWUP_METHODS, ...data.followupMethods]))
      : [...FOLLOWUP_METHODS];

    await Promise.all([
      writePersistentItem(STORAGE_KEYS.CUSTOMERS, restoredCustomers),
      writePersistentItem(STORAGE_KEYS.TRANSFER_REQUESTS, data.transferRequests),
      writePersistentItem(STORAGE_KEYS.SCORING_CONFIG, data.scoringDimensions),
      writePersistentItem(STORAGE_KEYS.USED_CODES_HISTORY, restoredUsedHistory),
      writePersistentItem(STORAGE_KEYS.CODE_RULES, nextCodeRules),
      writePersistentItem(STORAGE_KEYS.CUSTOM_FIELDS_CONFIG, nextCustomFields),
      writePersistentItem(STORAGE_KEYS.FOLLOWUP_METHODS, nextFollowupMethods),
    ]);

    setCustomers(restoredCustomers);
    const writeResult = supabaseConfig.enabled
      ? await upsertCustomersBatchToCloud(restoredCustomers)
      : { ok: true, failed: 0 };
    setTransferRequests(data.transferRequests);
    setScoringDimensions(data.scoringDimensions);
    setUsedCodesHistory(restoredUsedHistory);
    setCodeRules(nextCodeRules);
    setCustomFieldsConfig(nextCustomFields);
    setFollowupMethods(nextFollowupMethods);
    if (writeResult.ok) {
      showToast(`备份恢复成功（${parsed.exportedAt ? parsed.exportedAt.slice(0, 10) : '已同步'}）`);
    } else {
      showToast(
        `备份已恢复到本机，但有 ${writeResult.failed} 条客户未能同步到云端，将自动重试`,
        'warning'
      );
    }
  };

  const handleRestoreBackupFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!isAdmin) {
      showToast('仅管理员可恢复备份', 'warning');
      if (backupInputRef.current) backupInputRef.current.value = '';
      return;
    }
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
        description: `备份时间：${parsed.exportedAt || '未知'} · 客户数量：${data.customers.length} 条。恢复将替换规则配置并把备份客户写入云端（成员与密码由登录系统管理，不随备份恢复）（云端多出的客户不会被删除，下次同步仍会出现）。建议先导出当前备份。`,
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


  const activeCustomers = useMemo(
    () => customers.filter((c) => !c.isDeleted),
    [customers]
  );

  const deletedCustomers = useMemo(() => {
    const list = customers.filter((c) => Boolean(c.isDeleted));
    if (isAdmin) return list;
    return list.filter((c) => c.ownerId === currentProfileId);
  }, [customers, isAdmin, currentProfileId]);

  const visibleCustomers = useMemo(() => {
    if (isAdmin) return activeCustomers;
    return activeCustomers.filter((c) => c.ownerId === currentProfileId);
  }, [activeCustomers, isAdmin, currentProfileId]);

  const dashboardStats = useMemo(() => {
    let todayCount = 0;
    let overdueCount = 0;
    let upcoming3Count = 0;
    let superTierCount = 0;
    let highTierCount = 0;
    let quotedOrDealCount = 0;
    const sourceCounts = {};
    SOURCES.forEach((src) => {
      sourceCounts[src] = 0;
    });

    visibleCustomers.forEach((c) => {
      const status = getFollowupStatus(c.nextFollowup, c.stage, c.lastContact);
      if (status === 'today') todayCount++;
      if (status === 'overdue') overdueCount++;
      if (status === 'upcoming3') upcoming3Count++;
      if (c.tier === 'S+') superTierCount++;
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
      superTier: superTierCount,
      highTier: highTierCount,
      quotedOrDealCount,
      sourceCounts,
    };
  }, [visibleCustomers]);

  const dailyTasks = useMemo(() => {
    return visibleCustomers
      .filter((c) => {
        const st = getFollowupStatus(c.nextFollowup, c.stage, c.lastContact);
        return st === 'today' || st === 'overdue';
      })
      .sort((a, b) => {
        const stA = getFollowupStatus(a.nextFollowup, a.stage, a.lastContact);
        const stB = getFollowupStatus(b.nextFollowup, b.stage, b.lastContact);
        if (stA === 'overdue' && stB !== 'overdue') return -1;
        if (stA !== 'overdue' && stB === 'overdue') return 1;
        return (a.nextFollowup || '').localeCompare(b.nextFollowup || '');
      });
  }, [visibleCustomers]);

  const upcoming3Tasks = useMemo(() => {
    return visibleCustomers
      .filter((c) => getFollowupStatus(c.nextFollowup, c.stage, c.lastContact) === 'upcoming3')
      .sort((a, b) => (a.nextFollowup || '').localeCompare(b.nextFollowup || ''));
  }, [visibleCustomers]);

  const filteredCustomers = useMemo(() => {
    return visibleCustomers.filter((c) => {
      if (filterTier !== 'ALL') {
        if (filterTier === 'HIGH_SA') {
          if (c.tier !== 'S+' && c.tier !== 'S' && c.tier !== 'A') return false;
        } else if (c.tier !== filterTier) {
          return false;
        }
      }
      if (filterStage !== 'ALL' && c.stage !== filterStage) return false;
      if (filterSource !== 'ALL' && (c.source || SOURCES[0]) !== filterSource) return false;
      if (isAdmin && filterOwner !== 'ALL' && c.ownerId !== filterOwner) return false;
      if (filterCreatedDate) {
        const createdDate = getCustomerCreatedDateStr(c);
        if (!createdDate.startsWith(filterCreatedDate)) return false;
      }

      if (filterFollowup !== 'ALL') {
        const st = getFollowupStatus(c.nextFollowup, c.stage, c.lastContact);
        if (filterFollowup === 'TODAY_OR_OVERDUE' && st !== 'today' && st !== 'overdue') return false;
        if (filterFollowup === 'overdue' && st !== 'overdue') return false;
        if (filterFollowup === 'today' && st !== 'today') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = [
          c.customerCode,
          ...(Array.isArray(c.codeAliases) ? c.codeAliases : []),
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
    }).sort((a, b) => String(b.customerCode || '').localeCompare(String(a.customerCode || ''), undefined, { numeric: true }));
  }, [
    visibleCustomers,
    filterTier,
    filterStage,
    filterSource,
    filterOwner,
    filterFollowup,
    filterCreatedDate,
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
    const cleanPhone = String(customer.whatsapp || customer.phone || '').replace(/[^\d]/g, '');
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

  const handleEmailContact = (customer) => {
    const email = String(customer.email || '').trim();
    if (!email) {
      showToast('该客户尚未填写邮箱', 'warning');
      return;
    }
    // Zoho's current composer route may not pre-fill the recipient, so
    // copy "CODE Company" <email> for one paste into the To field.
    const recipient = zohoRecipient(customer);
    if (recipient && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(recipient).catch(() => {});
      showToast('已打开Zoho写信，收件人已复制，未自动填入时粘贴到收件人栏');
    }
    window.open(zohoComposeUrl(customer), '_blank', 'noopener,noreferrer');
  };

  const handleSnoozeFollowup = (customerId, days = 1) => {
    const existing = customersRef.current.find((c) => c.id === customerId);
    if (!existing) return;
    const nextStr = snoozeNextFollowupDate(existing.nextFollowup, days);
    const updated = applyNextFollowupDate(existing, nextStr);
    setCustomers((prev) => prev.map((c) => (c.id === customerId ? updated : c)));
    reportCustomerWrite(
      upsertCustomerToCloud(updated),
      `已将下次跟进日期延后 ${days} 天至 ${nextStr}`
    );
  };

  const handleSetNextFollowup = (customerId, dateStr) => {
    const existing = customersRef.current.find((c) => c.id === customerId);
    if (!existing) return;
    const updated = applyNextFollowupDate(existing, dateStr);
    setCustomers((prev) => prev.map((c) => (c.id === customerId ? updated : c)));
    if (selectedCustomerDrawer?.id === customerId) setSelectedCustomerDrawer(updated);
    reportCustomerWrite(
      upsertCustomerToCloud(updated),
      dateStr ? `下次跟进已改为 ${dateStr}` : '下次跟进日期已清空'
    );
  };

  const handleSaveCustomer = (formState) => {
    // Hard duplicate block: same email or phone/WhatsApp as an active record
    // cannot create/edit into a second record (merge or add contact instead).
    const hardDupes = findHardDuplicateMatches(
      formState, customersRef.current, editingCustomer?.id || null
    );
    if (hardDupes.length > 0) {
      const d = hardDupes[0];
      showToast(
        `已拦截：${d.reasons.join('、')}，已有客户 ${d.customerCode || ''} ${d.companyName || d.contactName || ''}。请合并或在原记录补联系人，不要重复建档`,
        'warning'
      );
      return;
    }
    const score = computeScoreFromSelections(formState.scoringSelections, scoringDimensions);
    const tier = formState.manualSuperTier ? 'S+' : calculateTierFromScore(score);

    if (editingCustomer) {
      const existing =
        customersRef.current.find((c) => c.id === editingCustomer.id) || editingCustomer;
      // Code rules: only admin may hand-change a code. UN code + confirmed
      // country auto-converts to the formal country code; old code becomes
      // a searchable alias, followups untouched.
      const resolvedEdit = resolveCountryRule(formState.country, codeRules);
      let nextCode = existing.customerCode;
      if (isAdmin && String(formState.customerCode || '').trim()) {
        nextCode = String(formState.customerCode).trim().toUpperCase();
      }
      if (isUnknownCountryCode(existing.customerCode) &&
          resolvedEdit.code !== UNKNOWN_COUNTRY_CODE &&
          nextCode === existing.customerCode) {
        nextCode = allocateNextCode(
          resolvedEdit.code, codeRules.digits,
          getAllAllocatedCodes(customersRef.current, usedCodesHistory)
        ).code;
      }
      const codeTaken = customersRef.current.some(
        (c) => c.id !== existing.id &&
          String(c.customerCode || '').trim().toUpperCase() === nextCode
      );
      if (codeTaken) {
        showToast(`编号 ${nextCode} 已被其他客户占用，不能重复`, 'warning');
        return;
      }
      const updated = applyNextFollowupDate(withCodeAlias({
        ...existing,
        customerCode: nextCode,
        companyName: formState.companyName,
        contactName: formState.contactName,
        jobTitle: formState.jobTitle,
        phone: formState.phone,
        email: formState.email,
        website: String(formState.website || '').trim(),
        linkedin: String(formState.linkedin || '').trim(),
        whatsapp: String(formState.whatsapp || '').trim(),
        facebook: String(formState.facebook || '').trim(),
        instagram: String(formState.instagram || '').trim(),
        country: formState.country,
        estimatedQuantity: formState.estimatedQuantity,
        productInterest: formState.productInterest,
        source: formState.source,
        stage: formState.stage,
        createdAt: formState.createdAt || existing.createdAt || getTodayStr(),
        notes: formState.notes,
        customValues: formState.customValues || {},
        scoringSelections: formState.scoringSelections,
        manualSuperTier: Boolean(formState.manualSuperTier),
        score,
        tier,
      }, existing.customerCode), String(formState.nextFollowup || '').trim());
      setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setUsedCodesHistory((prev) =>
        Array.from(new Set([...prev, nextCode, existing.customerCode].filter(Boolean)
          .map((c) => String(c).toUpperCase())))
      );
      setEditingCustomer(null);
      setIsCustomerModalOpen(false);
      reportCustomerWrite(upsertCustomerToCloud(updated), '已更新客户档案');
      return;
    }

    // 编号系统自动生成：现存+历史台账+别名最大号+1，只增不减、永不复用；
    // 空号保留不补。普通业务员手填编号一律忽略，仅管理员可指定。
    const resolved = resolveCountryRule(formState.country, codeRules);
    const allocation = allocateNextCode(
      resolved.code,
      codeRules.digits,
      getAllAllocatedCodes(customersRef.current, usedCodesHistory)
    );
    const manualCode = isAdmin ? String(formState.customerCode || '').trim().toUpperCase() : '';
    const finalCustomerCode =
      manualCode && manualCode !== allocation.code ? manualCode : allocation.code;
    if (customersRef.current.some(
      (c) => String(c.customerCode || '').trim().toUpperCase() === finalCustomerCode
    )) {
      showToast(`编号 ${finalCustomerCode} 已被占用，不能重复`, 'warning');
      return;
    }

    const newCustomer = {
      id: newId('cust'),
      customerCode: finalCustomerCode,
      companyName: formState.companyName,
      contactName: formState.contactName,
      jobTitle: formState.jobTitle,
      phone: formState.phone,
      email: formState.email,
      website: String(formState.website || '').trim(),
      linkedin: String(formState.linkedin || '').trim(),
      whatsapp: String(formState.whatsapp || '').trim(),
      facebook: String(formState.facebook || '').trim(),
      instagram: String(formState.instagram || '').trim(),
      country: resolved.country || formState.country,
      estimatedQuantity: formState.estimatedQuantity,
      productInterest: formState.productInterest,
      source: formState.source || SOURCES[0],
      stage: formState.stage || STAGES[0].id,
      score,
      tier,
      manualSuperTier: Boolean(formState.manualSuperTier),
      scoringSelections: formState.scoringSelections,
      ownerId: currentProfile.id,
      ownerName: currentProfile.name,
      createdAt: formState.createdAt || getTodayStr(),
      lastContact: '',
      nextFollowup: String(formState.nextFollowup || '').trim(),
      notes: formState.notes,
      customValues: formState.customValues || {},
      followups: [],
    };

    setCustomers((prev) => [newCustomer, ...prev]);
    setUsedCodesHistory((prev) => Array.from(new Set([...prev, finalCustomerCode.toUpperCase()])));

    if (resolved.matchedRule) {
      setCodeRules((prev) => ({
        ...prev,
        countries: (prev.countries || []).map((item) =>
          item.id === resolved.matchedRule.id
            ? { ...item, nextSeq: allocation.nextSeqAfterAllocation }
            : item
        ),
      }));
    } else if (resolved.country && resolved.code !== normalizeDefaultCountryCode(codeRules.defaultCode)) {
      setCodeRules((prev) => ({
        ...prev,
        countries: [
          ...(prev.countries || []),
          {
            id: newId('c_auto'),
            country: resolved.country,
            code: resolved.code,
            nextSeq: allocation.nextSeqAfterAllocation,
          },
        ],
      }));
    }

    setIsCustomerModalOpen(false);
    reportCustomerWrite(
      upsertCustomerToCloud(newCustomer),
      `已创建客户并分配编号 ${finalCustomerCode}`
    );
  };

  const handleDeleteCustomer = (customer) => {
    setConfirmDialog({
      title: '确认删除客户档案',
      description: `确认将客户「${
        customer.companyName || customer.contactName || '未命名客户'
      }」移入回收站吗？数据不会从云端彻底抹除，可随时在「回收站」一键恢复；原编号（${customer.customerCode || '无'}）保留。`,
      confirmText: '移入回收站',
      onConfirm: () => {
        setConfirmDialog(null);
        if (customer.customerCode) {
          setUsedCodesHistory((prev) =>
            Array.from(new Set([...prev, String(customer.customerCode).toUpperCase()]))
          );
        }
        const nowIso = new Date().toISOString();
        const softDeleted = {
          ...customer,
          isDeleted: true,
          deletedAt: nowIso,
          deletedBy: currentProfile?.name || '当前账号',
          updatedAt: nowIso,
        };
        setCustomers((prev) => prev.map((c) => (c.id === customer.id ? softDeleted : c)));
        if (selectedCustomerDrawer?.id === customer.id) {
          setSelectedCustomerDrawer(null);
        }
        reportCustomerWrite(upsertCustomerToCloud(softDeleted), '已移入回收站，可随时一键恢复');
      },
    });
  };

  const handleRestoreCustomer = (customer) => {
    const nowIso = new Date().toISOString();
    const restored = {
      ...customer,
      isDeleted: false,
      deletedAt: '',
      deletedBy: '',
      updatedAt: nowIso,
    };
    setCustomers((prev) => prev.map((c) => (c.id === customer.id ? restored : c)));
    reportCustomerWrite(
      upsertCustomerToCloud(restored),
      `已恢复客户「${customer.companyName || customer.contactName || '未命名'}」`
    );
  };

  // Cloud hard delete shared by recycle-bin 彻底删除 and duplicate merge.
  // 0 rows deleted can mean the record only exists in this browser's local
  // cache (already deleted/merged in cloud): verify absence in cloud and
  // treat truly-absent as success so local cleanup can proceed.
  const deleteCustomerFromCloud = async (customer) => {
    if (!supabaseConfig.enabled) return true;
    const rows = await supabaseRestRequest('customers', {
      method: 'DELETE',
      params: `id=eq.${encodeURIComponent(customer.id)}`,
      prefer: 'return=representation',
    });
    if (Array.isArray(rows) && rows.length > 0) return true;
    const existing = await supabaseRestRequest('customers', {
      method: 'GET',
      params: `id=eq.${encodeURIComponent(customer.id)}&select=id`,
    });
    return !(Array.isArray(existing) && existing.length > 0);
  };

  const purgeLocalCustomer = (customer) => {
    tombstonesRef.current.add(customer.id);
    try {
      localStorage.setItem('crm_v3_hard_deleted_ids', JSON.stringify([...tombstonesRef.current]));
    } catch { /* ignore */ }
    delete outboxRef.current[customer.id];
    persistOutbox();
    if (customer.customerCode) {
      setUsedCodesHistory((prev) => Array.from(new Set([...prev, String(customer.customerCode).toUpperCase()])));
    }
    setCustomers((prev) => prev.filter((c) => c.id !== customer.id));
  };

  // 彻底删除: admin-only hard delete from cloud + local cache + outbox.
  // The customer code stays in used_codes_history and is never reused.
  const handleHardDeleteCustomer = (customer) => {
    if (!canHardDelete(currentProfile)) {
      showToast('仅管理员可彻底删除客户', 'warning');
      return;
    }
    const label = customer.companyName || customer.contactName || '未命名客户';
    setConfirmDialog({
      title: '彻底删除客户（不可恢复）',
      description: `确认彻底删除客户「${label}」（编号 ${customer.customerCode || '无'}）吗？该客户将从云端数据库和本机缓存中永久删除，无法恢复。删除后编号空缺保留、不补号不重排，编号永不复用。`,
      confirmText: '彻底删除',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const deleted = await deleteCustomerFromCloud(customer);
          if (!deleted) {
            showToast(`彻底删除「${label}」失败：云端未删除任何记录（可能无权限），本地数据保留`, 'error');
            syncFromCloud(false);
            return;
          }
        } catch (err) {
          console.warn('彻底删除失败：', err);
          showToast(`彻底删除「${label}」失败：${err.message || '网络错误'}，本地数据保留`, 'error');
          return;
        }
        purgeLocalCustomer(customer);
        showToast(`已彻底删除客户「${label}」`);
      },
    });
  };

  // Merge a duplicate record into a kept target record (admin only):
  // target values win, source fills gaps, notes/followups are unioned,
  // then the source record is hard-deleted and its code never reused.
  const handleMergeCustomers = (source, target) => {
    if (!canHardDelete(currentProfile)) {
      showToast('仅管理员可合并客户', 'warning');
      return;
    }
    const sourceLabel = `${source.companyName || source.contactName || '未命名客户'}（${source.customerCode || '无编号'}）`;
    const targetLabel = `${target.companyName || target.contactName || '未命名客户'}（${target.customerCode || '无编号'}）`;
    setConfirmDialog({
      title: '确认合并重复客户（不可恢复）',
      description: `将「${sourceLabel}」合并到「${targetLabel}」：保留目标记录，源记录的联系人/电话/邮箱等非空字段补入目标（目标已有值优先），备注拼接、跟进记录合并，然后源记录彻底删除，其编号转为别名保留、空缺不补不重排。确认合并吗？`,
      confirmText: '确认合并',
      onConfirm: async () => {
        setConfirmDialog(null);
        const freshSource = customersRef.current.find((c) => c.id === source.id) || source;
        const freshTarget = customersRef.current.find((c) => c.id === target.id) || target;
        const merged = mergeCustomerRecords(freshTarget, freshSource);
        setCustomers((prev) => prev.map((c) => (c.id === merged.id ? merged : c)));
        if (selectedCustomerDrawer?.id === merged.id) {
          setSelectedCustomerDrawer(merged);
        }
        const writeResult = await upsertCustomerToCloud(merged);
        if (supabaseConfig.enabled && !writeResult?.ok) {
          showToast('合并结果未能同步到云端，已保存在本机并将自动重试；源记录暂未删除，请同步成功后重试合并', 'warning');
          return;
        }
        try {
          const deleted = await deleteCustomerFromCloud(freshSource);
          if (!deleted) {
            showToast('资料已合并，但源记录未能从云端删除（可能无权限），请稍后在回收站彻底删除', 'warning');
            syncFromCloud(false);
            return;
          }
        } catch (err) {
          console.warn('合并后删除源记录失败：', err);
          showToast(`资料已合并，但源记录删除失败：${err.message || '网络错误'}，请稍后重试`, 'error');
          return;
        }
        purgeLocalCustomer(freshSource);
        setMergeSourceCustomer(null);
        if (selectedCustomerDrawer?.id === freshSource.id) {
          setSelectedCustomerDrawer(null);
        }
        showToast(`已将「${sourceLabel}」合并到「${targetLabel}」`);
      },
    });
  };

  const sortFollowupsDesc = (list = []) =>
    [...list].sort((a, b) => String(b?.date || '').localeCompare(String(a?.date || '')));

  const applyCustomerUpdate = (updated, successMessage) => {
    setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    if (selectedCustomerDrawer?.id === updated.id) {
      setSelectedCustomerDrawer(updated);
    }
    reportCustomerWrite(upsertCustomerToCloud(updated), successMessage);
  };

  const handleAddFollowup = (customerId, { followupDateTime, method, stageAfter, summary, nextDate }) => {
    const existing = customersRef.current.find((c) => c.id === customerId);
    if (!existing) return;
    const displayDate = followupDateTime ? followupDateTime.replace('T', ' ') : `${getTodayStr()} 09:00`;
    const newEntry = {
      id: newId('f'),
      date: displayDate,
      method: normalizeFollowupMethod(method),
      stageAfter,
      summary: summary.trim(),
      nextDate: nextDate || '',
    };
    const sortedFollowups = sortFollowupsDesc([newEntry, ...(existing.followups || [])]);
    const latestDate =
      sortedFollowups[0]?.date?.slice(0, 10) || (followupDateTime || getTodayStr()).slice(0, 10);
    applyCustomerUpdate(
      {
        ...existing,
        stage: stageAfter || existing.stage,
        lastContact: latestDate,
        nextFollowup: nextDate !== undefined ? nextDate : existing.nextFollowup,
        followups: sortedFollowups,
      },
      '已保存跟进记录'
    );
  };

  const handleUpdateFollowup = (customerId, entryId, { followupDateTime, method, stageAfter, summary, nextDate }) => {
    const existing = customersRef.current.find((c) => c.id === customerId);
    if (!existing) return;
    const displayDate = followupDateTime ? followupDateTime.replace('T', ' ') : `${getTodayStr()} 09:00`;
    const nextList = (existing.followups || []).map((item) =>
      item.id === entryId
        ? {
            ...item,
            date: displayDate,
            method,
            stageAfter,
            summary: summary.trim(),
            nextDate: nextDate || '',
          }
        : item
    );
    const sortedFollowups = sortFollowupsDesc(nextList);
    const isLatestEntry = sortedFollowups[0]?.id === entryId;
    applyCustomerUpdate(
      {
        ...existing,
        lastContact: sortedFollowups[0]?.date?.slice(0, 10) || existing.lastContact,
        nextFollowup:
          isLatestEntry ? (nextDate || '') : existing.nextFollowup,
        followups: sortedFollowups,
      },
      '已更新跟进记录'
    );
  };

  const handleDeleteFollowup = (customerId, entryId) => {
    const existing = customersRef.current.find((c) => c.id === customerId);
    if (!existing) return;
    const sortedFollowups = sortFollowupsDesc(
      (existing.followups || []).filter((item) => item.id !== entryId)
    );
    applyCustomerUpdate(
      {
        ...existing,
        lastContact: sortedFollowups[0]?.date?.slice(0, 10) || existing.createdAt || getTodayStr(),
        followups: sortedFollowups,
      },
      '已删除该条跟进记录'
    );
  };

  const handleTransferSubmit = (customer, targetMemberId, reason) => {
    const targetMember = teamMembers.find((m) => m.id === targetMemberId);
    if (!targetMember) return;

    if (isAdmin) {
      const existing = customersRef.current.find((c) => c.id === customer.id) || customer;
      const updated = { ...existing, ownerId: targetMember.id, ownerName: targetMember.name };
      setCustomers((prev) => prev.map((c) => (c.id === customer.id ? updated : c)));
      setTransferModalCustomer(null);
      reportCustomerWrite(
        upsertCustomerToCloud(updated),
        `已将客户归属调整为 ${targetMember.name}`
      );
      return;
    }

    const requestItem = {
      id: newId('tr'),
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
    persistTransferRequest(requestItem).then((ok) => {
      if (ok) showToast('归属转移申请已提交，等待管理员审批');
    });
  };

  const handleApproveTransfer = (requestId) => {
    const req = transferRequests.find((r) => r.id === requestId);
    if (!req) return;
    const existing = customersRef.current.find((c) => c.id === req.customerId);
    if (existing) {
      const updated = { ...existing, ownerId: req.toOwnerId, ownerName: req.toOwnerName };
      setCustomers((prev) => prev.map((c) => (c.id === req.customerId ? updated : c)));
      reportCustomerWrite(
        upsertCustomerToCloud(updated),
        `已批准并将「${req.customerName}」转移给 ${req.toOwnerName}`
      );
    } else {
      showToast(`已批准转移申请，但未找到客户「${req.customerName}」`, 'warning');
    }
    const approved = { ...req, status: 'APPROVED' };
    setTransferRequests((prev) => prev.map((r) => (r.id === requestId ? approved : r)));
    persistTransferRequest(approved);
  };

  const handleRejectTransfer = (requestId) => {
    const req = transferRequests.find((r) => r.id === requestId);
    if (req) {
      const rejected = { ...req, status: 'REJECTED' };
      setTransferRequests((prev) => prev.map((r) => (r.id === requestId ? rejected : r)));
      persistTransferRequest(rejected);
    }
    showToast('已驳回该归属转移申请');
  };

  const handleImportRows = async (rows) => {
    if (!Array.isArray(rows) || rows.length === 0) {
      showToast('表格中没有可导入的客户数据', 'warning');
      return;
    }

    const candidates = rows
      .map((row) => {
        const companyName = String(row['公司名称'] || row['客户公司名称'] || row.companyName || '').trim();
        const contactName = String(row['联系人'] || row['联系人姓名'] || row.contactName || '').trim();
        if (!companyName && !contactName) return null;

        const country = String(row['国家/地区'] || row['国家'] || row.country || '').trim();
        const existingCode = isAdmin
          ? String(row['客户编号'] || row.customerCode || '').trim().toUpperCase()
          : ''; // 普通业务员导入编号一律系统自动生成
        const resolved = resolveCountryRule(country, codeRules);
        const rawScore = Number(row['客户评分'] || row.score || 60);
        const safeScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, rawScore)) : 60;
        const rawCreatedAt = String(row['建档日期'] || row['录入日期'] || row.createdAt || '').trim();
        const createdAt = /^\d{4}-\d{2}-\d{2}/.test(rawCreatedAt)
          ? rawCreatedAt.slice(0, 10)
          : getTodayStr();

        return {
          id: newId('cust'),
          customerCode: existingCode,
          companyName,
          contactName,
          jobTitle: String(row['职位'] || row['联系人职位'] || row.jobTitle || '').trim(),
          phone: String(row['WhatsApp / 电话'] || row['电话'] || row.phone || '').trim(),
          email: String(row['邮箱'] || row['电子邮箱'] || row.email || '').trim(),
          website: String(row['官网'] || row['网站'] || row.website || row.Website || '').trim(),
          linkedin: String(row.LinkedIn || row.linkedin || row['领英'] || '').trim(),
          whatsapp: String(row.WhatsApp || row.whatsapp || '').trim(),
          facebook: String(row.Facebook || row.facebook || '').trim(),
          instagram: String(row.Instagram || row.instagram || '').trim(),
          country: resolved.country || country,
          productInterest: String(row['意向产品'] || row.productInterest || '').trim(),
          estimatedQuantity: String(row['预估采购数量'] || row.estimatedQuantity || '').trim(),
          source: SOURCES.includes(row['客户来源']) ? row['客户来源'] : SOURCES[0],
          stage: STAGES.some((s) => s.id === row['跟进阶段']) ? row['跟进阶段'] : STAGES[0].id,
          score: safeScore,
          manualSuperTier:
            String(row['意向等级'] || row['客户等级'] || row.tier || '').trim().toUpperCase() === 'S+',
          tier:
            String(row['意向等级'] || row['客户等级'] || row.tier || '').trim().toUpperCase() === 'S+'
              ? 'S+'
              : calculateTierFromScore(safeScore),
          scoringSelections: getDefaultSelectionsForDimensions(scoringDimensions),
          ownerId: currentProfile.id,
          ownerName: currentProfile.name,
          createdAt,
          lastContact: '',
          nextFollowup: String(row['下次跟进日期'] || row.nextFollowup || '').trim(),
          notes: String(row['备注'] || row.notes || '').trim(),
          customValues: {},
          followups: [],
          _resolvedRule: resolved,
        };
      })
      .filter(Boolean);

    if (candidates.length === 0) {
      showToast('未识别到有效的客户公司名称或联系人', 'warning');
      return;
    }

    // Dedupe against existing customers (incl. recycle bin) and within the
    // file before allocating codes, so repeats neither double the count nor
    // burn customer codes.
    const { accepted, duplicates } = dedupeImportedCustomers(candidates, customersRef.current);

    // 现存+历史台账+别名最大号+1分配，只增不减、空号保留、永不复用。
    const allocatedSet = getAllAllocatedCodes(customersRef.current, usedCodesHistory);
    const seqTracker = {};
    const newlyAllocatedCodes = [];

    const imported = accepted.map((candidate) => {
      const { _resolvedRule: resolved, ...customer } = candidate;
      let assignedCode = customer.customerCode;
      if (!assignedCode || allocatedSet.has(assignedCode)) {
        const alloc = allocateNextCode(resolved.code, codeRules.digits, allocatedSet);
        assignedCode = alloc.code;
        if (resolved.matchedRule) {
          seqTracker[resolved.matchedRule.id] = alloc.nextSeqAfterAllocation;
        }
      }
      allocatedSet.add(assignedCode.toUpperCase());
      newlyAllocatedCodes.push(assignedCode.toUpperCase());
      return { ...customer, customerCode: assignedCode };
    });

    if (imported.length === 0) {
      showToast(`导入完成：0 条新增，${duplicates.length} 条与已有客户重复已跳过`, 'warning');
      return;
    }

    setCustomers((prev) => [...imported, ...prev]);
    if (newlyAllocatedCodes.length > 0) {
      setUsedCodesHistory((prev) => Array.from(new Set([...prev, ...newlyAllocatedCodes])));
      setCodeRules((prev) => ({
        ...prev,
        countries: (prev.countries || []).map((item) =>
          seqTracker[item.id] ? { ...item, nextSeq: seqTracker[item.id] } : item
        ),
      }));
    }
    setActiveTab('customers');

    // Batched upload via outbox (100/request): a failed batch stays queued
    // locally for retry instead of the whole import vanishing on next sync.
    const result = await upsertCustomersBatchToCloud(imported);
    const duplicateNote =
      duplicates.length > 0 ? `，${duplicates.length} 条重复已跳过` : '';
    if (!supabaseConfig.enabled || result.ok) {
      showToast(`成功导入 ${imported.length} 条客户档案${duplicateNote}`);
    } else {
      showToast(
        `已导入 ${imported.length} 条到本机${duplicateNote}，其中 ${result.failed} 条未能同步到云端，将自动重试`,
        'warning'
      );
    }
  };

  const handleUpdateProfile = async (memberId, patch) => {
    if (!isAdmin) { showToast('仅管理员可修改成员', 'warning'); return; }
    if (memberId === currentProfileId && (patch.role === 'sales' || patch.is_active === false)) {
      showToast('不能把自己降为业务员或停用自己，以免锁死系统', 'warning');
      return;
    }
    if (!schemaRef.current.profiles) {
      showToast('成员资料表尚未迁移，请先按迁移手册执行 SQL', 'warning');
      return;
    }
    try {
      const rows = await supabaseRestRequest('profiles', {
        method: 'PATCH', params: `id=eq.${encodeURIComponent(memberId)}`,
        body: patch, prefer: 'return=representation',
      });
      if (!Array.isArray(rows) || rows.length === 0) throw new Error('云端未更新任何记录');
      const updated = profileToMember(rows[0]);
      setTeamMembers((prev) => prev.map((m) => (m.id === memberId ? updated : m)));
      showToast(`已更新成员 ${updated.name}`);
    } catch (err) {
      showToast(`更新成员失败：${err.message || '网络错误'}`, 'error');
    }
  };

  const handleDeactivateMember = (memberId) => {
    const target = teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    setConfirmDialog({
      title: '停用业务员账号',
      description: `确认停用「${target.name}」吗？停用后该账号无法访问系统数据；其名下客户将交接给 ${currentProfile?.name}。如需彻底删除登录账号，请在 Supabase 后台 Authentication 中删除。`,
      confirmText: '停用并交接客户',
      onConfirm: async () => {
        setConfirmDialog(null);
        const handedOver = customersRef.current
          .filter((c) => c.ownerId === memberId)
          .map((c) => ({ ...c, ownerId: currentProfile.id, ownerName: currentProfile.name }));
        if (handedOver.length > 0) {
          const byId = new Map(handedOver.map((c) => [c.id, c]));
          setCustomers((prev) => prev.map((c) => byId.get(c.id) || c));
          await upsertCustomersBatchToCloud(handedOver);
        }
        await handleUpdateProfile(memberId, { is_active: false });
      },
    });
  };

  const handleChangeOwnPassword = async (nextPassword) => {
    if (!supabaseClient || !nextPassword || nextPassword.length < 8) {
      showToast('新密码至少 8 位', 'warning');
      return false;
    }
    const { error } = await supabaseClient.auth.updateUser({ password: nextPassword });
    if (error) { showToast(`修改密码失败：${error.message}`, 'error'); return false; }
    showToast('密码已修改');
    return true;
  };

  if (authLoading) {
    return (
      <div className="min-h-dvh bg-[#eef3f7] flex items-center justify-center text-stone-600 text-sm">
        正在验证登录状态...
      </div>
    );
  }

  if (!authSession) {
    return (
      <div className="min-h-dvh bg-[#eef3f7] flex items-center justify-center p-4">
        {toast && (
          <div className="fixed bottom-5 right-5 z-[60] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white bg-[#146b7d]">{toast.message}</div>
        )}
        <form onSubmit={handleLoginSubmit} className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-sm p-6 space-y-4 text-xs">
          <div className="flex items-center gap-2.5 border-b border-stone-100 pb-3">
            <div className="w-9 h-9 rounded-xl bg-[#0f4c5c] text-white flex items-center justify-center"><Lock className="w-4 h-4" /></div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">GlobalTrade CRM 登录</h3>
              <p className="text-[11px] text-stone-500">使用手机号和密码登录</p>
            </div>
          </div>
          {!supabaseConfig.enabled && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">系统未配置 Supabase 环境变量，无法登录，请联系管理员。</div>
          )}
          <div>
            <label className="block font-medium text-stone-700 mb-1">手机号</label>
            <input type="text" required autoComplete="username" value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)} placeholder="11 位手机号，如 13403161956"
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white" />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">密码</label>
            <input type="password" required autoComplete="current-password" value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)} placeholder="请输入登录密码"
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white" />
          </div>
          {loginError && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">{loginError}</div>}
          <button type="submit" disabled={loginBusy || !supabaseConfig.enabled}
            className="w-full py-2.5 rounded-xl bg-[#146b7d] hover:bg-[#0f4c5c] text-white font-semibold disabled:opacity-50">
            {loginBusy ? '登录中...' : '登录'}
          </button>
          <p className="text-[11px] text-stone-400">未登录无法查看任何客户数据。账号由管理员在 Supabase 后台创建，不开放公开注册。</p>
        </form>
      </div>
    );
  }

  if (loadingData) {
    return (
      <div className="min-h-dvh bg-[#eef3f7] flex items-center justify-center text-stone-600 text-sm">
        正在加载本地客户档案与工作台...
      </div>
    );
  }

  const pendingTransferCount = transferRequests.filter((r) => r.status === 'PENDING').length;

  return (
    <div
      className="min-h-dvh bg-[#eef3f7] text-stone-800 flex flex-col overflow-x-clip touch-pan-y"
      style={{ WebkitOverflowScrolling: 'touch' }}
    >
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[60] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white transition-all ${
            toast.type === 'error'
              ? 'bg-rose-700'
              : toast.type === 'warning'
              ? 'bg-amber-700'
              : 'bg-[#146b7d]'
          }`}
        >
          {toast.message}
        </div>
      )}

      {storageWarning && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span>{storageWarning}</span>
          {isAdmin && (
            <button
              type="button"
              onClick={handleExportBackup}
              className="px-2.5 py-1 rounded bg-amber-800 text-white font-semibold shrink-0"
            >
              立即导出备份
            </button>
          )}
        </div>
      )}

      <header className="bg-white/95 backdrop-blur border-b border-stone-200/90 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-14 sm:h-16 py-2 sm:py-0 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#146b7d] text-stone-50 flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="truncate">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-stone-900 tracking-tight truncate">
                  GlobalTrade CRM
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 text-stone-700 border border-stone-200/80">
                  外贸跟进工作台
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-stone-400 truncate">
                每日跟进提醒 · 客户评分分级 · Excel 双向流转 · 多业务员协同
              </p>
            </div>
            <button
              type="button"
              onClick={() => syncFromCloud(true)}
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 cursor-pointer ${
                cloudSyncStatus === 'SYNCED' || cloudSyncStatus === 'READY'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : cloudSyncStatus === 'SYNCING'
                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                  : cloudSyncStatus === 'ERROR'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-stone-100 text-stone-500 border-stone-200'
              }`}
              title={lastSyncError ? `同步错误：${lastSyncError}` : '数据存储与云端同步状态'}
            >
              {cloudSyncStatus === 'SYNCED' || cloudSyncStatus === 'READY'
                ? 'Supabase 云同步已连接'
                : cloudSyncStatus === 'SYNCING'
                ? '云端同步中...'
                : cloudSyncStatus === 'ERROR'
                ? '云端连接异常·本地缓存中'
                : '本地存储模式'}
              {pendingSyncCount > 0 ? ` · ${pendingSyncCount}条待同步` : ''}
              {cloudSyncStatus === 'ERROR' && lastSyncError ? ` · ${lastSyncError.slice(0, 60)}` : ''}
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsAccountModalOpen(true)}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 flex items-center gap-1.5 transition-colors"
              title="账号与成员设置"
            >
              <Award className="w-3.5 h-3.5 text-stone-600 shrink-0" />
              <span className="truncate max-w-[100px] sm:max-w-none">{currentProfile?.name}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-stone-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-stone-700 flex items-center gap-1"
              title="退出登录"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">退出</span>
            </button>

            {isAdmin && (
            <button
              type="button"
              onClick={handleExportBackup}
              className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-emerald-200/90 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-900 transition-colors"
              title="导出完整本地数据备份（JSON）"
            >
              <Download className="w-3.5 h-3.5" />
              <span>数据备份</span>
            </button>
            )}

            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleRestoreBackupFile}
              className="hidden"
            />
            {isAdmin && (
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 transition-colors"
              title="从本地备份文件恢复数据"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>恢复备份</span>
            </button>
            )}

            {isAdmin && (
            <button
              type="button"
              onClick={() => setIsScoringConfigModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 transition-colors"
              title="自定义客户评分维度与分值"
            >
              <Sliders className="w-3.5 h-3.5 text-stone-500" />
              <span>评分规则</span>
            </button>
            )}

            {isAdmin && (
            <button
              type="button"
              onClick={() => setIsCodeRulesModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 transition-colors"
              title="查看或管理国家/地区客户编号规则"
            >
              <KeyRound className="w-3.5 h-3.5 text-stone-500" />
              <span>编号规则</span>
            </button>
            )}

            <button
              type="button"
              onClick={() => {
                setEditingCustomer(null);
                setIsCustomerModalOpen(true);
              }}
              className="px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-semibold bg-[#146b7d] hover:bg-[#0f4c5c] text-white shadow-sm flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>录入新客户</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex-1 flex flex-col md:flex-row gap-4 sm:gap-6 items-start">
        <aside
          className="w-full md:w-56 shrink-0 bg-white rounded-2xl border border-stone-200/90 p-2 sm:p-2.5 flex md:flex-col gap-1 overflow-x-auto overscroll-x-contain md:overflow-visible md:sticky md:top-22 touch-pan-x"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`shrink-0 whitespace-nowrap md:w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'dashboard'
                ? 'bg-[#146b7d] text-white'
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
                    : 'bg-[#146b7d] text-white'
                }`}
              >
                {dashboardStats.today + dashboardStats.overdue}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            className={`shrink-0 whitespace-nowrap md:w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'customers'
                ? 'bg-[#146b7d] text-white'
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
            className={`shrink-0 whitespace-nowrap md:w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'excel'
                ? 'bg-[#146b7d] text-white'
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
            className={`shrink-0 whitespace-nowrap md:w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'permissions'
                ? 'bg-[#146b7d] text-white'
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

          <button
            type="button"
            onClick={() => setActiveTab('recycle')}
            className={`shrink-0 whitespace-nowrap md:w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'recycle'
                ? 'bg-[#146b7d] text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
            }`}
          >
            <span className="flex items-center gap-2">
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>回收站</span>
            </span>
            <span
              className={`text-[11px] ${
                activeTab === 'recycle' ? 'text-stone-300' : 'text-stone-400'
              }`}
            >
              {deletedCustomers.length}
            </span>
          </button>

          {isAdmin && (
            <div className="hidden md:block px-3.5 py-2 text-[11px] leading-relaxed text-stone-400">
              上次自动备份：
              {lastAutoBackupAt
                ? new Date(lastAutoBackupAt).toLocaleString('zh-CN', { hour12: false })
                : '尚未备份'}
            </div>
          )}
        </aside>

        <main className="flex-1 min-w-0 w-full">
          {activeTab === 'dashboard' && (
            <DashboardView
              stats={dashboardStats}
              visibleCustomers={visibleCustomers}
              dailyTasks={dailyTasks}
              upcoming3Tasks={upcoming3Tasks}
              isAdmin={isAdmin}
              currentProfile={currentProfile}
              notifPermission={notifPermission}
              onRequestNotif={handleRequestNotificationPermission}
              onOpenCustomer={(c) => setSelectedCustomerDrawer(c)}
              onWhatsApp={handleWhatsAppContact}
              onEmail={handleEmailContact}
              onSnooze={handleSnoozeFollowup}
              onNavigateCustomers={(followupFilter, stageFilter, tierFilter, createdDateFilter = '') => {
                setFilterFollowup(followupFilter);
                setFilterStage(stageFilter);
                setFilterTier(tierFilter);
                setFilterCreatedDate(createdDateFilter);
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
              filterCreatedDate={filterCreatedDate}
              setFilterCreatedDate={setFilterCreatedDate}
              onOpenDrawer={(c) => setSelectedCustomerDrawer(c)}
              onEditCustomer={(c) => {
                setEditingCustomer(c);
                setIsCustomerModalOpen(true);
              }}
              onDeleteCustomer={handleDeleteCustomer}
              onWhatsApp={handleWhatsAppContact}
              onEmail={handleEmailContact}
              onTransfer={(c) => setTransferModalCustomer(c)}
              onMergeCustomer={(c) => setMergeSourceCustomer(c)}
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
              customers={activeCustomers}
              transferRequests={transferRequests}
              onApprove={handleApproveTransfer}
              onReject={handleRejectTransfer}
              onOpenRegister={() => setIsAccountModalOpen(true)}
            />
          )}

          {activeTab === 'recycle' && (
            <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-stone-900">客户回收站（防误删保护）</h2>
                  <p className="text-stone-500 mt-0.5">
                    删除的客户在此保留，可一键恢复；管理员可彻底删除（永久抹除，不可恢复）
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-stone-100 text-stone-700 font-semibold">
                  共 {deletedCustomers.length} 条
                </span>
              </div>

              {deletedCustomers.length === 0 ? (
                <div className="py-10 text-center text-stone-400">
                  回收站暂无已删除客户
                </div>
              ) : (
                <div className="space-y-2">
                  {deletedCustomers.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-xl border border-stone-200 bg-stone-50/70 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-600">
                            {c.customerCode || '无编号'}
                          </span>
                          <span className="font-bold text-stone-900 text-sm">
                            {c.companyName || c.contactName || '未命名客户'}
                          </span>
                          {c.contactName && c.companyName && (
                            <span className="text-stone-500">（{c.contactName}）</span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          归属：{c.ownerName || '未分配'} · 操作人：{c.deletedBy || '未知'} · 移入时间：
                          {c.deletedAt ? c.deletedAt.slice(0, 16).replace('T', ' ') : '未知'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRestoreCustomer(c)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                        >
                          一键恢复
                        </button>
                        {canHardDelete(currentProfile) && (
                          <button
                            type="button"
                            onClick={() => handleHardDeleteCustomer(c)}
                            className="px-3 py-1.5 rounded-xl bg-rose-700 text-white font-semibold hover:bg-rose-800"
                          >
                            彻底删除
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {confirmDialog && (
        <div className="fixed inset-0 z-[70] bg-[#0f4c5c]/50 flex items-center justify-center p-4">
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
                className="px-3.5 py-1.5 rounded-xl bg-[#146b7d] hover:bg-[#0f4c5c] text-white font-semibold"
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
          isAdmin={isAdmin}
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
          onEmail={handleEmailContact}
          onTransfer={(c) => setTransferModalCustomer(c)}
          onAddFollowup={handleAddFollowup}
          onUpdateFollowup={handleUpdateFollowup}
          onDeleteFollowup={handleDeleteFollowup}
          onSetNextFollowup={handleSetNextFollowup}
          supabaseClient={supabaseClient}
          currentProfile={currentProfile}
          isAdmin={isAdmin}
          showToast={showToast}
        />
      )}

      {mergeSourceCustomer && (
        <MergeCustomerModal
          source={customers.find((c) => c.id === mergeSourceCustomer.id) || mergeSourceCustomer}
          candidates={activeCustomers.filter((c) => c.id !== mergeSourceCustomer.id)}
          onClose={() => setMergeSourceCustomer(null)}
          onMerge={(target) => handleMergeCustomers(mergeSourceCustomer, target)}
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

      {isAccountModalOpen && (
        <AccountSettingsModal
          teamMembers={teamMembers}
          currentProfile={currentProfile}
          customFieldsConfig={customFieldsConfig}
          onUpdateCustomFieldsConfig={(nextConfig) => {
            if (!isAdmin) return;
            setCustomFieldsConfig(nextConfig);
          }}
          onClose={() => setIsAccountModalOpen(false)}
          onUpdateProfile={handleUpdateProfile}
          onDeactivateMember={handleDeactivateMember}
          onChangeOwnPassword={handleChangeOwnPassword}
          onLogout={handleLogout}
        />
      )}

      {isScoringConfigModalOpen && (
        <ScoringConfigModal
          dimensions={scoringDimensions}
          onClose={() => setIsScoringConfigModalOpen(false)}
          onSave={(nextDims) => {
            if (!isAdmin) {
              showToast('仅管理员可修改评分规则', 'warning');
              return;
            }
            setScoringDimensions(nextDims);
            setIsScoringConfigModalOpen(false);
            showToast('已保存评分规则（仅对后续新建或手动编辑的客户生效）');
          }}
          onReset={() => {
            if (!isAdmin) {
              showToast('仅管理员可修改评分规则', 'warning');
              return;
            }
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
          onSave={(nextRules, nextUsedCodesHistory) => {
            if (!isAdmin) {
              showToast('仅管理员可修改编号规则', 'warning');
              return;
            }
            setCodeRules(nextRules);
            if (Array.isArray(nextUsedCodesHistory)) {
              setUsedCodesHistory(nextUsedCodesHistory);
            }
            setIsCodeRulesModalOpen(false);
            showToast('已保存客户编号规则（仅对后续新建客户生效）');
          }}
          onResetAllocatedCodes={() => {
            if (!isAdmin) {
              showToast('仅管理员可重置编号', 'warning');
              return;
            }
            const activeCodes = customers
              .map((c) => String(c?.customerCode || '').trim().toUpperCase())
              .filter(Boolean);
            setUsedCodesHistory(activeCodes);
            setCodeRules((prev) => ({
              ...prev,
              countries: (prev.countries || []).map((item) => ({
                ...item,
                nextSeq: 1,
              })),
            }));
            showToast(
              activeCodes.length > 0
                ? `已清空历史已删除编号，保留当前 ${activeCodes.length} 个在库客户编号`
                : '已重置所有永久编号计数，后续新客户将从 0001 重新开始'
            );
          }}
          showToast={showToast}
        />
      )}
    </div>
  );
}

// ============================================================================
// 视图 1：工作台、每日跟进提醒与按月/按日新增客户统计
// ============================================================================

function DashboardView({
  stats,
  visibleCustomers = [],
  dailyTasks,
  upcoming3Tasks,
  isAdmin,
  currentProfile,
  notifPermission,
  onRequestNotif,
  onOpenCustomer,
  onWhatsApp,
  onEmail,
  onSnooze,
  onNavigateCustomers,
}) {
  const todayStr = getTodayStr();
  const currentMonthStr = todayStr.slice(0, 7);
  const [selectedGrowthMonth, setSelectedGrowthMonth] = useState(currentMonthStr);
  const [selectedGrowthDate, setSelectedGrowthDate] = useState('');
  const [selectedFollowupDate, setSelectedFollowupDate] = useState(todayStr);

  const growthStats = useMemo(() => {
    const monthSet = new Set([currentMonthStr]);
    const byMonth = {};
    const byDay = {};
    let todayNewCount = 0;

    (visibleCustomers || []).forEach((c) => {
      const createdDate = getCustomerCreatedDateStr(c);
      if (!createdDate) return;
      const monthKey = createdDate.slice(0, 7);
      monthSet.add(monthKey);
      byMonth[monthKey] = (byMonth[monthKey] || 0) + 1;
      byDay[createdDate] = (byDay[createdDate] || 0) + 1;
      if (createdDate === todayStr) {
        todayNewCount += 1;
      }
    });

    const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));
    const activeMonth = availableMonths.includes(selectedGrowthMonth)
      ? selectedGrowthMonth
      : currentMonthStr;

    const dailyBreakdown = Object.entries(byDay)
      .filter(([day]) =>
        selectedGrowthDate ? day === selectedGrowthDate : day.startsWith(activeMonth)
      )
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, count]) => ({ date, count }));

    const maxDailyCount = dailyBreakdown.reduce((max, item) => Math.max(max, item.count), 1);

    return {
      todayNewCount,
      currentMonthCount: byMonth[currentMonthStr] || 0,
      selectedMonthCount: byMonth[activeMonth] || 0,
      selectedDateCount: selectedGrowthDate ? (byDay[selectedGrowthDate] || 0) : 0,
      availableMonths,
      activeMonth,
      dailyBreakdown,
      maxDailyCount,
    };
  }, [visibleCustomers, currentMonthStr, todayStr, selectedGrowthMonth, selectedGrowthDate]);

  const followupBoard = useMemo(
    () => summarizeFollowups(visibleCustomers || [], selectedFollowupDate || todayStr),
    [visibleCustomers, selectedFollowupDate, todayStr]
  );
  const scrollToDailyTasks = () => {
    document
      .getElementById('daily-followup-list')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const isFollowupToday = (selectedFollowupDate || todayStr) === todayStr;
  const followupMethodChips = FOLLOWUP_METHOD_CATEGORIES.filter(
    ({ key }) =>
      ['email', 'whatsapp', 'linkedin', 'wechat', 'phone'].includes(key) ||
      (followupBoard.methodCounts[key] || 0) > 0
  );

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

      {stats.today + stats.overdue > 0 && (
        <button
          type="button"
          onClick={scrollToDailyTasks}
          className={`w-full text-left rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-2 ${
            stats.overdue > 0
              ? 'bg-rose-50 border-rose-200 hover:bg-rose-100/70'
              : 'bg-amber-50 border-amber-200 hover:bg-amber-100/70'
          }`}
        >
          <span className={`text-sm font-bold ${stats.overdue > 0 ? 'text-rose-800' : 'text-amber-900'}`}>
            {stats.overdue > 0
              ? `有 ${stats.overdue} 位客户跟进已逾期${stats.today > 0 ? `，另有 ${stats.today} 位今日待跟进` : ''}，请优先处理`
              : `今日有 ${stats.today} 位客户待跟进`}
          </span>
          <span className={`text-xs font-semibold ${stats.overdue > 0 ? 'text-rose-700' : 'text-amber-800'}`}>
            查看清单 →
          </span>
        </button>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={scrollToDailyTasks}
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
          onClick={() => onNavigateCustomers('ALL', 'ALL', 'S+')}
          className="text-left bg-white rounded-2xl border border-stone-200/90 p-4 hover:border-stone-300 transition-colors"
        >
          <div className="text-xs text-stone-500">S+ 级特级高意向</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{stats.superTier || 0}</div>
          <div className="text-[11px] text-stone-400 mt-1">
            手动直选重点 · S/A级 {stats.highTier} 位
          </div>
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

      <div className="bg-white rounded-2xl border border-stone-200/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-stone-900">每日跟进看板</h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              {isFollowupToday ? '今天' : followupBoard.date} 跟进了{' '}
              <span className="font-bold text-stone-900">{followupBoard.customerCount}</span> 位客户
              · 共 <span className="font-bold text-stone-900">{followupBoard.recordCount}</span>{' '}
              条跟进记录
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-stone-500">查看日期：</span>
            <input
              type="date"
              value={selectedFollowupDate}
              onChange={(e) => setSelectedFollowupDate(e.target.value || todayStr)}
              className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-stone-800 font-medium"
            />
            {!isFollowupToday && (
              <button
                type="button"
                onClick={() => setSelectedFollowupDate(todayStr)}
                className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 font-medium"
              >
                回到今天
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-stone-200/80 bg-stone-50/60 p-3">
            <div className="text-xs text-stone-500">
              {isFollowupToday ? '今日' : '当日'}跟进客户
            </div>
            <div className="text-2xl font-bold text-[#0f4c5c] mt-1">
              {followupBoard.customerCount}
              <span className="text-xs font-medium text-stone-500 ml-1">位</span>
            </div>
            <div className="text-[11px] text-stone-400 mt-1">
              同一客户多次跟进只算 1 位
            </div>
          </div>
          <div className="rounded-xl border border-stone-200/80 bg-stone-50/60 p-3">
            <div className="text-xs text-stone-500">
              {isFollowupToday ? '今日' : '当日'}跟进记录
            </div>
            <div className="text-2xl font-bold text-[#0f4c5c] mt-1">
              {followupBoard.recordCount}
              <span className="text-xs font-medium text-stone-500 ml-1">条</span>
            </div>
            <div className="text-[11px] text-stone-400 mt-1">一条互动一条记录</div>
          </div>
          <div className="rounded-xl border border-stone-200/80 bg-stone-50/60 p-3">
            <div className="text-xs text-stone-500">本周累计（周一至周日）</div>
            <div className="text-2xl font-bold text-stone-900 mt-1">
              {followupBoard.week.customerCount}
              <span className="text-xs font-medium text-stone-500 ml-1">位客户</span>
            </div>
            <div className="text-[11px] text-stone-400 mt-1">
              {followupBoard.week.start} ~ {followupBoard.week.end} ·{' '}
              {followupBoard.week.recordCount} 条记录
            </div>
          </div>
          <div className="rounded-xl border border-stone-200/80 bg-stone-50/60 p-3">
            <div className="text-xs text-stone-500">本月累计（{followupBoard.month.month}）</div>
            <div className="text-2xl font-bold text-stone-900 mt-1">
              {followupBoard.month.customerCount}
              <span className="text-xs font-medium text-stone-500 ml-1">位客户</span>
            </div>
            <div className="text-[11px] text-stone-400 mt-1">
              共 {followupBoard.month.recordCount} 条记录
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {followupMethodChips.map(({ key, label }) => {
            const count = followupBoard.methodCounts[key] || 0;
            const otherDetail =
              key === 'other' && count > 0
                ? Object.entries(followupBoard.otherRawCounts)
                    .map(([raw, rawCount]) => `${raw} ${rawCount}`)
                    .join('、')
                : '';
            return (
              <div
                key={key}
                className={`px-3 py-2 rounded-xl border text-xs ${
                  count > 0
                    ? 'border-[#146b7d]/30 bg-[#146b7d]/5 text-stone-800'
                    : 'border-stone-200/80 bg-stone-50/60 text-stone-400'
                }`}
                title={otherDetail || undefined}
              >
                <span className="font-medium">{label}</span>{' '}
                <span className={`font-bold ${count > 0 ? 'text-[#0f4c5c]' : ''}`}>{count}</span>
                {otherDetail && <span className="text-stone-500">（{otherDetail}）</span>}
              </div>
            );
          })}
        </div>

        {followupBoard.entries.length === 0 ? (
          <div className="py-5 text-center text-xs text-stone-400 bg-stone-50/60 rounded-xl border border-stone-100">
            {followupBoard.date} 暂无跟进记录
          </div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {followupBoard.entries.map((item) => {
              const c = item.customer;
              return (
                <button
                  key={item.entryId}
                  type="button"
                  onClick={() => onOpenCustomer(c)}
                  className="w-full text-left p-3 rounded-xl border border-stone-200/80 bg-stone-50/50 hover:bg-[#d9eaf0]/50 hover:border-stone-300 transition-colors"
                  title="点击打开客户详情"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {c.customerCode && (
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-stone-200/80 text-stone-700 shrink-0">
                        {c.customerCode}
                      </span>
                    )}
                    <span className="font-semibold text-sm text-stone-900 truncate">
                      {c.companyName || c.contactName || '未命名客户'}
                    </span>
                    {c.companyName && c.contactName && (
                      <span className="text-xs text-stone-500 truncate">{c.contactName}</span>
                    )}
                    <span className="text-[11px] px-2 py-0.5 rounded font-semibold bg-[#146b7d]/10 text-[#0f4c5c] shrink-0">
                      {item.methodKey === 'other' ? item.methodRaw : item.methodLabel}
                    </span>
                    {item.time && (
                      <span className="text-[11px] text-stone-400 shrink-0">{item.time}</span>
                    )}
                  </div>
                  {item.summary && (
                    <div className="text-xs text-stone-500 mt-1 break-words">{item.summary}</div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-stone-900">新增客户统计（按月 / 按日）</h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              今日新增{' '}
              <button
                type="button"
                onClick={() => onNavigateCustomers('ALL', 'ALL', 'ALL', todayStr)}
                className="font-bold text-stone-900 underline"
              >
                {growthStats.todayNewCount}
              </button>{' '}
              位 · 本月（{currentMonthStr}）累计新增{' '}
              <button
                type="button"
                onClick={() => onNavigateCustomers('ALL', 'ALL', 'ALL', currentMonthStr)}
                className="font-bold text-stone-900 underline"
              >
                {growthStats.currentMonthCount}
              </button>{' '}
              位
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-stone-500">查看月份：</span>
            <select
              value={growthStats.activeMonth}
              onChange={(e) => {
                setSelectedGrowthMonth(e.target.value);
                setSelectedGrowthDate('');
              }}
              className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-stone-800 font-medium"
            >
              {growthStats.availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onNavigateCustomers('ALL', 'ALL', 'ALL', growthStats.activeMonth)}
              className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 font-medium"
            >
              该月共 {growthStats.selectedMonthCount} 位
            </button>

            <span className="text-stone-500 ml-1">查看日期：</span>
            <input
              type="date"
              value={selectedGrowthDate}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedGrowthDate(val);
                if (val) setSelectedGrowthMonth(val.slice(0, 7));
              }}
              className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-stone-800 font-medium"
            />
            {selectedGrowthDate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateCustomers('ALL', 'ALL', 'ALL', selectedGrowthDate)}
                  className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 font-medium"
                >
                  该日共 {growthStats.selectedDateCount} 位
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedGrowthDate('')}
                  className="px-2 py-1.5 rounded-xl text-stone-500 hover:bg-stone-100"
                >
                  清除日期
                </button>
              </>
            )}
          </div>
        </div>

        {growthStats.dailyBreakdown.length === 0 ? (
          <div className="py-5 text-center text-xs text-stone-400 bg-stone-50/60 rounded-xl border border-stone-100">
            {selectedGrowthDate || growthStats.activeMonth} 暂无新增客户记录
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {growthStats.dailyBreakdown.map((item) => (
              <button
                key={item.date}
                type="button"
                onClick={() => onNavigateCustomers('ALL', 'ALL', 'ALL', item.date)}
                className="text-left p-2.5 rounded-xl border border-stone-200/80 bg-stone-50/60 hover:bg-stone-100/80 hover:border-stone-300 transition-colors"
                title={`点击查看 ${item.date} 新增的 ${item.count} 位客户`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-stone-600">{item.date.slice(5)}</span>
                  <span className="font-bold text-stone-900">+{item.count}</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full bg-stone-200/80 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#146b7d] rounded-full"
                    style={{
                      width: `${Math.max(15, Math.round((item.count / growthStats.maxDailyCount) * 100))}%`,
                    }}
                  />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div id="daily-followup-list" className="lg:col-span-2 bg-white rounded-2xl border border-stone-200/90 p-4 space-y-3 scroll-mt-4">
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
                const isOverdue = getFollowupStatus(c.nextFollowup, c.stage, c.lastContact) === 'overdue';
                const overdueDays = isOverdue
                  ? Math.max(
                      1,
                      Math.round(
                        (new Date(`${todayStr}T00:00:00`) -
                          new Date(`${c.nextFollowup}T00:00:00`)) /
                          (1000 * 60 * 60 * 24)
                      )
                    )
                  : 0;
                return (
                  <div
                    key={c.id}
                    className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      isOverdue
                        ? 'border-rose-200 bg-rose-50/60'
                        : 'border-stone-200/80 bg-stone-50/50'
                    }`}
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
                          {isOverdue
                            ? `已逾期 ${overdueDays} 天 · ${c.nextFollowup}`
                            : `今日 · ${c.nextFollowup}`}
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
                        onClick={() => onEmail(c)}
                        disabled={!String(c.email || '').trim()}
                        title={String(c.email || '').trim() ? `发邮件给 ${c.email}` : '该客户未填写邮箱'}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-sky-50 flex items-center gap-1"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Email
                      </button>
                      <select
                        aria-label="延后跟进"
                        defaultValue=""
                        onChange={(e) => {
                          const days = Number(e.target.value);
                          e.target.value = '';
                          if (days) onSnooze(c.id, days);
                        }}
                        className="px-2 py-1.5 rounded-lg text-xs font-medium bg-white text-stone-700 border border-stone-200 hover:bg-stone-100 cursor-pointer"
                      >
                        <option value="" disabled>延后</option>
                        <option value="1">延后1天</option>
                        <option value="3">延后3天</option>
                        <option value="7">延后1周</option>
                        <option value="14">延后2周</option>
                        <option value="21">延后3周</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(c)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#146b7d] text-white hover:bg-[#0f4c5c]"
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
  filterCreatedDate,
  setFilterCreatedDate,
  onOpenDrawer,
  onEditCustomer,
  onDeleteCustomer,
  onWhatsApp,
  onEmail,
  onTransfer,
  onMergeCustomer,
}) {
  return (
    <div className="space-y-4 min-w-0 w-full">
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
            <option value="S+">S+ 级（特级高意向）</option>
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

          {filterCreatedDate && (
            <button
              type="button"
              onClick={() => setFilterCreatedDate('')}
              className="px-2.5 py-1.5 rounded-xl border border-stone-300 bg-[#146b7d] text-white font-medium flex items-center gap-1"
            >
              <span>建档：{filterCreatedDate}</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {customers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200/90 py-14 text-center text-xs text-stone-400">
          没有符合当前筛选条件的客户
        </div>
      ) : (
        <div
          className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden w-full"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <table className="w-full text-left border-collapse text-xs table-fixed">
            <colgroup>
              <col className="w-[7%]" /><col className="w-[21%]" /><col className="w-[13%]" />
              <col className="w-[16%]" /><col className="w-[12%]" /><col className="w-[6%]" /><col className="w-[25%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50/80 text-stone-500">
                <th className="py-2.5 px-2 font-semibold whitespace-nowrap">编号</th>
                <th className="py-2.5 px-2 font-semibold whitespace-nowrap">客户公司 / 联系人</th>
                <th className="py-2.5 px-2 font-semibold whitespace-nowrap">国家 / 意向产品</th>
                <th className="py-2.5 px-2 font-semibold whitespace-nowrap">阶段 / 评级</th>
                <th className="py-2.5 px-2 font-semibold whitespace-nowrap">添加 / 下次跟进</th>
                <th className="py-2.5 px-2 font-semibold whitespace-nowrap">归属</th>
                <th className="py-2.5 px-2 font-semibold text-right whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {customers.map((c) => {
                const fStatus = getFollowupStatus(c.nextFollowup, c.stage, c.lastContact);
                return (
                  <tr key={c.id} className="hover:bg-[#d9eaf0] transition-colors">
                    <td className="py-2.5 px-2 font-mono font-semibold text-stone-700 whitespace-nowrap">
                      {c.customerCode || '-'}
                    </td>
                    <td className="py-2.5 px-2">
                      <button
                        type="button"
                        onClick={() => onOpenDrawer(c)}
                        className="font-semibold text-stone-900 hover:underline text-left block truncate max-w-full"
                      >
                        {c.companyName || c.contactName || '未命名客户'}
                      </button>
                      <div className="text-stone-500 mt-0.5 truncate">
                        {[c.contactName, c.jobTitle].filter(Boolean).join(' · ') || '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="text-stone-800 font-medium truncate">{c.country || '-'}</div>
                      <div className="text-stone-500 mt-0.5 truncate">
                        {c.productInterest || '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-medium">
                          {c.stage}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border font-bold ${getTierBadgeStyle(
                            c.tier
                          )}`}
                        >
                          {c.tier} · {c.score}分
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span
                        className={`font-mono block ${
                          fStatus === 'overdue'
                            ? 'text-rose-700 font-semibold'
                            : fStatus === 'today'
                            ? 'text-amber-700 font-semibold'
                            : 'text-stone-600'
                        }`}
                      >
                        {c.nextFollowup || ((c.followups || []).length === 0 ? '待首次接触' : '未定')}
                      </span>
                      <span className="text-[11px] text-stone-400 font-mono block mt-0.5">
                        添加: {getCustomerCreatedDateStr(c)}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-stone-600 whitespace-nowrap">{c.ownerName}</td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenDrawer(c)}
                          className="px-2 py-1 rounded-lg bg-[#146b7d] text-white hover:bg-[#0f4c5c] font-medium"
                        >
                          跟进
                        </button>
                        <button
                          type="button"
                          onClick={() => onWhatsApp(c)}
                          className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                          title="发起 WhatsApp"
                        >
                          WA
                        </button>
                        <button
                          type="button"
                          onClick={() => onEmail(c)}
                          disabled={!String(c.email || '').trim()}
                          className="px-2 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 disabled:opacity-40 disabled:cursor-not-allowed"
                          title={String(c.email || '').trim() ? `发邮件给 ${c.email}` : '该客户未填写邮箱'}
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditCustomer(c)}
                          className="p-1 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100"
                          title="编辑档案"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onTransfer(c)}
                          className="p-1 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100"
                          title="转移归属"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onMergeCustomer(c)}
                            className="px-2 py-1 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 font-medium"
                            title="合并重复客户（管理员）"
                          >
                            合并
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteCustomer(c)}
                          className="p-1 rounded-lg border border-stone-200 text-rose-600 hover:bg-rose-50"
                          title="删除客户"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 视图 3：Excel 导入与导出中心
// ============================================================================

function ExcelCenterView({ customers = [], currentProfile, xlsxReady, onImportRows, showToast }) {
  const fileInputRef = useRef(null);

  const handleExport = () => {
    const headers = [
      '客户编号',
      '公司名称',
      '联系人',
      '职位',
      '电话/WhatsApp',
      '邮箱',
      '国家/地区',
      '意向产品',
      '预估采购数量',
      '客户来源',
      '跟进阶段',
      '客户评分',
      '评级',
      '下次跟进日期',
      '归属业务员',
      'Website',
      'LinkedIn',
      'WhatsApp',
      'Facebook',
      'Instagram',
    ];
    const rows = (customers || []).map((c) => [
      c.customerCode || '',
      c.companyName || '',
      c.contactName || '',
      c.jobTitle || '',
      c.phone || '',
      c.email || '',
      c.country || '',
      c.productInterest || '',
      c.estimatedQuantity || '',
      c.source || '',
      c.stage || '',
      c.score ?? '',
      c.tier || '',
      c.nextFollowup || '',
      c.ownerName || '',
      c.website || '',
      c.linkedin || '',
      c.whatsapp || '',
      c.facebook || '',
      c.instagram || '',
    ]);

    if (xlsxReady && window.XLSX) {
      const wb = window.XLSX.utils.book_new();
      const ws = window.XLSX.utils.aoa_to_sheet([headers, ...rows]);
      window.XLSX.utils.book_append_sheet(wb, ws, '客户档案');
      window.XLSX.writeFile(wb, `GlobalTradeCRM_客户导出_${getTodayStr()}.xlsx`);
      showToast(`已导出 ${rows.length} 条客户数据（XLSX）`);
      return;
    }

    const csvContent =
      '\ufeff' +
      [headers, ...rows]
        .map((line) => line.map((cell) => escapeCsvCell(cell)).join(','))
        .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GlobalTradeCRM_客户导出_${getTodayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已导出 ${rows.length} 条客户数据（CSV）`);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const isCsv = /\.csv$/i.test(file.name) || file.type === 'text/csv';
      if (isCsv) {
        // Decode CSV ourselves: SheetJS guesses a Western codepage for
        // BOM-less CSV bytes and mojibakes Chinese headers.
        const rows = parseCsvText(decodeCsvBuffer(await file.arrayBuffer()));
        if (rows.length === 0) {
          showToast('表格内容为空或缺少数据行', 'warning');
          return;
        }
        onImportRows(rows);
      } else if (xlsxReady && window.XLSX) {
        const buffer = await file.arrayBuffer();
        const wb = window.XLSX.read(buffer, { type: 'array' });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const jsonRows = window.XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
        onImportRows(jsonRows);
      } else {
        showToast('Excel 解析组件尚未加载完成，请稍后重试', 'warning');
      }
    } catch (err) {
      console.error('导入表格失败：', err);
      showToast('表格解析失败，请检查文件格式', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200/90 p-5 space-y-4">
      <div>
        <h2 className="text-base font-bold text-stone-900">Excel 导入与导出</h2>
        <p className="text-xs text-stone-500 mt-0.5">
          当前账号（{currentProfile?.name || '当前用户'}）可见客户共 {customers.length} 条，支持批量导入或导出备份。
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          onClick={handleExport}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#146b7d] hover:bg-[#0f4c5c] text-white cursor-pointer"
        >
          导出当前客户表格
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
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 cursor-pointer"
        >
          导入 Excel / CSV 表格
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 视图 4：成员与归属审批中心
// ============================================================================

function PermissionsCenterView({
  isAdmin,
  currentProfile,
  teamMembers,
  customers,
  transferRequests,
  onApprove,
  onReject,
  onOpenRegister,
}) {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200/90 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-stone-900">成员权限与客户归属审批</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            当前登录：{currentProfile?.name}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenRegister}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#146b7d] hover:bg-[#0f4c5c] text-white"
        >
          成员与模板管理
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/90 p-4 space-y-3">
        <h3 className="text-sm font-bold text-stone-900">团队成员列表</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {teamMembers.map((member) => {
            const count = customers.filter((c) => c.ownerId === member.id).length;
            const active = member.id === currentProfile?.id;
            return (
              <div
                key={member.id}
                className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                  active ? 'border-stone-800 bg-stone-50' : 'border-stone-200/80 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-stone-900">{member.name}</span>
                </div>
                <div className="text-stone-500">{member.role === 'ADMIN' ? '管理员' : '业务员'}{member.isActive === false ? ' · 已停用' : ''}{active ? ' · 当前登录' : ''}</div>
                {member.email && <div className="text-stone-500 truncate">{member.email}</div>}
                <div className="text-stone-500">名下客户：{count} 位</div>
                {member.region && <div className="text-stone-500">负责区域：{member.region}</div>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200/90 p-4 space-y-3">
        <h3 className="text-sm font-bold text-stone-900">客户归属转移审批记录</h3>
        {transferRequests.length === 0 ? (
          <div className="py-8 text-center text-xs text-stone-400">暂无归属转移申请</div>
        ) : (
          <div className="space-y-2">
            {transferRequests.map((req) => (
              <div
                key={req.id}
                className="p-3 rounded-xl border border-stone-200/80 bg-stone-50/50 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-stone-900">
                    {req.customerName}：{req.fromOwnerName} → {req.toOwnerName}
                  </div>
                  <div className="text-stone-500 mt-0.5">
                    申请日期：{req.createdAt}
                    {req.reason ? ` · 原因：${req.reason}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {req.status === 'PENDING' && isAdmin ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onApprove(req.id)}
                        className="px-3 py-1 rounded-lg bg-[#146b7d] text-white font-semibold hover:bg-[#0f4c5c]"
                      >
                        批准
                      </button>
                      <button
                        type="button"
                        onClick={() => onReject(req.id)}
                        className="px-3 py-1 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                      >
                        驳回
                      </button>
                    </>
                  ) : (
                    <span
                      className={`px-2.5 py-1 rounded-lg font-semibold ${
                        req.status === 'APPROVED'
                          ? 'bg-emerald-50 text-emerald-700'
                          : req.status === 'REJECTED'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {req.status === 'APPROVED'
                        ? '已批准'
                        : req.status === 'REJECTED'
                        ? '已驳回'
                        : '待管理员审批'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 弹窗与抽屉组件：录入/编辑客户、跟进抽屉、归属转移、账号与模板设置、规则配置
// ============================================================================

function CustomerFormModal({
  customer,
  currentProfile,
  scoringDimensions,
  codeRules,
  customFieldsConfig,
  existingCustomers,
  usedCodesHistory,
  isAdmin = false,
  zIndexClass = 'z-50',
  onClose,
  onSave,
}) {
  const isEditing = Boolean(customer);
  const [formState, setFormState] = useState(() => {
    if (customer) {
      return {
        customerCode: customer.customerCode || '',
        companyName: customer.companyName || '',
        contactName: customer.contactName || '',
        jobTitle: customer.jobTitle || '',
        phone: customer.phone || '',
        email: customer.email || '',
        website: customer.website || '',
        linkedin: customer.linkedin || '',
        whatsapp: customer.whatsapp || '',
        facebook: customer.facebook || '',
        instagram: customer.instagram || '',
        country: customer.country || '',
        productInterest: customer.productInterest || '',
        estimatedQuantity: customer.estimatedQuantity || '',
        source: customer.source || SOURCES[0],
        stage: customer.stage || STAGES[0].id,
        createdAt: getCustomerCreatedDateStr(customer),
        nextFollowup: customer.nextFollowup || '',
        manualSuperTier: customer.tier === 'S+' || Boolean(customer.manualSuperTier),
        notes: customer.notes || '',
        customValues: customer.customValues || {},
        scoringSelections:
          customer.scoringSelections && Object.keys(customer.scoringSelections).length > 0
            ? customer.scoringSelections
            : getDefaultSelectionsForDimensions(scoringDimensions),
      };
    }
    return {
      customerCode: '',
      companyName: '',
      contactName: '',
      jobTitle: '',
      phone: '',
      email: '',
      website: '',
      linkedin: '',
      whatsapp: '',
      facebook: '',
      instagram: '',
      country: '',
      productInterest: '',
      estimatedQuantity: '',
      source: SOURCES[0],
      stage: STAGES[0].id,
      createdAt: getTodayStr(),
      nextFollowup: '',
      manualSuperTier: false,
      notes: '',
      customValues: {},
      scoringSelections: getDefaultSelectionsForDimensions(scoringDimensions),
    };
  });

  const [isCodeManuallyEdited, setIsCodeManuallyEdited] = useState(false);

  const autoGeneratedCode = useMemo(() => {
    if (isEditing) return customer?.customerCode || '';
    const resolved = resolveCountryRule(formState.country, codeRules);
    return allocateNextCode(
      resolved.code, codeRules.digits,
      getAllAllocatedCodes(existingCustomers || [], usedCodesHistory)
    ).code;
  }, [isEditing, customer, formState.country, codeRules, existingCustomers, usedCodesHistory]);

  useEffect(() => {
    if (!isEditing && !isCodeManuallyEdited) {
      setFormState((prev) => ({ ...prev, customerCode: autoGeneratedCode }));
    }
  }, [isEditing, isCodeManuallyEdited, autoGeneratedCode]);

  const liveScore = useMemo(
    () => computeScoreFromSelections(formState.scoringSelections, scoringDimensions),
    [formState.scoringSelections, scoringDimensions]
  );
  const liveTier = formState.manualSuperTier ? 'S+' : calculateTierFromScore(liveScore);

  const duplicateMatches = useMemo(
    () => findDuplicateMatches(formState, existingCustomers, isEditing ? customer?.id : null),
    [existingCustomers, isEditing, customer, formState.companyName, formState.phone, formState.email]
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formState);
  };

  const orderedFieldIds = (() => {
    const base = [...(customFieldsConfig?.fieldOrder || DEFAULT_FORM_FIELD_ORDER)];
    const linkIds = CUSTOMER_LINK_FIELDS.map((f) => f.id);
    const withoutLinks = base.filter((id) => !linkIds.includes(id));
    const emailIdx = withoutLinks.indexOf('email');
    withoutLinks.splice(emailIdx >= 0 ? emailIdx + 1 : withoutLinks.length, 0, ...linkIds);
    base.length = 0;
    base.push(...withoutLinks);
    if (!base.includes('createdAt')) base.push('createdAt');
    if (!base.includes('nextFollowup')) {
      base.splice(base.indexOf('createdAt') + 1, 0, 'nextFollowup');
    }
    return base;
  })();
  const customFieldDefs = customFieldsConfig?.customFields || [];
  const builtInOverrides = customFieldsConfig?.builtInOverrides || {};

  const getFieldMeta = (id) => {
    const def = BUILTIN_FIELD_DEFAULTS[id] || { label: id, placeholder: '' };
    const ov = builtInOverrides[id] || {};
    return {
      label: (ov.label && ov.label.trim()) || def.label,
      placeholder: ov.placeholder !== undefined && ov.placeholder !== '' ? ov.placeholder : def.placeholder,
    };
  };

  const renderFieldById = (fieldId) => {
    const customDef = customFieldDefs.find((f) => f.id === fieldId);
    if (customDef) {
      return (
        <div key={customDef.id}>
          <label className="block font-medium text-stone-700 mb-1">{customDef.label}</label>
          <input
            type="text"
            value={formState.customValues?.[customDef.id] || ''}
            onChange={(e) =>
              setFormState((prev) => ({
                ...prev,
                customValues: { ...(prev.customValues || {}), [customDef.id]: e.target.value },
              }))
            }
            placeholder={customDef.placeholder || ''}
            className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
          />
        </div>
      );
    }

    switch (fieldId) {
      case 'customerCode': {
        const meta = getFieldMeta('customerCode');
        return (
          <div key="customerCode">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              value={formState.customerCode}
              readOnly={!isAdmin}
              title={isAdmin ? '管理员可改编号' : '编号由系统自动生成，业务员不可修改'}
              onChange={(e) => {
                if (!isAdmin) return;
                setIsCodeManuallyEdited(true);
                setFormState((prev) => ({ ...prev, customerCode: e.target.value }));
              }}
              placeholder={autoGeneratedCode || meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white text-stone-800 font-mono font-semibold"
            />
          </div>
        );
      }
      case 'companyName': {
        const meta = getFieldMeta('companyName');
        return (
          <div key="companyName">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              value={formState.companyName}
              onChange={(e) => setFormState((prev) => ({ ...prev, companyName: e.target.value }))}
              placeholder={meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      case 'contactName': {
        const meta = getFieldMeta('contactName');
        return (
          <div key="contactName">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              value={formState.contactName}
              onChange={(e) => setFormState((prev) => ({ ...prev, contactName: e.target.value }))}
              placeholder={meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      case 'jobTitle': {
        const meta = getFieldMeta('jobTitle');
        return (
          <div key="jobTitle">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              value={formState.jobTitle}
              onChange={(e) => setFormState((prev) => ({ ...prev, jobTitle: e.target.value }))}
              placeholder={meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      case 'phone': {
        const meta = getFieldMeta('phone');
        return (
          <div key="phone">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              value={formState.phone}
              onChange={(e) => setFormState((prev) => ({ ...prev, phone: e.target.value }))}
              placeholder={meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      case 'email': {
        const meta = getFieldMeta('email');
        return (
          <div key="email">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              value={formState.email}
              onChange={(e) => setFormState((prev) => ({ ...prev, email: e.target.value }))}
              placeholder={meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      case 'country': {
        const meta = getFieldMeta('country');
        return (
          <div key="country">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              list="world-countries-datalist"
              value={formState.country}
              onChange={(e) => setFormState((prev) => ({ ...prev, country: e.target.value }))}
              placeholder={meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
            <datalist id="world-countries-datalist">
              {WORLD_COUNTRY_ENTRIES.map((entry) => (
                <option key={entry.code} value={entry.name} />
              ))}
            </datalist>
          </div>
        );
      }
      case 'productInterest': {
        const meta = getFieldMeta('productInterest');
        return (
          <div key="productInterest">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              value={formState.productInterest}
              onChange={(e) => setFormState((prev) => ({ ...prev, productInterest: e.target.value }))}
              placeholder={meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      case 'estimatedQuantity': {
        const meta = getFieldMeta('estimatedQuantity');
        return (
          <div key="estimatedQuantity">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              value={formState.estimatedQuantity}
              onChange={(e) => setFormState((prev) => ({ ...prev, estimatedQuantity: e.target.value }))}
              placeholder={meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      case 'source': {
        const meta = getFieldMeta('source');
        return (
          <div key="source">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <select
              value={formState.source}
              onChange={(e) => setFormState((prev) => ({ ...prev, source: e.target.value }))}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            >
              {SOURCES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        );
      }
      case 'stage': {
        const meta = getFieldMeta('stage');
        return (
          <div key="stage">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <select
              value={formState.stage}
              onChange={(e) => setFormState((prev) => ({ ...prev, stage: e.target.value }))}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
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
      case 'createdAt': {
        const meta = getFieldMeta('createdAt');
        return (
          <div key="createdAt">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="date"
              value={formState.createdAt}
              onChange={(e) => setFormState((prev) => ({ ...prev, createdAt: e.target.value }))}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      case 'nextFollowup': {
        const meta = getFieldMeta('nextFollowup');
        return (
          <div key="nextFollowup">
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="date"
              value={formState.nextFollowup}
              onChange={(e) => setFormState((prev) => ({ ...prev, nextFollowup: e.target.value }))}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      case 'website':
      case 'linkedin':
      case 'whatsapp':
      case 'facebook':
      case 'instagram': {
        const meta = getFieldMeta(fieldId);
        return (
          <div key={fieldId}>
            <label className="block font-medium text-stone-700 mb-1">{meta.label}</label>
            <input
              type="text"
              value={formState[fieldId] || ''}
              onChange={(e) => setFormState((prev) => ({ ...prev, [fieldId]: e.target.value }))}
              placeholder={meta.placeholder}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} bg-[#0f4c5c]/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto`}
    >
      <div
        className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[88dvh] overflow-y-auto overscroll-contain my-auto"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-stone-100 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-base font-bold text-stone-900">
              {isEditing ? '编辑客户档案' : '录入新客户'}
            </h3>
            <p className="text-xs text-stone-400">
              归属人：{customer?.ownerName || currentProfile?.name || '当前账号'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-stone-400 hover:text-stone-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5 text-xs">
          {duplicateMatches.length > 0 && (
            <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 space-y-1">
              <div className="font-semibold">检测到疑似重复客户（请确认是否重复建档）：</div>
              {duplicateMatches.slice(0, 3).map((m) => (
                <div key={m.id} className="text-[11px]">
                  · <span className="font-mono font-semibold">{m.customerCode || '-'}</span>{' '}
                  {m.companyName}（匹配：{m.reasons.join('、')} · 归属：{m.ownerName || '-'}）
                </div>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {orderedFieldIds.map((id) => renderFieldById(id))}
          </div>

          <div className="p-4 rounded-xl border border-stone-200/90 bg-stone-50/60 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-stone-800">客户意向评分</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFormState((prev) => ({
                      ...prev,
                      manualSuperTier: !prev.manualSuperTier,
                    }))
                  }
                  className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors ${
                    formState.manualSuperTier
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-white text-stone-700 border-stone-200 hover:border-rose-300 hover:text-rose-700'
                  }`}
                >
                  {formState.manualSuperTier ? '✓ 已手动直选 S+ 级' : '手动直选 S+ 级'}
                </button>
                <span className={`px-2.5 py-0.5 rounded border font-bold ${getTierBadgeStyle(liveTier)}`}>
                  {formState.manualSuperTier ? `S+ 级 · 手动直选 (${liveScore}分)` : `${liveTier} 级 · ${liveScore} 分`}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(scoringDimensions || []).map((dim) => (
                <div key={dim.id}>
                  <label className="block font-medium text-stone-600 mb-1">{dim.title}</label>
                  <select
                    value={formState.scoringSelections?.[dim.id] || ''}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        scoringSelections: {
                          ...(prev.scoringSelections || {}),
                          [dim.id]: e.target.value,
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white"
                  >
                    {(dim.options || []).map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} ({opt.points}分)
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">客户背景与跟进备注</label>
            <textarea
              rows={3}
              value={formState.notes}
              onChange={(e) => setFormState((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="记录客户背景、关键需求、报价要点或重点标记..."
              className="w-full p-3 border border-stone-200 rounded-xl bg-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-stone-600 hover:bg-stone-100 font-medium"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#146b7d] hover:bg-[#0f4c5c] text-white font-semibold"
            >
              {isEditing ? '保存修改' : '保存客户档案'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


// 客户附件：文件存 Supabase Storage 私有桶，元数据存 customer_attachments 表。
// migration 005 未执行时显示开通提示，不影响客户资料其他部分。
function CustomerAttachments({ customer, supabaseClient, currentProfile, isAdmin, showToast }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null); // {item,kind,url,text,loading,error}
  const fileRef = useRef(null);
  const canManage = isAdmin || customer?.ownerId === currentProfile?.id;

  const load = async () => {
    if (!supabaseClient || !customer?.id) { setLoading(false); return; }
    setLoading(true);
    const { data, error: err } = await supabaseClient
      .from('customer_attachments')
      .select('*')
      .eq('customer_id', customer.id)
      .order('created_at', { ascending: false });
    setLoading(false);
    if (err) {
      setError(isAttachmentsBackendMissing(err) ? ATTACHMENTS_SETUP_HINT : `附件加载失败：${err.message}`);
      setItems([]);
      return;
    }
    setError('');
    setItems(data || []);
  };

  useEffect(() => { load(); }, [customer?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUpload = async (fileList) => {
    const files = [...(fileList || [])];
    if (!files.length) return;
    if (!canManage) { showToast?.('只有管理员或客户负责人可以上传附件。', 'error'); return; }
    setBusy(true);
    for (const file of files) {
      const invalid = validateAttachmentFile(file);
      if (invalid) { showToast?.(invalid, 'error'); continue; }
      const path = buildAttachmentPath(customer.id, file.name, newId('att'));
      const { error: upErr } = await supabaseClient.storage
        .from(ATTACHMENTS_BUCKET)
        .upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (upErr) {
        showToast?.(isAttachmentsBackendMissing(upErr) ? ATTACHMENTS_SETUP_HINT : `上传失败：${upErr.message}`, 'error');
        continue;
      }
      const { error: metaErr } = await supabaseClient.from('customer_attachments').insert({
        customer_id: customer.id,
        file_name: file.name,
        storage_path: path,
        file_size: file.size,
        mime_type: file.type || '',
        uploaded_by: currentProfile?.id || null,
        uploaded_by_name: currentProfile?.name || '',
      });
      if (metaErr) {
        // 元数据没写进去就删掉刚传的文件，不留孤儿文件。
        await supabaseClient.storage.from(ATTACHMENTS_BUCKET).remove([path]).catch(() => {});
        showToast?.(isAttachmentsBackendMissing(metaErr) ? ATTACHMENTS_SETUP_HINT : `附件记录保存失败：${metaErr.message}`, 'error');
        continue;
      }
      showToast?.(`已上传附件：${file.name}`);
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
    load();
  };

  const handleDownload = async (item) => {
    const { data, error: err } = await supabaseClient.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUrl(item.storage_path, 300, { download: item.file_name });
    if (err || !data?.signedUrl) {
      showToast?.(`下载失败：${err?.message || '无法生成下载链接'}`, 'error');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener');
  };

  const handlePreview = async (item) => {
    const kind = attachmentPreviewKind(item.file_name, item.mime_type);
    if (kind === 'none') {
      setPreview({ item, kind, url: '', text: '', loading: false, error: '' });
      return;
    }
    setPreview({ item, kind, url: '', text: '', loading: true, error: '' });
    const { data, error: err } = await supabaseClient.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUrl(item.storage_path, ATTACHMENT_PREVIEW_URL_SECONDS);
    if (err || !data?.signedUrl) {
      setPreview({ item, kind, url: '', text: '', loading: false, error: `预览链接生成失败：${err?.message || '未知错误'}，可点下载查看。` });
      return;
    }
    if (kind === 'text') {
      try {
        const resp = await fetch(data.signedUrl);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const full = await resp.text();
        const LIMIT = 200000;
        setPreview({ item, kind, url: data.signedUrl, loading: false, error: '',
          text: full.length > LIMIT ? `${full.slice(0, LIMIT)}\n\n……（内容较长，仅预览前部分，完整内容请下载）` : full });
      } catch (e) {
        setPreview({ item, kind, url: data.signedUrl, text: '', loading: false, error: `文本预览失败：${e.message}，可点下载查看。` });
      }
      return;
    }
    setPreview({ item, kind, url: data.signedUrl, text: '', loading: false, error: '' });
  };

  useEffect(() => {
    if (!preview) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setPreview(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview]);

  const handleDelete = async (item) => {
    if (!canManage) { showToast?.('只有管理员或客户负责人可以删除附件。', 'error'); return; }
    if (!window.confirm(`永久删除附件「${item.file_name}」？删除后不能恢复。`)) return;
    setBusy(true);
    const { error: err } = await supabaseClient
      .from('customer_attachments').delete().eq('id', item.id);
    if (err) {
      setBusy(false);
      showToast?.(`删除失败：${err.message}`, 'error');
      return;
    }
    const { error: rmErr } = await supabaseClient.storage
      .from(ATTACHMENTS_BUCKET).remove([item.storage_path]);
    setBusy(false);
    showToast?.(rmErr ? '附件记录已删除，云端文件清理失败，请联系管理员。' : `已删除附件：${item.file_name}`,
      rmErr ? 'error' : 'success');
    load();
  };

  return (
    <div className="p-4 rounded-xl border border-stone-200/90 bg-white space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-stone-900 flex items-center gap-1.5">
          <Paperclip className="w-4 h-4 text-stone-600" />
          <span>附件（{items.length}）</span>
        </div>
        {canManage && (
          <>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={ATTACHMENT_ACCEPT}
              className="hidden"
              onChange={(e) => handleUpload(e.target.files)}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="px-3 py-1.5 rounded-xl bg-[#146b7d] text-white font-medium disabled:opacity-50 flex items-center gap-1"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{busy ? '处理中…' : '上传附件'}</span>
            </button>
          </>
        )}
      </div>
      <p className="text-stone-400">方案、图纸、报价单存这里，跟着客户走。单文件上限 20MB，支持 PDF、Word、Excel、PPT、图片、ZIP、DWG/DXF。</p>
      {error && <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 leading-relaxed">{error}</div>}
      {loading ? (
        <div className="py-4 text-center text-stone-400">附件加载中…</div>
      ) : !error && items.length === 0 ? (
        <div className="py-4 text-center text-stone-400">暂无附件，点右上角上传。</div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-2 p-2.5 rounded-lg border border-stone-200/80 hover:bg-stone-50">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-stone-800 truncate" title={item.file_name}>{item.file_name}</div>
                <div className="text-stone-400 mt-0.5">
                  {formatFileSize(item.file_size)}
                  {' · '}{String(item.created_at || '').slice(0, 16).replace('T', ' ')}
                  {item.uploaded_by_name ? ` · ${item.uploaded_by_name}` : ''}
                </div>
              </div>
              <button type="button" onClick={() => handlePreview(item)}
                className="px-2.5 py-1.5 rounded-lg bg-[#146b7d] text-white hover:bg-[#0f4c5c] font-medium flex items-center gap-1 shrink-0">
                <Eye className="w-3.5 h-3.5" /><span>打开</span>
              </button>
              <button type="button" onClick={() => handleDownload(item)}
                className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 font-medium flex items-center gap-1 shrink-0">
                <Download className="w-3.5 h-3.5" /><span>下载</span>
              </button>
              {canManage && (
                <button type="button" disabled={busy} onClick={() => handleDelete(item)}
                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 font-medium shrink-0 disabled:opacity-50">
                  删除
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {preview && (
        <div className="fixed inset-0 z-[80] bg-[#0f4c5c]/60 flex items-center justify-center p-3 sm:p-6" onClick={() => setPreview(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[92vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-4 py-3 border-b border-stone-200">
              <div className="min-w-0 flex-1">
                <div className="font-bold text-stone-900 truncate" title={preview.item.file_name}>{preview.item.file_name}</div>
                <div className="text-stone-400">{formatFileSize(preview.item.file_size)} · CRM内预览</div>
              </div>
              <button type="button" onClick={() => handleDownload(preview.item)}
                className="px-3 py-1.5 rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 font-medium flex items-center gap-1 shrink-0">
                <Download className="w-3.5 h-3.5" /><span>下载</span>
              </button>
              <button type="button" onClick={() => setPreview(null)} aria-label="关闭预览"
                className="px-3 py-1.5 rounded-lg bg-[#146b7d] text-white hover:bg-[#0f4c5c] font-medium flex items-center gap-1 shrink-0">
                <X className="w-3.5 h-3.5" /><span>关闭</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 bg-stone-100">
              {preview.loading ? (
                <div className="h-full flex items-center justify-center text-stone-500">预览加载中…</div>
              ) : preview.error ? (
                <div className="h-full flex items-center justify-center p-6 text-center text-stone-600 leading-relaxed">{preview.error}</div>
              ) : preview.kind === 'pdf' ? (
                <iframe title={preview.item.file_name} src={preview.url} className="w-full h-full border-0 bg-white" />
              ) : preview.kind === 'image' ? (
                <div className="h-full overflow-auto flex items-center justify-center p-4">
                  <img src={preview.url} alt={preview.item.file_name} className="max-w-full max-h-full object-contain bg-white shadow" />
                </div>
              ) : preview.kind === 'text' ? (
                <pre className="h-full overflow-auto p-4 bg-white text-stone-800 whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed">{preview.text}</pre>
              ) : (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3">
                  <Paperclip className="w-10 h-10 text-stone-400" />
                  <div className="text-stone-700 leading-relaxed">这种格式（Word / Excel / PPT / DWG 等）浏览器里不能直接预览。<br />请点右上角「下载」后用对应软件打开。PDF、图片、TXT/CSV 可在 CRM 内直接打开。</div>
                  <button type="button" onClick={() => handleDownload(preview.item)}
                    className="px-4 py-2 rounded-xl bg-[#146b7d] text-white hover:bg-[#0f4c5c] font-semibold flex items-center gap-1">
                    <Download className="w-4 h-4" /><span>下载文件</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CustomerDetailDrawer({
  customer,
  followupMethods = FOLLOWUP_METHODS,
  onAddFollowupMethod,
  onClose,
  onEdit,
  onDelete,
  onWhatsApp,
  onEmail,
  onTransfer,
  onAddFollowup,
  onUpdateFollowup,
  onDeleteFollowup,
  onSetNextFollowup,
  supabaseClient,
  currentProfile,
  isAdmin,
  showToast,
}) {
  const [followupDateTime, setFollowupDateTime] = useState(getCurrentDateTimeLocalStr());
  const [method, setMethod] = useState(followupMethods?.[0] || FOLLOWUP_METHODS[0]);
  const [stageAfter, setStageAfter] = useState(customer?.stage || STAGES[0].id);
  const [summary, setSummary] = useState('');
  const [nextDate, setNextDate] = useState(defaultNextFollowupDate(customer?.nextFollowup, undefined, !(customer?.followups?.length)));
  const [isAddingMethod, setIsAddingMethod] = useState(false);
  const [customMethodInput, setCustomMethodInput] = useState('');
  const [followupSortOrder, setFollowupSortOrder] = useState('desc');
  const [editingFollowupId, setEditingFollowupId] = useState(null);
  const [editFollowupDraft, setEditFollowupDraft] = useState({
    followupDateTime: '',
    method: '',
    stageAfter: '',
    summary: '',
    nextDate: '',
  });
  const [deletingFollowupId, setDeletingFollowupId] = useState(null);

  const sortedFollowups = useMemo(() => {
    const list = [...(customer?.followups || [])];
    list.sort((a, b) => {
      const da = String(a?.date || '');
      const db = String(b?.date || '');
      return followupSortOrder === 'asc' ? da.localeCompare(db) : db.localeCompare(da);
    });
    return list;
  }, [customer?.followups, followupSortOrder]);

  const startEditFollowup = (item) => {
    const rawDate = String(item.date || '').trim();
    const dtVal = rawDate.includes(' ')
      ? rawDate.replace(' ', 'T').slice(0, 16)
      : rawDate.includes('T')
      ? rawDate.slice(0, 16)
      : `${rawDate || getTodayStr()}T09:00`;
    setEditingFollowupId(item.id);
    setDeletingFollowupId(null);
    setEditFollowupDraft({
      followupDateTime: dtVal,
      method: normalizeFollowupMethod(item.method) || followupMethods[0] || FOLLOWUP_METHODS[0],
      stageAfter: item.stageAfter || customer?.stage || STAGES[0].id,
      summary: item.summary || '',
      nextDate: item.nextDate || '',
    });
  };

  useEffect(() => {
    setStageAfter(customer?.stage || STAGES[0].id);
    setNextDate(defaultNextFollowupDate(customer?.nextFollowup, undefined, !(customer?.followups?.length)));
  }, [customer]);

  const handleSubmit = (e) => {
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

  return (
    <div className="fixed inset-0 z-50 bg-[#0f4c5c]/40 flex justify-end">
      <div className="bg-white w-full max-w-xl h-dvh sm:h-full shadow-2xl border-l border-stone-200 flex flex-col overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-stone-100 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {customer.customerCode && (
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                  {customer.customerCode}
                </span>
              )}
              <h3 className="text-base font-bold text-stone-900 truncate">
                {customer.companyName || customer.contactName || '未命名客户'}
              </h3>
            </div>
            <p className="text-xs text-stone-400 mt-0.5 truncate">
              {[customer.contactName, customer.country, `归属：${customer.ownerName}`]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg border border-stone-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-5 flex-1 text-xs"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onWhatsApp(customer)}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 font-medium"
            >
              WhatsApp 联系
            </button>
            <button
              type="button"
              onClick={() => onEmail(customer)}
              disabled={!String(customer.email || '').trim()}
              title={String(customer.email || '').trim() ? `发邮件给 ${customer.email}` : '该客户未填写邮箱'}
              className="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 font-medium flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-sky-50"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email 联系</span>
            </button>
            <button
              type="button"
              onClick={() => onEdit(customer)}
              className="px-3 py-1.5 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-100 font-medium flex items-center gap-1"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>编辑档案</span>
            </button>
            <button
              type="button"
              onClick={() => onTransfer(customer)}
              className="px-3 py-1.5 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-100 font-medium flex items-center gap-1"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>转移归属</span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(customer)}
              className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 font-medium flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>删除</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-stone-50/60 border border-stone-200/80">
            <div>
              <span className="text-stone-400">联系人：</span>
              <span className="text-stone-800 font-medium">
                {[customer.contactName, customer.jobTitle].filter(Boolean).join(' · ') || '-'}
              </span>
            </div>
            <div>
              <span className="text-stone-400">评级分数：</span>
              <span className="font-bold text-stone-800">
                {customer.tier} 级（{customer.score} 分）
              </span>
            </div>
            <div>
              <span className="text-stone-400">电话/WA：</span>
              <span className="text-stone-800">{customer.phone || '-'}</span>
            </div>
            <div>
              <span className="text-stone-400">邮箱：</span>
              <span className="text-stone-800">{customer.email || '-'}</span>
            </div>
            {filledCustomerLinks(customer).map((link) => (
              <div key={link.id} className="min-w-0">
                <span className="text-stone-400">{link.label}：</span>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#146b7d] hover:underline break-all"
                >
                  {link.value}
                </a>
              </div>
            ))}
            <div>
              <span className="text-stone-400">意向产品：</span>
              <span className="text-stone-800">{customer.productInterest || '-'}</span>
            </div>
            <div>
              <span className="text-stone-400">下次跟进：</span>
              <input
                type="date"
                aria-label="下次跟进日期"
                value={customer.nextFollowup || ''}
                onChange={(e) => onSetNextFollowup?.(customer.id, e.target.value)}
                className="font-mono text-stone-800 bg-white border border-stone-200 rounded-lg px-1.5 py-0.5"
              />
              {!customer.nextFollowup && (
                <span className="text-stone-500 ml-1.5">
                  {(customer.followups || []).length === 0 ? '待首次接触' : '未定'}
                </span>
              )}
            </div>
            {customer.notes && (
              <div className="sm:col-span-2 pt-2 border-t border-stone-200/70 text-stone-700 leading-relaxed">
                <span className="text-stone-400">备注：</span>
                {customer.notes}
              </div>
            )}
          </div>

          <CustomerAttachments
            customer={customer}
            supabaseClient={supabaseClient}
            currentProfile={currentProfile}
            isAdmin={isAdmin}
            showToast={showToast}
          />

          <form
            onSubmit={handleSubmit}
            className="p-4 rounded-xl border border-stone-200/90 bg-white space-y-3"
          >
            <div className="font-bold text-stone-900 flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-stone-600" />
              <span>新增跟进记录</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-stone-500 mb-1">跟进时间</label>
                <input
                  type="datetime-local"
                  value={followupDateTime}
                  onChange={(e) => setFollowupDateTime(e.target.value)}
                  className="w-full h-9 px-2.5 border border-stone-200 rounded-lg bg-stone-50/70"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-stone-500">跟进方式</label>
                  <button
                    type="button"
                    onClick={() => setIsAddingMethod((v) => !v)}
                    className="text-[11px] text-stone-700 hover:underline font-medium"
                  >
                    {isAddingMethod ? '取消' : '+ 添加方式'}
                  </button>
                </div>
                {isAddingMethod ? (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={customMethodInput}
                      onChange={(e) => setCustomMethodInput(e.target.value)}
                      placeholder="如 Zalo / Telegram"
                      className="flex-1 h-9 px-2.5 border border-stone-200 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const added = onAddFollowupMethod(customMethodInput);
                        if (added) {
                          setMethod(added);
                          setCustomMethodInput('');
                          setIsAddingMethod(false);
                        }
                      }}
                      className="px-2.5 h-9 rounded-lg bg-[#146b7d] text-white font-semibold"
                    >
                      确定
                    </button>
                  </div>
                ) : (
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                    className="w-full h-9 px-2.5 border border-stone-200 rounded-lg bg-stone-50/70"
                  >
                    {(followupMethods || FOLLOWUP_METHODS).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-stone-500 mb-1">更新后阶段</label>
                <select
                  value={stageAfter}
                  onChange={(e) => setStageAfter(e.target.value)}
                  className="w-full h-9 px-2.5 border border-stone-200 rounded-lg bg-stone-50/70"
                >
                  {STAGES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-stone-500 mb-1">下次跟进日期（可留空）</label>
                <input
                  type="date"
                  value={nextDate}
                  onChange={(e) => setNextDate(e.target.value)}
                  className="w-full h-9 px-2.5 border border-stone-200 rounded-lg bg-stone-50/70"
                />
              </div>
            </div>

            <div>
              <label className="block text-stone-500 mb-1">沟通内容摘要 *</label>
              <textarea
                rows={3}
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="填写本次沟通要点、客户反馈与下一步计划..."
                className="w-full p-2.5 border border-stone-200 rounded-lg bg-stone-50/70 focus:bg-white"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-[#146b7d] hover:bg-[#0f4c5c] text-white font-semibold"
              >
                保存跟进记录
              </button>
            </div>
          </form>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-bold text-stone-900">
                历史跟进记录（{sortedFollowups.length}）
              </h4>
              {sortedFollowups.length > 1 && (
                <button
                  type="button"
                  onClick={() => setFollowupSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                  className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-[11px] text-stone-600 font-medium"
                >
                  {followupSortOrder === 'desc' ? '按时间：最新在前' : '按时间：最早在前'}
                </button>
              )}
            </div>
            {sortedFollowups.length === 0 ? (
              <div className="py-6 text-center text-stone-400">暂无跟进记录</div>
            ) : (
              sortedFollowups.map((item) =>
                editingFollowupId === item.id ? (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-stone-300 bg-white space-y-2.5 shadow-sm"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-stone-500 mb-1">跟进时间</label>
                        <input
                          type="datetime-local"
                          value={editFollowupDraft.followupDateTime}
                          onChange={(e) =>
                            setEditFollowupDraft((prev) => ({ ...prev, followupDateTime: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg bg-stone-50 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-stone-500 mb-1">沟通方式</label>
                        <select
                          value={editFollowupDraft.method}
                          onChange={(e) =>
                            setEditFollowupDraft((prev) => ({ ...prev, method: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white text-xs"
                        >
                          {mergeFollowupMethods(followupMethods, [editFollowupDraft.method]).map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-stone-500 mb-1">跟进阶段</label>
                        <select
                          value={editFollowupDraft.stageAfter}
                          onChange={(e) =>
                            setEditFollowupDraft((prev) => ({ ...prev, stageAfter: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white text-xs"
                        >
                          {STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-stone-500 mb-1">下次跟进日期</label>
                        <input
                          type="date"
                          value={editFollowupDraft.nextDate}
                          onChange={(e) =>
                            setEditFollowupDraft((prev) => ({ ...prev, nextDate: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-stone-500 mb-1">沟通记录</label>
                      <textarea
                        rows={3}
                        value={editFollowupDraft.summary}
                        onChange={(e) =>
                          setEditFollowupDraft((prev) => ({ ...prev, summary: e.target.value }))
                        }
                        className="w-full p-2.5 border border-stone-200 rounded-lg bg-white text-xs"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingFollowupId(null)}
                        className="px-3 py-1 rounded-lg text-stone-600 hover:bg-stone-100 text-xs"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!editFollowupDraft.summary.trim()) return;
                          onUpdateFollowup?.(customer.id, item.id, editFollowupDraft);
                          setEditingFollowupId(null);
                        }}
                        className="px-3 py-1 rounded-lg bg-[#146b7d] hover:bg-[#0f4c5c] text-white font-semibold text-xs"
                      >
                        保存修改
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-stone-200/80 bg-stone-50/50 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-stone-800">{item.method}</span>
                        {item.stageAfter && (
                          <span className="px-1.5 py-0.5 rounded bg-stone-200/70 text-stone-700">
                            {item.stageAfter}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono">{item.date}</span>
                        <button
                          type="button"
                          onClick={() => startEditFollowup(item)}
                          className="p-1 rounded hover:bg-stone-200/70 text-stone-500 hover:text-stone-800"
                          title="编辑该条跟进记录"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        {deletingFollowupId === item.id ? (
                          <span className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteFollowup?.(customer.id, item.id);
                                setDeletingFollowupId(null);
                              }}
                              className="text-rose-700 font-semibold hover:underline"
                            >
                              确认删除
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingFollowupId(null)}
                              className="text-stone-500 hover:underline"
                            >
                              取消
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeletingFollowupId(item.id)}
                            className="p-1 rounded hover:bg-rose-50 text-stone-400 hover:text-rose-600"
                            title="删除该条跟进记录"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-stone-700 leading-relaxed">{item.summary}</p>
                    {item.nextDate && (
                      <div className="text-[11px] text-stone-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>下次跟进：{item.nextDate}</span>
                      </div>
                    )}
                  </div>
                )
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MergeCustomerModal({ source, candidates = [], onClose, onMerge }) {
  const [query, setQuery] = useState('');
  const [targetId, setTargetId] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...candidates].sort((a, b) =>
      String(a.customerCode || '').localeCompare(String(b.customerCode || ''))
    );
    if (!q) return list;
    return list.filter((c) =>
      [c.customerCode, c.companyName, c.contactName, c.country, c.email]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [candidates, query]);
  const target = candidates.find((c) => c.id === targetId) || null;
  const sourceLabel = `${source.companyName || source.contactName || '未命名客户'}（${source.customerCode || '无编号'}）`;

  return (
    <div className="fixed inset-0 z-[65] bg-[#0f4c5c]/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-md p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-stone-900">合并重复客户</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-stone-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-stone-600 leading-relaxed">
          将「{sourceLabel}」合并到所选目标客户：保留目标记录，源记录非空字段补入目标
          （目标已有值优先），备注拼接、跟进记录合并，随后源记录彻底删除，其编号转为别名保留、空缺不补不重排。
        </p>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索目标客户：编号、公司、联系人..."
          className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-stone-50/70 focus:bg-white focus:outline-none"
        />
        <select
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          size={Math.min(8, Math.max(3, filtered.length))}
          className="w-full px-2 py-1.5 border border-stone-200 rounded-xl bg-white text-stone-800"
        >
          {filtered.map((c) => (
            <option key={c.id} value={c.id}>
              {c.customerCode || '无编号'} · {c.companyName || c.contactName || '未命名客户'}
              {c.contactName && c.companyName ? `（${c.contactName}）` : ''}
              {c.country ? ` · ${c.country}` : ''}
            </option>
          ))}
        </select>
        {filtered.length === 0 && (
          <p className="text-stone-400">没有符合搜索的目标客户</p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl text-stone-600 hover:bg-stone-100 font-medium"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!target}
            onClick={() => target && onMerge(target)}
            className="px-3.5 py-1.5 rounded-xl bg-[#146b7d] hover:bg-[#0f4c5c] text-white font-semibold disabled:opacity-40"
          >
            下一步确认合并
          </button>
        </div>
      </div>
    </div>
  );
}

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
    <div className="fixed inset-0 z-[60] bg-[#0f4c5c]/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-md p-5 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-stone-900">
            {isAdmin ? '调整客户归属' : '申请转移客户归属'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-stone-400 hover:text-stone-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-stone-600">
          客户：<span className="font-semibold text-stone-900">{customer.companyName || customer.contactName}</span>
          <span className="text-stone-400">（当前归属：{customer.ownerName}）</span>
        </div>

        <div>
          <label className="block font-medium text-stone-700 mb-1">目标业务员</label>
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
          >
            {candidates.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        {!isAdmin && (
          <div>
            <label className="block font-medium text-stone-700 mb-1">转移原因</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="简述交接或协作原因..."
              className="w-full p-2.5 border border-stone-200 rounded-xl bg-white"
            />
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl text-stone-600 hover:bg-stone-100 font-medium"
          >
            取消
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-xl bg-[#146b7d] hover:bg-[#0f4c5c] text-white font-semibold"
          >
            {isAdmin ? '确认调整' : '提交审批申请'}
          </button>
        </div>
      </form>
    </div>
  );
}

function AccountSettingsModal({
  teamMembers,
  currentProfile,
  customFieldsConfig,
  onUpdateCustomFieldsConfig,
  onClose,
  onUpdateProfile,
  onDeactivateMember,
  onChangeOwnPassword,
  onLogout,
}) {
  const isAdmin = currentProfile?.role === 'ADMIN' && currentProfile?.isActive !== false;
  const [ownPassword, setOwnPassword] = useState('');
  const [regionDrafts, setRegionDrafts] = useState({});
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldPlaceholder, setNewFieldPlaceholder] = useState('');
  const [editingCustomFieldId, setEditingCustomFieldId] = useState(null);
  const [editCustomDraft, setEditCustomDraft] = useState({ label: '', placeholder: '' });
  const [showBuiltInEditor, setShowBuiltInEditor] = useState(false);

  const customFields = customFieldsConfig?.customFields || [];

  const handleAddCustomField = (e) => {
    e.preventDefault();
    if (!isAdmin || !newFieldLabel.trim()) return;
    const id = `cf_${Date.now()}`;
    const nextConfig = {
      ...(customFieldsConfig || DEFAULT_CUSTOM_FIELDS_CONFIG),
      fieldOrder: [
        ...(customFieldsConfig?.fieldOrder || DEFAULT_FORM_FIELD_ORDER),
        id,
      ],
      customFields: [
        ...customFields,
        {
          id,
          label: newFieldLabel.trim(),
          placeholder: newFieldPlaceholder.trim(),
        },
      ],
    };
    onUpdateCustomFieldsConfig(nextConfig);
    setNewFieldLabel('');
    setNewFieldPlaceholder('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0f4c5c]/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div
        className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[88dvh] overflow-y-auto overscroll-contain my-auto p-4 sm:p-6 space-y-5 text-xs"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-stone-900">账号 · 成员管理 · 录入模板</h3>
            <p className="text-stone-500 mt-0.5">
              当前账号：{currentProfile?.name}（{currentProfile?.email}）· {isAdmin ? '管理员' : '业务员'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-stone-400 hover:text-stone-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-xl border border-stone-200/90 bg-stone-50/60 space-y-3">
          <div className="font-bold text-stone-800">我的账号</div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await onChangeOwnPassword(ownPassword)) setOwnPassword('');
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="password"
              autoComplete="new-password"
              value={ownPassword}
              onChange={(e) => setOwnPassword(e.target.value)}
              placeholder="新密码（至少 8 位）"
              className="flex-1 px-3 py-2 border border-stone-200 rounded-xl bg-white"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#146b7d] text-white font-semibold hover:bg-[#0f4c5c]">
              修改我的密码
            </button>
            <button type="button" onClick={onLogout} className="px-4 py-2 rounded-xl border border-rose-200 text-rose-700 font-semibold hover:bg-rose-50">
              退出登录
            </button>
          </form>
        </div>

        {isAdmin ? (
          <>
            <div className="p-4 rounded-xl border border-stone-200/90 bg-stone-50/60 space-y-3">
              <div className="font-bold text-stone-800">成员管理</div>
              <p className="text-stone-500 leading-relaxed">
                新增业务员：先在 Supabase 后台 Authentication → Users 用其手机号映射的内部邮箱（86+手机号@phone.gangchuang-crm.local）创建账号并设初始密码，系统会自动生成成员资料；然后回到这里设置角色和区域。彻底删除登录账号也在 Supabase 后台操作；这里的“停用”会立即禁止该账号访问数据并交接其客户。
              </p>
              <div className="space-y-1.5">
                {teamMembers.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-t border-stone-200/60">
                    <div className="font-medium text-stone-800">
                      {m.name}
                      <span className="text-stone-400 font-normal"> · {m.email}{m.isActive === false ? ' · 已停用' : ''}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={m.role}
                        disabled={m.id === currentProfile?.id}
                        onChange={(e) => onUpdateProfile(m.id, { role: e.target.value === 'ADMIN' ? 'admin' : 'sales' })}
                        className="px-2 py-1 border border-stone-200 rounded-lg bg-white"
                      >
                        <option value="ADMIN">管理员</option>
                        <option value="SALES">业务员</option>
                      </select>
                      <input
                        type="text"
                        value={regionDrafts[m.id] ?? m.region ?? ''}
                        onChange={(e) => setRegionDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))}
                        placeholder="区域"
                        className="w-24 px-2 py-1 border border-stone-200 rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => onUpdateProfile(m.id, { region: regionDrafts[m.id] ?? m.region ?? '' })}
                        className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                      >
                        存区域
                      </button>
                      {m.id !== currentProfile?.id && m.isActive !== false && (
                        <button
                          type="button"
                          onClick={() => onDeactivateMember(m.id)}
                          className="px-2 py-1 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50"
                        >
                          停用
                        </button>
                      )}
                      {m.isActive === false && (
                        <button
                          type="button"
                          onClick={() => onUpdateProfile(m.id, { is_active: true })}
                          className="px-2 py-1 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        >
                          启用
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-stone-200/90 bg-stone-50/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-stone-800">可修改录入字段模板（仅管理员可修改）</div>
                <button
                  type="button"
                  onClick={() => setShowBuiltInEditor((prev) => !prev)}
                  className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 font-medium"
                >
                  {showBuiltInEditor ? '收起系统字段修改' : '修改系统自带字段名称'}
                </button>
              </div>
              <form onSubmit={handleAddCustomField} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  placeholder="新字段名称，如：工厂面积"
                  className="flex-1 px-3 py-2 border border-stone-200 rounded-xl bg-white"
                />
                <input
                  type="text"
                  value={newFieldPlaceholder}
                  onChange={(e) => setNewFieldPlaceholder(e.target.value)}
                  placeholder="输入提示（可选）"
                  className="flex-1 px-3 py-2 border border-stone-200 rounded-xl bg-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#146b7d] text-white font-semibold hover:bg-[#0f4c5c]"
                >
                  + 添加字段
                </button>
              </form>
              {customFields.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {customFields.map((cf) =>
                    editingCustomFieldId === cf.id ? (
                      <div key={cf.id} className="flex flex-col sm:flex-row gap-1.5 bg-white p-2 rounded-xl border border-stone-300">
                        <input
                          type="text"
                          value={editCustomDraft.label}
                          onChange={(e) => setEditCustomDraft((prev) => ({ ...prev, label: e.target.value }))}
                          placeholder="字段名称"
                          className="flex-1 px-2.5 py-1 border border-stone-200 rounded-lg"
                        />
                        <input
                          type="text"
                          value={editCustomDraft.placeholder}
                          onChange={(e) => setEditCustomDraft((prev) => ({ ...prev, placeholder: e.target.value }))}
                          placeholder="输入提示"
                          className="flex-1 px-2.5 py-1 border border-stone-200 rounded-lg"
                        />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (!editCustomDraft.label.trim()) return;
                              onUpdateCustomFieldsConfig({
                                ...customFieldsConfig,
                                customFields: customFields.map((item) =>
                                  item.id === cf.id
                                    ? {
                                        ...item,
                                        label: editCustomDraft.label.trim(),
                                        placeholder: editCustomDraft.placeholder.trim(),
                                      }
                                    : item
                                ),
                              });
                              setEditingCustomFieldId(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#146b7d] text-white font-semibold"
                          >
                            保存
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCustomFieldId(null)}
                            className="px-2 py-1 rounded-lg text-stone-500 hover:bg-stone-100"
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span
                        key={cf.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 mr-2 rounded-lg bg-white border border-stone-200 text-stone-700"
                      >
                        <span>{cf.label}</span>
                        {cf.placeholder && <span className="text-[11px] text-stone-400">({cf.placeholder})</span>}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCustomFieldId(cf.id);
                            setEditCustomDraft({ label: cf.label || '', placeholder: cf.placeholder || '' });
                          }}
                          className="text-stone-400 hover:text-stone-800"
                          title="修改字段"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCustomFieldsConfig({
                              ...customFieldsConfig,
                              fieldOrder: (customFieldsConfig.fieldOrder || []).filter((id) => id !== cf.id),
                              customFields: customFields.filter((item) => item.id !== cf.id),
                            })
                          }
                          className="text-stone-400 hover:text-rose-600"
                          title="删除字段"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )
                  )}
                </div>
              )}

              {showBuiltInEditor && (
                <div className="pt-2 border-t border-stone-200/80 space-y-2 max-h-56 overflow-y-auto">
                  <div className="text-[11px] text-stone-500">
                    修改系统自带字段的显示名称与输入提示（留空则使用默认名称）：
                  </div>
                  {Object.entries(BUILTIN_FIELD_DEFAULTS).map(([fieldId, def]) => {
                    const ov = customFieldsConfig?.builtInOverrides?.[fieldId] || {};
                    return (
                      <div key={fieldId} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-lg border border-stone-200/80">
                        <span className="sm:col-span-3 text-[11px] text-stone-500 truncate" title={def.label}>
                          默认：{def.label}
                        </span>
                        <input
                          type="text"
                          value={ov.label || ''}
                          onChange={(e) => {
                            const nextOverrides = {
                              ...(customFieldsConfig?.builtInOverrides || {}),
                              [fieldId]: {
                                ...(customFieldsConfig?.builtInOverrides?.[fieldId] || {}),
                                label: e.target.value,
                              },
                            };
                            onUpdateCustomFieldsConfig({
                              ...(customFieldsConfig || DEFAULT_CUSTOM_FIELDS_CONFIG),
                              builtInOverrides: nextOverrides,
                            });
                          }}
                          placeholder="自定义显示名称"
                          className="sm:col-span-4 px-2 py-1 border border-stone-200 rounded-lg bg-stone-50/50"
                        />
                        <input
                          type="text"
                          value={ov.placeholder || ''}
                          onChange={(e) => {
                            const nextOverrides = {
                              ...(customFieldsConfig?.builtInOverrides || {}),
                              [fieldId]: {
                                ...(customFieldsConfig?.builtInOverrides?.[fieldId] || {}),
                                placeholder: e.target.value,
                              },
                            };
                            onUpdateCustomFieldsConfig({
                              ...(customFieldsConfig || DEFAULT_CUSTOM_FIELDS_CONFIG),
                              builtInOverrides: nextOverrides,
                            });
                          }}
                          placeholder={def.placeholder || '自定义输入提示'}
                          className="sm:col-span-5 px-2 py-1 border border-stone-200 rounded-lg bg-stone-50/50"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 text-stone-600 flex items-center gap-2">
            <Lock className="w-4 h-4 text-stone-500 shrink-0" />
            <span>
              当前为业务员视角：成员管理与自定义录入模板由管理员统一维护；你可以在上方修改自己的密码。
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function ScoringConfigModal({ dimensions, onClose, onSave, onReset }) {
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(dimensions || [])));

  const handlePointChange = (dimIdx, optIdx, val) => {
    const num = Math.max(0, Number(val) || 0);
    setDraft((prev) =>
      prev.map((d, i) => {
        if (i !== dimIdx) return d;
        return {
          ...d,
          options: (d.options || []).map((o, j) => (j === optIdx ? { ...o, points: num } : o)),
        };
      })
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0f4c5c]/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div
        className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[88dvh] overflow-y-auto overscroll-contain my-auto p-4 sm:p-6 space-y-4 text-xs"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-stone-900">客户意向评分规则设置</h3>
            <p className="text-stone-500 mt-0.5">
              评级标准：S级 ≥90分 · A级 75–89分 · B级 50–74分 · C级 &lt;50分
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-stone-400 hover:text-stone-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {draft.map((dim, dIdx) => (
            <div key={dim.id} className="p-3.5 rounded-xl border border-stone-200/80 bg-stone-50/50 space-y-2">
              <div className="font-bold text-stone-800">{dim.title}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(dim.options || []).map((opt, oIdx) => (
                  <div key={opt.id} className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-stone-200/70">
                    <span className="text-stone-700 truncate">{opt.label}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={opt.points}
                      onChange={(e) => handlePointChange(dIdx, oIdx, e.target.value)}
                      className="w-16 px-2 py-1 border border-stone-200 rounded text-right font-mono"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-stone-100">
          <button
            type="button"
            onClick={onReset}
            className="px-3 py-1.5 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-100"
          >
            恢复默认规则
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl text-stone-600 hover:bg-stone-100"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => onSave(draft)}
              className="px-4 py-1.5 rounded-xl bg-[#146b7d] text-white font-semibold hover:bg-[#0f4c5c]"
            >
              保存评分规则
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CodeRulesModal({
  isAdmin,
  codeRules,
  customers,
  usedCodesHistory,
  onClose,
  onSave,
  onResetAllocatedCodes,
}) {
  const [digits, setDigits] = useState(codeRules?.digits || 4);
  const [defaultCode, setDefaultCode] = useState(normalizeDefaultCountryCode(codeRules?.defaultCode));
  const [countryFilter, setCountryFilter] = useState('');
  const [editableCountries, setEditableCountries] = useState(() =>
    (codeRules?.countries || []).map((item) => ({ ...item }))
  );
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [batchStartSeq, setBatchStartSeq] = useState('');

  useEffect(() => {
    setEditableCountries((codeRules?.countries || []).map((item) => ({ ...item })));
  }, [codeRules]);

  const allocatedCount = useMemo(
    () => getAllAllocatedCodes(customers, usedCodesHistory).size,
    [customers, usedCodesHistory]
  );

  const filteredCountries = useMemo(() => {
    const q = countryFilter.trim().toLowerCase();
    const list = editableCountries || [];
    if (!q) return list.slice(0, 40);
    return list.filter(
      (item) =>
        String(item.country || '').toLowerCase().includes(q) ||
        String(item.code || '').toLowerCase().includes(q)
    );
  }, [editableCountries, countryFilter]);

  const handleCountrySeqChange = (id, rawVal) => {
    const nextVal = Math.max(1, Number.parseInt(rawVal, 10) || 1);
    setEditableCountries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, nextSeq: nextVal } : item))
    );
  };

  const handleApplyBatchSeq = () => {
    const parsed = Number.parseInt(batchStartSeq, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    setEditableCountries((prev) => prev.map((item) => ({ ...item, nextSeq: parsed })));
    setBatchStartSeq('');
  };

  const handleSaveRules = () => {
    const seqByPrefix = new Map();
    editableCountries.forEach((item) => {
      const prefix = String(item.code || '').trim().toUpperCase();
      if (prefix) seqByPrefix.set(prefix, Math.max(1, Number(item.nextSeq) || 1));
    });
    const activeCodesSet = new Set(
      (customers || [])
        .map((c) => String(c?.customerCode || '').trim().toUpperCase())
        .filter(Boolean)
    );
    const prunedHistory = (usedCodesHistory || []).filter((code) => {
      const upper = String(code || '').trim().toUpperCase();
      if (!upper) return false;
      if (activeCodesSet.has(upper)) return true;
      const parts = upper.split('-');
      if (parts.length !== 2) return true;
      const [prefix, numStr] = parts;
      const seqNum = Number.parseInt(numStr, 10);
      const targetNext = seqByPrefix.get(prefix);
      if (targetNext && Number.isFinite(seqNum) && seqNum >= targetNext) {
        return false;
      }
      return true;
    });
    onSave(
      { ...codeRules, digits, defaultCode: normalizeDefaultCountryCode(defaultCode), countries: editableCountries },
      prunedHistory
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0f4c5c]/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div
        className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl max-h-[88dvh] overflow-y-auto overscroll-contain my-auto p-4 sm:p-6 space-y-4 text-xs"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="flex items-start justify-between border-b border-stone-100 pb-3 gap-3">
          <div>
            <h3 className="text-base font-bold text-stone-900">国家 / 地区客户编号规则</h3>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <p className="text-stone-500">
                已分配永久编号：<span className="font-semibold text-stone-800">{allocatedCount}</span> 个（按现存最大编号连续分配，不跳号不缺号）
              </p>
              {isAdmin && (
                confirmingReset ? (
                  <span className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-0.5">
                    <span className="text-rose-700 font-medium">确认归零重置？</span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetAllocatedCodes?.();
                        setConfirmingReset(false);
                      }}
                      className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700"
                    >
                      确认
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingReset(false)}
                      className="px-1.5 py-0.5 rounded text-stone-600 hover:bg-stone-200/70"
                    >
                      取消
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(true)}
                    className="px-2 py-0.5 rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 font-medium hover:bg-rose-100"
                  >
                    重置历史编号
                  </button>
                )
              )}
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-stone-400 hover:text-stone-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-medium text-stone-700 mb-1">流水号位数</label>
            <input
              type="number"
              min={2}
              max={8}
              disabled={!isAdmin}
              value={digits}
              onChange={(e) => setDigits(Math.max(2, Math.min(8, Number(e.target.value) || 4)))}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white disabled:bg-stone-100"
            />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">未匹配国家默认前缀</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={defaultCode}
              onChange={(e) => setDefaultCode(sanitizeCountryCode(e.target.value, UNKNOWN_COUNTRY_CODE))}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white disabled:bg-stone-100 font-mono"
            />
          </div>
          {isAdmin && (
            <div>
              <label className="block font-medium text-stone-700 mb-1">批量设置下个起始号</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={batchStartSeq}
                  onChange={(e) => setBatchStartSeq(e.target.value)}
                  placeholder="如 1"
                  className="w-full px-2.5 py-2 border border-stone-200 rounded-xl bg-white font-mono"
                />
                <button
                  type="button"
                  onClick={handleApplyBatchSeq}
                  className="px-2.5 py-2 rounded-xl border border-stone-200 bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium shrink-0"
                >
                  应用
                </button>
              </div>
            </div>
          )}
        </div>

        <div>
          <input
            type="text"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            placeholder="搜索国家或代码（如 越南、VN、沙特、SA）..."
            className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-stone-50/70"
          />
        </div>

        <div className="max-h-56 overflow-y-auto border border-stone-200/80 rounded-xl divide-y divide-stone-100">
          {filteredCountries.map((item) => (
            <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2">
              <span className="font-medium text-stone-800">{item.country}</span>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <label className="inline-flex items-center gap-1 text-stone-500">
                    <span>下个序号</span>
                    <input
                      type="number"
                      min={1}
                      value={item.nextSeq || 1}
                      onChange={(e) => handleCountrySeqChange(item.id, e.target.value)}
                      className="w-16 px-2 py-0.5 border border-stone-200 rounded-lg bg-white text-stone-800 font-mono text-right"
                    />
                  </label>
                )}
                <span className="font-mono text-stone-600 min-w-[78px] text-right">
                  {formatCustomerCode(item.code, item.nextSeq, digits)}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl text-stone-600 hover:bg-stone-100"
          >
            关闭
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleSaveRules}
              className="px-4 py-1.5 rounded-xl bg-[#146b7d] text-white font-semibold hover:bg-[#0f4c5c]"
            >
              保存规则
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default ForeignTradeCRM;