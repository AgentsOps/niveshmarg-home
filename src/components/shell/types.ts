/** What the shell needs about the signed-in user (plain data, passed to client components). */
export interface ShellUser {
  name: string;
  email: string;
  role: "admin" | "trader";
}
