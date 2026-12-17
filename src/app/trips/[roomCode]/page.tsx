import TripWorkspace from "@/components/TripWorkspace";

export default async function TripRoomPage({
  params,
}: {
  params: Promise<{ roomCode: string }>;
}) {
  const { roomCode } = await params;
  return <TripWorkspace roomCode={roomCode.toUpperCase()} />;
}
