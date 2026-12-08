import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

function renderCanvasCard(params: {
  width: number;
  height: number;
  bg: string;
  accent: string;
  title: string;
  lines: string[];
  fileName: string;
}): Promise<File> {
  const { width, height, bg, accent, title, lines, fileName } = params;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not available');

  // Outer desk margin so user can actually test cropping!
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, width, height);

  // Inner document card
  const pad = 48;
  ctx.fillStyle = bg;
  ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2);

  // Header strip
  ctx.fillStyle = accent;
  ctx.fillRect(pad, pad, width - pad * 2, 64);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(title, pad + 24, pad + 42);

  ctx.fillStyle = '#0f172a';
  ctx.font = '20px sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, pad + 28, pad + 115 + i * 38);
  });

  ctx.fillStyle = '#64748b';
  ctx.font = '15px sans-serif';
  ctx.fillText('Tip: Click Crop to trim the grey border around this document!', pad + 28, height - pad - 24);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('Failed to create sample image'));
      resolve(new File([blob], fileName, { type: 'image/png' }));
    }, 'image/png');
  });
}

async function createSamplePdf(): Promise<File> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({
    x: 40,
    y: 740,
    width: 515,
    height: 60,
    color: rgb(0.05, 0.45, 0.43),
  });
  page.drawText('SAMPLE CLIENT AGREEMENT (PDF)', {
    x: 60,
    y: 763,
    size: 18,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  const rows = [
    'Client Name: Rahul Sharma',
    'Service Type: GST & Compliance Filing',
    'Document Date: 08 Dec 2026',
    'Status: Ready for Review & Drive Archive',
    '',
    'This is a sample PDF generated locally in SnapDrive.',
    'You can preview it, crop any page into an image, or upload',
    'it directly into your Google Drive folder in 1 click.',
  ];
  rows.forEach((line, idx) => {
    page.drawText(line, {
      x: 55,
      y: 685 - idx * 28,
      size: 13,
      font: idx < 4 ? fontBold : fontReg,
      color: rgb(0.1, 0.14, 0.2),
    });
  });

  const bytes = await doc.save();
  return new File([bytes.buffer as ArrayBuffer], 'Sample_Client_Agreement.pdf', {
    type: 'application/pdf',
  });
}

/**
 * Generates 3 realistic sample files (2 images with borders ready to crop + 1 PDF)
 * so the user can immediately test staging, cropping, and saving.
 */
export async function generateSampleDocuments(): Promise<File[]> {
  const [idImg, billImg, pdfFile] = await Promise.all([
    renderCanvasCard({
      width: 760,
      height: 500,
      bg: '#ffffff',
      accent: '#0f766e',
      title: 'SAMPLE KYC / ID CARD',
      lines: [
        'Name: Rahul Sharma',
        'Client ID: CL-2026-089',
        'City: Jaipur, India',
        'Verified: Dec 2026',
      ],
      fileName: 'Sample_KYC_ID_Card.png',
    }),
    renderCanvasCard({
      width: 720,
      height: 620,
      bg: '#fffbeb',
      accent: '#1e293b',
      title: 'SAMPLE TAX INVOICE #INV-402',
      lines: [
        'Billed To: Rahul Sharma Enterprises',
        'Service: GST Monthly Filing',
        'Amount: Rs. 4,500.00 (Paid)',
        'Date: 08 Dec 2026',
      ],
      fileName: 'Sample_GST_Invoice.png',
    }),
    createSamplePdf(),
  ]);

  return [idImg, billImg, pdfFile];
}
