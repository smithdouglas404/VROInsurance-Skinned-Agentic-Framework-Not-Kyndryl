import { useState, type ReactNode } from "react";
import workspaceSource from "../../../../../../attached_assets/value-realization-workspace-redesign_1792943284674.html?raw";
import secondarySource from "../../../../../../attached_assets/value-realization-secondary-screens_1792943261946.html?raw";
import requestedSource from "../../../../../../attached_assets/value-realization-requested-screens_1792943284674.html?raw";
import "./ProvidedValueRealizationScreens.css";

type SourcePage = "workspace" | "secondary" | "requested" | "previous";

const referencePages: Array<{ id: Exclude<SourcePage, "previous">; label: string; filename: string; source: string }> = [
  { id: "workspace", label: "Value realization", filename: "value-realization-workspace-redesign_1792943284674.html", source: workspaceSource },
  { id: "secondary", label: "Portfolio & governance screens", filename: "value-realization-secondary-screens_1792943261946.html", source: secondarySource },
  { id: "requested", label: "Requested screen set", filename: "value-realization-requested-screens_1792943284674.html", source: requestedSource },
];

export function ProvidedValueRealizationScreens({ previousPrototype }: { previousPrototype: ReactNode }) {
  const [activePage, setActivePage] = useState<SourcePage>("workspace");
  const page = referencePages.find((item) => item.id === activePage);

  return (
    <main className="provided-vro">
      <header className="provided-vro__header">
        <div className="provided-vro__identity">
          <span className="provided-vro__mark" aria-hidden="true">V</span>
          <div>
            <h1>Value Realization Office</h1>
            <p>Supplied workspace screens</p>
          </div>
        </div>
        <div className="provided-vro__source-note">
          Original HTML, rendered without redesign
        </div>
      </header>

      <nav className="provided-vro__tabs" aria-label="Supplied workspace screens">
        {referencePages.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={activePage === item.id}
            className={`provided-vro__tab${activePage === item.id ? " is-active" : ""}`}
            onClick={() => setActivePage(item.id)}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={activePage === "previous"}
          className={`provided-vro__tab provided-vro__tab--previous${activePage === "previous" ? " is-active" : ""}`}
          onClick={() => setActivePage("previous")}
        >
          Previous prototype
        </button>
      </nav>

      {page ? (
        <section className="provided-vro__preview" aria-label={page.label}>
          <div className="provided-vro__filename">{page.filename}</div>
          <iframe
            key={page.id}
            className="provided-vro__frame"
            title={page.label}
            srcDoc={page.source}
            sandbox="allow-scripts allow-forms allow-modals"
          />
        </section>
      ) : (
        <section className="provided-vro__previous" aria-label="Previous VRO prototype">
          {previousPrototype}
        </section>
      )}
    </main>
  );
}
