import { TICKERS } from "@/lib/market-data";

export const dynamicParams = false;
export function generateStaticParams() {
  return TICKERS.map((t) => ({ symbol: t.symbol }));
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
