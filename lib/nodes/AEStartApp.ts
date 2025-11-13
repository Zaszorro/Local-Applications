// lib/nodes/AEStartApp.ts
import Node from "../Node";
import axios from "axios";
import { spawn } from "child_process";

type InputType = "STRING" | "STRING_PASSWORD" | "NUMBER" | "BOOLEAN";
type OutputType = "NUMBER" | "STRING" | "STRING_MAP" | "STRING_ARRAY";

enum InputName {
  APPLICATION_PATH = "After Effects application path",
  TIMEOUT_ENABLED = "Enable timeout",
  TIMEOUT_SECONDS = "Timeout (seconds)",
  TIMEOUT_SUCCESS = "Timeout leads to success",
}

enum OutputName {
  MESSAGE = "Message",
}

// Base URL for the hidden panel extension; we always call the /ping endpoint.
const PANEL_BASE_URL = "http://127.0.0.1:4712";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pingPanel(): Promise<void> {
  await axios.get(`${PANEL_BASE_URL}/ping`, { timeout: 1000 });
}

async function isPanelReachable(): Promise<boolean> {
  try {
    await pingPanel();
    return true;
  } catch {
    return false;
  }
}

export default class AEStartApp extends Node {
  // Node specification used by scripts/spec.mjs
  specification = {
    specVersion: 2,
    name: "AE Start App",
    originalName: "AE Start App",
    description:
      "Starts Adobe After Effects on the local machine and waits until a hidden After Effects panel extension is reachable on localhost:4712/ping.",
    kind: "NODE",
    category: "Local Applications",
    color: "node-blue",
    version: { major: 1, minor: 0, patch: 0, changelog: ["Initial release"] },
    author: {
      name: "David Merzenich",
      company: "MoovIT SP",
      email: "d.merzenich@moovit-sp.com",
    },
    inputs: [
      {
        name: InputName.APPLICATION_PATH,
        description:
          "Absolute path to the Adobe After Effects application (.app on macOS or .exe on Windows).",
        type: "STRING" as InputType,
        example:
          "/Applications/Adobe After Effects 2024/Adobe After Effects 2024.app",
        mandatory: true,
      },
      {
        name: InputName.TIMEOUT_ENABLED,
        description:
          "Enable timeout while waiting for the After Effects panel extension. If disabled, the node waits indefinitely until the panel becomes reachable.",
        type: "BOOLEAN" as InputType,
        example: true,
        mandatory: false,
      },
      {
        name: InputName.TIMEOUT_SECONDS,
        description:
          "Timeout in seconds for waiting on the After Effects panel extension when timeout is enabled.",
        type: "NUMBER" as InputType,
        example: 60,
        mandatory: false,
      },
      {
        name: InputName.TIMEOUT_SUCCESS,
        description:
          "If true, the node will finish successfully when the timeout is reached. If false, the node will fail with message 'After Effects could not be started.'.",
        type: "BOOLEAN" as InputType,
        example: false,
        mandatory: false,
      },
    ],
    outputs: [
      {
        name: OutputName.MESSAGE,
        description:
          "Status message. On failure contains: 'After Effects could not be started.'",
        type: "STRING" as OutputType,
        example:
          "After Effects started and hidden panel extension is reachable.",
      },
    ],
  };

  async execute(): Promise<void> {
    const appPathRaw =
      this.wave.inputs.getInputValueByInputName(InputName.APPLICATION_PATH);
    const appPath = String(appPathRaw ?? "").trim();

    if (!appPath) {
      this.wave.outputs.setOutput(
        OutputName.MESSAGE,
        "After Effects could not be started."
      );
      throw new Error("Missing After Effects application path");
    }

    const timeoutEnabledRaw = this.wave.inputs.getInputValueByInputName(
      InputName.TIMEOUT_ENABLED
    );
    const timeoutEnabled =
      timeoutEnabledRaw === undefined || timeoutEnabledRaw === null
        ? true
        : Boolean(timeoutEnabledRaw);

    const timeoutSecondsRaw = this.wave.inputs.getInputValueByInputName(
      InputName.TIMEOUT_SECONDS
    );
    let timeoutMs = Number(timeoutSecondsRaw ?? 60);
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      timeoutMs = 60_000;
    } else {
      timeoutMs = timeoutMs * 1000;
    }

    const timeoutSuccessRaw = this.wave.inputs.getInputValueByInputName(
      InputName.TIMEOUT_SUCCESS
    );
    const timeoutLeadsToSuccess = Boolean(timeoutSuccessRaw);

    // 1) Wenn die Hidden Panel Extension bereits läuft, direkt Success
    if (await isPanelReachable()) {
      this.wave.outputs.setOutput(
        OutputName.MESSAGE,
        "After Effects is already running and hidden panel extension is reachable."
      );
      return;
    }

    // 2) After Effects starten
    try {
      const platform = process.platform;

      if (platform === "darwin") {
        // macOS: use 'open' with the application path
        const child = spawn("open", ["-a", appPath], {
          detached: true,
          stdio: "ignore",
        });
        child.unref();
      } else if (platform === "win32") {
        // Windows: use 'start' via cmd.exe
        const child = spawn("cmd", ["/c", "start", "", appPath], {
          detached: true,
          stdio: "ignore",
        });
        child.unref();
      } else {
        // Fallback for other platforms: try to execute the path directly
        const child = spawn(appPath, [], {
          detached: true,
          stdio: "ignore",
        });
        child.unref();
      }
    } catch (err) {
      this.wave.outputs.setOutput(
        OutputName.MESSAGE,
        "After Effects could not be started."
      );
      throw new Error(
        `Failed to start After Effects with the provided application path: ${
          (err as Error).message || String(err)
        }`
      );
    }

    const intervalMs = 1000;

    // 3) Auf Hidden Panel Extension an localhost:4712/ping warten
    if (!timeoutEnabled) {
      // Kein Timeout: warten, bis der Port erreichbar ist
      // eslint-disable-next-line no-constant-condition
      while (true) {
        if (await isPanelReachable()) {
          this.wave.outputs.setOutput(
            OutputName.MESSAGE,
            "After Effects started and hidden panel extension is reachable."
          );
          return;
        }
        await sleep(intervalMs);
      }
    } else {
      const start = Date.now();

      while (Date.now() - start < timeoutMs) {
        if (await isPanelReachable()) {
          this.wave.outputs.setOutput(
            OutputName.MESSAGE,
            "After Effects started and hidden panel extension is reachable."
          );
          return;
        }
        await sleep(intervalMs);
      }

      if (timeoutLeadsToSuccess) {
        this.wave.outputs.setOutput(
          OutputName.MESSAGE,
          "Timeout reached while waiting for After Effects hidden panel extension, continuing with success."
        );
        return;
      }

      this.wave.outputs.setOutput(
        OutputName.MESSAGE,
        "After Effects could not be started."
      );
      throw new Error(
        `Timeout of ${timeoutMs} ms reached while waiting for After Effects hidden panel extension on ${PANEL_BASE_URL}/ping.`
      );
    }
  }
}
