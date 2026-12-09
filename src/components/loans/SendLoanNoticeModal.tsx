"use client";

import React, { useEffect, useState } from "react";
import { Bell, Globe, Mail, Send } from "lucide-react";
import { Button, Input, Modal, useToast } from "@/components/ui";
import { tarkaApi } from "@/services/tarkaApi";
import { formatINR } from "@/lib/utils";
import type { LoanNoticeType, SendLoanNoticeResponse } from "@/types";

export type NoticeLanguage = "en" | "hi" | "mr";

export interface NoticeTargetLoan {
  id: number | string;
  loan_number: string;
  member_name: string;
  member_code: string;
  member_phone?: string | null;
  member_email?: string | null;
  outstanding_principal: number;
  interest_due: number;
  days_overdue: number;
}

interface SendLoanNoticeModalProps {
  loan: NoticeTargetLoan | null;
  onClose: () => void;
  onSuccess?: (res: SendLoanNoticeResponse) => void;
}

const LANGUAGE_OPTIONS: { value: NoticeLanguage; label: string; native: string }[] = [
  { value: "en", label: "English", native: "EN" },
  { value: "hi", label: "हिन्दी (Hindi)", native: "HI" },
  { value: "mr", label: "मराठी (Marathi)", native: "MR" },
];

const LANGUAGE_NAME: Record<NoticeLanguage, string> = {
  en: "English",
  hi: "हिन्दी (Hindi)",
  mr: "मराठी (Marathi)",
};

const TEMPLATE_OPTIONS: { value: LoanNoticeType; label: string; desc: string }[] = [
  {
    value: "reminder",
    label: "1. Overdue Reminder",
    desc: "Polite reminder for overdue interest / principal",
  },
  {
    value: "npa_demand",
    label: "2. Formal NPA Demand Notice",
    desc: "90+ days NPA classification warning & 15-day demand",
  },
  {
    value: "final_auction",
    label: "3. Final Auction Warning",
    desc: "180+ days final notice before pledged gold auction",
  },
];

function buildSingleLanguageTemplate(
  type: LoanNoticeType,
  lang: NoticeLanguage,
  loan: NoticeTargetLoan
): { subject: string; message: string } {
  const totalDue = Number(loan.outstanding_principal || 0) + Number(loan.interest_due || 0);
  const dueStr = formatINR(totalDue);
  const interestStr = formatINR(loan.interest_due || 0);
  const principalStr = formatINR(loan.outstanding_principal || 0);

  if (lang === "hi") {
    if (type === "reminder") {
      return {
        subject: `अतिदेय भुगतान अनुस्मारक — गोल्ड लोन ${loan.loan_number}`,
        message: `प्रिय ${loan.member_name},\n\nयह विनम्र अनुस्मारक है कि आपके गोल्ड लोन (${loan.loan_number}) का भुगतान ${loan.days_overdue} दिनों से बकाया है।\n\nबकाया ब्याज: ${interestStr}\nबकाया मूलधन: ${principalStr}\nकुल देय राशि: ${dueStr}\n\nकृपया दंडात्मक ब्याज से बचने के लिए शीघ्र अपनी शाखा में जाकर बकाया राशि जमा करें।\n\nभवदीय,\nतर्का अर्बन को-ऑप क्रेडिट सोसाइटी लि.`,
      };
    }
    if (type === "final_auction") {
      return {
        subject: `स्वर्ण नीलामी से पूर्व अंतिम सूचना — गोल्ड लोन ${loan.loan_number}`,
        message: `प्रिय ${loan.member_name},\n\nपूर्व अनुस्मारकों के बावजूद आपका गोल्ड लोन (${loan.loan_number}) ${loan.days_overdue} दिनों से बकाया है और गंभीर एनपीए (NPA) श्रेणी में आ चुका है।\n\nकुल बकाया राशि: ${dueStr} (मूलधन: ${principalStr}, ब्याज: ${interestStr})।\n\nआपको यह अंतिम सूचना दी जाती है कि इस नोटिस की तिथि से 7 दिनों के भीतर संपूर्ण बकाया राशि जमा करें। अन्यथा सोसाइटी के नियमों के अनुसार गिरवी रखे गए स्वर्ण आभूषणों की नीलामी की प्रक्रिया प्रारंभ की जाएगी।\n\nभवदीय,\nवसूली एवं एनपीए विभाग\nतर्का अर्बन को-ऑप क्रेडिट सोसाइटी लि.`,
      };
    }
    return {
      subject: `औपचारिक एनपीए (NPA) मांग सूचना — गोल्ड लोन ${loan.loan_number}`,
      message: `प्रिय ${loan.member_name},\n\nआपका गोल्ड लोन खाता (${loan.loan_number}) ${loan.days_overdue} दिनों से अधिक समय से अनियमित है और इसे एनपीए (NPA) निगरानी में चिह्नित किया गया है।\n\nबकाया मूलधन: ${principalStr}\nबकाया ब्याज: ${interestStr}\nकुल देय राशि: ${dueStr}\n\nकृपया इस सूचना की प्राप्ति के 15 दिनों के भीतर बकाया ब्याज एवं मूलधन जमा कर खाता नियमित करें, अन्यथा दंडात्मक शुल्क एवं विधिक/संपार्श्विक कार्रवाई की जाएगी।\n\nभवदीय,\nवसूली एवं एनपीए विभाग\nतर्का अर्बन को-ऑप क्रेडिट सोसायटी लि.`,
    };
  }

  if (lang === "mr") {
    if (type === "reminder") {
      return {
        subject: `थकीत हप्ता स्मरणपत्र — गोल्ड लोन ${loan.loan_number}`,
        message: `प्रिय ${loan.member_name},\n\nआपल्या गोल्ड लोन (${loan.loan_number}) खात्याचे देयक मागील ${loan.days_overdue} दिवसांपासून थकीत आहे, याची नम्र आठवण करून देण्यात येत आहे.\n\nथकीत व्याज: ${interestStr}\nबाकी मुद्दल: ${principalStr}\nएकूण देय रक्कम: ${dueStr}\n\nदंडात्मक व्याज टाळण्यासाठी कृपया लवकरात लवकर शाखेत येऊन थकीत रक्कम भरावी.\n\nआपला नम्र,\nतर्का अर्बन को-ऑप क्रेडिट सोसायटी लि.`,
      };
    }
    if (type === "final_auction") {
      return {
        subject: `सोने लिलावापूर्वी अंतिम नोटीस — गोल्ड लोन ${loan.loan_number}`,
        message: `प्रिय ${loan.member_name},\n\nवारंवार स्मरणपत्र देऊनही आपले गोल्ड लोन (${loan.loan_number}) मागील ${loan.days_overdue} दिवसांपासून थकीत असून ते गंभीर एनपीए (NPA) वर्गात आले आहे.\n\nएकूण थकीत रक्कम: ${dueStr} (मुद्दल: ${principalStr}, व्याज: ${interestStr}).\n\nया अंतिम नोटिसीद्वारे आपणास कळविण्यात येते की, नोटीस मिळाल्यापासून 7 दिवसांच्या आत संपूर्ण थकीत रक्कम भरावी. अन्यथा संस्थेच्या नियमांनुसार गहाण ठेवलेल्या सोन्याच्या दागिन्यांचा लिलाव करण्याची प्रक्रिया सुरू केली जाईल.\n\nआपला नम्र,\nवसुली व एनपीए विभाग\nतर्का अर्बन को-ऑप क्रेडिट सोसायटी लि.`,
      };
    }
    return {
      subject: `अधिकृत एनपीए (NPA) मागणी नोटीस — गोल्ड लोन ${loan.loan_number}`,
      message: `प्रिय ${loan.member_name},\n\nआपले गोल्ड लोन खाते (${loan.loan_number}) ${loan.days_overdue} दिवसांपेक्षा अधिक काळ थकीत असल्यामुळे एनपीए (NPA) देखरेखीखाली नोंदवले गेले आहे.\n\nबाकी मुद्दल: ${principalStr}\nथकीत व्याज: ${interestStr}\nएकूण देय रक्कम: ${dueStr}\n\nकृपया ही नोटीस मिळाल्यापासून 15 दिवसांच्या आत थकीत व्याज व मुद्दल भरून खाते नियमित करावे, अन्यथा दंडात्मक शुल्क व पुढील कायदेशीर कारवाई करण्यात येईल.\n\nआपला नम्र,\nवसुली व एनपीए विभाग\nतर्का अर्बन को-ऑप क्रेडिट सोसायटी लि.`,
    };
  }

  if (type === "reminder") {
    return {
      subject: `Overdue Payment Reminder — Gold Loan ${loan.loan_number}`,
      message: `Dear ${loan.member_name},\n\nThis is a gentle reminder that your Gold Loan (${loan.loan_number}) currently has an overdue period of ${loan.days_overdue} days.\n\nAccrued Interest Due: ${interestStr}\nOutstanding Principal: ${principalStr}\nTotal Payable: ${dueStr}\n\nKindly visit your branch or clear the overdue interest at the earliest to avoid penal interest escalation.\n\nRegards,\nTarka Urban Co-op Credit Society Ltd.`,
    };
  }
  if (type === "final_auction") {
    return {
      subject: `FINAL NOTICE BEFORE GOLD AUCTION — Gold Loan ${loan.loan_number}`,
      message: `Dear ${loan.member_name},\n\nDespite earlier reminders, your Gold Loan (${loan.loan_number}) remains unpaid for ${loan.days_overdue} days and is classified in Critical NPA status.\n\nTotal Outstanding Dues: ${dueStr} (Principal: ${principalStr}, Interest: ${interestStr}).\n\nYou are hereby given 7 days from the date of this notice to clear the full overdue amount. Failing which, Tarka Urban Co-op Credit Society Ltd. will be constrained to initiate auction proceedings for the pledged gold ornaments as per society bylaws without further reference.\n\nRegards,\nRecovery & NPA Department\nTarka Urban Co-op Credit Society Ltd.`,
    };
  }
  return {
    subject: `FORMAL NPA DEMAND NOTICE — Gold Loan ${loan.loan_number}`,
    message: `Dear ${loan.member_name},\n\nYour Gold Loan account (${loan.loan_number}) has crossed ${loan.days_overdue} days without repayment and is flagged under Non-Performing Asset (NPA) monitoring.\n\nOutstanding Principal: ${principalStr}\nAccrued Interest Due: ${interestStr}\nTotal Dues: ${dueStr}\n\nPlease treat this as a formal demand notice to remit the overdue interest and regularize your account within 15 days of receipt of this notice to avoid penal charges and collateral enforcement action.\n\nRegards,\nRecovery & NPA Department\nTarka Urban Co-op Credit Society Ltd.`,
  };
}

type DraftByLang = Record<NoticeLanguage, { subject: string; message: string }>;

function buildAllDrafts(type: LoanNoticeType, loan: NoticeTargetLoan): DraftByLang {
  return {
    en: buildSingleLanguageTemplate(type, "en", loan),
    hi: buildSingleLanguageTemplate(type, "hi", loan),
    mr: buildSingleLanguageTemplate(type, "mr", loan),
  };
}

export default function SendLoanNoticeModal({
  loan,
  onClose,
  onSuccess,
}: SendLoanNoticeModalProps) {
  const { addToast } = useToast();
  const [noticeType, setNoticeType] = useState<LoanNoticeType>("npa_demand");
  const [selectedLanguages, setSelectedLanguages] = useState<NoticeLanguage[]>(["en"]);
  const [drafts, setDrafts] = useState<DraftByLang>({
    en: { subject: "", message: "" },
    hi: { subject: "", message: "" },
    mr: { subject: "", message: "" },
  });
  const [sendEmail, setSendEmail] = useState(true);
  const [sendAppPush, setSendAppPush] = useState(true);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (!loan) return;
    const defaultType: LoanNoticeType =
      loan.days_overdue >= 180
        ? "final_auction"
        : loan.days_overdue >= 90
          ? "npa_demand"
          : "reminder";
    setNoticeType(defaultType);
    setSelectedLanguages(["en"]);
    setDrafts(buildAllDrafts(defaultType, loan));
    setRecipientEmail(loan.member_email || "");
    setSendEmail(Boolean(loan.member_email) || true);
    setSendAppPush(true);
  }, [loan]);

  const handleTemplateChange = (nextType: LoanNoticeType) => {
    setNoticeType(nextType);
    if (!loan) return;
    setDrafts(buildAllDrafts(nextType, loan));
  };

  const handleLanguageToggle = (lang: NoticeLanguage) => {
    if (selectedLanguages.includes(lang)) {
      if (selectedLanguages.length === 1) {
        addToast({
          type: "info",
          message: "At least 1 notice language must remain selected.",
        });
        return;
      }
      setSelectedLanguages(selectedLanguages.filter((l) => l !== lang));
      return;
    }

    if (selectedLanguages.length >= 2) {
      setSelectedLanguages([selectedLanguages[1], lang]);
      addToast({
        type: "info",
        message: "Up to 2 languages can be selected (each sends its own PDF).",
      });
      return;
    }

    setSelectedLanguages([...selectedLanguages, lang]);
  };

  const updateDraft = (lang: NoticeLanguage, field: "subject" | "message", value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [lang]: {
        ...prev[lang],
        [field]: value,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loan) return;

    const items = selectedLanguages.map((lang) => ({
      language: lang,
      subject: drafts[lang].subject.trim(),
      message: drafts[lang].message.trim(),
    }));

    if (items.some((i) => !i.subject || !i.message)) {
      addToast({
        type: "error",
        message: "Subject and notice message are required for each selected language.",
      });
      return;
    }
    if (!sendEmail && !sendAppPush) {
      addToast({ type: "error", message: "Enable at least Email or App Notification." });
      return;
    }
    if (sendEmail && !recipientEmail.trim() && !sendAppPush) {
      addToast({
        type: "error",
        message: "Enter a recipient email address or enable App Notification.",
      });
      return;
    }

    setIsSending(true);
    try {
      const res = await tarkaApi.sendLoanNotice(loan.id, {
        notice_type: noticeType,
        items,
        send_email: sendEmail && Boolean(recipientEmail.trim()),
        send_app_notification: sendAppPush,
        recipient_email: recipientEmail.trim() || undefined,
      });

      const count = res.notices?.length || 1;
      if (res.email_error) {
        addToast({
          type: "info",
          message: `${count} notice(s) saved & notified, but email failed: ${res.email_error}`,
        });
      } else {
        const channelsSummary = [
          res.email_sent ? `Email with ${count} PDF${count > 1 ? "s" : ""} sent` : null,
          res.notification_sent ? "App notification published" : null,
        ]
          .filter(Boolean)
          .join(" • ");
        addToast({
          type: "success",
          message: `Issued ${count} notice${count > 1 ? "s" : ""}${channelsSummary ? ` (${channelsSummary})` : ""}.`,
        });
      }
      onSuccess?.(res);
      onClose();
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Could not send notice",
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(loan)}
      onClose={() => {
        if (!isSending) onClose();
      }}
      title="Issue Official Loan Notice"
      subtitle={
        loan
          ? `${loan.loan_number} • ${loan.member_name} (${loan.member_code}) • ${loan.days_overdue} days overdue`
          : ""
      }
      icon={<Send className="h-5 w-5" />}
      size="lg"
      footer={
        <>
          <Button variant="outline" disabled={isSending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="send-loan-notice-form"
            loading={isSending}
            icon={<Send className="h-4 w-4" />}
          >
            {isSending
              ? "Sending Notice..."
              : selectedLanguages.length > 1
                ? "Send 2 Separate PDFs"
                : "Send Notice & Generate PDF"}
          </Button>
        </>
      }
    >
      {loan && (
        <form id="send-loan-notice-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-rose-200 bg-rose-50/60 p-3 text-xs">
            <div>
              <span className="text-neutral-500">Outstanding Principal</span>
              <p className="font-extrabold text-neutral-900 text-sm">
                {formatINR(loan.outstanding_principal)}
              </p>
            </div>
            <div>
              <span className="text-neutral-500">Accrued Interest Due</span>
              <p className="font-extrabold text-rose-700 text-sm">
                {formatINR(loan.interest_due)}
              </p>
            </div>
            <div>
              <span className="text-neutral-500">Days Since Last Payment</span>
              <p className="font-extrabold text-neutral-900 text-sm">{loan.days_overdue} days</p>
            </div>
          </div>

          {/* Language Selector (1 or 2 languages, each generates a separate PDF) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-700">
                <Globe className="h-3.5 w-3.5 text-primary-600" />
                Notice Language(s)
              </label>
              <span className="text-[11px] text-neutral-500">
                {selectedLanguages.length === 2
                  ? "2 languages selected — sends 2 separate PDFs"
                  : "Select 1 or 2 languages (separate PDF per language)"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {LANGUAGE_OPTIONS.map((opt) => {
                const isSelected = selectedLanguages.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleLanguageToggle(opt.value)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? "border-primary-600 bg-primary-50 text-primary-800 ring-1 ring-primary-500"
                        : "border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                        isSelected
                          ? "bg-primary-600 text-white"
                          : "bg-neutral-100 text-neutral-500"
                      }`}
                    >
                      {opt.native}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 mb-1.5">
              Notice Template
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {TEMPLATE_OPTIONS.map((tpl) => (
                <button
                  key={tpl.value}
                  type="button"
                  onClick={() => handleTemplateChange(tpl.value)}
                  className={`text-left rounded-xl border p-2.5 transition-all cursor-pointer ${
                    noticeType === tpl.value
                      ? "border-primary-600 bg-primary-50/70 ring-1 ring-primary-500"
                      : "border-neutral-200 bg-white hover:border-neutral-300"
                  }`}
                >
                  <p className="text-xs font-bold text-neutral-900">{tpl.label}</p>
                  <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">{tpl.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Per-Language Subject & Content Editors */}
          <div className="space-y-4">
            {selectedLanguages.map((lang) => (
              <div
                key={lang}
                className="rounded-xl border border-neutral-200 bg-neutral-50/40 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-primary-800 uppercase tracking-wider">
                    {LANGUAGE_NAME[lang]} Notice (Separate PDF)
                  </span>
                </div>
                <Input
                  label="Notice Subject"
                  value={drafts[lang].subject}
                  onChange={(e) => updateDraft(lang, "subject", e.target.value)}
                  required
                />
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Notice Content
                  </label>
                  <textarea
                    rows={6}
                    value={drafts[lang].message}
                    onChange={(e) => updateDraft(lang, "message", e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-3">
            <p className="text-xs font-bold text-neutral-700 uppercase tracking-wider">
              Delivery Channels
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-start gap-2.5 cursor-pointer rounded-lg border border-neutral-200 bg-white p-2.5">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-primary-600"
                />
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                    <Mail className="h-3.5 w-3.5 text-primary-600" /> Email with Official PDF(s)
                  </span>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    {selectedLanguages.length > 1
                      ? "Attaches 2 separate PDFs via SMTP"
                      : "Sends notice PDF via SMTP"}
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer rounded-lg border border-neutral-200 bg-white p-2.5">
                <input
                  type="checkbox"
                  checked={sendAppPush}
                  onChange={(e) => setSendAppPush(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-primary-600"
                />
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                    <Bell className="h-3.5 w-3.5 text-amber-600" /> Member App Notification
                  </span>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Publishes directly to member&apos;s inbox
                  </p>
                </div>
              </label>
            </div>

            {sendEmail && (
              <Input
                label="Recipient Email Address"
                type="email"
                placeholder="member@example.com"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
              />
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}
