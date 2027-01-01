import { redirect } from 'next/navigation';

interface DemoAuctionPageProps {
  searchParams: Promise<{ set?: string | string[] }>;
}

export default async function DemoAuctionPage({
  searchParams,
}: DemoAuctionPageProps) {
  const params = await searchParams;
  const rawSet = Array.isArray(params?.set) ? params.set[0] : params?.set;
  const cleanSet = rawSet?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (cleanSet) {
    redirect(`/single-player?set=${encodeURIComponent(cleanSet)}`);
  }
  redirect('/single-player');
}
