import { PDFParse } from 'pdf-parse';

/** Extract machine-readable text per page. Image-only scans need OCR (not in MVP). */
export async function extractPdfPages(fileBuffer) {
  const parser = new PDFParse({ data: new Uint8Array(fileBuffer) });
  try {
    const parsed = await parser.getText();
    return {
      pageCount: parsed.total || parsed.pages?.length || 0,
      pages: (parsed.pages || []).map((item, index) => ({
        page: item.num || index + 1,
        text: item.text || '',
      })),
    };
  } finally {
    await parser.destroy();
  }
}
