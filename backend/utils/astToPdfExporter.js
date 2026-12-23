const PDFDocument = require('pdfkit');

/**
 * Recursively renders AST nodes into a PDFKit document instance.
 */
function renderAstNodesToPdf(pdf, nodes, indentLevel = 0) {
  const baseLeftMargin = 50 + indentLevel * 20;
  const contentWidth = 512 - indentLevel * 20;

  nodes.forEach((node) => {
    // Add page break if nearing bottom margin
    if (pdf.y > 700) {
      pdf.addPage();
    }

    const text = node.content || '';

    switch (node.type) {
      case 'heading': {
        const level = node.attributes?.level || 1;
        const fontSize = level === 1 ? 20 : level === 2 ? 16 : 14;
        pdf
          .moveDown(0.5)
          .font('Helvetica-Bold')
          .fontSize(fontSize)
          .fillColor('#0f172a')
          .text(text || 'Untitled Section', baseLeftMargin, pdf.y, {
            width: contentWidth,
          })
          .moveDown(0.3);
        break;
      }

      case 'code': {
        const lang = (node.attributes?.language || 'code').toUpperCase();
        pdf
          .moveDown(0.3)
          .font('Courier-Bold')
          .fontSize(8)
          .fillColor('#475569')
          .text(`[${lang}]`, baseLeftMargin, pdf.y);

        const startY = pdf.y + 2;
        const textHeight = pdf
          .font('Courier')
          .fontSize(9.5)
          .heightOfString(text || ' ', { width: contentWidth - 16 });

        // Draw subtle code block container box
        pdf
          .rect(baseLeftMargin, startY, contentWidth, textHeight + 14)
          .fillAndStroke('#f1f5f9', '#cbd5e1');

        pdf
          .fillColor('#0f172a')
          .font('Courier')
          .fontSize(9.5)
          .text(text, baseLeftMargin + 8, startY + 7, {
            width: contentWidth - 16,
          });

        pdf.y = startY + textHeight + 20;
        break;
      }

      case 'callout':
      case 'quote':
      case 'bullet_list': {
        pdf
          .moveDown(0.3)
          .font('Helvetica-BoldOblique')
          .fontSize(11)
          .fillColor('#1e293b')
          .text(
            `${node.type === 'callout' ? 'Note: ' : ''}${text}`,
            baseLeftMargin,
            pdf.y,
            { width: contentWidth }
          )
          .moveDown(0.2);

        // Recursively render nested child blocks with increased indentation
        if (Array.isArray(node.children) && node.children.length > 0) {
          renderAstNodesToPdf(pdf, node.children, indentLevel + 1);
        }
        break;
      }

      case 'paragraph':
      default: {
        pdf
          .font('Helvetica')
          .fontSize(11)
          .fillColor('#334155')
          .text(text, baseLeftMargin, pdf.y, {
            width: contentWidth,
            lineGap: 3,
          })
          .moveDown(0.4);
        break;
      }
    }
  });
}

/**
 * Generates a PDF stream from a Mongoose Document AST.
 */
function streamAstAsPdf(doc, res) {
  const pdf = new PDFDocument({ margin: 50, size: 'A4' });
  const safeFilename = (doc.title || 'syncdoc-export')
    .replace(/[^a-z0-9-_]/gi, '_')
    .toLowerCase();

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${safeFilename}.pdf"`
  );

  pdf.pipe(res);

  // Document Header Banner
  pdf
    .font('Helvetica-Bold')
    .fontSize(22)
    .fillColor('#0f172a')
    .text(doc.title, { align: 'left' });

  pdf
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#64748b')
    .text(
      `Author: ${doc.owner}  |  Exported: ${new Date().toUTCString()}  |  Nodes: ${doc.astRoot.length}`
    )
    .moveDown(0.5);

  pdf
    .moveTo(50, pdf.y)
    .lineTo(545, pdf.y)
    .strokeColor('#cbd5e1')
    .stroke()
    .moveDown(0.8);

  // Render AST tree
  renderAstNodesToPdf(pdf, doc.astRoot, 0);

  pdf.end();
}

module.exports = { streamAstAsPdf };
