import { ALL_LESSONS } from "@/lib/course";

export const dynamicParams = false;
export function generateStaticParams() {
  return ALL_LESSONS.map((l) => ({ slug: l.slug }));
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
