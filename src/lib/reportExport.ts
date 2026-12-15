"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { formatDateIN } from "@/lib/utils";
import { formatPaymentDetailsSummary } from "@/components/ui/PaymentModeDetailsInput";
import { hasBackendSession } from "@/services/api";
import { tarkaApi } from "@/services/tarkaApi";
import type { FixedDepositRecord, LoanDisbursementRecord, SharePurchaseRecord } from "@/types";
import type { BackendGoldLoan, BackendGoldLoanPayment } from "@/services/tarkaApi";

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface ExportColumn {
  header: string;
  key: string;
}

interface LoadedLogoAssets {
  headerDataUrl: string;
  watermarkDataUrl: string;
  aspectRatio: number;
}

const SOCIETY_BRAND_LINE = "Tarka Urban Co-op Credit Society Ltd. — Trust is Power !";
const LOGO_SRC = "/images/tarka-logo-en.jpg";

function sanitizePdf(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/₹/g, "Rs. ").replace(/[^\x20-\xFF]/g, " ").trim();
}

function loadLogoAssets(): Promise<LoadedLogoAssets | null> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const w = img.naturalWidth || 400;
        const h = img.naturalHeight || 200;
        const aspectRatio = w / h;

        // 1. Crisp header logo PNG
        const headerCanvas = document.createElement("canvas");
        headerCanvas.width = w;
        headerCanvas.height = h;
        const hCtx = headerCanvas.getContext("2d");
        if (!hCtx) {
          resolve(null);
          return;
        }
        hCtx.drawImage(img, 0, 0, w, h);
        const headerDataUrl = headerCanvas.toDataURL("image/png");

        // 2. Transparent low-opacity watermark PNG (strip white background)
        const wmCanvas = document.createElement("canvas");
        wmCanvas.width = w;
        wmCanvas.height = h;
        const wmCtx = wmCanvas.getContext("2d");
        if (!wmCtx) {
          resolve({ headerDataUrl, watermarkDataUrl: headerDataUrl, aspectRatio });
          return;
        }
        wmCtx.drawImage(img, 0, 0, w, h);
        const imgData = wmCtx.getImageData(0, 0, w, h);
        const pixels = imgData.data;
        for (let i = 0; i < pixels.length; i += 4) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          if (r > 235 && g > 235 && b > 235) {
            pixels[i + 3] = 0;
          } else {
            pixels[i + 3] = Math.round(pixels[i + 3] * 0.11);
          }
        }
        wmCtx.putImageData(imgData, 0, 0);
        const watermarkDataUrl = wmCanvas.toDataURL("image/png");

        resolve({ headerDataUrl, watermarkDataUrl, aspectRatio });
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = LOGO_SRC;
  });
}

export function exportToCsv(filename: string, columns: ExportColumn[], rows: object[]) {
  const timestamp = new Date().toLocaleString("en-IN");
  const brandLines = [
    `"${SOCIETY_BRAND_LINE}"`,
    `"Report File: ${filename.replace(/"/g, '""')}"`,
    `"Generated on: ${timestamp.replace(/"/g, '""')}"`,
    "",
  ];

  const headerLine = columns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(",");
  const dataLines = rows.map((row) => {
    const rec = row as Record<string, unknown>;
    return columns
      .map((c) => `"${String(rec[c.key] ?? "").replace(/"/g, '""')}"`)
      .join(",");
  });

  const csv = [...brandLines, headerLine, ...dataLines].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportToExcel(filename: string, sheetName: string, columns: ExportColumn[], rows: object[]) {
  const timestamp = new Date().toLocaleString("en-IN");
  const aoa: Array<Array<string | number>> = [
    [SOCIETY_BRAND_LINE],
    [`Report: ${sheetName}`, "", `Generated on: ${timestamp}`],
    [],
    columns.map((c) => c.header),
    ...rows.map((row) => {
      const rec = row as Record<string, unknown>;
      return columns.map((col) => {
        const val = rec[col.key];
        if (typeof val === "number") return val;
        return val === null || val === undefined ? "" : String(val);
      });
    }),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);
  if (columns.length > 1) {
    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: columns.length - 1 } },
    ];
  }
  worksheet["!cols"] = columns.map((col, colIdx) => {
    const maxLen = Math.max(
      col.header.length,
      ...rows.map((r) => String((r as Record<string, unknown>)[col.key] ?? "").length)
    );
    return { wch: Math.min(40, Math.max(12, maxLen + (colIdx === 0 ? 4 : 3))) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export async function exportToPdf(
  filename: string,
  title: string,
  columns: ExportColumn[],
  rows: object[]
) {
  const logoAssets = await loadLogoAssets();
  const doc = new jsPDF({ orientation: "landscape" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedText = `Generated on ${new Date().toLocaleString("en-IN")}`;

  // Header with Society Logo + Brand Title
  let textStartX = 14;
  if (logoAssets) {
    const maxLogoW = 44;
    const maxLogoH = 18;
    let logoWidth = maxLogoH * logoAssets.aspectRatio;
    let logoHeight = maxLogoH;
    if (logoWidth > maxLogoW) {
      logoWidth = maxLogoW;
      logoHeight = logoWidth / logoAssets.aspectRatio;
    }
    const logoY = 9 + (maxLogoH - logoHeight) / 2;
    doc.addImage(logoAssets.headerDataUrl, "PNG", 14, logoY, logoWidth, logoHeight);
    textStartX = 14 + logoWidth + 5;
  }

  doc.setFontSize(14);
  doc.setTextColor(21, 58, 138);
  doc.text(SOCIETY_BRAND_LINE, textStartX, 15);

  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(sanitizePdf(title), textStartX, 21);

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(generatedText, textStartX, 26);

  doc.setDrawColor(21, 58, 138);
  doc.setLineWidth(0.4);
  doc.line(14, 30, pageWidth - 14, 30);

  autoTable(doc, {
    startY: 34,
    head: [columns.map((c) => sanitizePdf(c.header))],
    body: rows.map((row) => {
      const rec = row as Record<string, unknown>;
      return columns.map((c) => sanitizePdf(rec[c.key]));
    }),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [21, 58, 138], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [244, 247, 252] },
    margin: { top: 20, bottom: 16, left: 14, right: 14 },
  });

  // Apply transparent centered Logo Watermark & page footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let pageNo = 1; pageNo <= totalPages; pageNo++) {
    doc.setPage(pageNo);

    if (logoAssets) {
      const wmWidth = 135;
      const wmHeight = wmWidth / logoAssets.aspectRatio;
      const wmX = (pageWidth - wmWidth) / 2;
      const wmY = (pageHeight - wmHeight) / 2 + 4;
      doc.addImage(logoAssets.watermarkDataUrl, "PNG", wmX, wmY, wmWidth, wmHeight);
    }

    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Tarka Urban Co-op Credit Society Ltd. • Official Report • Page ${pageNo} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: "center" }
    );
  }

  doc.save(`${filename}.pdf`);
}

interface CertificatePdfSpec {
  bannerTitle: string;
  statement: string;
  tableHeaders: string[];
  tableRow: string[];
  refCode: string;
  fileName: string;
}

async function exportCertificatePdf(spec: CertificatePdfSpec) {
  const logoAssets = await loadLogoAssets();
  const doc = new jsPDF({ orientation: "landscape" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const centerX = pageWidth / 2;

  // Double certificate border (Royal Blue outer + Saffron inner)
  doc.setDrawColor(21, 58, 138);
  doc.setLineWidth(1.4);
  doc.rect(10, 10, pageWidth - 20, pageHeight - 20);

  doc.setDrawColor(230, 126, 23);
  doc.setLineWidth(0.5);
  doc.rect(13.5, 13.5, pageWidth - 27, pageHeight - 27);

  // Header Logo centered
  let cursorY = 20;
  if (logoAssets) {
    const maxLogoH = 24;
    const maxLogoW = 68;
    let logoW = maxLogoH * logoAssets.aspectRatio;
    let logoH = maxLogoH;
    if (logoW > maxLogoW) {
      logoW = maxLogoW;
      logoH = logoW / logoAssets.aspectRatio;
    }
    doc.addImage(logoAssets.headerDataUrl, "PNG", centerX - logoW / 2, cursorY, logoW, logoH);
    cursorY += logoH + 6;
  } else {
    doc.setFontSize(18);
    doc.setTextColor(21, 58, 138);
    doc.text("TARKA URBAN CO-OP CREDIT SOCIETY LTD.", centerX, cursorY + 8, { align: "center" });
    cursorY += 16;
  }

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text("Tarka Urban Co-op Credit Society - Main Branch • Trust is Power !", centerX, cursorY, { align: "center" });
  cursorY += 11;

  // Certificate Banner Title
  doc.setFillColor(244, 247, 252);
  doc.setDrawColor(21, 58, 138);
  doc.setLineWidth(0.3);
  doc.roundedRect(centerX - 72, cursorY - 6.5, 144, 11, 2, 2, "FD");
  doc.setFontSize(14);
  doc.setTextColor(21, 58, 138);
  doc.text(sanitizePdf(spec.bannerTitle), centerX, cursorY + 1, { align: "center" });
  cursorY += 15;

  // Formal Certification Paragraph
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  const wrapped = doc.splitTextToSize(sanitizePdf(spec.statement), pageWidth - 68);
  doc.text(wrapped, centerX, cursorY, { align: "center" });
  cursorY += wrapped.length * 6 + 8;

  // Certificate Details Table
  autoTable(doc, {
    startY: cursorY,
    margin: { left: 24, right: 24 },
    head: [spec.tableHeaders.map((h) => sanitizePdf(h))],
    body: [spec.tableRow.map((cell) => sanitizePdf(cell))],
    styles: { fontSize: 9, cellPadding: 3.5, halign: "center" },
    headStyles: { fillColor: [21, 58, 138], textColor: 255, fontStyle: "bold" },
    theme: "grid",
  });

  // Centered Transparent Logo Watermark
  if (logoAssets) {
    const wmWidth = 148;
    const wmHeight = wmWidth / logoAssets.aspectRatio;
    doc.addImage(
      logoAssets.watermarkDataUrl,
      "PNG",
      centerX - wmWidth / 2,
      pageHeight / 2 - wmHeight / 2 + 6,
      wmWidth,
      wmHeight
    );
  }

  // Signatory Footer
  const sigY = pageHeight - 30;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(30, sigY, 85, sigY);
  doc.line(pageWidth - 85, sigY, pageWidth - 30, sigY);

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text("Society Stamp / Seal", 57.5, sigY + 5, { align: "center" });
  doc.text("Authorized Signatory", pageWidth - 57.5, sigY + 5, { align: "center" });

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Generated on ${new Date().toLocaleString("en-IN")} • Certificate Ref: ${sanitizePdf(spec.refCode)}`,
    centerX,
    pageHeight - 16,
    { align: "center" }
  );

  doc.save(spec.fileName);
}

export async function exportShareCertificatePdf(cert: SharePurchaseRecord) {
  if (hasBackendSession() && cert.id) {
    try {
      const blob = await tarkaApi.fetchShareCertificatePdfBlob(cert.id);
      triggerBlobDownload(blob, `TARKA_Share_Certificate_${sanitizePdf(cert.certificateNo)}.pdf`);
      return;
    } catch {
      // Fallback to local PDF if backend fetch fails
    }
  }
  const paySummary = formatPaymentDetailsSummary(
    cert.paymentMode,
    cert.paymentDetails,
    cert.paymentReference
  );
  await exportCertificatePdf({
    bannerTitle: "SHARE ALLOTMENT CERTIFICATE",
    statement: `This is to certify that ${cert.memberName} (Member ID: ${cert.memberId}) is the registered holder of ${cert.shares} Equity Share(s) of face value Rs. ${cert.faceValue.toLocaleString("en-IN")} each, totaling Rs. ${cert.totalAmount.toLocaleString("en-IN")}, allotted in Tarka Urban Co-op Credit Society Ltd.`,
    tableHeaders: [
      "Certificate No",
      "Member ID",
      "Member Name",
      "Shares",
      "Face Value",
      "Total Amount",
      "Mode & Reference",
      "Allotment Date",
      "Status",
    ],
    tableRow: [
      cert.certificateNo,
      cert.memberId,
      cert.memberName,
      String(cert.shares),
      `Rs. ${cert.faceValue.toLocaleString("en-IN")}`,
      `Rs. ${cert.totalAmount.toLocaleString("en-IN")}`,
      paySummary ? `${cert.paymentMode} (${paySummary})` : cert.paymentMode,
      formatDateIN(cert.purchaseDate),
      cert.status,
    ],
    refCode: cert.certificateNo,
    fileName: `${sanitizePdf(cert.certificateNo)}-Share-Certificate.pdf`,
  });
}

export async function exportFdCertificatePdf(fd: FixedDepositRecord) {
  if (hasBackendSession() && fd.id) {
    try {
      const blob = await tarkaApi.fetchFdCertificatePdfBlob(fd.id);
      triggerBlobDownload(blob, `TARKA_FD_Certificate_${sanitizePdf(fd.fdNumber)}.pdf`);
      return;
    } catch {
      // Fallback to local PDF if backend fetch fails
    }
  }
  const paySummary = formatPaymentDetailsSummary(
    fd.paymentMode,
    fd.paymentDetails,
    fd.paymentReference
  );
  await exportCertificatePdf({
    bannerTitle: "FIXED DEPOSIT RECEIPT & CERTIFICATE",
    statement: `This is to certify that ${fd.memberName} (Member ID: ${fd.memberId}) has placed a Fixed Deposit of Rs. ${fd.principal.toLocaleString("en-IN")} at ${fd.interestRatePA}% P.A. for ${fd.tenureMonths} Months with Tarka Urban Co-op Credit Society Ltd., maturing on ${formatDateIN(fd.maturityDate)} for Rs. ${fd.maturityAmount.toLocaleString("en-IN")}.${paySummary ? ` Receipt Mode: ${fd.paymentMode} (${paySummary}).` : ""}`,
    tableHeaders: [
      "FD Number",
      "Member ID",
      "Member Name",
      "Principal",
      "Rate (% P.A.)",
      "Tenure",
      "Maturity Value",
      "Start Date",
      "Maturity Date",
      "Status",
    ],
    tableRow: [
      fd.fdNumber,
      fd.memberId,
      fd.memberName,
      `Rs. ${fd.principal.toLocaleString("en-IN")}`,
      `${fd.interestRatePA}% P.A.`,
      `${fd.tenureMonths} Months`,
      `Rs. ${fd.maturityAmount.toLocaleString("en-IN")}`,
      formatDateIN(fd.startDate),
      formatDateIN(fd.maturityDate),
      fd.status,
    ],
    refCode: fd.fdNumber,
    fileName: `${sanitizePdf(fd.fdNumber)}-FD-Certificate.pdf`,
  });
}

export async function exportDisbursementVoucherPdf(disb: LoanDisbursementRecord) {
  const paidTo = disb.paidToName || disb.accountHolderName || disb.memberName;
  const amountPaid = disb.disbursedAmount ?? disb.netDisbursementAmount;
  const paySummary = formatPaymentDetailsSummary(
    disb.payoutMethod,
    disb.paymentDetails,
    disb.utrReference
  );

  await exportCertificatePdf({
    bannerTitle: "LOAN DISBURSEMENT RECORD VOUCHER",
    statement: `This is to confirm that Rs. ${amountPaid.toLocaleString("en-IN")} (Sanctioned Rs. ${disb.sanctionedAmount.toLocaleString("en-IN")} less fee Rs. ${disb.processingFee.toLocaleString("en-IN")}) for Loan ${disb.loanNo} was recorded as paid to ${paidTo} (${disb.memberId}) via ${disb.payoutMethod || "Bank Transfer"} (${paySummary || `Txn ID: ${disb.utrReference || "-"}`}).`,
    tableHeaders: [
      "Loan No",
      "Member",
      "Paid To",
      "Sanctioned",
      "Amount Paid",
      "Mode",
      "Payment Details / Ref",
      "Recorded By",
    ],
    tableRow: [
      disb.loanNo,
      `${disb.memberName} (${disb.memberId})`,
      paidTo,
      `Rs. ${disb.sanctionedAmount.toLocaleString("en-IN")}`,
      `Rs. ${amountPaid.toLocaleString("en-IN")}`,
      disb.payoutMethod || "-",
      paySummary || disb.utrReference || "-",
      disb.disbursedBy || "-",
    ],
    refCode: disb.loanNo,
    fileName: `${sanitizePdf(disb.loanNo)}-Disbursement-Voucher.pdf`,
  });
}

export async function exportGoldLoanReceiptPdf(
  loan: BackendGoldLoan,
  payment: BackendGoldLoanPayment
) {
  const memberName = loan.member?.full_name || `Member #${loan.member_id}`;
  const memberId = loan.member?.member_id || String(loan.member_id);
  const waivedAmount = Number(payment.interest_waived_amount || 0);
  const waiverStatement =
    waivedAmount > 0
      ? ` Interest waiver: Rs. ${waivedAmount.toLocaleString("en-IN")} collected at ${Number(payment.applied_monthly_rate)}% per month; reason: ${payment.interest_waiver_reason || "not provided"}.`
      : "";

  await exportCertificatePdf({
    bannerTitle: "GOLD LOAN PAYMENT RECEIPT",
    statement: `This receipt confirms that Rs. ${Number(payment.total_paid).toLocaleString("en-IN")} was collected from ${memberName} (${memberId}) against Gold Loan ${loan.loan_number} via ${payment.payment_mode}. Interest received: Rs. ${Number(payment.interest_paid).toLocaleString("en-IN")}; principal received: Rs. ${Number(payment.principal_paid).toLocaleString("en-IN")}; remaining principal after payment: Rs. ${Number(payment.remaining_principal).toLocaleString("en-IN")}.${waiverStatement}`,
    tableHeaders: [
      "Receipt ID",
      "Loan No",
      "Member",
      "Payment Date",
      "Interest Paid",
      "Interest Waived",
      "Principal Paid",
      "Total Collected",
      "Remaining Bal.",
      "Mode",
    ],
    tableRow: [
      payment.receipt_id,
      loan.loan_number,
      `${memberName} (${memberId})`,
      formatDateIN(String(payment.created_at).slice(0, 10)),
      `Rs. ${Number(payment.interest_paid).toLocaleString("en-IN")}`,
      `Rs. ${waivedAmount.toLocaleString("en-IN")}`,
      `Rs. ${Number(payment.principal_paid).toLocaleString("en-IN")}`,
      `Rs. ${Number(payment.total_paid).toLocaleString("en-IN")}`,
      `Rs. ${Number(payment.remaining_principal).toLocaleString("en-IN")}`,
      payment.payment_mode,
    ],
    refCode: payment.receipt_id,
    fileName: `${sanitizePdf(payment.receipt_id)}-${sanitizePdf(loan.loan_number)}-Payment-Receipt.pdf`,
  });
}

export async function exportGoldLoanReconciliationPdf(
  loanNo: string,
  memberName: string,
  memberId: string,
  history: Array<{
    id: number;
    actor_role: string;
    reason: string;
    changed_fields: Record<string, { before: unknown; after: unknown }>;
    created_at: string;
  }>
) {
  const doc = new jsPDF({ orientation: "landscape" });
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(21, 58, 138);
  doc.rect(0, 0, pageWidth, 24, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text("GOLD LOAN RECONCILIATION HISTORY", 14, 16);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  doc.text(`Loan: ${sanitizePdf(loanNo)}  |  Member: ${sanitizePdf(memberName)} (${sanitizePdf(memberId)})`, 14, 34);

  const rows = history.map((entry) => {
    const changes = Object.entries(entry.changed_fields)
      .map(([field, change]) => `${field}: ${String(change.before ?? "—")} -> ${String(change.after ?? "—")}`)
      .join("\n");
    return [
      String(entry.id),
      formatDateIN(String(entry.created_at).slice(0, 10)),
      sanitizePdf(entry.actor_role),
      sanitizePdf(entry.reason),
      sanitizePdf(changes || "—"),
    ];
  });

  autoTable(doc, {
    startY: 42,
    head: [["Trail ID", "Date", "Edited By", "Reason", "Before -> After Changes"]],
    body: rows,
    styles: { fontSize: 8, cellPadding: 3, overflow: "linebreak", valign: "top" },
    headStyles: { fillColor: [21, 58, 138], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Generated on ${new Date().toLocaleString("en-IN")} • Page ${page} of ${pageCount}`,
      pageWidth - 14,
      doc.internal.pageSize.getHeight() - 8,
      { align: "right" }
    );
  }

  doc.save(`${sanitizePdf(loanNo)}-Reconciliation-Trails.pdf`);
}
