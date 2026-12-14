import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decodeCsvBuffer, parseCsvText } from "../src/syncUtils.js";

const CSV_TEXT =
  "公司名称,联系人,邮箱,电话\n" +
  "Muse测试公司-导入去重,Test Contact,test-import@example.com,+10000000000\n";

function assertRow(rows) {
  assert.equal(rows.length, 1);
  assert.equal(rows[0]["公司名称"], "Muse测试公司-导入去重");
  assert.equal(rows[0]["联系人"], "Test Contact");
  assert.equal(rows[0]["邮箱"], "test-import@example.com");
  assert.equal(rows[0]["电话"], "+10000000000");
}

test("csv import: UTF-8 without BOM keeps Chinese headers", () => {
  assertRow(parseCsvText(decodeCsvBuffer(new TextEncoder().encode(CSV_TEXT))));
});

test("csv import: UTF-8 with BOM keeps Chinese headers", () => {
  const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(CSV_TEXT)]);
  assertRow(parseCsvText(decodeCsvBuffer(bytes)));
});

test("csv import: GBK-encoded CSV (Chinese Windows Excel) keeps Chinese headers", () => {
  const gbk = new Uint8Array([
    185, 171, 203, 190, 195, 251, 179, 198, 44, 193, 170, 207, 181, 200, 203, 44,
    211, 202, 207, 228, 44, 181, 231, 187, 176, 10, 77, 117, 115, 101, 178, 226,
    202, 212, 185, 171, 203, 190, 45, 181, 188, 200, 235, 200, 165, 214, 216, 44,
    84, 101, 115, 116, 32, 67, 111, 110, 116, 97, 99, 116, 44, 116, 101, 115, 116,
    45, 105, 109, 112, 111, 114, 116, 64, 101, 120, 97, 109, 112, 108, 101, 46, 99,
    111, 109, 44, 43, 49, 48, 48, 48, 48, 48, 48, 48, 48, 48, 48, 10,
  ]);
  assertRow(parseCsvText(decodeCsvBuffer(gbk)));
});

test("csv import: quoted fields with commas and CRLF", () => {
  const rows = parseCsvText('公司名称,联系人\r\n"Acme, Ltd.","Li ""Leo"" Wei"\r\n');
  assert.equal(rows[0]["公司名称"], "Acme, Ltd.");
  assert.equal(rows[0]["联系人"], 'Li "Leo" Wei');
});

test("csv import: the actual no-BOM test file from online testing", () => {
  const buf = readFileSync(new URL("../../test/导入去重测试.csv", import.meta.url));
  assertRow(parseCsvText(decodeCsvBuffer(buf)));
});
