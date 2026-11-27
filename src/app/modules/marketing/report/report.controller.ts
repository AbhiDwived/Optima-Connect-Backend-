import { Request, Response } from 'express';
import httpStatus from 'http-status';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import PptxGenJS from 'pptxgenjs';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import AppError from '../../../errors/AppError';
import { ReportService } from './report.service';
import { IMarketingReportSnapshot } from './report.interface';

/**
 * Saves a new marketing report template.
 * Associates the template with the authenticated user ID.
 */
const createTemplate = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const result = await ReportService.createTemplate(req.body, userId);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Report template created successfully',
    data: result,
  });
});

/**
 * Retrieves all report templates configured across the marketing workspace.
 */
const getTemplates = catchAsync(async (req: Request, res: Response) => {
  const result = await ReportService.getTemplates();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Report templates retrieved successfully',
    data: result,
  });
});

/**
 * Safely removes a report template by moving it into the system Trash collection.
 * Tracks user ID and display name/email for audit attribution.
 */
const deleteTemplate = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  await ReportService.deleteTemplate(req.params.id, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Report template moved to Trash',
    data: null,
  });
});

/**
 * Compiles and persists a live marketing performance report snapshot.
 * Aggregates live data across selected marketing modules for the specified time window.
 */
const generateReport = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await ReportService.generateReport({ ...req.body, userId, userName });
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Report generated successfully',
    data: result,
  });
});

/**
 * Retrieves the historical log of generated report snapshots.
 */
const getSnapshots = catchAsync(async (req: Request, res: Response) => {
  const result = await ReportService.getSnapshots();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Report history retrieved successfully',
    data: result,
  });
});

/**
 * Fetches a single historical report snapshot by its ID.
 */
const getSnapshot = catchAsync(async (req: Request, res: Response) => {
  const result = await ReportService.getSnapshot(req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Report retrieved successfully',
    data: result,
  });
});

/**
 * Permanently deletes a historical report snapshot record.
 */
const deleteSnapshot = catchAsync(async (req: Request, res: Response) => {
  await ReportService.deleteSnapshot(req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Report deleted successfully',
    data: null,
  });
});

/**
 * Helper function that flattens nested section objects into an array of
 * [sectionName, metricKey, metricValue] rows suitable for tabular export formats.
 */
const flattenSections = (snapshot: IMarketingReportSnapshot): Array<[string, string, string]> => {
  const rows: Array<[string, string, string]> = [];
  for (const [section, metrics] of Object.entries(snapshot.sections)) {
    if (metrics && typeof metrics === 'object') {
      for (const [metric, value] of Object.entries(metrics as Record<string, unknown>)) {
        rows.push([section, metric, String(value ?? '')]);
      }
    }
  }
  return rows;
};

/**
 * Streams the specified report snapshot rendered into one of 6 file formats:
 * - json: Raw JSON snapshot
 * - csv: Standard CSV format
 * - html: Standalone styled web page
 * - pdf: Formatted PDF document using PDFKit
 * - xlsx: Multi-tab Excel workbook using ExcelJS
 * - pptx: Presentation slide deck using PptxGenJS
 */
const exportSnapshot = catchAsync(async (req: Request, res: Response) => {
  const format = (req.query.format as string) || 'json';
  const snapshot = await ReportService.getSnapshot(req.params.id);
  const filenameBase = snapshot.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.json"`);
    return res.send(JSON.stringify(snapshot, null, 2));
  }

  if (format === 'csv') {
    const rows = flattenSections(snapshot);
    const header = 'Section,Metric,Value';
    const body = rows.map(([s, m, v]) => `${s},${m},"${v.replace(/"/g, '""')}"`).join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.csv"`);
    return res.send([header, body].filter(Boolean).join('\n'));
  }

  if (format === 'html') {
    const rows = flattenSections(snapshot);
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${snapshot.name}</title>
      <style>body{font-family:sans-serif;padding:24px;color:#1f2937}h1{color:#F6550C}
      table{border-collapse:collapse;width:100%;margin-top:16px}
      th,td{border:1px solid #e5e7eb;padding:8px 12px;text-align:left;font-size:14px}
      th{background:#f9fafb;text-transform:uppercase;font-size:12px}</style></head>
      <body><h1>${snapshot.name}</h1>
      <p>Period: ${new Date(snapshot.periodStart).toLocaleDateString()} - ${new Date(snapshot.periodEnd).toLocaleDateString()}</p>
      <p>Generated: ${new Date(snapshot.generatedAt ?? Date.now()).toLocaleString()} by ${snapshot.generatedByName ?? 'Marketing'}</p>
      <table><thead><tr><th>Section</th><th>Metric</th><th>Value</th></tr></thead><tbody>
      ${rows.map(([s, m, v]) => `<tr><td>${s}</td><td>${m}</td><td>${v}</td></tr>`).join('')}
      </tbody></table></body></html>`;
    res.setHeader('Content-Type', 'text/html');
    return res.send(html);
  }

  if (format === 'pdf') {
    const rows = flattenSections(snapshot);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.pdf"`);
    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);
    doc.fontSize(20).fillColor('#F6550C').text('Optima Connect Marketing Report', { align: 'left' });
    doc.moveDown(0.5);
    doc.fontSize(14).fillColor('#1f2937').text(snapshot.name);
    doc
      .fontSize(10)
      .fillColor('#6b7280')
      .text(
        `Period: ${new Date(snapshot.periodStart).toLocaleDateString()} - ${new Date(
          snapshot.periodEnd
        ).toLocaleDateString()}`
      );
    doc.moveDown(1);

    let currentSection = '';
    rows.forEach(([section, metric, value]) => {
      if (section !== currentSection) {
        currentSection = section;
        doc.moveDown(0.5);
        doc.fontSize(13).fillColor('#F6550C').text(section.toUpperCase());
      }
      doc.fontSize(11).fillColor('#1f2937').text(`${metric}: ${value}`);
    });

    doc.end();
    return;
  }

  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Optima Connect Marketing Dashboard';

    const overviewSheet = workbook.addWorksheet('Overview');
    overviewSheet.columns = [{ header: 'Field', key: 'field', width: 20 }, { header: 'Value', key: 'value', width: 40 }];
    overviewSheet.addRows([
      { field: 'Report Name', value: snapshot.name },
      { field: 'Period Start', value: new Date(snapshot.periodStart).toLocaleDateString() },
      { field: 'Period End', value: new Date(snapshot.periodEnd).toLocaleDateString() },
      { field: 'Generated By', value: snapshot.generatedByName ?? 'Marketing' },
    ]);

    for (const [section, metrics] of Object.entries(snapshot.sections)) {
      if (!metrics || typeof metrics !== 'object') continue;
      const sheet = workbook.addWorksheet(section.slice(0, 31));
      sheet.columns = [{ header: 'Metric', key: 'metric', width: 30 }, { header: 'Value', key: 'value', width: 30 }];
      sheet.addRows(
        Object.entries(metrics as Record<string, unknown>).map(([metric, value]) => ({ metric, value: String(value ?? '') }))
      );
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.xlsx"`);
    await workbook.xlsx.write(res);
    return res.end();
  }

  if (format === 'pptx') {
    const rows = flattenSections(snapshot);
    const pptx = new PptxGenJS();

    const titleSlide = pptx.addSlide();
    titleSlide.addText(snapshot.name, { x: 0.5, y: 1.5, fontSize: 28, bold: true, color: 'F6550C' });
    titleSlide.addText(
      `${new Date(snapshot.periodStart).toLocaleDateString()} - ${new Date(snapshot.periodEnd).toLocaleDateString()}`,
      { x: 0.5, y: 2.3, fontSize: 14, color: '6b7280' }
    );

    let currentSection = '';
    let bulletLines: string[] = [];
    let sectionSlide = pptx.addSlide();
    const flushSection = () => {
      if (currentSection && bulletLines.length) {
        sectionSlide.addText(currentSection.toUpperCase(), { x: 0.5, y: 0.4, fontSize: 20, bold: true, color: 'F6550C' });
        sectionSlide.addText(bulletLines.join('\n'), { x: 0.5, y: 1.2, fontSize: 14, color: '1f2937', bullet: true });
      }
    };
    rows.forEach(([section, metric, value]) => {
      if (section !== currentSection) {
        flushSection();
        currentSection = section;
        bulletLines = [];
        sectionSlide = pptx.addSlide();
      }
      bulletLines.push(`${metric}: ${value}`);
    });
    flushSection();

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.pptx"`);
    const buffer = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
    return res.send(buffer);
  }

  throw new AppError(httpStatus.BAD_REQUEST, 'Unsupported export format');
});

/**
 * Generates an unguessable public sharing token for external stakeholders.
 */
const createShareLink = catchAsync(async (req: Request, res: Response) => {
  const result = await ReportService.createShareLink(req.params.id);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Share link created successfully', data: result });
});

/**
 * Revokes public access to a report snapshot by clearing its share token.
 */
const revokeShareLink = catchAsync(async (req: Request, res: Response) => {
  await ReportService.revokeShareLink(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Share link revoked successfully', data: null });
});

/**
 * Public handler allowing any client with a valid unguessable token
 * to access a read-only snapshot of the report without logging in.
 */
const getSharedSnapshot = catchAsync(async (req: Request, res: Response) => {
  const result = await ReportService.getSharedSnapshot(req.params.token);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Shared report retrieved successfully', data: result });
});

export const ReportController = {
  createTemplate,
  getTemplates,
  deleteTemplate,
  generateReport,
  getSnapshots,
  getSnapshot,
  deleteSnapshot,
  exportSnapshot,
  createShareLink,
  revokeShareLink,
  getSharedSnapshot,
};
