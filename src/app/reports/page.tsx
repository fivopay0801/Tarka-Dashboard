"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronRight, Coins, Download, FileText, Landmark, PieChart, Users } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Breadcrumbs, PageLoader, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { REPORT_TILES, type ReportTileMeta, type ReportTypeId } from "@/lib/reportsMeta";
import { tarkaApi } from "@/services/tarkaApi";

const TILE_ICONS: Record<ReportTypeId, React.ReactNode> = {
  kyc: <Users className="h-5 w-5" />,
  shares: <PieChart className="h-5 w-5" />,
  fd: <Landmark className="h-5 w-5" />,
  gold: <Coins className="h-5 w-5" />,
  ledger: <BookOpen className="h-5 w-5" />,
};

export default function ReportsPage() {
  const { isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [tiles, setTiles] = useState<ReportTileMeta[]>(REPORT_TILES);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isBackendSession) {
      setTiles(REPORT_TILES);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    tarkaApi
      .getReportsSummary()
      .then((liveTiles) => {
        if (!cancelled && Array.isArray(liveTiles)) {
          setTiles(liveTiles);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load reports summary",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession, addToast]);

  const totalRecords = tiles.reduce((sum, tile) => sum + tile.recordCount, 0);

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Reports & Exports..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("reports.title", "Reports & Exports") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("reports.title", "Reports & Exports")}</h1>
            <p className="text-sm text-blue-100">
              {t("reports.subtitleSelect", "Select a report card below to inspect records and download PDF, Excel, or CSV files.")}
            </p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-white/15 items-center justify-center shrink-0">
            <FileText className="h-5 w-5 text-white" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border p-5 shadow-xs bg-linear-to-br from-blue-50 via-white to-blue-50/60 border-blue-200/80">
            <div className="flex items-center gap-2.5 mb-2.5">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-blue-100 text-primary-700">
                <FileText className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">{t("reports.reportCategories", "Report Categories")}</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{tiles.length}</p>
            <p className="text-xs text-neutral-500 mt-1.5">{t("reports.reportCategoriesSub", "KYC, Shares, FD, Gold Loans & Ledger")}</p>
          </div>

          <div className="rounded-2xl border p-5 shadow-xs bg-linear-to-br from-emerald-50 via-white to-emerald-50/60 border-emerald-200/80">
            <div className="flex items-center gap-2.5 mb-2.5">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-emerald-100 text-emerald-700">
                <Users className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">{t("reports.totalSocietyRecords", "Total Society Records")}</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">{totalRecords}</p>
            <p className="text-xs text-neutral-500 mt-1.5">{t("reports.totalSocietyRecordsSub", "Combined across all report books")}</p>
          </div>

          <div className="rounded-2xl border p-5 shadow-xs bg-linear-to-br from-amber-50 via-white to-orange-50/60 border-amber-200/80">
            <div className="flex items-center gap-2.5 mb-2.5">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-amber-100 text-amber-700">
                <Download className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-neutral-700">{t("reports.exportFormats", "Export Formats")}</p>
            </div>
            <p className="text-2xl font-extrabold text-neutral-900">PDF • Excel • CSV</p>
            <p className="text-xs text-neutral-500 mt-1.5">{t("reports.exportFormatsSub", "Ready inside every report")}</p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <h2 className="text-base font-extrabold text-neutral-900">{t("reports.chooseReport", "Choose a Report to Open")}</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              {t("reports.chooseReportSub", "Tap any card below to view that report and export files")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {tiles.map((tile) => (
              <Link
                key={tile.id}
                href={`/reports/${tile.id}`}
                className="group bg-white rounded-2xl border border-neutral-200/90 p-5 shadow-xs hover:border-primary-400 hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${tile.iconBg}`}>
                    {TILE_ICONS[tile.id]}
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-neutral-900 group-hover:text-primary-700 transition-colors">
                      {tile.title}
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">{tile.subtitle}</p>
                  </div>
                </div>

                <div className="rounded-xl bg-neutral-50/90 px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-neutral-500 block text-[11px]">{t("reports.records", "Records")}</span>
                    <span className="font-bold text-neutral-900 text-sm">{tile.recordCount}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-neutral-500 block text-[11px]">{tile.highlightLabel}</span>
                    <span className="font-bold text-primary-700 text-sm">{tile.highlightValue}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-0.5">
                  <span className="text-neutral-500 font-medium">PDF • Excel • CSV</span>
                  <span className="inline-flex items-center gap-1 font-bold text-primary-700 group-hover:gap-1.5 transition-all">
                    {t("reports.openReport", "Open Report")}
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
