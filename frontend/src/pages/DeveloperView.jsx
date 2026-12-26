import { useState } from "react";
import { logout } from "../auth";
import IndividualComparison from "./developer/IndividualComparison";
import OverallComparison from "./developer/OverallComparison";
import DatasetPanel from "./developer/DatasetPanel";
import "./developer/developer.css";

function currentUser() {
  try { return JSON.parse(localStorage.getItem("user") || "{}") || {}; } catch { return {}; }
}

export default function DeveloperView() {
  const [activeView, setActiveView] = useState("individual");
  const user = currentUser();
  const initials = user.firstName ? user.firstName[0] + (user.lastName ? user.lastName[0] : "") : "DV";

  return (
    <div className="dv-root">
      <nav className="dv-nav">
        <div className="dv-logo">Code<span>Sense</span></div>
        <div className="dv-nav__links" role="tablist" aria-label="Developer sections">
          {[ ["individual", "Individual"], ["overall", "Overall"], ["dataset", "Dataset"] ].map(([view, label]) => (
            <button key={view} type="button" role="tab" aria-selected={activeView === view}
              className={activeView === view ? "is-active" : ""} onClick={() => setActiveView(view)}>{label}</button>
          ))}
        </div>
        <div className="dv-nav__user">
          <div className="dv-avatar" title={`${user.firstName || ""} ${user.lastName || ""}`.trim()}>{initials}</div>
          <button className="dv-link" onClick={logout}>Logout</button>
        </div>
      </nav>

      <main className="dv-main">
        <header className="dv-hero">
          <span className="dv-eyebrow dv-eyebrow--light">Developer View</span>
          <h1>Algorithm comparison</h1>
          <p>Random Forest, Logistic Regression, Decision Tree and K-Means, compared for one student and for the whole class, before and after hyper-parameter tuning.</p>
        </header>

        {/* Keep all tab panels mounted: hiding a panel must not reset its React state/results. */}
        <div hidden={activeView !== "individual"} aria-hidden={activeView !== "individual"}>
          <IndividualComparison />
        </div>
        <div hidden={activeView !== "overall"} aria-hidden={activeView !== "overall"}>
          <OverallComparison />
        </div>
        <div hidden={activeView !== "dataset"} aria-hidden={activeView !== "dataset"}>
          <DatasetPanel />
        </div>
      </main>
    </div>
  );
}
