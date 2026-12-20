import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAttachmentFile, buildAttachmentPath, formatFileSize,
  isAttachmentsBackendMissing, ATTACHMENT_MAX_BYTES, attachmentPreviewKind,
} from '../src/customerAttachments.js';

test('attachment validation: size and type limits', () => {
  assert.equal(validateAttachmentFile({ name: '方案.pdf', size: 1024 }), '');
  assert.equal(validateAttachmentFile({ name: 'drawing.DWG', size: 1024 }), '');
  assert.match(validateAttachmentFile({ name: 'x.exe', size: 10 }), /不支持/);
  assert.match(validateAttachmentFile({ name: 'big.pdf', size: ATTACHMENT_MAX_BYTES + 1 }), /20MB/);
  assert.match(validateAttachmentFile({ name: 'empty.pdf', size: 0 }), /空/);
  assert.match(validateAttachmentFile(null), /没有选择/);
});

test('attachment storage path is customer-scoped and safe', () => {
  assert.equal(
    buildAttachmentPath('cust_abc-123', 'LW21 方案.PDF', 'att_xyz'),
    'cust_abc-123/att_xyz.pdf'
  );
  assert.equal(buildAttachmentPath('a/b', 'x.png', 'u 1'), 'a_b/u_1.png');
});

test('file size formatting', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.0 MB');
});

test('missing backend detection for friendly setup hint', () => {
  assert.equal(isAttachmentsBackendMissing({ message: 'relation "public.customer_attachments" does not exist' }), true);
  assert.equal(isAttachmentsBackendMissing({ message: 'Bucket not found' }), true);
  assert.equal(isAttachmentsBackendMissing({ message: 'permission denied for table customers' }), false);
  assert.equal(isAttachmentsBackendMissing(null), false);
});

test('preview kind: pdf/image/text in CRM, office/cad need download', () => {
  assert.equal(attachmentPreviewKind('方案.pdf'), 'pdf');
  assert.equal(attachmentPreviewKind('x', 'application/pdf'), 'pdf');
  assert.equal(attachmentPreviewKind('图.PNG'), 'image');
  assert.equal(attachmentPreviewKind('a.txt'), 'text');
  assert.equal(attachmentPreviewKind('a.csv'), 'text');
  assert.equal(attachmentPreviewKind('方案.docx'), 'none');
  assert.equal(attachmentPreviewKind('报价.xlsx'), 'none');
  assert.equal(attachmentPreviewKind('drawing.dwg'), 'none');
  assert.equal(attachmentPreviewKind('pack.zip'), 'none');
});
