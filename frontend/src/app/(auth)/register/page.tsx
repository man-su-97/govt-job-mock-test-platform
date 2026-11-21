import { redirect } from "next/navigation";

export default function RegisterPage({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined };
}) {
  const query = new URLSearchParams();
  if (searchParams) {
    Object.entries(searchParams).forEach(([k, v]) => {
      if (typeof v === "string") query.set(k, v);
    });
  }
  const qStr = query.toString();
  redirect(qStr ? `/signup?${qStr}` : "/signup");
}
