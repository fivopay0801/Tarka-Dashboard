"use client";

import { INR_DENOMINATIONS } from "@/components/ui/CashDenominationInput";
import { API_BASE_URL } from "@/services/api";
import {
  tarkaApi,
  type BackendGoldLoan,
  type BackendMember,
} from "@/services/tarkaApi";
import type { CashDenominationsPayload } from "@/types";

const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, "");

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = String(url).trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:")) {
    return trimmed;
  }
  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${BACKEND_ORIGIN}${normalized}`;
}

function formatDateDMY(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return "";
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function addMonths(dateInput: string | Date, months: number): Date {
  const d = dateInput instanceof Date ? new Date(dateInput) : new Date(dateInput);
  d.setMonth(d.getMonth() + months);
  return d;
}

function extractPincode(address?: string | null): string {
  if (!address) return "";
  const match = String(address).match(/\b(\d{6})\b/);
  return match ? match[1] : "";
}

function numberToIndianWords(num: number): string {
  const n = Math.floor(Math.max(0, num));
  if (n === 0) return "Zero Rupees Only";
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  const twoDigits = (x: number) =>
    x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ""}`;
  const threeDigits = (x: number) => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return `${h ? `${ones[h]} Hundred` : ""}${h && rem ? " " : ""}${rem ? twoDigits(rem) : ""}`;
  };

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `${parts.join(" ")} Rupees Only`;
}

export async function openGoldLoanAgreementPrintPack(
  goldLoanId: string | number,
  options?: {
    loanOverride?: BackendGoldLoan | null;
    memberOverride?: BackendMember | null;
  }
): Promise<void> {
  if (typeof window === "undefined") return;

  const loan =
    options?.loanOverride || (await tarkaApi.getGoldLoanById(String(goldLoanId)));
  let member: BackendMember | null = options?.memberOverride || null;
  if (!member && loan.member_id) {
    try {
      member = await tarkaApi.getMemberById(String(loan.member_id));
    } catch {
      member = null;
    }
  }

  const origin = window.location.origin;
  const logoUrl = `${origin}/images/tarka-logo-en.jpg`;
  const goldPhotoUrl = resolveMediaUrl(loan.gold_photo_url);

  const disb = (loan as unknown as {
    disbursement?: {
      disbursed_amount?: number;
      payment_mode?: string;
      cash_denominations?: CashDenominationsPayload | null;
      payment_details?: Record<string, unknown> | null;
      transaction_id?: string | null;
      payment_reference?: string | null;
      recorded_by_name?: string | null;
      disbursed_at?: string | null;
    };
  }).disbursement;

  const pledgeNo = loan.loan_number;
  const fileNo =
    loan.file_no ||
    (member as unknown as { file_no?: string | null } | null)?.file_no ||
    "";
  const sanctionedAmount = Number(loan.loan_amount || 0);
  const disbursedAmount = Number(disb?.disbursed_amount ?? sanctionedAmount);
  const marketValue = Number(loan.market_value || 0);
  const ratePerGram = Number(loan.rate_per_gram || 0);
  const monthlyRate = Number(loan.base_monthly_rate || 2);
  const tenureMonths = 6;

  const loanDateRaw = disb?.disbursed_at || loan.disbursed_at || loan.created_at;
  const loanDateStr = formatDateDMY(loanDateRaw);
  const maturityDateStr = loanDateRaw
    ? formatDateDMY(addMonths(loanDateRaw, tenureMonths))
    : "";

  const memberName =
    member?.full_name || loan.member?.full_name || `Member #${loan.member_id}`;
  const memberPhone = member?.mobile || loan.member?.mobile || "—";
  const memberAddress = member?.address || "—";
  const memberPincode = extractPincode(memberAddress) || "411030";
  const valuerName = disb?.recorded_by_name || loan.assigned_by_name || "Society Valuer";

  const ornaments =
    Array.isArray(loan.ornaments) && loan.ornaments.length > 0
      ? loan.ornaments.map((o, idx) => {
          const gross = Number(o.gross_weight_grams ?? o.net_weight_grams ?? 0);
          const net = Number(o.net_weight_grams ?? gross);
          return {
            sr: idx + 1,
            desc: String(o.ornament_type || loan.ornament_type || "Gold Ornament").toUpperCase(),
            count: Number((o as unknown as { quantity?: number; count?: number }).quantity ?? (o as unknown as { count?: number }).count ?? 1),
            karat: String(o.purity || loan.purity || "22K").replace(/K/i, ""),
            gross,
            net,
            rate: Number(o.rate_per_gram ?? ratePerGram),
          };
        })
      : [
          {
            sr: 1,
            desc: String(loan.ornament_type || "Gold Ornament").toUpperCase(),
            count: 1,
            karat: String(loan.purity || "22K").replace(/K/i, ""),
            gross: Number(loan.gross_weight_grams ?? loan.weight_grams ?? 0),
            net: Number(loan.net_weight_grams ?? loan.weight_grams ?? 0),
            rate: ratePerGram,
          },
        ];

  const totalCount = ornaments.reduce((s, o) => s + o.count, 0);
  const totalGross = ornaments.reduce((s, o) => s + o.gross, 0);
  const totalNet = ornaments.reduce((s, o) => s + o.net, 0);

  const cashDenoms = disb?.cash_denominations?.notes || {};
  const paymentMode = disb?.payment_mode || "Cash";
  const isSplit = paymentMode === "Cash + Online";
  const splitDetails = disb?.payment_details || {};
  const cashPaidAmount = isSplit
    ? Number(splitDetails.cash_amount || 0)
    : paymentMode === "Cash"
      ? disbursedAmount
      : 0;
  const onlinePaidAmount = isSplit
    ? Number(splitDetails.online_amount || 0)
    : paymentMode !== "Cash"
      ? disbursedAmount
      : 0;
  const onlineRef = disb?.payment_reference || disb?.transaction_id || "";

  const denomRowsHtml = INR_DENOMINATIONS.filter((d) => d >= 10)
    .map((d) => {
      const count = Number(cashDenoms[String(d)] || 0);
      const subtotal = d * count;
      return `
        <tr>
          <td class="c-left">${d}</td>
          <td class="c-center">${count > 0 ? "×" : ""}</td>
          <td class="c-center">${count > 0 ? count : ""}</td>
          <td class="c-right">${subtotal > 0 ? `${subtotal.toLocaleString("en-IN")}/-` : ""}</td>
          <td class="c-right">${subtotal > 0 ? "00" : ""}</td>
        </tr>
      `;
    })
    .join("");

  const renderApplicationPage = (copyLabel: string) => `
  <div class="page">
    <div>
      <div class="header-row">
        <div class="brand-left">
          <img src="${escapeHtml(logoUrl)}" alt="Tarka Logo" />
          <div class="brand-name">Tarka Urban</div>
        </div>
        <div class="addr-right">
          शिवप्रसाद हौ. सो. प्लॉट नं. ६<br/>
          बँक बडोदा शेजारी, पानमाळा,<br/>
          सिंहगड रोड अग्रवाल शाळेसमोर, पुणे ४११०३०<br/>
          &#9742; ०२०-२४३३३८८०
        </div>
      </div>

      <div class="pledge-meta">
        सोने तारण वचन पत्र क्र. : ${escapeHtml(pledgeNo)}<br/>
        ${fileNo ? `खाता / फाइल क्र. : ${escapeHtml(fileNo)}<br/>` : ""}
        ${escapeHtml(copyLabel)}<br/>
        [Head Office]
      </div>

      <p style="margin: 0 0 10px;">
        प्रति,<br/>
        Tarka Urban<br/>
        पुणे महाराष्ट्र ४११०३०
      </p>

      <p style="text-align: justify; margin: 0 0 12px;">
        मी याव्दारे कर्जाची विनंती करतो/ करते कि रक्कम रु <strong>${sanctionedAmount.toFixed(2)}</strong> साठी कालावधी <strong>${tenureMonths}</strong> महिन्या करीता
        दिलेल्या वेळापत्रक वचन पत्र नुसार सोने कॅरेट <strong>18/22/24</strong> यासह सोन्याचे अंदाजे मूल्य रक्कम रु <strong>${marketValue.toFixed(2)}</strong> आहे.
        सोने तारण घेण्याचे कारण <strong>PERSONAL</strong> मी या सोन्याच्या दागिन्यांचा एकमात्र मालक आहे. <strong>${tenureMonths}</strong> महिन्यात व्याज किंवा मुद्दल माझ्याकडून परतफेड न झाल्यास कंपनी मला लिलावाची नोटीस नोंदणीकृत पत्त्यावर पाठवेल व लिलावपत्राची दखल न घेतल्यास कंपनी माझ्या वस्तूचा लिलाव करेल याची मला पूर्ण कल्पना आहे. Tarka Urban तर्फे वेळोवेळी लागणारे व्याज, सेवा कर, थकलेल्या रक्कमेवर दंडासहित मी सहमत आहे. मी दर महिन्याला व्याजाची रक्कम भरेल, तीन महिन्यापेक्षा जास्त व्याज थकू देणार नाही.
      </p>

      <p style="margin: 0 0 10px;">
        अर्जदाराचे नाव : <strong>${escapeHtml(memberName.toUpperCase())}</strong><br/>
        संपर्क क्रमांक : <strong>${escapeHtml(memberPhone)}</strong><br/>
        कायमस्वरूपी राहण्याचा पत्ता : <strong>${escapeHtml(memberAddress.toUpperCase())}</strong><br/>
        पिनकोड : <strong>${escapeHtml(memberPincode)}</strong>
      </p>

      <p style="font-weight: 700; margin: 8px 0 4px;">सोने तारणाचे स्वरूप व तपशील</p>
      <table>
        <thead>
          <tr>
            <th>अनु क्र.</th>
            <th>दागिन्याचे वर्णन</th>
            <th>नग</th>
            <th>कॅरेट</th>
            <th>स्थूल वजन</th>
            <th>निव्वळ वजन</th>
            <th>प्रति ग्रॅम भाव</th>
          </tr>
        </thead>
        <tbody>
          ${ornaments
            .map(
              (o) => `
            <tr>
              <td>${o.sr}</td>
              <td>${escapeHtml(o.desc)}</td>
              <td>${o.count}</td>
              <td>${escapeHtml(o.karat)}</td>
              <td>${o.gross.toFixed(3)}</td>
              <td>${o.net.toFixed(3)}</td>
              <td>${o.rate.toFixed(2)}</td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>

      <table>
        <thead>
          <tr>
            <th>एकूण नग</th>
            <th colspan="2">एकूण स्थूल वजन आणि निव्वळ वजन</th>
            <th>मूल्यांकन अंदाजे किंमत</th>
            <th>कर्ज मंजुरी रुपये</th>
            <th>कालावधी महिने करीता</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${totalCount}</td>
            <td>${totalGross.toFixed(3)}</td>
            <td>${totalNet.toFixed(3)}</td>
            <td>${marketValue.toFixed(2)}</td>
            <td>${sanctionedAmount.toFixed(2)}</td>
            <td>${tenureMonths}</td>
          </tr>
        </tbody>
      </table>

      <table>
        <tbody>
          <tr>
            <th style="width: 24%;">कर्ज दिनांक</th>
            <td style="width: 26%;">${escapeHtml(loanDateStr)}</td>
            <th style="width: 25%;">अंतिम परतफेड दिनांक</th>
            <td style="width: 25%;">${escapeHtml(maturityDateStr)}</td>
          </tr>
          <tr>
            <th>मूल्यांकन अधिकारी नाव</th>
            <td>${escapeHtml(valuerName.toUpperCase())}</td>
            <th>मूल्यांकन अधिकारी सही</th>
            <td></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="sig-row">ग्राहकाची सही</div>
  </div>
  `;

  const html = `<!DOCTYPE html>
<html lang="mr">
<head>
  <meta charset="UTF-8" />
  <title>सोने तारण वचन पत्र — ${escapeHtml(pledgeNo)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 14mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "Kohinoor Devanagari", "Noto Sans Devanagari", "Devanagari Sangam MN", "Arial Unicode MS", sans-serif;
      color: #111827;
      font-size: 11.5px;
      line-height: 1.48;
      background: #f3f4f6;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: #0a2463;
      color: #fff;
      padding: 10px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: system-ui, -apple-system, sans-serif;
      box-shadow: 0 2px 8px rgba(0,0,0,0.18);
    }
    .toolbar button {
      background: #10b981;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .toolbar button:hover { background: #059669; }
    .page {
      width: 210mm;
      min-height: 272mm;
      margin: 14px auto;
      background: #fff;
      padding: 14mm 16mm;
      box-shadow: 0 2px 12px rgba(0,0,0,0.08);
      position: relative;
      page-break-after: always;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .page:last-child { page-break-after: auto; }
    @media print {
      body { background: #fff; }
      .toolbar { display: none !important; }
      .page {
        width: auto;
        min-height: 272mm;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1.5px solid #1e3a8a;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .brand-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-left img {
      height: 68px;
      width: auto;
      object-fit: contain;
    }
    .brand-name {
      font-size: 20px;
      font-weight: 800;
      color: #0a2463;
      letter-spacing: 0.2px;
    }
    .addr-right {
      text-align: right;
      font-size: 10.5px;
      line-height: 1.4;
      color: #1f2937;
    }
    .pledge-meta {
      text-align: right;
      font-size: 11px;
      font-weight: 700;
      margin-bottom: 8px;
      line-height: 1.45;
    }
    .pledge-inline {
      text-align: right;
      font-size: 11px;
      font-weight: 700;
      margin-bottom: 10px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 12px;
      font-size: 11px;
    }
    th, td {
      border: 1px solid #374151;
      padding: 5px 7px;
      vertical-align: middle;
    }
    th {
      background: #f3f4f6;
      font-weight: 700;
      text-align: left;
    }
    .c-center { text-align: center; }
    .c-right { text-align: right; }
    .c-left { text-align: left; }
    .sig-row {
      display: flex;
      justify-content: flex-end;
      margin-top: 26px;
      padding-top: 6px;
      font-weight: 700;
    }
    .terms-title {
      text-align: center;
      font-size: 14px;
      font-weight: 800;
      margin: 6px 0 12px;
      text-decoration: underline;
    }
    .terms-list {
      margin: 0;
      padding-left: 18px;
      font-size: 11px;
      line-height: 1.52;
    }
    .terms-list li {
      margin-bottom: 7px;
      text-align: justify;
    }
    .auction-title {
      text-align: center;
      font-size: 15px;
      font-weight: 800;
      margin: 4px 0 10px;
    }
    .photo-box {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border: 1.5px dashed #9ca3af;
      border-radius: 10px;
      padding: 18px;
      margin: 16px 0;
      min-height: 185mm;
    }
    .photo-box img {
      max-width: 100%;
      max-height: 160mm;
      object-fit: contain;
      border-radius: 6px;
      border: 1px solid #d1d5db;
    }
    .pay-badge {
      margin-top: 10px;
      padding: 8px 12px;
      border: 1px solid #1e3a8a;
      background: #eff6ff;
      border-radius: 6px;
      font-size: 11px;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>Tarka Gold Loan Pledge Pack (6 Pages)</strong> — ${escapeHtml(pledgeNo)} (${escapeHtml(memberName)})
    </div>
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <!-- PAGE 1: APPLICATION & GOLD PLEDGE DETAILS (CUSTOMER COPY) -->
  ${renderApplicationPage("ग्राहक प्रत")}

  <!-- PAGE 2: APPLICATION & GOLD PLEDGE DETAILS (OFFICE COPY) -->
  ${renderApplicationPage("[OFFICE COPY]")}

  <!-- PAGE 2: TERMS & CONDITIONS -->
  <div class="page">
    <div>
      <div class="header-row">
        <div class="brand-left">
          <img src="${escapeHtml(logoUrl)}" alt="Tarka Logo" />
          <div class="brand-name">Tarka Urban</div>
        </div>
        <div class="addr-right">
          सोने तारण वचन पत्र क्र. : <strong>${escapeHtml(pledgeNo)}</strong>
          ${fileNo ? `<br/>खाता / फाइल क्र. : <strong>${escapeHtml(fileNo)}</strong>` : ""}
        </div>
      </div>

      <div class="terms-title">सोने तारण नियम व अटी</div>

      <ol class="terms-list">
        <li>कर्जाची परतफेड मागणी जास्तीत जास्त ६ महिन्या करीता किंवा कमीत कमी वचनपत्रात नमूद करून दिलेला कालावधी राहील.</li>
        <li>Tarka Urban कडे तारण सोन्याचे अलंकार व दागिने बँक लॉकर मध्ये सुरक्षित विमा पॉलिसी अंतर्गत बँकेच्या जबाबदारीवर ठेवण्यात येईल. तारण ठेवलेले अलंकार व दागिने फक्त पहिल्या दिवसासाठी Tarka Urban कडे साधारण लॉकर मध्ये ठेवले जातात, दागिने व अलंकार हाताळणी, तपासणी करतेवेळेस होणाऱ्या अपघाती नुकसानीस, गुन्हा, अनपेक्षित चोरी, दरोडा, नैसर्गिक आपत्ती इत्यादी घटनेची Tarka Urban जबाबदारी घेत नाही.</li>
        <li>Tarka Urban ने तारखेप्रमाणे निश्चित केलेला प्रती ग्राम भाव रु. <strong>${ratePerGram.toFixed(2)}</strong> हा कर्जदाराने मान्य केला आहे, जर सोन्याच्या बाजार भावा मध्ये अचानक चढउतार झाला तर Tarka Urban कर्जदाराकडून दिलेल्या रक्कमेतून समास परतफेड एक आठवड्याची नोटीस बजावून मागणी करेल, कर्जाची भाग रक्कम कर्जदाराला भरणे बंधनकारक राहील अन्यथा सोन्याचा दागिन्यांचा लिलाव केला जाईल.</li>
        <li>फ्लोटिंग व्याज दर नसून, निश्चित केलेला व्याज दर लागू राहील, भाग देय केल्यावर उर्वरित रक्कमेवर व्याज लागू होईल. व्याज दर महिना दरमहा राहील. मान्य केलेला व्याज दर : <strong>${monthlyRate}%</strong></li>
        <li>कमीतकमी एक महिन्याचे व्याज लागू होईल, तारण तारखेपासून महिन्याचे व्याज भरणा करणे बंधनकारक आहे. तारण महिन्याची तारीख संपल्यानंतर, जास्तीत जास्त तीन महिन्यापेक्षा व्याज थकणार नाही याची जबाबदारी कर्जदाराची आहे.</li>
        <li>Tarka Urban ने वेळोवेळी ठरवलेले प्रासंगिक शुल्क, मूल्यांकन शुल्क, नोटीस शुल्क व इतर शुल्क तारण खात्यात वर्ग केले जातील.</li>
        <li>Tarka Urban कडे कर्जाची आठवण करून देण्याचा अधिकार असून कर्जदाराला दिलेल्या मुदतीपूर्व कर्जाची मागणी कधीही केव्हाही करू शकेल. कर्जाची परतफेड दिलेल्या वेळेत न झाल्यास नोटीस / लिलाव पत्र ग्राहकाला दिलेल्या पत्त्यावर स्पीड पोस्ट द्वारे मराठी भाषेत बजावलं जाईल. दिलेला पत्ता चुकीचा असेल किंवा ग्राहकाला नोटीस पोहचू शकली नाही तर लिलावाला Tarka Urban जबाबदार राहणार नाही. तारण सोन्याचा लिलाव सार्वजनिक किंवा खाजगी वाटाघाटी मध्ये केला जाईल. Tarka Urban कडून आकारण्यात येणारा लिलाव प्रक्रियेची माहिती गोपनीय असून, ग्राहकाला लिलावाची कुठलीही माहिती मिळणार नाही. लिलाव प्रक्रियेत ग्राहक कुठल्याही प्रकारे हस्तक्षेप करू शकत नाही.</li>
        <li>खोटे सोने तारण ठेवणे व तसा प्रयत्न करणे हा कायदेशीर गुन्हा आहे, तसा प्रयत्न करणाऱ्यास त्वरित कायदेशीर पोलीस कार्यवाही केली जाईल.</li>
        <li>कर्जाची संपूर्ण रक्कम जो पर्यंत जमा होत नाही तो पर्यंत सोने ग्राहकाच्या ताब्यात मिळणार नाही. कर्जाची रक्कम, दागिने परतफेड झाल्यानंतर, दिलेले रक्कम, दागिने तपासून घेणे व वाचन पत्र वर खाते बंद सही करणे बंधनकारक आहे.</li>
        <li>ग्राहक पावती ही कंपनीची मालमत्ता असून पावती हरवल्यास १०० रुपये दंड आकारण्यात येईल, सोबत १०० रुपये चा स्टॅम्प पेपर अनिवार्य आहे.</li>
        <li>Tarka Urban नियम व अटी आरक्षित असून त्यात कधीही कुठलाही नियमांचा बदल Tarka Urban करू शकते या हेतू साठी प्रत्येक ग्राहकास नोटीस न बजावत कंपनीच्या नोटीस बोर्ड वर नवीन नियम व अटी ची नोटीस सगळ्यांसाठी प्रदर्शित केली जाईल.</li>
      </ol>

      <p style="margin-top: 12px; font-weight: 600;">
        वरील सर्व नियम व अटी मला समजावून सांगितल्या आहेत व , ते मला मान्य आहेत.
      </p>
    </div>

    <div class="sig-row">ग्राहकाची सही</div>
  </div>

  <!-- PAGE 3: DENOMINATION & DISBURSEMENT RECEIPT -->
  <div class="page">
    <div>
      <div class="header-row">
        <div class="brand-left">
          <img src="${escapeHtml(logoUrl)}" alt="Tarka Logo" />
          <div class="brand-name">Tarka Urban</div>
        </div>
        <div class="addr-right">
          सोने तारण वचन पत्र क्र. : <strong>${escapeHtml(pledgeNo)}</strong>
          ${fileNo ? `<br/>खाता / फाइल क्र. : <strong>${escapeHtml(fileNo)}</strong>` : ""}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width: 18%;">मूल्यवर्ग</th>
            <th style="width: 8%;" class="c-center">×</th>
            <th style="width: 18%;" class="c-center">नग / संख्या</th>
            <th style="width: 38%;" class="c-right">एकूण रुपये</th>
            <th style="width: 18%;" class="c-right">पैसे</th>
          </tr>
        </thead>
        <tbody>
          ${denomRowsHtml}
          <tr>
            <td></td>
            <td></td>
            <th>एकूण रक्कम</th>
            <td class="c-right"><strong>${disbursedAmount.toLocaleString("en-IN")}/-</strong></td>
            <td class="c-right"><strong>00</strong></td>
          </tr>
        </tbody>
      </table>

      <p style="margin-top: 14px; font-size: 12px;">
        अक्षरी रक्कम रुपये : <strong>${escapeHtml(numberToIndianWords(disbursedAmount))}</strong>
      </p>

      <div class="pay-badge">
        <strong>Payment Mode:</strong> ${escapeHtml(paymentMode)}
        ${
          isSplit
            ? ` • <strong>Cash:</strong> ₹${cashPaidAmount.toLocaleString("en-IN")} + <strong>${escapeHtml(String(splitDetails.online_mode || "Online"))}:</strong> ₹${onlinePaidAmount.toLocaleString("en-IN")}`
            : ""
        }
        ${onlineRef ? ` • <strong>Transaction ID / Ref:</strong> ${escapeHtml(onlineRef)}` : ""}
      </div>
    </div>

    <div class="sig-row">ग्राहकाची सही</div>
  </div>

  <!-- PAGE 4: AUCTION RECEIPT -->
  <div class="page">
    <div>
      <div class="header-row">
        <div class="brand-left">
          <img src="${escapeHtml(logoUrl)}" alt="Tarka Logo" />
          <div class="brand-name">Tarka Urban</div>
        </div>
        <div class="addr-right">
          सोने तारण वचन पत्र क्र. : <strong>${escapeHtml(pledgeNo)}</strong>
          ${fileNo ? `<br/>खाता / फाइल क्र. : <strong>${escapeHtml(fileNo)}</strong>` : ""}
        </div>
      </div>

      <div class="auction-title">लिलाव पावती</div>

      <table>
        <thead>
          <tr>
            <th style="width: 13%;">लिलावाचे तारीख</th>
            <th style="width: 15%;">तपशील व</th>
            <th style="width: 20%;">निविदाचे नाव व पत्ता</th>
            <th style="width: 18%;">रक्कम रुपये</th>
            <th style="width: 17%;">सेवा कर वजावट व इतर कोणतेही रुपये</th>
            <th style="width: 17%;">Tarka Urban सही व शिक्का</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td rowspan="2" style="height: 110px;"></td>
            <td rowspan="2"></td>
            <td rowspan="2"></td>
            <td style="height: 55px;"></td>
            <td rowspan="2"></td>
            <td rowspan="2"></td>
          </tr>
          <tr>
            <td style="height: 55px; vertical-align: top; text-align: center; font-weight: 700;">
              लिलाव निविदा सही
            </td>
          </tr>
        </tbody>
      </table>

      <table>
        <tbody>
          <tr>
            <td style="height: 75px; vertical-align: top; position: relative;">
              <div style="font-weight: 700;">दिलेल्या रक्कमेचे वर्णन</div>
              <div style="position: absolute; right: 10px; bottom: 8px; font-weight: 700;">
                शाखा व्यवस्थापक सही व शिक्का
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="sig-row">लिलाव पावती माहितीसाठी कर्जदाराची आगाऊ सही</div>
  </div>

  <!-- PAGE 5: GOLD PHOTOGRAPH -->
  <div class="page">
    <div>
      <div class="header-row">
        <div class="brand-left">
          <img src="${escapeHtml(logoUrl)}" alt="Tarka Logo" />
          <div class="brand-name">Tarka Urban</div>
        </div>
        <div class="addr-right">
          सोने तारण वचन पत्र क्र. : <strong>${escapeHtml(pledgeNo)}</strong>
          ${fileNo ? `<br/>खाता / फाइल क्र. : <strong>${escapeHtml(fileNo)}</strong>` : ""}
        </div>
      </div>

      <div class="auction-title">छायाचित्र</div>
    </div>

    <div class="photo-box">
      ${
        goldPhotoUrl
          ? `<img src="${escapeHtml(goldPhotoUrl)}" alt="Gold Ornament Photograph — ${escapeHtml(pledgeNo)}" />`
          : `<p style="color: #6b7280; font-size: 13px;">Gold ornament photograph not uploaded yet.</p>`
      }
      <p style="margin-top: 12px; font-size: 11px; color: #374151; text-align: center;">
        <strong>${escapeHtml(memberName)}</strong> • ${escapeHtml(pledgeNo)}${fileNo ? ` • खाता क्र. ${escapeHtml(fileNo)}` : ""} •
        ${ornaments.map((o) => `${escapeHtml(o.desc)} (${o.net.toFixed(3)}g • ${escapeHtml(o.karat)}K)`).join(", ")}
      </p>
    </div>

    <div class="sig-row">ग्राहकाची सही</div>
  </div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=960,height=800");
  if (!win) {
    throw new Error("Pop-up blocked. Please allow pop-ups to export the 5-page Pledge Pack PDF.");
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
