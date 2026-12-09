// Who the prototype is "viewed as". Personas are roles, not people: no real names in mock data.
export interface Persona {
  id: string;
  label: string;
  role: string;
  /** What this role may do, read by screens that hide or disable actions. */
  canEdit: boolean;
}
