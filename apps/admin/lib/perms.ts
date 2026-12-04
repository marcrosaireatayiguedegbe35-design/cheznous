export interface StaffUser {
  id: string;
  name: string;
  staffRole?: string;
  permissions?: string[];
}
export const can = (u: StaffUser | null | undefined, perm: string) =>
  !!u?.permissions && (u.permissions.includes('*') || u.permissions.includes(perm));

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super administrateur',
  moderator: 'Modérateur',
  support: 'Support',
  finance: 'Finance',
  content_editor: 'Éditeur de contenu',
};
