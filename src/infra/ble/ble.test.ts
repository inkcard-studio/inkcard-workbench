import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBleController, encodeInkRle } from "~/infra/ble/ble";
import { bytesToHex } from "~/infra/canvas/canvas";

class MockCharacteristic extends EventTarget {
  value?: DataView;
  calls: string[] = [];
  writes: string[] = [];

  override addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (type === "characteristicvaluechanged") {
      this.calls.push("addEventListener");
    }
    super.addEventListener(type, listener, options);
  }

  async startNotifications(): Promise<MockCharacteristic> {
    this.calls.push("startNotifications");
    return this;
  }

  async writeValueWithoutResponse(data: BufferSource): Promise<void> {
    const view =
      data instanceof ArrayBuffer
        ? new Uint8Array(data)
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    this.writes.push(bytesToHex(view));
  }

  emitNotify(hex: string): void {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    this.value = new DataView(bytes.buffer);
    this.dispatchEvent(new Event("characteristicvaluechanged"));
  }
}

class MockDevice extends EventTarget {
  name: string;
  char: MockCharacteristic;
  serviceUuid: number;
  gatt: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (uuid: number | string) => Promise<{ getCharacteristic: () => Promise<MockCharacteristic> }>;
    }>;
    disconnect: () => void;
  };

  constructor(char: MockCharacteristic, serviceUuid = 0xfe01, name = "InkCard_3441") {
    super();
    this.name = name;
    this.char = char;
    this.serviceUuid = serviceUuid;
    this.gatt = {
      connected: false,
      connect: async () => {
        this.gatt.connected = true;
        return {
          getPrimaryService: async (uuid: number | string) => {
            if (uuid !== this.serviceUuid) throw new Error("Service not found");
            return {
              getCharacteristic: async () => this.char,
            };
          },
        };
      },
      disconnect: () => {
        this.gatt.connected = false;
        this.dispatchEvent(new Event("gattserverdisconnected"));
      },
    };
  }
}

describe("createBleController (InkCard 0xFE01)", () => {
  let mockChar: MockCharacteristic;
  let mockDevice: MockDevice;

  beforeEach(() => {
    vi.useFakeTimers();
    mockChar = new MockCharacteristic();
    mockDevice = new MockDevice(mockChar);
    vi.stubGlobal("navigator", {
      bluetooth: {
        requestDevice: vi.fn<() => Promise<MockDevice>>(async () => mockDevice),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("registers notification listener before startNotifications and waits settle delay before START", async () => {
    const ble = createBleController();
    const pushPromise = ble.pushBitplanesHex("AA".repeat(32));

    await vi.advanceTimersByTimeAsync(0);
    expect(mockChar.calls).toEqual(["addEventListener", "startNotifications"]);
    // Post-connect settle delay (300ms) hasn't elapsed yet
    expect(mockChar.writes).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(300);
    await pushPromise;
    // 150ms info request (04) + 300ms START (0101...)
    expect(mockChar.writes[0]).toBe("04");
    expect(mockChar.writes[1].startsWith("0101")).toBe(true);
  });

  it("retries START handshake and recovers when START ACK arrives", async () => {
    const progress: Array<[number, string]> = [];
    const uploadingStates: boolean[] = [];
    const ble = createBleController({
      onProgress: (pct, text) => progress.push([pct, text]),
      onUploadingChange: (busy) => uploadingStates.push(busy),
    });

    await ble.toggleConnect();
    await vi.advanceTimersByTimeAsync(300);

    await ble.pushBitplanesHex("AA".repeat(32));
    const startPkt = mockChar.writes[1];
    expect(startPkt.startsWith("0101")).toBe(true);

    // First retry after 2500ms
    await vi.advanceTimersByTimeAsync(2500);
    expect(mockChar.writes[2]).toBe(startPkt);
    expect(progress.at(-1)?.[1]).toContain("重试 1/3");

    // Device responds with START ACK (status=0, chunk=160)
    mockChar.emitNotify("8100A0B80B00");
    await vi.advanceTimersByTimeAsync(10);
    expect(mockChar.writes[3].startsWith("020000")).toBe(true);

    // DATA ACK + COMMIT ACK + REFRESH DONE
    mockChar.emitNotify("82000000");
    await vi.advanceTimersByTimeAsync(10);
    expect(mockChar.writes[4]).toBe("03");

    mockChar.emitNotify("8300");
    mockChar.emitNotify("8400B80B00");
    await vi.advanceTimersByTimeAsync(10);
    expect(uploadingStates.at(-1)).toBe(false);
  });

  it("unlocks uploading with error toast after all START retries time out", async () => {
    const toasts: Array<[string, string | undefined]> = [];
    const uploadingStates: boolean[] = [];
    const ble = createBleController({
      onToast: (msg, cls) => toasts.push([msg, cls]),
      onUploadingChange: (busy) => uploadingStates.push(busy),
    });

    await ble.toggleConnect();
    await vi.advanceTimersByTimeAsync(300);
    await ble.pushBitplanesHex("AA".repeat(32));

    await vi.advanceTimersByTimeAsync(10000);
    expect(mockChar.writes.filter((w) => w.startsWith("0101"))).toHaveLength(4);
    expect(uploadingStates.at(-1)).toBe(false);
    expect(toasts.at(-1)?.[1]).toBe("err");
    expect(toasts.at(-1)?.[0]).toContain("设备无响应");
  });

  it("recovers from mid-transfer stall via transfer watchdog", async () => {
    const toasts: Array<[string, string | undefined]> = [];
    const uploadingStates: boolean[] = [];
    const ble = createBleController({
      onToast: (msg, cls) => toasts.push([msg, cls]),
      onUploadingChange: (busy) => uploadingStates.push(busy),
    });

    await ble.toggleConnect();
    await vi.advanceTimersByTimeAsync(300);
    await ble.pushBitplanesHex("AA".repeat(32));

    mockChar.emitNotify("8100A0B80B00");
    await vi.advanceTimersByTimeAsync(10000);

    expect(uploadingStates.at(-1)).toBe(false);
    expect(toasts.at(-1)?.[1]).toBe("err");
    expect(toasts.at(-1)?.[0]).toContain("传输超时");
  });

  it("immediately enters uploading state during direct push while disconnected and resets on cancel", async () => {
    const progress: Array<[number, string]> = [];
    const uploadingStates: boolean[] = [];
    vi.stubGlobal("navigator", {
      bluetooth: {
        requestDevice: vi.fn<() => Promise<MockDevice>>(async () => {
          throw new Error("User cancelled");
        }),
      },
    });

    const ble = createBleController({
      onProgress: (pct, text) => progress.push([pct, text]),
      onUploadingChange: (busy) => uploadingStates.push(busy),
    });

    await ble.pushBitplanesHex("00".repeat(32));

    expect(uploadingStates).toEqual([true, false]);
    expect(progress[0]).toEqual([2, "等待选择蓝牙设备..."]);
    expect(progress.at(-1)).toEqual([0, "推送到墨水屏"]);
  });

  it("parses INFO screen size + firmware version + low-battery warning and compresses bitplanes with RLE", async () => {
    const batteries: Array<{ mv: number; pct: number; low: boolean } | null> = [];
    const firmwareVersions: Array<string | null> = [];
    const screenSizes: Array<[number, number]> = [];
    const toasts: Array<[string, string | undefined]> = [];
    const uploadingStates: boolean[] = [];

    const ble = createBleController({
      onBatteryChange: (b) => batteries.push(b),
      onFirmwareVersionChange: (v) => firmwareVersions.push(v),
      onScreenSizeChange: (w, h) => screenSizes.push([w, h]),
      onToast: (msg, cls) => toasts.push([msg, cls]),
      onUploadingChange: (busy) => uploadingStates.push(busy),
    });

    await ble.toggleConnect();
    await vi.advanceTimersByTimeAsync(300);

    expect(mockChar.writes[0]).toBe("04");

    // INFO reply: FW v1.7 (legacy 11B), low battery 2450mV (92 09, low=1), screen 128x296 (80 00, 28 01)
    mockChar.emitNotify("8501070092090180002801");
    expect(firmwareVersions.at(-1)).toBe("v1.7");
    expect(batteries.at(-1)).toMatchObject({ mv: 2450, low: true });
    expect(screenSizes.at(-1)).toEqual([128, 296]);
    expect(toasts.at(-1)?.[0]).toContain("电量偏低");

    // Push 200-byte repeating payload -> RLE compresses 200B down to 4 bytes (mode=1)
    // Note: writes[1] is auto GET_CFG (0x0E) sent right after INFO
    await ble.pushBitplanesHex("AA".repeat(200));
    await vi.advanceTimersByTimeAsync(10);
    expect(mockChar.writes[1]).toBe("0E");
    expect(mockChar.writes[2].startsWith("0101")).toBe(true);
    expect(encodeInkRle(new Uint8Array(200).fill(0xaa)).length).toBe(4);

    mockChar.emitNotify("8100A0920901");
    await vi.advanceTimersByTimeAsync(10);
    expect(mockChar.writes[3].startsWith("020000")).toBe(true);
    expect(mockChar.writes[3].length / 2).toBe(3 + 4);

    mockChar.emitNotify("82000000");
    // 12B INFO reply with patch byte: FW v2.0.1
    mockChar.emitNotify("850200009209018000280101");
    expect(firmwareVersions.at(-1)).toBe("v2.0.1");
    await vi.advanceTimersByTimeAsync(10);
    expect(mockChar.writes[4]).toBe("03");

    mockChar.emitNotify("8300");
    mockChar.emitNotify("8400920901");
    await vi.advanceTimersByTimeAsync(10);
    expect(uploadingStates.at(-1)).toBe(false);
    expect(toasts.at(-1)?.[0]).toContain("电量偏低");
  });
});
