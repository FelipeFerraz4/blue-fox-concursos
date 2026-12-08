/** GET /api/me */
export interface Me {
  id: string;
  code: string;
  name: string;
  email: string | null;
  username: string | null;
  roles: string[];
  memberSince: string;
}
