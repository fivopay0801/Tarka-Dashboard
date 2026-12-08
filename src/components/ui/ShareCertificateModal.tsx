"use client";

import React, { useEffect, useState } from "react";
import { Award, Download, Loader2 } from "lucide-react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Modal } from "./Modal";
import { formatPaymentDetailsSummary } from "./PaymentModeDetailsInput";
import { TarkaLogo } from "./TarkaLogo";
import { useToast } from "./Toast";
import { exportShareCertificatePdf } from "@/lib/reportExport";
import { formatDateIN, formatINR } from "@/lib/utils";
import { hasBackendSession } from "@/services/api";
import { tarkaApi } from "@/services/tarkaApi";
import type { SharePurchaseRecord } from "@/types";

export interface ShareCertificateModalProps {
  certificate: SharePurchaseRecord | null;
  onClose: () => void;
  title?: string;
}

export function ShareCertificateModal({
  certificate,
  onClose,
  title = "Share Certificate Preview",
}: ShareCertificateModalProps) {
  const { addToast } = useToast();
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);

  useEffect(() => {
    if (!certificate || !hasBackendSession() || !certificate.id) {
      setPdfUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setIsLoadingPdf(true);
    tarkaApi
      .fetchShareCertificatePdfBlob(certificate.id)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setPdfUrl(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPdf(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [certificate]);

  const handleDownloadPdf = async () => {
    if (!certificate) return;
    await exportShareCertificatePdf(certificate);
    addToast({
      type: "success",
      message: `Downloaded ${certificate.certificateNo} Share Certificate PDF`,
    });
  };

  return (
    <Modal
      isOpen={!!certificate}
      onClose={onClose}
      title={title}
      subtitle="Official Tarka Urban Co-op Credit Society allotment certificate"
      icon={<Award className="h-5 w-5" />}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            icon={<Download className="h-4 w-4" />}
            onClick={handleDownloadPdf}
          >
            Download PDF
          </Button>
        </>
      }
    >
      {certificate && (
        isLoadingPdf ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-sm text-neutral-600">
            <Loader2 className="h-6 w-6 animate-spin text-primary-700" />
            <span>Loading official backend Share Certificate PDF...</span>
          </div>
        ) : pdfUrl ? (
          <iframe
            src={pdfUrl}
            title={`Share Certificate ${certificate.certificateNo}`}
            className="w-full h-[65vh] rounded-xl border border-border bg-neutral-100"
          />
        ) : (
        <div className="relative overflow-hidden rounded-2xl border-2 border-primary-700/80 p-6 sm:p-8 bg-linear-to-b from-blue-50/40 via-white to-amber-50/30 space-y-5 text-center">
          {/* Subtle Watermark Behind Certificate Text */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.07]">
            <img
              src="/images/tarka-logo-en.jpg"
              alt=""
              className="w-72 sm:w-88 object-contain select-none"
            />
          </div>

          <div className="relative space-y-4">
            <div className="flex justify-center">
              <TarkaLogo header className="bg-transparent" />
            </div>

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary-50 border border-primary-200">
              <Award className="h-4 w-4 text-primary-700" />
              <span className="text-xs font-extrabold uppercase tracking-widest text-primary-800">
                Share Allotment Certificate
              </span>
            </div>

            <p className="text-sm sm:text-base text-neutral-700 max-w-xl mx-auto leading-relaxed">
              This is to certify that{" "}
              <span className="font-extrabold text-neutral-900">{certificate.memberName}</span>{" "}
              (<span className="font-mono text-xs font-bold text-primary-700">{certificate.memberId}</span>) holds{" "}
              <span className="font-extrabold text-neutral-900">
                {certificate.shares} Equity Shares @ {formatINR(certificate.faceValue)}
              </span>{" "}
              with total paid-up capital of{" "}
              <span className="font-extrabold text-emerald-700">{formatINR(certificate.totalAmount)}</span>.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left pt-2">
              <div className="rounded-xl bg-white/90 border border-border-light p-3">
                <p className="text-[11px] text-neutral-500">Certificate No</p>
                <p className="font-mono text-xs font-extrabold text-primary-700 mt-0.5">
                  {certificate.certificateNo}
                </p>
              </div>
              <div className="rounded-xl bg-white/90 border border-border-light p-3">
                <p className="text-[11px] text-neutral-500">Issue Date</p>
                <p className="text-xs font-bold text-neutral-900 mt-0.5">
                  {formatDateIN(certificate.purchaseDate)}
                </p>
              </div>
              <div className="rounded-xl bg-white/90 border border-border-light p-3">
                <p className="text-[11px] text-neutral-500">Payment Mode</p>
                <p className="text-xs font-bold text-neutral-900 mt-0.5">{certificate.paymentMode}</p>
                {certificate.paymentMode !== "Cash" &&
                  (certificate.paymentDetails || certificate.paymentReference) && (
                    <p className="text-[10px] text-neutral-500 mt-0.5 break-all">
                      {formatPaymentDetailsSummary(
                        certificate.paymentMode,
                        certificate.paymentDetails,
                        certificate.paymentReference
                      )}
                    </p>
                  )}
              </div>
              <div className="rounded-xl bg-white/90 border border-border-light p-3">
                <p className="text-[11px] text-neutral-500">Allotment Status</p>
                <div className="mt-0.5">
                  <Badge dot variant={certificate.status === "Allotted" ? "success" : "warning"}>
                    {certificate.status}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-3 border-t border-primary-200/80">
              <span>Tarka Urban Co-op Credit Society Ltd.</span>
              <span>Trust is Power !</span>
            </div>
          </div>
        </div>
        )
      )}
    </Modal>
  );
}

export default ShareCertificateModal;
