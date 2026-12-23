import { PDFDocument } from "pdf-lib";

export const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per file
export const MAX_FILES_PER_SCAN = 8;
export const MAX_PDF_PAGES = 20;

export type AllowedMime = "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "application/pdf";

/** Detects an allowed image or PDF format strictly from file magic bytes (never trusts client MIME alone). */
export function detectAllowedFileType(buf: Uint8Array): AllowedMime | null {
  if (buf.length < 4) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  // GIF87a or GIF89a
  if (
    buf.length >= 6 &&
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return "image/gif";
  }
  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "image/webp";
  }
  // PDF: %PDF-
  if (
    buf.length >= 5 &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return "application/pdf";
  }
  return null;
}

export type UploadValidationResult =
  | { ok: true; mime: AllowedMime; pages?: number }
  | { ok: false; reason: string };

/** Validates an uploaded buffer on the server: byte size, magic-byte file type, and PDF page count. */
export async function validateUploadBuffer(buf: Uint8Array): Promise<UploadValidationResult> {
  if (buf.byteLength === 0) return { ok: false, reason: "File is empty." };
  if (buf.byteLength > MAX_FILE_BYTES) {
    return { ok: false, reason: "File exceeds the 15 MB size limit." };
  }
  const mime = detectAllowedFileType(buf);
  if (!mime) {
    return { ok: false, reason: "Only photos (JPEG, PNG, WebP, GIF) and PDF files are allowed." };
  }
  if (mime === "application/pdf") {
    try {
      const pdf = await PDFDocument.load(buf, { ignoreEncryption: true });
      const pages = pdf.getPageCount();
      if (pages < 1 || pages > MAX_PDF_PAGES) {
        return { ok: false, reason: `PDF must be between 1 and ${MAX_PDF_PAGES} pages.` };
      }
      return { ok: true, mime, pages };
    } catch {
      return { ok: false, reason: "PDF file could not be read." };
    }
  }
  return { ok: true, mime };
}
