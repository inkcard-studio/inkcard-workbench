import { describe, expect, it } from "vitest";
import {
  buildOtaBlockHex,
  buildOtaDeviceOptions,
  buildOtaEndHex,
  crc16Modbus,
  getHexBlockCount,
  getHexCrc,
  hexToBytes,
  parseTelinkFirmware,
} from "~/infra/tools/ota";

function createMockTelinkFirmware(size = 516): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0x4b, 0x4e, 0x4c, 0x54], 8);
  for (let i = 16; i < size; i++) {
    bytes[i] = (i * 7) & 0xff;
  }
  return bytes;
}

describe("Telink BLE OTA protocol", () => {
  it("matches crc16Modbus golden vectors", () => {
    expect(crc16Modbus(new Uint8Array([0x00, 0x00, 0x01, 0x02, 0x03, 0x04]))).toBe(0x14a1);
    expect(crc16Modbus(new TextEncoder().encode("123456789"))).toBe(0x4b37);
  });

  it("formats block counter, CRC hex, and end packet", () => {
    expect(getHexBlockCount(0x1234)).toBe("3412");
    expect(getHexCrc("00000102030405060708090a0b0c0d0e0f10")).toHaveLength(4);
    expect(buildOtaEndHex(10)).toBe("02ff0900f6ff");
  });

  it("pads firmware to 16B blocks and builds 20-byte OTA packets", () => {
    const raw = createMockTelinkFirmware(516);
    const parsed = parseTelinkFirmware(raw);
    expect(parsed.ok).toBe(true);
    expect(parsed.rawSize).toBe(516);
    expect(parsed.paddedHex.length % 32).toBe(0);
    expect(parsed.blockCount).toBe(33);

    for (const idx of [0, 1, 7, 16, parsed.blockCount - 1]) {
      const blkHex = buildOtaBlockHex(parsed.paddedHex, idx);
      expect(hexToBytes(blkHex).byteLength).toBe(20);
      expect(blkHex.slice(0, 4)).toBe(getHexBlockCount(idx));
    }
    expect(buildOtaEndHex(parsed.blockCount)).toBe("02ff2000dfff");
  });

  it("rejects non-Telink binaries and builds spec-compliant requestDevice options", () => {
    expect(parseTelinkFirmware(new Uint8Array(32).fill(0x00)).ok).toBe(false);
    expect(buildOtaDeviceOptions("", false).acceptAllDevices).toBe(true);
    expect(buildOtaDeviceOptions("ATC_", false).acceptAllDevices).toBeUndefined();
    expect(buildOtaDeviceOptions("ATC_,ZK_", false).filters).toEqual([{ namePrefix: "ATC_" }, { namePrefix: "ZK_" }]);
  });
});
