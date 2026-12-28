import { redirect } from "next/navigation";
export default function RetentionRedirect() {
  redirect("/app/admin/analytics?view=retention");
}
