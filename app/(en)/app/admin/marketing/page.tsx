import { redirect } from "next/navigation";
export default function MarketingRedirect() {
  redirect("/app/admin/analytics?view=marketing");
}
