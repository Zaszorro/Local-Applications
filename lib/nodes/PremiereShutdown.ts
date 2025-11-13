// lib/nodes/PremiereShutdown.ts
import Node from "../Node";
import axios from "axios";
import { spawn } from "child_process";
import * as path from "path";

type InputType = "STRING" | "STRING_PASSWORD" | "NUMBER" | "BOOLEAN";
type OutputType = "NUMBER" | "STRING" | "STRING_MAP" | "STRING_ARRAY";

enum InputName {
  APPLICATION_PATH = "Premiere Pro application path",
}

enum OutputName {
  MESSAGE = "Message",
}

// Hidden Premiere panel base URL; we always call the /ping endpoint.
const PANEL_BASE_URL = "http://127.0.0.1:4713";

// Default process names used for shutdown commands
const DEFAULT_WINDOWS_PROCESS_NAME = "Adobe Premiere Pro.exe";
const DEFAULT_POSIX_PROCESS_MATCH = "Adobe Premiere Pro";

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

/**
 * Kills the Premiere Pro process.
 * If an application path is provided, it will be used to derive a more specific
 * process match (especially on macOS via pkill -f <appPath>, and on Windows via
 * the executable basename). Otherwise, a generic product-based match is used.
 */
async function killProcess(appPath?: string): Promise<void> {
  const platform = process.platform;

  try {
    if (platform === "win32") {
      // Windows: derive image name from appPath if possible, otherwise use default
      let imageName = DEFAULT_WINDOWS_PROCESS_NAME;
      if (appPath) {
        const base = path.basename(appPath);
        if (base && base.toLowerCase().endswith(".exe")) {
          imageName = base;
        }
      }

      const child = spawn(
        "cmd",
        ["/c", "taskkill", "/IM", imageName, "/T", "/F"],
        {
          stdio: "ignore",
        }
      );
      await new Promise<void>((resolve) => child.on("close", () => resolve()));
    } else if (platform === "darwin" || platform === "linux") {
      // macOS / Linux: use the full appPath if provided, otherwise match by product name
      const match = appPath && appPath.trim().length > 0 ? appPath : DEFAULT_POSIX_PROCESS_MATCH;

      const child = spawn("pkill", ["-f", match], {
        stdio: "ignore",
      });
      await new Promise<void>((resolve) => child.on("close", () => resolve()));
    } else {
      // Unsupported platform: nothing we can do here
    }
  } catch {
    // Ignore errors; we'll verify via /ping afterwards.
  }
}

export default class PremiereShutdown extends Node {
  // Node specification used by scripts/spec.mjs
  specification = {
    specVersion: 2,
    name: "Premiere Shutdown",
    originalName: "Premiere Shutdown",
    description:
      "Shuts down Adobe Premiere Pro (Windows/macOS) if it is currently running by terminating its process and waits until the hidden panel on localhost:4713/ping is no longer reachable.",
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
          "Absolute path to the Adobe Premiere Pro application (.app on macOS or .exe on Windows). Used to more precisely target the correct process if multiple versions are installed.",
        type: "STRING" as InputType,
        example:
          "/Applications/Adobe Premiere Pro 2024/Adobe Premiere Pro 2024.app",
        mandatory: false,
      },
    ],
    outputs: [
      {
        name: OutputName.MESSAGE,
        description:
          "Status message. On failure contains: 'Premiere Pro could not be stopped.'",
        type: "STRING" as OutputType,
        example: "Premiere Pro process successfully killed.",
      },
    ],
  };

  async execute(): Promise<void> {
    const appPathRaw =
      this.wave.inputs.getInputValueByInputName(InputName.APPLICATION_PATH);
    const appPath = appPathRaw ? String(appPathRaw).trim() : "";

    // 1) If invisible panel is already gone, nothing to do
    if (!(await isPanelReachable())) {
      this.wave.outputs.setOutput(
        OutputName.MESSAGE,
        "No Adobe Premiere process found to kill."
      );
      return;
    }

    // 2) Try to kill the Premiere process (optionally using the provided application path)
    await killProcess(appPath || undefined);

    // 3) Wait until the invisible panel is no longer reachable
    const timeoutMs = 30_000;
    const intervalMs = 1_000;
    const start = Date.now();

    while (Date.now() - start < timeoutMs) {
      if (!(await isPanelReachable())) {
        this.wave.outputs.setOutput(
          OutputName.MESSAGE,
          "Adobe Premiere process successfully killed."
        );
        return;
      }
      await sleep(intervalMs);
    }

    // If the panel is still reachable after timeout -> fail
    this.wave.outputs.setOutput(
      OutputName.MESSAGE,
      "Premiere Pro could not be stopped."
    );
    throw new Error(
      `Timeout of ${timeoutMs} ms reached while waiting for Premiere Pro to shut down (panel still reachable at ${PANEL_BASE_URL}/ping).`
    );
  }
}
