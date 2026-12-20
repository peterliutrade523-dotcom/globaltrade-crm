// 客户附件：纯函数（可测）。文件存 Supabase Storage 私有 bucket，
// 元数据存独立表 customer_attachments，不进客户 payload，避免同步覆盖。
export const ATTACHMENTS_BUCKET = 'customer-attachments';
export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024; // 20MB
export const ATTACHMENT_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,.png,.jpg,.jpeg,.gif,.webp,.dwg,.dxf';
const ALLOWED_EXTS = new Set(
  ATTACHMENT_ACCEPT.split(',').map((s) => s.replace('.', '').toLowerCase())
);

export function attachmentExt(fileName = '') {
  const m = String(fileName).toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

export function validateAttachmentFile(file) {
  if (!file) return '没有选择文件。';
  if (!file.size) return '文件是空的，不能上传。';
  if (file.size > ATTACHMENT_MAX_BYTES) {
    return `文件超过 20MB 上限（当前 ${formatFileSize(file.size)}），请压缩或拆分后再上传。`;
  }
  const ext = attachmentExt(file.name);
  if (!ALLOWED_EXTS.has(ext)) {
    return `不支持 .${ext || '未知'} 格式。支持 PDF、Word、Excel、PPT、CSV、TXT、ZIP、图片和 DWG/DXF 图纸。`;
  }
  return '';
}

// Storage 路径只用安全字符，原文件名保存在元数据表里展示。
export function buildAttachmentPath(customerId, fileName, uniqueId) {
  const ext = attachmentExt(fileName);
  const safeCustomer = String(customerId || '').replace(/[^A-Za-z0-9_-]/g, '_');
  const safeUnique = String(uniqueId || '').replace(/[^A-Za-z0-9_-]/g, '_');
  return `${safeCustomer}/${safeUnique}${ext ? `.${ext}` : ''}`;
}

export function formatFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

// migration 未执行时 PostgREST/Storage 的典型报错，识别后给友好提示。
export function isAttachmentsBackendMissing(error) {
  const text = `${error?.code || ''} ${error?.message || error || ''}`.toLowerCase();
  return (
    text.includes('customer_attachments') &&
    (text.includes('does not exist') || text.includes('not found') ||
     text.includes('schema cache') || text.includes('42p01') || text.includes('pgrst205'))
  ) || text.includes('bucket not found') || text.includes('bucket_not_found');
}

export const ATTACHMENTS_SETUP_HINT =
  '附件功能尚未开通：请管理员在 Supabase 后台 SQL Editor 执行仓库 supabase/migrations/005_customer_attachments.sql，执行后刷新本页即可。客户资料不受影响。';

// 浏览器内可预览类型：PDF/图片/文本；Word/Excel/PPT/DWG 等返回 none，界面明示需下载。
export function attachmentPreviewKind(fileName = '', mimeType = '') {
  const ext = attachmentExt(fileName);
  const mime = String(mimeType || '').toLowerCase();
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext) || mime.startsWith('image/')) return 'image';
  if (['txt', 'csv'].includes(ext) || mime.startsWith('text/')) return 'text';
  return 'none';
}
export const ATTACHMENT_PREVIEW_URL_SECONDS = 1800; // 预览签名链接30分钟
