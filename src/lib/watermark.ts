import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function watermark(bytes: Uint8Array, email: string) {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  const font = await document.embedFont(StandardFonts.Helvetica);
  const label = "PDF   |   " + email;
  for (const page of document.getPages()) {
    const { x, y, width, height } = page.getCropBox();
    const size = Math.min(
      9,
      (width * 0.9) / font.widthOfTextAtSize(label, 1),
      height / 40,
    );
    const strip = size * 2.3;
    // Extend the visible paper below the original art, preserving links and text.
    const media = page.getMediaBox();
    const bottom = Math.min(media.y, y - strip);
    page.setMediaBox(
      media.x,
      bottom,
      media.width,
      media.y + media.height - bottom,
    );
    page.setCropBox(x, y - strip, width, height + strip);
    page.drawRectangle({
      x,
      y: y - strip,
      width,
      height: strip,
      color: rgb(1, 0.98, 0.95),
    });
    page.drawText(label, {
      font,
      size,
      x: x + (width - font.widthOfTextAtSize(label, size)) / 2,
      y: y - strip + size * 0.83,
      color: rgb(0.36, 0.29, 0.26),
    });
  }
  return document.save();
}
