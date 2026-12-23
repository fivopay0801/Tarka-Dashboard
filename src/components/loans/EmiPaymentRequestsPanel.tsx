"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ClipboardCheck, Pencil, Trash2, XCircle } from "lucide-react";
import { Badge, Button, Card, Input, Modal, useToast } from "@/components/ui";
import { formatDateIN, formatINR } from "@/lib/utils";
import { tarkaApi } from "@/services/tarkaApi";
import type { GoldLoanPaymentChangeRequest } from "@/types";

export interface EmiPaymentRequestsPanelProps {
  requests: GoldLoanPaymentChangeRequest[];
  isDirector: boolean;
  onReviewed: () => void | Promise<void>;
  title?: string;
}

export function EmiPaymentRequestsPanel({
  requests,
  isDirector,
  onReviewed,
  title = "EMI Edit / Delete Approval Requests",
}: EmiPaymentRequestsPanelProps) {
  const { addToast } = useToast();
  const [reviewTarget, setReviewTarget] = useState<{
    req: GoldLoanPaymentChangeRequest;
    action: "approve" | "reject";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!requests.length) return null;

  const pendingCount = requests.filter((r) => r.status === "pending").length;

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const updated = await tarkaApi.reviewGoldLoanPaymentRequest(reviewTarget.req.id, {
        action: reviewTarget.action,
        review_note: reviewNote.trim() || undefined,
      });
      addToast({
        type: "success",
        message:
          reviewTarget.action === "approve"
            ? `Approved ${updated.request_type.toUpperCase()} for ${updated.receipt_id} — synced everywhere`
            : `Rejected ${updated.request_type.toUpperCase()} request for ${updated.receipt_id}`,
      });
      setReviewTarget(null);
      setReviewNote("");
      await onReviewed();
    } catch (err) {
      addToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to review EMI request",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Card className="rounded-2xl border-amber-200/90 bg-linear-to-br from-amber-50/40 via-white to-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <ClipboardCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-neutral-900">{title}</h2>
              <p className="text-xs text-neutral-500">
                {pendingCount > 0
                  ? `${pendingCount} pending request${pendingCount === 1 ? "" : "s"} awaiting Director approval`
                  : "Recent EMI edit/delete requests and audit decisions"}
              </p>
            </div>
          </div>
          {pendingCount > 0 && <Badge variant="warning">{pendingCount} Pending</Badge>}
        </div>

        <div className="space-y-3">
          {requests.map((req) => {
            const isEdit = req.request_type === "edit";
            const before = req.before_values;
            const proposed = req.proposed_values;

            return (
              <div
                key={req.id}
                className="rounded-xl border border-neutral-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={isEdit ? "info" : "error"}>
                      {isEdit ? (
                        <span className="inline-flex items-center gap-1">
                          <Pencil className="h-3 w-3" /> Edit EMI
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Trash2 className="h-3 w-3" /> Delete EMI
                        </span>
                      )}
                    </Badge>
                    <Badge
                      dot
                      variant={
                        req.status === "approved"
                          ? "success"
                          : req.status === "rejected"
                          ? "error"
                          : "warning"
                      }
                    >
                      {req.status === "pending"
                        ? "Pending Director Approval"
                        : req.status === "approved"
                        ? "Approved & Synced"
                        : "Rejected"}
                    </Badge>
                    <span className="font-mono text-xs font-bold text-primary-700">
                      Receipt: {req.receipt_id}
                    </span>
                    {req.loan && (
                      <Link
                        href={`/gold-loans/${req.gold_loan_id}`}
                        className="font-mono text-xs font-semibold text-neutral-700 hover:text-primary-700 hover:underline"
                      >
                        {req.loan.loan_number}
                      </Link>
                    )}
                    {req.member && (
                      <span className="text-xs font-medium text-neutral-600">
                        • {req.member.full_name}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-neutral-50 border border-neutral-200/70 px-3 py-2">
                      <p className="font-bold text-neutral-600 uppercase text-[10px] mb-0.5">
                        Original Entry
                      </p>
                      <p className="font-semibold text-neutral-900">
                        Total: {formatINR(Number(before?.total_paid || 0))} (Int:{" "}
                        {formatINR(Number(before?.interest_paid || 0))} + Prin:{" "}
                        {formatINR(Number(before?.principal_paid || 0))})
                      </p>
                      <p className="text-neutral-500">
                        Mode: {before?.payment_mode || "—"}
                        {before?.paid_by ? ` • Paid By: ${before.paid_by}` : ""}
                      </p>
                    </div>

                    {isEdit && proposed ? (
                      <div className="rounded-lg bg-blue-50/70 border border-blue-200/80 px-3 py-2">
                        <p className="font-bold text-blue-700 uppercase text-[10px] mb-0.5">
                          Proposed Correction
                        </p>
                        <p className="font-semibold text-neutral-900">
                          Total: {formatINR(Number(proposed.total_paid || 0))} (Int:{" "}
                          {formatINR(Number(proposed.interest_paid || 0))} + Prin:{" "}
                          {formatINR(Number(proposed.principal_paid || 0))})
                        </p>
                        <p className="text-neutral-600">
                          Mode: {proposed.payment_mode || "—"}
                          {proposed.paid_by ? ` • Paid By: ${proposed.paid_by}` : ""}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-lg bg-rose-50/70 border border-rose-200/80 px-3 py-2">
                        <p className="font-bold text-rose-700 uppercase text-[10px] mb-0.5">
                          Requested Action
                        </p>
                        <p className="font-semibold text-rose-900">
                          Delete receipt {req.receipt_id} and restore{" "}
                          {formatINR(Number(before?.principal_paid || 0))} to loan principal
                        </p>
                        <p className="text-rose-700">Also removes linked Ledger &amp; Cash Desk entries</p>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-neutral-700">
                    <span className="font-semibold">Reason:</span> {req.reason}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Requested by{" "}
                    <span className="font-semibold text-neutral-700">
                      {req.requested_by_name || req.requested_by_role}
                    </span>{" "}
                    ({req.requested_by_role}) on{" "}
                    {formatDateIN(
                      req.created_at ||
                        (req as unknown as Record<string, string | undefined>).createdAt ||
                        req.reviewed_at
                    )}
                    {req.reviewed_at && (
                      <>
                        {" "}
                        • Reviewed by{" "}
                        <span className="font-semibold text-neutral-700">
                          {req.reviewed_by_name || req.reviewed_by_role}
                        </span>{" "}
                        on {formatDateIN(req.reviewed_at)}
                        {req.review_note ? ` — "${req.review_note}"` : ""}
                      </>
                    )}
                  </p>
                </div>

                {isDirector && req.status === "pending" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setReviewNote("");
                        setReviewTarget({ req, action: "approve" });
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<XCircle className="h-3.5 w-3.5 text-rose-600" />}
                      onClick={() => {
                        setReviewNote("");
                        setReviewTarget({ req, action: "reject" });
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => {
          if (!isSubmitting) setReviewTarget(null);
        }}
        title={
          reviewTarget?.action === "approve"
            ? `Approve EMI ${reviewTarget.req.request_type === "edit" ? "Edit" : "Deletion"}`
            : `Reject EMI ${reviewTarget?.req.request_type === "edit" ? "Edit" : "Deletion"}`
        }
        subtitle={
          reviewTarget
            ? `Receipt ${reviewTarget.req.receipt_id} • ${reviewTarget.req.loan?.loan_number || ""}`
            : undefined
        }
      >
        {reviewTarget && (
          <form onSubmit={handleConfirmReview} className="space-y-4">
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs space-y-1">
              <p className="font-bold text-neutral-800">
                {reviewTarget.action === "approve"
                  ? "Approving this request will immediately update:"
                  : "Rejecting this request will leave the EMI entry unchanged."}
              </p>
              {reviewTarget.action === "approve" && (
                <ul className="list-disc pl-4 text-neutral-600 space-y-0.5">
                  <li>Gold Loan payment receipt &amp; outstanding principal balance</li>
                  <li>Ledger Principal Recovery &amp; Interest Income entries</li>
                  <li>Branch Cash Desk totals &amp; Staff Audit / Reconciliation logs</li>
                </ul>
              )}
            </div>

            <Input
              label="Director Review Note (Optional)"
              placeholder={
                reviewTarget.action === "approve"
                  ? "e.g., Verified physical receipt & approved correction"
                  : "e.g., Amount matches bank statement, cannot delete"
              }
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => setReviewTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={reviewTarget.action === "approve" ? "primary" : "danger"}
                loading={isSubmitting}
              >
                {reviewTarget.action === "approve" ? "Confirm & Apply" : "Confirm Reject"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
