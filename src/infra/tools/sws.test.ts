import { describe, expect, it } from "vitest";
import {
  buildCpuStopPkt,
  buildFlashByteCmdPkts,
  buildSectorErasePkts,
  buildSoftResetPkt,
  buildSwsSpeedPkt,
  buildWriteFlashBlkPkts,
  formatHexUpper,
  isValidTelinkBin,
  swsWrAddr,
} from "~/infra/tools/sws";

function createMockTelinkBin(size = 512): ArrayBuffer {
  const bytes = new Uint8Array(size);
  // Telink boot magic "KNLT" (0x544C4E4B LE) at offset 8..11
  bytes.set([0x4b, 0x4e, 0x4c, 0x54], 8);
  for (let i = 16; i < size; i++) {
    bytes[i] = i & 0xff;
  }
  return bytes.buffer;
}

describe("TLSR825x SWS-over-UART protocol", () => {
  it("encodes swsWrAddr control packets with valid start/stop framing", () => {
    const cpuStop = buildCpuStopPkt();
    expect(cpuStop.byteLength).toBe(70);
    expect(cpuStop[0]).toBe(0x80); // start bit cmd=1
    expect(cpuStop[69]).toBe(0xfe); // final stop bit=0

    expect(swsWrAddr(0x0602, new Uint8Array([0x05]))).toEqual(cpuStop);
    expect(buildSwsSpeedPkt(55).byteLength).toBe(70);
    expect(buildSoftResetPkt().byteLength).toBe(70);
  });

  it("builds Flash command, sector erase, and 256B page write sequences", () => {
    const ab = createMockTelinkBin(512);
    expect(isValidTelinkBin(ab)).toBe(true);
    expect(isValidTelinkBin(new ArrayBuffer(32))).toBe(false);

    const wake = buildFlashByteCmdPkts(0xab);
    expect(wake).toHaveLength(2);
    const erase = buildSectorErasePkts(0x001000);
    expect(erase).toHaveLength(7);
    const page = new Uint8Array(ab.slice(0, 256));
    const wrPkts = buildWriteFlashBlkPkts(0x000000, page);
    expect(wrPkts).toHaveLength(7);
    expect(wrPkts[4].byteLength).toBe((260 + 6) * 10);
    expect(formatHexUpper(0x1000, 6)).toBe("001000");
  });
});
