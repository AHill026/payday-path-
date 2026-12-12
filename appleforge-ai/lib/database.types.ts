export type AppleforgeProjectStatus = "planning" | "active" | "pilot" | "archived";
export type AppleforgeProposalStatus = "pending" | "approved" | "rejected";

export type AppleforgeProjectRow = {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  repository_full_name: string | null;
  repository_branch: string | null;
  status: AppleforgeProjectStatus;
  created_at: string;
  updated_at: string;
};

export type AppleforgeProposalRow = {
  id: string;
  owner_id: string;
  project_id: string;
  title: string;
  description: string;
  status: AppleforgeProposalStatus;
  decision_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AppleforgeSnapshotRow = {
  id: string;
  owner_id: string;
  project_id: string | null;
  label: string;
  snapshot_kind: "workspace_metadata" | "source_archive";
  payload: Record<string, unknown>;
  created_at: string;
};
