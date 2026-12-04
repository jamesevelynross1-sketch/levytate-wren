export const demoPerspectiveOptions = [
  {
    id: "apprenticeship_lead",
    role: "Apprenticeship Lead",
    label: "Apprenticeship Lead",
    description: "Employer operations, assessments, approvals and Insights.",
  },
  {
    id: "line_manager",
    role: "Line Manager",
    label: "Line Manager",
    description: "Direct reports and manager approvals.",
  },
  {
    id: "employee",
    role: "Employee",
    label: "Employee",
    description: "Personal assessments, development and applications.",
  },
] as const;

export const salesDemoPerspectiveOptions = [
  {
    id: "employer_admin",
    role: "Employer Admin",
    label: "Employer Admin",
    description: "Guided setup, approvals, people and levy planning.",
  },
  demoPerspectiveOptions[1],
  demoPerspectiveOptions[2],
] as const;

export type DemoPerspectiveOption = (typeof demoPerspectiveOptions | typeof salesDemoPerspectiveOptions)[number];
export type DemoPerspectiveId = DemoPerspectiveOption["id"];
export type DemoPerspectiveRole = DemoPerspectiveOption["role"];

export type DemoRoleSwitcherState = {
  enabled: true;
  currentPerspective: DemoPerspectiveId;
  currentRole: DemoPerspectiveRole;
  expiresAt: number;
  options: readonly DemoPerspectiveOption[];
  requiresReauthentication?: boolean;
  awaitingPeopleRecords?: readonly DemoPerspectiveId[];
};

export function isDemoPerspectiveId(value: unknown): value is DemoPerspectiveId {
  return [...demoPerspectiveOptions, ...salesDemoPerspectiveOptions].some((option) => option.id === value);
}

export function demoPeopleSetupMessage(perspective: DemoPerspectiveId) {
  return perspective === "line_manager"
    ? "Add or import Sam Carter (manager.demo@levytate.test) in the Line managers setup step."
    : "Add or import Taylor Reed (employee.demo@levytate.test) in the Employees setup step.";
}
