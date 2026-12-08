"use client";

import React, { useEffect, useState } from "react";
import { Download, Landmark, Loader2 } from "lucide-react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Modal } from "./Modal";
import { TarkaLogo } from "./TarkaLogo";
import { useToast } from "./Toast";
import { exportFdCertificatePdf } from "@/lib/reportExport";
import { formatDateIN, formatINR } from "@/lib/utils";
import { hasBackendSession } from "@/services/api";
import { tarkaApi } from "@/services/tarkaApi";
import type { FixedDepositRecord } from "@/types";

export interface FdCertificateModalProps {
  certificate: FixedDepositRecord | null;
  onClose: () => void;
  title?: string;
}

export function FdCertificateModal({
  certificate,
  onClose,
  title = "Fixed Deposit Certificate Preview",
}: FdCertificateModalProps) {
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
      .fetchFdCertificatePdfBlob(certificate.id)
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
    await exportFdCertificatePdf(certificate);
    addToast({
      type: "success",
      message: `Downloaded ${certificate.fdNumber} FD Certificate PDF`,
    });
  };

  return (
    <Modal
      isOpen={!!certificate}
      onClose={onClose}
      title={title}
      subtitle="Official Tarka Urban Co-op Credit Society Fixed Deposit receipt & certificate"
      icon={<Landmark className="h-5 w-5" />}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button icon={<Download className="h-4 w-4" />} onClick={handleDownloadPdf}>
            Download PDF
          </Button>
        </>
      }
    >
      {certificate && (
        isLoadingPdf ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-sm text-neutral-600">
            <Loader2 className="h-6 w-6 animate-spin text-primary-700" />
            <span>Loading official backend FD Certificate PDF...</span>
          </div>
        ) : pdfUrl ? (
          <iframe
            src={pdfUrl}
            title={`FD Certificate ${certificate.fdNumber}`}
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
              <Landmark className="h-4 w-4 text-primary-700" />
              <span className="text-xs font-extrabold uppercase tracking-widest text-primary-800">
                Fixed Deposit Certificate
              </span>
            </div>

            <p className="text-sm sm:text-base text-neutral-700 max-w-xl mx-auto leading-relaxed">
              This is to certify that{" "}
              <span className="font-extrabold text-neutral-900">{certificate.memberName}</span>{" "}
              (<span className="font-mono text-xs font-bold text-primary-700">{certificate.memberId}</span>) holds a
              Fixed Deposit of{" "}
              <span className="font-extrabold text-neutral-900">{formatINR(certificate.principal)}</span> at{" "}
              <span className="font-extrabold text-primary-700">{certificate.interestRatePA}% P.A.</span> for{" "}
              <span className="font-bold">{certificate.tenureMonths} Months</span>, with maturity value{" "}
              <span className="font-extrabold text-emerald-700">{formatINR(certificate.maturityAmount)}</span>.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left pt-2">
              <div className="rounded-xl bg-white/90 border border-border-light p-3">
                <p className="text-[11px] text-neutral-500">FD Number</p>
                <p className="font-mono text-xs font-extrabold text-primary-700 mt-0.5">
                  {certificate.fdNumber}
                </p>
              </div>
              <div className="rounded-xl bg-white/90 border border-border-light p-3">
                <p className="text-[11px] text-neutral-500">Start Date</p>
                <p className="text-xs font-bold text-neutral-900 mt-0.5">
                  {formatDateIN(certificate.startDate)}
                </p>
              </div>
              <div className="rounded-xl bg-white/90 border border-border-light p-3">
                <p className="text-[11px] text-neutral-500">Maturity Date</p>
                <p className="text-xs font-bold text-neutral-900 mt-0.5">
                  {formatDateIN(certificate.maturityDate)}
                </p>
              </div>
              <div className="rounded-xl bg-white/90 border border-border-light p-3">
                <p className="text-[11px] text-neutral-500">Deposit Status</p>
                <div className="mt-0.5">
                  <Badge
                    dot
                    variant={
                      certificate.status === "Active"
                        ? "success"
                        : certificate.status === "Matured"
                        ? "info"
                        : "neutral"
                    }
                  >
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

export default FdCertificateModal;
