import { PacketOptions, PacketSections } from '../types';
import { buildPacketHtml } from '../utils/packetExport';

/** The summary exactly as the download and the print contain it. */
export function SummaryPreview({
  packet,
  questions,
  visitPurpose,
  patientName,
  packetOptions,
}: {
  packet: PacketSections;
  questions: string;
  visitPurpose: string;
  patientName: string;
  packetOptions: PacketOptions;
}) {
  return (
    <div className="mt-3 overflow-hidden rounded-md border border-gray-200">
      <iframe
        title="Visit prep packet preview"
        sandbox=""
        srcDoc={buildPacketHtml({
          packet,
          questions,
          visitPurpose,
          patientName,
          generatedAt: new Date(),
          options: packetOptions,
        })}
        className="h-[min(520px,65dvh)] w-full bg-white"
      />
    </div>
  );
}
