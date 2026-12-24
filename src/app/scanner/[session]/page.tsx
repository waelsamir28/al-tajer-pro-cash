import PhoneScanner from "@/components/erp/PhoneScanner";
export default async function ScannerPage({ params }: { params: Promise<{ session: string }> }) {
  const { session } = await params;
  return <PhoneScanner session={session} />;
}
