"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, FileUp, ShieldCheck, Trash2, UploadCloud, UserPlus } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge, Breadcrumbs, Button, Card, Input, Select, Stepper, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { tarkaApi } from "@/services/tarkaApi";

const STEPS = [
  { id: "basic", title: "Member Details", description: "Personal & contact" },
  { id: "kyc", title: "KYC Documents", description: "Aadhaar, PAN & photo" },
  { id: "nominee", title: "Office & Nominee", description: "Membership setup" },
];

type KycDocType = "Aadhaar" | "PAN" | "Member Photo" | "Other";

interface UploadedKycFile {
  id: string;
  file: File;
  name: string;
  sizeLabel: string;
  isImage: boolean;
  previewUrl?: string;
  docType: KycDocType;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function inferDocType(filename: string): KycDocType {
  const lower = filename.toLowerCase();
  if (lower.includes("aadhaar") || lower.includes("adhar")) return "Aadhaar";
  if (lower.includes("pan")) return "PAN";
  if (lower.includes("photo") || lower.includes("selfie") || lower.includes("avatar")) return "Member Photo";
  return "Other";
}

export default function AddCustomerPage() {
  const router = useRouter();
  const { isBackendSession } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedKycFile[]>([]);
  const uploadedFilesRef = useRef<UploadedKycFile[]>([]);

  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    address: "",
    aadhaarNo: "",
    panNo: "",
    approvedByManager: false,
    branch: "Tarka Urban Co-op Credit Society - Main Branch",
    nomineeName: "",
    nomineeRelation: "Spouse",
    referenceMemberNumber: "",
    referencePersonName: "",
  });
  const [refLookupState, setRefLookupState] = useState<"idle" | "loading" | "found" | "not_found">("idle");

  useEffect(() => {
    uploadedFilesRef.current = uploadedFiles;
  }, [uploadedFiles]);

  useEffect(() => {
    return () => {
      uploadedFilesRef.current.forEach((f) => {
        if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      });
    };
  }, []);

  const missingAadhaarOrPan = !form.aadhaarNo.trim() || !form.panNo.trim();

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const accepted: UploadedKycFile[] = [];

    Array.from(fileList).forEach((file) => {
      const isImage = file.type.startsWith("image/");
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (!isImage && !isPdf) {
        addToast({ type: "error", message: `${file.name}: Only JPG, PNG, WEBP, or PDF files allowed` });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        addToast({ type: "error", message: `${file.name}: File exceeds 5 MB limit` });
        return;
      }
      accepted.push({
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        name: file.name,
        sizeLabel: formatFileSize(file.size),
        isImage,
        previewUrl: isImage ? URL.createObjectURL(file) : undefined,
        docType: inferDocType(file.name),
      });
    });

    if (accepted.length > 0) {
      setUploadedFiles((prev) => [...prev, ...accepted]);
      addToast({ type: "success", message: `Added ${accepted.length} document(s)` });
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFilesSelected(e.dataTransfer.files);
  };

  const removeFile = (id: string) => {
    setUploadedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  const updateDocType = (id: string, docType: KycDocType) => {
    setUploadedFiles((prev) => prev.map((f) => (f.id === id ? { ...f, docType } : f)));
  };

  const handleNextStep = () => {
    if (step === 1 && missingAadhaarOrPan && !form.approvedByManager) {
      addToast({
        type: "error",
        message: "Please enter Aadhaar & PAN numbers or check 'Approved by Manager'",
      });
      return;
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < STEPS.length - 1) {
      handleNextStep();
      return;
    }
    if (isSubmitting) return;

    if (missingAadhaarOrPan && !form.approvedByManager) {
      addToast({
        type: "error",
        message: "Aadhaar & PAN missing — please check 'Approved by Manager' in KYC Documents",
      });
      setStep(1);
      return;
    }

    if (isBackendSession) {
      const cleanName = form.fullName.trim();
      const digitsOnlyPhone = form.phone.replace(/\D/g, "");
      if (!cleanName || !/^\d{10}$/.test(digitsOnlyPhone)) {
        addToast({
          type: "error",
          message: "Please enter Full Name and a valid 10-digit Mobile Number",
        });
        setStep(0);
        return;
      }

      const fd = new FormData();
      fd.append("full_name", cleanName);
      fd.append("mobile", digitsOnlyPhone);
      if (form.email.trim()) fd.append("email", form.email.trim());
      if (form.address.trim()) fd.append("address", form.address.trim());
      fd.append("branch", form.branch);
      if (form.referenceMemberNumber.trim()) {
        fd.append("reference_member_number", form.referenceMemberNumber.trim());
      }
      if (form.referencePersonName.trim()) {
        fd.append("reference_person_name", form.referencePersonName.trim());
      }

      const aadharDoc = uploadedFiles.find((f) => f.docType === "Aadhaar");
      const panDoc = uploadedFiles.find((f) => f.docType === "PAN");
      if (aadharDoc) fd.append("aadhar", aadharDoc.file);
      if (panDoc) fd.append("pan", panDoc.file);

      setIsSubmitting(true);
      try {
        const created = await tarkaApi.createMember(fd);
        addToast({
          type: "success",
          message: `Member ${created.full_name || created.member_id} (${created.member_id}) created successfully`,
        });
        router.push(`/customers/${created.id}`);
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to create member",
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    addToast({
      type: "success",
      message: `${t("customers.onboardingSubmittedToast", "Member onboarding submitted")} (${uploadedFiles.length})${
        form.approvedByManager ? ` • ${t("customers.approvedByManagerLabel", "Approved by Manager")}` : ""
      }`,
    });
    router.push("/customers");
  };

  return (
    <DashboardLayout>
      <div className="w-full space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("customers.title", "Customers & KYC"), href: "/customers" },
                { label: t("customerAdd.breadcrumb", "Add Member") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("customerAdd.title", "Member Onboarding & KYC")}</h1>
            <p className="text-sm text-blue-100">{t("customerAdd.subtitle", "Register a new society member, upload KYC documents, and save to the member directory.")}</p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-white/15 items-center justify-center">
            <UserPlus className="h-5 w-5 text-white" />
          </div>
        </div>

        <Card className="rounded-2xl bg-linear-to-r from-blue-50/70 via-white to-violet-50/60">
          <Stepper
            steps={[
              {
                id: "basic",
                title: t("customers.step1Title", "Member Details"),
                description: t("customers.step1Desc", "Personal & contact"),
              },
              {
                id: "kyc",
                title: t("customers.step2Title", "KYC Documents"),
                description: t("customers.step2Desc", "Aadhaar, PAN & photo"),
              },
              {
                id: "nominee",
                title: t("customers.step3Title", "Office & Nominee"),
                description: t("customers.step3Desc", "Membership setup"),
              },
            ]}
            currentStep={step}
            onStepClick={setStep}
          />
        </Card>

        <form onSubmit={handleSubmit}>
          <Card className="rounded-2xl space-y-5">
            {step === 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label={t("customers.fullNameLabel", "Full Name *")}
                  placeholder={t("customers.fullNamePh", "e.g. Suresh Kulkarni")}
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                />
                <Input
                  label={t("customers.mobileLabel", "Mobile Number *")}
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="98XXXXXXXX"
                  value={form.phone}
                  onChange={(e) =>
                    setForm({ ...form, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })
                  }
                />
                <Input
                  label={t("customers.emailLabel", "Email Address")}
                  type="email"
                  placeholder="member@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
                <Input
                  label={t("customers.addressLabel", "Residential Address *")}
                  placeholder={t("customers.addressPh", "House / Street / City")}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label={
                      form.approvedByManager
                        ? t("customers.aadhaarNumberOptional", "Aadhaar Number (Optional)")
                        : t("customers.aadhaarNumberLabel", "Aadhaar Number *")
                    }
                    placeholder="XXXX-XXXX-1234"
                    value={form.aadhaarNo}
                    onChange={(e) => setForm({ ...form, aadhaarNo: e.target.value })}
                  />
                  <Input
                    label={
                      form.approvedByManager
                        ? t("customers.panNumberOptional", "PAN Number (Optional)")
                        : t("customers.panNumberLabel", "PAN Number *")
                    }
                    placeholder="ABCDE1234F"
                    value={form.panNo}
                    onChange={(e) => setForm({ ...form, panNo: e.target.value })}
                  />
                </div>

                {missingAadhaarOrPan && (
                  <label
                    className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition-colors ${
                      form.approvedByManager
                        ? "bg-emerald-50/70 border-emerald-300"
                        : "bg-amber-50/70 border-amber-200 hover:bg-amber-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={form.approvedByManager}
                      onChange={(e) => setForm({ ...form, approvedByManager: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <ShieldCheck
                          className={`h-4 w-4 ${
                            form.approvedByManager ? "text-emerald-700" : "text-amber-700"
                          }`}
                        />
                        <span className="text-sm font-bold text-neutral-900">
                          {t("customers.approvedByManagerLabel", "Approved by Manager")}
                        </span>
                        {form.approvedByManager && (
                          <Badge variant="success">
                            {t("customers.exceptionApprovedBadge", "Exception Approved")}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-neutral-600 mt-0.5">
                        {t(
                          "customers.approvedByManagerHelp",
                          "Check this if Aadhaar Number or PAN Number is unavailable and onboarding is approved by the Society Manager."
                        )}
                      </p>
                    </div>
                  </label>
                )}

                {/* Working Drag-and-Drop + Click File Upload Area */}
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    handleFilesSelected(e.target.files);
                    e.target.value = "";
                  }}
                />
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`rounded-2xl border-2 border-dashed p-6 text-center space-y-2.5 transition-colors cursor-pointer ${
                    isDragging
                      ? "border-primary-600 bg-blue-100/60"
                      : "border-blue-200 bg-blue-50/40 hover:border-primary-400 hover:bg-blue-50/80"
                  }`}
                >
                  <div className="w-11 h-11 rounded-2xl bg-white border border-blue-100 text-blue-700 flex items-center justify-center mx-auto shadow-2xs">
                    {isDragging ? <UploadCloud className="h-6 w-6" /> : <FileUp className="h-6 w-6" />}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-neutral-900">
                      {t("customers.uploadTitle", "Click to upload or drag & drop Aadhaar, PAN & Member Photo")}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {t("customers.uploadSub", "Supports JPG, PNG, WEBP, PDF (up to 5 MB per file)")}
                    </p>
                  </div>
                  <div>
                    <span className="inline-flex items-center px-3.5 py-1.5 rounded-xl bg-white border border-blue-200 text-xs font-bold text-primary-700 shadow-2xs">
                      {t("customers.browseFiles", "Browse Files")}
                    </span>
                  </div>
                </div>

                {uploadedFiles.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                        {t("customers.uploadedDocumentsTitle", "Uploaded Documents")} ({uploadedFiles.length})
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {uploadedFiles.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-3 rounded-xl border border-border-light bg-neutral-50/70 flex items-center gap-3"
                        >
                          {doc.isImage && doc.previewUrl ? (
                            <img
                              src={doc.previewUrl}
                              alt={doc.name}
                              className="w-12 h-12 rounded-lg object-cover border border-border-light shrink-0 bg-white"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                              <FileText className="h-5 w-5" />
                            </div>
                          )}

                          <div className="flex-1 min-w-0 space-y-1">
                            <p className="text-xs font-bold text-neutral-900 truncate">{doc.name}</p>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-neutral-500">{doc.sizeLabel}</span>
                              <select
                                aria-label={`Document type for ${doc.name}`}
                                value={doc.docType}
                                onChange={(e) => updateDocType(doc.id, e.target.value as KycDocType)}
                                className="rounded-lg border border-border-light bg-white px-2 py-0.5 text-[11px] font-semibold text-neutral-700 focus:outline-none"
                              >
                                <option value="Aadhaar">{t("customers.docAadhaar", "Aadhaar")}</option>
                                <option value="PAN">{t("customers.docPan", "PAN")}</option>
                                <option value="Member Photo">{t("customers.docMemberPhoto", "Member Photo")}</option>
                                <option value="Other">{t("customers.docOther", "Other")}</option>
                              </select>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeFile(doc.id)}
                            aria-label={`Remove ${doc.name}`}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-error-600 hover:bg-error-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                {missingAadhaarOrPan && form.approvedByManager && (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                    <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                    <span>{t("customers.kycExemptionBanner", "KYC Exemption: Aadhaar/PAN missing — Approved by Manager")}</span>
                  </div>
                )}
                {uploadedFiles.length > 0 && (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800">
                    <FileText className="h-4 w-4 text-blue-700 shrink-0" />
                    <span>
                      {uploadedFiles.length} {t("customers.kycDocsAttached", "KYC document(s) attached for onboarding")}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label={t("customers.societyOfficeLabel", "Society Office")}
                    value={form.branch}
                    disabled
                    helperText={t("customers.singleBranchHelp", "Single-branch society setup")}
                  />
                  <Input
                    label={t("customers.nomineeNameLabel", "Nominee Name")}
                    placeholder={t("customers.nomineeNamePh", "Nominee full name")}
                    value={form.nomineeName}
                    onChange={(e) => setForm({ ...form, nomineeName: e.target.value })}
                  />
                  <Select
                    label={t("customers.nomineeRelationLabel", "Nominee Relationship")}
                    value={form.nomineeRelation}
                    onChange={(e) => setForm({ ...form, nomineeRelation: e.target.value })}
                    options={[
                      { label: t("customers.relSpouse", "Spouse"), value: "Spouse" },
                      { label: t("customers.relChild", "Son / Daughter"), value: "Child" },
                      { label: t("customers.relParent", "Parent"), value: "Parent" },
                    ]}
                  />
                </div>

                <div className="pt-4 border-t border-border-light space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">
                      {t("customers.refSectionTitle", "Reference Member / Introducer (Optional)")}
                    </h3>
                    <p className="text-xs text-neutral-500">
                      {t(
                        "customers.refSectionSub",
                        "Enter an existing Member ID (e.g. 1000001) or 10-digit Mobile to auto-fill introducer details."
                      )}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <Input
                          label={t("customers.refMemberLabel", "Reference Member ID / Mobile")}
                          placeholder={t("customers.refMemberPh", "e.g. 1000001 or 98XXXXXXXX")}
                          value={form.referenceMemberNumber}
                          onChange={(e) => {
                            setForm({ ...form, referenceMemberNumber: e.target.value });
                            setRefLookupState("idle");
                          }}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!isBackendSession || refLookupState === "loading" || form.referenceMemberNumber.trim().length < 3}
                        onClick={async () => {
                          setRefLookupState("loading");
                          try {
                            const res = await tarkaApi.lookupReferenceMember(form.referenceMemberNumber.trim());
                            if (res.found && res.reference_person_name) {
                              setForm((prev) => ({
                                ...prev,
                                referenceMemberNumber: res.reference_member_number || prev.referenceMemberNumber,
                                referencePersonName: res.reference_person_name || prev.referencePersonName,
                              }));
                              setRefLookupState("found");
                              addToast({ type: "success", message: `Found member: ${res.reference_person_name}` });
                            } else {
                              setRefLookupState("not_found");
                              addToast({ type: "info", message: "No active member found — you can enter the introducer name manually." });
                            }
                          } catch (err) {
                            setRefLookupState("not_found");
                            addToast({ type: "error", message: err instanceof Error ? err.message : "Lookup failed" });
                          }
                        }}
                      >
                        {refLookupState === "loading"
                          ? t("customers.checkingBtn", "Checking...")
                          : t("customers.lookupBtn", "Lookup")}
                      </Button>
                    </div>
                    <Input
                      label={t("customers.refPersonLabel", "Reference Person Name")}
                      placeholder={t("customers.refPersonPh", "Introducer full name")}
                      value={form.referencePersonName}
                      onChange={(e) => setForm({ ...form, referencePersonName: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-border-light">
              <Button
                type="button"
                variant="outline"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                {t("customers.previousBtn", "Previous")}
              </Button>
              {step < STEPS.length - 1 ? (
                <Button
                  key="next-step-btn"
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNextStep();
                  }}
                >
                  {t("customers.nextStepBtn", "Next Step")}
                </Button>
              ) : (
                <Button
                  key="submit-member-btn"
                  type="submit"
                  variant="success"
                  disabled={isSubmitting}
                  icon={<CheckCircle2 className="h-4 w-4" />}
                >
                  {isSubmitting
                    ? t("customers.creatingMember", "Creating Member...")
                    : t("customers.submitOnboardingBtn", "Submit Member Onboarding")}
                </Button>
              )}
            </div>
          </Card>
        </form>
      </div>
    </DashboardLayout>
  );
}
