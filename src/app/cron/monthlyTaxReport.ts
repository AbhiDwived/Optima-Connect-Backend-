import cron from "node-cron";
import { GSTServices } from "../modules/tax/gst.service";
import fs from "fs";
import path from "path";
import logger from '../utils/logger';

const monthlyTaxReportJob = cron.schedule("0 9 1 * *", async () => {
  try {
    logger.info("🔄 Starting monthly tax report generation...");

    const currentDate = new Date();
    const lastMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
    const lastMonthEnd = new Date(currentDate.getFullYear(), currentDate.getMonth(), 0);

    const taxReport = await GSTServices.getMonthlyTaxReport(
      undefined, // All sellers
      lastMonth.getMonth() + 1,
      lastMonth.getFullYear()
    );

    const csvPath = await GSTServices.exportTaxCSV(
      undefined, // All sellers
      lastMonth,
      lastMonthEnd
    );

    const summaryReport = {
      reportDate: new Date().toISOString(),
      period: {
        month: lastMonth.getMonth() + 1,
        year: lastMonth.getFullYear(),
        startDate: lastMonth.toISOString(),
        endDate: lastMonthEnd.toISOString()
      },
      summary: {
        totalSellers: taxReport.length,
        totalSales: taxReport.reduce((sum, item) => sum + item.totalSales, 0),
        totalTax: taxReport.reduce((sum, item) => sum + item.totalTax, 0),
        totalInvoices: taxReport.reduce((sum, item) => sum + item.invoiceCount, 0)
      },
      details: taxReport,
      csvExportPath: csvPath
    };

    const summaryPath = `reports/monthly-tax-summary-${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, '0')}.json`;
    const summaryDir = path.dirname(summaryPath);

    if (!fs.existsSync(summaryDir)) {
      await fs.promises.mkdir(summaryDir, { recursive: true });
    }

    await fs.promises.writeFile(summaryPath, JSON.stringify(summaryReport, null, 2));

    logger.info("✅ Monthly tax report generated successfully");
    logger.info(`📊 Summary: ${summaryReport.summary.totalInvoices} invoices, ₹${summaryReport.summary.totalSales} sales, ₹${summaryReport.summary.totalTax} tax`);
    logger.info(`📁 Files: ${csvPath}, ${summaryPath}`);

  } catch (error) {
    logger.error("❌ Monthly tax report generation failed:", error);
  }
}, {
  timezone: "Asia/Kolkata"
});

export const generateMonthlyTaxReport = async (month?: number, year?: number) => {
  try {
    const targetDate = new Date();
    const targetMonth = month || targetDate.getMonth();
    const targetYear = year || targetDate.getFullYear();

    const startDate = new Date(targetYear, targetMonth, 1);
    const endDate = new Date(targetYear, targetMonth + 1, 0);

    const taxReport = await GSTServices.getMonthlyTaxReport(undefined, targetMonth + 1, targetYear);
    const csvPath = await GSTServices.exportTaxCSV(undefined, startDate, endDate);

    return {
      success: true,
      report: taxReport,
      csvPath,
      summary: {
        totalSellers: taxReport.length,
        totalSales: taxReport.reduce((sum, item) => sum + item.totalSales, 0),
        totalTax: taxReport.reduce((sum, item) => sum + item.totalTax, 0),
        totalInvoices: taxReport.reduce((sum, item) => sum + item.invoiceCount, 0)
      }
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error"
    };
  }
};

export const startMonthlyTaxReportJob = () => {
  monthlyTaxReportJob.start();
  logger.info("📅 Monthly tax report cron job started");
};

export const stopMonthlyTaxReportJob = () => {
  monthlyTaxReportJob.stop();
  logger.info("⏹️ Monthly tax report cron job stopped");
};

export default monthlyTaxReportJob;