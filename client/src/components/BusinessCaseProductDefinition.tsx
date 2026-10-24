import type { ProductDefinitionOutput } from "@shared/businessCaseDiscovery";
import type { BusinessCaseIntake } from "@shared/businessCaseLifecycle";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Props = {
  productDefinition: ProductDefinitionOutput;
  skillVersion: string;
  inputRevision: number;
  measures?: Array<Pick<BusinessCaseIntake["measures"][number],
    "id" | "objective" | "keyResult" | "kpi" | "baseline" | "target" | "unit" | "period" | "owner">>;
  previousVersions?: Array<{
    productDefinition: ProductDefinitionOutput;
    skillVersion: string;
    inputRevision: number;
  }>;
};

type CitedStatement = { statement: string; sourceReferences: string[] };

function CitedSection({ title, items }: { title: string; items: CitedStatement[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h4 className="font-medium">{title}</h4>
      <ul className="mt-1 list-disc space-y-2 pl-5">
        {items.map((item, index) => (
          <li key={`${title}-${index}`}>
            {item.statement}
            {item.sourceReferences.length > 0 && (
              <span className="block text-xs text-muted-foreground">Source: {item.sourceReferences.join(", ")}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BusinessCaseProductDefinition({
  productDefinition, skillVersion, inputRevision, measures = [], previousVersions = [],
}: Props) {
  return (
    <Card className="border-blue-200 bg-blue-50/60" data-testid="opportunity-product-definition">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">Opportunity planning draft</CardTitle>
          <Badge variant="outline">Opportunity planning v{skillVersion} · revision {inputRevision}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Versioned planning draft. Review the source references and resolve open questions before the Business Case decision.
        </p>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {productDefinition.summary && <p>{productDefinition.summary}</p>}
        <CitedSection title="In scope" items={productDefinition.inScope} />
        <CitedSection title="Out of scope" items={productDefinition.outOfScope} />
        <CitedSection title="Requirements" items={productDefinition.requirements} />
        <CitedSection title="Assumptions, risks and dependencies" items={productDefinition.assumptionsRisksDependencies} />
        <CitedSection title="Acceptance criteria" items={productDefinition.acceptanceCriteria} />
        {measures.length > 0 && (
          <section>
            <h4 className="font-medium">Measures linked to this version</h4>
            <ul className="mt-1 list-disc space-y-2 pl-5">
              {measures.map(measure => (
                <li key={measure.id}>
                  <strong>{measure.kpi}</strong>
                  {measure.objective ? ` · ${measure.objective}` : ""}
                  {measure.keyResult ? ` · ${measure.keyResult}` : ""}
                  <span className="block text-xs text-muted-foreground">
                    Baseline {measure.baseline} → target {measure.target} {measure.unit} · {measure.period} · owner {measure.owner || "not assigned"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {productDefinition.openQuestions.length > 0 && (
          <section>
            <h4 className="font-medium">Questions to resolve</h4>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {productDefinition.openQuestions.map((question, index) => <li key={index}>{question}</li>)}
            </ul>
          </section>
        )}
        {previousVersions.length > 0 && (
          <details className="rounded-md border p-3">
            <summary className="cursor-pointer font-medium">Earlier saved versions ({previousVersions.length})</summary>
            <div className="mt-3 space-y-3">
              {previousVersions.map(version => (
                <details key={`${version.inputRevision}-${version.skillVersion}`} className="rounded border p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    Opportunity planning v{version.skillVersion} · revision {version.inputRevision}
                  </summary>
                  <div className="mt-3 space-y-3">
                    {version.productDefinition.summary && <p>{version.productDefinition.summary}</p>}
                    <CitedSection title="Requirements" items={version.productDefinition.requirements} />
                    <CitedSection title="Acceptance criteria" items={version.productDefinition.acceptanceCriteria} />
                    {version.productDefinition.openQuestions.length > 0 && (
                      <div>
                        <h4 className="font-medium">Questions to resolve</h4>
                        <ul className="mt-1 list-disc space-y-1 pl-5">
                          {version.productDefinition.openQuestions.map((question, index) => <li key={index}>{question}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
