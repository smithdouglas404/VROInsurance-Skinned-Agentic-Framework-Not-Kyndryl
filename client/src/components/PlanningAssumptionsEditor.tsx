import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useCompanyConfig } from "@/lib/company-config-context";
import { usePlanningAssumptions } from "@/hooks/usePlanningAssumptions";
import type { PlanningAssumptionsResponse } from "@/hooks/usePlanningAssumptions";
import { tenantFetch } from "@/lib/queryClient";
import { formatCompactCurrency } from "@shared/compactCurrency";
import { formatFinitePercent } from "@/lib/formatters";
import {
  calculatePlanningScenario,
  planningAssumptionsSchema,
  type PlanningAssumptions,
} from "@shared/planningAssumptions";

type FormValues = {
  initialInvestment: string;
  annualGrossBenefit: string;
  annualOperatingCost: string;
  benefitRamp: string[];
  progressPercent: string;
  discountRatePercent: string;
};

const toForm = (value: PlanningAssumptions): FormValues => ({
  initialInvestment: String(value.initialInvestment),
  annualGrossBenefit: String(value.annualGrossBenefit),
  annualOperatingCost: String(value.annualOperatingCost),
  benefitRamp: value.benefitRamp.map((ramp) => String(ramp * 100)),
  progressPercent: String(value.progressPercent),
  discountRatePercent: String(value.discountRatePercent),
});

const toAssumptions = (value: FormValues): PlanningAssumptions => ({
  initialInvestment: Number(value.initialInvestment),
  annualGrossBenefit: Number(value.annualGrossBenefit),
  annualOperatingCost: Number(value.annualOperatingCost),
  benefitRamp: value.benefitRamp.map((ramp) => Number(ramp) / 100) as PlanningAssumptions["benefitRamp"],
  progressPercent: Number(value.progressPercent),
  discountRatePercent: Number(value.discountRatePercent),
});

export function PlanningAssumptionsEditor() {
  const { id: configId, currencySymbol } = useCompanyConfig();
  const { data, isLoading, error } = usePlanningAssumptions();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (data?.assumptions && !dirty) setForm(toForm(data.assumptions));
  }, [data?.assumptions, dirty]);

  const parsed = useMemo(() => {
    if (!form) return null;
    return planningAssumptionsSchema.safeParse(toAssumptions(form));
  }, [form]);
  const preview = parsed?.success
    ? calculatePlanningScenario(parsed.data, data?.currency)
    : data?.scenario;

  const setField = (field: keyof FormValues, value: string, index?: number) => {
    setSaved(false);
    setDirty(true);
    setForm((current) => {
      if (!current) return current;
      if (field === "benefitRamp" && index !== undefined) {
        const benefitRamp = [...current.benefitRamp];
        benefitRamp[index] = value;
        return { ...current, benefitRamp };
      }
      return { ...current, [field]: value };
    });
  };

  const save = async () => {
    if (!form || !parsed?.success || !data?.canEdit) return;
    setSaving(true);
    setSaveError(null);
    try {
      const response = await tenantFetch("/api/planning-assumptions", {
        method: "PUT",
        headers: { "x-config-id": configId, "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not save planning assumptions");
      queryClient.setQueryData<PlanningAssumptionsResponse>(["/api/planning-assumptions", configId], result);
      setForm(toForm(result.assumptions));
      setDirty(false);
      setSaved(true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/planning-assumptions", configId] }),
        queryClient.invalidateQueries({ queryKey: ["/api/agent-dashboard-data"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/business-outcomes"] }),
      ]);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Could not save planning assumptions");
    } finally {
      setSaving(false);
    }
  };

  const money = (value: number) => formatCompactCurrency(value, data?.currency || "USD");
  const field = (
    key: Exclude<keyof FormValues, "benefitRamp">,
    label: string,
    step = "1000",
    prefix = currencySymbol,
  ) => (
    <div className="space-y-1.5" key={key}>
      <Label htmlFor={`planning-assumption-${key}`}>{label}</Label>
      <div className="flex items-center gap-2 rounded-md border px-3">
        {prefix && <span className="text-sm text-muted-foreground">{prefix}</span>}
        <Input
          id={`planning-assumption-${key}`}
          type="number"
          min={key === "discountRatePercent" || key === "progressPercent" ? "0" : undefined}
          max={key === "discountRatePercent" ? "30" : key === "progressPercent" ? "100" : undefined}
          step={step}
          value={form?.[key] ?? ""}
          disabled={!data?.canEdit || saving}
          onChange={(event) => setField(key, event.target.value)}
          className="border-0 px-0 focus-visible:ring-0"
        />
      </div>
    </div>
  );

  if (isLoading) return <Card><CardContent className="p-6 text-sm text-muted-foreground">Loading planning assumptions…</CardContent></Card>;
  if (error || !data || !form) return <Card><CardContent className="p-6 text-sm text-destructive">{error instanceof Error ? error.message : "Planning assumptions could not be loaded."}</CardContent></Card>;

  return (
    <Card data-testid="planning-assumptions-editor">
      <CardHeader>
        <CardTitle>Planning Assumptions</CardTitle>
        <CardDescription>
          Adjust investment, annual benefit, operating cost, the five-year benefit ramp, and progress. ROI and NPV recalculate from these inputs.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {field("initialInvestment", "Initial investment")}
          {field("annualGrossBenefit", "Annual full-run-rate benefit")}
          {field("annualOperatingCost", "Annual operating cost")}
          {field("progressPercent", "Progress profile", "1", "",)}
          {field("discountRatePercent", "Discount rate", "0.1", "",)}
        </div>
        <div>
          <Label>Benefit ramp by year</Label>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {form.benefitRamp.map((ramp, index) => (
              <div key={index} className="space-y-1">
                <Label htmlFor={`planning-ramp-${index}`} className="text-xs">Year {index + 1}</Label>
                <div className="flex items-center gap-2 rounded-md border px-3">
                  <Input
                    id={`planning-ramp-${index}`}
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={ramp}
                    disabled={!data.canEdit || saving}
                    onChange={(event) => setField("benefitRamp", event.target.value, index)}
                    className="border-0 px-0 focus-visible:ring-0"
                  />
                  <span className="text-sm text-muted-foreground">%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {preview && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-live="polite">
            {[
              ["5-year net benefit", money(preview.netBenefit)],
              ["Projected ROI", formatFinitePercent(preview.roiPercent, 1)],
              ["NPV", money(preview.npv)],
              ["Year 1 benefit", money(preview.firstYearGrossBenefit)],
            ].map(([label, value]) => (
              <div className="rounded-lg border bg-muted/30 p-3" key={label}>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-lg font-semibold">{value}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {data.canEdit ? (saved ? "Saved." : "ROI is calculated from the current assumptions.") : "Sign in as a company editor to change these assumptions."}
            {!parsed?.success && parsed?.error.issues[0]?.message ? ` ${parsed.error.issues[0].message}` : ""}
            {saveError ? ` ${saveError}` : ""}
          </p>
          {data.canEdit && (
            <Button onClick={save} disabled={saving || !parsed?.success} data-testid="save-planning-assumptions">
              <Save className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Save assumptions"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
