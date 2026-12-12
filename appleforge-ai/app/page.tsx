"use client";

import { useEffect, useMemo, useState } from "react";

type Project = {
  id: string;
  name: string;
  description: string;
  repository: string;
  status: "Pilot" | "Planning" | "Active";
  updatedAt: string;
};

type Proposal = {
  id: string;
  title: string;
  description: string;
  projectId: string;
  createdAt: string;
  status: "Pending" | "Approved" | "Rejected";
};

type Snapshot = {
  id: string;
  label: string;
  createdAt: string;
  projectCount: number;
  approvalCount: number;
};

type Workspace = {
  projects: Project[];
  proposals: Proposal[];
  snapshots: Snapshot[];
};

const STORAGE_KEY = "appleforge-ai-workspace-v1";
const initialWorkspace: Workspace = {
  projects: [
    {
      id: "payday-path",
      name: "Payday Path",
      description: "Personal finance PWA — isolated read-only pilot.",
      repository: "AHill026/payday-path-",
      status: "Pilot",
      updatedAt: "Pilot workspace"
    }
  ],
  proposals: [
    {
      id: "proposal-001",
      title: "Add repository health overview",
      description: "Prepare a read-only summary of the Payday Path repository structure and recent activity. No files or settings will be changed.",
      projectId: "payday-path",
      createdAt: "Awaiting review",
      status: "Pending"
    }
  ],
  snapshots: [
    {
      id: "snapshot-001",
      label: "Initial Appleforge workspace",
      createdAt: "Created on first launch",
      projectCount: 1,
      approvalCount: 1
    }
  ]
};

const navigation = [
  { id: "dashboard", label: "Overview", icon: "⌂" },
  { id: "projects", label: "Projects", icon: "▦" },
  { id: "approvals", label: "Approvals", icon: "✓" },
  { id: "snapshots", label: "Snapshots", icon: "◷" },
  { id: "settings", label: "Settings", icon: "⚙" }
] as const;

type Section = (typeof navigation)[number]["id"];

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function Home() {
  const [section, setSection] = useState<Section>("dashboard");
  const [workspace, setWorkspace] = useState<Workspace>(initialWorkspace);
  const [ready, setReady] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [proposalText, setProposalText] = useState("");
  const [proposalDescription, setProposalDescription] = useState("");
  const [activeProject, setActiveProject] = useState("payday-path");
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setWorkspace(JSON.parse(saved) as Workspace);
    } catch {
      setMessage("Saved workspace data could not be read. The starter workspace is loaded.");
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
  }, [workspace, ready]);

  const pendingCount = useMemo(
    () => workspace.proposals.filter((item) => item.status === "Pending").length,
    [workspace.proposals]
  );

  const approvedCount = useMemo(
    () => workspace.proposals.filter((item) => item.status === "Approved").length,
    [workspace.proposals]
  );

  function saveSnapshot(label: string, source = workspace) {
    const snapshot: Snapshot = {
      id: makeId("snapshot"),
      label,
      createdAt: new Date().toLocaleString(),
      projectCount: source.projects.length,
      approvalCount: source.proposals.length
    };
    setWorkspace((current) => ({ ...current, snapshots: [snapshot, ...current.snapshots] }));
  }

  function decideProposal(proposalId: string, decision: "Approved" | "Rejected") {
    const proposal = workspace.proposals.find((item) => item.id === proposalId);
    if (!proposal || proposal.status !== "Pending") return;
    if (decision === "Approved") saveSnapshot(`Before: ${proposal.title}`);
    setWorkspace((current) => ({
      ...current,
      proposals: current.proposals.map((item) =>
        item.id === proposalId ? { ...item, status: decision } : item
      )
    }));
    setMessage(decision === "Approved"
      ? "Proposal approved and a pre-change snapshot was recorded. No repository files were changed."
      : "Proposal rejected. No repository files were changed.");
  }

  function addProject() {
    const name = projectName.trim();
    if (!name) return;
    const project: Project = {
      id: makeId("project"),
      name,
      description: projectDescription.trim() || "New project workspace.",
      repository: "Not connected",
      status: "Planning",
      updatedAt: "Just created"
    };
    setWorkspace((current) => ({ ...current, projects: [project, ...current.projects] }));
    setProjectName("");
    setProjectDescription("");
    setShowNewProject(false);
    setMessage("Project workspace created locally.");
  }

  function addProposal() {
    const title = proposalText.trim();
    if (!title) return;
    const proposal: Proposal = {
      id: makeId("proposal"),
      title,
      description: proposalDescription.trim() || "Review the proposed change before taking action.",
      projectId: activeProject,
      createdAt: new Date().toLocaleString(),
      status: "Pending"
    };
    setWorkspace((current) => ({ ...current, proposals: [proposal, ...current.proposals] }));
    setProposalText("");
    setProposalDescription("");
    setMessage("Proposal added to the approval queue. Nothing has been applied.");
  }

  function rollbackTo(snapshot: Snapshot) {
    const confirmed = window.confirm(
      `Restore the workspace to "${snapshot.label}"? This demo stores snapshot metadata only; it cannot restore source files.`
    );
    if (!confirmed) return;
    saveSnapshot("Before demo rollback");
    setMessage(`Snapshot selected: ${snapshot.label}. Full source rollback is not enabled in this first milestone.`);
  }

  const currentTitle = navigation.find((item) => item.id === section)?.label ?? "Overview";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">A</div>
          <div><div className="brand-name">Appleforge AI</div><div className="brand-sub">Controlled build workspace</div></div>
        </div>
        <div>
          <div className="nav-label">Workspace</div>
          <nav className="nav-list" aria-label="Main navigation">
            {navigation.map((item) => (
              <button key={item.id} className={`nav-button ${section === item.id ? "active" : ""}`} onClick={() => setSection(item.id)}>
                <span className="nav-icon">{item.icon}</span><span>{item.label}</span>
                {item.id === "approvals" && pendingCount > 0 && <span className="pill amber" style={{ marginLeft: "auto" }}>{pendingCount}</span>}
              </button>
            ))}
          </nav>
        </div>
        <div className="sidebar-bottom">
          <div className="eyebrow">Safety mode</div>
          <div style={{ fontSize: 13, fontWeight: 750, marginTop: 7 }}>Approval required</div>
          <p className="small muted">Proposed work stays pending until you review it.</p>
          <span className="pill green">Local demo · no deploy</span>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <div className="eyebrow">Appleforge workspace</div>
            <h1>{currentTitle}</h1>
            <div className="subtitle">A deliberate workspace for building software with review and rollback controls.</div>
          </div>
          <div className="avatar" aria-label="Workspace owner">AH</div>
        </header>

        {message && <div className="notice info" role="status" style={{ marginBottom: 16 }}>{message}</div>}

        {section === "dashboard" && (
          <>
            <div className="notice info">First milestone: interface and browser-local workflow. GitHub access is read-only and not yet connected; approvals currently record decisions locally and do not modify repositories.</div>
            <div className="stats">
              <div className="panel"><div className="stat-icon">▦</div><div className="stat-value">{workspace.projects.length}</div><div className="stat-label">Projects</div></div>
              <div className="panel"><div className="stat-icon">◷</div><div className="stat-value">{pendingCount}</div><div className="stat-label">Awaiting approval</div></div>
              <div className="panel"><div className="stat-icon">✓</div><div className="stat-value">{approvedCount}</div><div className="stat-label">Approved proposals</div></div>
              <div className="panel"><div className="stat-icon">⧉</div><div className="stat-value">{workspace.snapshots.length}</div><div className="stat-label">Snapshot records</div></div>
            </div>
            <div className="content-grid">
              <div className="panel">
                <div className="row"><div><div className="panel-title">Your projects</div><div className="panel-sub">Separate workspaces; no automatic repository writes.</div></div><button className="btn primary" onClick={() => setShowNewProject(true)}>+ New project</button></div>
                {workspace.projects.map((project) => (
                  <div className="project-card" key={project.id}>
                    <div className="project-icon">{project.name.slice(0, 1).toUpperCase()}</div>
                    <div style={{ minWidth: 0, flex: 1 }}><div className="project-name">{project.name}</div><div className="project-meta">{project.description}</div><div className="project-meta">{project.repository}</div></div>
                    <span className={`pill ${project.status === "Pilot" ? "blue" : project.status === "Active" ? "green" : "amber"}`}>{project.status}</span>
                  </div>
                ))}
              </div>
              <div className="stack">
                <div className="panel">
                  <div className="panel-title">Approval queue</div><div className="panel-sub">Nothing moves forward without a decision.</div>
                  {workspace.proposals.filter((item) => item.status === "Pending").slice(0, 2).map((item) => (
                    <div className="approval-item" key={item.id}><span className="pill amber">Pending review</span><div className="approval-title">{item.title}</div><div className="approval-desc">{item.description}</div><div className="action-row" style={{ marginTop: 11 }}><button className="btn" onClick={() => setSection("approvals")}>Review proposal</button></div></div>
                  ))}
                  {pendingCount === 0 && <div className="empty" style={{ marginTop: 14 }}>No proposals awaiting review.</div>}
                </div>
                <div className="panel">
                  <div className="panel-title">Safety controls</div>
                  <div className="list-row"><span className="small muted">Repository writes</span><span className="pill green">Disabled</span></div>
                  <div className="list-row"><span className="small muted">Production deployment</span><span className="pill green">Disabled</span></div>
                  <div className="list-row"><span className="small muted">Approval gate</span><span className="pill blue">On</span></div>
                </div>
              </div>
            </div>
          </>
        )}

        {section === "projects" && (
          <div className="panel">
            <div className="row"><div><div className="panel-title">Project workspaces</div><div className="panel-sub">Each project is managed separately.</div></div><button className="btn primary" onClick={() => setShowNewProject(true)}>+ New project</button></div>
            {workspace.projects.map((project) => (
              <div className="list-row" key={project.id}>
                <div><div className="project-name">{project.name}</div><div className="project-meta">{project.description}</div><div className="project-meta">Repository: {project.repository}</div></div>
                <span className={`pill ${project.status === "Pilot" ? "blue" : "amber"}`}>{project.status}</span>
              </div>
            ))}
          </div>
        )}

        {section === "approvals" && (
          <div className="stack">
            <div className="panel">
              <div className="panel-title">Propose a change</div><div className="panel-sub">Create a review item. This does not edit code or call GitHub.</div>
              <div className="field"><label htmlFor="proposal-title">Change title</label><input id="proposal-title" value={proposalText} onChange={(event) => setProposalText(event.target.value)} placeholder="e.g. Add project activity timeline" /></div>
              <div className="field"><label htmlFor="proposal-description">What should change?</label><textarea id="proposal-description" value={proposalDescription} onChange={(event) => setProposalDescription(event.target.value)} placeholder="Describe the intended change and its boundaries." /></div>
              <div className="field"><label htmlFor="proposal-project">Project</label><select id="proposal-project" value={activeProject} onChange={(event) => setActiveProject(event.target.value)}>{workspace.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></div>
              <div style={{ marginTop: 13 }}><button className="btn primary" onClick={addProposal} disabled={!proposalText.trim()}>Submit for approval</button></div>
            </div>
            <div className="panel">
              <div className="panel-title">Review proposals</div><div className="panel-sub">Approving records your decision and creates a snapshot record. It does not apply a code change in this milestone.</div>
              {workspace.proposals.map((proposal) => (
                <div className="approval-item" key={proposal.id}>
                  <div className="row"><span className={`pill ${proposal.status === "Pending" ? "amber" : proposal.status === "Approved" ? "green" : "red"}`}>{proposal.status}</span><span className="small muted">{proposal.createdAt}</span></div>
                  <div className="approval-title">{proposal.title}</div><div className="approval-desc">{proposal.description}</div>
                  {proposal.status === "Pending" && <div className="action-row" style={{ marginTop: 12 }}><button className="btn primary" onClick={() => decideProposal(proposal.id, "Approved")}>Approve</button><button className="btn danger" onClick={() => decideProposal(proposal.id, "Rejected")}>Reject</button></div>}
                </div>
              ))}
              {workspace.proposals.length === 0 && <div className="empty">No proposals yet. Submit one above to begin.</div>}
            </div>
          </div>
        )}

        {section === "snapshots" && (
          <div className="panel">
            <div className="row"><div><div className="panel-title">Snapshot history</div><div className="panel-sub">This milestone records workspace snapshot metadata only.</div></div><button className="btn" onClick={() => { saveSnapshot("Manual workspace checkpoint"); setMessage("Snapshot record created."); }}>Create checkpoint</button></div>
            <div className="notice" style={{ marginTop: 15 }}>Full source-code snapshots and file-level rollback are not active yet. The rollback control below is a guarded placeholder and will not change repository files.</div>
            {workspace.snapshots.map((snapshot) => (
              <div className="list-row" key={snapshot.id}><div><div className="project-name">{snapshot.label}</div><div className="project-meta">{snapshot.createdAt} · {snapshot.projectCount} projects · {snapshot.approvalCount} proposals</div></div><button className="btn ghost" onClick={() => rollbackTo(snapshot)}>Rollback</button></div>
            ))}
          </div>
        )}

        {section === "settings" && (
          <div className="stack">
            <div className="panel">
              <div className="panel-title">Workspace settings</div><div className="panel-sub">Initial build configuration and safety boundaries.</div>
              <div className="list-row"><span className="small muted">Application mode</span><span className="pill blue">Browser-local demo</span></div>
              <div className="list-row"><span className="small muted">Repository access</span><span className="pill amber">Not connected</span></div>
              <div className="list-row"><span className="small muted">Write permissions</span><span className="pill green">Off</span></div>
              <div className="list-row"><span className="small muted">Deployment permissions</span><span className="pill green">Off</span></div>
              <div className="list-row"><span className="small muted">Persistence</span><span className="pill blue">This browser only</span></div>
            </div>
            <div className="panel">
              <div className="panel-title">GitHub pilot</div><div className="panel-sub">The Payday Path repository is listed as a pilot target, but no GitHub connection has been authorized or activated.</div>
              <div className="project-card"><div className="project-icon">GH</div><div style={{ flex: 1 }}><div className="project-name">AHill026/payday-path-</div><div className="project-meta">Target branch: appleforge-ai · intended access: read-only</div><div className="project-meta"><a href="https://github.com/AHill026/payday-path-" target="_blank" rel="noreferrer" style={{ color: "var(--blue)" }}>Open repository ↗</a></div></div><span className="pill amber">Pending connection</span></div>
              <div className="notice info">Next integration step: implement a server-side, read-only GitHub connector. Any write, merge, or deployment capability will remain disabled unless separately authorized.</div>
            </div>
          </div>
        )}

        <footer className="small muted" style={{ marginTop: 28 }}>Appleforge AI · Rebuild milestone 1 · Local demo state only · No repository writes or deployments</footer>
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation.map((item) => (
          <button key={item.id} className={`nav-button ${section === item.id ? "active" : ""}`} onClick={() => setSection(item.id)}>
            <span className="nav-icon">{item.icon}</span><span>{item.label}</span>
          </button>
        ))}
      </nav>

      {showNewProject && (
        <div role="dialog" aria-modal="true" aria-labelledby="new-project-title" style={{ position: "fixed", inset: 0, zIndex: 40, background: "#050914cc", display: "grid", placeItems: "center", padding: 18 }}>
          <div className="panel" style={{ width: "min(100%,480px)", boxShadow: "0 24px 80px #000b" }}>
            <div className="row"><div><div className="panel-title" id="new-project-title">Create project</div><div className="panel-sub">This creates a local workspace record only.</div></div><button className="btn ghost" onClick={() => setShowNewProject(false)}>Close</button></div>
            <div className="field"><label htmlFor="project-name">Project name</label><input id="project-name" value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="New project" /></div>
            <div className="field"><label htmlFor="project-description">Description</label><textarea id="project-description" value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} placeholder="What will this project do?" /></div>
            <div className="action-row" style={{ marginTop: 16 }}><button className="btn primary" onClick={addProject} disabled={!projectName.trim()}>Create workspace</button><button className="btn ghost" onClick={() => setShowNewProject(false)}>Cancel</button></div>
          </div>
        </div>
      )}
    </div>
  );
}