// lib/nodes/PremiereShutdown.ts
import Node from "../Node";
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

// Default process names as fallback if no application path is provided
const DEFAULT_WINDOWS_IMAGE = "Adobe Premiere Pro.exe";
const DEFAULT_APP_NAME = "Adobe Premiere Pro";

function buildQuitCommand(appPath: string | undefined) {
  const platform = process.platform;

  if (platform === "win32") {
    let imageName = DEFAULT_WINDOWS_IMAGE;

    if (appPath) {
      const base = path.basename(appPath);
      if (base && base.toLowerCase().endsWith(".exe")) {
        imageName = base;
      }
    }

    return {
      cmd: "cmd",
      args: ["/c", "taskkill", "/IM", imageName, "/T"],
    };
  }

  if (platform === "darwin") {
    let appName = DEFAULT_APP_NAME;

    if (appPath) {
      const base = path.basename(appPath);
      if (base && base.toLowerCase().endsWith(".app")) {
        appName = base.substring(0, base.length - 4);
      }
    }

    return {
      cmd: "osascript",
      args: ["-e", `tell application "${appName}" to quit`],
    };
  }

  const match = appPath && appPath.trim().length > 0 ? appPath : DEFAULT_APP_NAME;
  return {
    cmd: "pkill",
    args: ["-f", match],
  };
}

export default class PremiereShutdown extends Node {
  specification = {
    specVersion: 2,
    name: "Premiere Shutdown",
    originalName: "Premiere Shutdown",
    description:
      "Best-effort shutdown of Adobe Premiere Pro (Windows/macOS) by sending OS-specific quit/kill commands.",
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
          "Absolute path to the Adobe Premiere Pro application (.app on macOS or .exe on Windows). Used to target the correct Premiere instance if multiple versions are installed.",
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
          "Status message describing the shutdown attempt. This node does not fail hard but returns best-effort information.",
        type: "STRING" as OutputType,
        example: 'Requested Premiere Pro to quit via OS command.',
      },
    ],
  };

  async execute(): Promise<void> {
    const appPathRaw =
      this.wave.inputs.getInputValueByInputName(InputName.APPLICATION_PATH);
    const appPath = appPathRaw ? String(appPathRaw).trim() : undefined;

    const { cmd, args } = buildQuitCommand(appPath);

    try {
      const child = spawn(cmd, args, {
        stdio: "ignore",
        detached: false,
      });

      await new Promise<void>((resolve) => {
        child.on("error", () => resolve());
        child.on("close", () => resolve());
        child.on("exit", () => resolve());
      });

      this.wave.outputs.setOutput(
        OutputName.MESSAGE,
        `Requested Adobe Premiere Pro to quit using "${cmd} ${args.join(" ")}".`
      );
    } catch (err) {
      this.wave.outputs.setOutput(
        OutputName.MESSAGE,
        `Tried to request Adobe Premiere Pro shutdown but got an error: ${
          (err as Error).message || String(err)
        }`
      );
    }
  }
}
