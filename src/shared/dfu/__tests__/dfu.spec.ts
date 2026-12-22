import { dfuCommands, WebDFU } from "shared/dfu";
import { DFUseCommands } from "shared/dfu/core";

// The test setup replaces this module with a stub
vitest.unmock("shared/dfu");

const FLASH_START = 0x08000000;
const FLASH_NAME = "@Internal Flash  /0x08000000/04*016Kg,01*064Kg,07*128Kg";
const OPTION_BYTES_NAME = "@Option Bytes  /0x1FFFC000/01*016 e";
const TRANSFER_SIZE = 2048;

const interfaceDescriptor = (alternate: number, nameIndex: number) => [
  9,
  0x04,
  0,
  alternate,
  0,
  0xfe,
  0x01,
  0x02,
  nameIndex,
];

const dfuFunctionalDescriptor = [
  9,
  0x21,
  0x0b,
  0xff,
  0x00,
  TRANSFER_SIZE % 256,
  Math.floor(TRANSFER_SIZE / 256),
  0x1a,
  0x01,
];

const configurationDescriptor = [
  ...[9, 0x02, 36, 0, 1, 1, 0, 0xc0, 50],
  ...interfaceDescriptor(0, 4),
  ...interfaceDescriptor(1, 5),
  ...dfuFunctionalDescriptor,
];

const stringDescriptor = (value: string) => [
  2 + value.length * 2,
  0x03,
  ...value.split("").flatMap((char) => [char.charCodeAt(0), 0]),
];

const inResult = (bytes: ArrayLike<number>): USBInTransferResult => ({
  status: "ok",
  data: new DataView(Uint8Array.from(bytes).buffer),
});

/**
 * A radio in STM32 DFU mode, which gives no interface names up front,
 * the same as node-usb
 */
const createFakeRadio = () => {
  const memory = Buffer.alloc(128 * 1024, 0xff);
  const erased: number[] = [];
  const downloads: number[] = [];
  let state: number = dfuCommands.dfuIDLE;
  let address = 0;

  const alternates = [0, 1].map((alternateSetting) => ({
    alternateSetting,
    interfaceClass: 0xfe,
    interfaceSubclass: 0x01,
    interfaceProtocol: 0x02,
    endpoints: [],
  }));
  const configuration = {
    configurationValue: 1,
    interfaces: [
      {
        interfaceNumber: 0,
        alternate: alternates[0],
        alternates,
        claimed: false,
      },
    ],
  };

  const getDescriptor = (value: number): number[] => {
    switch (value) {
      case 0x0200:
        return configurationDescriptor;
      case 0x0304:
        return stringDescriptor(FLASH_NAME);
      case 0x0305:
        return stringDescriptor(OPTION_BYTES_NAME);
      default:
        throw new Error(`Unexpected descriptor ${value.toString(16)}`);
    }
  };

  const device = {
    opened: false,
    configurations: [configuration],
    configuration: undefined as typeof configuration | undefined,
    open: vitest.fn(() => {
      device.opened = true;
      return Promise.resolve();
    }),
    selectConfiguration: vitest.fn(() => {
      device.configuration = configuration;
      return Promise.resolve();
    }),
    claimInterface: vitest.fn(() => Promise.resolve()),
    selectAlternateInterface: vitest.fn(() => Promise.resolve()),

    controlTransferIn: (
      { requestType, request, value }: USBControlTransferParameters,
      length: number
    ) => {
      if (requestType === "standard") {
        return Promise.resolve(inResult(getDescriptor(value).slice(0, length)));
      }
      switch (request) {
        case dfuCommands.GETSTATUS:
          return Promise.resolve(inResult([0, 0, 0, 0, state, 0]));
        case dfuCommands.GETSTATE:
          return Promise.resolve(inResult([state]));
        case dfuCommands.UPLOAD: {
          state = dfuCommands.dfuUPLOAD_IDLE;
          const start = address - FLASH_START + (value - 2) * TRANSFER_SIZE;
          return Promise.resolve(
            inResult(memory.subarray(start, start + length))
          );
        }
        default:
          throw new Error(`Unexpected request ${request}`);
      }
    },

    controlTransferOut: (
      { request, value }: USBControlTransferParameters,
      data?: BufferSource
    ) => {
      // Take exactly the bytes the view covers, as a USB stack does
      let bytes = Buffer.alloc(0);
      if (data) {
        bytes = ArrayBuffer.isView(data)
          ? Buffer.from(data.buffer, data.byteOffset, data.byteLength)
          : Buffer.from(data);
      }

      if (request === dfuCommands.ABORT) {
        state = dfuCommands.dfuIDLE;
      } else if (request === dfuCommands.DOWNLOAD) {
        state = dfuCommands.dfuDOWNLOAD_IDLE;
        if (bytes.length === 0) {
          state = dfuCommands.dfuMANIFEST;
        } else if (value >= 2) {
          downloads.push(bytes.length);
          bytes.copy(memory, address - FLASH_START);
        } else if (bytes[0] === DFUseCommands.SET_ADDRESS) {
          address = bytes.readUInt32LE(1);
        } else if (bytes[0] === DFUseCommands.ERASE_SECTOR) {
          erased.push(bytes.readUInt32LE(1));
        }
      }
      return Promise.resolve({ status: "ok", bytesWritten: bytes.length });
    },
  };

  return { device, memory, erased, downloads, getState: () => state };
};

const connect = async (radio: ReturnType<typeof createFakeRadio>) => {
  const dfu = new WebDFU(
    radio.device as unknown as USBDevice,
    { forceInterfacesName: true },
    { info: () => {}, warning: () => {}, progress: () => {} }
  );
  await dfu.init();
  await dfu.connect(0);
  return dfu;
};

const createFirmware = (size: number) =>
  Buffer.from(Array.from({ length: size }, (_, i) => (i * 7 + 3) % 251));

const write = (
  dfu: WebDFU,
  data: Parameters<WebDFU["write"]>[1],
  options?: Parameters<WebDFU["write"]>[2]
) =>
  new Promise<void>((resolve, reject) => {
    const { events } = dfu.write(TRANSFER_SIZE, data, options);
    events.on("end", resolve);
    events.on("error", reject);
  });

describe("WebDFU", () => {
  it("reads the interface names and memory layout from the radio", async () => {
    const radio = createFakeRadio();
    const dfu = await connect(radio);

    expect(dfu.interfaces.map(({ name }) => name)).toEqual([
      FLASH_NAME,
      OPTION_BYTES_NAME,
    ]);
    expect(dfu.properties?.TransferSize).toBe(TRANSFER_SIZE);
    expect(dfu.dfuseMemoryInfo?.segments[0]).toMatchObject({
      start: FLASH_START,
      sectorSize: 16 * 1024,
      erasable: true,
    });
  });

  it("only changes the configuration and alternate when it needs to", async () => {
    const radio = createFakeRadio();
    const dfu = await connect(radio);

    // Once, to read the names
    expect(radio.device.selectConfiguration).toHaveBeenCalledTimes(1);
    expect(radio.device.claimInterface).toHaveBeenCalledWith(0);
    expect(radio.device.selectAlternateInterface).not.toHaveBeenCalled();

    await dfu.connect(1);
    expect(radio.device.selectConfiguration).toHaveBeenCalledTimes(1);
    expect(radio.device.selectAlternateInterface).toHaveBeenCalledWith(0, 1);
  });

  it("selects the alternate when the radio doesn't report a current one", async () => {
    const radio = createFakeRadio();
    radio.device.configurations[0]!.interfaces[0]!.alternate = undefined;
    await connect(radio);

    expect(radio.device.selectAlternateInterface).toHaveBeenCalledWith(0, 0);
  });

  it("erases the sectors it needs, writes the firmware and reboots", async () => {
    const radio = createFakeRadio();
    const dfu = await connect(radio);
    const firmware = createFirmware(20 * 1024 + 100);

    await write(dfu, firmware);

    expect(radio.erased).toEqual([FLASH_START, FLASH_START + 16 * 1024]);
    expect(radio.downloads).toEqual([
      ...Array.from({ length: 10 }, () => TRANSFER_SIZE),
      100,
    ]);
    expect(radio.memory.subarray(0, firmware.length)).toEqual(firmware);
    expect(radio.memory[firmware.length]).toBe(0xff);
    expect(radio.getState()).toBe(dfuCommands.dfuMANIFEST);
  });

  it("writes only the bytes of a Buffer that is part of a larger one", async () => {
    const radio = createFakeRadio();
    const dfu = await connect(radio);
    const firmware = createFirmware(5000);
    const larger = Buffer.concat([Buffer.alloc(300, 0xaa), firmware]);

    await write(dfu, larger.subarray(300));

    expect(radio.memory.subarray(0, firmware.length)).toEqual(firmware);
    expect(radio.memory[firmware.length]).toBe(0xff);
  });

  it("writes to a given address without rebooting", async () => {
    const radio = createFakeRadio();
    const dfu = await connect(radio);
    const firmware = createFirmware(3000);
    const offset = 32 * 1024;

    await write(dfu, Uint8Array.from(firmware).buffer, {
      startAddress: FLASH_START + offset,
      reboot: false,
    });

    expect(radio.erased).toEqual([FLASH_START + offset]);
    expect(radio.memory.subarray(offset, offset + firmware.length)).toEqual(
      firmware
    );
    expect(radio.memory[0]).toBe(0xff);
    expect(radio.getState()).toBe(dfuCommands.dfuDOWNLOAD_IDLE);
  });

  it("reads back what is in flash", async () => {
    const radio = createFakeRadio();
    const dfu = await connect(radio);
    const firmware = createFirmware(5000);
    firmware.copy(radio.memory);

    const blob = await new Promise<Blob>((resolve, reject) => {
      const { events } = dfu.read(TRANSFER_SIZE, firmware.length);
      events.on("end", resolve);
      events.on("error", reject);
    });

    expect(Buffer.from(await blob.arrayBuffer())).toEqual(firmware);
  });
});
