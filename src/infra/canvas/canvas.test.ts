import { describe, expect, it } from "vitest";
import { buildWifiPayload, formatPhoneDisplay } from "~/infra/canvas/canvas";

describe("InkCard core helpers", () => {
  it("formats Chinese mobile phone numbers and escapes Wi-Fi fields", () => {
    expect(formatPhoneDisplay("13800138000")).toBe("138 0013 8000");
    expect(buildWifiPayload("客厅;WiFi", "a:b\\c", "WPA")).toBe("WIFI:T:WPA;S:客厅\\;WiFi;P:a\\:b\\\\c;;");
    expect(buildWifiPayload("OpenNet", "ignored", "nopass")).toBe("WIFI:T:nopass;S:OpenNet;P:;;");
  });
});
