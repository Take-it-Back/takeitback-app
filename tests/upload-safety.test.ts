import { test } from "vitest";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { detectAllowedFileType, validateUploadBuffer, MAX_FILE_BYTES, MAX_PDF_PAGES } from "../lib/uploadSafety.ts";

test("detectAllowedFileType identifies JPEG, PNG, WebP, GIF, and PDF from magic bytes", () => {
  assert.equal(detectAllowedFileType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(detectAllowedFileType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(detectAllowedFileType(Buffer.from("GIF89a")), "image/gif");
  assert.equal(detectAllowedFileType(Buffer.from("RIFF0000WEBP")), "image/webp");
  assert.equal(detectAllowedFileType(Buffer.from("%PDF-1.7")), "application/pdf");
});

test("detectAllowedFileType rejects HTML, scripts, and plain text", () => {
  assert.equal(detectAllowedFileType(Buffer.from("<html><body>hi</body></html>")), null);
  assert.equal(detectAllowedFileType(Buffer.from("#!/bin/sh echo hi")), null);
  assert.equal(detectAllowedFileType(new Uint8Array([1, 2])), null);
});

test("validateUploadBuffer rejects empty, oversized, and non-media files", async () => {
  const empty = await validateUploadBuffer(new Uint8Array(0));
  assert.equal(empty.ok, false);

  const html = await validateUploadBuffer(Buffer.from("<script>alert(1)</script>"));
  assert.equal(html.ok, false);

  const huge = new Uint8Array(MAX_FILE_BYTES + 1);
  huge[0] = 0xff;
  huge[1] = 0xd8;
  huge[2] = 0xff;
  const over = await validateUploadBuffer(huge);
  assert.equal(over.ok, false);
});

test("validateUploadBuffer accepts small PDFs and rejects PDFs exceeding MAX_PDF_PAGES", async () => {
  const smallDoc = await PDFDocument.create();
  smallDoc.addPage();
  smallDoc.addPage();
  const smallBytes = await smallDoc.save();
  const smallRes = await validateUploadBuffer(smallBytes);
  assert.equal(smallRes.ok, true);
  if (smallRes.ok) {
    assert.equal(smallRes.mime, "application/pdf");
    assert.equal(smallRes.pages, 2);
  }

  const bigDoc = await PDFDocument.create();
  for (let i = 0; i < MAX_PDF_PAGES + 1; i++) bigDoc.addPage();
  const bigBytes = await bigDoc.save();
  const bigRes = await validateUploadBuffer(bigBytes);
  assert.equal(bigRes.ok, false);
});
