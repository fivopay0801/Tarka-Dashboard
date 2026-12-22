"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Archive,
  Bell,
  CheckCircle2,
  Coins,
  Eye,
  FileText,
  Landmark,
  Megaphone,
  Plus,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  Modal,
  PageLoader,
  Select,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  mapBackendFdProduct,
  mapBackendNotification,
  mapMemberToCustomer,
  tarkaApi,
} from "@/services/tarkaApi";
import { formatINR } from "@/lib/utils";
import type {
  CustomerNotificationRecord,
  CustomerRecord,
  FdProductRecord,
  NotificationAudience,
  NotificationCategory,
  NotificationChannel,
  NotificationTargetMember,
} from "@/types";

const CATEGORIES: Array<"All" | NotificationCategory> = [
  "All",
  "New Product",
  "Rate Update",
  "Announcement",
  "Society Notice",
];

const AUDIENCE_OPTIONS: NotificationAudience[] = [
  "All Members",
  "FD Holders",
  "Gold Loan Borrowers",
  "Shareholders",
  "Specific Member(s)",
];

function formatAudienceSummary(
  audience: string,
  targetMembers?: NotificationTargetMember[]
): string {
  if (audience !== "Specific Member(s)") return audience;
  if (!targetMembers || targetMembers.length === 0) return "Specific Member(s)";
  if (targetMembers.length === 1) {
    return `${targetMembers[0].full_name} (${targetMembers[0].member_id})`;
  }
  return `${targetMembers[0].full_name} + ${targetMembers.length - 1} more`;
}

const CHANNEL_OPTIONS: NotificationChannel[] = ["App Push", "WhatsApp", "SMS"];

function CustomerPhonePreview({
  title,
  message,
  category,
  audience,
  channels,
}: {
  title: string;
  message: string;
  category: NotificationCategory;
  audience: string;
  channels: NotificationChannel[];
}) {
  const { t } = useLanguage();
  return (
    <div className="rounded-2xl border border-neutral-200 bg-linear-to-b from-slate-100 to-slate-50 p-4 space-y-3">
      <div className="flex items-center justify-between text-[11px] font-bold text-neutral-500">
        <span className="inline-flex items-center gap-1.5 text-primary-700">
          <Smartphone className="h-3.5 w-3.5" />
          Customer Mobile Preview
        </span>
        <span>{audience}</span>
      </div>

      {/* Simulated Member App Notification Card */}
      <div className="rounded-2xl bg-white border border-blue-200/80 shadow-sm p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary-700 text-white text-[10px] font-black flex items-center justify-center">
              TU
            </div>
            <div>
              <p className="text-[11px] font-extrabold text-neutral-900 leading-none">
                {t("notifications.previewApp", "Tarka Co-op Member App")}
              </p>
              <p className="text-[10px] text-neutral-400 mt-0.5">{t("notifications.previewJustNow", "Just now")}</p>
            </div>
          </div>
          <Badge variant={category === "New Product" ? "success" : category === "Rate Update" ? "warning" : "info"}>
            {category}
          </Badge>
        </div>

        <p className="text-sm font-extrabold text-neutral-900 leading-snug">
          {title.trim() || t("notifications.previewHeadlinePlaceholder", "Your notification headline appears here...")}
        </p>

        <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line">
          {message.trim() || t("notifications.previewMessagePlaceholder", "Write a clear message for Tarka society members to see on their mobile app or SMS.")}
        </p>

        <div className="pt-2 border-t border-border-light flex flex-wrap items-center justify-between gap-2 text-[10px] text-neutral-500">
          <span>{t("notifications.previewChannels", "Channels")}: {channels.length > 0 ? channels.join(", ") : t("notifications.previewNone", "None selected")}</span>
          <span className="font-semibold text-primary-700">{t("brand.office", "Tarka Urban Co-op Credit Society - Main Branch")}</span>
        </div>
      </div>
    </div>
  );
}

export default function CustomerNotificationsPage() {
  const { user, can, isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();

  const [notifications, setNotifications] = useState<CustomerNotificationRecord[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<"All" | NotificationCategory>("All");
  const [search, setSearch] = useState("");
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewItem, setPreviewItem] = useState<CustomerNotificationRecord | null>(null);

  const [fdProducts, setFdProducts] = useState<FdProductRecord[]>([]);
  const [members, setMembers] = useState<CustomerRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [goldRates, setGoldRates] = useState({
    rate24KPerGram: 0,
    rate22KPerGram: 0,
    rate18KPerGram: 0,
    updatedAt: "—",
    source: "Tarka Backend Config",
  });

  const [form, setForm] = useState({
    title: "",
    message: "",
    category: "New Product" as NotificationCategory,
    audience: "All Members" as NotificationAudience,
    channels: ["App Push", "WhatsApp"] as NotificationChannel[],
    linkedProductName: "",
    publishNow: true,
  });

  useEffect(() => {
    if (!isBackendSession) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    Promise.all([
      tarkaApi.getNotifications(),
      tarkaApi.getFdProducts().catch(() => null),
      tarkaApi.getGoldLoanConfig().catch(() => null),
      tarkaApi.getMembers().catch(() => null),
    ])
      .then(([notifRows, fdRows, goldCfg, memberRows]) => {
        if (cancelled) return;
        setNotifications(notifRows.map(mapBackendNotification));
        if (fdRows && fdRows.length > 0) {
          setFdProducts(fdRows.map(mapBackendFdProduct));
        }
        if (memberRows && memberRows.length > 0) {
          setMembers(memberRows.map(mapMemberToCustomer));
        }
        if (goldCfg?.rates_by_purity) {
          setGoldRates({
            rate24KPerGram: goldCfg.rates_by_purity["24K"],
            rate22KPerGram: goldCfg.rates_by_purity["22K"],
            rate18KPerGram: goldCfg.rates_by_purity["18K"],
            updatedAt: "Live Backend Config",
            source: "Tarka Backend Config",
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            type: "error",
            message: err instanceof Error ? err.message : "Failed to load notifications",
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

  useEffect(() => {
    try {
      const qMemberId = new URLSearchParams(window.location.search).get("memberId");
      if (qMemberId) {
        setForm((prev) => ({ ...prev, audience: "Specific Member(s)" }));
        setSelectedMemberIds([qMemberId]);
        setIsComposeOpen(true);
      }
    } catch {
      // ignore invalid query
    }
  }, []);

  const persistNotifications = (next: CustomerNotificationRecord[]) => {
    setNotifications(next);
  };

  const toggleChannel = (ch: NotificationChannel) => {
    setForm((prev) => ({
      ...prev,
      channels: prev.channels.includes(ch)
        ? prev.channels.filter((c) => c !== ch)
        : [...prev.channels, ch],
    }));
  };

  const applyQuickTemplate = (preset: "fd" | "gold" | "rate" | "notice") => {
    if (preset === "fd") {
      const fd = fdProducts.find((p) => p.status === "Active") || fdProducts[0];
      if (!fd) {
        addToast({ type: "info", message: "No FD product available yet for template" });
        return;
      }
      setForm((prev) => ({
        ...prev,
        category: "New Product",
        audience: "All Members",
        linkedProductName: fd.name,
        title: `New FD Scheme: ${fd.name} @ ${fd.interestRatePA}% P.A.`,
        message: `Dear Member, invest in ${fd.name} offering ${fd.interestRatePA}% P.A. (${fd.payoutMode} payout) for ${fd.minTenureMonths}–${fd.maxTenureMonths} months. Minimum deposit ${formatINR(fd.minAmount)}. Visit Tarka Urban Co-op Credit Society - Main Branch today!`,
      }));
    } else if (preset === "gold") {
      setForm((prev) => ({
        ...prev,
        category: "New Product",
        audience: "All Members",
        linkedProductName: "TARKA Flexible Gold Loan",
        title: "Gold Loan Facility: TARKA Flexible Gold Loan (2% / month)",
        message:
          "Instant gold loans available under TARKA Flexible Gold Loan at 2% monthly interest with up to 75% Loan-to-Value (LTV) on 24K/22K/20K/18K gold. Fast disbursement via IMPS / NEFT / RTGS!",
      }));
    } else if (preset === "rate") {
      setForm((prev) => ({
        ...prev,
        category: "Rate Update",
        audience: "Gold Loan Borrowers",
        linkedProductName: "Live Gold Rate",
        title: "Today's Society Gold Loan Rate Updated",
        message: `Updated gold valuation rates effective today: 24K ${formatINR(goldRates.rate24KPerGram)}/g, 22K ${formatINR(goldRates.rate22KPerGram)}/g, 18K ${formatINR(goldRates.rate18KPerGram)}/g at Tarka Urban Co-op Credit Society Ltd.`,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        category: "Society Notice",
        audience: "All Members",
        linkedProductName: "",
        title: "Important Society Counter & Notice Update",
        message:
          "Dear Member, please note upcoming society office timings and service desk availability at Tarka Urban Co-op Credit Society - Main Branch. For assistance, contact the counter desk.",
      }));
    }
  };

  const handlePublishNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!form.title.trim() || !form.message.trim()) {
      addToast({ type: "error", message: "Please enter both notification title and message" });
      return;
    }
    if (form.channels.length === 0) {
      addToast({ type: "error", message: "Please select at least one delivery channel" });
      return;
    }
    if (form.audience === "Specific Member(s)" && selectedMemberIds.length === 0) {
      addToast({ type: "error", message: "Please select at least one member" });
      return;
    }

    if (isBackendSession) {
      setIsSubmitting(true);
      try {
        const created = await tarkaApi.createNotification({
          title: form.title.trim(),
          message: form.message.trim(),
          category: form.category,
          audience: form.audience,
          target_member_ids:
            form.audience === "Specific Member(s)" ? selectedMemberIds : undefined,
          channels: form.channels,
          linked_product_name: form.linkedProductName || undefined,
          status: form.publishNow ? "Live" : "Draft",
        });
        const mapped = mapBackendNotification(created);
        setNotifications((prev) => [mapped, ...prev]);
        setIsComposeOpen(false);
        setSelectedMemberIds([]);
        setMemberSearch("");
        setForm({
          title: "",
          message: "",
          category: "New Product",
          audience: "All Members",
          channels: ["App Push", "WhatsApp"],
          linkedProductName: "",
          publishNow: true,
        });
        addToast({
          type: "success",
          message: mapped.status === "Live" ? "Notification published to customers" : "Saved notification as Draft",
        });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to publish notification",
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const nowLabel = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const created: CustomerNotificationRecord = {
      id: `notif-${Date.now()}`,
      title: form.title.trim(),
      message: form.message.trim(),
      category: form.category,
      audience: form.audience,
      channels: form.channels,
      linkedProductName: form.linkedProductName || undefined,
      status: form.publishNow ? "Live" : "Draft",
      publishedAt: form.publishNow ? nowLabel : "Draft",
      publishedBy: user?.fullName || "Society Admin",
    };

    persistNotifications([created, ...notifications]);
    setIsComposeOpen(false);
    setForm({
      title: "",
      message: "",
      category: "New Product",
      audience: "All Members",
      channels: ["App Push", "WhatsApp"],
      linkedProductName: "",
      publishNow: true,
    });
    addToast({
      type: "success",
      message: created.status === "Live" ? "Notification published to customers" : "Saved notification as Draft",
    });
  };

  const handleStatusChange = async (id: string, nextStatus: CustomerNotificationRecord["status"]) => {
    if (isBackendSession) {
      try {
        const updated = await tarkaApi.updateNotification(id, { status: nextStatus });
        const mapped = mapBackendNotification(updated);
        setNotifications((prev) => prev.map((n) => (n.id === id ? mapped : n)));
        setPreviewItem((prev) => (prev && prev.id === id ? mapped : prev));
        addToast({ type: "info", message: `Notification marked as ${mapped.status}` });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to update notification",
        });
      }
      return;
    }

    const nowLabel = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const next = notifications.map((n) =>
      n.id === id
        ? {
            ...n,
            status: nextStatus,
            publishedAt: nextStatus === "Live" ? nowLabel : n.publishedAt,
          }
        : n
    );
    persistNotifications(next);
    setPreviewItem((prev) =>
      prev && prev.id === id
        ? { ...prev, status: nextStatus, publishedAt: nextStatus === "Live" ? nowLabel : prev.publishedAt }
        : prev
    );
    addToast({ type: "info", message: `Notification marked as ${nextStatus}` });
  };

  const handleDelete = async (id: string) => {
    if (isBackendSession) {
      try {
        await tarkaApi.deleteNotification(id);
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        setPreviewItem(null);
        addToast({ type: "info", message: "Notification removed" });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to delete notification",
        });
      }
      return;
    }

    persistNotifications(notifications.filter((n) => n.id !== id));
    setPreviewItem(null);
    addToast({ type: "info", message: "Notification removed" });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notifications.filter((item) => {
      if (categoryFilter !== "All" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        (item.linkedProductName || "").toLowerCase().includes(q)
      );
    });
  }, [notifications, categoryFilter, search]);

  const canPublish = can("notifications:publish");

  const columns: TableColumn<CustomerNotificationRecord>[] = [
    {
      key: "title",
      header: "Notification & Message",
      sortable: true,
      render: (_, row) => (
        <div className="max-w-sm whitespace-normal">
          <p className="font-bold text-neutral-900 line-clamp-2 wrap-break-word" title={row.title}>
            {row.title}
          </p>
          <p className="text-xs text-neutral-500 truncate mt-0.5" title={row.message}>
            {row.message}
          </p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (v) => (
        <Badge variant={v === "New Product" ? "success" : v === "Rate Update" ? "warning" : "info"}>
          {String(v)}
        </Badge>
      ),
    },
    {
      key: "audience",
      header: "Target Audience",
      render: (_, row) => (
        <span className="text-xs font-semibold text-neutral-700">
          {formatAudienceSummary(row.audience, row.targetMembers)}
        </span>
      ),
    },
    {
      key: "channels",
      header: "Channels",
      render: (_, row) => (
        <span className="text-xs text-neutral-600">{row.channels.join(" • ")}</span>
      ),
    },
    {
      key: "publishedAt",
      header: "Published",
      render: (_, row) => (
        <div className="text-xs">
          <p className="font-medium text-neutral-800">{row.publishedAt}</p>
          <p className="text-neutral-500">By {row.publishedBy}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (v) => (
        <Badge dot variant={v === "Live" ? "success" : v === "Draft" ? "warning" : "neutral"}>
          {String(v)}
        </Badge>
      ),
    },
    {
      key: "id",
      header: "Action",
      render: (_, row) => (
        <button
          type="button"
          title="Preview Customer Notification"
          aria-label={`Preview ${row.title}`}
          onClick={() => setPreviewItem(row)}
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
        >
          <Eye className="h-4 w-4" />
        </button>
      ),
    },
  ];

  const liveCount = notifications.filter((n) => n.status === "Live").length;
  const productRateCount = notifications.filter(
    (n) => n.category === "New Product" || n.category === "Rate Update"
  ).length;
  const draftArchiveCount = notifications.filter((n) => n.status !== "Live").length;

  const kpis = [
    {
      label: t("notifications.liveUpdates", "Live Customer Updates"),
      value: String(liveCount),
      sub: t("notifications.liveUpdatesSub", "Currently visible on customer side"),
      cardClass: "bg-linear-to-br from-emerald-50 via-white to-emerald-50/70 border-emerald-200/80",
      iconClass: "bg-emerald-100 text-emerald-700",
      icon: <Bell className="h-4 w-4" />,
    },
    {
      label: t("notifications.productRateAlerts", "Product & Rate Alerts"),
      value: String(productRateCount),
      sub: t("notifications.productRateAlertsSub", "New FD, Gold Loan & Gold Rate updates"),
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-primary-700",
      icon: <Sparkles className="h-4 w-4" />,
    },
    {
      label: t("notifications.draftArchived", "Draft & Archived"),
      value: String(draftArchiveCount),
      sub: t("notifications.draftArchivedSub", "Saved drafts or past notices"),
      cardClass: "bg-linear-to-br from-amber-50 via-white to-orange-50/70 border-amber-200/80",
      iconClass: "bg-amber-100 text-amber-700",
      icon: <Archive className="h-4 w-4" />,
    },
  ];

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Customer Updates..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Hero Header */}
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("nav.notifications", "Customer Updates") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">
              {t("notifications.title", "Customer Updates & Notifications")}
            </h1>
            <p className="text-sm text-blue-100">
              {t(
                "notifications.subtitle",
                "Publish new FD / Gold Loan products, rate updates, and society announcements to members."
              )}
            </p>
          </div>

          {canPublish && (
            <Button
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm shrink-0"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setIsComposeOpen(true)}
            >
              {t("notifications.newNotification", "New Notification")}
            </Button>
          )}
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {kpis.map((item) => (
            <div key={item.label} className={`rounded-2xl border p-4 shadow-xs ${item.cardClass}`}>
              <div className="flex items-center gap-2.5 mb-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${item.iconClass}`}>
                  {item.icon}
                </div>
                <p className="text-xs font-bold text-neutral-700">{item.label}</p>
              </div>
              <p className="text-2xl font-extrabold text-neutral-900">{item.value}</p>
              <p className="text-xs text-neutral-500 mt-1">{item.sub}</p>
            </div>
          ))}
        </div>

        {/* Filter & Search Bar */}
        <Card className="rounded-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((cat) => {
              const catLabel =
                cat === "All"
                  ? t("notifications.catAll", "All")
                  : cat === "New Product"
                    ? t("notifications.catNewProduct", "New Product")
                    : cat === "Rate Update"
                      ? t("notifications.catRateUpdate", "Rate Update")
                      : cat === "Announcement"
                        ? t("notifications.catAnnouncement", "Announcement")
                        : t("notifications.catSocietyNotice", "Society Notice");
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    categoryFilter === cat
                      ? "bg-primary-600 text-white shadow-xs"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200/80"
                  }`}
                >
                  {catLabel}
                </button>
              );
            })}
          </div>

          <Input
            placeholder={t(
              "notifications.searchPlaceholder",
              "Search updates by title, message, or linked scheme..."
            )}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </Card>

        {/* Notifications Table */}
        <Table data={filtered} columns={columns} />

        {/* Compose Notification Modal with Live Phone Preview */}
        <Modal
          isOpen={isComposeOpen}
          onClose={() => setIsComposeOpen(false)}
          title={t("notifications.modalTitle", "Send Customer Update / Notification")}
          subtitle={t(
            "notifications.modalSubtitle",
            "Compose an announcement or pick a product template and preview how members see it"
          )}
          icon={<Megaphone className="h-5 w-5" />}
          size="xl"
          footer={
            <>
              <Button variant="outline" onClick={() => setIsComposeOpen(false)}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                type="submit"
                form="compose-notification-form"
                disabled={
                  isSubmitting ||
                  (form.audience === "Specific Member(s)" && selectedMemberIds.length === 0)
                }
                icon={<Send className="h-4 w-4" />}
              >
                {form.publishNow
                  ? t("notifications.publishBtn", "Publish to Customers")
                  : t("notifications.saveDraftBtn", "Save as Draft")}
              </Button>
            </>
          }
        >
          <form id="compose-notification-form" onSubmit={handlePublishNotification} className="space-y-5">
            {/* 1-Click Quick Templates */}
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                {t("notifications.quickTemplates", "Quick Fill Templates")}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => applyQuickTemplate("fd")}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100/70 text-xs font-bold text-indigo-900 cursor-pointer transition-colors"
                >
                  <Landmark className="h-4 w-4 shrink-0" />
                  <span>{t("notifications.tplFd", "New FD Scheme")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickTemplate("gold")}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 text-xs font-bold text-amber-900 cursor-pointer transition-colors"
                >
                  <Coins className="h-4 w-4 shrink-0" />
                  <span>{t("notifications.tplGold", "Gold Loan Scheme")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickTemplate("rate")}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 text-xs font-bold text-emerald-900 cursor-pointer transition-colors"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>{t("notifications.tplRate", "Today's Gold Rate")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickTemplate("notice")}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-bold text-neutral-800 cursor-pointer transition-colors"
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  <span>{t("notifications.tplNotice", "Society Notice")}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Form */}
              <div className="lg:col-span-7 space-y-4">
                <Input
                  label={t("notifications.notifTitleLabel", "Notification Title *")}
                  placeholder={t("notifications.notifTitlePlaceholder", "e.g. New FD Scheme Launched @ 9.25% P.A.")}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Select
                    label={t("notifications.updateCategoryLabel", "Update Category *")}
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as NotificationCategory })}
                    options={[
                      { label: t("notifications.catNewProduct", "New Product"), value: "New Product" },
                      { label: t("notifications.catRateUpdate", "Rate Update"), value: "Rate Update" },
                      { label: t("notifications.catAnnouncement", "Announcement"), value: "Announcement" },
                      { label: t("notifications.catSocietyNotice", "Society Notice"), value: "Society Notice" },
                    ]}
                  />
                  <Select
                    label={t("notifications.targetAudienceLabel", "Target Audience *")}
                    value={form.audience}
                    onChange={(e) => setForm({ ...form, audience: e.target.value as NotificationAudience })}
                    options={AUDIENCE_OPTIONS.map((a) => ({ label: a, value: a }))}
                  />
                </div>

                {form.audience === "Specific Member(s)" && (
                  <div className="rounded-2xl border border-blue-200/90 bg-blue-50/35 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-neutral-900">
                        Select Target Member(s) * ({selectedMemberIds.length} selected)
                      </span>
                      {selectedMemberIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedMemberIds([])}
                          className="text-[11px] font-semibold text-primary-700 hover:underline cursor-pointer"
                        >
                          Clear all
                        </button>
                      )}
                    </div>

                    {selectedMemberIds.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedMemberIds.map((mId) => {
                          const found = members.find((m) => m.memberId === mId);
                          return (
                            <span
                              key={mId}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-600 text-white text-[11px] font-semibold"
                            >
                              {found ? `${found.fullName} (${found.memberId})` : mId}
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedMemberIds((prev) => prev.filter((id) => id !== mId))
                                }
                                className="hover:opacity-80 cursor-pointer"
                                aria-label={`Remove ${mId}`}
                              >
                                ×
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <Input
                      placeholder="Search member by name, ID, or mobile..."
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      leftIcon={<Search className="h-4 w-4" />}
                    />

                    <div className="max-h-40 overflow-y-auto rounded-xl border border-border bg-white divide-y divide-border-light">
                      {members
                        .filter((m) => {
                          const q = memberSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            m.fullName.toLowerCase().includes(q) ||
                            m.memberId.toLowerCase().includes(q) ||
                            m.phone.toLowerCase().includes(q)
                          );
                        })
                        .map((m) => {
                          const checked = selectedMemberIds.includes(m.memberId);
                          return (
                            <label
                              key={m.memberId}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-neutral-50 cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedMemberIds((prev) =>
                                      prev.includes(m.memberId)
                                        ? prev.filter((id) => id !== m.memberId)
                                        : [...prev, m.memberId]
                                    )
                                  }
                                  className="h-3.5 w-3.5 rounded text-primary-600"
                                />
                                <span className="font-semibold text-neutral-900 truncate">
                                  {m.fullName}
                                </span>
                                <span className="font-mono text-[11px] text-primary-700">
                                  ({m.memberId})
                                </span>
                              </div>
                              <span className="text-[11px] text-neutral-500 shrink-0">{m.phone}</span>
                            </label>
                          );
                        })}
                      {members.length === 0 && (
                        <p className="p-3 text-xs text-neutral-500 text-center">
                          No active members found.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="notif-message" className="block text-xs font-semibold text-neutral-700">
                    {t("notifications.messageLabel", "Message for Customers *")}
                  </label>
                  <textarea
                    id="notif-message"
                    rows={4}
                    placeholder={t(
                      "notifications.messagePlaceholder",
                      "Write clear details of the new product, interest rate, or announcement..."
                    )}
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    className="w-full rounded-xl border border-border bg-white p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-neutral-700">
                    {t("notifications.deliveryChannelsLabel", "Delivery Channels *")}
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {CHANNEL_OPTIONS.map((ch) => {
                      const active = form.channels.includes(ch);
                      return (
                        <label
                          key={ch}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                            active
                              ? "bg-blue-50 border-primary-500 text-primary-800"
                              : "bg-white border-border text-neutral-600"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleChannel(ch)}
                            className="h-3.5 w-3.5 rounded text-primary-600"
                          />
                          <span>{ch}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.publishNow}
                    onChange={(e) => setForm({ ...form, publishNow: e.target.checked })}
                    className="h-4 w-4 rounded text-emerald-600"
                  />
                  <span className="text-xs font-bold text-neutral-800">
                    {t("notifications.publishNowLabel", "Publish immediately to customer notification feed")}
                  </span>
                </label>
              </div>

              {/* Right: Live Phone Preview */}
              <div className="lg:col-span-5">
                <CustomerPhonePreview
                  title={form.title}
                  message={form.message}
                  category={form.category}
                  audience={
                    form.audience === "Specific Member(s)" && selectedMemberIds.length > 0
                      ? selectedMemberIds.length === 1
                        ? (() => {
                            const m = members.find((x) => x.memberId === selectedMemberIds[0]);
                            return m ? `${m.fullName} (${m.memberId})` : selectedMemberIds[0];
                          })()
                        : `${selectedMemberIds.length} Selected Members`
                      : form.audience
                  }
                  channels={form.channels}
                />
              </div>
            </div>
          </form>
        </Modal>

        {/* Preview & Manage Existing Notification Modal */}
        <Modal
          isOpen={!!previewItem}
          onClose={() => setPreviewItem(null)}
          title="Customer Notification Details"
          subtitle={previewItem ? `Published by ${previewItem.publishedBy} • ${previewItem.publishedAt}` : ""}
          icon={<Bell className="h-5 w-5" />}
          size="md"
          footer={
            previewItem && (
              <div className="flex items-center justify-between w-full gap-2">
                {canPublish ? (
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Trash2 className="h-4 w-4" />}
                    onClick={() => handleDelete(previewItem.id)}
                  >
                    Delete
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <Button variant="outline" onClick={() => setPreviewItem(null)}>
                    Close
                  </Button>
                  {canPublish &&
                    (previewItem.status === "Live" ? (
                      <Button
                        variant="secondary"
                        icon={<Archive className="h-4 w-4" />}
                        onClick={() => handleStatusChange(previewItem.id, "Archived")}
                      >
                        Archive
                      </Button>
                    ) : (
                      <Button
                        variant="success"
                        icon={<CheckCircle2 className="h-4 w-4" />}
                        onClick={() => handleStatusChange(previewItem.id, "Live")}
                      >
                        Publish Live
                      </Button>
                    ))}
                </div>
              </div>
            )
          }
        >
          {previewItem && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-500 font-semibold">Current Status</span>
                <Badge
                  dot
                  variant={
                    previewItem.status === "Live"
                      ? "success"
                      : previewItem.status === "Draft"
                      ? "warning"
                      : "neutral"
                  }
                >
                  {previewItem.status}
                </Badge>
              </div>
              <CustomerPhonePreview
                title={previewItem.title}
                message={previewItem.message}
                category={previewItem.category}
                audience={formatAudienceSummary(previewItem.audience, previewItem.targetMembers)}
                channels={previewItem.channels}
              />
            </div>
          )}
        </Modal>
      </div>
    </DashboardLayout>
  );
}
