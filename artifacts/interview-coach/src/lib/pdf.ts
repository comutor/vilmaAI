import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function extractText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.size > 12 * 1024 * 1024) throw new Error('That file is larger than 12 MB. Try a smaller export or paste the text instead.');
  if (name.endsWith('.txt') || file.type === 'text/plain') return (await file.text()).trim();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    let doc;
    try {
      doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    } catch (e) {
      const n = (e as { name?: string })?.name;
      if (n === 'PasswordException') throw new Error('This PDF is password protected. Remove the password or paste the text instead.');
      throw new Error('This PDF could not be read. It may be damaged. Try re-exporting it or paste the text.');
    }
    let out = '';
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let line = '';
      for (const it of content.items) {
        if ('str' in it) { line += it.str; line += it.hasEOL ? '\n' : ' '; }
      }
      out += line + '\n\n';
    }
    void doc.cleanup();
    const text = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (text.length < 30) throw new Error('No readable text was found. This PDF looks like a scan or image, and Vilma cannot read scans. Paste the text instead.');
    return text;
  }
  throw new Error('Unsupported file type. Use a PDF or TXT file, or paste the text.');
}
